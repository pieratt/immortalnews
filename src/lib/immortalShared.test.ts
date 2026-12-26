import {
  IMMORTAL_AUTO_FROM,
  IMMORTAL_COLUMNS,
  IMMORTAL_POSTS_A_DAY,
  immortalAdded,
  immortalCleanLayout,
  immortalDayLabel,
  immortalDayOf,
  immortalDayOpen,
  immortalDayPath,
  immortalDayShift,
  immortalFeatureHeight,
  immortalHeight,
  immortalLayoutOf,
  immortalLayoutRefs,
  immortalMoved,
  immortalNavDays,
  immortalRecordOf,
  immortalRecordWithout,
  immortalSchedule,
  immortalShareText,
  immortalWithout,
  isImmortalDay,
  isImmortalRef,
  withImmortalRecord,
  type ImmortalItem,
  type ImmortalLayout,
  type ImmortalRef,
} from './immortalShared'

function item(key: string, extra: Partial<ImmortalItem> = {}): ImmortalItem {
  return {
    ref: key,
    key,
    type: 'quote',
    text: 'The agile mind is pleased to find what it was not looking for.',
    by: 'Lewis Hyde',
    work: 'Trickster Makes This World',
    href: null,
    image: null,
    ratio: null,
    clip: null,
    youtube: null,
    ...extra,
  }
}

const layout = (feature: ImmortalRef | null, ...columns: ImmortalRef[][]): ImmortalLayout => ({
  feature,
  columns: Array.from({ length: IMMORTAL_COLUMNS }, (_, nth) => columns[nth] ?? []),
})

describe('refs and days', () => {
  it('knows a post id or a passage key, and nothing else', () => {
    expect([12, 'k0', 'k607'].every(isImmortalRef)).toBe(true)
    expect([0, -3, 1.5, 'k', 'x12', '12', null, {}].some(isImmortalRef)).toBe(false)
  })

  it('reads a day on the New York clock', () => {
    expect(immortalDayOf(new Date('2026-12-26T04:30:00Z'))).toBe('2026-12-25')
    expect(immortalDayOf(new Date('2026-12-26T05:30:00Z'))).toBe('2026-12-26')
  })

  it('shifts days across months and years', () => {
    expect(immortalDayShift('2026-12-31', 1)).toBe('2027-01-01')
    expect(immortalDayShift('2027-03-01', -1)).toBe('2027-02-28')
    expect(isImmortalDay('2026-02-30')).toBe(false)
  })

  it('opens days from the first to today for a reader, and ahead for the editor', () => {
    expect(immortalDayOpen('2026-12-22', '2026-12-26', true)).toBe(false)
    expect(immortalDayOpen('2026-12-23', '2026-12-26', false)).toBe(true)
    expect(immortalDayOpen('2026-12-27', '2026-12-26', false)).toBe(false)
    expect(immortalDayOpen('2026-12-27', '2026-12-26', true)).toBe(true)
    expect(immortalDayOpen('2027-03-01', '2026-12-26', true)).toBe(false)
  })

  it('lists the nav newest first, not before the first day, with days ahead for the editor only', () => {
    expect(immortalNavDays('2026-12-26', false)).toEqual(['2026-12-26', '2026-12-25', '2026-12-24', '2026-12-23'])
    expect(immortalNavDays('2026-12-26', true).slice(0, 4)).toEqual(['2026-12-29', '2026-12-28', '2026-12-27', '2026-12-26'])
    expect(immortalNavDays('2027-02-01', false)).toHaveLength(7)
    expect(immortalDayLabel('2026-12-25', '2026-12-26')).toBe('Fri, Dec 25')
    expect(immortalDayPath('2026-12-26', '2026-12-26')).toBe('/')
    expect(immortalDayPath('2026-12-25', '2026-12-26')).toBe('/immortal/2026-12-25')
  })
})

