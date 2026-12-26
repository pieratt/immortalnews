import { NextRequest, NextResponse } from 'next/server'
import { requireUserAICredential } from '@/lib/ai/credentials'
import {
  defaultCuratedModel,
  findCuratedModel,
  type CuratedModelProvider,
} from '@/lib/ai/curatedModels'
import { generateAI } from '@/lib/ai/gateway'
import { AIGatewayError } from '@/lib/ai/types'
import {
  ARTIFACT_EDIT_PROPOSAL_PROVIDER,
  editSourcesMatch,
  type ArtifactEditProposal,
  type ArtifactEditProposalTarget,
} from '@/lib/artifactEditProposal'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import {
  extractHtmlDocument,
  isCompleteHtmlDocument,
  sanitizePostgresText,
} from '@/lib/artifacts'
import { isArtifactPostType } from '@/lib/artifactTypes'
import { prisma } from '@/lib/prisma'

export const maxDuration = 180

const MAX_PROMPT_SOURCE = 20_000
const MAX_HTML_SOURCE = 1_000_000

function cleanPromptSource(value: string) {
  const fenced = value.trim().match(/^```(?:markdown|md|text)?\s*\n([\s\S]*?)\n```\s*$/i)
  return sanitizePostgresText((fenced?.[1] || value).trim())
}

