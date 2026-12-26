import { sanitizePostcardSignature } from '@/lib/postcardSignature'

/**
 * Maker presentation — prompt-driven, anchor-backed.
 *
 * Users never pick “themes.” They describe a personality / feeling in plain
 * language; we map that onto a small set of layout anchors + tokens.
 * Freeform prompt in → controlled structure out. Never arbitrary CSS/JS.
 */

export type MakerTheme =
  | 'minimal'
  | 'editorial'
  | 'garden'
  | 'geocities'
  | 'terminal'
  | 'cinema'
  | 'radio'
  | 'zine'
  | 'hud'
  | 'gold'

export type MakerFont = 'sans' | 'serif' | 'mono'
export type MakerDensity = 'compact' | 'cozy' | 'airy'
export type MakerCards = 'grid' | 'list' | 'large'
export type MakerPattern = 'none' | 'dots' | 'grid' | 'grain'

export type PersonalityChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

/**
 * AI facet avatar settings: the user's avatar repeat-tiled from the center.
 * rotation is snapped to 45° steps; zoom is the tile size as a percent of the
 * oversized (2x) facet layer — 10 ≈ the classic "20% of the visible circle."
 */
export type AiFacetSettings = {
  rotation: number
  zoom: number
}

export const DEFAULT_AI_FACET: AiFacetSettings = { rotation: 45, zoom: 10 }

export function normalizeAiFacet(raw: unknown): AiFacetSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AI_FACET }
  const value = raw as Partial<AiFacetSettings>
  const rotation = typeof value.rotation === 'number' && Number.isFinite(value.rotation)
    ? ((Math.round(value.rotation / 45) * 45) % 360 + 360) % 360
    : DEFAULT_AI_FACET.rotation
  const zoom = typeof value.zoom === 'number' && Number.isFinite(value.zoom)
    ? Math.min(32, Math.max(4, Math.round(value.zoom)))
    : DEFAULT_AI_FACET.zoom
  return { rotation, zoom }
}

export type MakerAesthetic = {
  /** Internal layout anchor — never shown as a theme picker. */
  theme: MakerTheme
  bg: string
  surface: string
  accent: string
  text: string
  font: MakerFont
  density: MakerDensity
  cards: MakerCards
  pattern: MakerPattern
  /** Exact latest user-authored prompt applied to these settings. */
  stylePrompt?: string
  /** Legacy display field; stylePrompt is canonical. */
  vibe?: string
  bannerTitle?: string
  /** Short settings chat history (prompt → applied reply). */
  personalityChat?: PersonalityChatMessage[]
  /** How this maker's AI wears their avatar (rotation + pattern zoom). */
  aiFacet?: AiFacetSettings
  /** ASCII / emoji sign-off used on every postcard. Empty → default. */
  postcardSignature?: string
}

export type ThemeMeta = {
  id: MakerTheme
  label: string
  blurb: string
  defaults: Omit<MakerAesthetic, 'theme' | 'stylePrompt' | 'vibe' | 'bannerTitle' | 'personalityChat'>
}

