/**
 * A skin's stylesheet, as its author (or a model working for them) writes it,
 * and what is done to it before it reaches anyone's page.
 *
 * A skin is written as plain CSS against the forum's own class names. Before
 * it is served every selector is put under the skin's scope, so it can only
 * touch the forum, only for members wearing that skin, and never the logo, the
 * bomb or the gate. Anything that could reach outside a stylesheet (other
 * files, other sites) is left out on the way in.
 *
 * Nothing here knows about the database or the browser, so it is all tested.
 */

/** The logo, its bomb, the signed-out gate and the skin wrapper: no skin may name them. */
export const SKIN_OFF_LIMITS = /forum-(?:lockup|bomb|gate|range)|#forum-skin/i

/** The longest stylesheet a skin may have. Broadsheet as built is about 15,000. */
export const SKIN_MAX_LENGTH = 60_000

/**
 * Added to a selector that ends in a bare element (".forum-rail a", "*"), so
 * a broad rule still cannot land on the logo, the bomb or the gate. Inside
 * :where() it adds nothing to the selector's weight.
 */
const GUARD =
  ":where(:not(.forum-lockup, .forum-lockup *, .forum-bomb-void, [class*='forum-gate'], [class*='forum-gate'] *))"

/**
 * The logo takes two of its colours from the page. Every skin ends with the
 * House values put back for it, so recolouring the page never recolours it.
 */
const LOGO_KEPT = [
  '--fff-ink: #ededed',
  '--fff-dim: rgba(237, 237, 237, 0.5)',
  '--fff-faint: rgba(237, 237, 237, 0.4)',
  '--fff-line: rgba(237, 237, 237, 0.12)',
]

type Frame = { selector: string; decls: string[] }

type SkinNode =
  | { kind: 'comment'; text: string }
  | { kind: 'rule'; selectors: string[]; decls: string[] }
  /** @media and @supports: rules inside a condition. */
  | { kind: 'group'; prelude: string; children: SkinNode[] }
  | { kind: 'keyframes'; prelude: string; frames: Frame[] }

export type SkinSheet = { nodes: SkinNode[]; dropped: string[] }

const GROUPS = new Set(['media', 'supports'])
const BAD_VALUE = /url\s*\(|image-set\s*\(|expression\s*\(|javascript:|@import|[\\<>{}]/i
const BAD_PROPERTY = /^(?:behavior|-moz-binding)$/i
const PROPERTY = /^(?:--[\w-]+|-?[a-z][a-z0-9-]*)$/i

const short = (text: string) => (text.length > 60 ? `${text.slice(0, 57)}…` : text)

/** Past the string that opens at `at`, whichever quote it uses. */
function afterString(source: string, at: number) {
  const quote = source[at]
  let i = at + 1
  while (i < source.length && source[i] !== quote) i += source[i] === '\\' ? 2 : 1
  return i + 1
}

/** Reads up to the first of `stops` that is not inside a string, a comment or brackets. */
function readUntil(source: string, from: number, stops: string): [string, number] {
  let i = from
  let depth = 0
  let out = ''
  while (i < source.length) {
    const char = source[i]
    if (char === '"' || char === "'") {
      const end = afterString(source, i)
      out += source.slice(i, end)
      i = end
      continue
    }
    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 2
      continue
    }
    if (char === '(' || char === '[') depth += 1
    else if (char === ')' || char === ']') depth = Math.max(0, depth - 1)
    else if (depth === 0 && stops.includes(char)) return [out, i]
    out += char
    i += 1
  }
  return [out, i]
}

/** Everything inside the block that has just opened, and where it ends. */
function readBlock(source: string, from: number): [string, number] {
  let i = from
  let depth = 1
  while (i < source.length) {
    const char = source[i]
    if (char === '"' || char === "'") {
      i = afterString(source, i)
      continue
    }
    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 2
      continue
    }
    if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return [source.slice(from, i), i + 1]
    }
    i += 1
  }
  return [source.slice(from), source.length]
}

/** Splits on a separator wherever it is not inside a string or brackets. */
function splitTop(text: string, separator: string) {
  const parts: string[] = []
  let rest = text
  while (rest.length) {
    const [part, at] = readUntil(rest, 0, separator)
    parts.push(part)
    rest = rest.slice(at + 1)
  }
  return parts.map(part => part.trim()).filter(Boolean)
}