function parsePromptRevision(text: string): { prompt: string; summary: string } | null {
  try {
    const fenced = text.trim().match(/^```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i)
    const raw = (fenced?.[1] || text).trim()
    const parsed = JSON.parse(raw) as { prompt?: unknown; summary?: unknown; source?: unknown }
    const prompt = typeof parsed.prompt === 'string'
      ? parsed.prompt
      : typeof parsed.source === 'string'
        ? parsed.source
        : ''
    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : ''
    const cleaned = cleanPromptSource(prompt)
    if (!cleaned) return null
    return { prompt: cleaned, summary }
  } catch {
    // Models sometimes ignore JSON and return the prompt body alone.
    const cleaned = cleanPromptSource(text)
    return cleaned ? { prompt: cleaned, summary: '' } : null
  }
}

function systemPrompt(target: ArtifactEditProposalTarget) {
  if (target === 'prompt') {
    return [
      'You revise a maker-editable PROMPT.md for an AI-built web object.',
      'Return JSON only: { "summary": string, "prompt": string }',
      'summary: 1-2 concrete sentences naming what you changed (never "updated the prompt").',
      'prompt: the complete revised PROMPT.md — no Markdown fence around it.',
      'Use RECENT CONVERSATION as the source of truth for the maker\'s goals when the revision request is vague (e.g. "build a new prompt", "publish a better prompt").',
      'Make visible, meaningful changes. Never return an unchanged or trivially rephrased copy of CURRENT PROMPT.MD.',
      'Preserve subject/URLs/source material unless the maker asked to replace them.',
      'Do not turn the prompt into HTML. Do not include explanations outside the JSON.',
    ].join(' ')
  }
  return [
    'You revise a complete standalone HTML document for an AI-built web object.',
    'Start with exactly one HTML comment: <!-- sand-revision: one concrete sentence about what changed -->',
    'Then return the complete revised HTML document. No Markdown fence. No other explanation.',
    'Use RECENT CONVERSATION when the revision request is vague.',
    'Apply the requested change while preserving unrelated content, URLs, behavior, and styling.',
    'Make a visible change. Never return an unchanged copy of CURRENT INDEX.HTML.',
    'After the comment, the document must begin with <!doctype html> or <html and end with </html>.',
  ].join(' ')
}

function retryNudge(target: ArtifactEditProposalTarget) {
  return [
    'REJECTED: your previous reply was identical (or nearly identical) to the current source.',
    `Rewrite the complete ${target === 'prompt' ? 'PROMPT.md' : 'HTML document'} with concrete changes drawn from the revision request and recent conversation.`,
    target === 'prompt'
      ? 'Return JSON again: { "summary": string, "prompt": string }.'
      : 'Return only the complete HTML document.',
  ].join(' ')
}

function fallbackSummary(instruction: string, changed: boolean) {
  if (!changed) return 'No changes detected versus the current source.'
  const clean = instruction.replace(/\s+/g, ' ').trim()
  return clean.length > 160 ? `${clean.slice(0, 157)}…` : clean
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const { artifactId } = await params
  const body = await request.json().catch(() => ({}))
  const instruction = typeof body.instruction === 'string'
    ? body.instruction.trim().slice(0, 4_000)
    : ''
  const target: ArtifactEditProposalTarget | null = body.target === 'prompt' || body.target === 'html'
    ? body.target
    : null
  if (!instruction || !target) {
    return NextResponse.json({ error: 'Choose Prompt or HTML and describe the revision' }, { status: 400 })
  }

  const artifact = await prisma.artifact.findUnique({
    where: { id: artifactId },
    select: {
      id: true,
      userId: true,
      userProfileId: true,
      title: true,
      type: true,
      currentRevisionId: true,
      currentRevision: {
        select: { id: true, source: true, promptSnapshot: true },
      },
      publishedRevision: {
        select: { id: true, source: true, promptSnapshot: true },
      },
      conversation: {
        select: {
          id: true,
          messages: {
            where: {
              provider: {
                in: [
                  'artifact-design-prompt',
                  'artifact-zine-design-prompt',
                  'public-chat-user',
                  'public-chat-ai',
                  'artifact-generation-user',
                ],
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 40,
            select: { content: true, role: true, provider: true },
          },
        },
      },
    },
  })
  if (
    !artifact?.conversation
    || !canManageArtifact(user, artifact.userId, artifact.userProfileId)
  ) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const messages = artifact.conversation.messages
  const savedDesign = messages.find(message => (
    message.provider === 'artifact-design-prompt'
    || message.provider === 'artifact-zine-design-prompt'
  ))
  const baseRevision = artifact.currentRevision || artifact.publishedRevision
  const currentSource = target === 'html'
    ? baseRevision?.source || ''
    : savedDesign?.content
      || baseRevision?.promptSnapshot
      || [
        `Maintain and improve this ${artifact.type} object.`,
        `Title: ${artifact.title}`,
      ].join('\n\n')
  if (!currentSource.trim()) {
    return NextResponse.json({ error: `This object has no ${target.toUpperCase()} source to revise` }, { status: 409 })
  }

  // Newest-first query → reverse for reading order; skip the design-prompt blob.
  const recentConversation = [...messages]
    .reverse()
    .filter(message => (
      message.provider === 'public-chat-user'
      || message.provider === 'public-chat-ai'
      || message.provider === 'artifact-generation-user'
    ))
    .slice(-16)
    .map(message => {
      const who = message.role === 'assistant' ? 'AI' : 'Maker'
      const bodyText = message.content.replace(/\s+/g, ' ').trim().slice(0, 500)
      return `${who}: ${bodyText}`
    })
    .join('\n')

  const explicitChoice = typeof body.provider === 'string' && typeof body.model === 'string'
    ? findCuratedModel(body.provider, body.model)
    : null
  let choice = explicitChoice
  if (!choice) {
    const credentialRows = await prisma.aIProviderCredential.findMany({
      where: {
        userId: user.id,
        status: 'active',
        provider: { in: ['openai', 'anthropic'] },
      },
      select: { provider: true },
    })
    const unlocked = credentialRows
      .map(row => row.provider)
      .filter((provider): provider is CuratedModelProvider => (
        provider === 'openai' || provider === 'anthropic'
      ))
    const postType = isArtifactPostType(artifact.type) ? artifact.type : 'blank'
    choice = defaultCuratedModel(postType, unlocked.length ? unlocked : ['openai', 'anthropic'])
  }

  const userRequest = [
    `OBJECT: ${artifact.title}`,
    `REVISION REQUEST:\n${instruction}`,
    recentConversation
      ? `RECENT CONVERSATION (goals / feedback — incorporate when relevant):\n${recentConversation}`
      : '',
    `CURRENT ${target === 'prompt' ? 'PROMPT.MD' : 'INDEX.HTML'}:\n${currentSource}`,
  ].filter(Boolean).join('\n\n')

  try {
    await requireUserAICredential({ provider: choice.provider, userId: user.id })

    let proposedSource = ''
    let summary = ''
    let rawResponse = ''

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const generated = await generateAI({
        provider: choice.provider,
        model: choice.id,
        messages: [
          { role: 'system', content: systemPrompt(target) },
          { role: 'user', content: userRequest },
          ...(attempt > 0 && rawResponse
            ? [
                { role: 'assistant' as const, content: rawResponse },
                { role: 'user' as const, content: retryNudge(target) },
              ]
            : []),
        ],
        capabilities: target === 'prompt' ? ['text', 'json'] : ['text', 'long-output'],
        responseFormat: target === 'prompt' ? 'json' : 'text',
        maxOutputTokens: target === 'html' ? 24_576 : 12_000,
        timeoutMs: target === 'html' ? 120_000 : 60_000,
        streamLongOutput: choice.provider === 'anthropic' && target === 'html',
        credential: { userId: user.id },
      })
      rawResponse = generated.text

      if (target === 'prompt') {
        const parsed = parsePromptRevision(generated.text)
        if (!parsed) {
          return NextResponse.json({ error: 'The AI returned an empty prompt revision' }, { status: 502 })
        }
        proposedSource = parsed.prompt
        summary = parsed.summary
      } else {
        // Summary comment sits before <html>; extractHtmlDocument drops leading noise.
        const leadingSummary = generated.text.match(
          /<!--\s*sand-revision:\s*([\s\S]*?)\s*-->/i,
        )
        summary = leadingSummary?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 280) || ''
        proposedSource = sanitizePostgresText(extractHtmlDocument(generated.text))
        if (!isCompleteHtmlDocument(proposedSource)) {
          return NextResponse.json(
            { error: 'The AI did not return a complete HTML document. Try a smaller revision.' },
            { status: 502 },
          )
        }
      }

      if (!editSourcesMatch(proposedSource, currentSource)) break
      if (attempt === 1) {
        return NextResponse.json(
          {
            error: 'The AI returned the same Prompt/HTML with no detectable changes. Ask for a more specific change (e.g. “rewrite the Overview rules to require primary sources”).',
            code: 'unchanged_revision',
          },
          { status: 502 },
        )
      }
    }

    if (!proposedSource) {
      return NextResponse.json({ error: 'The AI returned an empty revision' }, { status: 502 })
    }
    if (
      (target === 'prompt' && proposedSource.length > MAX_PROMPT_SOURCE)
      || (target === 'html' && proposedSource.length > MAX_HTML_SOURCE)
    ) {
      return NextResponse.json({ error: `The proposed ${target.toUpperCase()} is too large` }, { status: 413 })
    }

    if (!summary) {
      summary = fallbackSummary(instruction, !editSourcesMatch(proposedSource, currentSource))
    }

    const result = await prisma.$transaction(async tx => {
      const userMessage = await tx.artifactMessage.create({
        data: {
          conversationId: artifact.conversation!.id,
          role: 'user',
          content: instruction,
          provider: 'public-chat-user',
          model: user.profile?.username || null,
          authorUserId: user.id,
          authorProfileId: artifact.userProfileId,
          speakerProfileId: artifact.userProfileId,
        },
      })

      let revisionId: string | null = null
      if (target === 'html') {
        const latest = await tx.artifactRevision.findFirst({
          where: { artifactId },
          orderBy: { revisionNumber: 'desc' },
          select: { revisionNumber: true },
        })
        const revision = await tx.artifactRevision.create({
          data: {
            artifactId,
            revisionNumber: (latest?.revisionNumber || 0) + 1,
            source: proposedSource,
            promptSnapshot: baseRevision?.promptSnapshot || null,
            model: choice.id,
            provider: choice.provider,
          },
        })
        revisionId = revision.id
      }

      const proposal: ArtifactEditProposal = {
        version: 1,
        target,
        instruction,
        summary,
        ...(target === 'prompt' ? { source: proposedSource } : {}),
        baseRevisionId: baseRevision?.id || null,
      }
      const proposalMessage = await tx.artifactMessage.create({
        data: {
          conversationId: artifact.conversation!.id,
          role: 'assistant',
          content: JSON.stringify(proposal),
          provider: ARTIFACT_EDIT_PROPOSAL_PROVIDER,
          model: choice.id,
          revisionId,
          authorUserId: user.id,
          authorProfileId: artifact.userProfileId,
          speakerProfileId: artifact.userProfileId,
          parentMessageId: userMessage.id,
        },
      })
      await tx.artifact.update({
        where: { id: artifactId },
        data: { updatedAt: new Date() },
      })
      return { userMessage, proposalMessage }
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof AIGatewayError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      )
    }
    console.error('Artifact edit proposal failed', {
      artifactId,
      userId: user.id,
      target,
      error: error instanceof Error ? error.message : String(error),
    })
    return NextResponse.json({ error: 'Could not create this revision proposal' }, { status: 500 })
  }
}
