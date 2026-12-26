import { NextRequest, NextResponse } from 'next/server'
import { requireUserAICredential } from '@/lib/ai/credentials'
import {
  defaultCuratedModel,
  findCuratedModel,
  type CuratedModelProvider,
} from '@/lib/ai/curatedModels'
import { generateAI } from '@/lib/ai/gateway'
import { AIGatewayError } from '@/lib/ai/types'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import {
  artifactHasCoverMotion,
  cardFaceKindForType,
  coverPromptIsImageLed,
  defaultCardHtml,
  defaultCardImageUrls,
  defaultCardPrompt,
  extractCardImageUrls,
  hostCardImages,
  preferredCoverImageUrl,
  rewriteCardImageUrls,
} from '@/lib/artifactCard'
import {
  cardRebuildSystemPrompt,
  cardPromptForbidsText,
  cardSurgicalSystemPrompt,
  classifyCardPromptDelta,
  heuristicCardDelta,
  pickClassifierModel,
  visibleCardText,
  type CardGenerateMode,
} from '@/lib/artifactCardGenerate'
import {
  cardVariableContext,
  ensureCardImageInHtml,
  expandCardPromptVariables,
  promptHasCardVariable,
  resolveCardVariableImage,
} from '@/lib/artifactCardLayouts'
import {
  extractHtmlDocument,
  isCompleteHtmlDocument,
  sanitizePostgresText,
} from '@/lib/artifacts'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { extractArtifactPreviewImage } from '@/lib/artifactPreviewImage'
import {
  buildPostcardCardHtml,
  postcardKenBurnsSeconds,
  replaceCoverImageInHtml,
  wantsPostcardKenBurns,
} from '@/lib/postcardDocument'
import { pinArtifactUpdatedAt } from '@/lib/artifactFeed'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { personalityAura } from '@/lib/personalityAura'
import { prisma } from '@/lib/prisma'

function defaultCardFaceHtml(input: {
  title: string
  type?: string | null
  coverImageUrl?: string | null
  imageUrls?: string[] | null
  username?: string | null
  slug?: string | null
  avatarUrl?: string | null
  makerAesthetic?: unknown
  animatedCover?: boolean
}) {
  const seed = input.slug || input.username || 'sand'
  const aesthetic = normalizeAesthetic(input.makerAesthetic || null, seed)
  return defaultCardHtml({
    title: input.title,
    type: input.type,
    coverImageUrl: input.coverImageUrl,
    imageUrls: input.imageUrls,
    avatarUrl: getOptimizedAvatarUrl(input.avatarUrl, 'medium') || input.avatarUrl,
    aura: personalityAura(seed),
    aiFacet: aesthetic.aiFacet,
    animatedCover: input.animatedCover,
  })
}

async function persistCardPromptOnly(
  artifactId: string,
  prompt: string,
  updatedAt: Date,
) {
  await prisma.artifact.update({
    where: { id: artifactId },
    data: { cardPrompt: prompt, updatedAt },
  })
  await pinArtifactUpdatedAt(artifactId, updatedAt)
}

async function syncPostcardObjectCover(
  artifact: {
    type: string | null
    currentRevision: { id: string; source: string } | null
    publishedRevision: { id: string; source: string } | null
  },
  coverUrl: string | null | undefined,
) {
  const cover = (coverUrl || '').trim()
  if (artifact.type !== 'postcard' || !cover) return
  const seen = new Set<string>()
  for (const revision of [artifact.currentRevision, artifact.publishedRevision]) {
    if (!revision || seen.has(revision.id)) continue
    seen.add(revision.id)
    if (!/postcard-bg/.test(revision.source || '')) continue
    const next = replaceCoverImageInHtml(revision.source, cover)
    if (next === revision.source) continue
    await prisma.artifactRevision.update({
      where: { id: revision.id },
      data: { source: sanitizePostgresText(next) },
    })
  }
}

export const maxDuration = 120

