/**
 * Bound postcard title treatment — type notes become lockup CSS, not AI copy.
 * First line / quoted text is the title; the rest is placement + style.
 */

export type PostcardTitleFamily = 'serif' | 'sans'
export type PostcardTitleSize = 'small' | 'medium' | 'large' | 'huge'
export type PostcardTitlePlace = 'top' | 'center' | 'bottom'
export type PostcardTitleAlign = 'left' | 'center' | 'right'
export type PostcardTitleInk = 'light' | 'dark' | 'color' | 'custom'

export type PostcardTitleTreatment = {
  text: string
  family: PostcardTitleFamily
  size: PostcardTitleSize
  place: PostcardTitlePlace
  align: PostcardTitleAlign
  stretch: boolean
  ink: PostcardTitleInk
  inkColor: string
  stylePrompt: string
}

/** Named inks the title-style field can bind without going through the model. */
export const POSTCARD_TITLE_INK_COLORS: Record<string, string> = {
  red: '#e03131',
  crimson: '#c92a2a',
  orange: '#f76707',
  amber: '#f59f00',
  gold: '#f0c14b',
  yellow: '#f6c945',
  lime: '#74b816',
  green: '#2f9e44',
  emerald: '#0ca678',
  teal: '#12b886',
  cyan: '#15aabf',
  blue: '#1c7ed6',
  indigo: '#4c6ef5',
  violet: '#7048e8',
  purple: '#9c36b5',
  magenta: '#c2255c',
  pink: '#e64980',
  rose: '#f06595',
  brown: '#8d6e4c',
  cream: '#f6f1e8',
}

const NAMED_INK = Object.keys(POSTCARD_TITLE_INK_COLORS).join('|')

const STYLE_TOKEN = new RegExp(
  String.raw`\b(?:serif|sans-serif|sans|small|tiny|medium|large|big|huge|giant|top|bottom|middle|centered?|centre(?:d)?|left|right|stretch(?:ed)?|wide|uppercase|elegant|italic|bold|thin|heavy|black|dark|white|light|off-white|colou?rful|rainbow|neon|color|${NAMED_INK})\b|#(?:[0-9a-f]{3}|[0-9a-f]{6})\b`,
  'gi',
)

export const DEFAULT_POSTCARD_TITLE_TREATMENT: Omit<PostcardTitleTreatment, 'text' | 'stylePrompt'> = {
  family: 'sans',
  size: 'large',
  place: 'bottom',
  align: 'left',
  stretch: false,
  ink: 'light',
  inkColor: '',
}

