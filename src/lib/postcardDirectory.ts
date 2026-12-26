import {
  displayPostcardUrl,
  postcardDetailLabel,
  postcardHeartIcon,
  postcardLinkTileHtml,
  postcardOpenButtonInner,
  postcardSendIcon,
  postcardSendPanelHtml,
  postcardShareTabsHtml,
  postcardStarIcon,
  POSTCARD_SHARE_CSS,
  POSTCARD_SHARE_SCRIPT,
  POSTCARD_STACK_CSS,
  POSTCARD_STACK_SCRIPT,
  POSTCARD_THEME_SCRIPT,
} from '@/lib/postcardDocument'
import { pcInk, PC_BUTTON, PC_BUTTON_INK, PC_TITLE } from '@/lib/postcardTheme'

const POSTCARD_LAYOUT_CSS = `<style data-postcard-directory-style>
  html,body{height:100%!important;min-height:100%!important}
  body{align-items:center!important}
  .postcard-page{--postcard-outline-hex:#f6f1e8;--postcard-outline-opacity:.42;width:min(600px,calc(100% - 48px))!important;max-width:600px!important;margin-top:0!important;padding:0!important;align-items:center;gap:16px!important}
  .postcard-stack{position:relative!important;width:100%!important;max-width:600px!important;aspect-ratio:3/2!important;transform-origin:50% 50%!important}
  .postcard-rig{position:relative!important;width:100%!important;height:100%!important}
  .postcard-rig>.postcard-stage,.postcard-rig>.postcard-back{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important}
  .postcard,.postcard-back{aspect-ratio:3/2!important}
  .postcard-edge,.postcard-back-rule{display:none!important}
  .postcard{box-sizing:border-box!important;border:0!important;border-radius:min(36px,6vw)!important;corner-shape:squircle}
  .postcard-back{border:0!important;box-sizing:border-box!important;border-radius:min(36px,6vw)!important;corner-shape:squircle}
  .postcard-back-note{border-radius:min(36px,6vw) 0 0 min(36px,6vw)!important;corner-shape:squircle}
  .postcard-back-index{border-radius:0 min(36px,6vw) min(36px,6vw) 0!important;corner-shape:squircle}
  ${POSTCARD_STACK_CSS}
  /* Neutralize the stack-based hover baked into old cards: same specificity,
     later in the cascade, so it wins over the baked rule while the stationary
     .postcard-page:hover rule above (higher specificity) still lifts the card.
     A moving hover target vibrates at edge pixels — see POSTCARD_STACK_CSS. */
  .postcard-stack:hover:not(.is-turning),
  .postcard-stack:active:not(.is-turning) {
    transform: rotate(var(--postcard-tilt)) translateY(0) scale(1);
  }
  ${POSTCARD_SHARE_CSS}
  .postcard-copy{display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:8px!important}
  .postcard-lockup{top:auto!important;left:5%!important;right:auto!important;bottom:7%!important;max-width:56%!important;transform:none!important}
  .postcard-lockup .postcard-title,.postcard-lockup .postcard-detail{text-align:left!important}
  .postcard-title{font-size:clamp(32px,9.6vw,58px)!important;color:${PC_TITLE}!important;text-shadow:none!important}
  .postcard-wash{display:none!important}
  .postcard-detail{margin:0!important;display:inline-flex!important;align-items:center!important;align-self:flex-start!important;padding:7px 14px!important;border-radius:999px!important;background:${PC_BUTTON}!important;color:${PC_BUTTON_INK}!important;font-size:clamp(12px,2.2vw,15px)!important;font-weight:600!important;letter-spacing:-.01em!important;line-height:1!important;text-shadow:none!important}
  .postcard-cover-row{display:flex!important;align-items:center!important;gap:10px!important}
  .postcard-cover-row .postcard-avatar{width:40px!important;height:40px!important}
  .postcard-back-note{display:flex!important;flex-direction:column!important;overflow:hidden!important}
  .postcard-description{flex:0 1 auto!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;line-height:1.2!important;display:block!important;align-content:start!important;box-sizing:border-box!important;padding:10px 12px!important;border-radius:10px!important;background:#000000!important;white-space:pre-wrap!important;scrollbar-width:thin!important;scrollbar-color:color-mix(in srgb,var(--pc-ink,#f3ead9) 30%,transparent) transparent!important}
  .postcard-description:empty{padding:0!important;background:transparent!important}
  .postcard-description::-webkit-scrollbar{width:6px}
  .postcard-description::-webkit-scrollbar-track{background:transparent}
  .postcard-description::-webkit-scrollbar-thumb{border-radius:999px;background:color-mix(in srgb,var(--pc-ink,#f3ead9) 28%,transparent)}
  .postcard-description::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--pc-ink,#f3ead9) 45%,transparent)}
  .postcard-back-close{display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:18px!important;margin-top:14px!important;flex:none!important;overflow:visible!important}
  .postcard-description:empty+.postcard-back-close{margin-top:auto!important}
  .postcard-back-sign{margin:0!important}
  .postcard-react{width:44px!important;height:44px!important;overflow:visible!important;font-size:24px!important;line-height:1!important;font-family:"PP Neue Montreal","Helvetica Neue",Helvetica,Arial,sans-serif!important}
  .postcard-react>span{display:grid!important;place-items:center!important;width:24px!important;height:24px!important;font-size:24px!important;line-height:1!important;transform:none!important}
  .postcard-react[data-sand-artifact-save]{font-size:24px!important}
  .postcard-react[data-sand-artifact-save]>span{font-size:24px!important;transform:none!important}
  .postcard-react-star{display:block!important;width:24px!important;height:24px!important}
  .postcard-react b{font-size:10px!important}
  .postcard-open{display:grid!important;grid-template-columns:auto minmax(0,1fr) auto!important;align-items:center!important;min-height:44px!important;padding:8px 12px 8px 14px!important;margin-top:16px!important}
  .postcard-open-favicons{display:flex;align-items:center;gap:5px}
  .postcard-open-favicon{display:block;width:22px;height:22px;border-radius:3px;object-fit:cover}
  .postcard-open-label{display:block;min-width:0;text-align:center}
  .postcard-open-count{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:${PC_BUTTON_INK};color:${PC_BUTTON};font:700 12px/1 Inconsolata,"Geist Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
</style>`