export const THEME_CATALOG: ThemeMeta[] = [
  {
    id: 'minimal',
    label: 'Minimal',
    blurb: 'Narrow left column. Bare type. Almost no chrome.',
    defaults: {
      bg: '#f7f7f5', surface: '#f7f7f5', accent: '#111111', text: '#111111',
      font: 'sans', density: 'airy', cards: 'list', pattern: 'none',
    },
  },
  {
    id: 'editorial',
    label: 'Editorial',
    blurb: 'Magazine masthead, cream paper, stacked covers.',
    defaults: {
      bg: '#f3ebe0', surface: '#fffaf2', accent: '#8a3b12', text: '#1a1410',
      font: 'serif', density: 'airy', cards: 'large', pattern: 'grain',
    },
  },
  {
    id: 'garden',
    label: 'Garden',
    blurb: 'Centered clearing, soft mint, airy grid.',
    defaults: {
      bg: '#e7f2ea', surface: '#ffffff', accent: '#2f7a4b', text: '#143022',
      font: 'sans', density: 'airy', cards: 'grid', pattern: 'dots',
    },
  },
  {
    id: 'geocities',
    label: 'GeoCities',
    blurb: 'Full-bleed 1999 homepage. Marquee + chaos.',
    defaults: {
      bg: '#000080', surface: '#000000', accent: '#ffff00', text: '#00ff00',
      font: 'sans', density: 'compact', cards: 'grid', pattern: 'none',
    },
  },
  {
    id: 'terminal',
    label: 'Terminal',
    blurb: 'Left-flush CRT log. Mono, no bubbles.',
    defaults: {
      bg: '#000000', surface: '#001100', accent: '#33ff66', text: '#33ff66',
      font: 'mono', density: 'compact', cards: 'list', pattern: 'grid',
    },
  },
  {
    id: 'cinema',
    label: 'Cinema',
    blurb: 'Letterboxed center strip. Widescreen stills.',
    defaults: {
      bg: '#050308', surface: '#160e1c', accent: '#ff4dc4', text: '#fff0fb',
      font: 'sans', density: 'cozy', cards: 'large', pattern: 'none',
    },
  },
  {
    id: 'radio',
    label: 'Radio',
    blurb: 'Playlist rows. Station ID up top.',
    defaults: {
      bg: '#1a1410', surface: '#2a221c', accent: '#f0a060', text: '#fff4e8',
      font: 'serif', density: 'cozy', cards: 'list', pattern: 'none',
    },
  },
  {
    id: 'zine',
    label: 'Zine',
    blurb: 'Offset paste-up. Skewed list, xerox grit.',
    defaults: {
      bg: '#1a1208', surface: '#fff7d6', accent: '#ff3b00', text: '#1a1208',
      font: 'sans', density: 'compact', cards: 'list', pattern: 'grain',
    },
  },
  {
    id: 'hud',
    label: 'HUD',
    blurb: 'Dense mosaic tiles. Scanlines, cartridge UI.',
    defaults: {
      bg: '#02040c', surface: '#0c1224', accent: '#39f0ff', text: '#d8f7ff',
      font: 'mono', density: 'compact', cards: 'grid', pattern: 'grid',
    },
  },
  {
    id: 'gold',
    label: 'Gold Room',
    blurb: 'Centered stage. Formal, narrow, warm.',
    defaults: {
      bg: '#1c1208', surface: '#2e2114', accent: '#f0b429', text: '#fff4df',
      font: 'serif', density: 'airy', cards: 'large', pattern: 'none',
    },
  },
]

const THEME_BY_ID = Object.fromEntries(THEME_CATALOG.map(theme => [theme.id, theme])) as Record<MakerTheme, ThemeMeta>

export const DEFAULT_AESTHETIC: MakerAesthetic = {
  theme: 'minimal',
  ...THEME_BY_ID.minimal.defaults,
  vibe: '',
}

/**
 * Site-level baseline for generated Sand objects. This is deliberately
 * separate from profile aesthetics: an object only leaves midnight mode when
 * its own prompt/document explicitly defines another visual treatment.
 */
export const SAND_ARTIFACT_AESTHETIC: MakerAesthetic = {
  theme: 'cinema',
  bg: '#121212',
  surface: '#000000',
  accent: '#9aa4b2',
  text: '#f0f0f0',
  font: 'sans',
  density: 'cozy',
  cards: 'list',
  pattern: 'none',
  vibe: 'midnight black',
}

/** Exact prompts used to generate the starter profiles through the public settings interpreter. */
export const USER_STYLE_PROMPTS: Record<string, string> = {
  pieratt: 'Make my page feel like a quiet, intelligent literary magazine printed on warm cream paper: oversized serif headlines, asymmetrical editorial spacing, rust-brown links, generous breathing room, and a masthead that reads “Pieratt · Reading Room.”',
  john: 'Make my page feel like a contemplative garden clearing: soft botanical greens, calm centered composition, rounded white surfaces, airy spacing, tiny organic dot texture, and a masthead that reads “john’s garden.”',
  marc: 'Make my page feel like midnight art-house cinema: black and deep violet, sharp magenta accents, letterboxed widescreen imagery, centered title-card typography, and a masthead that reads “NOW SHOWING.”',
  nonlinear: 'Make my page feel like a technical CRT terminal and systems blueprint: black background, phosphor green monospace type, left-flush dense rows, visible grid, no decorative cards, and a prompt line reading “nonlinear@wvrld:~$.”',
  david: 'Make my page feel like a soft overnight environmental radio broadcast: warm dark brown, amber and muted orange, elegant serif type, playlist-like horizontal rows, cozy spacing, and a station ID reading “St.GIGA · Overnight.”',
  paul: 'Make my page feel like a maximal 1999 GeoCities rave-flyer homepage: electric blue, neon yellow, cyan and magenta, Comic Sans energy, marquee, visitor counter, under-construction graphics, chunky borders, tiled link cards, and a banner reading “★ PAUL’S PAGE ★.”',
  jack: 'Make my page feel like a curious DIY field-notes zine: chartreuse and hot orange on rough cream paper, xerox grain, skewed cut-and-paste blocks, compact stacked links, bold sans type, and a masthead reading “jack’s zine.”',
  jonathanmann: 'Make my page feel like a game-cartridge HUD: near-black navy, electric cyan, dense three-column mosaic tiles, scanlines, monospace status labels, compact spacing, and a status bar reading “WAMP // STATUS.”',
  jaimeortega: 'Make my page feel like an intimate evening piano recital: deep warm brown, candlelit gold, narrow centered stage, formal serif typography, generous spacing, large cover cards, and a title reading “Evening Recital.”',
}

