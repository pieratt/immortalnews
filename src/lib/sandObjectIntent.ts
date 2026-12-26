import { type ArtifactPostType } from '@/lib/artifactTypes'
import { extractSandUrls } from '@/lib/sandUnfurl'

/** Live buildable templates — Chat excluded; Music/Analysis retired. */
export type SandObjectBuildType = 'page' | 'scroll' | 'postcard' | 'gallery' | 'research' | 'blank'

export type SandObjectIntent = {
  type: SandObjectBuildType
  /**
   * `explicit` = named a template;
   * `rebuild` = remake current/existing object;
   * `links` = pasted media / link bundle → offer a new Player.
   */
  kind: 'explicit' | 'rebuild' | 'links'
}

/** Enough distinct generic links that a Player (link bundle) is a natural next step. */
const LINK_DUMP_MIN = 2

/**
 * Hosts that already play inside a Sand Player — a single paste of one of
 * these should offer a Player, not fall through as ordinary chat.
 */
const PLAYER_MEDIA_HOSTS = new Set([
  'youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'vimeo.com', 'dailymotion.com', 'streamable.com', 'twitch.tv',
  'open.spotify.com', 'spotify.com', 'soundcloud.com', 'mixcloud.com',
  'music.apple.com', 'podcasts.apple.com',
  'giphy.com', 'archive.org',
])

export function isSandPlayerMediaUrl(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (PLAYER_MEDIA_HOSTS.has(host)) return true
    return /(^|\.)bandcamp\.com$/.test(host)
  } catch {
    return false
  }
}

const TYPE_PATTERNS: Array<{ type: SandObjectBuildType; patterns: RegExp[] }> = [
  {
    type: 'gallery',
    patterns: [
      /\bmoodboards?\b/i,
      /\bgaller(?:y|ies)\b/i,
      /\bimage\s*grids?\b/i,
      /\bphoto\s*(?:sets?|grids?|albums?)\b/i,
    ],
  },
  {
    type: 'research',
    patterns: [
      /\bprimers?\b/i,
      // Former product name — still accept in NL.
      /\bheadshots?\b/i,
      /\btop\s*fives?\b/i,
      /\barticles?\b/i,
      /\bresearch\b/i,
      /\bessays?\b/i,
      /\bwrite\s+(?:me\s+)?(?:an?\s+)?article\b/i,
    ],
  },
  {
    type: 'scroll',
    patterns: [
      /\bscrolls?\b/i,
      /\breading\s*(?:docs?|documents?|lists?)\b/i,
      /\bfull[-\s]?viewport\s*(?:pages?|docs?)\b/i,
    ],
  },
  {
    type: 'postcard',
    patterns: [
      /\bpostcards?\b/i,
      /\bmailers?\b/i,
    ],
  },
  {
    type: 'page',
    patterns: [
      // Product name first — "make it a Player/TV/Surf" must beat incidental words.
      // Do NOT match bare "page"/"webpage": everyday English ("make a page that…")
      // means a custom HTML sandbox, not a link-collection Player.
      /\bplayers?\b/i,
      /\btvs?\b/i,
      /\bsurfs?\b/i,
      /\bcollections?\b/i,
      /\blink\s*bundles?\b/i,
      /\bzines?\b/i,
      // Former Music template — playlists are TV link bundles now.
      /\bplaylists?\b/i,
    ],
  },
  {
    type: 'blank',
    patterns: [
      /\bsandbox(?:es)?\b/i,
      /\bhtml\s*(?:pages?|docs?|documents?)\b/i,
      /\bwebpages?\b/i,
      /\b(?:web)?apps?\b/i,
      /\bexperiments?\b/i,
    ],
  },
]

/**
 * Create-ish asks that describe a little interactive HTML toy without naming
 * Sandbox — "giant button that makes a sound", "clickable widget", etc.
 */
const SANDBOX_INFER =
  /\b(?:giant\s+)?buttons?\b[\s\S]{0,80}\b(?:sound|audio|noise|beep|click|press)\b|\b(?:sound|audio|noise|beep)\b[\s\S]{0,80}\b(?:buttons?|click|press)\b|\bwhen\s+(?:you\s+)?(?:click|press|tap)\b|\bplay(?:s)?\s+(?:a\s+)?(?:sound|audio|noise|beep)\b|\bmakes?\s+a\s+sound\b|\b(?:interactive|clickable)\b(?:\s+\w+){0,6}\b(?:page|widget|toy|demo|thing)?\b|\bhtml\s*(?:toy|widget|demo)\b|\b(?:canvas|animation|particle)s?\b/i

const CREATE_INTENT =
  /\b(?:create|make|build|generate|craft|spin\s*up|start|publish|run)\b|\bwant(?:ed)?\s+(?:you\s+)?to\s+(?:create|make|build|rebuild|remake)|wanna\s+(?:create|make|build)|\bnew\s+(?:galler(?:y|ies)|moodboards?|articles?|primers?|collections?|surfs?|sandbox(?:es)?|playlists?|apps?|pages?|zines?|postcards?|essays?|research|top\s*fives?)\b/i

const REBUILD_INTENT =
  /\b(?:rebuild|remake|redo|regenerate|recreate|rework|revise)\b/i