const MAX_PROMPT = 20_000
const MAX_HTML = 400_000

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
    },
    select: {
      title: true,
      type: true,
      cardPrompt: true,
      cardSource: true,
      publishedRevision: { select: { source: true } },
      userProfile: {
        select: {
          username: true,
          slug: true,
          avatarUrl: true,
          makerAesthetic: true,
        },
      },
    },
  })
  if (!artifact) return NextResponse.json({ error: 'Thing not found' }, { status: 404 })

  const published = artifact.publishedRevision?.source
  const imageUrls = defaultCardImageUrls(artifact.type, published)
  const coverImageUrl = imageUrls[0] || extractArtifactPreviewImage(published)
  const typeLabel = isArtifactPostType(artifact.type)
    ? ARTIFACT_TYPE_LABELS[artifact.type]
    : undefined
  return NextResponse.json({
    prompt: artifact.cardPrompt || defaultCardPrompt({
      title: artifact.title,
      type: artifact.type,
      typeLabel,
      coverImageUrl,
      imageUrls,
    }),
    source: artifact.cardSource || defaultCardFaceHtml({
      title: artifact.title,
      type: artifact.type,
      coverImageUrl,
      imageUrls,
      animatedCover: artifactHasCoverMotion(published),
      ...artifact.userProfile,
    }),
    hasCustomCard: Boolean(artifact.cardSource?.trim() || artifact.cardPrompt?.trim()),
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
      title: true,
      type: true,
      updatedAt: true,
      cardPrompt: true,
      cardSource: true,
      currentRevision: { select: { id: true, source: true } },
      publishedRevision: { select: { id: true, source: true } },
      userProfile: {
        select: {
          username: true,
          slug: true,
          avatarUrl: true,
          makerAesthetic: true,
        },
      },
    },
  })
  if (!artifact || !canManageArtifact(user, artifact.userId, artifact.userProfileId)) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => ({}))
  // Cover edits stay in place — don't bump Artifact.updatedAt / feed order.
  const data: { cardPrompt?: string | null; cardSource?: string | null; updatedAt: Date } = {
    updatedAt: artifact.updatedAt,
  }

  if (body.prompt === null) {
    data.cardPrompt = null
  } else if (typeof body.prompt === 'string') {
    const prompt = sanitizePostgresText(body.prompt.trim())
    if (!prompt) return NextResponse.json({ error: 'Prompt cannot be empty' }, { status: 400 })
    if (prompt.length > MAX_PROMPT) {
      return NextResponse.json({ error: 'Prompt is too long' }, { status: 413 })
    }
    data.cardPrompt = prompt
  }

  if (typeof body.source === 'string') {
    const source = sanitizePostgresText(body.source.trim())
    if (source && isCompleteHtmlDocument(source) && source.length <= MAX_HTML) {
      data.cardSource = source
    } else if (data.cardPrompt === undefined) {
      if (!source) return NextResponse.json({ error: 'HTML cannot be empty' }, { status: 400 })
      if (!isCompleteHtmlDocument(source)) {
        return NextResponse.json({ error: 'Source must be a complete HTML document' }, { status: 400 })
      }
      return NextResponse.json({ error: 'HTML is too large' }, { status: 413 })
    }
  }

  if (body.clear === true) {
    data.cardPrompt = null
    data.cardSource = null
  }

  if (body.generate === true) {
    // Test sends persist:false — preview HTML only until Save commits.
    const persistCard = body.persist !== false && body.persistCard !== false
    const published = artifact.publishedRevision?.source
    const imageUrls = defaultCardImageUrls(artifact.type, published)
    const coverImageUrl = imageUrls[0] || extractArtifactPreviewImage(published)
    const typeLabel = isArtifactPostType(artifact.type)
      ? ARTIFACT_TYPE_LABELS[artifact.type]
      : undefined
    const prompt = typeof body.prompt === 'string' && body.prompt.trim()
      ? sanitizePostgresText(body.prompt.trim())
      : (artifact.cardPrompt || defaultCardPrompt({
        title: artifact.title,
        type: artifact.type,
        typeLabel,
        coverImageUrl,
        imageUrls,
      }))
    if (!prompt) return NextResponse.json({ error: 'Prompt cannot be empty' }, { status: 400 })
    if (prompt.length > MAX_PROMPT) {
      return NextResponse.json({ error: 'Prompt is too long' }, { status: 413 })
    }

    const coverKind = cardFaceKindForType(artifact.type)
    const promptCover = preferredCoverImageUrl({
      prompt,
      previousPrompt: artifact.cardPrompt,
      existingCover: coverImageUrl,
    })
    const { map: promptCoverMap } = promptCover
      ? await hostCardImages([promptCover])
      : { map: new Map<string, string>() }
    const hostedPromptCover = (promptCover && promptCoverMap.get(promptCover)) || promptCover || null
    const imageLedCover = Boolean(
      hostedPromptCover
      && (coverKind === 'postcard' || coverKind === 'cover')
      && coverPromptIsImageLed(prompt),
    )
    if (imageLedCover && hostedPromptCover) {
      const wantsMotion = wantsPostcardKenBurns(prompt)
      const motionSeconds = postcardKenBurnsSeconds(prompt)
      const source = sanitizePostgresText(
        coverKind === 'postcard'
          ? buildPostcardCardHtml({
            title: artifact.title,
            coverImageUrl: hostedPromptCover,
            kenBurns: wantsMotion,
            kenBurnsSeconds: motionSeconds,
          })
          : defaultCardHtml({
            title: artifact.title,
            type: artifact.type,
            coverImageUrl: hostedPromptCover,
            animatedCover: wantsMotion,
            coverMotionSeconds: motionSeconds,
          }),
      )
      const reason = wantsMotion
        ? `Flush cover uses the Image URL with a ${motionSeconds}s Ken Burns animation.`
        : 'Flush cover uses the Image URL from CARD.md.'
      // Image-led factory faces are deterministic — write CARD.md + the face
      // even on Test so leaving the page cannot resurrect the default prompt.
      const frozenUpdatedAt = artifact.updatedAt
      const updated = await prisma.artifact.update({
        where: { id: artifactId },
        data: { cardPrompt: prompt, cardSource: source, updatedAt: frozenUpdatedAt },
        select: { cardPrompt: true, cardSource: true },
      })
      await syncPostcardObjectCover(artifact, hostedPromptCover).catch(() => undefined)
      await pinArtifactUpdatedAt(artifactId, frozenUpdatedAt)
      return NextResponse.json({
        prompt: updated.cardPrompt,
        source: updated.cardSource,
        generated: true,
        persisted: persistCard,
        mode: 'rebuild',
        reason,
        hostedImages: [hostedPromptCover],
      })
    }

    const cardVariableUrl = resolveCardVariableImage({
      publishedSource: artifact.publishedRevision?.source,
      cardSource: artifact.cardSource,
      prompt,
    })
    if (promptHasCardVariable(prompt) && !cardVariableUrl) {
      return NextResponse.json(
        {
          error: 'No image for {card} yet. Add an image URL in CARD.md, or use an object that already has a picture in the page / card face.',
        },
        { status: 400 },
      )
    }

    const forceRebuild = body.rebuild === true || body.forceRebuild === true
      || (
        // New {card} usage should rebuild instead of surgically tweaking old HTML.
        promptHasCardVariable(prompt) && !promptHasCardVariable(artifact.cardPrompt || '')
      )
      || (
        promptHasCardVariable(prompt)
        && Boolean(cardVariableUrl)
        && !(artifact.cardSource || '').includes(cardVariableUrl || '')
      )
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
    if (!unlocked.length) {
      return NextResponse.json(
        { error: 'Add an AI key in settings to generate a card face' },
        { status: 402 },
      )
    }
    const preference = await prisma.aIProviderPreference.findUnique({
      where: { userId: user.id },
      select: { provider: true, model: true },
    })
    const postType = isArtifactPostType(artifact.type) ? artifact.type : 'blank'
    const curated = (
      preference?.provider && preference.model
        ? findCuratedModel(preference.provider, preference.model)
        : null
    ) || defaultCuratedModel(postType, unlocked)
    try {
      await requireUserAICredential({ userId: user.id, provider: curated.provider })
    } catch {
      return NextResponse.json(
        { error: 'Add an AI key in settings to generate a card face' },
        { status: 402 },
      )
    }

    const previousPrompt = artifact.cardPrompt || ''

    let decision = heuristicCardDelta({
      previousPrompt,
      nextPrompt: prompt,
      previousHtml: artifact.cardSource,
      forceRebuild,
    })
    if (!decision) {
      const classifier = pickClassifierModel(unlocked, curated)
      try {
        await requireUserAICredential({ userId: user.id, provider: classifier.provider })
      } catch {
        decision = { mode: 'rebuild', reason: 'Classifier key unavailable — rebuilding.' }
      }
      if (!decision) {
        decision = await classifyCardPromptDelta({
          previousPrompt,
          nextPrompt: prompt,
          title: artifact.title,
          model: classifier,
          userId: user.id,
        })
      }
    }

    const mode: CardGenerateMode = decision.mode
    const promptUrls = extractCardImageUrls(prompt)
    const previousUrls = extractCardImageUrls(previousPrompt)
    const hostedCover = hostedPromptCover
    const newlyRequestedCover = Boolean(
      promptCover
      && hostedCover
      && !previousUrls.includes(promptCover)
      && promptCover !== coverImageUrl,
    )
    const factorySeed = hostedCover && (coverKind === 'postcard' || coverKind === 'cover')
      ? (
        coverKind === 'postcard'
          ? buildPostcardCardHtml({
            title: artifact.title,
            coverImageUrl: hostedCover,
            kenBurns: wantsPostcardKenBurns(prompt),
            kenBurnsSeconds: postcardKenBurnsSeconds(prompt),
          })
          : defaultCardHtml({
            title: artifact.title,
            type: artifact.type,
            coverImageUrl: hostedCover,
            animatedCover: wantsPostcardKenBurns(prompt),
            coverMotionSeconds: postcardKenBurnsSeconds(prompt),
          })
      )
      : ''
    const seedHtml = factorySeed
      || artifact.cardSource
      || defaultCardFaceHtml({
        title: artifact.title,
        type: artifact.type,
        coverImageUrl: hostedCover || coverImageUrl,
        imageUrls,
        animatedCover: artifactHasCoverMotion(published),
        ...artifact.userProfile,
      })
    const seedUrls = extractCardImageUrls(seedHtml)
    // Surgical / new-cover: only host newly referenced images.
    // Full rebuild without a new cover: host prompt + seed URLs.
    const urlsToHost = newlyRequestedCover || mode === 'surgical'
      ? [
          ...promptUrls.filter(url => !previousUrls.includes(url) && !seedUrls.includes(url)),
          ...(hostedCover ? [hostedCover] : []),
          ...(cardVariableUrl ? [cardVariableUrl] : []),
        ]
      : [
          ...promptUrls,
          ...(cardVariableUrl ? [cardVariableUrl] : []),
          ...(hostedCover ? [hostedCover] : []),
          ...seedUrls,
        ]
    const { hosted, map: imageMap } = await hostCardImages(urlsToHost)
    // Ensure seed HTML cloudinary URLs stay usable even if we skipped re-hosting them.
    for (const url of seedUrls) {
      if (/res\.cloudinary\.com\//i.test(url) && !imageMap.has(url)) {
        imageMap.set(url, url)
        if (mode === 'rebuild' && !newlyRequestedCover) hosted.push(url)
      }
    }
    if (cardVariableUrl && /res\.cloudinary\.com\//i.test(cardVariableUrl) && !imageMap.has(cardVariableUrl)) {
      imageMap.set(cardVariableUrl, cardVariableUrl)
      hosted.push(cardVariableUrl)
    }
    const allHosted = [...new Set(hosted)]
    const hostedCardImage = cardVariableUrl
      ? (imageMap.get(cardVariableUrl) || cardVariableUrl)
      : hostedCover
    if (hostedCover) {
      imageMap.set(hostedCover, hostedCover)
      if (promptCover && promptCover !== hostedCover) imageMap.set(promptCover, hostedCover)
    }
    const hostedSeedHtml = rewriteCardImageUrls(
      hostedCover ? replaceCoverImageInHtml(seedHtml, hostedCover) : seedHtml,
      imageMap,
    )
    const expandedPrompt = expandCardPromptVariables(prompt, hostedCardImage)
    const variableBlock = expandedPrompt.imageUrl
      ? cardVariableContext(expandedPrompt.imageUrl)
      : null
    const systemContent = mode === 'surgical'
      ? cardSurgicalSystemPrompt()
      : cardRebuildSystemPrompt()
    const userContent = mode === 'surgical'
      ? [
          `OBJECT TITLE: ${artifact.title}`,
          typeLabel ? `OBJECT TYPE: ${typeLabel}` : '',
          decision.changeSummary
            ? `REQUESTED CHANGE:\n${decision.changeSummary}`
            : null,
          hostedCover && newlyRequestedCover
            ? `NEW COVER IMAGE (canonical; replace the old cover with this exact URL): ${hostedCover}`
            : null,
          variableBlock,
          allHosted.length
            ? `HOSTED IMAGES (optional; prefer URLs already in CURRENT HTML):\n${allHosted.map(url => `- ${url}`).join('\n')}`
            : 'HOSTED IMAGES: none — keep existing image URLs in CURRENT HTML.',
          '',
          'PREVIOUS CARD PROMPT:',
          previousPrompt || '(none)',
          '',
          'NEW CARD PROMPT:',
          expandedPrompt.text,
          '',
          'CURRENT CARD HTML (revise in place):',
          hostedSeedHtml,
        ].filter(Boolean).join('\n')
      : [
          `OBJECT TITLE: ${artifact.title}`,
          typeLabel ? `OBJECT TYPE: ${typeLabel}` : '',
          hostedCover
            ? `AVAILABLE COVER IMAGE (canonical; use this when CARD PROMPT specifies Image): ${hostedCover}`
            : 'AVAILABLE COVER IMAGE: none',
          variableBlock,
          allHosted.length
            ? `HOSTED IMAGES (use only these exact URLs):\n${allHosted.map(url => `- ${url}`).join('\n')}`
            : 'HOSTED IMAGES: none — do not invent remote image URLs; use a typographic masthead instead.',
          '',
          'CARD PROMPT:',
          expandedPrompt.text,
          '',
          'CURRENT CARD HTML (revise freely):',
          hostedSeedHtml,
        ].filter(Boolean).join('\n')

    try {
      let generated = await generateAI({
        provider: curated.provider,
        model: curated.id,
        messages: [
          { role: 'system', content: systemContent },
          { role: 'user', content: userContent },
        ],
        capabilities: ['text', 'long-output'],
        maxOutputTokens: mode === 'surgical' ? 6_000 : 8_000,
        timeoutMs: 90_000,
        credential: { userId: user.id },
      })
      let html = extractHtmlDocument(generated.text) || generated.text.trim()
      if (!isCompleteHtmlDocument(html)) {
        return NextResponse.json({ error: 'Model did not return a complete HTML document' }, { status: 502 })
      }
      // Audit explicit negative constraints. A correction call happens only
      // when the first output demonstrably violated CARD.md.
      if (cardPromptForbidsText(prompt) && visibleCardText(html)) {
        generated = await generateAI({
          provider: curated.provider,
          model: curated.id,
          messages: [
            { role: 'system', content: systemContent },
            { role: 'user', content: userContent },
            { role: 'assistant', content: generated.text },
            {
              role: 'user',
              content: 'Correction required: CARD.md says no text, but your HTML still contains visible words. Return the complete corrected HTML with every visible word removed. Preserve the requested image and motion.',
            },
          ],
          capabilities: ['text', 'long-output'],
          maxOutputTokens: mode === 'surgical' ? 6_000 : 8_000,
          timeoutMs: 90_000,
          credential: { userId: user.id },
        })
        html = extractHtmlDocument(generated.text) || generated.text.trim()
        if (!isCompleteHtmlDocument(html) || visibleCardText(html)) {
          return NextResponse.json(
            { error: 'The cover generator could not satisfy “no text.” No preview was applied.' },
            { status: 502 },
          )
        }
      }
      if (newlyRequestedCover && hostedCover) {
        html = ensureCardImageInHtml(
          replaceCoverImageInHtml(html, hostedCover),
          hostedCover,
        )
      }
      // Model often ignores {card} — force the resolved image into the document.
      if (expandedPrompt.imageUrl) {
        html = ensureCardImageInHtml(html, expandedPrompt.imageUrl)
      }

      // Only host newly emitted remote URLs (skip Cloudinary + URLs we already mapped).
      const emitted = extractCardImageUrls(html).filter(url => (
        !imageMap.has(url)
        && !seedUrls.includes(url)
        && !/res\.cloudinary\.com\//i.test(url)
      ))
      const { map: emittedMap } = emitted.length
        ? await hostCardImages(emitted)
        : { map: new Map<string, string>() }
      const merged = new Map([...imageMap, ...emittedMap])
      const source = sanitizePostgresText(
        rewriteCardImageUrls(
          expandedPrompt.imageUrl
            ? ensureCardImageInHtml(html, merged.get(expandedPrompt.imageUrl) || expandedPrompt.imageUrl)
            : html,
          merged,
        ),
      )
      if (source.length > MAX_HTML) {
        return NextResponse.json({ error: 'Generated HTML is too large' }, { status: 413 })
      }
      if (persistCard) {
        const frozenUpdatedAt = artifact.updatedAt
        const updated = await prisma.artifact.update({
          where: { id: artifactId },
          data: { cardPrompt: prompt, cardSource: source, updatedAt: frozenUpdatedAt },
          select: { cardPrompt: true, cardSource: true },
        })
        await syncPostcardObjectCover(artifact, hostedCover).catch(() => undefined)
        // Cover edits must not reshuffle the home grid.
        await pinArtifactUpdatedAt(artifactId, frozenUpdatedAt)
        return NextResponse.json({
          prompt: updated.cardPrompt,
          source: updated.cardSource,
          generated: true,
          persisted: true,
          mode,
          cardVariable: expandedPrompt.expanded,
          cardImage: expandedPrompt.imageUrl,
          cardImageMissing: expandedPrompt.missing,
          reason: decision.reason,
          changeSummary: decision.changeSummary || null,
          hostedImages: [...new Set(merged.values())],
        })
      }
      await persistCardPromptOnly(artifactId, prompt, artifact.updatedAt).catch(() => undefined)
      // Test preview HTML — face is not committed until Save.
      return NextResponse.json({
        prompt,
        source,
        generated: true,
        persisted: false,
        mode,
        cardVariable: expandedPrompt.expanded,
        cardImage: expandedPrompt.imageUrl,
        cardImageMissing: expandedPrompt.missing,
        reason: decision.reason,
        changeSummary: decision.changeSummary || null,
        hostedImages: [...new Set(merged.values())],
      })
    } catch (error) {
      const gateway = error instanceof AIGatewayError ? error : null
      return NextResponse.json(
        { error: gateway?.message || (error instanceof Error ? error.message : 'Could not generate card') },
        { status: gateway?.status || 502 },
      )
    }
  }

  if (data.cardPrompt === undefined && data.cardSource === undefined) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
  }

  const frozenUpdatedAt = artifact.updatedAt
  const updated = await prisma.artifact.update({
    where: { id: artifactId },
    data: { ...data, updatedAt: frozenUpdatedAt },
    select: { cardPrompt: true, cardSource: true },
  })
  const savedCover = preferredCoverImageUrl({
    prompt: updated.cardPrompt || data.cardPrompt || '',
    previousPrompt: artifact.cardPrompt,
    existingCover: extractCardImageUrls(updated.cardSource || data.cardSource || '', 1)[0] || null,
  })
  await syncPostcardObjectCover(artifact, savedCover).catch(() => undefined)
  // Cover / CARD.md edits must not reshuffle the home grid.
  await pinArtifactUpdatedAt(artifactId, frozenUpdatedAt)
  return NextResponse.json({
    prompt: updated.cardPrompt,
    source: updated.cardSource,
  })
}
