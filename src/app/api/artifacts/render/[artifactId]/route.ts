import { NextRequest, NextResponse } from 'next/server'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import { EMBED_FRAME_ORIGINS, injectEmbeds, MISSING_MEDIA_STYLE, repairUnreliableFrames } from '@/lib/embeds'
import { injectSandLinkBridge } from '@/lib/sandLinkBridge'
import { applySandStateDisplay } from '@/lib/sandState'
import { readArtifactState } from '@/lib/sandStateStore'
import { renderInquiryArtifact, type InquiryTheme } from '@/lib/inquiryArtifacts'
import { makerFontStack, normalizeAesthetic, SAND_ARTIFACT_AESTHETIC } from '@/lib/makerAesthetic'
import { applyPostcardPostmark } from '@/lib/postcardDocument'
import { injectPostcardDirectory } from '@/lib/postcardDirectory'
import { applyPostcardSignature, resolvePostcardSignature } from '@/lib/postcardSignature'
import { sandDisplayTitle } from '@/lib/siteProfile'

/**
 * frame-src is computed per document: the embed-provider allowlist plus the
 * origins of any direct iframes the document itself carries. Zine pages frame
 * sites we verified as frameable at generation time; without their origins
 * here the browser would block them into grey boxes.
 */
function artifactCsp(source: string, connectOrigin?: string) {
  const frameOrigins = new Set(EMBED_FRAME_ORIGINS)
  for (const match of source.matchAll(/<iframe[^>]+src=["'](https:\/\/[^"']+)["']/gi)) {
    try {
      frameOrigins.add(new URL(match[1]).origin)
    } catch { /* skip malformed src */ }
  }
  const connect = connectOrigin && connectOrigin !== 'null'
    ? `connect-src 'self' ${connectOrigin}`
    : "connect-src 'none'"
  return [
    "default-src 'none'",
    // 'self' covers the /api/favicon proxy the sticker-tint sampler loads
    // from (plain https: misses it on http localhost dev).
    "img-src 'self' data: blob: https:",
    'media-src data: blob: https:',
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "script-src 'unsafe-inline'",
    "font-src 'self' data: https://fonts.gstatic.com",
    connect,
    `frame-src ${[...frameOrigins].join(' ')}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const wantDraft = request.nextUrl.searchParams.get('draft') === '1'
  const artifact = await prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    include: {
      publishedRevision: { select: { id: true, source: true } },
      currentRevision: { select: { id: true, source: true } },
      userProfile: { select: { username: true, slug: true, title: true, location: true, makerAesthetic: true } },
    },
  })

  if (!artifact?.publishedRevision) {
    return new NextResponse('Thing not found', { status: 404 })
  }

  // Makers preview Test drafts (current) while the public still sees published.
  let revisionSource = artifact.publishedRevision.source
  if (wantDraft && artifact.currentRevision?.source) {
    const viewer = await getAuthenticatedArtifactUser()
    if (viewer && canManageArtifact(viewer, artifact.userId, artifact.userProfileId)) {
      revisionSource = artifact.currentRevision.source
    }
  }

  // Every object starts from Sand's midnight baseline. Because this stylesheet
  // is inserted first, an object that explicitly defines another theme wins.
  const aesthetic = SAND_ARTIFACT_AESTHETIC
  const theme: InquiryTheme = {
    bg: aesthetic.bg,
    surface: aesthetic.surface,
    text: aesthetic.text,
    accent: aesthetic.accent,
    font: makerFontStack(aesthetic.font),
  }

  const sourceNumberMatch = /^from-post-(\d+)$/.exec(artifact.slug)
  const sourceNumber = sourceNumberMatch ? Number(sourceNumberMatch[1]) : null
  const sourcePost = sourceNumber !== null && ['from-post-20', 'from-post-29'].includes(artifact.slug)
    ? await prisma.post.findFirst({
        where: {
          userProfileId: artifact.userProfileId,
          OR: [{ publicNumber: sourceNumber }, { id: sourceNumber }],
        },
        select: {
          comment: true,
          replies: {
            where: { urlId: { not: null } },
            orderBy: { createdAt: 'asc' },
            select: {
              url: {
                select: {
                  url: true,
                  title: true,
                  description: true,
                  image1: true,
                },
              },
            },
          },
        },
      })
    : null

  const inquirySource = sourcePost
    ? renderInquiryArtifact({
        slug: artifact.slug,
        ownerHandle: artifact.userProfile.username,
        prompt: sourcePost.comment,
        links: sourcePost.replies.flatMap(reply => reply.url
          ? [{
              url: reply.url.url,
              title: reply.url.title,
              description: reply.url.description,
              image: reply.url.image1,
            }]
          : []),
        theme,
      })
    : null

  // Stored artifacts get the maker theme as a low-priority default layer,
  // injected at the top of <head> so the object's prompt-authored design wins.
  // Gallery layout belongs to its generated document; never override it here.
  // color-scheme: dark — never "light dark". A light-capable scheme makes
  // Chromium paint an opaque gray/white plate behind transparent iframes,
  // which covers the host Scroll gradient / black page wash.
  const themeDefaults = `<style data-maker-theme>:root{color-scheme:dark;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.16) transparent}html,body{background:transparent!important;background-color:transparent!important}body{color:${theme.text};font-family:${theme.font}}a{color:${theme.accent}}html::-webkit-scrollbar,body::-webkit-scrollbar{width:5px;height:5px}html::-webkit-scrollbar-track,body::-webkit-scrollbar-track{background:transparent}html::-webkit-scrollbar-thumb,body::-webkit-scrollbar-thumb{border-radius:999px;background:rgba(255,255,255,.14)}html::-webkit-scrollbar-thumb:hover,body::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.28)}</style>${MISSING_MEDIA_STYLE}`
  const storedSource = artifact.type === 'postcard'
    ? applyPostcardPostmark(
      applyPostcardSignature(
        injectPostcardDirectory(revisionSource),
        resolvePostcardSignature(
          normalizeAesthetic(artifact.userProfile.makerAesthetic).postcardSignature,
          sandDisplayTitle(
            artifact.userProfile.title,
            artifact.userProfile.username,
            artifact.userProfile.slug,
          ),
        ),
      ),
      artifact.userProfile.location || '',
      new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        .format(artifact.createdAt)
        .replace(',', ''),
      artifact.id,
    )
    : revisionSource
  const themedStored = /<head[^>]*>/i.test(storedSource)
    ? storedSource.replace(/<head[^>]*>/i, match => `${match}${themeDefaults}`)
    : `${themeDefaults}${storedSource}`

  const embeddedSource = injectSandLinkBridge(
    await repairUnreliableFrames(
      await injectEmbeds(inquirySource || themedStored),
    ),
    artifact.id,
  )
  const hasObjectMemory = /data-sand-(?:state|increment)=/.test(embeddedSource)
  let paintedSource = embeddedSource
  if (hasObjectMemory) {
    try {
      paintedSource = applySandStateDisplay(
        embeddedSource,
        await readArtifactState(artifact.id),
      )
    } catch {
      paintedSource = embeddedSource
    }
  }
  // Objects live on Sand's fixed page atmosphere. Their document canvas must
  // remain transparent so only the contents scroll inside the iframe; a
  // generated body color must not cover the parent gradient.
  const transparentCanvas = '<style data-sand-transparent-canvas>:root{color-scheme:dark}html,body{background:transparent!important;background-color:transparent!important}.card-banner{display:block!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;grid-template-columns:none!important}</style>'
  const source = /<\/head>/i.test(paintedSource)
    ? paintedSource.replace(/<\/head>/i, `${transparentCanvas}</head>`)
    : `${transparentCanvas}${paintedSource}`

  return new NextResponse(source, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': artifactCsp(source, request.nextUrl.origin),
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Cache-Control': hasObjectMemory
        ? 'private, no-store'
        : 'public, max-age=60, stale-while-revalidate=300',
    },
  })
}
