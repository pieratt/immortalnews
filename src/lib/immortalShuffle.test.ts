import { IMMORTAL_COLUMNS, immortalBareUrl, immortalLayoutOf, immortalLayoutRefs, immortalPortalled, isImmortalPortal, type ImmortalItem, type ImmortalLayout } from './immortalShared'
import { immortalPortalItem } from './immortalPortals'
import { IMMORTAL_PASSAGES_TOGETHER, IMMORTAL_TUMBLES, immortalPassageColumn, immortalRandom, immortalTumbled } from './immortalShuffle'

const make = (ref: number | string, extra: Partial<ImmortalItem>): ImmortalItem => ({
  ref, key: String(ref), type: 'quote', text: '', by: '', work: '', href: null, handle: null, avatar: null,
  image: null, ratio: null, clip: null, youtube: null, ...extra,
})

/** A day like the real ones: fifteen passages by five writers, ten pictures, three films, two links. */
const page: ImmortalItem[] = [
  ...Array.from({ length: 15 }, (_, at) => make(`k${at}`, { text: 'Tell your secrets. '.repeat(1 + (at % 5)), by: `Writer ${at % 5}`, work: 'A Book' })),
  ...Array.from({ length: 10 }, (_, at) => make(100 + at, { type: 'image', image: `https://img/${at}.jpg`, ratio: 0.6 + (at % 4) * 0.3 })),
  ...Array.from({ length: 3 }, (_, at) => make(200 + at, { type: 'video', youtube: `yt${at}`, text: 'A film' })),
  ...Array.from({ length: 2 }, (_, at) => make(300 + at, { type: 'link', text: 'A page worth reading', href: 'https://example.com/a' })),
]
const items = Object.fromEntries(page.map(item => [item.key, item]))
const start = immortalLayoutOf(page)
const refs = (layout: ImmortalLayout) => immortalLayoutRefs(layout).map(String).sort()
const kindsOf = (column: (number | string)[]) => column.map(ref => items[String(ref)].type)
/** The kinds in a list with repeats beside each other folded: one entry a run. */
const runs = (types: string[]) => types.filter((type, at) => type !== types[at - 1])