function packedUrls(source: string): string[] {
  const match = source.match(/<script[^>]+id=["']postcard-urls["'][^>]*>([\s\S]*?)<\/script>/i)
  if (!match?.[1]) return []
  try {
    const packed = JSON.parse(match[1])
    return Array.isArray(packed) ? packed.filter((url): url is string => typeof url === 'string') : []
  } catch {
    return []
  }
}

function packedUrlCount(source: string) {
  return packedUrls(source).length
}

function upgradeOpenCount(source: string) {
  const urls = packedUrls(source)
  return source.replace(
    /(<button\b[^>]*\bclass="[^"]*\bpostcard-open\b[^"]*"[^>]*)(>)([\s\S]*?)(<\/button>)/gi,
    (_full, start: string, end: string, inner: string, close: string) => {
      const opened = /\bdata-sand-increment=/.test(start)
        ? start
        : `${start} data-sand-increment="opens"`
      const opens = inner.match(/<span\b[^>]*\bclass="[^"]*\bpostcard-open-count\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1]?.trim() || '0'
      return `${opened}${end}${postcardOpenButtonInner(urls, opens)}${close}`
    },
  )
}

/** Cards baked while the short-lived cover READ button shipped: drop it. */
function stripCoverRead(source: string) {
  if (!/\bpostcard-read\b|\bpostcard-cover-actions\b/.test(source)) return source
  let next = source.replace(/<button\b[^>]*\bclass="[^"]*\bpostcard-read\b[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '')
  next = next.replace(/<div class="postcard-cover-actions"[^>]*>([\s\S]*?)<\/div>/gi, '$1')
  return next
}

/** Legacy back: swap the "# Links:" heading for the Links | Send tab pair,
    wrap the list + Open into a panel, and append the send form. */
function ensureShareTabs(source: string) {
  // Match the markup, not the class name — the stack script's skip list and
  // injected CSS both mention .postcard-tabs.
  if (/class="postcard-tabs"/.test(source)) return source
  return source.replace(
    /(<div class="postcard-back-index">)\s*<p class="postcard-links-heading">[\s\S]*?<\/p>([\s\S]*?<\/button>)/i,
    `$1${postcardShareTabsHtml()}<div class="postcard-panel postcard-panel-links">$2</div>${postcardSendPanelHtml()}`,
  )
}

function ensureSendTrigger(source: string) {
  if (/\bdata-postcard-send\b/.test(source)) return source
  return source.replace(
    /(<button\b[^>]*\bdata-sand-artifact-save\b[\s\S]*?<\/button>)/i,
    `$1<button type="button" class="postcard-react" data-postcard-send aria-label="Send to a friend"><span aria-hidden="true">${postcardSendIcon()}</span></button>`,
  )
}

function ensurePostcardShare(source: string) {
  let next = ensureSendTrigger(ensureShareTabs(source))
  if (/\bid=["']postcard-share-script["']/.test(next)) {
    next = next.replace(/<script id="postcard-share-script">[\s\S]*?<\/script>/i, () => POSTCARD_SHARE_SCRIPT)
  } else if (/class="postcard-tabs"/.test(next)) {
    next = /<\/body>/i.test(next)
      ? next.replace(/<\/body>/i, `${POSTCARD_SHARE_SCRIPT}</body>`)
      : `${next}${POSTCARD_SHARE_SCRIPT}`
  }
  return next
}

/** Cards baked during the short-lived dog-ear experiment: drop the spans. */
function stripPostcardCorners(source: string) {
  if (!/\bpostcard-corner\b/.test(source)) return source
  return source.replace(/<span class="postcard-corner"[^>]*><\/span>\s*/gi, '')
}

/** Every rendered postcard listens for live theme-var pushes from the editor;
    baked cards get the current listener swapped in like the other scripts. */
function ensurePostcardThemeScript(source: string) {
  if (/\bid=["']postcard-theme-script["']/.test(source)) {
    return source.replace(/<script id="postcard-theme-script">[\s\S]*?<\/script>/i, () => POSTCARD_THEME_SCRIPT)
  }
  return /<\/body>/i.test(source)
    ? source.replace(/<\/body>/i, `${POSTCARD_THEME_SCRIPT}</body>`)
    : `${source}${POSTCARD_THEME_SCRIPT}`
}

/** Cards baked while the turn sticker shipped: drop it — flipping is the
    card click itself plus the load sway. */
function stripPostcardTurn(source: string) {
  if (!/\bpostcard-turn\b/.test(source)) return source
  return source.replace(
    /<button\b[^>]*\bclass="[^"]*\bpostcard-turn\b[^"]*"[^>]*>[\s\S]*?<\/button>\s*/gi,
    '',
  )
}

/** The cover Open pill is retired — the back carries the only Open button.
    Also strips the pill this injector itself used to add to baked cards. */
function stripCoverOpen(source: string) {
  if (!/\bis-cover-open\b/.test(source)) return source
  return source.replace(
    /<div class="postcard-back-index is-cover-open">[\s\S]*?<\/div>\s*/gi,
    '',
  )
}

/** Very old cards baked the whole front face as a <button>; keep it a div so
    the stack script owns clicks (the cover pill it used to gain is retired). */
function ensureCoverButtonDiv(source: string) {
  if (!/<div class="postcard-stage">/i.test(source)) return source
  if (/<div[^>]*\bclass="(?:[^"]* )?postcard(?: [^"]*)?"[^>]*\brole="button"/i.test(source)) {
    return source
  }
  const asDiv = source.replace(
    /<button(\s+[^>]*\bclass="(?:[^"]* )?postcard(?: [^"]*)?"[^>]*)>/i,
    (_full, attrs: string) => {
      const cleaned = String(attrs).replace(/\sdata-sand-increment="[^"]*"/, '')
      return `<div${cleaned} role="button" tabindex="0">`
    },
  )
  if (asDiv === source) return source
  return asDiv.replace(
    /(<div class="postcard-stage">[\s\S]*?)<\/button>/i,
    '$1</div>',
  )
}

/** The maker avatar sits under the headline, left of the meta pill. Baked
    cards already carry the avatar on the back — clone it onto the cover. */
function ensureCoverAvatar(source: string) {
  if (/\bpostcard-cover-row\b/.test(source)) return source
  const avatar = source.match(/<img\b[^>]*\bclass="[^"]*\bpostcard-avatar\b[^"]*"[^>]*\/?>/i)?.[0]
    || source.match(/<span\b[^>]*\bclass="[^"]*\bpostcard-avatar\b[^"]*"[^>]*>[\s\S]*?<\/span>/i)?.[0]
  if (!avatar) return source
  return source.replace(
    /<p\b[^>]*\bclass="[^"]*\bpostcard-detail\b[^"]*"[^>]*>[\s\S]*?<\/p>/i,
    match => `<span class="postcard-cover-row">${avatar}${match}</span>`,
  )
}

function upgradeCoverDetail(source: string) {
  const linkCount = packedUrlCount(source)
  const hasNote = /<p\b[^>]*\bclass="[^"]*\bpostcard-description\b[^"]*"[^>]*>\s*[^<\s][\s\S]*?<\/p>/i.test(source)
  const label = postcardDetailLabel(linkCount, hasNote)
  if (/class="[^"]*\bpostcard-detail\b/.test(source)) {
    return source.replace(
      /(<p\b[^>]*\bclass="[^"]*\bpostcard-detail\b[^"]*"[^>]*>)[\s\S]*?(<\/p>)/i,
      `$1${label}$2`,
    )
  }
  return source.replace(
    /(<h1\b[^>]*\bclass="[^"]*\bpostcard-title\b[^"]*"[^>]*>[\s\S]*?<\/h1>)/i,
    `$1<p class="postcard-detail">${label}</p>`,
  )
}

/**
 * Render-time postcard layout: ~600px fluid card, 3:2 faces.
 * The related-postcard grid lives in the host page (ArtifactGalleryPager),
 * so any older in-document directory footer is stripped.
 */
function wrapPostcardStack(source: string) {
  if (/\bpostcard-rig\b/.test(source)) return source
  if (/\bpostcard-stack\b/.test(source)) {
    return source.replace(
      /(<div class="postcard-stack"[^>]*>)\s*(<div class="postcard-stage">[\s\S]*?<\/article>)\s*(<\/div>)/i,
      '$1<div class="postcard-rig">$2</div>$3',
    )
  }
  return source.replace(
    /(<div class="postcard-stage">[\s\S]*?<\/div>)\s*(<article\b[^>]*\bclass="[^"]*\bpostcard-back\b[^"]*"[^>]*>[\s\S]*?<\/article>)/i,
    '<div class="postcard-stack" id="postcard-stack"><div class="postcard-rig">$1$2</div></div>',
  )
}

function extractDivByClass(source: string, className: string) {
  const open = new RegExp(`<div class="${className}"[^>]*>`, 'i')
  const match = open.exec(source)
  if (!match) return null
  let depth = 0
  const start = match.index
  const tagRe = /<\/?div\b[^>]*>/gi
  tagRe.lastIndex = start
  let tag = tagRe.exec(source)
  while (tag) {
    if (/^<\//.test(tag[0])) {
      depth -= 1
      if (depth === 0) {
        const end = tag.index + tag[0].length
        return {
          block: source.slice(start, end),
          rest: source.slice(0, start) + source.slice(end),
        }
      }
    } else {
      depth += 1
    }
    tag = tagRe.exec(source)
  }
  return null
}

function relocatePostcardSocial(source: string) {
  const socialMatch = source.match(/<div class="postcard-back-social">[\s\S]*?<\/div>/i)
  if (!socialMatch) return source
  const social = socialMatch[0]
  let next = source.replace(social, '')
  next = next.replace(
    /<div class="postcard-back-actions">([\s\S]*?)<\/div>/i,
    '$1',
  )
  if (/<div class="postcard-back-sign">/i.test(next)) {
    return next.replace(
      /(<div class="postcard-back-sign">[\s\S]*?)(<\/div>)/i,
      `$1${social}$2`,
    )
  }
  if (/class="[^"]*\bpostcard-signature\b/.test(next)) {
    return next.replace(
      /(<p\b[^>]*\bclass="[^"]*\bpostcard-signature\b[^>]*>[\s\S]*?<\/p>)/i,
      `$1<div class="postcard-back-sign">${social}</div>`,
    )
  }
  return source
}