function readDecls(body: string, dropped: string[]) {
  const decls: string[] = []
  for (const line of splitTop(body, ';')) {
    const colon = line.indexOf(':')
    const property = colon === -1 ? '' : line.slice(0, colon).trim()
    const value = colon === -1 ? '' : line.slice(colon + 1).trim().replace(/\s+/g, ' ')
    if (!PROPERTY.test(property) || !value || BAD_PROPERTY.test(property) || BAD_VALUE.test(value)) {
      dropped.push(short(line))
      continue
    }
    // Custom properties are case-sensitive; ordinary ones are not.
    decls.push(`${property.startsWith('--') ? property : property.toLowerCase()}: ${value}`)
  }
  return decls
}

function readSelectors(prelude: string, dropped: string[]) {
  const selectors: string[] = []
  for (const raw of splitTop(prelude, ',')) {
    const selector = raw.replace(/\s+/g, ' ')
    if (selector.length > 300 || /[\\<{};@]/.test(selector) || SKIN_OFF_LIMITS.test(selector)) {
      dropped.push(short(selector))
      continue
    }
    selectors.push(selector)
  }
  return selectors
}

function readNodes(source: string, from: number, inside: boolean, dropped: string[]): [SkinNode[], number] {
  const nodes: SkinNode[] = []
  let i = from
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i += 1
      continue
    }
    if (source[i] === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      if (end === -1) break
      nodes.push({ kind: 'comment', text: source.slice(i + 2, end) })
      i = end + 2
      continue
    }
    if (source[i] === '}') {
      if (inside) return [nodes, i + 1]
      i += 1
      continue
    }

    const [read, at] = readUntil(source, i, '{;}')
    const prelude = read.trim().replace(/\s+/g, ' ')
    if (at >= source.length || source[at] !== '{') {
      // A statement with no block of its own (@import, a stray declaration).
      if (prelude) dropped.push(short(prelude))
      i = source[at] === ';' ? at + 1 : at
      continue
    }

    if (prelude.startsWith('@')) {
      const name = (prelude.match(/^@([a-z-]+)/i)?.[1] || '').toLowerCase()
      if (GROUPS.has(name) && !/[\\{};]|url\s*\(/i.test(prelude)) {
        const [children, end] = readNodes(source, at + 1, true, dropped)
        if (children.some(child => child.kind !== 'comment')) nodes.push({ kind: 'group', prelude, children })
        i = end
        continue
      }
      const [body, end] = readBlock(source, at + 1)
      i = end
      if (/^@(?:-webkit-)?keyframes [\w-]+$/i.test(prelude)) {
        const frames: Frame[] = []
        let rest = body
        while (rest.trim()) {
          const [step, open] = readUntil(rest, 0, '{')
          if (open >= rest.length) break
          const [inner, close] = readBlock(rest, open + 1)
          rest = rest.slice(close)
          const selector = step.trim().replace(/\s+/g, ' ')
          const decls = readDecls(inner, dropped)
          if (/^(?:from|to|\d+(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d+(?:\.\d+)?%))*$/i.test(selector) && decls.length) {
            frames.push({ selector, decls })
          }
        }
        if (frames.length) nodes.push({ kind: 'keyframes', prelude, frames })
      } else {
        dropped.push(short(prelude))
      }
      continue
    }

    const [body, end] = readBlock(source, at + 1)
    i = end
    if (body.includes('{')) {
      dropped.push(`${short(prelude)} (rules inside rules)`)
      continue
    }
    const selectors = readSelectors(prelude, dropped)
    const decls = readDecls(body, dropped)
    if (selectors.length && decls.length) nodes.push({ kind: 'rule', selectors, decls })
  }
  return [nodes, i]
}

/** Reads a stylesheet, keeping only what a skin may hold and noting the rest. */
export function readSkinCss(source: string): SkinSheet {
  const dropped: string[] = []
  const [nodes] = readNodes(source.replace(/\r\n?/g, '\n'), 0, false, dropped)
  return { nodes, dropped }
}

