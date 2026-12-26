import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import {
  beginGenerationAttempt,
  clearGenerationAttemptSignal,
  failGenerationAttempt,
  generationAttemptSignal,
  requestIpHash,
  setGenerationStage,
} from '@/lib/ai/attempts'
import { isMissingUserCredentialError, requireUserAICredential, resolveAICredential } from '@/lib/ai/credentials'
import { generateFalImage } from '@/lib/ai/fal'
import { generateAI } from '@/lib/ai/gateway'
import { AIGatewayError, type AIProvider } from '@/lib/ai/types'
import { prisma } from '@/lib/prisma'
import {
  descriptionFromMakerNote,
  extractHtmlDocument,
  isCompleteHtmlDocument,
  isInventedPostcardDescription,
  isPlaceholderArtifactTitle,
  replaceHtmlTitle,
  sanitizePostgresText,
  titleFromHtml,
  titleFromLinkAssets,
  titleFromMakerNote,
} from '@/lib/artifacts'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import {
  buildArtifactSystemPrompt,
  buildEditableArticlePrompt,
  buildEditableGalleryPrompt,
  buildEditablePagePrompt,
  buildEditablePostcardPrompt,
  buildEditableScrollPrompt,
  buildEditableZinePrompt,
  extractMakerIntent,
} from '@/lib/artifactGeneration'
import { replaceMakerIntent } from '@/lib/artifactMakerIntent'
import {
  confinePostcardBackgroundPrompt,
  postcardBackgroundImageAsk,
  postcardIntentBackgroundLine,
} from '@/lib/postcardEditor'
import { runPostcardIntake, shouldRunPostcardIntake } from '@/lib/postcardIntake'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import {
  buildPostcardCardHtml,
  buildPostcardHtml,
  clearLeakedPostcardInstructionDescription,
  extractPostcardCoverFromHtml,
  extractPostcardDescriptionFromHtml,
  postcardKenBurnsSeconds,
  replaceCoverImageInHtml,
  replacePostcardVisibleTitle,
  wantsPostcardKenBurns,
} from '@/lib/postcardDocument'
import { extractPostcardThemeFromIntent } from '@/lib/postcardTheme'
import { buildScrollHtml } from '@/lib/scrollDocument'
import { ensureMasterOverridesHydrated } from '@/lib/artifactMasterLive'
import {
  applyMasterShellToHtml,
  masterShellContext,
  readMasterShell,
} from '@/lib/artifactShell'
import {
  defaultCuratedModel,
  findCuratedModel,
  FLAGSHIP_TYPES,
  type CuratedModel,
  type CuratedModelProvider,
} from '@/lib/ai/curatedModels'
import { cloudinaryUploadBytes } from '@/lib/cloudinaryUpload'
import {
  extractLabeledCoverUrls,
  hostCardImages,
  looksLikeCardImageUrl,
  preferredCoverImageUrl,
} from '@/lib/artifactCard'
import {
  cardVariableContext,
  ensureCardHeaderLayout,
  expandCardPromptVariables,
  promptHasCardVariable,
  resolveCardVariableImage,
  stripCardMemoryFromHtml,
} from '@/lib/artifactCardLayouts'
import {
  OBJECT_SURGICAL_PATCH_MIN_HTML,
  applyObjectHtmlPatches,
  classifyObjectPromptDelta,
  heuristicObjectDelta,
  objectSurgicalPatchSystemPrompt,
  objectSurgicalSystemAddon,
  parseObjectHtmlPatches,
  pickObjectClassifierModel,
  planStructureHtmlTest,
  type ObjectDeltaDecision,
} from '@/lib/artifactObjectDelta'
import { normalizeAesthetic, SAND_ARTIFACT_AESTHETIC } from '@/lib/makerAesthetic'
import {
  extractPostcardSignatureFromIntent,
  isCustomPostcardSignature,
  resolvePostcardSignature,
} from '@/lib/postcardSignature'
import { sandDisplayTitle } from '@/lib/siteProfile'
import { isArtifactPostType, isRetiredArtifactType } from '@/lib/artifactTypes'
import { normalizeLinkPreviews, resolveZineLink, type ZineLinkAsset } from '@/lib/embeds'
import {
  extractCollectionUrlsFromHtml,
  extractHttpUrls,
  normalizeCollectionUrl,
  pruneSurfToVerifiedUrls,
  stripUrlsFromMetadata,
  wantsCollectionResearch,
} from '@/lib/sandClosedCollection'
import {
  buildGalleryFormThemes,
  buildGalleryHtml,
  buildGalleryWebHtml,
  collectGalleryFormTags,
  DEFAULT_GALLERY_LAYOUT,
  DIRECT_GALLERY_SOURCES,
  dedupeGalleryImages,
  extractGalleryDocumentFromHtml,
  extractGalleryLayoutHints,
  extractGallerySocialHints,
  galleryImageDedupeKey,
  gatherGalleryImages,
  normalizeGalleryLayoutSpec,
  type GalleryCuratedPage,
  type GalleryFormCluster,
  type GalleryFormTheme,
  type GalleryImage,
  type GalleryLayoutSpec,
  type GalleryPlanHints,
  type GalleryTopicKind,
} from '@/lib/galleryImages'
import { buildGalleryFormThemesFromEmbeddings } from '@/lib/galleryFormEmbeddings'
import {
  formatResearchAuditSeedContext,
  gatherResearchAuditSeeds,
} from '@/lib/researchAuditSources'
import {
  RESEARCH_WEB_SEARCH_BLOCKED_DOMAINS,
  scrubResearchScraperLinks,
} from '@/lib/researchCitationHygiene'

/**
 * Rehost CSE / social CDN hits that often 403 in the browser. Keep API-stable
 * hosts as-is. Works across all pages of a gallery-web at once so each URL is
 * fetched and uploaded exactly once, in bounded chunks — a full web can carry
 * 250+ search-CDN images and an unbounded Promise.all would hammer both the
 * origin hosts and Cloudinary.
 */
async function mirrorGalleryPages(
  pages: GalleryImage[][],
  onProgress?: (done: number, total: number) => Promise<void> | void,
): Promise<GalleryImage[][]> {
  const needsMirror = (image: GalleryImage) =>
    ['google', 'web', 'serper', 'twitter', 'substack'].includes(image.source)
    && !image.url.includes('res.cloudinary.com')
  const targets = [...new Set(pages.flat().filter(needsMirror).map(image => image.url))]
  const hosted = new Map<string, string | null>()
  const CHUNK = 12
  for (let start = 0; start < targets.length; start += CHUNK) {
    const chunk = targets.slice(start, start + CHUNK)
    const results = await Promise.all(
      chunk.map(url => mirrorImageToCloudinary(url, 'wvrld/gallery-assets')),
    )
    chunk.forEach((url, index) => hosted.set(url, results[index]))
    await onProgress?.(Math.min(start + CHUNK, targets.length), targets.length)
  }
  return pages.map(page => page.flatMap(image => {
    if (!needsMirror(image)) return [image]
    const mirroredUrl = hosted.get(image.url)
    return mirroredUrl ? [{ ...image, url: mirroredUrl }] : []
  }))
}

type VerifiedResearchImage = {
  title: string
  url: string
  sourcePage: string
}

export const maxDuration = 300

/**
 * The render CSP allowlists frame origins by scanning the static HTML, so an
 * iframe the script conjures at runtime is always blocked into a grey error
 * box. Catch the two ways scripts build frames: createElement and HTML-string
 * injection.
 */
