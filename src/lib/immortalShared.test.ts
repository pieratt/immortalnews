import {
  IMMORTAL_AUTO_FROM,
  IMMORTAL_COLUMNS,
  IMMORTAL_LAUNCH,
  IMMORTAL_POSTS_A_DAY,
  IMMORTAL_QUOTES_A_DAY,
  immortalAdded,
  IMMORTAL_TODAY,
  immortalDayName,
  immortalNative,
  immortalNotToday,
  immortalTodayAt,
  immortalTodayed,
  immortalCleanLayout,
  immortalDayLabel,
  immortalByHand,
  immortalDayOf,
  immortalEmptyRecord,
  immortalEvened,
  immortalFeet,
  IMMORTAL_LOOSE,
  immortalNarrowed,
  immortalNextOut,
  immortalOutAt,
  immortalRecordOut,
  immortalRecordSet,
  immortalRun,
  immortalWait,
  immortalDayOpen,
  immortalDayPath,
  immortalDayShift,
  immortalTops,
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
  immortalDropped,
  immortalReading,
  immortalPortalled,
  immortalTurns,
  immortalWidened,
  immortalMingled,
  type ImmortalLayout,
  type ImmortalRef,
} from './immortalShared'
import { immortalPortalItem } from './immortalPortals'

function item(key: string, extra: Partial<ImmortalItem> = {}): ImmortalItem {
  return {
    ref: key,
    key,
    type: 'quote',
    text: 'The agile mind is pleased to find what it was not looking for.',
    by: 'Lewis Hyde',
    work: 'Trickster Makes This World',
    href: null,
    handle: null,
    avatar: null,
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

describe('what was made on the day itself', () => {
  const day = '2026-12-28'
  const things = Object.fromEntries([
    item('k0'), item('k1'), item('k2'),
    item('1', { ref: 1, type: 'image', image: 'a', ratio: 1, made: '2026-12-28T19:18:10.000Z' }),
    item('2', { ref: 2, type: 'quote', made: '2026-12-28T20:00:00.000Z' }),
    // Eleven at night on the 28th in New York is the 29th in Greenwich.
    item('3', { ref: 3, type: 'image', image: 'b', ratio: 1, made: '2026-12-29T04:00:00.000Z' }),
    item('4', { ref: 4, type: 'image', image: 'c', ratio: 1, made: '2026-12-28T03:00:00.000Z' }),
    item('5', { ref: 5, type: 'video', made: '2026-12-28' }),
    item('6', { ref: 6, type: 'link', made: null }),
  ].map(each => [each.key, each]))
  const page = layout('k0', [1, 4], ['k1'], [2, 6], ['k2'], [])

  it('goes by the calendar in New York, and by nothing where there is no date', () => {
    expect([1, 2, 3, 4, 5, 6].filter(ref => immortalNative(things[ref], day))).toEqual([1, 2, 3, 5])
  })

  it('gathers what is on the page and what is not, pictures first, the latest first', () => {
    const sorted = immortalTodayed(page, things, day, [3, 1], true)
    expect(sorted.today).toEqual([3, 1, 2])
    expect(immortalLayoutRefs(sorted).map(String).sort()).toEqual(['1', '2', '3', '4', '6', 'k0', 'k1', 'k2'])
    expect(sorted.wide?.ref).toBe(4)
  })

  it('leaves a sorted page as an editor has it, and adds only what is new and not taken off', () => {
    const set = { ...page, today: [2], columns: [[1, 4], ['k1'], [6], ['k2'], []], off: [3] }
    expect(immortalTodayed(set, things, day, [1, 3], false).today).toEqual([2])
    expect(immortalTodayed(set, things, day, [5], false).today).toEqual([5, 2])
    expect(immortalNotToday(set, 2)).toMatchObject({ today: [], off: [3, 2] })
  })

  it('stands at the head of a column with nothing across it, whatever the page is set in', () => {
    expect([null, { column: 0 }, { column: 2 }, { column: 3 }].map(wide => immortalTodayAt(wide))).toEqual([2, 2, 4, 2])
    const sorted = immortalTodayed(page, things, day, [], true)
    for (const count of [2, 3]) {
      const narrow = immortalNarrowed(sorted, things, count, false)
      expect(narrow.today).toEqual([1, 2])
      expect(immortalLayoutRefs(narrow)).toHaveLength(7)
    }
    expect(immortalReading(sorted, things)).not.toContain(1)
  })

  it('can be dragged into and out of, and is read back as saved', () => {
    const sorted = immortalTodayed(page, things, day, [], true)
    const into = immortalDropped(sorted, things, 'k1', { column: IMMORTAL_TODAY, index: 1 })
    expect(into.today).toEqual([1, 'k1', 2])
    expect(immortalDropped(into, things, 'k1', { column: IMMORTAL_TODAY, index: 3 }).today).toEqual([1, 2, 'k1'])
    expect(immortalDropped(into, things, 2, { column: 4, index: 0 })).toMatchObject({ today: [1, 'k1'], columns: expect.arrayContaining([[2]]) })
    expect(immortalCleanLayout(JSON.parse(JSON.stringify({ ...into, off: [9] })))).toEqual({ ...into, off: [9] })
  })

  it('is headed by the day, once it is over', () => {
    expect([immortalDayName(day, day), immortalDayName(day, '2026-12-29')]).toEqual(['Today', 'Monday'])
  })
})

describe('refs and days', () => {
  it('knows a post id or a passage key, and nothing else', () => {
    expect([12, 'k0', 'k607'].every(isImmortalRef)).toBe(true)
    expect([0, -3, 1.5, 'k', 'x12', '12', null, {}].some(isImmortalRef)).toBe(false)
  })

  it('turns the day over at eleven in the morning, New York time', () => {
    // 10:59 and 11:00 Eastern Standard, the day after Christmas.
    expect(immortalDayOf(new Date('2026-12-26T15:59:00Z'))).toBe('2026-12-25')
    expect(immortalDayOf(new Date('2026-12-26T16:00:00Z'))).toBe('2026-12-26')
    // And in summer, when New York is an hour nearer Greenwich.
    expect(immortalDayOf(new Date('2027-07-04T14:59:00Z'))).toBe('2027-07-03')
    expect(immortalDayOf(new Date('2027-07-04T15:00:00Z'))).toBe('2027-07-04')
    // Just after midnight it is still the page of the day before.
    expect(immortalDayOf(new Date('2026-12-27T05:30:00Z'))).toBe('2026-12-26')
  })

  it('knows when a page goes out, and how long until the next', () => {
    expect(immortalOutAt('2026-12-27').toISOString()).toBe('2026-12-27T16:00:00.000Z')
    expect(immortalOutAt('2027-07-04').toISOString()).toBe('2027-07-04T15:00:00.000Z')
    const now = new Date('2026-12-26T23:18:00Z')
    expect(immortalNextOut(now).toISOString()).toBe('2026-12-27T16:00:00.000Z')
    expect(immortalWait(immortalNextOut(now), now)).toBe('16h 42m')
    expect(immortalWait(new Date('2026-12-27T16:00:00Z'), new Date('2026-12-27T15:55:30Z'))).toBe('5m')
    // In the small hours the next page is that same morning's.
    expect(immortalNextOut(new Date('2026-12-27T08:00:00Z')).toISOString()).toBe('2026-12-27T16:00:00.000Z')
  })

  it('counts the days there has been a page', () => {
    expect(immortalRun(IMMORTAL_LAUNCH)).toBe(1)
    expect(immortalRun('2026-12-26')).toBe(1)
    expect(immortalRun('2026-12-27')).toBe(2)
    expect(immortalRun('2027-12-26')).toBe(366)
  })

  it('calls the day after today Tomorrow', () => {
    expect(immortalDayLabel('2026-12-26', '2026-12-26')).toBe('Today')
    expect(immortalDayLabel('2026-12-27', '2026-12-26')).toBe('Tomorrow')
    expect(immortalDayLabel('2026-12-25', '2026-12-26')).toBe('Fri, Dec 25')
  })

  it('shifts days across months and years', () => {
    expect(immortalDayShift('2026-12-31', 1)).toBe('2027-01-01')
    expect(immortalDayShift('2027-03-01', -1)).toBe('2027-02-28')
    expect(isImmortalDay('2026-02-30')).toBe(false)
  })

  it('opens days from the first to today for a reader, and ahead for the editor', () => {
    expect(immortalDayOpen('2026-12-25', '2026-12-26', true)).toBe(false)
    expect(immortalDayOpen('2026-12-26', '2026-12-26', false)).toBe(true)
    expect(immortalDayOpen('2026-12-27', '2026-12-26', false)).toBe(false)
    expect(immortalDayOpen('2026-12-27', '2026-12-26', true)).toBe(true)
    expect(immortalDayOpen('2027-03-01', '2026-12-26', true)).toBe(false)
  })

  it('lists the nav newest first, not before the first day, with days ahead for the editor only', () => {
    expect(immortalNavDays('2026-12-26', false)).toEqual(['2026-12-26'])
    expect(immortalNavDays('2026-12-28', false)).toEqual(['2026-12-28', '2026-12-27', '2026-12-26'])
    expect(immortalNavDays('2026-12-26', true).slice(0, 4)).toEqual(['2026-12-29', '2026-12-28', '2026-12-27', '2026-12-26'])
    expect(immortalNavDays('2027-02-01', false)).toHaveLength(7)
    expect(immortalDayLabel('2026-12-25', '2026-12-26')).toBe('Fri, Dec 25')
    expect(immortalDayPath('2026-12-26', '2026-12-26')).toBe('/')
    expect(immortalDayPath('2026-12-25', '2026-12-26')).toBe('/immortal/2026-12-25')
  })
})

describe('immortalLayoutOf', () => {
  it('features the first thing across the first two columns, and heads the others with the next', () => {
    const made = immortalLayoutOf(['a', 'b', 'c', 'd', 'e', 'f'].map(key => item(key)))
    expect(made.feature).toBe('a')
    expect(made.columns).toHaveLength(IMMORTAL_COLUMNS)
    // The first two start under the feature, so the others fill first.
    expect(made.columns[2][0]).toBe('b')
    expect(made.columns[3][0]).toBe('c')
    expect(made.columns[4][0]).toBe('d')
  })

  it('features a passage or a picture, never a film, and only from among the first few', () => {
    const film = { type: 'video' as const, youtube: 'x' }
    expect(immortalLayoutOf([item('a', film), item('b', { type: 'image', image: 'p.jpg' }), item('c')]).feature).toBe('b')
    const far = immortalLayoutOf([...['a', 'b', 'c', 'd', 'e'].map(key => item(key, film)), item('f')])
    expect(far.feature).toBeNull()
    expect(far.columns.map(column => column[0])).toEqual(['a', 'b', 'c', 'd', 'e'])
  })

  it('is an empty page when there is nothing', () => {
    expect(immortalLayoutOf([])).toEqual({ ...layout(null), wide: null })
  })

  it('drops nothing, and ends the columns near level with what is over them counted', () => {
    const items = Array.from({ length: 61 }, (_, at) => item(`i${at}`, at % 3 === 1 ? { type: 'image', image: 'p.jpg', ratio: 1.4 } : {}))
    const by = new Map(items.map(each => [each.key, each]))
    const made = immortalLayoutOf(items)
    expect(immortalLayoutRefs(made).map(String).sort()).toEqual(items.map(each => each.key).sort())
    const tops = immortalTops(by.get(String(made.feature))!, by.get(String(made.wide!.ref))!, made.wide!.column)
    const tall = made.columns.map((column, nth) => (
      tops[nth] + column.reduce((sum: number, ref) => sum + immortalHeight(by.get(String(ref))!), 0)
    ))
    // Never further apart than the tallest single thing.
    expect(Math.max(...tall) - Math.min(...tall))
      .toBeLessThanOrEqual(immortalHeight(item('p', { type: 'image', image: 'p.jpg', ratio: 1.4 })))
  })

  it('sets a page afresh for a narrower window: everything kept, the columns near level', () => {
    const items = Array.from({ length: 31 }, (_, at) => item(`i${at}`, at % 2 === 0 ? { type: 'image', image: 'p.jpg', ratio: 0.7 + (at % 5) * 0.2 } : {}))
    const by = Object.fromEntries(items.map(each => [each.key, each]))
    const made = immortalLayoutOf(items)
    expect(by[String(made.feature)].type).toBe('image')
    const tallest = immortalHeight(item('p', { type: 'image', image: 'p.jpg', ratio: 1.5 }))
    for (const count of [3, 2]) {
      for (const poured of [false, true]) {
        const narrow = immortalNarrowed(made, by, count, poured)
        expect(narrow.columns).toHaveLength(count)
        expect(immortalLayoutRefs(narrow).map(String).sort()).toEqual(items.map(each => each.key).sort())
        const tall = narrow.columns.map(column => column.reduce((sum: number, ref) => sum + immortalHeight(by[String(ref)]), 0))
        expect(Math.max(...tall) - Math.min(...tall)).toBeLessThanOrEqual(tallest)
      }
    }
  })

  it('stands a featured picture at the head of the first column there, and leaves a featured passage across the top', () => {
    const things = [item('p', { type: 'image', image: 'p.jpg' }), ...['a', 'b', 'c', 'd', 'e', 'f'].map(key => item(key))]
    const by = Object.fromEntries(things.map(each => [each.key, each]))
    const pictured = immortalNarrowed(layout('p', ['a'], ['b'], ['c'], ['d'], ['e', 'f']), by, 3, false)
    expect(pictured.feature).toBeNull()
    expect(pictured.columns[0][0]).toBe('p')
    const said = immortalNarrowed(layout('a', ['p'], ['b'], ['c'], ['d'], ['e', 'f']), by, 3, false)
    expect(said.feature).toBe('a')
    expect(said.columns.flat()).not.toContain('a')
  })

  it('runs a shuffled page down its own columns, so a column of passages stays together', () => {
    const passages = ['a', 'b', 'c', 'd', 'e', 'f'].map(key => item(key))
    const pictures = ['p', 'q', 'r', 's', 't', 'u', 'v'].map(key => item(key, { type: 'image', image: 'p.jpg', ratio: 1 }))
    const by = Object.fromEntries([...passages, ...pictures].map(each => [each.key, each]))
    const gathered = layout('p', ['q'], ['r'], ['a', 'b', 'c', 'd', 'e', 'f'], ['s', 't'], ['u', 'v'])
    const narrow = immortalNarrowed(gathered, by, 3, true)
    expect(narrow.columns.flat().map(String).sort()).toEqual(Object.keys(by).sort())
    // The six passages are still one run in one column, whatever stands round them.
    const said = narrow.columns.find(column => column.includes('a'))!
    expect(said.slice(said.indexOf('a'), said.indexOf('a') + 6)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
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
    expect(moved.columns).toEqual([['a', 'c'], ['d'], ['b'], ['e'], []])
    expect(immortalMoved(page, 'a', { column: 3, index: 1 }).columns[3]).toEqual(['e', 'a'])
  })

  it('makes a thing the feature, and sends the old one to the head of the first column', () => {
    const moved = immortalMoved(page, 'd', 'feature')
    expect(moved.feature).toBe('d')
    expect(moved.columns).toEqual([['f', 'a', 'b', 'c'], [], [], ['e'], []])
    expect(immortalMoved(layout(null, ['a']), 'a', 'feature')).toEqual(layout('a'))
  })

  it('moves the feature down into a column', () => {
    const moved = immortalMoved(page, 'f', { column: 1, index: 1 })
    expect(moved.feature).toBeNull()
    expect(moved.columns[1]).toEqual(['d', 'f'])
  })

  it('takes a thing off, and adds a new one at the head of the column that ends soonest', () => {
    expect(immortalWithout(page, 'f').feature).toBeNull()
    expect(immortalWithout(page, 'b').columns[0]).toEqual(['a', 'c'])
    expect(immortalAdded(page, 'a', {})).toBe(page)
    const tall = (ref: number, ratio: number): ImmortalItem => ({ ...item('x'), ref, key: String(ref), type: 'image', image: 'i', text: '', ratio })
    const items = Object.fromEntries([tall(1, 3), tall(2, 1), tall(3, 1), tall(4, 1.2), tall(5, 1.2), tall(6, 1.2), tall(9, 1)].map(item => [item.key, item]))
    // The first column has the fewest things in it and is the longest.
    expect(immortalAdded({ feature: null, wide: null, columns: [[1], [2, 3], [4, 2], [5, 6], [3]] }, 9, items).columns[4]).toEqual([9, 3])
  })

  it('keeps the columns near level however many pictures are added, and takes nothing away', () => {
    const refs = [...Array.from({ length: 8 }, (_, nth) => nth + 1), ...Array.from({ length: 15 }, (_, nth) => `k${nth}`)]
    const make = (ref: ImmortalRef): ImmortalItem => (typeof ref === 'string'
      ? { ...item(String(ref)), text: 'word '.repeat(15 + (Number(ref.slice(1)) * 7) % 40) }
      : { ...item('x'), ref, key: String(ref), type: 'image', image: 'i', text: ref % 3 ? '' : 'said', ratio: 0.6 + ((ref * 37) % 100) / 100 })
    const items = Object.fromEntries([...refs, ...Array.from({ length: 24 }, (_, nth) => 100 + nth)].map(ref => [String(ref), make(ref)]))
    let layout = immortalLayoutOf(immortalMingled<ImmortalRef>(refs.slice(0, 8), refs.slice(8)).map(ref => items[String(ref)]))
    const apart = () => { const feet = immortalFeet(layout, items); return Math.max(...feet) - Math.min(...feet) }
    for (let nth = 0; nth < 24; nth++) {
      layout = immortalAdded(layout, 100 + nth, items)
      expect(immortalLayoutRefs(layout)).toHaveLength(24 + nth)
      expect(apart()).toBeLessThan(300)
      for (const column of layout.columns) expect(column.map(ref => (typeof ref === 'string' ? 'q' : 'p')).join('')).not.toContain('qqq')
    }
    for (let nth = 0; nth < 20; nth++) {
      layout = immortalEvened(immortalWithout(layout, 100 + nth), items)
      expect(apart()).toBeLessThan(300)
    }
    expect(new Set(immortalLayoutRefs(layout).map(String)).size).toBe(27)
  })

  it('leaves a page as it was arranged until a column has run well past another, and then leaves what was just put down', () => {
    const items = Object.fromEntries(Array.from({ length: 14 }, (_, nth) => ({
      ...item('x'), ref: nth, key: String(nth), type: 'image' as const, image: 'i', text: '', ratio: 1,
    })).map(item => [item.key, item]))
    const loose = { feature: null, wide: null, columns: [[0, 1, 2, 3], [4, 5], [6, 7], [8, 9], [10, 11]] }
    expect(immortalEvened(loose, items, IMMORTAL_LOOSE)).toBe(loose)
    const run = { ...loose, columns: [[0, 1, 2, 3, 12, 13], [4, 5], [6, 7], [8, 9], [10, 11]] }
    const evened = immortalEvened(run, items, IMMORTAL_LOOSE, 13)
    expect(evened.columns[0]).toContain(13)
    expect(evened.columns.map(column => column.length).sort()).toEqual([2, 3, 3, 3, 3])
  })

  it('cleans a posted layout: every column, known refs, each once', () => {
    expect(immortalCleanLayout({ feature: 5, columns: [[5, 6, 'k1', 'nope', 6], [7]] }))
      .toEqual({ feature: 5, columns: [[6, 'k1'], [7], [], [], []] })
    expect(immortalCleanLayout({ feature: 5 })).toBeNull()
    expect(immortalCleanLayout('x')).toBeNull()
  })

  it('fills the fifth column of a page set in four from the feet of the longest, and leaves a page set in five alone', () => {
    const four = { feature: 'k1', columns: [[1, 2, 3, 4], [5, 6, 7], [8, 9, 10], [11, 12, 13, 14]] }
    expect(immortalCleanLayout(four)).toEqual({ feature: 'k1', columns: [[1, 2, 3], [5, 6, 7], [8, 9, 10], [11, 12, 13], [4, 14]] })
    const five = { feature: null, columns: [[1, 2, 3, 4, 5, 6], [], [7], [8], []] }
    expect(immortalCleanLayout(five)).toEqual(five)
  })
})

describe('the record', () => {
  const empty = immortalEmptyRecord()

  it('is empty where there is none, and survives being stored among other things', () => {
    expect(immortalRecordOf(null)).toEqual(empty)
    const record = {
      days: { '2026-12-27': layout(3, ['k1'], [4]) },
      held: [9, 'k2'],
      out: { '2026-12-27': '2026-12-27T16:04:00.000Z' },
      auto: ['2026-12-27'],
    }
    const history = withImmortalRecord([{ type: 'shelvesOrder', order: [1] }, 'picture.jpg'], record)
    expect(history.slice(0, 2)).toEqual([{ type: 'shelvesOrder', order: [1] }, 'picture.jpg'])
    expect(immortalRecordOf(history)).toEqual(record)
    // Saved again, there is still one record.
    expect(withImmortalRecord(history, record)).toHaveLength(3)
  })

  it('reads a record written before pages were stamped', () => {
    const read = immortalRecordOf([{ type: 'immortal', days: { '2026-12-27': layout(1) }, held: [2] }])
    expect(read).toEqual({ ...empty, days: { '2026-12-27': layout(1) }, held: [2] })
  })

  it('ignores days and refs that are not real', () => {
    const read = immortalRecordOf([{
      type: 'immortal', days: { soon: layout(1), '2026-12-27': 'x' }, held: [1, 1, 'bad'], out: { never: 'x', '2026-12-27': 5 }, auto: ['2026-12-27', 7],
    }])
    expect(read).toEqual({ ...empty, held: [1] })
  })

  it('clears a thing from every day it was set on, or only from the days still to come', () => {
    const record = { ...empty, days: { '2026-12-27': layout(3, [4]), '2026-12-28': layout(null, [3, 5]) } }
    const cleared = immortalRecordWithout(record, 3)
    expect(cleared.days['2026-12-27'].feature).toBeNull()
    expect(cleared.days['2026-12-28'].columns[0]).toEqual([5])
    const coming = immortalRecordWithout(record, 3, '2026-12-28')
    expect(coming.days['2026-12-27'].feature).toBe(3)
    expect(coming.days['2026-12-28'].columns[0]).toEqual([5])
  })

  it('writes a page down as it goes out, once, and leaves an editor\'s page as they set it', () => {
    const made = immortalRecordOut(empty, '2026-12-27', layout(1, [2]), 'first')
    expect(made.days['2026-12-27']).toEqual(layout(1, [2]))
    expect(made.out['2026-12-27']).toBe('first')
    expect(immortalByHand(made, '2026-12-27')).toBe(false)
    // Stamped again, nothing moves.
    expect(immortalRecordOut(made, '2026-12-27', layout(9), 'second')).toBe(made)

    const mine = immortalRecordSet(empty, '2026-12-28', layout(5, [6]))
    const out = immortalRecordOut(mine, '2026-12-28', layout(7), 'third')
    expect(out.days['2026-12-28']).toEqual(layout(5, [6]))
    expect(immortalByHand(out, '2026-12-28')).toBe(true)
  })

  it('makes a page the editor\'s own once they change it', () => {
    const made = immortalRecordOut(empty, '2026-12-27', layout(1, [2]), 'first')
    const changed = immortalRecordSet(made, '2026-12-27', layout(2, [1]))
    expect(immortalByHand(changed, '2026-12-27')).toBe(true)
    expect(changed.out['2026-12-27']).toBe('first')
  })
})

describe('immortalSchedule', () => {
  const posts = Array.from({ length: 70 }, (_, at) => ({ id: at + 1, day: '2026-12-01' }))
  const upTo = immortalDayShift(IMMORTAL_AUTO_FROM, 6)

  it('gives each day eight posts and fifteen passages nobody has had', () => {
    const pages = immortalSchedule(posts, 40, new Set(['1', 'k0']), immortalDayShift(IMMORTAL_AUTO_FROM, 1))
    const first = pages.get(IMMORTAL_AUTO_FROM)!
    expect(first).toHaveLength(IMMORTAL_POSTS_A_DAY + IMMORTAL_QUOTES_A_DAY)
    expect(first.filter(ref => typeof ref === 'number')).toHaveLength(IMMORTAL_POSTS_A_DAY)
    const all = [...pages.values()].flat().map(String)
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain('1')
    expect(all).not.toContain('k0')
  })

  it('starts round again when everything has had its day, so no page is thin', () => {
    const pages = immortalSchedule(posts, 40, new Set(), upTo)
    for (const page of pages.values()) {
      expect(page).toHaveLength(IMMORTAL_POSTS_A_DAY + IMMORTAL_QUOTES_A_DAY)
      expect(new Set(page.map(String)).size).toBe(IMMORTAL_POSTS_A_DAY + IMMORTAL_QUOTES_A_DAY)
    }
    // Twenty posts last two days and four more; the third day goes back to the first ones shown.
    const few = immortalSchedule(posts.slice(0, 20), 40, new Set(), upTo)
    const first = few.get(IMMORTAL_AUTO_FROM)!.filter(ref => typeof ref === 'number')
    const third = few.get(immortalDayShift(IMMORTAL_AUTO_FROM, 2))!.filter(ref => typeof ref === 'number')
    expect(third.slice(4)).toEqual(first.slice(0, 4))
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

  it('makes no page for a day that is set, and gives nothing on it to another day', () => {
    const second = immortalDayShift(IMMORTAL_AUTO_FROM, 1)
    const plain = immortalSchedule(posts, 40, new Set(), second)
    const wanted = plain.get(IMMORTAL_AUTO_FROM)!.slice(0, 2)
    const pages = immortalSchedule(posts, 40, new Set(), second, { [second]: wanted })
    expect(pages.has(second)).toBe(false)
    const first = pages.get(IMMORTAL_AUTO_FROM)!
    expect(first).toHaveLength(IMMORTAL_POSTS_A_DAY + IMMORTAL_QUOTES_A_DAY)
    expect(first).not.toContain(wanted[0])
    expect(first).not.toContain(wanted[1])
  })

  it('never puts out what has been deleted, and fills its place', () => {
    const plain = immortalSchedule(posts, 40, new Set(), IMMORTAL_AUTO_FROM).get(IMMORTAL_AUTO_FROM)!
    const gone = new Set([String(plain[0]), String(plain[1])])
    const page = immortalSchedule(posts, 40, new Set(), IMMORTAL_AUTO_FROM, {}, gone).get(IMMORTAL_AUTO_FROM)!
    expect(page).toHaveLength(IMMORTAL_POSTS_A_DAY + IMMORTAL_QUOTES_A_DAY)
    expect(page.map(String).some(ref => gone.has(ref))).toBe(false)
  })
})

describe('a picture two columns wide', () => {
  const picture = (key: string, ratio = 1) => item(key, { type: 'image', image: 'p.jpg', ratio })
  const by = (...all: ImmortalItem[]) => Object.fromEntries(all.map(each => [each.key, each]))

  it('stands somewhere on every page that has a picture, and every column has one while there are enough', () => {
    for (let day = 0; day < 40; day++) {
      const media = Array.from({ length: 8 }, (_, at) => (
        at % 5 === 4 ? item(`v${day}${at}`, { type: 'video', youtube: 'x' }) : picture(`p${day}${at}`, 0.6 + ((day + at) % 7) * 0.2)
      ))
      const said = Array.from({ length: 15 }, (_, at) => item(`k${day}${at}`, { text: 'A line. '.repeat(1 + ((day * at) % 30)) }))
      const items = immortalMingled(...(day % 2 ? [media, said] : [said, media]) as [ImmortalItem[], ImmortalItem[]])
      const made = immortalLayoutOf(items)
      const all = by(...items)
      const wide = [made.feature, made.wide?.ref ?? null].filter(ref => ref !== null && all[String(ref)].type === 'image')
      expect(wide).toHaveLength(1)
      expect(immortalLayoutRefs(made).map(String).sort()).toEqual(Object.keys(all).sort())
      for (const column of made.columns) {
        expect(column.some(ref => all[String(ref)].type !== 'quote')).toBe(true)
        expect(column.map(ref => (all[String(ref)].type === 'quote' ? 'q' : '.')).join('')).not.toContain('qqq')
      }
    }
  })

  it('is found for a page set without one, about where it stood', () => {
    const all = by(item('k1'), item('k2'), picture('t', 1.8), picture('p', 0.8))
    expect(immortalWidened(layout('k1', ['k2'], ['t'], [], ['p']), all))
      .toEqual({ ...layout('k1', ['k2'], ['t']), wide: { ref: 'p', column: 3 } })
    // A featured picture is the one, and a page of words has none.
    expect(immortalWidened(layout('p', ['k2'], ['t']), all)).toEqual({ ...layout('p', ['k2'], ['t']), wide: null })
    expect(immortalWidened(layout('k1', ['k2']), all)).toEqual({ ...layout('k1', ['k2']), wide: null })
  })

  it('stays wide when put down in a column, gives way to one dropped on it, and is replaced when taken off', () => {
    const all = by(item('k1'), item('k2'), picture('p'), picture('q'))
    const page = { ...layout('k1', ['q'], ['k2']), wide: { ref: 'p', column: 3 } }
    expect(immortalDropped(page, all, 'p', { column: 1, index: 1 }).wide).toEqual({ ref: 'p', column: 0 })
    const other = immortalDropped(page, all, 'q', 'wide')
    expect(other.wide).toEqual({ ref: 'q', column: 3 })
    expect(other.columns).toEqual([[], ['k2'], [], ['p'], []])
    expect(immortalWidened(immortalWithout(page, 'p'), all).wide).toEqual({ ref: 'q', column: 0 })
    // Made the feature, it is the wide one there.
    expect(immortalDropped(page, all, 'p', 'feature')).toEqual({ ...layout('p', ['k1', 'q'], ['k2']), wide: null })
    // And brought down from there, it still is.
    const down = immortalDropped({ ...layout('p', ['k1'], ['q']), wide: null }, all, 'p', { column: 4, index: 0 })
    expect(down).toEqual({ ...layout(null, ['k1'], ['q']), wide: { ref: 'p', column: 3 } })
  })

  it('is one more thing in a column in a narrower window, and second on a phone', () => {
    const all = by(item('k1'), item('k2'), item('k3'), item('k4'), picture('p'), picture('q'))
    const page = { ...layout('k1', ['k2'], ['k3'], ['q'], ['k4']), wide: { ref: 'p', column: 3 } }
    const narrow = immortalNarrowed(page, all, 3, false)
    expect(narrow.wide).toBeNull()
    expect(narrow.columns.flat().sort()).toEqual(['k2', 'k3', 'k4', 'p', 'q'])
    expect(immortalReading(page, all).slice(0, 2)).toEqual(['k1', 'p'])
  })

  it('is kept when a layout is posted, and an older page the rule made is thinned to what a day takes now', () => {
    const posted = { feature: 'k1', wide: { ref: 5, column: 4 }, columns: [[5, 6], [], [], [], []] }
    expect(immortalCleanLayout(posted)).toEqual({ feature: 'k1', wide: { ref: 5, column: 3 }, columns: [[6], [], [], [], []] })
    const old = { feature: 'k1', columns: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], ['k2', 'k3', 'k4', 'k5'], [13, 14, 15, 'k6']] }
    const read = immortalRecordOf([{ type: 'immortal', days: { '2026-12-27': old, '2026-12-28': old }, held: [], out: {}, auto: ['2026-12-27'] }])
    const numbers = (day: string) => immortalLayoutRefs(read.days[day]).filter(ref => typeof ref === 'number').length
    expect(numbers('2026-12-27')).toBe(IMMORTAL_POSTS_A_DAY)
    expect(immortalLayoutRefs(read.days['2026-12-27']).filter(ref => typeof ref === 'string')).toHaveLength(6)
    // The editor's own is left as it is.
    expect(numbers('2026-12-28')).toBe(15)
  })

  it('has a picture to use even on a day the rule would have given only films', () => {
    const films = Array.from({ length: 30 }, (_, at) => ({ id: at + 1, day: '2026-12-01', still: false }))
    const page = immortalSchedule([...films, { id: 99, day: '2026-12-01', still: true }], 15, new Set(), IMMORTAL_AUTO_FROM).get(IMMORTAL_AUTO_FROM)!
    expect(page).toContain(99)
    expect(page.filter(ref => typeof ref === 'number')).toHaveLength(IMMORTAL_POSTS_A_DAY)
  })
})

describe('the other sites in the columns', () => {
  const quotes = Array.from({ length: 25 }, (_, at) => item(`k${at + 1}`))
  const pictures = Array.from({ length: 10 }, (_, at) => item(String(at + 1), { ref: at + 1, type: 'image', image: 'x', ratio: 1 }))
  const sites = [
    { id: 'bca' as const, title: 'A Cover', href: 'https://b.com', image: 'x', ratio: 1.5 },
    { id: 'gfe' as const, name: 'An Artist', about: '', count: 9, href: 'https://g.com', latest: true, wall: { first: { src: 'a', ratio: 1 }, rows: [] } },
    { id: 'daywreckers' as const, links: [{ href: 'https://d.com', title: 'One', day: '', image: 'x' }] },
  ].map(immortalPortalItem)
  const items = Object.fromEntries([...quotes, ...pictures, ...sites].map(each => [each.key, each]))
  const every = [...quotes, ...pictures].map(each => each.ref)
  const layout = { feature: null, wide: null, columns: [0, 1, 2, 3, 4].map(nth => every.filter((_, at) => at % 5 === nth)) }

  it('stands each in a column of its own, under something, and leaves the feet near level', () => {
    const page = immortalPortalled(layout, items)
    const at = ['bca', 'gfe', 'daywreckers'].map(ref => page.columns.findIndex(column => column.includes(ref)))
    expect(new Set(at).size).toBe(3)
    expect(page.columns.every(column => !['bca', 'gfe', 'daywreckers'].includes(String(column[0])))).toBe(true)
    expect(page.columns.flat().map(String).sort()).toEqual([...every, 'bca', 'gfe', 'daywreckers'].map(String).sort())
    const feet = immortalFeet(page, items)
    expect(Math.max(...feet) - Math.min(...feet)).toBeLessThan(300)
  })

  it('leaves one where an editor put it, and takes out one that is off the site', () => {
    const set = { ...layout, columns: layout.columns.map((column, nth) => (nth === 3 ? ['bca', ...column] : nth === 4 ? [...column, 'gfe'] : column)) }
    const without = Object.fromEntries(Object.entries(items).filter(([key]) => key !== 'gfe'))
    const page = immortalPortalled(set, without)
    expect(page.columns[3][0]).toBe('bca')
    expect(page.columns.flat()).not.toContain('gfe')
  })
})

describe('the way on at the foot of a page', () => {
  it('leads to the day before and the day after, where there are such days', () => {
    expect(immortalTurns('2027-01-10', '2027-01-10')).toEqual({ newer: null, older: '2027-01-09' })
    expect(immortalTurns('2027-01-07', '2027-01-10')).toEqual({ newer: '2027-01-08', older: '2027-01-06' })
    expect(immortalTurns('2026-12-26', '2026-12-28')).toEqual({ newer: '2026-12-27', older: null })
    expect(immortalTurns('2027-01-12', '2027-01-10')).toEqual({ newer: null, older: '2027-01-11' })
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

  it('signs something said on X with the name and the @', () => {
    expect(immortalShareText(item('4', { text: 'Tell your secrets.', by: 'Annie Dillard', handle: 'anniedillard', work: '' })))
      .toBe('“Tell your secrets.”\n— Annie Dillard @anniedillard')
  })
})