/** The part of a selector after its last combinator: the element it finally lands on. */
function landsOn(selector: string) {
  let depth = 0
  for (let i = selector.length - 1; i >= 0; i--) {
    const char = selector[i]
    if (char === ')' || char === ']') depth += 1
    else if (char === '(' || char === '[') depth -= 1
    else if (depth === 0 && (char === ' ' || char === '>' || char === '+' || char === '~')) {
      return selector.slice(i + 1)
    }
  }
  return selector
}

const PSEUDO_ELEMENT = /(?:::[a-z-]+(?:\([^()]*\))?|:(?:before|after|first-line|first-letter))$/i

/** One selector, under the skin's scope and unable to land on the logo. */
function scoped(selector: string, scope: string) {
  const own = landsOn(selector).replace(/\([^()]*\)/g, '')
  if (/\.(?:forum|olde)-[a-z0-9-]+/i.test(own)) return `${scope} ${selector}`
  const pseudo = selector.match(PSEUDO_ELEMENT)?.[0] || ''
  return `${scope} ${selector.slice(0, selector.length - pseudo.length)}${GUARD}${pseudo}`
}

function print(nodes: SkinNode[], indent: string, scope: string | null, comments: boolean): string {
  const block = (head: string, decls: string[]) =>
    `${indent}${head} {\n${decls.map(decl => `${indent}  ${decl};`).join('\n')}\n${indent}}`
  const out: string[] = []
  for (const node of nodes) {
    if (node.kind === 'comment') {
      if (comments) out.push(`${indent}/*${node.text}*/`)
    } else if (node.kind === 'rule') {
      const selectors = scope ? node.selectors.map(selector => scoped(selector, scope)) : node.selectors
      out.push(block(selectors.join(`,\n${indent}`), node.decls))
    } else if (node.kind === 'group') {
      out.push(`${indent}${node.prelude} {\n${print(node.children, `${indent}  `, scope, comments)}\n${indent}}`)
    } else {
      const frames = node.frames.map(frame =>
        `${indent}  ${frame.selector} { ${frame.decls.join('; ')}; }`,
      )
      out.push(`${indent}${node.prelude} {\n${frames.join('\n')}\n${indent}}`)
    }
  }
  return out.join('\n\n')
}

/**
 * A stylesheet as it is kept: tidied, with everything a skin may not hold
 * taken out. `dropped` says what was taken out, for telling the author.
 */
export function cleanSkinCss(source: string): { source: string; dropped: string[] } {
  const sheet = readSkinCss(source)
  return { source: `${print(sheet.nodes, '', null, true)}\n`, dropped: sheet.dropped }
}

/**
 * A stylesheet as it is served: every selector under `scope`, the logo's
 * colours put back at the end. Comments are for the author and stay behind
 * unless asked for.
 */
export function scopeSkinCss(source: string, scope: string, options: { comments?: boolean } = {}) {
  const sheet = readSkinCss(source)
  const body = print(sheet.nodes, '', scope, Boolean(options.comments))
  const logo = `${scope} .forum-lockup {\n${LOGO_KEPT.map(decl => `  ${decl};`).join('\n')}\n}`
  return `${body}\n\n${logo}\n`
}

export type SkinEdit = { find: string; replace: string }

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Makes a set of find-and-replace edits, then adds `append` at the end. An
 * edit whose text is not in the sheet is tried once more ignoring how the
 * white space falls, and counted as missed if it still is not there.
 */
export function applySkinEdits(source: string, edits: SkinEdit[], append = '') {
  let next = source
  let missed = 0
  for (const edit of edits) {
    const find = edit.find
    if (!find.trim()) {
      missed += 1
      continue
    }
    const at = next.indexOf(find)
    if (at !== -1) {
      next = next.slice(0, at) + edit.replace + next.slice(at + find.length)
      continue
    }
    const loose = new RegExp(find.trim().split(/\s+/).map(escaped).join('\\s+'))
    const found = next.match(loose)
    if (found && found.index != null) {
      next = next.slice(0, found.index) + edit.replace + next.slice(found.index + found[0].length)
    } else {
      missed += 1
    }
  }
  if (append.trim()) next = `${next.trimEnd()}\n\n${append.trim()}\n`
  return { source: next, missed }
}