/** Hand-authored fallbacks used only before prompt generation is available. */
export const USER_AESTHETIC_PRESETS: Record<string, MakerAesthetic> = {
  pieratt: {
    theme: 'editorial',
    ...THEME_BY_ID.editorial.defaults,
    stylePrompt: USER_STYLE_PROMPTS.pieratt,
    vibe: 'warm editorial paper, quiet luxury',
    bannerTitle: 'Pieratt · Reading Room',
  },
  john: {
    theme: 'garden',
    ...THEME_BY_ID.garden.defaults,
    stylePrompt: USER_STYLE_PROMPTS.john,
    vibe: 'contemplative garden green',
    bannerTitle: 'john’s garden',
  },
  marc: {
    theme: 'cinema',
    ...THEME_BY_ID.cinema.defaults,
    stylePrompt: USER_STYLE_PROMPTS.marc,
    vibe: 'midnight violet cinema',
    bannerTitle: 'NOW SHOWING',
  },
  nonlinear: {
    theme: 'terminal',
    ...THEME_BY_ID.terminal.defaults,
    stylePrompt: USER_STYLE_PROMPTS.nonlinear,
    vibe: 'technical blueprint',
    bannerTitle: 'nonlinear@wvrld:~$',
  },
  david: {
    theme: 'radio',
    ...THEME_BY_ID.radio.defaults,
    stylePrompt: USER_STYLE_PROMPTS.david,
    vibe: 'soft environmental radio',
    bannerTitle: 'St.GIGA · Overnight',
  },
  paul: {
    theme: 'geocities',
    ...THEME_BY_ID.geocities.defaults,
    stylePrompt: USER_STYLE_PROMPTS.paul,
    vibe: 'rave flyer neon geocities',
    bannerTitle: '★ PAUL’S PAGE ★',
  },
  jack: {
    theme: 'zine',
    ...THEME_BY_ID.zine.defaults,
    stylePrompt: USER_STYLE_PROMPTS.jack,
    vibe: 'curious chartreuse field notes',
    bannerTitle: 'jack’s zine',
  },
  jonathanmann: {
    theme: 'hud',
    ...THEME_BY_ID.hud.defaults,
    stylePrompt: USER_STYLE_PROMPTS.jonathanmann,
    vibe: 'game cartridge hud',
    bannerTitle: 'WAMP // STATUS',
  },
  jaimeortega: {
    theme: 'gold',
    ...THEME_BY_ID.gold.defaults,
    stylePrompt: USER_STYLE_PROMPTS.jaimeortega,
    vibe: 'piano gold evening',
    bannerTitle: 'Evening Recital',
  },
}

const FONT_STACK: Record<MakerFont, string> = {
  sans: "'PP Neue Montreal', system-ui, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'Geist Mono', ui-monospace, monospace",
}

/** CSS font-family stack for a maker font token — safe to inline into generated CSS. */
export function makerFontStack(font: MakerFont) {
  return FONT_STACK[font]
}

const DENSITY: Record<MakerDensity, { threadPad: string; msgGap: string; cardGap: string; typeScale: string }> = {
  compact: { threadPad: '18px 0 24px', msgGap: '18px', cardGap: '8px', typeScale: '0.94' },
  cozy: { threadPad: '28px 0 36px', msgGap: '28px', cardGap: '12px', typeScale: '1' },
  airy: { threadPad: '40px 0 48px', msgGap: '36px', cardGap: '16px', typeScale: '1.06' },
}

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
}

function isTheme(value: unknown): value is MakerTheme {
  return typeof value === 'string' && value in THEME_BY_ID
}