/**
 * On an existing object thread, makers often ask for UI/content changes without
 * saying "rebuild" — "add Like buttons", "update the interface", etc.
 * Those should offer a rebuild, not silently post as human-only chat.
 */
const REVISE_ON_OBJECT_INTENT =
  /\b(?:add|put|include|give|attach|insert)\b[\s\S]{0,100}\b(?:buttons?|likes?|saves?|leaderboards?|open\s*↗|index|rows?|links?|cover|image|photo)\b|\b(?:update|change|fix|tweak|adjust|improve|clean\s*up|restyle|redesign|swap|replace)\b[\s\S]{0,120}\b(?:interface|layout|design|index|surf|page|object|collection|rows?|links?|buttons?|headline|title|count|counter|sound|cover|image|photo|background)\b|\b(?:use|set|apply)\s+(?:this|that|the)\s+(?:image|photo|picture|url|cover)\b|\b(?:can we|could we|can you|could you|please|let's|lets)\b[\s\S]{0,80}\b(?:add|update|change|fix|rebuild|remake|put|include|make|use|set)\b/i

function normalizeBuildType(type: ArtifactPostType | string): SandObjectBuildType | null {
  if (type === 'text' || type === 'music' || type === 'analysis') return null
  if (type === 'zine') return 'page'
  if (
    type === 'page'
    || type === 'scroll'
    || type === 'postcard'
    || type === 'gallery'
    || type === 'research'
    || type === 'blank'
  ) {
    return type
  }
  return null
}

/**
 * Prefer type mentions that sit near a create/make verb (common: title first,
 * "make it a Surf" at the end). Fall back to earliest mention.
 */
function bestMentionedType(text: string): SandObjectBuildType | null {
  const createIndexes = [...text.matchAll(
    /\b(?:create|make|build|generate|craft|spin\s+up|start|publish|run|wanna|rebuild|remake)\b/gi,
  )].map(match => match.index ?? 0)

  let best: { type: SandObjectBuildType; score: number } | null = null
  for (const entry of TYPE_PATTERNS) {
    for (const pattern of entry.patterns) {
      const global = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
      for (const match of text.matchAll(global)) {
        const index = match.index ?? 0
        // Later mentions win slightly — makers often name the template at the end.
        let score = index
        for (const createAt of createIndexes) {
          const delta = index - createAt
          if (delta >= 0 && delta < 56) {
            score += 100_000 - delta
          }
        }
        if (!best || score > best.score) {
          best = { type: entry.type, score }
        }
      }
    }
  }
  return best?.type ?? null
}

/**
 * Detect natural-language intent to create/rebuild a Wvrld object template.
 * Returns null for ordinary chat (no confirm chip).
 */
export function detectSandObjectIntent(
  prompt: string,
  options?: { currentType?: ArtifactPostType | string | null },
): SandObjectIntent | null {
  const text = prompt.replace(/\s+/g, ' ').trim()
  if (!text) return null

  const mentioned = bestMentionedType(text)
  const wantsCreate = CREATE_INTENT.test(text)
  const wantsRebuild = REBUILD_INTENT.test(text)
  // Soft ask: "eigenrobot gallery please" / "a Primer please" — type named,
  // polite closer, not a question about an existing object.
  const softCreate = Boolean(
    mentioned
    && /\b(?:please|pls)\b/i.test(text)
    && !/\b(?:what|how|why|which|when|who)\b/i.test(text),
  )
  const current = options?.currentType
    ? normalizeBuildType(options.currentType)
    : null

  // "create a new gallery" / "ideally make it a TV/Surf" / "gallery please"
  if (mentioned && (wantsCreate || wantsRebuild || softCreate)) {
    return { type: mentioned, kind: wantsRebuild && !wantsCreate ? 'rebuild' : 'explicit' }
  }

  // "rebuild this with a focus on wizards" on an existing object thread
  if (wantsRebuild && current) {
    return { type: current, kind: 'rebuild' }
  }

  // "add Like buttons to each of the links" / "update the interface" on a
  // live object — treat as a rebuild offer for the current template.
  if (current && REVISE_ON_OBJECT_INTENT.test(text)) {
    return { type: current, kind: 'rebuild' }
  }

  // "make a page with a giant button that makes a sound" — no template named,
  // but the ask is clearly a custom interactive sandbox (not TV/Primer/etc.).
  // Skip when already on an object thread so revise/rebuild paths stay primary.
  if (!current && wantsCreate && SANDBOX_INFER.test(text)) {
    return { type: 'blank', kind: 'explicit' }
  }

  // Paste of several links, or even one Player-native URL (YouTube, Spotify,
  // Vimeo, …) with no other object ask → offer a Player.
  const urls = extractSandUrls(prompt)
  const linkCount = urls.length
  const playerLinkCount = urls.filter(isSandPlayerMediaUrl).length
  if (linkCount >= LINK_DUMP_MIN || playerLinkCount >= 1) {
    // On an existing TV, treat the dump as "add/update these links".
    if (current === 'page' || current === 'postcard') {
      return { type: current, kind: 'rebuild' }
    }
    // Don't hijack a Moodboard / Primer / Sandbox thread into a TV.
    if (current) return null
    return { type: 'page', kind: 'links' }
  }

  return null
}
