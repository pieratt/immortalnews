import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { resolveAICredential } from '@/lib/ai/credentials'
import { FAL_IMAGE_MODEL, generateFalImage } from '@/lib/ai/fal'
import { FAL_IMAGE_PROVIDER } from '@/lib/ai/types'
import { AIGatewayError } from '@/lib/ai/types'
import { getAuthenticatedArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import { ensureMemberProfile } from '@/lib/memberProfiles'
import { prisma } from '@/lib/prisma'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'
import { recordSandActivity } from '@/lib/sandActivity'

const PUBLIC_USER_PROVIDER = 'public-chat-user'
const PUBLIC_AI_PROVIDER = 'public-chat-ai'

/**
 * Generate an image with the site FAL key (Nano Banana 2), host it on
 * Cloudinary. Chat draws append user + assistant messages; silent callers
 * (Postcard Editor background) skip the thread.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = await getAuthenticatedArtifactUser()
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 })

  const { artifactId } = await params
  const body = await request.json().catch(() => ({}))
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 2_000) : ''
  const imagePrompt = typeof body.imagePrompt === 'string'
    ? body.imagePrompt.trim().slice(0, 1_200)
    : prompt
  const idempotencyKey = typeof body.idempotencyKey === 'string'
    ? body.idempotencyKey.trim().slice(0, 100)
    : ''
  const recordConversation = body.recordConversation !== false
  const aspectRatio = body.aspectRatio === '3:2'
    || body.aspectRatio === '4:3'
    || body.aspectRatio === '16:9'
    || body.aspectRatio === '1:1'
    || body.aspectRatio === 'auto'
    ? body.aspectRatio
    : '3:2'
  const actingAsProfileId = Number.isInteger(body.actingAsProfileId)
    ? Number(body.actingAsProfileId)
    : null

  if (actingAsProfileId && actingAsProfileId !== user.profile?.id && !isSiteAdmin(user)) {
    return NextResponse.json({ error: 'Only an admin can post as another member' }, { status: 403 })
  }
  if (!prompt || !imagePrompt) {
    return NextResponse.json({ error: 'Describe the image you want' }, { status: 400 })
  }
  if (!idempotencyKey) {
    return NextResponse.json({ error: 'An idempotency key is required' }, { status: 400 })
  }

  const [artifact, asker] = await Promise.all([
    prisma.artifact.findFirst({
      where: {
        id: artifactId,
        visibility: { in: ['public', 'unlisted'] },
        publishedRevisionId: { not: null },
      },
      include: {
        userProfile: { select: { id: true, username: true, slug: true } },
        conversation: { select: { id: true } },
      },
    }),
    actingAsProfileId
      ? prisma.userProfile.findUnique({
          where: { id: actingAsProfileId },
          select: { id: true, userId: true, username: true, slug: true },
        })
      : user.profile
        ? Promise.resolve(user.profile)
        : ensureMemberProfile(user),
  ])

  if (!artifact?.conversation) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
  }
  if (!asker) {
    return NextResponse.json({ error: 'Posting profile not found' }, { status: 404 })
  }

  let falKey = ''
  try {
    falKey = await resolveAICredential({
      provider: 'fal',
      userId: user.id,
      allowServiceCredential: true,
    })
  } catch (error) {
    if (error instanceof AIGatewayError) {
      return NextResponse.json(
        {
          error: error.code === 'credential_required'
            ? 'Add your FAL.ai API key in Settings to generate images.'
            : error.message,
          code: error.code,
          provider: FAL_IMAGE_PROVIDER,
          model: FAL_IMAGE_MODEL,
        },
        { status: error.status },
      )
    }
    throw error
  }

  try {
    const generated = await generateFalImage({
      apiKey: falKey,
      prompt: imagePrompt,
      aspectRatio,
    })
    const remote = await fetch(generated.url, { signal: AbortSignal.timeout(30_000) })
    if (!remote.ok) {
      return NextResponse.json({ error: 'Could not download the generated image' }, { status: 502 })
    }
    const bytes = Buffer.from(await remote.arrayBuffer())
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 32)
    const mime = remote.headers.get('content-type') || generated.contentType || 'image/jpeg'
    const uploaded = await cloudinaryUploadBytes(bytes, mime, hash, 'wvrld/sand-posts')

    if (!recordConversation) {
      return NextResponse.json({
        imageUrl: uploaded.secureUrl,
        provider: FAL_IMAGE_PROVIDER,
        model: FAL_IMAGE_MODEL,
        idempotencyKey,
      }, { status: 201 })
    }

    const assistantContent = `![${imagePrompt.slice(0, 80)}](${uploaded.secureUrl})`

    const userMessage = await prisma.artifactMessage.create({
      data: {
        conversationId: artifact.conversation.id,
        role: 'user',
        content: prompt,
        provider: PUBLIC_USER_PROVIDER,
        authorUserId: user.id,
        authorProfileId: asker.id,
        speakerProfileId: asker.id,
      },
    })

    const assistantMessage = await prisma.artifactMessage.create({
      data: {
        conversationId: artifact.conversation.id,
        role: 'assistant',
        content: assistantContent,
        provider: PUBLIC_AI_PROVIDER,
        model: FAL_IMAGE_MODEL,
        speakerProfileId: artifact.userProfile.id,
      },
    })

    await prisma.artifact.update({
      where: { id: artifact.id },
      data: { updatedAt: new Date() },
    })

    await recordSandActivity({
      type: 'posted',
      actorUserId: user.id,
      targetProfileId: artifact.userProfile.id,
      targetArtifactId: artifact.id,
      targetMessageId: userMessage.id,
      metadata: {
        excerpt: prompt.slice(0, 160),
        actorUsername: asker.username,
        artifactTitle: artifact.title,
        artifactSlug: artifact.slug,
        ownerSlug: artifact.userProfile.slug,
        image: true,
      },
    }).catch(() => undefined)

    return NextResponse.json({
      userMessage,
      assistantMessage,
      imageUrl: uploaded.secureUrl,
      provider: FAL_IMAGE_PROVIDER,
      model: FAL_IMAGE_MODEL,
      idempotencyKey,
    }, { status: 201 })
  } catch (error) {
    if (error instanceof AIGatewayError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          provider: FAL_IMAGE_PROVIDER,
          model: FAL_IMAGE_MODEL,
        },
        { status: error.status },
      )
    }
    console.error('FAL image generation failed', {
      artifactId,
      userId: user.id,
      message: error instanceof Error ? error.message : 'unknown',
    })
    return NextResponse.json({ error: 'Image generation failed' }, { status: 500 })
  }
}