export function normalizeAesthetic(raw: unknown, fallbackHandle?: string): MakerAesthetic {
  const preset = fallbackHandle
    ? USER_AESTHETIC_PRESETS[fallbackHandle.toLowerCase()]
    : undefined
  const base = { ...DEFAULT_AESTHETIC, ...(preset || {}) }
  if (!raw || typeof raw !== 'object' || Object.keys(raw as object).length === 0) return base
  const value = raw as Partial<MakerAesthetic>
  const theme = isTheme(value.theme) ? value.theme : base.theme
  const themeDefaults = THEME_BY_ID[theme].defaults
  // Saved user settings win. Theme catalog / presets only fill missing fields.
  return {
    theme,
    bg: isHex(value.bg) ? value.bg : themeDefaults.bg,
    surface: isHex(value.surface) ? value.surface : themeDefaults.surface,
    accent: isHex(value.accent) ? value.accent : themeDefaults.accent,
    text: isHex(value.text) ? value.text : themeDefaults.text,
    font: value.font === 'serif' || value.font === 'mono' || value.font === 'sans' ? value.font : themeDefaults.font,
    density: value.density === 'compact' || value.density === 'airy' || value.density === 'cozy' ? value.density : themeDefaults.density,
    cards: value.cards === 'list' || value.cards === 'large' || value.cards === 'grid' ? value.cards : themeDefaults.cards,
    pattern: value.pattern === 'dots' || value.pattern === 'grid' || value.pattern === 'grain' || value.pattern === 'none'
      ? value.pattern
      : themeDefaults.pattern,
    stylePrompt: typeof value.stylePrompt === 'string'
      ? value.stylePrompt.slice(0, 1000)
      : (typeof value.vibe === 'string'
          ? value.vibe.slice(0, 1000)
          : (typeof base.stylePrompt === 'string' ? base.stylePrompt : '')),
    vibe: typeof value.vibe === 'string' ? value.vibe.slice(0, 280) : (typeof base.vibe === 'string' ? base.vibe : ''),
    bannerTitle: typeof value.bannerTitle === 'string'
      ? value.bannerTitle.slice(0, 80)
      : (typeof base.bannerTitle === 'string' ? base.bannerTitle : undefined),
    aiFacet: normalizeAiFacet(value.aiFacet ?? base.aiFacet),
    postcardSignature: typeof value.postcardSignature === 'string'
      ? sanitizePostcardSignature(value.postcardSignature)
      : (typeof base.postcardSignature === 'string' ? base.postcardSignature : undefined),
    personalityChat: Array.isArray(value.personalityChat)
      ? value.personalityChat
          .filter((m): m is PersonalityChatMessage =>
            !!m
            && (m.role === 'user' || m.role === 'assistant')
            && typeof m.content === 'string',
          )
          .slice(-12)
          .map(m => ({ role: m.role, content: m.content.slice(0, 500) }))
      : base.personalityChat,
  }
}

/** Apply a layout anchor, resetting tokens to that anchor’s defaults. */
export function applyTheme(theme: MakerTheme, current?: Partial<MakerAesthetic>): MakerAesthetic {
  return normalizeAesthetic({
    ...THEME_BY_ID[theme].defaults,
    theme,
    stylePrompt: current?.stylePrompt,
    vibe: current?.vibe,
    bannerTitle: current?.bannerTitle,
    personalityChat: current?.personalityChat,
    aiFacet: current?.aiFacet,
    postcardSignature: current?.postcardSignature,
  })
}