describe('immortalLayoutOf', () => {
  it('features the first thing across the first two columns, and heads the last two with the next', () => {
    const made = immortalLayoutOf(['a', 'b', 'c', 'd', 'e', 'f'].map(key => item(key)))
    expect(made.feature).toBe('a')
    expect(made.columns).toHaveLength(IMMORTAL_COLUMNS)
    // The first two start under the feature, so the last two fill first.
    expect(made.columns[2][0]).toBe('b')
    expect(made.columns[3][0]).toBe('c')
  })

  it('features a passage or a picture, never a film, and only from among the first few', () => {
    const film = { type: 'video' as const, youtube: 'x' }
    expect(immortalLayoutOf([item('a', film), item('b', { type: 'image', image: 'p.jpg' }), item('c')]).feature).toBe('b')
    const far = immortalLayoutOf([...['a', 'b', 'c', 'd'].map(key => item(key, film)), item('e')])
    expect(far.feature).toBeNull()
    expect(far.columns.map(column => column[0])).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is an empty page when there is nothing', () => {
    expect(immortalLayoutOf([])).toEqual(layout(null))
  })

  it('drops nothing, and ends the columns near level with the feature counted over the first two', () => {
    const items = Array.from({ length: 61 }, (_, at) => item(`i${at}`, at % 3 === 1 ? { type: 'image', image: 'p.jpg', ratio: 1.4 } : {}))
    const by = new Map(items.map(each => [each.key, each]))
    const made = immortalLayoutOf(items)
    expect(immortalLayoutRefs(made).map(String).sort()).toEqual(items.map(each => each.key).sort())
    const under = immortalFeatureHeight(by.get(String(made.feature))!)
    const tall = made.columns.map((column, nth) => (
      (nth < 2 ? under : 0) + column.reduce((sum: number, ref) => sum + immortalHeight(by.get(String(ref))!), 0)
    ))
    // Never further apart than the tallest single thing.
    expect(Math.max(...tall) - Math.min(...tall))
      .toBeLessThanOrEqual(immortalHeight(item('p', { type: 'image', image: 'p.jpg', ratio: 1.4 })))
  })

  it('counts a picture by its shape where that is known', () => {
    const wide = immortalHeight(item('w', { type: 'image', image: 'p.jpg', ratio: 0.5 }))
    const tall = immortalHeight(item('t', { type: 'image', image: 'p.jpg', ratio: 1.5 }))
    expect(tall).toBeGreaterThan(wide * 1.5)
  })
})

describe("an editor's changes", () => {
  const page = layout('f', ['a', 'b', 'c'], ['d'], [], ['e'])

  it('reads a page across, a row at a time, the feature first', () => {
    expect(immortalLayoutRefs(page)).toEqual(['f', 'a', 'd', 'e', 'b', 'c'])
  })

  it('moves a thing within its column, counting the column as it stood', () => {
    expect(immortalMoved(page, 'a', { column: 0, index: 3 }).columns[0]).toEqual(['b', 'c', 'a'])
    expect(immortalMoved(page, 'c', { column: 0, index: 0 }).columns[0]).toEqual(['c', 'a', 'b'])
    expect(immortalMoved(page, 'b', { column: 0, index: 1 })).toEqual(page)
    expect(immortalMoved(page, 'b', { column: 0, index: 2 })).toEqual(page)
  })

  it('moves a thing to another column, an empty one included', () => {
    const moved = immortalMoved(page, 'b', { column: 2, index: 0 })
    expect(moved.columns).toEqual([['a', 'c'], ['d'], ['b'], ['e']])
    expect(immortalMoved(page, 'a', { column: 3, index: 1 }).columns[3]).toEqual(['e', 'a'])
  })

  it('makes a thing the feature, and sends the old one to the head of the first column', () => {
    const moved = immortalMoved(page, 'd', 'feature')
    expect(moved.feature).toBe('d')
    expect(moved.columns).toEqual([['f', 'a', 'b', 'c'], [], [], ['e']])
    expect(immortalMoved(layout(null, ['a']), 'a', 'feature')).toEqual(layout('a'))
  })

  it('moves the feature down into a column', () => {
    const moved = immortalMoved(page, 'f', { column: 1, index: 1 })
    expect(moved.feature).toBeNull()
    expect(moved.columns[1]).toEqual(['d', 'f'])
  })

  it('takes a thing off, and adds a new one at the head of the emptiest column', () => {
    expect(immortalWithout(page, 'f').feature).toBeNull()
    expect(immortalWithout(page, 'b').columns[0]).toEqual(['a', 'c'])
    expect(immortalAdded(page, 'z').columns[2]).toEqual(['z'])
    expect(immortalAdded(page, 'a')).toBe(page)
    expect(immortalAdded(page, 77).columns[2]).toEqual([77])
  })

  it('cleans a posted layout: four columns, known refs, each once', () => {
    expect(immortalCleanLayout({ feature: 5, columns: [[5, 6, 'k1', 'nope', 6], [7]] }))
      .toEqual({ feature: 5, columns: [[6, 'k1'], [7], [], []] })
    expect(immortalCleanLayout({ feature: 5 })).toBeNull()
    expect(immortalCleanLayout('x')).toBeNull()
  })
})

