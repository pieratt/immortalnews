import {
  IMMORTAL_COLUMNS,
  isImmortalDay,
  immortalDayBefore,
  immortalDayLabel,
  immortalDayOf,
  immortalDayPath,
  immortalDays,
  immortalFeatureHeight,
  immortalFront,
  immortalHeight,
  immortalSaved,
  withImmortal,
  type ImmortalItem,
} from './immortalShared'

function item(key: string, over: Partial<ImmortalItem> = {}): ImmortalItem {
  return {
    key,
    post: null,
    type: 'quote',
    text: 'A short passage.',
    by: '',
    work: '',
    href: null,
    image: null,
    ratio: null,
    clip: null,
    youtube: null,
    placed: false,
    day: '2026-12-26',
    ...over,
  }
}

describe('immortalFront', () => {
  it('features the newest thing across the first two columns, and heads the last two with the next', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'].map(key => item(key))
    const front = immortalFront(items)
    expect(front.feature?.key).toBe('a')
    expect(front.columns).toHaveLength(IMMORTAL_COLUMNS)
    // The first two start under the feature, so the last two fill first.
    expect(front.columns[2][0].item.key).toBe('b')
    expect(front.columns[3][0].item.key).toBe('c')
  })

  it('features a passage or a picture, never a film, and only from among the first few', () => {
    const film = { type: 'video' as const, youtube: 'x' }
    const near = immortalFront([item('a', film), item('b', { type: 'image', image: 'p.jpg' }), item('c')])
    expect(near.feature?.key).toBe('b')
    const far = immortalFront([...['a', 'b', 'c', 'd'].map(key => item(key, film)), item('e')])
    expect(far.feature).toBeNull()
    expect(far.columns.map(column => column[0]?.item.key)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('is an empty page when there is nothing', () => {
    const front = immortalFront([])
    expect(front.feature).toBeNull()
    expect(front.columns).toEqual([[], [], [], []])
  })

  it('keeps every column newest first, and every thing its place in page order', () => {
    const items = Array.from({ length: 40 }, (_, at) => item(`i${at}`, {
      type: at % 3 === 0 ? 'image' : at % 7 === 0 ? 'video' : 'quote',
      image: at % 3 === 0 ? 'p.jpg' : null,
      text: 'word '.repeat(5 + (at * 13) % 60),
    }))
    const front = immortalFront(items)
    for (const column of front.columns) {
      const places = column.map(placed => placed.at)
      expect(places).toEqual([...places].sort((a, b) => a - b))
    }
    const all = front.columns.flat().sort((a, b) => a.at - b.at)
    expect(all.map(placed => placed.item.key)).toEqual(items.filter(i => i !== front.feature).map(i => i.key))
  })

  it('ends the columns near level, the feature counted over the first two', () => {
    const items = Array.from({ length: 61 }, (_, at) => item(`i${at}`, at % 3 === 1 ? { type: 'image', image: 'p.jpg', ratio: 1.4 } : {}))
    const front = immortalFront(items)
    const under = immortalFeatureHeight(front.feature!)
    const tall = front.columns.map((column, nth) => (
      (nth < 2 ? under : 0) + column.reduce((sum, placed) => sum + immortalHeight(placed.item), 0)
    ))
    // Never further apart than the tallest single thing.
    expect(Math.max(...tall) - Math.min(...tall))
      .toBeLessThanOrEqual(immortalHeight(item('p', { type: 'image', image: 'p.jpg', ratio: 1.4 })))
  })

  it('counts a picture by its shape where that is known', () => {
    const wide = immortalHeight(item('w', { type: 'image', image: 'p.jpg', ratio: 0.5 }))
    const tall = immortalHeight(item('t', { type: 'image', image: 'p.jpg', ratio: 1.5 }))
    expect(tall).toBeGreaterThan(wide * 2)
  })
})

describe('days', () => {
  it('keeps the clock of New York', () => {
    expect(immortalDayOf(new Date('2026-12-26T04:30:00Z'))).toBe('2026-12-25')
    expect(immortalDayOf(new Date('2026-12-26T05:30:00Z'))).toBe('2026-12-26')
  })

  it('counts back across a month and a year', () => {
    expect(immortalDayBefore('2026-12-26', 0)).toBe('2026-12-26')
    expect(immortalDayBefore('2026-12-01', 1)).toBe('2026-11-30')
    expect(immortalDayBefore('2027-01-02', 3)).toBe('2026-12-30')
  })

  it('names today, and any other day by its date', () => {
    expect(immortalDayLabel('2026-12-26', '2026-12-26')).toBe('Today')
    expect(immortalDayLabel('2026-12-25', '2026-12-26')).toBe('Fri, Dec 25')
  })

  it('lists the days that have a page, newest first, the newest at the front address', () => {
    const days = immortalDays([
      item('a', { day: '2026-12-24' }),
      item('b', { day: '2026-12-26' }),
      item('c', { day: '2026-12-24' }),
      item('d', { day: '2026-12-25' }),
    ])
    expect(days).toEqual(['2026-12-26', '2026-12-25', '2026-12-24'])
    expect(immortalDayPath(days[0], days[0])).toBe('/immortal')
    expect(immortalDayPath(days[1], days[0])).toBe('/immortal/2026-12-25')
  })

  it('knows a day from anything else in the address', () => {
    expect(isImmortalDay('2026-12-25')).toBe(true)
    expect(isImmortalDay('2026-13-45')).toBe(false)
    expect(isImmortalDay('pieratt')).toBe(false)
  })
})

describe('the page list', () => {
  it('reads the list off a profile, and ignores what is not a post id', () => {
    expect(immortalSaved(null)).toEqual([])
    expect(immortalSaved({ imageHistory: [{ type: 'avatar', url: 'x' }] })).toEqual([])
    expect(immortalSaved({ imageHistory: [{ type: 'immortal', items: [3, '4', 3, -1, 2.5, 9] }] })).toEqual([3, 9])
  })

  it('replaces the list and leaves every other record alone', () => {
    const history = [{ type: 'avatar', url: 'x' }, { type: 'immortal', items: [1] }, { type: 'shelvesOrder', shelves: [] }]
    const next = withImmortal(history, [5, 1, 5])
    expect(next).toEqual([
      { type: 'avatar', url: 'x' },
      { type: 'shelvesOrder', shelves: [] },
      { type: 'immortal', items: [5, 1] },
    ])
    expect(immortalSaved({ imageHistory: next })).toEqual([5, 1])
    expect(withImmortal(next, [])).toEqual([{ type: 'avatar', url: 'x' }, { type: 'shelvesOrder', shelves: [] }])
  })
})