function scriptBuildsIframes(source: string) {
  if (/createElement\(\s*["'`]iframe["'`]\s*\)/i.test(source)) return true
  if (/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\s*[=(][^;]{0,500}<iframe/i.test(source)) return true
  // A src-less static iframe means the script assigns src at runtime — the
  // lazy-load-by-script pattern. Those URLs never enter the CSP scan, so the
  // frame greys out whenever no sibling static iframe shares the origin.
  return /<iframe(?![^>]*\ssrc=)[^>]*>/i.test(source)
}

/**
 * Models often lazy-load frames via JS (`createElement('iframe')` or a
 * src-less `<iframe>` filled later). The sandbox CSP only allowlists origins
 * found in static HTML, so those frames become grey boxes. Promote any
 * script-assigned `src` onto matching static tags, then neutralize remaining
 * dynamic frame construction.
 */
function repairDynamicIframes(source: string) {
  let next = source

  const assignments = [
    ...source.matchAll(
      /(?:getElementById\(\s*["']([^"']+)["']\s*\)|querySelector\(\s*["']#([^"']+)["']\s*\))[\s\S]{0,160}?\.src\s*=\s*["'](https:\/\/[^"']+)["']/gi,
    ),
  ]
  for (const match of assignments) {
    const id = match[1] || match[2]
    const url = match[3]
    if (!id || !url) continue
    const esc = escapeRegExp(id)
    next = next.replace(
      new RegExp(`(<iframe\\b)(?![^>]*\\ssrc=)([^>]*\\sid=["']${esc}["'][^>]*?)(/?>)`, 'i'),
      `$1$2 src="${url}" loading="lazy"$3`,
    )
  }

  // Neutralize runtime frame factories — static units (data-embed / iframe src)
  // should already carry the media; a script-made frame would only grey-box.
  next = next.replace(/createElement\(\s*["'`]iframe["'`]\s*\)/gi, 'createElement("div")')
  next = next.replace(/<iframe\b(?![^>]*\ssrc=)[^>]*>\s*<\/iframe>/gi, '')
  next = next.replace(/<iframe\b(?![^>]*\ssrc=)[^>]*\/?>/gi, '')

  return next
}

const IFRAME_STATIC_REMINDER = [
  'REJECTED: the previous HTML built or sourced iframes with JavaScript.',
  'The sandbox blocks those into grey boxes.',
  'Rewrite the complete HTML document so every media unit is already in the static markup:',
  '- EMBED → <div data-embed="URL"></div> with the exact URL',
  '- IFRAME → <iframe src="URL" loading="lazy"> with the exact URL in the tag',
  '- CARD → a static preview card (no iframe)',
  'Script may only toggle classes/visibility. Never createElement("iframe"), never assign iframe.src, never inject iframe HTML strings.',
].join(' ')

function scriptRecreatesStaticId(source: string) {
  const staticIds = new Set(
    [...source.matchAll(/<[^>]+\sid=["']([^"']+)["']/gi)].map(match => match[1]),
  )
  const assignedIds = [
    ...[...source.matchAll(/\.id\s*=\s*["']([^"']+)["']/g)].map(match => match[1]),
    ...[...source.matchAll(/setAttribute\(\s*["']id["']\s*,\s*["']([^"']+)["']/g)].map(match => match[1]),
  ]
  return assignedIds.find(id => staticIds.has(id)) || null
}

/**
 * Draw the cover art a postcard note asked for (its labeled `background:`
 * line) with FAL, hosted on Cloudinary — same key resolution and folder as
 * the editor's Generate button. Null on any failure: the build then ships
 * with no cover, exactly like today, and the editor can draw one later.
 */
async function drawPostcardCoverArt(
  userId: string,
  backgroundLine: string,
): Promise<string | null> {
  const brief = confinePostcardBackgroundPrompt(backgroundLine)
  if (!brief) return null
  // Two tries: the initial build is the only automatic chance to paint the
  // cover, so one transient FAL/network blip must not ship the default face.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const apiKey = await resolveAICredential({
        provider: 'fal',
        userId,
        allowServiceCredential: true,
      })
      const generated = await generateFalImage({
        apiKey,
        prompt: brief,
        aspectRatio: '3:2',
      })
      const hosted = await mirrorImageToCloudinary(generated.url, 'wvrld/sand-posts')
      if (hosted) return hosted
      console.error('Postcard cover draw failed', {
        userId,
        attempt,
        message: 'cover mirror returned null',
      })
    } catch (error) {
      // Soft failure by design (card ships coverless), but never silent — a
      // missing FAL key looked like "intake ignored my art direction".
      console.error('Postcard cover draw failed', {
        userId,
        attempt,
        code: error instanceof AIGatewayError ? error.code : undefined,
        message: error instanceof Error ? error.message : String(error),
      })
      // A bad key fails identically on retry — do not double-bill the wait.
      if (
        error instanceof AIGatewayError
        && (error.code === 'credential_required' || error.code === 'credential_invalid')
      ) break
    }
  }
  return null
}

/** Rehost a third-party image on Cloudinary; null when it can't be fetched. */
async function mirrorImageToCloudinary(url: string, folder: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Wvrld/1.0 (artifact image mirroring)' },
      signal: AbortSignal.timeout(15_000),
    })
    const mime = response.headers.get('content-type') || ''
    if (!response.ok || !mime.startsWith('image/')) return null
    const bytes = Buffer.from(await response.arrayBuffer())
    const hash = createHash('sha256').update(bytes).digest('hex')
    const uploaded = await cloudinaryUploadBytes(bytes, mime, hash, folder)
    return uploaded.secureUrl
  } catch {
    return null
  }
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Remove an image that failed verification: the innermost <figure> wrapping
 * it (so its caption goes too), a gallery .tile / preview .node that only
 * existed for that image, or just the <img> tag when it stands alone.
 * A quietly smaller document beats a broken image or a failed build.
 */
function dropImageFromDocument(source: string, url: string): string {
  const escaped = escapeRegExp(url)
  const figure = new RegExp(
    `<figure\\b(?:(?!<figure\\b|</figure>)[\\s\\S])*?${escaped}(?:(?!<figure\\b)[\\s\\S])*?</figure>`,
    'i',
  )
  if (figure.test(source)) return source.replace(figure, '')
  const tile = new RegExp(
    `<a\\b[^>]*\\bclass=["'][^"']*\\btile\\b[^"']*["'][^>]*>\\s*<img\\b[^>]*${escaped}[^>]*>[\\s\\S]*?</a>`,
    'gi',
  )
  const withoutTile = source.replace(tile, '')
  if (withoutTile !== source) return withoutTile
  return source.replace(new RegExp(`<img\\b[^>]*${escaped}[^>]*>`, 'gi'), '')
}

/** Conversation message that caches verified zine link assets across rebuilds. */
const ZINE_ASSETS_PROVIDER = 'artifact-zine-assets'

function parseZineAssetCache(content: string | undefined): Map<string, ZineLinkAsset> {
  const cache = new Map<string, ZineLinkAsset>()
  try {
    for (const [sourceUrl, asset] of Object.entries(JSON.parse(content || '{}'))) {
      if (asset && typeof asset === 'object') cache.set(sourceUrl, asset as ZineLinkAsset)
    }
  } catch { /* an unreadable cache just means re-verifying everything */ }
  return cache
}

/**
 * Unfurl every URL in a zine link dump, preserving paste order. Media hosts
 * become real embeds; other pages get a live header check to see whether we
 * can frame them directly; blocked pages fall back to preview cards with
 * their OG image mirrored to Cloudinary so nothing hotlinks or 403s later.
 *
 * URLs already verified on a previous build are reused from the cache (keyed
 * by the pasted URL, since resolution may rewrite asset.url to a redirect
 * target); only genuinely new links pay the unfurl-and-mirror cost.
 */
async function zineLinkAssets(urlList: string[], cache: ReadonlyMap<string, ZineLinkAsset>) {
  // Explicit allowlist only — never regex a design prompt / OG dump for extras.
  const urls = [...new Set(urlList.filter(url => /^https?:\/\//i.test(url)))].slice(0, 32)
  // Re-resolve both new links and stale image-less cache rows. This lets an
  // API/extension improvement recover a preview that an older build missed.
  const resolveUrls = urls.filter(url => !cache.get(url)?.image)
  const resolved = new Map(await Promise.all(resolveUrls.map(async url => {
    const prior = cache.get(url)
    const next = await resolveZineLink(url)
    return [url, {
      ...next,
      title: next.title || prior?.title || null,
      description: next.description || prior?.description || null,
      image: next.image || prior?.image || null,
    }] as const
  })))
  // Browser/Iframely rows are seeded into `cache`, and older cache entries may
  // predate image mirroring. Rehost every third-party preview—not just freshly
  // server-resolved rows—so generated HTML never hotlinks an expiring or
  // referrer-protected OG URL. If Cloudinary cannot fetch an image that a
  // browser/API can, retain the absolute original and rely on the generated
  // host-tile onerror fallback rather than throwing away a usable NASA/etc.
  // preview.
  const entries = (await Promise.all(urls.map(async url => {
    const source = resolved.get(url) || cache.get(url)
    if (!source) return null
    const asset = { ...source }
    if (asset.image && !asset.image.includes('res.cloudinary.com')) {
      let imageUrl = asset.image
      try {
        imageUrl = new URL(asset.image, asset.url || url).toString()
      } catch {
        imageUrl = ''
      }
      const mirrored = imageUrl
        ? await mirrorImageToCloudinary(imageUrl, 'wvrld/zine-assets')
        : null
      asset.image = mirrored || imageUrl || null
    }
    return [url, asset] as const
  }))).filter((entry): entry is readonly [string, ZineLinkAsset] => Boolean(entry))
  const changedCount = entries.filter(([url, asset]) => (
    JSON.stringify(cache.get(url) || null) !== JSON.stringify(asset)
  )).length
  return {
    assets: entries.map(([, asset]) => asset),
    entries,
    newCount: changedCount,
  }
}

/**
 * Group assets into Surf/zine pages. Each link is its own PAGE entry —
 * playlists, albums, tracks, and videos all play one-at-a-time in the deck.
 */
function groupZinePages(assets: ZineLinkAsset[]): ZineLinkAsset[][] {
  return assets.map(asset => [asset])
}

function zinePageContext(pages: ZineLinkAsset[][]): string {
  // Strip URLs from title/description — YouTube OG text often lists Bandcamp /
  // Instagram / artist sites, and models promote those into extra PAGE rows.
  const assetLines = (asset: ZineLinkAsset, indent: string) => [
    `${indent}URL: ${asset.url}`,
    asset.title
      ? `${indent}TITLE: ${stripUrlsFromMetadata(asset.title.replace(/\s+/g, ' ')).slice(0, 160)}`
      : '',
    asset.description
      ? `${indent}DESCRIPTION: ${stripUrlsFromMetadata(asset.description.replace(/\s+/g, ' ')).slice(0, 240)}`
      : '',
    asset.image ? `${indent}IMAGE: ${asset.image}` : '',
  ].filter(Boolean)
  return pages.map((page, index) => {
    if (page.length > 1) {
      return [
        `- PAGE ${index + 1} · SPOTIFY TRACKS — consecutive tracks on one page; stack compact embeds under one quiet headline:`,
        ...page.flatMap(asset => [
          `  · KIND: ${asset.kind.toUpperCase()} · HOST: ${asset.host}`,
          ...assetLines(asset, '    '),
        ]),
      ].join('\n')
    }
    const asset = page[0]
    return [
      `- PAGE ${index + 1} · KIND: ${asset.kind.toUpperCase()} · HOST: ${asset.host || 'unknown'}`,
      ...assetLines(asset, '  '),
    ].join('\n')
  }).join('\n')
}

/** Composer scaffold lines — noise for an image search / topic extract. */
const RESEARCH_SCAFFOLDS = [
  'Research this person on the web and write a Primer presenting the findings with direct source links and clear uncertainty.',
  // Former product name — still strip from older prompts.
  'Research this person on the web and write a Headshot presenting the findings with direct source links and clear uncertainty.',
  'Research this topic on the web and write an article presenting the findings with direct source links and clear uncertainty.',
]

function researchTopic(prompt: string) {
  let topic = extractMakerIntent(prompt)
  for (const scaffold of RESEARCH_SCAFFOLDS) {
    topic = topic.replace(scaffold, ' ')
  }
  return topic.replace(/\s+/g, ' ').trim()
}

/**
 * A Commons file is only offered to the model when its title actually shares
 * words with the topic. A bare keyword search matches on file descriptions
 * too, which is how unrelated PDFs ended up presented as subject images.
 */
function relatedToTopic(title: string, topic: string) {
  const tokens = [...new Set(
    topic.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)
    || topic.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)
    || [],
  )]
  if (tokens.length === 0) return false
  const haystack = title.toLowerCase()
  const hits = tokens.filter(token => haystack.includes(token)).length
  return hits >= Math.max(1, Math.ceil(tokens.length / 2))
}

/**
 * Expand a gallery topic into search phrases that stay on the named subject.
 * Do not paraphrase pop culture / people / brands into museum analogies.
 */
const GALLERY_TOPIC_KINDS: ReadonlySet<string> = new Set([
  'anime-manga', 'film-tv', 'games', 'music', 'fine-art', 'photo', 'general',
])

/** A related concept the planner proposed: one future page of the gallery-web. */
type GalleryConceptPlan = {
  name: string
  /** The labeled relationship from the hub subject to this concept. */
  edge: string
  queries: string[]
  hints: GalleryPlanHints
}

function parseGalleryKind(value: unknown): GalleryTopicKind {
  return typeof value === 'string' && GALLERY_TOPIC_KINDS.has(value)
    ? value as GalleryTopicKind
    : 'general'
}

function parseFandomWiki(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{1,60}$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : null
}

function parseTwitterHandle(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim().replace(/^@/, '')
  return /^[A-Za-z0-9_]{1,15}$/.test(clean) ? clean : null
}

function parseSubstackPublication(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const clean = value.trim().replace(/^@/, '').toLowerCase()
    .replace(/\.substack\.com$/i, '')
  return /^[a-z0-9][a-z0-9-]{1,60}$/.test(clean) ? clean : null
}

function parseQueryList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(
    value.filter((item): item is string => typeof item === 'string' && item.trim().length >= 2)
      .map(item => item.trim()),
  )].slice(0, max)
}

async function gallerySearchPlan(opts: {
  seedImageUrl: string | null
  text: string
  provider: AIProvider
  model: string
  userId: string
  signal?: AbortSignal
}): Promise<{ title: string; queries: string[]; hints: GalleryPlanHints; related: GalleryConceptPlan[] }> {
  const fallbackText = opts.text.replace(/https?:\/\/\S+/g, '').trim() || 'images'
  const fromText = extractGallerySocialHints(opts.text)
  const fallback = {
    title: fallbackText.slice(0, 80) || 'Moodboard',
    queries: [fallbackText],
    hints: {
      kind: 'general' as GalleryTopicKind,
      twitterHandle: fromText.twitterHandle,
      substackPublication: fromText.substackPublication,
    },
    related: [] as GalleryConceptPlan[],
  }
  if (!opts.seedImageUrl && fallbackText.length < 2) return fallback
  try {
    const generated = await generateAI({
      provider: opts.provider,
      model: opts.model,
      responseFormat: 'json',
      capabilities: opts.seedImageUrl ? ['text', 'vision', 'json'] : ['text', 'json'],
      maxOutputTokens: 1_600,
      timeoutMs: 45_000,
      signal: opts.signal,
      credential: { userId: opts.userId },
      messages: [
        {
          role: 'system',
          content: [
            'You plan a literal image gallery hunt for the user\'s topic, plus the web of concepts around it.',
            'Return JSON only: { "title": string, "queries": string[], "kind": string, "fandomWiki": string|null, "twitterHandle": string|null, "substackPublication": string|null, "related": [{ "name": string, "edge": string, "queries": string[], "kind": string, "fandomWiki": string|null, "twitterHandle": string|null, "substackPublication": string|null }] }',
            'queries: 5-8 short phrases that name the SAME subject — expand acronyms, add official titles, creators, characters, aliases, and obvious visual angles of that subject.',
            'Stay direct. If the topic is "jjk", queries should include "Jujutsu Kaisen", characters, creator — not unrelated museum themes about curses or Japanese folklore.',
            'Never replace the subject with thematic analogies, mood boards, or "museum-safe" substitutes.',
            'kind: one of "anime-manga", "film-tv", "games", "music", "fine-art", "photo", "general" — what the subject IS, so the right image sources are searched.',
            'fandomWiki: if the subject is a franchise with a Fandom wiki, its subdomain (e.g. "jujutsu-kaisen" for jujutsu-kaisen.fandom.com); otherwise null.',
            'twitterHandle: if the primary subject is (or has) an X/Twitter account, their handle WITHOUT @ (e.g. "eigenrobot"). Prefer the primary subject\'s own account when the maker names one. Otherwise null.',
            'substackPublication: if the primary subject has a Substack, the publication slug only (e.g. "eigenrobot" for eigenrobot.substack.com). Otherwise null.',
            'When twitterHandle or substackPublication is set, the gatherer will pull images from that account\'s media / that publication\'s posts and include them with links back to the posts.',
            'title: a short gallery title that names the subject (under 60 characters).',
            'related: 4-6 adjacent concepts a curious fan would click into next. Each must be an image-rich, nameable subject in its own right (a person, work, place, movement, series — never an abstract theme).',
            'Each related concept gets: name (its proper name), edge (the relationship FROM the main subject TO it — lowercase, under 45 characters, specific and evocative: "the creator", "what it borrowed its curses from", "the rival series", "the studio behind the look"), queries (3-5 literal search phrases for THAT concept), and its own kind + fandomWiki + twitterHandle + substackPublication when known.',
            'Pick edges that teach — the set of edges should read like a map of why the subject looks and feels the way it does.',
          ].join(' '),
        },
        {
          role: 'user',
          content: opts.seedImageUrl
            ? `User note: ${fallbackText || '(none)'}\nDescribe what you see, then propose search queries for images of that same subject, plus its web of related concepts.`
            : `Topic: ${fallbackText}\nPropose search queries for a gallery of that exact topic, plus its web of related concepts.`,
          imageUrls: opts.seedImageUrl ? [opts.seedImageUrl] : undefined,
        },
      ],
    })
    const parsed = JSON.parse(generated.text) as {
      title?: unknown
      queries?: unknown
      kind?: unknown
      fandomWiki?: unknown
      twitterHandle?: unknown
      substackPublication?: unknown
      related?: unknown
    }
    const planned = parseQueryList(parsed.queries, 8)
    // Keep the maker's raw topic in play, but let the planner's expansion of a
    // cryptic acronym (jjk → Jujutsu Kaisen) lead the search order.
    const queries = [...new Set([...planned, fallbackText])].slice(0, 8)
    const related: GalleryConceptPlan[] = []
    for (const item of Array.isArray(parsed.related) ? parsed.related : []) {
      if (!item || typeof item !== 'object') continue
      const row = item as {
        name?: unknown
        edge?: unknown
        queries?: unknown
        kind?: unknown
        fandomWiki?: unknown
        twitterHandle?: unknown
        substackPublication?: unknown
      }
      const name = typeof row.name === 'string' ? row.name.trim().slice(0, 80) : ''
      if (name.length < 2) continue
      const conceptQueries = parseQueryList(row.queries, 5)
      if (!conceptQueries.length) conceptQueries.push(name)
      const conceptSocial = extractGallerySocialHints([name, ...conceptQueries].join(' '))
      related.push({
        name,
        edge: typeof row.edge === 'string' && row.edge.trim()
          ? row.edge.trim().slice(0, 60)
          : 'connected to this',
        queries: conceptQueries,
        hints: {
          kind: parseGalleryKind(row.kind),
          fandomWiki: parseFandomWiki(row.fandomWiki),
          twitterHandle: parseTwitterHandle(row.twitterHandle) || conceptSocial.twitterHandle,
          substackPublication: parseSubstackPublication(row.substackPublication) || conceptSocial.substackPublication,
        },
      })
      if (related.length >= 6) break
    }
    return {
      title: typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 80)
        : fallback.title,
      queries: queries.length ? queries : fallback.queries,
      hints: {
        kind: parseGalleryKind(parsed.kind),
        fandomWiki: parseFandomWiki(parsed.fandomWiki),
        // Maker text wins when the planner omits a handle the prompt already named.
        twitterHandle: parseTwitterHandle(parsed.twitterHandle) || fromText.twitterHandle,
        substackPublication: parseSubstackPublication(parsed.substackPublication) || fromText.substackPublication,
      },
      related,
    }
  } catch (error) {
    // Missing BYOK must fail the build — never silently plan with the raw topic.
    if (isMissingUserCredentialError(error)) throw error
    return fallback
  }
}

async function compileGalleryLayout(opts: {
  editablePrompt: string
  provider: AIProvider
  model: string
  userId: string
  signal?: AbortSignal
}): Promise<GalleryLayoutSpec> {
  try {
    const generated = await generateAI({
      provider: opts.provider,
      model: opts.model,
      responseFormat: 'json',
      capabilities: ['text', 'json'],
      maxOutputTokens: 1_200,
      timeoutMs: 45_000,
      signal: opts.signal,
      credential: { userId: opts.userId },
      messages: [
        {
          role: 'system',
          content: `You compile a maker-editable Gallery design into a small deterministic layout plan. The application owns image gathering, curation, Keyword relationships, Form embeddings, page data, source URLs, and hash routing. You control presentation only.

Return JSON with exactly these fields:
{
  "maxWidth": "full" | number,
  "topPadding": number,
  "sidePadding": number,
  "bottomSpace": number,
  "headerWidth": number,
  "gridStyle": "masonry" | "fixed-height",
  "columnWidth": number,
  "columnGap": number,
  "imageRadius": number,
  "tileHeight": number,
  "imageHeight": number,
  "tilePadding": number,
  "tileSurface": "sand-card" | "subtle" | "transparent",
  "keywordLabel": string,
  "formLabel": string,
  "relationLayout": "cards" | "rows",
  "relationMinWidth": number,
  "relationGap": number,
  "previewCount": number,
  "previewHeight": number,
  "titlePosition": "above" | "below",
  "cardSurface": "filled" | "bare"
}

Translate the complete editable design faithfully. Numeric values are CSS pixels. "full viewport width" means maxWidth "full". The opening lockup matches Primer: the display title alone uses max-width 18ch — NEVER put 18ch / ~280 into headerWidth. headerWidth is a legacy unused field; always emit 680. topPadding should be about 80–100. Pinterest-like masonry means gridStyle "masonry" with columns around 220–280px. A Gutenberg Man-style field of fixed-height, variable-width boxes means gridStyle "fixed-height"; copy its requested tile height, image height, interior padding, tiny gap, and surface into the corresponding fields. "Match Wvrld message cards", "#222", "#222222", "#1a1a1a", "#000", "#000000", "#131313", or "Wvrld card surface" means tileSurface "sand-card" (rendered as #222222 / #212121 hover — never pure black cards). Any explicit "Npx corner radius" / "rounded boxes" belongs on the outer padded tile as imageRadius N — never force imageRadius 0 unless the prompt asks for sharp/square corners. Square images inside padded boxes still keep the outer radius. A request for raw unboxed relation rows means relationLayout "rows" and cardSurface "bare". A request for preview cards means relationLayout "cards" and cardSurface "filled". Do not infer or generate content.`,
        },
        { role: 'user', content: opts.editablePrompt },
      ],
    })
    const compiled = normalizeGalleryLayoutSpec(JSON.parse(generated.text))
    // Prompt-authored numbers win over model omissions (esp. corner radius).
    return normalizeGalleryLayoutSpec({
      ...compiled,
      ...extractGalleryLayoutHints(opts.editablePrompt),
    })
  } catch (error) {
    if (isMissingUserCredentialError(error)) throw error
    console.error('[gallery-layout] prompt compilation failed', error)
    return normalizeGalleryLayoutSpec({
      ...DEFAULT_GALLERY_LAYOUT,
      ...extractGalleryLayoutHints(opts.editablePrompt),
    })
  }
}

/**
 * Sample a diverse slice of a page for the vision pass. Seeds and direct
 * sources lead; archives fill. Unsampled images are never rejected — they
 * land in supplementary so a thin vision window can't discard the flood.
 */
function sampleForVision(images: GalleryImage[], limit: number): GalleryImage[] {
  if (images.length <= limit) return images
  const preferred = images.filter(image =>
    image.source === 'upload' || DIRECT_GALLERY_SOURCES.has(image.source),
  )
  const rest = images.filter(image => !preferred.includes(image))
  const picked: GalleryImage[] = []
  const seen = new Set<string>()
  for (const image of [...preferred, ...rest]) {
    if (seen.has(image.url)) continue
    seen.add(image.url)
    picked.push(image)
    if (picked.length >= limit) break
  }
  return picked
}

function assignGalleryIds(images: GalleryImage[], prefix: string): GalleryImage[] {
  return images.map((image, index) => ({
    ...image,
    id: image.id || `${prefix}-${index}`,
  }))
}

/**
 * Vision curation: look at the gathered set, drop off-topic hits, sequence a
 * featured exhibition by visual rhyme, tag Form (composition/palette/silhouette)
 * so footnotes can link images the way Keyword edges link named subjects, and
 * write a one-sentence thesis. Failures fall back to an uncurated page.
 */
async function curateGalleryVision(opts: {
  topic: string
  images: GalleryImage[]
  provider: AIProvider
  model: string
  userId: string
  signal?: AbortSignal
  sampleLimit?: number
  featuredLimit?: number
  idPrefix: string
}): Promise<GalleryCuratedPage> {
  const withIds = assignGalleryIds(opts.images, opts.idPrefix)
  const fallback: GalleryCuratedPage = {
    thesis: '',
    featured: withIds,
    supplementary: [],
  }
  if (withIds.length < 4) return fallback

  const sampleLimit = opts.sampleLimit ?? 20
  const featuredLimit = opts.featuredLimit ?? 18
  const sample = sampleForVision(withIds, sampleLimit)
  const unsampled = withIds.filter(image => !sample.some(item => item.url === image.url))

  try {
    const catalog = sample.map((image, index) => (
      `${index}. ${image.title.slice(0, 80)} · ${image.source}`
    )).join('\n')
    const generated = await generateAI({
      provider: opts.provider,
      model: opts.model,
      responseFormat: 'json',
      capabilities: ['text', 'vision', 'json'],
      maxOutputTokens: 2_400,
      timeoutMs: 90_000,
      signal: opts.signal,
      credential: { userId: opts.userId },
      messages: [
        {
          role: 'system',
          content: [
            'You are a sharp visual curator. Look at the numbered images (same order as the catalog).',
            'Return JSON only: { "thesis": string, "reject": number[], "featured": number[], "forms": { "<index>": string[] } }',
            'reject: indices that are off-topic, logos, UI chrome, duplicates, or junk for this subject — drop them.',
            `featured: an ordered exhibition of the best on-topic images (8-${featuredLimit} indices), sequenced by visual rhyme (palette, silhouette, composition, mood) — not by source order. Do not include rejected indices.`,
            'forms: for each featured (and any strong keep) index, 1-3 short lowercase visual-form tags naming HOW it looks — composition, silhouette, palette, framing. Examples: "diagonal red slash", "void eye close-up", "stacked vertical panels", "black field with white glyph". Never topic keywords ("gojo", "sukuna") — Form is visual, Keyword is subject.',
            'thesis: one sentence a wall label would use — concrete, no marketing.',
            'Indices are 0-based into the catalog/image list you were given.',
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `Subject: ${opts.topic}`,
            `Catalog (${sample.length} images):`,
            catalog,
            'Curate this set.',
          ].join('\n'),
          imageUrls: sample.map(image => image.url),
        },
      ],
    })
    const parsed = JSON.parse(generated.text) as {
      thesis?: unknown
      reject?: unknown
      featured?: unknown
      forms?: unknown
    }
    const reject = new Set(
      (Array.isArray(parsed.reject) ? parsed.reject : [])
        .filter((value): value is number => Number.isInteger(value) && value >= 0 && value < sample.length),
    )
    const formsByIndex = new Map<number, string[]>()
    if (parsed.forms && typeof parsed.forms === 'object') {
      for (const [key, value] of Object.entries(parsed.forms as Record<string, unknown>)) {
        const index = Number(key)
        if (!Number.isInteger(index) || index < 0 || index >= sample.length) continue
        const tags = Array.isArray(value)
          ? value.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length >= 3)
            .map(tag => tag.trim().toLowerCase().slice(0, 48))
            .slice(0, 3)
          : []
        if (tags.length) formsByIndex.set(index, tags)
      }
    }
    const featuredOrder = (Array.isArray(parsed.featured) ? parsed.featured : [])
      .filter((value): value is number => Number.isInteger(value) && value >= 0 && value < sample.length)
      .filter(index => !reject.has(index))
    const featuredSeen = new Set<number>()
    const featured: GalleryImage[] = []
    for (const index of featuredOrder) {
      if (featuredSeen.has(index)) continue
      featuredSeen.add(index)
      const image = sample[index]
      featured.push({
        ...image,
        forms: formsByIndex.get(index) || image.forms,
      })
      if (featured.length >= featuredLimit) break
    }
    // Kept-but-not-featured sample images + everything the vision window
    // never saw become the supplementary dump.
    const supplementary: GalleryImage[] = []
    for (const [index, image] of sample.entries()) {
      if (reject.has(index) || featuredSeen.has(index)) continue
      supplementary.push({
        ...image,
        forms: formsByIndex.get(index) || image.forms,
      })
    }
    for (const image of unsampled) supplementary.push(image)

    // If the model rejected almost everything, keep the raw set rather than
    // shipping an empty exhibition.
    if (featured.length < 4 && supplementary.length + featured.length < 4) return fallback
    if (featured.length < 4) {
      return {
        thesis: typeof parsed.thesis === 'string' ? parsed.thesis.trim().slice(0, 220) : '',
        featured: [...featured, ...supplementary].slice(0, featuredLimit),
        supplementary: [...featured, ...supplementary].slice(featuredLimit),
      }
    }
    return {
      thesis: typeof parsed.thesis === 'string' ? parsed.thesis.trim().slice(0, 220) : '',
      featured,
      supplementary,
    }
  } catch (error) {
    if (isMissingUserCredentialError(error)) throw error
    // Soft-split without vision so featured still leads the page.
    return {
      thesis: '',
      featured: withIds.slice(0, Math.min(featuredLimit, withIds.length)),
      supplementary: withIds.slice(Math.min(featuredLimit, withIds.length)),
    }
  }
}

/**
 * Consolidate free-form vision Form tags into a handful of named themes —
 * the embeddings-style grouping step. "tight face crop", "tight smiling
 * close-up", and "void eye close-up" become one "the close-up stare" theme,
 * so Form pages actually reach critical mass instead of starving on exact
 * string matches. Text-only, cheap, and safe to fail (returns []).
 */
async function consolidateGalleryFormThemes(opts: {
  topic: string
  tags: Array<{ tag: string; count: number }>
  provider: AIProvider
  model: string
  userId: string
  signal?: AbortSignal
  maxThemes?: number
}): Promise<GalleryFormCluster[]> {
  const maxThemes = opts.maxThemes ?? 4
  if (opts.tags.length < 3) return []
  try {
    const generated = await generateAI({
      provider: opts.provider,
      model: opts.model,
      responseFormat: 'json',
      capabilities: ['text', 'json'],
      maxOutputTokens: 900,
      timeoutMs: 30_000,
      signal: opts.signal,
      credential: { userId: opts.userId },
      messages: [
        {
          role: 'system',
          content: [
            'You group visual-form tags into themes by what they LOOK like — composition, palette, silhouette, framing.',
            `Return JSON only: { "themes": [{ "name": string, "tags": string[] }] } with 2-${maxThemes} themes.`,
            'name: a short lowercase visual label for the shared look (under 40 characters), e.g. "the close-up stare", "black field, white glyph".',
            'tags: every input tag that belongs to that look, copied exactly. A tag may appear in only one theme. Leave loner tags out.',
            'Group generously — near-synonyms and variations of one visual idea belong together. Never group by subject or franchise.',
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `Subject of the gallery: ${opts.topic}`,
            'Form tags (with image counts):',
            ...opts.tags.map(entry => `- ${entry.tag} (${entry.count})`),
            'Cluster these into visual themes.',
          ].join('\n'),
        },
      ],
    })
    const parsed = JSON.parse(generated.text) as { themes?: unknown }
    const known = new Set(opts.tags.map(entry => entry.tag))
    const clusters: GalleryFormCluster[] = []
    for (const item of Array.isArray(parsed.themes) ? parsed.themes : []) {
      if (!item || typeof item !== 'object') continue
      const row = item as { name?: unknown; tags?: unknown }
      const name = typeof row.name === 'string' ? row.name.trim().toLowerCase().slice(0, 48) : ''
      if (name.length < 3) continue
      const tags = (Array.isArray(row.tags) ? row.tags : [])
        .filter((tag): tag is string => typeof tag === 'string')
        .map(tag => tag.trim().toLowerCase())
        .filter(tag => known.has(tag))
      if (tags.length) clusters.push({ name, tags })
      if (clusters.length >= maxThemes) break
    }
    return clusters
  } catch (error) {
    if (isMissingUserCredentialError(error)) throw error
    return []
  }
}

/** Run vision curation across pages with bounded concurrency. */
async function curateGalleryPages(
  jobs: Array<{
    topic: string
    images: GalleryImage[]
    idPrefix: string
    sampleLimit?: number
    featuredLimit?: number
  }>,
  opts: {
    provider: AIProvider
    model: string
    userId: string
    signal?: AbortSignal
    concurrency?: number
    onProgress?: (done: number, total: number) => Promise<void> | void
  },
): Promise<GalleryCuratedPage[]> {
  const concurrency = Math.max(1, opts.concurrency ?? 2)
  const results: GalleryCuratedPage[] = new Array(jobs.length)
  let cursor = 0
  let done = 0
  async function worker() {
    while (cursor < jobs.length) {
      const index = cursor
      cursor += 1
      const job = jobs[index]
      results[index] = await curateGalleryVision({
        topic: job.topic,
        images: job.images,
        provider: opts.provider,
        model: opts.model,
        userId: opts.userId,
        signal: opts.signal,
        sampleLimit: job.sampleLimit,
        featuredLimit: job.featuredLimit,
        idPrefix: job.idPrefix,
      })
      done += 1
      await opts.onProgress?.(done, jobs.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker()))
  return results
}

/**
 * Web-search for direct image URLs of the topic. Results are mirrored to
 * Cloudinary so hotlink-protected CDNs still render in the masonry.
 */
async function huntGalleryWebImages(opts: {
  topic: string
  queries: string[]
  provider: AIProvider
  model: string
  userId: string
  signal?: AbortSignal
  limit?: number
}): Promise<GalleryImage[]> {
  const limit = opts.limit ?? 20
  const topic = opts.topic.trim()
  if (topic.length < 2) return []
  try {
    const generated = await generateAI({
      provider: opts.provider,
      model: opts.model,
      responseFormat: 'json',
      capabilities: ['text', 'web-search', 'json'],
      forceWebSearch: true,
      webSearchMaxUses: 10,
      maxOutputTokens: 2_000,
      timeoutMs: 90_000,
      signal: opts.signal,
      credential: { userId: opts.userId },
      messages: [
        {
          role: 'system',
          content: [
            'You hunt the public web for images of the user\'s exact topic.',
            'Return JSON only: { "images": [{ "title": string, "url": string, "sourcePage": string }] }',
            'url must be a direct https image URL (jpg/jpeg/png/webp/gif) found via search — not a homepage.',
            'sourcePage is the page where the image appears.',
            `Return up to ${limit} images of the SAME subject (covers, stills, posters, photos, official art, wiki images).`,
            'Do NOT substitute thematic analogies or unrelated museum objects.',
            'Skip tracking pixels, logos under 64px, and data: URLs.',
          ].join(' '),
        },
        {
          role: 'user',
          content: [
            `Topic: ${topic}`,
            opts.queries.length ? `Also try: ${opts.queries.slice(0, 6).join(' · ')}` : '',
            'Find direct image URLs for a visual gallery of this topic.',
          ].filter(Boolean).join('\n'),
        },
      ],
    })
    const parsed = JSON.parse(generated.text) as { images?: unknown }
    const candidates = Array.isArray(parsed.images) ? parsed.images : []
    const raw: GalleryImage[] = []
    const seen = new Set<string>()
    for (const item of candidates) {
      if (!item || typeof item !== 'object') continue
      const row = item as { title?: unknown; url?: unknown; sourcePage?: unknown }
      const url = typeof row.url === 'string' ? row.url.trim() : ''
      const sourcePage = typeof row.sourcePage === 'string' && row.sourcePage.startsWith('http')
        ? row.sourcePage.trim()
        : url
      if (!/^https:\/\//i.test(url) || seen.has(url)) continue
      seen.add(url)
      raw.push({
        title: typeof row.title === 'string' && row.title.trim() ? row.title.trim().slice(0, 160) : topic,
        description: typeof row.title === 'string' ? row.title.trim().slice(0, 160) : topic,
        url,
        sourcePage,
        source: 'web',
      })
      if (raw.length >= limit) break
    }

    const mirrored = await Promise.all(raw.map(async image => {
      const hosted = await mirrorImageToCloudinary(image.url, 'wvrld/gallery-assets')
      if (!hosted) return null
      return { ...image, url: hosted }
    }))
    return mirrored.filter((image): image is GalleryImage => Boolean(image))
  } catch (error) {
    if (isMissingUserCredentialError(error)) throw error
    return []
  }
}

/** Wikimedia's API supplies real file URLs; the model must never guess them. */
async function verifiedResearchImages(query: string): Promise<VerifiedResearchImage[]> {
  const topic = researchTopic(query)
  const search = topic.slice(0, 180)
  if (!search) return []
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: search,
    gsrnamespace: '6',
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '1200',
    format: 'json',
    origin: '*',
  })
  try {
    const response = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': 'Wvrld/1.0 (research artifact image sourcing)' },
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) return []
    const body = await response.json() as {
      query?: {
        pages?: Record<string, {
          title?: string
          imageinfo?: Array<{ thumburl?: string; url?: string; descriptionurl?: string }>
        }>
      }
    }
    const sourced = Object.values(body.query?.pages || {}).flatMap(page => {
      const image = page.imageinfo?.[0]
      const url = image?.thumburl || image?.url
      if (!url?.startsWith('https://') || !image?.descriptionurl?.startsWith('https://')) return []
      const title = (page.title || 'Image').replace(/^File:/, '')
      // Unrelated files must never reach the model as candidate subject
      // images — an empty candidate list is fine; a wrong image is not.
      if (!relatedToTopic(title, topic)) return []
      return [{ title, url, sourcePage: image.descriptionurl }]
    })
    const mirrored: VerifiedResearchImage[] = []
    for (const image of sourced) {
      // A partial gallery is safer than exposing unstable hotlinks.
      const secureUrl = await mirrorImageToCloudinary(image.url, 'wvrld/article-assets')
      if (secureUrl) mirrored.push({ ...image, url: secureUrl })
    }
    return mirrored
  } catch {
    return []
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const user = await getAuthenticatedArtifactUser()
  if (!user) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 })
  }
  await ensureMasterOverridesHydrated()

  const { artifactId } = await params
  const body = await request.json().catch(() => ({}))
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  const displayPrompt = typeof body.displayPrompt === 'string' && body.displayPrompt.trim()
    ? body.displayPrompt.trim()
    : prompt
  const idempotencyKey = typeof body.idempotencyKey === 'string'
    ? body.idempotencyKey.trim().slice(0, 100)
    : ''
  const recordConversation = body.recordConversation !== false
  // Prompt X-ray "Test": the edited markdown is the brief. The
  // previous HTML is reference for content/embeds only, not layout/CSS.
  const designAuthority = body.designAuthority === true
  // HTML X-ray "Test": keep this document's CSS/DOM skeleton; refresh content.
  const structureHtml = typeof body.structureHtml === 'string'
    && body.structureHtml.includes('<')
    ? body.structureHtml.trim().slice(0, 1_000_000)
    : ''
  // Test must not overwrite the saved design prompt — Save does that.
  const persistPrompt = body.persistPrompt !== false
  // Test / draft regenerate: create a revision as current only. Save (or a
  // normal Build) publishes. Matches Studio current vs published.
  const publishRevision = body.publish === true
    || (body.publish !== false && persistPrompt !== false)

  if (!prompt) {
    return NextResponse.json({ error: 'Describe what you want to make' }, { status: 400 })
  }
  if (!idempotencyKey) {
    return NextResponse.json({ error: 'An idempotency key is required' }, { status: 400 })
  }

  const artifact = await prisma.artifact.findFirst({
    where: { id: artifactId },
    include: {
      currentRevision: true,
      conversation: {
        include: {
          messages: {
            where: {
              role: 'user',
              provider: {
                in: ['artifact-generation-user', 'artifact-generation-prompt'],
              },
            },
            orderBy: { createdAt: 'asc' },
            select: { content: true },
          },
        },
      },
      userProfile: { select: { username: true, slug: true, title: true, avatarUrl: true, makerAesthetic: true } },
    },
  })
  if (
    !artifact?.currentRevision
    || !artifact.conversation
    || !canManageArtifact(user, artifact.userId, artifact.userProfileId)
  ) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const aesthetic = SAND_ARTIFACT_AESTHETIC
  const postType = isArtifactPostType(artifact.type) ? artifact.type : 'page'
  if (isRetiredArtifactType(postType)) {
    return NextResponse.json(
      {
        error: postType === 'music'
          ? 'Music objects are retired — paste Spotify links into a Surf instead.'
          : 'Analysis objects are retired — try a Primer or Moodboard instead.',
      },
      { status: 410 },
    )
  }

  // Model lock for Build + Test (same path):
  // 1) explicit composer choice
  // 2) last successful build on this object — but never keep Mini/Haiku for
  //    flagship object types (that was the Test→Mini bug)
  // 3) type default (Sol for Surf, Fable for Primer / Moodboard / …)
  let curatedChoice: CuratedModel | null = typeof body.provider === 'string'
    && typeof body.model === 'string'
    ? findCuratedModel(body.provider, body.model)
    : null
  if (!curatedChoice) {
    const lastBuild = await prisma.artifactGenerationAttempt.findFirst({
      where: {
        artifactId,
        status: 'succeeded',
        resultRevisionId: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      select: { provider: true, model: true },
    })
    if (lastBuild) {
      const last = findCuratedModel(lastBuild.provider, lastBuild.model)
      const objectWantsFlagship = FLAGSHIP_TYPES.has(postType)
      if (last && (!objectWantsFlagship || last.tier === 'flagship')) {
        curatedChoice = last
      }
    }
  }
  if (!curatedChoice) {
    const unlockedRows = await prisma.aIProviderCredential.findMany({
      where: { userId: user.id, status: 'active', provider: { in: ['openai', 'anthropic'] } },
      select: { provider: true },
    })
    const unlocked = unlockedRows
      .map(row => row.provider)
      .filter((item): item is CuratedModelProvider => item === 'openai' || item === 'anthropic')
    // If site-key mode / no BYOK rows yet, still pick the type's suggested model.
    curatedChoice = defaultCuratedModel(
      postType,
      unlocked.length ? unlocked : ['openai', 'anthropic'],
    )
  }
  const provider: AIProvider = curatedChoice.provider
  const model = curatedChoice.id

  // BYOK gate — before attempts, gathers, or verbatim HTML publish.
  try {
    await requireUserAICredential({ provider, userId: user.id })
  } catch (error) {
    if (error instanceof AIGatewayError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      )
    }
    throw error
  }
  let attemptId = ''
  const failBuild = (code: string, message: string) => failGenerationAttempt(
    artifact.id,
    attemptId,
    code,
    {
      content: `I couldn't complete this ${postType === 'research' ? 'Primer' : 'object'} build. ${message}`,
      model,
    },
  )
  // Player / Scroll / Postcard / legacy zine share the verified link-collection pipeline.
  const linkCollectionPost = postType === 'zine'
    || postType === 'page'
    || postType === 'scroll'
    || postType === 'postcard'
  const galleryPost = postType === 'gallery'
  const scrollPost = postType === 'scroll'
  const postcardPost = postType === 'postcard'
  const surfLikePost = postType === 'zine' || postType === 'page' || postType === 'scroll'
  let postcardCardSource = ''
  // Models do not reliably know their own identity, so the app states it.
  // Only for explicit build-report / self-reporting requests — never as
  // visible page chrome, footers, colophons, or branding.
  const buildContext = [
    `\n\nBUILD CONTEXT — internal facts only. Cite these solely when the prompt explicitly asks how the page was made or which model built it. Never invent different values. Never render this block as page chrome, footer credits, product branding, or a "WVRLD" / platform link:`,
    `- model: ${model} (${provider})`,
    `- generated: ${new Date().toISOString().slice(0, 10)}`,
  ].join('\n')
  const systemPrompt = buildArtifactSystemPrompt(aesthetic, postType) + buildContext

  // {card} in PROMPT.md → gallery card image (app-icon style), not a CARD.md hook.
  const cardImageRaw = promptHasCardVariable(prompt)
    ? resolveCardVariableImage({
      publishedSource: artifact.currentRevision.source,
      cardSource: artifact.cardSource,
      prompt,
    })
    : null
  if (promptHasCardVariable(prompt) && !cardImageRaw) {
    return NextResponse.json(
      {
        error: 'No image for {card} yet. Design a gallery card face first (Edit card), or paste an image URL in the prompt.',
      },
      { status: 400 },
    )
  }
  let cardImageHosted = cardImageRaw
  if (cardImageRaw) {
    const { map, hosted } = await hostCardImages([cardImageRaw])
    cardImageHosted = map.get(cardImageRaw) || hosted[0] || cardImageRaw
  }
  const expandedCardPrompt = expandCardPromptVariables(prompt, cardImageHosted)
  const promptForModel = expandedCardPrompt.text
  const cardVarContext = expandedCardPrompt.imageUrl
    ? cardVariableContext(expandedCardPrompt.imageUrl, prompt)
    : ''

  let generationPrompt = recordConversation
    ? postType === 'zine'
      ? buildEditableZinePrompt(promptForModel)
      : postType === 'page'
        ? buildEditablePagePrompt(promptForModel)
        : postType === 'scroll'
          ? buildEditableScrollPrompt(promptForModel)
          : postType === 'postcard'
            ? buildEditablePostcardPrompt(promptForModel)
            : galleryPost
            ? buildEditableGalleryPrompt(promptForModel)
            : postType === 'research'
              ? buildEditableArticlePrompt(promptForModel)
              : promptForModel
    : promptForModel

  // An HTML post whose prompt IS a complete HTML document gets published
  // verbatim — the maker built it elsewhere and is just dumping it in. Still
  // requires BYOK (gated above); we just skip the model call.
  const pastedHtml = postType === 'blank' && /^\s*(?:<!doctype\s|<html[\s>])/i.test(prompt)
    ? extractHtmlDocument(prompt)
    : ''
  const publishesPastedHtml = Boolean(pastedHtml && isCompleteHtmlDocument(pastedHtml))

  // Closed collections (Player / Scroll): ONLY maker-supplied URLs.
  // Never scrape the editable design wrapper, assistant HTML, OG/bio text, or
  // the zine-assets cache — those were promoting YouTube description links
  // into the playlist. Research expansion requires an explicit ask.
  const makerIntentText = (extractMakerIntent(generationPrompt) || '').trim()
  const collectionResearch = linkCollectionPost && wantsCollectionResearch(
    [makerIntentText, displayPrompt].filter(Boolean).join('\n'),
  )
  // Ask text = maker intent + short chat display. Skip the full PROMPT.md body
  // on designAuthority tests (it is the design scaffold, not the link dump).
  const askText = [
    makerIntentText,
    displayPrompt && displayPrompt !== prompt ? displayPrompt : '',
    !designAuthority && typeof prompt === 'string' ? prompt : '',
  ].filter(Boolean).join('\n')
  const askLinkUrls = extractHttpUrls(askText).filter(url => !looksLikeCardImageUrl(url))
  const previewLinkUrls = [...normalizeLinkPreviews(body.linkPreviews).keys()]
  const askNorm = new Set(askLinkUrls.map(normalizeCollectionUrl))
  let collectionLinkUrls: string[] = []
  if (collectionResearch && previewLinkUrls.length > 0) {
    collectionLinkUrls = previewLinkUrls
  } else if (askNorm.size > 0) {
    // Client unfurl may have scanned a full design doc — keep only URLs the
    // maker actually wrote in the ask / intent.
    collectionLinkUrls = previewLinkUrls.length
      ? previewLinkUrls.filter(url => askNorm.has(normalizeCollectionUrl(url)))
      : askLinkUrls
    if (!collectionLinkUrls.length) collectionLinkUrls = askLinkUrls
  } else {
    // No URLs in the ask — ignore design-doc previews; fall through to HTML.
    collectionLinkUrls = []
  }
  if (linkCollectionPost && !collectionLinkUrls.length) {
    // Presentation-only rebuild — reuse the current playlist from HTML, then
    // the latest *user* dump. Never re-ingest design scaffolds or bio bait.
    collectionLinkUrls = extractCollectionUrlsFromHtml(artifact.currentRevision.source || '')
    if (!collectionLinkUrls.length) {
      const userDumps = (artifact.conversation?.messages || [])
        .map(message => message.content)
      const latestDump = userDumps[userDumps.length - 1] || ''
      collectionLinkUrls = extractHttpUrls(latestDump)
    }
  }
  const zineSourceUrlCount = linkCollectionPost ? collectionLinkUrls.length : 0
  if (linkCollectionPost && !zineSourceUrlCount) {
    return NextResponse.json({ error: 'Paste at least one link to build this page' }, { status: 400 })
  }
  // Gallery builds may attach seed images for vision. Never attach {card} as
  // vision input — the URL in the prompt is enough for <img src>, and OpenAI
  // often refuses with "can't identify people in images" when the card face
  // is sent as an image part (killing the whole HTML rebuild).
  const imageUrls: string[] = postType === 'gallery'
    ? [...new Set<string>([
      ...(prompt.match(/https?:\/\/[^\s<>"']+\.(?:jpe?g|png|gif|webp|avif)(?:\?[^\s<>"']*)?/gi) || []),
      ...(prompt.match(/https?:\/\/res\.cloudinary\.com\/[^\s<>"']+/gi) || []),
    ])].slice(0, 8)
    : []
  let rawResponse = ''
  let userRequest = ''
  let zineAssets: ZineLinkAsset[] = []
  let researchImages: VerifiedResearchImage[] = []

  try {
    const started = await beginGenerationAttempt({
      artifactId: artifact.id,
      userId: user.id,
      idempotencyKey,
      provider,
      model,
      type: postType,
      prompt: generationPrompt,
      displayPrompt,
      ipHash: requestIpHash(request.headers),
    })
    attemptId = started.attempt.id
    if (started.replay) {
      if (started.attempt.status === 'succeeded' && started.attempt.resultRevision) {
        return NextResponse.json({
          revision: started.attempt.resultRevision,
          messages: started.attempt.assistantMessage ? [started.attempt.assistantMessage] : [],
          title: artifact.title,
          replayed: true,
        })
      }
      return NextResponse.json({
        error: started.attempt.status === 'running'
          ? 'This generation is still running.'
          : 'This generation failed. Use Retry to try it again.',
        attemptId,
        status: started.attempt.status,
      }, { status: started.attempt.status === 'running' ? 202 : 409 })
    }

    // Attribute the visible @ bubble to the chat owner (e.g. Jack), not the
    // signed-in admin who may be ghostwriting via the post-as dropdown.
    // authorUserId still records who actually submitted for audit.
    const ownerProfileId = artifact.userProfileId
    const userMessage = recordConversation
      ? started.attempt.userMessage || await prisma.artifactMessage.create({
          data: {
            conversationId: artifact.conversation.id,
            role: 'user',
            content: displayPrompt,
            provider: 'artifact-generation-user',
            model,
            authorUserId: user.id,
            authorProfileId: ownerProfileId,
            speakerProfileId: ownerProfileId,
          },
        })
      : null
    if (userMessage && !started.attempt.userMessageId) {
      await prisma.artifactGenerationAttempt.update({
        where: { id: attemptId },
        data: { userMessageId: userMessage.id },
      })
    }

    // HTML X-ray Test used to always force a STRUCTURE-FIRST full rewrite,
    // which times out on large Surfs when the maker only deleted/tweaked HTML.
    // Accept complete maker edits as the draft; only refill thin shells.
    if (designAuthority && structureHtml && isCompleteHtmlDocument(structureHtml)) {
      const htmlPlan = planStructureHtmlTest({
        previousHtml: artifact.currentRevision.source || '',
        structureHtml,
        forceRebuild: body.rebuild === true || body.forceRebuild === true,
      })
      if (htmlPlan.action === 'accept') {
        await setGenerationStage(attemptId, 'Applying your HTML edits')
        rawResponse = structureHtml
      }
    }

    // The slow pre-work happens inside the attempt so its progress is
    // visible to the polling build-status bar, phase by phase.
    let verifiedImageContext = ''
    let auditSeedContext = ''
    let auditSeedTweetCount = 0
    if (!rawResponse && postType === 'research') {
      const makerIntent = extractMakerIntent(generationPrompt) || displayPrompt
      await setGenerationStage(attemptId, 'Gathering primary sources')
      // Pre-fetch real X status URLs + Substack posts when the subject is a
      // social account — web_search alone rarely returns durable tweet links.
      const auditSeeds = await gatherResearchAuditSeeds(makerIntent, {
        tweetLimit: 120,
        substackLimit: 12,
      })
      auditSeedTweetCount = auditSeeds.filter(s => s.kind === 'tweet').length
      auditSeedContext = formatResearchAuditSeedContext(auditSeeds)
      if (auditSeeds.length) {
        await setGenerationStage(
          attemptId,
          `Seeded ${auditSeedTweetCount} tweets for audit`,
        )
      }
      await setGenerationStage(attemptId, 'Gathering verified images')
      researchImages = await verifiedResearchImages(makerIntent)
      verifiedImageContext = researchImages.length
        ? `\n\nIMAGE CANDIDATES — pre-verified hosting, copy these image and source-page URLs exactly. Use only the ones that clearly depict the subject or their work; silently skip the rest. You may also use direct image URLs you find through web search, copied exactly as they appear:\n${researchImages.map(image => (
            `- TITLE: ${image.title}\n  IMAGE URL: ${image.url}\n  SOURCE PAGE: ${image.sourcePage}`
          )).join('\n')}`
        : `\n\nIMAGE CANDIDATES — none were pre-verified for this topic. Use web search to find direct image URLs of the subject or their work from primary sources, copied exactly as they appear; if none can be found, omit the gallery entirely.`
    }
    if (!rawResponse && linkCollectionPost) {
      const cacheMessage = await prisma.artifactMessage.findFirst({
        where: { conversationId: artifact.conversation.id, provider: ZINE_ASSETS_PROVIDER },
        orderBy: { createdAt: 'desc' },
        select: { id: true, content: true },
      })
      const assetCache = parseZineAssetCache(cacheMessage?.content)
      // Client/extension may have already unfurled hard URLs (Iframely miss /
      // bot walls). Seed those into the cache before server resolve.
      for (const [sourceUrl, asset] of normalizeLinkPreviews(body.linkPreviews)) {
        assetCache.set(sourceUrl, asset)
      }
      await setGenerationStage(
        attemptId,
        assetCache.size
          ? 'Checking for new links'
          : `Verifying ${zineSourceUrlCount} link${zineSourceUrlCount === 1 ? '' : 's'}`,
      )
      const resolved = await zineLinkAssets(collectionLinkUrls, assetCache)
      zineAssets = resolved.assets
      if (!zineAssets.length) {
        await failBuild('invalid_request', 'I could not verify any of the supplied links. Try again or check the URLs.')
        return NextResponse.json({ error: 'Paste at least one link to build this page' }, { status: 400 })
      }
      // Persist verifications immediately — even a failed generation should
      // not force the next rebuild to unfurl the same links again.
      if (resolved.newCount || !cacheMessage) {
        const serialized = JSON.stringify(Object.fromEntries(resolved.entries))
        if (cacheMessage) {
          await prisma.artifactMessage.update({
            where: { id: cacheMessage.id },
            data: { content: serialized },
          })
        } else {
          await prisma.artifactMessage.create({
            data: {
              conversationId: artifact.conversation.id,
              role: 'system',
              content: serialized,
              provider: ZINE_ASSETS_PROVIDER,
              model,
            },
          })
        }
      }
    }
    const zinePages = groupZinePages(zineAssets)
    const zineAssetContext = zineAssets.length
      ? (collectionResearch
        ? `\n\nLINK COLLECTION (research requested) — start from these ${zinePages.length} numbered PAGE entries. The maker asked to research/expand; you may add clearly related primary links you verify, but never invent dead URLs. Prefer the maker's list first.\nVERIFIED LINK ASSETS — in this order; copy every URL exactly:\n${zinePageContext(zinePages)}`
        : `\n\nCLOSED COLLECTION — render exactly these ${zinePages.length} numbered PAGE entries and no others. Do not research, recommend, invent, expand from bios/descriptions, or retain any URL outside this block. URLs / social handles that appear inside DESCRIPTION/TITLE metadata are NOT collection entries — never turn them into index rows or media units.\nVERIFIED LINK ASSETS — in this order; copy every URL exactly:\n${zinePageContext(zinePages)}`)
      : ''
    // Prompt + HTML masters apply to every designed object type — not just Surf.
    // Primer (research) was skipping the shell, so new builds ignored Update Master CSS.
    const shellContext = (
      postType === 'page'
      || postType === 'zine'
      || postType === 'scroll'
      || postType === 'research'
      || postType === 'gallery'
    )
      ? masterShellContext(postType)
      : ''

    // Scroll is gather-then-export (like Moodboard): verified links → full-viewport
    // chapters. Skip the model rewrite so snap / loop / side-nav stay reliable.
    if (!rawResponse && scrollPost && zinePages.length) {
      await setGenerationStage(attemptId, 'Building scroll chapters')
      const scrollTitle = titleFromLinkAssets(zineAssets, displayPrompt)
        || artifact.title
        || 'Scroll'
      rawResponse = buildScrollHtml({
        title: scrollTitle,
        prompt: extractMakerIntent(generationPrompt) || displayPrompt,
        pages: zinePages,
      })
    }

    // Initial Postcard creation is gather-then-export for reliable packed
    // links. PROMPT.md Test must continue into the object diff + AI revision
    // pipeline below; otherwise design instructions get flattened into title
    // and description strings instead of becoming HTML changes.
    if (!rawResponse && postcardPost && zineAssets.length && !designAuthority) {
      let makerIntent = extractMakerIntent(generationPrompt) || displayPrompt
      // Chaotic single-input notes: one cheap structured-extraction call
      // (Mini / Haiku) slices the prose into the editor slots — title,
      // comment, background art direction, motion, theme colors — as the
      // labeled intent lines the deterministic build already parses. URLs
      // never pass through the model; any failure keeps the raw note and
      // today's regex heuristics apply unchanged.
      if (body.rebuild !== true && shouldRunPostcardIntake(makerIntent)) {
        await setGenerationStage(attemptId, 'Sorting your note onto the card')
        const intakeModel = pickObjectClassifierModel(
          [provider].filter((item): item is CuratedModelProvider => (
            item === 'openai' || item === 'anthropic'
          )),
          curatedChoice,
        )
        const structured = await runPostcardIntake({
          intent: makerIntent,
          model: intakeModel,
          userId: user.id,
        })
        if (structured) {
          makerIntent = structured
          // Persist the labeled intent as the prompt snapshot so the editor
          // round-trips the inferred colors / background on the next open.
          generationPrompt = replaceMakerIntent(generationPrompt, structured)
        }
      }
      await setGenerationStage(attemptId, 'Printing the postcard')
      const namedTitle = titleFromMakerNote(makerIntent)
      const asksToRename = /\b(?:rename|retitle)\b|\b(?:change|set|update)\s+(?:the\s+)?title\b|\b(?:call|name)\s+(?:this|it)\b/i.test(makerIntent)
      const postcardTitle = (body.rebuild === true && !asksToRename
        ? artifact.title
        : namedTitle)
        || (artifact.title && !isPlaceholderArtifactTitle(artifact.title) ? artifact.title : '')
        || titleFromLinkAssets(zineAssets, makerIntent)
        || 'Postcard'
      const existingCover = extractPostcardCoverFromHtml(artifact.currentRevision.source || '')
      let coverFromPrompt = preferredCoverImageUrl({
        prompt: makerIntent,
        previousPrompt: artifact.currentRevision.promptSnapshot || '',
        existingCover,
      })
      // Paint the cover the note asked for. Intake (and the editor) put art
      // direction on the labeled background line; without this draw the first
      // build ships the default stock face. A pasted image URL always wins,
      // and an unchanged ask keeps the existing cover (no redraw churn).
      const backgroundLine = postcardIntentBackgroundLine(makerIntent)
      const backgroundAsk = postcardBackgroundImageAsk(backgroundLine)
      const previousBackgroundAsk = postcardBackgroundImageAsk(
        postcardIntentBackgroundLine(
          extractMakerIntent(artifact.currentRevision.promptSnapshot || ''),
        ),
      )
      // An unchanged ask only proves a cover exists when the last snapshot
      // carries its Image: line — after a failed draw the ask is already
      // persisted, and without this check every rebuild would skip forever.
      const previousDrawLanded = extractLabeledCoverUrls(
        artifact.currentRevision.promptSnapshot || '',
      ).length > 0
      const pastedNewCover = Boolean(coverFromPrompt && coverFromPrompt !== existingCover)
      if (
        backgroundAsk
        && !pastedNewCover
        && (
          !coverFromPrompt
          || backgroundAsk !== previousBackgroundAsk
          || !previousDrawLanded
        )
      ) {
        await setGenerationStage(attemptId, 'Painting the cover')
        const drawn = await drawPostcardCoverArt(user.id, backgroundLine)
        if (drawn) {
          coverFromPrompt = drawn
          // Persist as a labeled Image line so the editor round-trips it and
          // rebuilds with the same ask reuse this draw instead of redrawing.
          makerIntent = `${makerIntent}\n\nImage: ${drawn}`
          generationPrompt = replaceMakerIntent(generationPrompt, makerIntent)
        }
      }
      const previousDescription = extractPostcardDescriptionFromHtml(artifact.currentRevision.source || '')
      const nextDescription = descriptionFromMakerNote(makerIntent, postcardTitle)
        || (isInventedPostcardDescription(previousDescription) ? '' : previousDescription)
      const kenBurns = wantsPostcardKenBurns(artifact.cardPrompt || '')
        || wantsPostcardKenBurns(makerIntent)
      const kenBurnsSeconds = postcardKenBurnsSeconds(
        `${artifact.cardPrompt || ''}\n${makerIntent}`,
      )
      const postcardTheme = extractPostcardThemeFromIntent(makerIntent)
      const postcardProfileName = sandDisplayTitle(
        artifact.userProfile?.title,
        artifact.userProfile?.username || '',
        artifact.userProfile?.slug,
      )
      const settingsSignature = resolvePostcardSignature(
        normalizeAesthetic(artifact.userProfile?.makerAesthetic).postcardSignature,
        postcardProfileName,
      )
      const intentSignature = extractPostcardSignatureFromIntent(makerIntent)
      const customSignature = Boolean(intentSignature)
        && isCustomPostcardSignature(intentSignature, settingsSignature)
      rawResponse = buildPostcardHtml({
        title: postcardTitle,
        urls: zineAssets.map(asset => asset.url),
        assets: zineAssets,
        coverImageUrl: coverFromPrompt,
        description: nextDescription,
        kenBurns,
        kenBurnsSeconds,
        avatarUrl: getOptimizedAvatarUrl(artifact.userProfile?.avatarUrl, 'medium')
          || artifact.userProfile?.avatarUrl
          || null,
        handle: artifact.userProfile?.username || artifact.userProfile?.slug || null,
        profileName: postcardProfileName,
        signature: customSignature ? intentSignature : settingsSignature,
        signatureLocked: customSignature,
        theme: postcardTheme,
      })
      // Keep a custom CARD.md face; only swap its image. Factory-build when
      // there is no saved cover document yet.
      postcardCardSource = buildPostcardCardHtml({
        title: postcardTitle,
        assets: zineAssets,
        urls: zineAssets.map(asset => asset.url),
        coverImageUrl: coverFromPrompt,
        kenBurns,
        kenBurnsSeconds,
        theme: postcardTheme,
      })
    }

    // Prompt Test (designAuthority): classify PROMPT.md delta before spending
    // a full rewrite / gallery re-gather. Same gate as card-face Test.
    let objectDelta: ObjectDeltaDecision = { mode: 'rebuild', reason: 'Full rebuild.' }
    let previousObjectPrompt = (artifact.currentRevision.promptSnapshot || '').trim()
    if (!rawResponse && designAuthority && !structureHtml) {
      if (!previousObjectPrompt) {
        const designMessage = await prisma.artifactMessage.findFirst({
          where: {
            conversationId: artifact.conversation.id,
            provider: 'artifact-design-prompt',
          },
          orderBy: { createdAt: 'desc' },
          select: { content: true },
        })
        previousObjectPrompt = (designMessage?.content || '').trim()
      }
      const forceRebuild = body.rebuild === true || body.forceRebuild === true
      let decision = heuristicObjectDelta({
        previousPrompt: previousObjectPrompt,
        nextPrompt: generationPrompt,
        previousHtml: artifact.currentRevision.source,
        forceRebuild,
      })
      if (!decision) {
        await setGenerationStage(attemptId, 'Checking how big this prompt change is')
        const unlockedRows = await prisma.aIProviderCredential.findMany({
          where: {
            userId: user.id,
            status: 'active',
            provider: { in: ['openai', 'anthropic'] },
          },
          select: { provider: true },
        })
        const unlocked = unlockedRows
          .map(row => row.provider)
          .filter((item): item is CuratedModelProvider => (
            item === 'openai' || item === 'anthropic'
          ))
        const classifier = pickObjectClassifierModel(
          unlocked.length ? unlocked : ['openai', 'anthropic'],
          curatedChoice,
        )
        decision = await classifyObjectPromptDelta({
          previousPrompt: previousObjectPrompt,
          nextPrompt: generationPrompt,
          title: artifact.title,
          objectType: postType,
          model: classifier,
          userId: user.id,
        })
      }
      objectDelta = decision
      if (objectDelta.mode === 'surgical') {
        await setGenerationStage(
          attemptId,
          objectDelta.changeSummary
            ? `Small edit: ${objectDelta.changeSummary.slice(0, 80)}`
            : 'Applying a small prompt edit',
        )
      }
    }
    const surgicalLinkAssetContext = (
      designAuthority
      && objectDelta.mode === 'surgical'
      && askLinkUrls.length === 0
    )
      ? ''
      : zineAssetContext

    // For Surfs, never re-feed a prior document's link list — extras (often
    // pulled from YouTube descriptions) would come back on every rebuild.
    const priorLayoutReference = linkCollectionPost && zineAssets.length
      ? pruneSurfToVerifiedUrls(
        artifact.currentRevision.source,
        zineAssets.map(asset => asset.url),
      )
      : artifact.currentRevision.source
    if (!rawResponse) {
    userRequest = structureHtml
      ? [
          'STRUCTURE-FIRST REBUILD — the STRUCTURE TEMPLATE is the authoritative layout and CSS.',
          'Keep class names, grid, spacing, selected-row treatment, and the stylesheet.',
          'Replace only media units and index rows so they match the VERIFIED LINK ASSETS (and maker intent).',
          'Do not invent a different index format.',
          '',
          `STRUCTURE TEMPLATE:\n${structureHtml}`,
          '',
          `REQUEST / MAKER INTENT:\n${generationPrompt}${cardVarContext}${auditSeedContext}${verifiedImageContext}${zineAssetContext}`,
        ].join('\n')
      : (() => {
          // First Primer/gallery builds often start from a thin stub — treat the
          // master shell as layout authority so Update Master actually sticks.
          const priorRaw = artifact.currentRevision.source || ''
          // When {card} is in play, scrub old card chrome from memory so the
          // model doesn't re-copy a previous lockup (double card / giant hero).
          const prior = expandedCardPrompt.imageUrl
            ? stripCardMemoryFromHtml(priorRaw, expandedCardPrompt.imageUrl)
            : priorRaw
          const priorLooksBuilt = prior.length > 800 && /<(?:article|main|section|h1)\b/i.test(prior)
          const shellLedFirstBuild = Boolean(shellContext) && !priorLooksBuilt
          if (designAuthority && objectDelta.mode === 'surgical' && priorLooksBuilt) {
            return [
              objectSurgicalSystemAddon(),
              linkCollectionPost
                ? 'VERIFIED LINK ASSETS remain the sole link source — do not invent or restore URLs outside that block.'
                : '',
              shellContext
                ? 'When a MASTER STYLE SHELL is supplied, keep using its selectors/classes.'
                : '',
              '',
              objectDelta.changeSummary
                ? `REQUESTED CHANGE:\n${objectDelta.changeSummary}`
                : 'REQUESTED CHANGE:\nApply the small differences between PREVIOUS PROMPT and NEW PROMPT.',
              '',
              `NEW PROMPT:\n${generationPrompt}${cardVarContext}${auditSeedContext}${verifiedImageContext}${surgicalLinkAssetContext}${shellContext}`,
              '',
              `PREVIOUS PROMPT:\n${previousObjectPrompt.slice(0, 12_000) || '(none)'}`,
              '',
              `CURRENT DOCUMENT (revise in place):\n${linkCollectionPost ? priorLayoutReference : prior}`,
            ].filter(Boolean).join('\n')
          }
          if (designAuthority || shellLedFirstBuild) {
            return [
              'DESIGN-FIRST REBUILD — the REQUEST is the complete creative brief.',
              'Follow it even when that means abandoning the previous document\'s layout, CSS, footer, and chrome.',
              'If the REQUEST omits a section or style rule, that omission is intentional — do not restore it from the previous document.',
              shellContext
                ? 'When a MASTER STYLE SHELL is supplied below, that CSS is mandatory — use its selectors/classes in the HTML (do not invent a parallel layout).'
                : '',
              linkCollectionPost
                ? 'For this closed link collection, the VERIFIED LINK ASSETS are the sole content source. Do not consult or preserve links from the previous document.'
                : shellLedFirstBuild
                  ? 'Ignore the stub document layout. Build the page structure from the REQUEST + MASTER STYLE SHELL.'
                  : 'Use the previous document only for working content and interaction patterns that still fit the REQUEST.',
              '',
              `REQUEST:\n${generationPrompt}${cardVarContext}${auditSeedContext}${verifiedImageContext}${zineAssetContext}${shellContext}`,
              ...(!linkCollectionPost && priorLooksBuilt && !shellLedFirstBuild
                ? ['', `PREVIOUS DOCUMENT (content/embed reference only):\n${prior}`]
                : []),
            ].filter(Boolean).join('\n')
          }
          if (linkCollectionPost) {
            return [
              'CLOSED COLLECTION REBUILD — VERIFIED LINK ASSETS are the sole link source.',
              'Do not restore retired index rows or media units. Metadata URLs are not PAGE entries.',
              '',
              `REQUEST:\n${generationPrompt}${cardVarContext}${auditSeedContext}${verifiedImageContext}${zineAssetContext}${shellContext}`,
              '',
              `PREVIOUS DOCUMENT (layout/interaction only — link list already pruned to VERIFIED):\n${priorLayoutReference}`,
            ].join('\n')
          }
          return `CURRENT DOCUMENT:\n${prior}\n\nREQUEST:\n${generationPrompt}${cardVarContext}${auditSeedContext}${verifiedImageContext}${zineAssetContext}${shellContext}`
        })()
    }

    const stoppedBeforeProvider = await prisma.artifactGenerationAttempt.findUnique({
      where: { id: attemptId },
      select: { safeErrorCode: true },
    }).then(attempt => attempt?.safeErrorCode === 'cancelled')
    if (stoppedBeforeProvider) throw new Error('Build stopped')

    if (rawResponse) {
      // Maker HTML accepted above — skip model + gather.
    } else if (publishesPastedHtml) {
      await setGenerationStage(attemptId, 'Publishing your HTML directly')
      rawResponse = prompt
    } else if (postType === 'gallery') {
      // Gallery is gather-then-export: literal topic plan (plus its web of
      // related concepts) → kind-routed sources per page → one hash-navigated
      // mini-site where every concept points at the others via labeled edges.
      const signal = generationAttemptSignal(attemptId)
      try {
        await setGenerationStage(attemptId, 'Reading the editable gallery design')
        // Surgical: parse layout hints from the prompt locally — don't spend
        // another model call that can time out before we even restyle.
        const galleryLayout = designAuthority && objectDelta.mode === 'surgical'
          ? normalizeGalleryLayoutSpec({
              ...DEFAULT_GALLERY_LAYOUT,
              ...extractGalleryLayoutHints(generationPrompt),
            })
          : await compileGalleryLayout({
              editablePrompt: generationPrompt,
              provider,
              model,
              userId: user.id,
              signal,
            })
        // Surgical Prompt Test: restyle from current images. Rebuild still
        // re-gathers. Classifier lives above (objectDelta).
        const previousGalleryHtml = artifact.currentRevision?.source?.trim() || ''
        if (designAuthority && objectDelta.mode === 'surgical' && previousGalleryHtml) {
          const reused = extractGalleryDocumentFromHtml(previousGalleryHtml)
          if (reused && reused.hubPage.featured.length >= 4) {
            await setGenerationStage(attemptId, 'Restyling gallery from current images')
            const prompt = displayPrompt.replace(/https?:\/\/\S+/g, '').trim()
              || reused.title
            rawResponse = reused.concepts.length || reused.formThemes.length
              ? buildGalleryWebHtml({
                  title: reused.title,
                  prompt,
                  hubPage: reused.hubPage,
                  concepts: reused.concepts,
                  formThemes: reused.formThemes,
                  layout: galleryLayout,
                })
              : buildGalleryHtml({
                  title: reused.title,
                  prompt,
                  page: reused.hubPage,
                  layout: galleryLayout,
                })
          }
        }
        if (rawResponse) {
          // Fast path finished — skip the gather/curate pipeline below.
        } else {
        const galleryMakerIntent = extractMakerIntent(generationPrompt)
        const seedUrl = imageUrls[0] || null
        await setGenerationStage(
          attemptId,
          seedUrl ? 'Reading your image' : 'Planning gallery searches',
        )
        const plan = await gallerySearchPlan({
          seedImageUrl: seedUrl,
          text: galleryMakerIntent,
          provider,
          model,
          userId: user.id,
          signal,
        })
        await setGenerationStage(attemptId, `Gathering images of ${plan.title}`)
        const HUB_LIMIT = 48
        const CONCEPT_LIMIT = 40
        // Hub and all concept pages gather in parallel — each is its own
        // kind-routed fan-out, so the whole web costs about one gather's wait.
        const [hubDirect, ...conceptGathers] = await Promise.all([
          gatherGalleryImages(plan.queries, { limit: HUB_LIMIT, hints: plan.hints }),
          ...plan.related.map(concept =>
            gatherGalleryImages(concept.queries, { limit: CONCEPT_LIMIT, hints: concept.hints }),
          ),
        ])
        const onTopicCount = hubDirect
          .filter(image => DIRECT_GALLERY_SOURCES.has(image.source)).length

        // Web-hunt is slow (a full model web-search pass) — only pay for it
        // when the fast direct sources came back thin, and only for the hub.
        let webImages: GalleryImage[] = []
        if (onTopicCount < 12 && plan.hints.kind !== 'fine-art') {
          await setGenerationStage(attemptId, 'Searching the web for more images')
          webImages = await huntGalleryWebImages({
            topic: displayPrompt.replace(/https?:\/\/\S+/g, '').trim() || plan.queries[0] || plan.title,
            queries: plan.queries,
            provider,
            model,
            userId: user.id,
            signal,
            limit: 20,
          })
        }
        // Global dedupe: hub keeps first claim, then each concept page keeps
        // what earlier pages didn't already show. Keys are content-hash when
        // available, else normalized URL — not raw strings (CDN aliases).
        const seenKeys = new Set<string>()
        const takePage = (images: GalleryImage[], max: number) => {
          const page: GalleryImage[] = []
          for (const image of dedupeGalleryImages(images)) {
            const key = galleryImageDedupeKey(image)
            if (seenKeys.has(key)) continue
            seenKeys.add(key)
            page.push(image)
            if (page.length >= max) break
          }
          return page
        }
        const hubAssembled = takePage([...webImages, ...hubDirect], HUB_LIMIT)
        const conceptPagesRaw = conceptGathers.map(images => takePage(images, CONCEPT_LIMIT))

        // Search-CDN hits often hotlink-protect — rehost those before export,
        // one fetch per unique URL across the whole web, in bounded chunks.
        const [hubMirroredRaw, ...conceptPagesMirroredRaw] = await mirrorGalleryPages(
          [hubAssembled, ...conceptPagesRaw],
          (done, total) => total > 24
            ? setGenerationStage(attemptId, `Rehosting web images (${done}/${total})`)
            : undefined,
        )
        // Second pass after rehost: identical bytes collapse to one Cloudinary
        // hash even when the gatherer saw different source URLs.
        const seenAfterMirror = new Set<string>()
        const takeMirrored = (images: GalleryImage[]) => {
          const page: GalleryImage[] = []
          for (const image of dedupeGalleryImages(images)) {
            const key = galleryImageDedupeKey(image)
            if (seenAfterMirror.has(key)) continue
            seenAfterMirror.add(key)
            page.push(image)
          }
          return page
        }
        const hubMirrored = takeMirrored(hubMirroredRaw)
        const conceptPagesMirrored = conceptPagesMirroredRaw.map(takeMirrored)
        const seeds: GalleryImage[] = imageUrls.map((url, index) => ({
          title: index === 0 ? 'Your upload' : `Upload ${index + 1}`,
          description: index === 0 ? 'Your upload' : `Upload ${index + 1}`,
          url,
          sourcePage: url,
          source: 'upload',
        }))
        if (!seeds.length && !hubMirrored.length) {
          throw new AIGatewayError(
            'invalid_response',
            'I could not find gallery images for that request. Try a clearer topic or upload a seed image.',
            502,
          )
        }
        // A concept page with a handful of stragglers reads as broken — only
        // concepts that gathered a real gallery earn a node in the web.
        const conceptCandidates = plan.related
          .map((concept, index) => ({
            name: concept.name,
            edge: concept.edge,
            images: conceptPagesMirrored[index] || [],
          }))
          .filter(concept => concept.images.length >= 8)
        const hubImages = [...seeds, ...hubMirrored]
        const prompt = displayPrompt.replace(/https?:\/\/\S+/g, '').trim() || plan.queries.join(' · ')

        // Vision pass: someone looks. Featured exhibition + Form tags + thesis.
        // Hub gets a wider window; concept pages a tighter one. Bounded
        // concurrency keeps us inside the route budget.
        await setGenerationStage(attemptId, 'Looking at the images')
        const curationJobs = [
          {
            topic: plan.title,
            images: hubImages,
            idPrefix: 'hub',
            sampleLimit: 20,
            featuredLimit: 20,
          },
          ...conceptCandidates.map((concept, index) => ({
            topic: `${concept.name} (${concept.edge} · ${plan.title})`,
            images: concept.images,
            idPrefix: `c${index + 1}`,
            sampleLimit: 14,
            featuredLimit: 16,
          })),
        ]
        const curatedPages = await curateGalleryPages(curationJobs, {
          provider,
          model,
          userId: user.id,
          signal,
          concurrency: 2,
          onProgress: (done, total) => setGenerationStage(
            attemptId,
            `Looking at the images (${done}/${total})`,
          ),
        })
        const hubPage = curatedPages[0] || { thesis: '', featured: hubImages, supplementary: [] }
        const concepts = conceptCandidates.map((concept, index) => ({
          name: concept.name,
          edge: concept.edge,
          page: curatedPages[index + 1] || {
            thesis: '',
            featured: concept.images,
            supplementary: [] as GalleryImage[],
          },
        }))
        // Form themes are derived independently from Keyword concepts. Every
        // unique hub/concept/source-material image gets an appearance-only
        // caption + embedding, then joins a cross-topic visual cluster.
        const allPages = [{ page: hubPage }, ...concepts.map(concept => ({ page: concept.page }))]
        let formThemes: GalleryFormTheme[] = []
        try {
          await setGenerationStage(attemptId, 'Comparing every image by form')
          formThemes = await buildGalleryFormThemesFromEmbeddings({
            topic: plan.title,
            pages: allPages,
            onProgress: (done, total) => {
              if (done !== total && done % 5 !== 0) return
              return setGenerationStage(attemptId, `Comparing images by form (${done}/${total})`)
            },
          })
        } catch (error) {
          console.error('[gallery-form] embedding pass failed', error)
        }
        // Keep the former sampled vision-tag path only as a graceful fallback
        // when the embedding pass fails (BYOK is already required upstream).
        if (formThemes.length < 2) {
          const formTags = collectGalleryFormTags(allPages)
          formThemes = buildGalleryFormThemes(allPages, { minImages: 5, maxForms: 4 })
          if (formTags.length >= 3) {
            await setGenerationStage(attemptId, 'Naming the visual threads')
            const clusters = await consolidateGalleryFormThemes({
              topic: plan.title,
              tags: formTags,
              provider,
              model,
              userId: user.id,
              signal,
              maxThemes: 4,
            })
            if (clusters.length) {
              const clustered = buildGalleryFormThemes(allPages, {
                clusters,
                minImages: 5,
                maxForms: 4,
              })
              if (clustered.length >= formThemes.length) formThemes = clustered
            }
          }
          // Last resort: two near-miss themes beat an absent Form group.
          if (formThemes.length < 2) {
            formThemes = buildGalleryFormThemes(allPages, { minImages: 3, maxForms: 4 })
          }
        }
        const totalImages = hubPage.featured.length + hubPage.supplementary.length
          + concepts.reduce(
            (sum, concept) => sum + concept.page.featured.length + concept.page.supplementary.length,
            0,
          )
        if (concepts.length >= 2 || formThemes.length >= 2) {
          await setGenerationStage(
            attemptId,
            `Weaving ${1 + concepts.length + formThemes.length} galleries from ${totalImages} images`,
          )
          rawResponse = buildGalleryWebHtml({
            title: plan.title,
            prompt,
            hubPage,
            concepts,
            formThemes,
            layout: galleryLayout,
          })
        } else {
          // Not enough substantial neighbors — a clean single gallery beats a
          // web with one lonely node.
          await setGenerationStage(attemptId, `Building masonry from ${totalImages} images`)
          rawResponse = buildGalleryHtml({
            title: plan.title,
            prompt,
            page: hubPage,
            layout: galleryLayout,
          })
        }
        } // end full gather path (skipped when designAuthority restyled)
      } finally {
        clearGenerationAttemptSignal(attemptId)
      }
    } else {
      // HTML (`blank`) gets the same long-output budget as the designed
      // formats so an ambitious prompt is never truncated.
      const surgicalHtml = designAuthority && objectDelta.mode === 'surgical'
      const priorHtmlForPatch = (
        linkCollectionPost ? priorLayoutReference : artifact.currentRevision.source
      ) || ''
      // Large Surfs time out when asked to rewrite the whole document for a
      // one-line prompt tweak — ask for search/replace patches instead.
      const surgicalPatch = surgicalHtml
        && priorHtmlForPatch.length >= OBJECT_SURGICAL_PATCH_MIN_HTML
      const longOutput = postType === 'research' || linkCollectionPost || postType === 'blank'
      const signal = generationAttemptSignal(attemptId)

      if (surgicalPatch) {
        await setGenerationStage(attemptId, 'Planning a small HTML patch')
        try {
          const patchModel = pickObjectClassifierModel(
            [provider].filter((item): item is CuratedModelProvider => (
              item === 'openai' || item === 'anthropic'
            )),
            curatedChoice,
          )
          const patchRequest = [
            objectDelta.changeSummary
              ? `REQUESTED CHANGE:\n${objectDelta.changeSummary}`
              : 'REQUESTED CHANGE:\nApply the small differences implied by the new prompt.',
            '',
            `NEW PROMPT (context only — do not rebuild from this):\n${generationPrompt.slice(0, 8_000)}`,
            surgicalLinkAssetContext ? `\n${surgicalLinkAssetContext}` : '',
            '',
            `CURRENT DOCUMENT:\n${priorHtmlForPatch}`,
          ].filter(Boolean).join('\n')
          const patched = await generateAI({
            provider: patchModel.provider,
            model: patchModel.id,
            responseFormat: 'json',
            capabilities: ['text', 'json'],
            maxOutputTokens: 4_000,
            timeoutMs: 45_000,
            signal,
            credential: { userId: user.id },
            messages: [
              { role: 'system', content: objectSurgicalPatchSystemPrompt() },
              { role: 'user', content: patchRequest },
            ],
          })
          const parsed = parseObjectHtmlPatches(patched.text)
          if (parsed) {
            if (!parsed.edits.length) {
              // Prompt tweak needed no HTML change — keep the current doc.
              await setGenerationStage(attemptId, 'No HTML change needed')
              rawResponse = priorHtmlForPatch
            } else {
              const applied = applyObjectHtmlPatches(priorHtmlForPatch, parsed.edits)
              if (applied) {
                await setGenerationStage(
                  attemptId,
                  `Applied ${applied.applied} small HTML edit${applied.applied === 1 ? '' : 's'}`,
                )
                rawResponse = applied.html
              }
            }
          }
        } catch (patchError) {
          // Fall through to full-document surgical / rebuild below.
          console.warn('Surgical HTML patch failed; falling back to full revise', {
            artifactId: artifact.id,
            message: patchError instanceof Error ? patchError.message : String(patchError),
          })
        } finally {
          clearGenerationAttemptSignal(attemptId)
        }
      }

      if (!rawResponse) {
      const capabilities = [
        'text' as const,
        ...(imageUrls.length ? ['vision' as const] : []),
        // Surgical edits should not burn the budget on fresh web search.
        // Player/Scroll stay closed unless the maker explicitly asks to research.
        ...(!surgicalHtml && (postType === 'research' || collectionResearch)
          ? ['web-search' as const]
          : []),
        ...(longOutput || surgicalHtml ? ['long-output' as const] : []),
      ]
      await setGenerationStage(
        attemptId,
        surgicalHtml
          ? (surgicalPatch
            ? `Waiting on ${model} to rewrite after patch fallback`
            : `Waiting on ${model} for a small edit`)
          : `Waiting on ${model} to write the document`,
      )
      // Prompt X-ray rebuilds already carry a full previous document — force
      // web search there burns Sol's output budget on tool calls and often
      // returns a short prose note instead of HTML. Fresh articles still
      // force search; rebuilds keep the tool available but optional.
      const hasPreviousDocument = Boolean(artifact.currentRevision?.source?.trim())
      const forceWebSearch = postType === 'research'
        && !surgicalHtml
        && !(designAuthority && hasPreviousDocument)
      try {
        const generated = await generateAI({
          provider,
          model,
          messages: [
            {
              role: 'system',
              content: surgicalHtml
                ? `${systemPrompt}\n\n${objectSurgicalSystemAddon()}`
                : systemPrompt,
            },
            { role: 'user', content: userRequest, imageUrls },
          ],
          capabilities,
          forceWebSearch,
          // More search ≠ better Primers: X SERPs are scraper-dominated.
          // When we already seeded real tweets, keep search lean for open-web
          // reporting only. Never go back to a 20+ search budget.
          webSearchMaxUses: postType === 'research'
            ? (forceWebSearch
              ? (auditSeedTweetCount >= 20 ? 8 : auditSeedTweetCount > 0 ? 10 : 12)
              : 8)
            : undefined,
          webSearchBlockedDomains: postType === 'research'
            ? [...RESEARCH_WEB_SEARCH_BLOCKED_DOMAINS]
            : undefined,
          maxOutputTokens: surgicalHtml
            ? 24_576
            : postType === 'research' ? 32_768 : longOutput ? 24_576 : 8_192,
          // Full document surgical fallback / Surf rebuilds need the long budget.
          timeoutMs: surgicalHtml || longOutput
            ? (postType === 'research' ? 240_000 : 180_000)
            : 60_000,
          signal: generationAttemptSignal(attemptId),
          streamLongOutput: provider === 'anthropic' && (longOutput || surgicalHtml),
          credential: { userId: user.id },
        })
        rawResponse = generated.text
      } finally {
        clearGenerationAttemptSignal(attemptId)
      }
      }
    }
  } catch (error) {
    const cancelled = attemptId
      ? await prisma.artifactGenerationAttempt.findUnique({
          where: { id: attemptId },
          select: { safeErrorCode: true },
        }).then(attempt => attempt?.safeErrorCode === 'cancelled').catch(() => false)
      : false
    if (cancelled) {
      return NextResponse.json(
        { error: 'Build stopped.', code: 'cancelled', attemptId },
        { status: 499 },
      )
    }
    const gatewayError = error instanceof AIGatewayError ? error : null
    const errorMessage = gatewayError?.message
      || 'Generation hit a server error before reaching the AI provider. Try again.'
    if (attemptId) {
      await failBuild(
        gatewayError?.code || 'provider_unavailable',
        errorMessage,
      ).catch(() => undefined)
    }
    console.error('Artifact generation failed', {
      artifactId: artifact.id,
      userId: user.id,
      provider,
      model,
      code: gatewayError?.code || 'provider_unavailable',
    })
    return NextResponse.json(
      {
        // A non-gateway error never reached the AI provider — blaming the
        // user's key or balance for a server-side failure is misleading.
        error: errorMessage,
        code: gatewayError?.code || 'internal_error',
        attemptId,
      },
      { status: gatewayError?.status || 502 },
    )
  }

  const stoppedBeforeSave = await prisma.artifactGenerationAttempt.findUnique({
    where: { id: attemptId },
    select: { safeErrorCode: true },
  }).then(attempt => attempt?.safeErrorCode === 'cancelled')
  if (stoppedBeforeSave) {
    return NextResponse.json(
      { error: 'Build stopped.', code: 'cancelled', attemptId },
      { status: 499 },
    )
  }

  await setGenerationStage(attemptId, 'Checking the result')
  let source = extractHtmlDocument(rawResponse)
  if (!isCompleteHtmlDocument(source)) {
    // Long article rebuilds often hit the output ceiling mid-document — the
    // model starts a real <html> page but never reaches </html>. Short
    // non-HTML replies are a different failure (common on Sol + forced
    // search against a large previous document).
    const looksTruncated = /<html[\s>]/i.test(rawResponse) && !/<\/html>/i.test(rawResponse)
    const looksProse = rawResponse.trim().length > 0 && rawResponse.trim().length < 2_000 && !/<html[\s>]/i.test(rawResponse)
    const incompleteError = looksTruncated
      ? 'The model response was cut off before finishing the HTML (common on long article rebuilds). Try again, or ask for a smaller edit.'
      : looksProse
        ? 'The model replied with a short note instead of a full HTML page. Try again with Fable, or ask for a smaller edit.'
        : 'The model did not return a complete HTML document. Try again.'
    console.error('Artifact generation incomplete HTML', {
      artifactId: artifact.id,
      attemptId,
      provider,
      model,
      postType,
      designAuthority,
      responseChars: rawResponse.length,
      looksTruncated,
      looksProse,
      preview: rawResponse.slice(0, 240),
      tail: rawResponse.slice(-240),
    })
    await failBuild('invalid_response', incompleteError)
    return NextResponse.json(
      { error: incompleteError, code: 'invalid_response', attemptId },
      { status: 502 },
    )
  }
  if (linkCollectionPost) {
    if (scriptBuildsIframes(source)) {
      const repaired = repairDynamicIframes(source)
      if (!scriptBuildsIframes(repaired)) {
        source = repaired
      } else if (!publishesPastedHtml && userRequest) {
        // One corrective rewrite — models often fix this once told explicitly.
        await setGenerationStage(attemptId, 'Rewriting embeds as static HTML')
        const signal = generationAttemptSignal(attemptId)
        try {
          const regenerated = await generateAI({
            provider,
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userRequest, imageUrls },
              { role: 'assistant', content: rawResponse },
              { role: 'user', content: IFRAME_STATIC_REMINDER },
            ],
            capabilities: [
              'text',
              ...(imageUrls.length ? ['vision' as const] : []),
              'long-output' as const,
            ],
            maxOutputTokens: 24_576,
            timeoutMs: 120_000,
            signal,
            streamLongOutput: provider === 'anthropic',
            credential: { userId: user.id },
          })
          rawResponse = regenerated.text
          const rewritten = extractHtmlDocument(rawResponse)
          if (isCompleteHtmlDocument(rewritten)) {
            source = scriptBuildsIframes(rewritten)
              ? repairDynamicIframes(rewritten)
              : rewritten
          }
        } finally {
          clearGenerationAttemptSignal(attemptId)
        }
      }
      if (scriptBuildsIframes(source)) {
        await failBuild('invalid_response', 'The generated page built its iframes with JavaScript, which the sandbox cannot safely display. Try again.')
        return NextResponse.json(
          {
            error: 'The generated page builds its iframes with JavaScript, which the sandbox blocks into grey boxes. Rebuild to try again.',
          },
          { status: 502 },
        )
      }
    }
    const recreatedId = scriptRecreatesStaticId(source)
    if (recreatedId) {
      await failBuild('invalid_response', `The generated page recreated #${recreatedId} at runtime, which would break its layout. Try again.`)
      return NextResponse.json(
        {
          error: `The generated page recreated #${recreatedId} at runtime, which would break its layout. Rebuild to try again.`,
        },
        { status: 502 },
      )
    }
  }
  if (postType === 'research' || postType === 'gallery') {
    // Enforce the promoted HTML master CSS (Update Master from the HTML tab).
    // Primer + Moodboard both round-trip through gallery/article.shell.html.
    const masterShell = readMasterShell(postType)
    if (masterShell) {
      source = applyMasterShellToHtml(source, masterShell)
    }
  }
  if (postType === 'research') {
    // Hard ban: TwStalker / Nitter / etc. never ship in Audit or body cites.
    // Prefer rewriting to x.com/.../status/... when the path still has an id.
    source = scrubResearchScraperLinks(source)
    // Primer may use pre-verified candidates or image URLs the model found
    // through web search. Found URLs are verified here — fetched and mirrored
    // to Cloudinary — and anything that does not resolve is quietly removed.
    // Moodboards must NOT enter this path: their images are already gathered
    // and mirrored by the gallery pipeline, and researchImages is empty for
    // gallery builds — which previously stripped almost every masonry <img>
    // and left empty .tile shells (thin 300px bars).
    const allowedImages = new Set(researchImages.map(image => image.url))
    // Gallery {card} image is intentional — never drop it as an "unknown" img.
    if (expandedCardPrompt.imageUrl) allowedImages.add(expandedCardPrompt.imageUrl)
    if (cardImageHosted) allowedImages.add(cardImageHosted)
    if (cardImageRaw) allowedImages.add(cardImageRaw)
    const usedImages = [...new Set(
      [...source.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map(match => match[1]),
    )]
    const unknownImages = usedImages.filter(url => !allowedImages.has(url))
    if (unknownImages.length > 0) {
      await setGenerationStage(attemptId, 'Verifying article images')
    }
    for (const [index, url] of unknownImages.entries()) {
      const mirrored = index < 16 && url.startsWith('https://')
        ? await mirrorImageToCloudinary(url, 'wvrld/article-assets')
        : null
      source = mirrored
        ? source.split(url).join(mirrored)
        : dropImageFromDocument(source, url)
    }
  }
  if (surfLikePost && zineAssets.length > 0) {
    // Surf images must come from the verified, mirrored asset set. Unlike the
    // research flow, these URLs are known before generation, so an unknown
    // <img> is either a model invention or a stale hotlink. Remove it and let
    // the document's host-tile fallback show instead of shipping a broken icon.
    const allowedImages = new Set(
      zineAssets.flatMap(asset => asset.image ? [asset.image] : []),
    )
    const usedImages = [...new Set(
      [...source.matchAll(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/gi)]
        .map(match => match[1]),
    )]
    for (const url of usedImages) {
      if (!allowedImages.has(url)) source = dropImageFromDocument(source, url)
    }

    // Direct iframes may only point at pages whose headers we verified allow
    // framing — anything else renders a blocked grey box for every reader.
    const normalize = (url: string) => url.replace(/\/$/, '')
    const allowedFrames = new Set(
      zineAssets.filter(asset => asset.kind === 'iframe').map(asset => normalize(asset.url)),
    )
    const usedFrames = [...source.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)].map(match => match[1])
    const invalidFrames = usedFrames.filter(url => !allowedFrames.has(normalize(url)))
    if (invalidFrames.length > 0) {
      await failBuild('invalid_response', 'The page tried to frame links that could not be verified as frameable. Try again.')
      return NextResponse.json(
        { error: 'The page iframed links that could not be verified as frameable. Try again.' },
        { status: 502 },
      )
    }

    // Hard prune unless the maker explicitly asked for research expansion.
    // Drops index/media units invented from OG/bios (Bandcamp / Instagram / …).
    if (!collectionResearch) {
      source = pruneSurfToVerifiedUrls(source, zineAssets.map(asset => asset.url))
    }
  }
  // After master-shell CSS replace + image mirroring — those steps wipe or
  // rewrite earlier injects if we run too soon.
  if (expandedCardPrompt.imageUrl) {
    source = ensureCardHeaderLayout(source, expandedCardPrompt.imageUrl, prompt)
  }
  if (postcardPost && designAuthority) {
    const postcardIntent = extractMakerIntent(generationPrompt) || displayPrompt
    const requestedCover = preferredCoverImageUrl({
      prompt: postcardIntent,
      previousPrompt: artifact.currentRevision.promptSnapshot || '',
      existingCover: extractPostcardCoverFromHtml(artifact.currentRevision.source || ''),
    })
    if (requestedCover) source = replaceCoverImageInHtml(source, requestedCover)
    const structuredTitle = titleFromMakerNote(postcardIntent)
    if (structuredTitle) {
      source = replaceHtmlTitle(
        replacePostcardVisibleTitle(source, structuredTitle),
        structuredTitle,
      )
    }
    source = clearLeakedPostcardInstructionDescription(source)
  }

  if (source.length > 1_000_000) {
    await failBuild('invalid_response', 'The generated source was too large to save. Try a narrower request.')
    return NextResponse.json({ error: 'Generated source is too large' }, { status: 413 })
  }
  const documentTitle = titleFromHtml(source)
  const titleSource = extractMakerIntent(generationPrompt) || displayPrompt
  const asksToRename = /\b(?:rename|retitle)\b|\b(?:change|set|update)\s+(?:the\s+)?title\b|\b(?:call|name)\s+(?:this|it)\b/i.test(titleSource)
  const linkTitle = linkCollectionPost
    ? titleFromLinkAssets(zineAssets, titleSource)
    : ''
  const promptNote = titleSource
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  const fallbackTitle = (
    linkTitle
    || promptNote
    || displayPrompt.replace(/\s+/g, ' ').split(' ').slice(0, 7).join(' ').replace(/[.!?,;:]+$/, '')
    || 'Link collection'
  ).slice(0, 120)
  // Prefer a good document title, then maker-named / asset fallback. Keep the
  // nav chat title in sync whenever the object earns a real name — not only
  // when the stored title is still "Untitled thing".
  // Sanitize AFTER all slicing — .slice() can split an emoji into a lone
  // surrogate, which Prisma/Postgres reject at save time.
  const generatedTitle = sanitizePostgresText(
    documentTitle && !isPlaceholderArtifactTitle(documentTitle)
      ? documentTitle
      : fallbackTitle,
  )
  const shouldAdoptGeneratedTitle = Boolean(
    generatedTitle
    && !isPlaceholderArtifactTitle(generatedTitle)
    && generatedTitle !== artifact.title.trim()
    && (body.rebuild !== true || asksToRename)
  )
  if (generatedTitle && isPlaceholderArtifactTitle(documentTitle || 'Untitled thing')) {
    source = replaceHtmlTitle(source, generatedTitle)
  }

  try {
    await setGenerationStage(attemptId, 'Saving the new revision')
    const previousRevisionId = artifact.currentRevision.id
    // Postgres rejects U+0000 and lone surrogates — scrub AFTER slicing so a
    // slice boundary can't recreate a broken pair.
    const safeSource = sanitizePostgresText(source)
    const safePromptSnapshot = sanitizePostgresText(generationPrompt.slice(0, 40_000))
    // Chat stores a short receipt — not the full HTML. Dumping gallery/page
    // source into ArtifactMessage was blowing the interactive-transaction
    // timeout on Neon ("generated but could not be saved").
    const chatReceipt = sanitizePostgresText(
      postType === 'text'
        ? rawResponse
        : `Made ${generatedTitle || artifact.title || 'this object'}.`,
    )
    // Large generate lambdas have been observed shipping a stale Prisma
    // client that rejects promptSnapshot/model/provider. Detect that and
    // omit the newer fields so the save still succeeds.
    let revisionClientKnowsMeta = true
    try {
      const { Prisma } = await import('@prisma/client')
      const revModel = Prisma.dmmf?.datamodel?.models?.find((m: { name: string }) => m.name === 'ArtifactRevision')
      revisionClientKnowsMeta = Boolean(
        revModel?.fields?.some((f: { name: string }) => f.name === 'promptSnapshot'),
      )
    } catch {
      revisionClientKnowsMeta = false
    }
    const result = await prisma.$transaction(async tx => {
      const latest = await tx.artifactRevision.findFirst({
        where: { artifactId },
        orderBy: { revisionNumber: 'desc' },
        select: { revisionNumber: true },
      })
      const revision = await tx.artifactRevision.create({
        data: revisionClientKnowsMeta
          ? {
              artifactId,
              revisionNumber: (latest?.revisionNumber || 0) + 1,
              source: safeSource,
              promptSnapshot: safePromptSnapshot,
              model,
              provider,
            }
          : {
              artifactId,
              revisionNumber: (latest?.revisionNumber || 0) + 1,
              source: safeSource,
            },
      })
      const message = recordConversation
        ? await tx.artifactMessage.create({
            data: {
              conversationId: artifact.conversation!.id,
              role: 'assistant',
              content: chatReceipt,
              provider: 'artifact-generation-ai',
              model,
              revisionId: revision.id,
              authorUserId: user.id,
              authorProfileId: artifact.userProfileId,
              speakerProfileId: artifact.userProfileId,
            },
          })
        : null
      if (persistPrompt) {
        const promptMessage = await tx.artifactMessage.findFirst({
          where: {
            conversationId: artifact.conversation!.id,
            provider: 'artifact-design-prompt',
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        })
        if (promptMessage) {
          await tx.artifactMessage.update({
            where: { id: promptMessage.id },
            data: { content: safePromptSnapshot },
          })
        } else {
          await tx.artifactMessage.create({
            data: {
              conversationId: artifact.conversation!.id,
              role: 'system',
              content: safePromptSnapshot,
              provider: 'artifact-design-prompt',
              model,
            },
          })
        }
      }
      await tx.artifact.update({
        where: { id: artifactId },
        data: {
          currentRevisionId: revision.id,
          // Test keeps the live public revision; Save / Build publishes.
          ...(publishRevision ? { publishedRevisionId: revision.id } : {}),
          // Only rename the chat when this revision goes live.
          ...(publishRevision && shouldAdoptGeneratedTitle && generatedTitle
            ? { title: generatedTitle }
            : {}),
          // Feed cover is public — never write it from a Test draft.
          ...(publishRevision && postcardCardSource
            ? { cardSource: sanitizePostgresText(postcardCardSource) }
            : {}),
        },
      })
      // Conditional success — a STOP that already marked this attempt failed
      // rolls the whole transaction back so no object/chat rows survive.
      const claimed = await tx.artifactGenerationAttempt.updateMany({
        where: { id: attemptId, status: 'running' },
        data: {
          status: 'succeeded',
          assistantMessageId: message?.id || null,
          resultRevisionId: revision.id,
          finishedAt: new Date(),
        },
      })
      if (!claimed.count) throw new Error('Build stopped')
      await tx.artifact.updateMany({
        where: { id: artifactId, generationLockId: attemptId },
        data: { generationLockId: null, generationLockUntil: null },
      })
      return {
        revision,
        previousRevisionId,
        persistPrompt,
        published: publishRevision,
        messages: message ? [message] : [],
        title: publishRevision && shouldAdoptGeneratedTitle && generatedTitle
          ? generatedTitle
          : artifact.title,
        previousTitle: artifact.title,
      }
    }, {
      // Large gallery HTML revisions routinely exceed Prisma's 5s default.
      maxWait: 20_000,
      timeout: 120_000,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    const cancelled = await prisma.artifactGenerationAttempt.findUnique({
      where: { id: attemptId },
      select: { safeErrorCode: true },
    }).then(attempt => attempt?.safeErrorCode === 'cancelled').catch(() => false)
    if (cancelled || (error instanceof Error && error.message === 'Build stopped')) {
      return NextResponse.json(
        { error: 'Build stopped.', code: 'cancelled', attemptId },
        { status: 499 },
      )
    }
    const detail = error instanceof Error ? error.message : String(error)
    console.error('Artifact persistence failed', {
      artifactId,
      attemptId,
      message: detail,
      sourceChars: source.length,
    })
    await failBuild(
      'persistence_failed',
      'The result was generated but could not be saved. Retry this request.',
    ).catch(() => undefined)
    // Surface the real DB reason on the attempt stage — Prisma prefixes its
    // messages with the full query payload, so the useful part is the TAIL.
    await setGenerationStage(
      attemptId,
      `Save failed: …${sanitizePostgresText(detail.slice(-300))}`,
    ).catch(() => undefined)
    return NextResponse.json(
      { error: 'The result was generated but could not be saved. Retry this request.', attemptId },
      { status: 500 },
    )
  }
}