function upgradeReactStar(source: string) {
  if (/\bpostcard-react-star\b/.test(source)) return source
  return source.replace(
    /(<button\b[^>]*\bdata-sand-artifact-save\b[^>]*>[\s\S]*?<span\b[^>]*>)\s*★\s*(<\/span>)/i,
    `$1${postcardStarIcon()}$2`,
  )
}

/** Baked ♥ becomes the heart-bolt site mark, matching the grid Like glyph. */
function upgradeReactHeart(source: string) {
  if (/\bpostcard-react-heart\b/.test(source)) return source
  return source.replace(
    /(<button\b[^>]*\bdata-sand-artifact-like\b[^>]*>[\s\S]*?<span\b[^>]*>)\s*♥\s*(<\/span>)/i,
    `$1${postcardHeartIcon()}$2`,
  )
}

function unescapeBakedText(value: string) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Every back's link list becomes the die-cut sticker pile: one sticker per
    packed URL (dupes included), seeded scatter/shape per card. Rebuilt from
    the packed list at render so old picture-tile grids, legacy text lists,
    AND first-gen dashed stickers (is-sticker without the is-cut generation
    marker) upgrade in place; baked titles survive as tooltips. */
function upgradeLinkStamps(source: string) {
  const list = source.match(/<ul class="postcard-links[^"]*">([\s\S]*?)<\/ul>/i)
  if (!list) return source
  if (/\bis-cut\b/.test(list[1])) return source
  const titles = new Map<string, string>()
  const images = new Map<string, string>()
  const listedUrls: string[] = []
  for (const anchor of [...list[1].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)]) {
    const href = unescapeBakedText(anchor[1].match(/href="([^"]*)"/i)?.[1] || '')
    if (!href) continue
    listedUrls.push(href)
    const baked = anchor[1].match(/title="([^"]*)"/i)?.[1]
      || anchor[2].match(/<strong[^>]*>([\s\S]*?)<\/strong>/i)?.[1]
      || ''
    const title = unescapeBakedText(baked.replace(/<[^>]+>/g, '').trim())
    if (title && !titles.has(href)) titles.set(href, title)
    // Tile-era cards baked verified preview images — those come back as the
    // hover peek's media.
    const imgTag = anchor[2].match(/<img\b[^>]*\bpostcard-stamp-img\b[^>]*>/i)?.[0] || ''
    const image = unescapeBakedText(imgTag.match(/src="([^"]*)"/i)?.[1] || '')
    if (image && !images.has(href)) images.set(href, image)
  }
  // The packed JSON is the source of truth for link count; ancient cards
  // without it fall back to the anchors the list already carries.
  const packed = packedUrls(source)
  const pile = packed.length ? packed : listedUrls
  const tiles = pile.map((url, index) =>
    postcardLinkTileHtml(url, titles.get(url) || displayPostcardUrl(url), index, images.get(url) || '')).join('')
  return source.replace(list[0], `<ul class="postcard-links postcard-links-stamps">${tiles}</ul>`)
}