describe('shuffling the page', () => {
  it('keeps everything, once, whatever the roll', () => {
    for (const tumble of IMMORTAL_TUMBLES) {
      for (let turn = 1; turn <= 6; turn++) {
        const next = immortalTumbled(start, items, tumble, turn, immortalRandom(turn * 31))
        expect(next.columns).toHaveLength(IMMORTAL_COLUMNS)
        expect(refs(next)).toEqual(refs(start))
        // And one picture stands two columns wide.
        const wide = [next.feature, next.wide?.ref ?? null].filter(ref => ref !== null && items[String(ref)].type === 'image')
        expect(wide).toHaveLength(1)
      }
    }
  })

  it('stands the other sites each in a column of its own, never at its head or among a column of passages', () => {
    const sites = [
      { id: 'bca' as const, title: 'A Cover', href: 'https://b.com', image: 'x', ratio: 1.5 },
      { id: 'gfe' as const, name: 'An Artist', about: '', count: 9, href: 'https://g.com', latest: true, wall: { first: { src: 'a', ratio: 1 }, rows: [] } },
      { id: 'daywreckers' as const, links: [{ href: 'https://d.com', title: 'One', day: '', image: 'x' }] },
    ].map(immortalPortalItem)
    const all = { ...items, ...Object.fromEntries(sites.map(site => [site.key, site])) }
    const from = immortalPortalled(start, all)
    for (const tumble of IMMORTAL_TUMBLES) {
      for (let turn = 1; turn <= 6; turn++) {
        const next = immortalTumbled(from, all, tumble, turn, immortalRandom(turn * 31))
        expect(refs(next)).toEqual(refs(from))
        for (const column of next.columns) expect(column.filter(isImmortalPortal).length).toBeLessThanOrEqual(1)
        if (tumble !== 'turn') for (const column of next.columns) expect(isImmortalPortal(column[0])).toBe(false)
        if (tumble === 'column') expect(immortalPassageColumn(next, all)).toBeGreaterThanOrEqual(0)
      }
    }
  })

  it('lands the same way from the same roll, and another way from another', () => {
    const one = immortalTumbled(start, items, 'jumble', 2, immortalRandom(7))
    expect(immortalTumbled(start, items, 'jumble', 2, immortalRandom(7))).toEqual(one)
    expect(immortalTumbled(start, items, 'jumble', 2, immortalRandom(8))).not.toEqual(one)
  })

  it('gives a column over to passages, with a picture across the top, and has the column jump when rolled again', () => {
    const first = immortalTumbled(start, items, 'column', 1, immortalRandom(1))
    const at = immortalPassageColumn(first, items)
    expect(at).toBe(0)
    expect(first.columns[at].length).toBeGreaterThanOrEqual(4)
    expect(new Set(kindsOf(first.columns[at]))).toEqual(new Set(['quote']))
    expect(items[String(first.feature)].type).toBe('image')
    // The same face again: it cannot stay where it is.
    const second = immortalTumbled(first, items, 'column', 1, immortalRandom(2))
    const moved = immortalPassageColumn(second, items)
    expect(moved).toBeGreaterThanOrEqual(0)
    expect(moved).not.toBe(at)
    expect(second.columns[moved]).not.toEqual(first.columns[at])
  })

  it('keeps the other kinds together beside the column of passages', () => {
    const next = immortalTumbled(start, items, 'column', 3, immortalRandom(5))
    const across = next.columns.filter((_, nth) => nth !== 2)
    // Down each of the other columns the kinds come in the same order, none coming back.
    for (const column of across) {
      const others = runs(kindsOf(column).filter(type => type !== 'quote'))
      expect(new Set(others).size).toBe(others.length)
    }
  })

  it('keeps each writer together when the column is set by writer', () => {
    const next = immortalTumbled(start, items, 'authors', 4, immortalRandom(3))
    const column = next.columns[immortalPassageColumn(next, items)]
    const writers = column.map(ref => items[String(ref)].by)
    expect(runs(writers)).toHaveLength(new Set(writers).size)
  })

  it('runs the pictures, films and links each in one block from column to column, the passages among them', () => {
    for (const turn of [1, 2]) {
      const next = immortalTumbled(start, items, 'blocks', turn, immortalRandom(11))
      const kinds = runs(next.columns.flatMap(kindsOf).filter(type => type !== 'quote'))
      expect(new Set(kinds).size).toBe(kinds.length)
      expect(next.columns.every(column => column.length > 0)).toBe(true)
    }
  })

  it('lays the passages in a band across, with the other kinds in bands round it', () => {
    const next = immortalTumbled(start, items, 'bands', 1, immortalRandom(13))
    for (const column of next.columns) {
      const kinds = kindsOf(column)
      expect(kinds[0]).not.toBe('quote')
      const others = runs(kinds.filter(type => type !== 'quote'))
      expect(new Set(others).size).toBe(others.length)
      if (kinds.filter(type => type === 'quote').length <= IMMORTAL_PASSAGES_TOGETHER) {
        expect(runs(kinds.map(type => (type === 'quote' ? 'quote' : 'other'))).filter(type => type === 'quote').length).toBeLessThanOrEqual(1)
      }
    }
  })

  it('keeps pictures in every column and no more than three passages together, unless a column is given to them', () => {
    const longest = (kinds: string[]) => kinds.reduce(([most, now], type) => {
      const run = type === 'quote' ? now + 1 : 0
      return [Math.max(most, run), run]
    }, [0, 0])[0]
    for (const tumble of ['blocks', 'bands', 'jumble'] as const) {
      for (let turn = 1; turn <= 6; turn++) {
        for (const seed of [1, 9, 77, 1234, 99991]) {
          const next = immortalTumbled(start, items, tumble, turn, immortalRandom(seed * turn))
          for (const column of next.columns) {
            const kinds = kindsOf(column)
            expect(kinds.some(type => type !== 'quote')).toBe(true)
            expect(longest(kinds)).toBeLessThanOrEqual(IMMORTAL_PASSAGES_TOGETHER)
          }
          // And once more from where that landed.
          const again = immortalTumbled(next, items, tumble, turn, immortalRandom(seed + 5))
          for (const column of again.columns) expect(longest(kindsOf(column))).toBeLessThanOrEqual(IMMORTAL_PASSAGES_TOGETHER)
        }
      }
    }
  })

  it('moves the columns along on a turn, and a column of passages goes whole', () => {
    const gathered = immortalTumbled(start, items, 'column', 1, immortalRandom(1))
    const next = immortalTumbled(gathered, items, 'turn', 2, immortalRandom(4))
    expect(next.feature).toBe(gathered.feature)
    expect(immortalPassageColumn(next, items)).toBe(2)
    expect(next.columns[2].map(String).sort()).toEqual(gathered.columns[0].map(String).sort())
    expect(next.columns[2]).not.toEqual(gathered.columns[0])
  })

  it('puts something else across the top, and leaves a bare top bare', () => {
    const next = immortalTumbled(start, items, 'jumble', 1, immortalRandom(21))
    expect(next.feature).not.toBeNull()
    expect(next.feature).not.toBe(start.feature)
    const bare = { feature: null, columns: [[start.feature!, ...start.columns[0]], ...start.columns.slice(1)] }
    expect(immortalTumbled(bare, items, 'bands', 1, immortalRandom(21)).feature).toBeNull()
  })

  it('leaves no column bare or nearly so', () => {
    const tall = (layout: ImmortalLayout) => layout.columns.map(column => column.length)
    for (const tumble of ['blocks', 'bands', 'jumble'] as const) {
      const counts = tall(immortalTumbled(start, items, tumble, 1, immortalRandom(9)))
      // Two are enough under a picture two columns wide.
      expect(Math.min(...counts)).toBeGreaterThan(1)
    }
  })
})

describe('immortalBareUrl', () => {
  it('says an address without its scheme, its www, or a slash on the end', () => {
    expect(immortalBareUrl('https://www.example.com/')).toBe('example.com')
    expect(immortalBareUrl('http://example.com/a/b?c=1')).toBe('example.com/a/b?c=1')
    expect(immortalBareUrl('https://open.spotify.com/track/x')).toBe('open.spotify.com/track/x')
    expect(immortalBareUrl('example.com')).toBe('example.com')
  })
})
