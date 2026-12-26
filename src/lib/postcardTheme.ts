/**
 * Maker color controls for the Postcard — text ink, card stock, and the
 * button/highlight fill. Serialized as labeled intent lines (`textColor:` /
 * `cardColor:` / `buttonColor:`) so the deterministic rebuild pipeline
 * round-trips them, and rendered as CSS custom properties so one var change
 * restyles the whole card.
 *
 * The page behind the card is never maker-colored: every page shares the one
 * default background so cards can move between contexts (front-page carousel,
 * object page, grid) without the backdrop jumping. Legacy `pageBackground:`
 * intent lines are ignored.
 */

export type PostcardTheme = {
  /** All copy on both faces; opacity steps derive from this one ink. */
  textColor: string
  /** Cover headline only — falls back to textColor when unset. */
  titleColor: string
  /** Card stock (front face behind the cover photo, and the back). */
  cardColor: string
  /** Open / Send pill fill; the pill ink is derived for contrast. */
  buttonColor: string
}

export const POSTCARD_DEFAULT_INK = '#f6f1e8'
export const POSTCARD_DEFAULT_CARD = '#1a1612'
export const POSTCARD_DARK_INK = '#1a1612'

/** Hex only — the editor picker emits hex, and hex survives regex round-trips. */
export function sanitizePostcardColor(value?: string | null): string {
  const color = (value || '').trim().toLowerCase()
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(color) ? color : ''
}

export function emptyPostcardTheme(): PostcardTheme {
  return { textColor: '', titleColor: '', cardColor: '', buttonColor: '' }
}

export function normalizePostcardTheme(theme?: Partial<PostcardTheme> | null): PostcardTheme {
  return {
    textColor: sanitizePostcardColor(theme?.textColor),
    titleColor: sanitizePostcardColor(theme?.titleColor),
    cardColor: sanitizePostcardColor(theme?.cardColor),
    buttonColor: sanitizePostcardColor(theme?.buttonColor),
  }
}

export function postcardThemeIsEmpty(theme: PostcardTheme): boolean {
  return !theme.textColor && !theme.titleColor && !theme.cardColor && !theme.buttonColor
}

/** WCAG-ish relative luminance → dark or cream ink that stays readable on a fill. */
export function readablePostcardInk(color: string): string {
  const hex = sanitizePostcardColor(color)
  if (!hex) return POSTCARD_DARK_INK
  const value = hex.slice(1)
  const size = value.length <= 4 ? 1 : 2
  const channel = (index: number) => {
    const raw = value.slice(index * size, index * size + size)
    return parseInt(size === 1 ? raw + raw : raw, 16) / 255
  }
  const linear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * linear(channel(0)) + 0.7152 * linear(channel(1)) + 0.0722 * linear(channel(2))
  return luminance > 0.42 ? POSTCARD_DARK_INK : POSTCARD_DEFAULT_INK
}

/** Labeled intent lines — only the controls the maker actually set. */
export function postcardThemeIntentLines(theme: PostcardTheme): string[] {
  const normalized = normalizePostcardTheme(theme)
  return [
    normalized.textColor ? `textColor: ${normalized.textColor}` : '',
    normalized.titleColor ? `titleColor: ${normalized.titleColor}` : '',
    normalized.cardColor ? `cardColor: ${normalized.cardColor}` : '',
    normalized.buttonColor ? `buttonColor: ${normalized.buttonColor}` : '',
  ].filter(Boolean)
}

function themeLine(intent: string, field: string) {
  const match = (intent || '').match(
    new RegExp(`(?:^|\\n)\\s*(?:[-*]\\s*)?${field}\\s*:\\s*([^\\n]+)`, 'i'),
  )
  return (match?.[1] || '').trim()
}

export function extractPostcardThemeFromIntent(intent: string): PostcardTheme {
  return normalizePostcardTheme({
    textColor: themeLine(intent, 'textColor'),
    titleColor: themeLine(intent, 'titleColor'),
    cardColor: themeLine(intent, 'cardColor'),
    buttonColor: themeLine(intent, 'buttonColor'),
  })
}

/**
 * The document's custom properties as a plain map — baked into `:root` at
 * build time, and pushed live into the rendered iframe by the editor
 * (postMessage) so color play never needs a rebuild.
 */
export function postcardThemeVarMap(
  theme: Partial<PostcardTheme> | null | undefined,
  fallbackCard = POSTCARD_DEFAULT_CARD,
): Record<string, string> {
  const normalized = normalizePostcardTheme(theme)
  const ink = normalized.textColor || POSTCARD_DEFAULT_INK
  const button = normalized.buttonColor || POSTCARD_DEFAULT_INK
  return {
    '--pc-ink': ink,
    '--pc-title': normalized.titleColor || ink,
    '--pc-card': normalized.cardColor || fallbackCard,
    '--pc-button': button,
    '--pc-button-ink': readablePostcardInk(button),
  }
}

/** `:root` custom properties for a freshly built object document. */
export function postcardThemeVarsCss(
  theme: PostcardTheme,
  fallbackCard = POSTCARD_DEFAULT_CARD,
): string {
  return Object.entries(postcardThemeVarMap(theme, fallbackCard))
    .map(([name, value]) => `${name}: ${value};`)
    .join(' ')
}

/*
 * var() reference strings with legacy fallbacks. The directory injector CSS
 * uses these too, so cards baked before the vars existed keep their colors
 * while themed cards win via their own :root declarations.
 */
export const PC_INK = `var(--pc-ink, ${POSTCARD_DEFAULT_INK})`
export const PC_TITLE = `var(--pc-title, ${POSTCARD_DEFAULT_INK})`
export const PC_CARD = `var(--pc-card, ${POSTCARD_DEFAULT_CARD})`
export const PC_BUTTON = `var(--pc-button, ${POSTCARD_DEFAULT_INK})`
export const PC_BUTTON_INK = `var(--pc-button-ink, ${POSTCARD_DARK_INK})`
export const PC_BUTTON_HOVER = `color-mix(in srgb, ${PC_BUTTON} 92%, #fff)`
/** The slightly-darker back face is derived from the card stock. */
export const PC_CARD_BACK = `color-mix(in srgb, ${PC_CARD} 88%, #000)`

/** Ink at an opacity step — replaces the old hard-coded rgba(246,241,232,x). */
export function pcInk(percent: number): string {
  return `color-mix(in srgb, ${PC_INK} ${percent}%, transparent)`
}
