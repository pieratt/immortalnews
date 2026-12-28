import {
  IMMORTAL_AUTO_FROM,
  IMMORTAL_COLUMNS,
  IMMORTAL_LAUNCH,
  IMMORTAL_POSTS_A_DAY,
  immortalAdded,
  immortalCleanLayout,
  immortalDayLabel,
  immortalByHand,
  immortalDayOf,
  immortalEmptyRecord,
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

  it('takes a thing off, and adds a new one at the head of the emptiest column', () => {
    expect(immortalWithout(page, 'f').feature).toBeNull()
    expect(immortalWithout(page, 'b').columns[0]).toEqual(['a', 'c'])
    expect(immortalAdded(page, 'z').columns[2]).toEqual(['z'])
    expect(immortalAdded(page, 'a')).toBe(page)
    expect(immortalAdded(page, 77).columns[2]).toEqual([77])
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

  it('gives each day fifteen posts and fifteen passages nobody has had', () => {
    const pages = immortalSchedule(posts, 40, new Set(['1', 'k0']), immortalDayShift(IMMORTAL_AUTO_FROM, 1))
    const first = pages.get(IMMORTAL_AUTO_FROM)!
    expect(first).toHaveLength(30)
    expect(first.filter(ref => typeof ref === 'number')).toHaveLength(IMMORTAL_POSTS_A_DAY)
    const all = [...pages.values()].flat().map(String)
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain('1')
    expect(all).not.toContain('k0')
  })

  it('starts round again when everything has had its day, so no page is thin', () => {
    const pages = immortalSchedule(posts, 40, new Set(), upTo)
    for (const page of pages.values()) {
      expect(page).toHaveLength(30)
      expect(new Set(page.map(String)).size).toBe(30)
    }
    // Seventy posts last four days and ten more; the fifth day goes back to the first ones shown.
    const first = pages.get(IMMORTAL_AUTO_FROM)!.filter(ref => typeof ref === 'number')
    const fifth = pages.get(immortalDayShift(IMMORTAL_AUTO_FROM, 4))!.filter(ref => typeof ref === 'number')
    expect(fifth.slice(10)).toEqual(first.slice(0, 5))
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
    expect(first).toHaveLength(30)
    expect(first).not.toContain(wanted[0])
    expect(first).not.toContain(wanted[1])
  })

  it('never puts out what has been deleted, and fills its place', () => {
    const plain = immortalSchedule(posts, 40, new Set(), IMMORTAL_AUTO_FROM).get(IMMORTAL_AUTO_FROM)!
    const gone = new Set([String(plain[0]), String(plain[1])])
    const page = immortalSchedule(posts, 40, new Set(), IMMORTAL_AUTO_FROM, {}, gone).get(IMMORTAL_AUTO_FROM)!
    expect(page).toHaveLength(30)
    expect(page.map(String).some(ref => gone.has(ref))).toBe(false)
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
