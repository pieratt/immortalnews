import { NextRequest, NextResponse } from 'next/server'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import { buildEditableZinePrompt, sanitizeEditableXrayPrompt } from '@/lib/artifactGeneration'

const MAX_PROMPT_LENGTH = 20_000

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    select: {
      type: true,
      title: true,
      description: true,
      conversation: {
        select: {
          messages: {
            where: {
              provider: {
                in: [
                  'artifact-design-prompt',
                  'artifact-zine-design-prompt',
                  'artifact-generation-prompt',
                  'artifact-generation-user',
                ],
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { content: true, provider: true, createdAt: true },
          },
        },
      },
    },
  })
  if (!artifact) return NextResponse.json({ error: 'Thing not found' }, { status: 404 })

  const messages = artifact.conversation?.messages || []
  const savedDesign = messages.find(message => message.provider === 'artifact-design-prompt')
    || messages.find(message => message.provider === 'artifact-zine-design-prompt')
  const legacy = messages.find(message => message.provider === 'artifact-generation-prompt')
    || messages.find(message => message.provider === 'artifact-generation-user')
  const fallback = [
    `Maintain and improve this ${artifact.type} object.`,
    `Title: ${artifact.title}`,
    artifact.description ? `Description: ${artifact.description}` : '',
  ].filter(Boolean).join('\n\n')
  return NextResponse.json({
    prompt: savedDesign?.content
      || (artifact.type === 'zine'
        ? buildEditableZinePrompt(legacy?.content || fallback)
        : legacy?.content || fallback),
    updatedAt: savedDesign?.createdAt || legacy?.createdAt || null,
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  const { artifactId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: { id: artifactId },
    select: {
      id: true,
      userId: true,
      userProfileId: true,
      conversation: { select: { id: true } },
    },
  })
  if (!artifact || !canManageArtifact(user, artifact.userId, artifact.userProfileId)) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => ({}))
  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  const prompt = sanitizeEditableXrayPrompt(rawPrompt)
  if (!prompt) return NextResponse.json({ error: 'Prompt cannot be empty' }, { status: 400 })
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json({ error: 'Prompt is too long' }, { status: 413 })
  }

  if (!artifact.conversation) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 409 })
  }
  const existing = await prisma.artifactMessage.findFirst({
    where: {
      conversationId: artifact.conversation.id,
      provider: 'artifact-design-prompt',
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  })
  const updated = existing
    ? await prisma.artifactMessage.update({
        where: { id: existing.id },
        data: { content: prompt },
      })
    : await prisma.artifactMessage.create({
        data: {
          conversationId: artifact.conversation.id,
          role: 'system',
          content: prompt,
          provider: 'artifact-design-prompt',
        },
      })
  return NextResponse.json({
    prompt: updated.content,
    updatedAt: new Date(),
  })
}