function pinPostcardClose(source: string) {
  let next = relocatePostcardSocial(source)
  const existingClose = extractDivByClass(next, 'postcard-back-close')
  const work = existingClose ? existingClose.block : next
  let leftover = existingClose ? existingClose.rest : next
  const sign = extractDivByClass(work, 'postcard-back-sign')
    || extractDivByClass(leftover, 'postcard-back-sign')
  const signBlock = sign?.block || ''
  if (!existingClose && sign) leftover = sign.rest
  const remainder = sign && work.includes(sign.block) ? sign.rest : leftover
  const signature = remainder.match(/<p class="postcard-signature">[\s\S]*?<\/p>/i)?.[0]
    || leftover.match(/<p class="postcard-signature">[\s\S]*?<\/p>/i)?.[0]
    || ''
  if (signature) leftover = leftover.replace(signature, '')
  if (!signBlock && !signature) return source
  const close = `<div class="postcard-back-close">${signature}${signBlock}</div>`
  if (/<div class="postcard-back-note">/i.test(leftover)) {
    return leftover.replace(
      /(<div class="postcard-back-note">[\s\S]*?)(<\/div>\s*<div class="postcard-back-index")/i,
      `$1${close}$2`,
    )
  }
  return source
}

function ensurePostcardFlip(source: string) {
  let next = source
  if (!/\bpostcard-flip\b/.test(next) && /\bpostcard-stack\b/.test(next)) {
    next = next.replace(
      /(<div class="postcard-stack"[^>]*>[\s\S]*?<\/article>\s*<\/div>\s*<\/div>)/i,
      '$1\n  <button type="button" class="postcard-flip" aria-pressed="false" aria-controls="postcard-stack" aria-label="Show postcard back"></button>',
    )
  }
  // Baked cards carry the script version from generate time; swap in the
  // current one so behavior fixes (tease, skip list) reach every card.
  if (/\bid=["']postcard-stack-script["']/.test(next)) {
    next = next.replace(/<script id="postcard-stack-script">[\s\S]*?<\/script>/i, () => POSTCARD_STACK_SCRIPT)
  } else if (/\bpostcard-flip\b/.test(next)) {
    next = /<\/body>/i.test(next)
      ? next.replace(/<\/body>/i, `${POSTCARD_STACK_SCRIPT}</body>`)
      : `${next}${POSTCARD_STACK_SCRIPT}`
  }
  return next
}

export function injectPostcardDirectory(source: string) {
  if (!source) return source
  const stripped = upgradeLinkStamps(ensurePostcardThemeScript(ensurePostcardShare(stripPostcardTurn(ensurePostcardFlip(ensureCoverButtonDiv(wrapPostcardStack(ensureCoverAvatar(upgradeCoverDetail(upgradeReactHeart(upgradeReactStar(pinPostcardClose(upgradeOpenCount(stripCoverOpen(stripCoverRead(stripPostcardCorners(source.replace(
    /<footer[^>]*data-postcard-directory[\s\S]*?<\/footer>/i,
    '',
  )))))))))))))))))
  const withCss = /data-postcard-directory-style/.test(stripped)
    ? stripped.replace(/<style data-postcard-directory-style>[\s\S]*?<\/style>/i, POSTCARD_LAYOUT_CSS)
    : /<\/head>/i.test(stripped)
      ? stripped.replace(/<\/head>/i, `${POSTCARD_LAYOUT_CSS}</head>`)
      : `${POSTCARD_LAYOUT_CSS}${stripped}`
  return withCss
}