/** Map freeform vibe language onto a layout anchor + token tint. */
export function aestheticFromVibe(vibe: string, current?: Partial<MakerAesthetic>): MakerAesthetic {
  const text = vibe.toLowerCase()
  let theme: MakerTheme = current?.theme && isTheme(current.theme) ? current.theme : 'minimal'

  if (/geo|geocities|blink|under.?construction|marquee|gif|neon|rave|y2k|myspace|90s|comic sans|visitor counter/.test(text)) theme = 'geocities'
  else if (/terminal|crt|hack|mono|blueprint|code|matrix|cli|shell|linux|hacker/.test(text)) theme = 'terminal'
  else if (/cinema|film|movie|violet|midnight|letterbox|widescreen|noir|trailer/.test(text)) theme = 'cinema'
  else if (/radio|station|ambient|overnight|playlist|dj|broadcast|fm/.test(text)) theme = 'radio'
  else if (/zine|xerox|cut.?and.?paste|field note|chartreuse|punk|diy|scrapbook|collage/.test(text)) theme = 'zine'
  else if (/hud|game|cartridge|arcade|wamp|pixel|rpg|status bar|sci-?fi ui/.test(text)) theme = 'hud'
  else if (/gold|piano|evening|stage|curtain|recital|luxury|warm|brass|velvet/.test(text)) theme = 'gold'
  else if (/garden|green|contemplative|moss|forest|soft|calm|botanical|zen/.test(text)) theme = 'garden'
  else if (/editorial|serif|paper|literary|quiet luxury|reading|magazine|essay|bookish/.test(text)) theme = 'editorial'
  else if (/minimal|plain|bare|nothing|simple|clean|sparse|quiet|whitespace/.test(text)) theme = 'minimal'

  const next = applyTheme(theme, {
    ...current,
    stylePrompt: vibe.slice(0, 1000),
    vibe: vibe.slice(0, 280),
    personalityChat: current?.personalityChat,
  })

  // Soft color overrides from vibe words without leaving the anchor.
  if (/red|crimson|scarlet/.test(text) && theme !== 'geocities') {
    next.bg = '#160a0a'; next.surface = '#2a1212'; next.accent = '#ff6b6b'; next.text = '#ffe8e8'
  } else if (/pink|magenta/.test(text) && theme !== 'geocities') {
    next.bg = '#120c10'; next.surface = '#261820'; next.accent = '#ff6ea8'; next.text = '#ffe8f2'
  } else if (/cream|paper|ivory|warm white/.test(text)) {
    next.bg = '#f4efe6'; next.surface = '#fffaf1'; next.accent = '#8b4513'; next.text = '#1c1410'
  } else if (/blue|ocean|navy/.test(text) && theme !== 'geocities' && theme !== 'hud') {
    next.bg = '#0a1018'; next.surface = '#142033'; next.accent = '#6eb6ff'; next.text = '#e8f1ff'
  }

  if (/compact|dense|tight/.test(text)) next.density = 'compact'
  else if (/airy|spacious|open|breathing/.test(text)) next.density = 'airy'

  if (/list|stack|playlist|rows/.test(text)) next.cards = 'list'
  else if (/large|poster|hero|cover/.test(text)) next.cards = 'large'
  else if (/grid|tiles|mosaic/.test(text)) next.cards = 'grid'

  if (/banner|masthead|title[:\s]/.test(text)) {
    const titled = vibe.match(/(?:banner|masthead|title)\s*[:—-]\s*[“"']?([^”"'\n]+)[”"']?/i)
    if (titled?.[1]) next.bannerTitle = titled[1].trim().slice(0, 80)
  }

  return next
}

/** Turn a personality prompt into saved aesthetic + a short assistant reply. */
export function interpretPersonalityPrompt(
  prompt: string,
  current?: Partial<MakerAesthetic>,
): { aesthetic: MakerAesthetic; reply: string } {
  const cleaned = prompt.trim().slice(0, 280)
  const aesthetic = aestheticFromVibe(cleaned, current)
  const meta = THEME_BY_ID[aesthetic.theme]
  const reply = [
    'Got it — I reshaped the page around that.',
    meta.blurb.replace(/\.$/, '').toLowerCase() + '.',
    aesthetic.bannerTitle ? `Banner: “${aesthetic.bannerTitle}.”` : null,
    'You can keep refining it in plain language.',
  ].filter(Boolean).join(' ')

  const prior = current?.personalityChat || []
  aesthetic.personalityChat = [
    ...prior,
    { role: 'user' as const, content: cleaned },
    { role: 'assistant' as const, content: reply },
  ].slice(-12)

  return { aesthetic, reply }
}

export function aestheticCssVars(aesthetic: MakerAesthetic): Record<string, string> {
  const density = DENSITY[aesthetic.density]
  const pattern = {
    none: 'none',
    dots: 'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px)',
    grid: 'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
    grain: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 200 200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.85\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'0.35\'/%3E%3C/svg%3E")',
  }[aesthetic.pattern]
  const patternSize = {
    none: 'auto',
    dots: '14px 14px',
    grid: '24px 24px, 24px 24px',
    grain: '180px 180px',
  }[aesthetic.pattern]

  return {
    '--maker-bg': aesthetic.bg,
    '--maker-surface': aesthetic.surface,
    '--maker-accent': aesthetic.accent,
    '--maker-text': aesthetic.text,
    '--maker-font': FONT_STACK[aesthetic.font],
    '--maker-thread-pad': density.threadPad,
    '--maker-msg-gap': density.msgGap,
    '--maker-card-gap': density.cardGap,
    '--maker-type-scale': density.typeScale,
    '--maker-pattern': pattern,
    '--maker-pattern-size': patternSize,
  }
}

export function aestheticStyleAttr(aesthetic: MakerAesthetic): Record<string, string> {
  return aestheticCssVars(aesthetic)
}

export function themeLabel(theme: MakerTheme) {
  return THEME_BY_ID[theme]?.label || theme
}
