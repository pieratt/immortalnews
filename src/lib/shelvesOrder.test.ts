import { arrangeShelves, cleanShelvesRows, feedShelves, placeOnShelves, renameShelf, shelvesSaved, withShelvesArt, withShelvesRows } from './shelvesOrder'

const book = (id: number) => ({ id, kind: 'amazon' })
const ids = (rows: { pieces: unknown[] }[]) => rows.map(row => row.pieces.map(piece => (
  typeof piece === 'string' ? piece : (piece as { id: number }).id
)))

describe('shelvesOrder', () => {
  it('keeps valid shelves and drops the rest', () => {
    expect(cleanShelvesRows([
      { title: '  Summer   reading ', items: [3, 'space', 3, 'shelf', -1, 2.5, 4] },
      'nope',
      { items: [4, 5] },
      { title: 9 },
    ])).toEqual([
      // A thing may stand in more than one place: it was copied.
      { title: 'Summer reading', items: [3, 'space', 3, 4] },
      { title: '', items: [4, 5] },
      { title: '', items: [] },
    ])
    expect(cleanShelvesRows('nope')).toEqual([])
  })

  it('packs newest first onto shelves until something is saved', () => {
    const things = Array.from({ length: 10 }, (_, index) => book(10 - index))
    // A shelf shows five at a time, so five is what a new shelf is given.
    expect(ids(arrangeShelves(things, { rows: null, binned: [], art: [], legacy: [] }))).toEqual([[10, 9, 8, 7, 6], [5, 4, 3, 2, 1]])
  })

  it('keeps each saved shelf as it is, new things on top, gone things skipped', () => {
    const rows = arrangeShelves([book(5), book(4), book(3), book(2)], {
      rows: [{ title: 'A', items: [2, 'space', 9] }, { title: '', items: [] }, { title: 'B', items: [4] }],
      binned: [],
      art: [],
      legacy: [],
    })
    expect(ids(rows)).toEqual([[5, 3], [2, 'space'], [], [4]])
    expect(rows.map(row => row.title)).toEqual(['', 'A', '', 'B'])
  })

  it('reads the old flat run and packs it', () => {
    const saved = shelvesSaved({ imageHistory: [{ type: 'shelvesOrder', order: [2, 'space', 'shelf', 4] }] })
    expect(saved).toEqual({ rows: null, binned: [], art: [], legacy: [2, 'space', 'shelf', 4] })
    expect(ids(arrangeShelves([book(5), book(4), book(2)], saved))).toEqual([[5, 2, 'space'], [], [4]])
  })

  it('leaves binned things off the page, and keeps the bin in the record', () => {
    const rows = [{ title: '', items: [4, 3] }]
    const history = withShelvesRows([], rows, [5, 4, 5])
    // 4 stands on a shelf, so it is not in the bin.
    expect(shelvesSaved({ imageHistory: history })).toEqual({ rows, binned: [5], art: [], legacy: [] })
    expect(ids(arrangeShelves([book(5), book(4), book(3), book(2)], shelvesSaved({ imageHistory: history }))))
      .toEqual([[2], [4, 3]])
    // An empty page with a bin is still a record.
    expect(withShelvesRows([], [], [5])).toEqual([{ type: 'shelvesOrder', shelves: [], binned: [5] }])
  })

  it('round-trips through the profile record and leaves other records alone', () => {
    const rows = [{ title: 'A', items: [7, 'space' as const] }]
    const history = withShelvesRows([{ type: 'avatar', url: 'a' }, { type: 'shelvesOrder', order: [1] }], rows)
    expect(history).toEqual([{ type: 'avatar', url: 'a' }, { type: 'shelvesOrder', shelves: rows }])
    expect(shelvesSaved({ imageHistory: history })).toEqual({ rows, binned: [], art: [], legacy: [] })
    expect(withShelvesRows(history, [])).toEqual([{ type: 'avatar', url: 'a' }])
  })

  it('lists art, and carries the list through an arrangement', () => {
    const listed = withShelvesArt(withShelvesArt([{ type: 'other' }], 7), 9)
    expect(shelvesSaved({ imageHistory: listed })).toEqual({ rows: null, binned: [], art: [7, 9], legacy: [] })
    const arranged = withShelvesRows(listed, [{ title: '', items: [7] }], [])
    expect(shelvesSaved({ imageHistory: arranged }).art).toEqual([7, 9])
    expect(arranged).toContainEqual({ type: 'other' })
  })

  it('stands a thing at the front of the chosen shelves, and on new ones', () => {
    const rows = [
      { title: 'A', items: [1, 2], looks: { '1': [1, 0, 0] as [number, number, number] } },
      { title: 'B', items: [3] },
      { title: 'C', items: [4, 9, 5], wides: { '2': 1 } },
    ]
    expect(placeOnShelves(rows, 9, [0, 2], ['  New   one ', ''])).toEqual([
      { title: 'New one', items: [9] },
      // 2 keeps its look: it moved from place 1 to place 2.
      { title: 'A', items: [9, 1, 2], looks: { '2': [1, 0, 0] } },
      { title: 'B', items: [3] },
      // 9 was already here: it moves to the front, and 5 stays third.
      { title: 'C', items: [9, 4, 5], wides: { '2': 1 } },
    ])
    expect(placeOnShelves([], 7, [3], ['First'])).toEqual([{ title: 'First', items: [7] }])
  })

  it('retitles the first shelf of that name, and no other', () => {
    const rows = [{ title: 'Watch Later', items: [1] }, { title: 'Read', items: [2] }, { title: 'watch later', items: [3] }]
    expect(renameShelf(rows, ' watch  later ', '  Queue ')).toEqual([
      { title: 'Queue', items: [1] }, { title: 'Read', items: [2] }, { title: 'watch later', items: [3] },
    ])
    expect(renameShelf(rows, 'Nope', 'Queue')).toBeNull()
    expect(renameShelf(rows, 'Read', '   ')).toBeNull()
  })

  it('feeds the front page shelf by shelf, newest update first', () => {
    const day = 24 * 60 * 60 * 1000
    const thing = (id: number, at: number) => ({ id, kind: 'amazon', at })
    const none = { rows: null, binned: [], art: [], legacy: [] }
    const feed = feedShelves([
      {
        owner: 'ann',
        things: [thing(4, 10 * day + 5), thing(3, 10 * day), thing(2, 2 * day), thing(1, day)],
        saved: { ...none, rows: [{ title: 'Old', items: [1, 'space'] }, { title: 'Read', items: [2, 3, 4] }, { title: 'Bare', items: [] }] },
      },
      { owner: 'bo', things: [thing(9, 20 * day)], saved: none },
    ])
    expect(feed.map(row => [row.owner, row.title, row.fresh])).toEqual([
      ['bo', '', [9]],
      ['ann', 'Read', [3, 4]],
      ['ann', 'Old', [1]],
    ])
  })
})