describe('the record', () => {
  it('is empty where there is none, and survives being stored among other things', () => {
    expect(immortalRecordOf(null)).toEqual({ days: {}, held: [] })
    const record = { days: { '2026-12-27': layout(3, ['k1'], [4]) }, held: [9, 'k2'] }
    const history = withImmortalRecord([{ type: 'shelvesOrder', order: [1] }, 'picture.jpg'], record)
    expect(history.slice(0, 2)).toEqual([{ type: 'shelvesOrder', order: [1] }, 'picture.jpg'])
    expect(immortalRecordOf(history)).toEqual(record)
    // Saved again, there is still one record.
    expect(withImmortalRecord(history, record)).toHaveLength(3)
  })

  it('ignores days and refs that are not real', () => {
    const read = immortalRecordOf([{ type: 'immortal', days: { soon: layout(1), '2026-12-27': 'x' }, held: [1, 1, 'bad'] }])
    expect(read).toEqual({ days: {}, held: [1] })
  })

  it('clears a thing from every day it was set on', () => {
    const record = { days: { '2026-12-27': layout(3, [4]), '2026-12-28': layout(null, [3, 5]) }, held: [] }
    const cleared = immortalRecordWithout(record, 3)
    expect(cleared.days['2026-12-27'].feature).toBeNull()
    expect(cleared.days['2026-12-28'].columns[0]).toEqual([5])
  })
})

describe('immortalSchedule', () => {
  const posts = Array.from({ length: 70 }, (_, at) => ({ id: at + 1, day: '2026-12-01' }))
  const upTo = immortalDayShift(IMMORTAL_AUTO_FROM, 6)

  it('gives each day fifteen posts and fifteen passages nobody has had, until they run out', () => {
    const pages = immortalSchedule(posts, 40, new Set(['1', 'k0']), upTo)
    const first = pages.get(IMMORTAL_AUTO_FROM)!
    expect(first).toHaveLength(30)
    expect(first.filter(ref => typeof ref === 'number')).toHaveLength(IMMORTAL_POSTS_A_DAY)
    const all = [...pages.values()].flat().map(String)
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain('1')
    expect(all).not.toContain('k0')
    // 69 posts and 39 passages in all, and nothing is repeated to fill a day.
    expect(all).toHaveLength(69 + 39)
    expect(pages.get(upTo)).toEqual([])
  })

  it('leads with a picture one day and a passage the next', () => {
    const pages = immortalSchedule(posts, 40, new Set(), upTo)
    expect(typeof pages.get(IMMORTAL_AUTO_FROM)![0]).toBe('number')
    expect(typeof pages.get(immortalDayShift(IMMORTAL_AUTO_FROM, 1))![0]).toBe('string')
  })

  it("puts yesterday's posts on today's page first, and never a post made that day or later", () => {
    const second = immortalDayShift(IMMORTAL_AUTO_FROM, 1)
    const late = [...posts, { id: 500, day: IMMORTAL_AUTO_FROM }, { id: 501, day: second }]
    const pages = immortalSchedule(late, 0, new Set(), second)
    expect(pages.get(IMMORTAL_AUTO_FROM)).not.toContain(500)
    expect(pages.get(second)![0]).toBe(500)
    expect([...pages.values()].flat()).not.toContain(501)
  })

  it('leaves the pages already made alone when something new is posted', () => {
    const third = immortalDayShift(IMMORTAL_AUTO_FROM, 2)
    const before = immortalSchedule(posts, 40, new Set(), third)
    const after = immortalSchedule([...posts, { id: 900, day: immortalDayShift(IMMORTAL_AUTO_FROM, 1) }], 40, new Set(), third)
    expect(after.get(IMMORTAL_AUTO_FROM)).toEqual(before.get(IMMORTAL_AUTO_FROM))
    expect(after.get(immortalDayShift(IMMORTAL_AUTO_FROM, 1))).toEqual(before.get(immortalDayShift(IMMORTAL_AUTO_FROM, 1)))
    expect(after.get(third)![0]).toBe(900)
  })
})

describe('immortalShareText', () => {
  it('shares a passage with who said it, a film as its link, a picture by its address', () => {
    expect(immortalShareText(item('k1'))).toBe(
      '“The agile mind is pleased to find what it was not looking for.”\n— Lewis Hyde, Trickster Makes This World',
    )
    expect(immortalShareText(item('2', { type: 'video', href: 'https://youtu.be/x', text: 'A film' }))).toBe('https://youtu.be/x')
    expect(immortalShareText(item('3', { type: 'image', text: '', by: '@someone', work: '', image: 'https://img/p.jpg' })))
      .toBe('@someone\nhttps://img/p.jpg')
  })
})
