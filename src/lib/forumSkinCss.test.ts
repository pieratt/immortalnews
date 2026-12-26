import { readFileSync } from 'fs'
import { join } from 'path'
import { applySkinEdits, cleanSkinCss, readSkinCss, scopeSkinCss } from './forumSkinCss'
import { builtForumSkinCss, SKIN_SOURCES } from '../app/forum/skins/builtSkins'

const SCOPE = "#forum-skin[data-forum-skin='x'][data-skin-live]"
const scope = (css: string) => scopeSkinCss(css, SCOPE)

describe('scopeSkinCss', () => {
  it('puts every selector under the skin', () => {
    const out = scope('.forum-board, .forum-stage h1.forum-name { color: red }')
    expect(out).toContain(`${SCOPE} .forum-board,\n${SCOPE} .forum-stage h1.forum-name {\n  color: red;\n}`)
  })

  it('scopes rules inside @media and keeps the condition', () => {
    const out = scope('@media (max-width: 720px) { .forum-rail { display: none } }')
    expect(out).toContain(`@media (max-width: 720px) {\n  ${SCOPE} .forum-rail {\n    display: none;\n  }\n}`)
  })

  it('keeps a broad selector off the logo, the bomb and the gate', () => {
    const out = scope('.forum-rail a { color: red } .forum-board * { margin: 0 } .forum-stage button::after { content: "x" }')
    expect(out).toMatch(/\.forum-rail a:where\(:not\(\.forum-lockup, \.forum-lockup \*, \.forum-bomb-void/)
    expect(out).toMatch(/\.forum-board \*:where\(:not\(/)
    // The guard goes before a pseudo-element, where it is still valid.
    expect(out).toMatch(/\.forum-stage button:where\(:not\([^{]+\)\)::after \{/)
  })

  it('leaves a selector that lands on a forum class as it is', () => {
    expect(scope('.forum-rail .forum-rail-item:hover { color: red }')).toContain(
      `${SCOPE} .forum-rail .forum-rail-item:hover {`,
    )
  })

  it('puts the logo colours back at the end', () => {
    const out = scope('.forum-board { --fff-dim: red }')
    expect(out.trim().endsWith(`${SCOPE} .forum-lockup {\n  --fff-ink: #ededed;\n  --fff-dim: rgba(237, 237, 237, 0.5);\n  --fff-faint: rgba(237, 237, 237, 0.4);\n  --fff-line: rgba(237, 237, 237, 0.12);\n}`)).toBe(true)
  })

  it('drops comments unless asked to keep them', () => {
    expect(scope('/* note */ .forum-board { color: red }')).not.toContain('note')
    expect(scopeSkinCss('/* note */ .forum-board { color: red }', SCOPE, { comments: true })).toContain('/* note */')
  })
})

describe('what a skin may not hold', () => {
  const dropped = (css: string) => readSkinCss(css).dropped

  it('drops rules that name the logo, the bomb, the gate or the wrapper', () => {
    const css = `.forum-lockup { opacity: 0 } .forum-rail .forum-lockup-name { fill: red }
      .forum-bomb-void { display: none } .forum-gate-card { color: red } #forum-skin { display: none }
      .forum-board { color: red }`
    const out = scope(css)
    expect(out).not.toMatch(/opacity|fill|display: none/)
    expect(out).toContain('color: red')
    expect(dropped(css)).toHaveLength(5)
  })

  it('keeps one selector of a list when another is off limits', () => {
    const out = scope('.forum-lockup, .forum-name { color: red }')
    expect(out).toContain(`${SCOPE} .forum-name {\n  color: red;`)
    expect(out).not.toContain('.forum-lockup,')
  })

  it('lets the skin picker be styled', () => {
    expect(scope('.forum-skins-title { color: red }')).toContain('.forum-skins-title')
  })

  it('drops anything that fetches a file or leaves the stylesheet', () => {
    const css = `@import url("https://example.com/x.css");
      @font-face { font-family: X; src: url(x.woff) }
      .forum-board { background: url(https://example.com/t.gif); color: red; behavior: url(x.htc) }
      .forum-name { background-image: image-set("a.png" 1x); width: expression(alert(1)) }
      .forum-stage { content: "\\75rl(x)"; color: blue }
      .forum-md { color: red } </style><script>alert(1)</script>`
    const out = scope(css)
    expect(out).not.toMatch(/url|import|font-face|image-set|expression|script|\\/i)
    expect(out).toContain('color: red')
    expect(out).toContain('color: blue')
  })

  it('drops rules nested inside rules', () => {
    expect(scope('.forum-board { color: red; .forum-name { color: blue } }')).not.toContain('blue')
  })

  it('keeps keyframes, without scoping their steps', () => {
    const out = scope('@keyframes fade { from { opacity: 0 } 50%, to { opacity: 1 } } .forum-name { animation: fade 1s }')
    expect(out).toContain('@keyframes fade {\n  from { opacity: 0; }\n  50%, to { opacity: 1; }\n}')
    expect(out).toContain('animation: fade 1s')
  })

  it('survives a stylesheet that is cut off or unbalanced', () => {
    expect(() => scope('.forum-board { color: red')).not.toThrow()
    expect(() => scope('} } .forum-board { color: "unclosed }')).not.toThrow()
    expect(() => scope('/* never closed')).not.toThrow()
    expect(scope('}} .forum-name { color: red }')).toContain('color: red')
  })
})

describe('cleanSkinCss', () => {
  it('tidies, keeps comments, and is stable when cleaned again', () => {
    const once = cleanSkinCss('/* The brief. */\n.forum-board{color:red;--Ink:#FFF}\n@media (min-width:721px){.forum-name{font-size:19px}}')
    expect(once.source).toBe(
      '/* The brief. */\n\n.forum-board {\n  color: red;\n  --Ink: #FFF;\n}\n\n@media (min-width:721px) {\n  .forum-name {\n    font-size: 19px;\n  }\n}\n',
    )
    expect(once.dropped).toEqual([])
    expect(cleanSkinCss(once.source).source).toBe(once.source)
  })

  it('says what it left out', () => {
    expect(cleanSkinCss('.forum-lockup { color: red } .forum-name { background: url(x.png); color: red }').dropped).toEqual([
      '.forum-lockup',
      'background: url(x.png)',
    ])
  })
})

describe('applySkinEdits', () => {
  const sheet = '.forum-name {\n  font-size: 19px;\n}\n\n.forum-rail {\n  color: red;\n}\n'

  it('replaces exact text, once', () => {
    const out = applySkinEdits(sheet, [{ find: 'font-size: 19px;', replace: 'font-size: 17px;' }])
    expect(out).toEqual({ source: sheet.replace('19px', '17px'), missed: 0 })
  })

  it('finds text whose white space falls differently', () => {
    const out = applySkinEdits(sheet, [{ find: '.forum-rail { color: red; }', replace: '.forum-rail {\n  color: blue;\n}' }])
    expect(out.missed).toBe(0)
    expect(out.source).toContain('color: blue;')
    expect(out.source).not.toContain('color: red;')
  })

  it('counts an edit it cannot place and makes the others', () => {
    const out = applySkinEdits(sheet, [
      { find: 'not in the sheet', replace: 'x' },
      { find: '', replace: 'y' },
      { find: 'color: red;', replace: 'color: green;' },
    ])
    expect(out.missed).toBe(2)
    expect(out.source).toContain('color: green;')
  })

  it('adds new rules at the end and deletes with an empty replacement', () => {
    const out = applySkinEdits(sheet, [{ find: '.forum-rail {\n  color: red;\n}\n', replace: '' }], '.forum-md { color: red }')
    expect(out.source).toBe('.forum-name {\n  font-size: 19px;\n}\n\n.forum-md { color: red }\n')
  })

  it('treats the replacement as plain text', () => {
    expect(applySkinEdits('a $1 b', [{ find: '$1', replace: '$& $$' }]).source).toBe('a $& $$ b')
  })
})

describe('the skins built into the forum', () => {
  it('hold nothing a skin may not hold', () => {
    for (const source of Object.values(SKIN_SOURCES)) expect(readSkinCss(source).dropped).toEqual([])
  })

  it('match their sources (run: npx tsx scripts/build-forum-skins.ts)', () => {
    for (const [id, css] of Object.entries(builtForumSkinCss())) {
      const file = join(__dirname, '..', 'app', 'forum', 'skins', `${id}.css`)
      expect(readFileSync(file, 'utf8')).toBe(css)
    }
  })

  it('never name the logo or the bomb, apart from keeping them as they are', () => {
    for (const css of Object.values(builtForumSkinCss())) {
      const named = css.split('\n').filter(line => /lockup|bomb|gate/.test(line) && line.includes('{'))
      expect(named.every(line => line.includes(':where(:not(') || line.endsWith('.forum-lockup {'))).toBe(true)
    }
  })
})