function isStyleOnly(value: string) {
  const leftover = value.replace(STYLE_TOKEN, ' ').replace(/[,./|–—-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return leftover.length < 2
}

export function extractPostcardTitleText(raw: string) {
  const value = (raw || '').trim()
  if (!value) return ''
  const quoted = value.match(/["“]([^"”]+)["”]/)
  if (quoted?.[1]?.trim()) return quoted[1].replace(/\s+/g, ' ').trim()
  const lines = value.split('\n').map(line => line.trim()).filter(Boolean)
  if (lines[0] && !isStyleOnly(lines[0])) {
    return lines[0].replace(/\s+/g, ' ').trim().slice(0, 80)
  }
  const stripped = value.replace(STYLE_TOKEN, ' ').replace(/[,./|–—-]+/g, ' ').replace(/\s+/g, ' ').trim()
  return stripped.slice(0, 80)
}

export function extractPostcardTitleStylePrompt(raw: string) {
  const value = (raw || '').trim()
  if (!value) return ''
  const quoted = value.match(/["“]([^"”]+)["”]/)
  if (quoted) return value.replace(quoted[0], ' ').replace(/\s+/g, ' ').trim()
  const lines = value.split('\n').map(line => line.trim()).filter(Boolean)
  if (lines.length > 1 && !isStyleOnly(lines[0])) {
    return lines.slice(1).join(' ').replace(/\s+/g, ' ').trim()
  }
  return isStyleOnly(value) ? value.replace(/\s+/g, ' ').trim() : ''
}

export function parsePostcardTitleTreatment(raw: string, fallbackTitle = ''): PostcardTitleTreatment {
  const source = (raw || '').trim()
  const text = extractPostcardTitleText(source) || fallbackTitle.trim() || 'Postcard'
  const stylePrompt = extractPostcardTitleStylePrompt(source)
  const hay = `${source}\n${stylePrompt}`.toLowerCase()
  const family: PostcardTitleFamily = /\bserif\b/.test(hay) && !/\bsans(?:-serif)?\b/.test(hay)
    ? 'serif'
    : 'sans'
  const size: PostcardTitleSize = /\b(?:huge|giant)\b/.test(hay)
    ? 'huge'
    : /\b(?:small|tiny)\b/.test(hay)
      ? 'small'
      : /\bmedium\b/.test(hay)
        ? 'medium'
        : /\b(?:large|big)\b/.test(hay)
          ? 'large'
          : DEFAULT_POSTCARD_TITLE_TREATMENT.size
  const hasTop = /\btop\b/.test(hay)
  const hasBottom = /\bbottom\b/.test(hay)
  const hasLeft = /\bleft\b/.test(hay)
  const hasRight = /\bright\b/.test(hay)
  const hasMiddle = /\b(?:middle|vertically\s+cent(?:er|re)(?:ed)?)\b/.test(hay)
  const hasCentered = /\b(?:centered|centred|centre|center)\b/.test(hay)
  const place: PostcardTitlePlace = (hasMiddle || (hasCentered && !hasTop && !hasBottom))
    ? 'center'
    : hasTop
      ? 'top'
      : hasBottom
        ? 'bottom'
        : DEFAULT_POSTCARD_TITLE_TREATMENT.place
  const align: PostcardTitleAlign = hasRight
    ? 'right'
    : hasLeft
      ? 'left'
      : (hasCentered || (hasMiddle && !hasLeft && !hasRight))
        ? 'center'
        : DEFAULT_POSTCARD_TITLE_TREATMENT.align
  const stretch = /\bstretch(?:ed)?\b|\bwide\b|\buppercase\b/.test(hay)
  const inkColor = extractPostcardTitleInkColor(source)
  const ink: PostcardTitleInk = /\b(?:colou?rful|rainbow|neon)\b/.test(hay)
    || (/\bcolor\b/.test(hay) && !inkColor)
    ? 'color'
    : inkColor
      ? 'custom'
      : /\b(?:black|dark)\b/.test(hay)
        ? 'dark'
        : /\b(?:white|light|off-white)\b/.test(hay)
          ? 'light'
          : DEFAULT_POSTCARD_TITLE_TREATMENT.ink
  return { text, family, size, place, align, stretch, ink, inkColor, stylePrompt }
}

export function extractPostcardTitleInkColor(raw: string) {
  const value = (raw || '').trim()
  if (!value) return ''
  const hex = value.match(/#(?:[0-9a-f]{3}|[0-9a-f]{6})\b/i)
  if (hex?.[0]) return hex[0].toLowerCase()
  const named = value.toLowerCase().match(new RegExp(`\\b(?:${NAMED_INK})\\b`))
  if (!named?.[0]) return ''
  return POSTCARD_TITLE_INK_COLORS[named[0]] || ''
}

export function formatPostcardTitleField(text: string, stylePrompt: string) {
  const title = (text || '').trim()
  const style = (stylePrompt || '').trim()
  if (!style) return title
  if (!title) return style
  return `${title}\n${style}`
}

export function postcardTitleLockupAttrs(treatment: PostcardTitleTreatment) {
  const color = treatment.ink === 'custom' ? treatment.inkColor : ''
  return [
    `data-family="${treatment.family}"`,
    `data-size="${treatment.size}"`,
    `data-place="${treatment.place}"`,
    `data-align="${treatment.align}"`,
    `data-ink="${treatment.ink}"`,
    `data-stretch="${treatment.stretch ? '1' : '0'}"`,
    color ? `style="--title-ink:${color}"` : '',
  ].filter(Boolean).join(' ')
}

export const POSTCARD_TITLE_TREATMENT_CSS = `
  .postcard-lockup {
    position: absolute;
    left: 5%;
    bottom: 7%;
    top: auto;
    right: auto;
    display: flex;
    align-items: flex-end;
    gap: 12px;
    max-width: 56%;
    z-index: 1;
    transform: none;
  }
`
