import {
  applyOldeDashboardOp,
  emptyOldeDashboard,
  moveOldeListItem,
  oldeArrangeTargetIndex,
  oldeDashboardColumns,
  oldeDashboardOrder,
  oldeDashboardRowPosts,
  oldeDashboardState,
  oldeLockedCardAspect,
  orderOldeDashboardCards,
  parseOldeDashboardOrder,
  resolveOldeDashboardQuotes,
  withOldeDashboardOrder,
} from './oldeDashboardOrder'

describe('parseOldeDashboardOrder', () => {
  it('keeps bio plates and folder leads, once each', () => {
    expect(parseOldeDashboardOrder([
      'lead:instagram',
      'bio:card',
      'nope',
      'lead:words',
      'quote:4',
      'quote:4',
      'bio:card',
      'lead:images',
    ])).toEqual(['lead:instagram', 'bio:card', 'quote:4', 'lead:images'])
  })

  it('folds the old split bio plates into the one bio card', () => {
    expect(parseOldeDashboardOrder([
      'bio:face',
      'bio:site',
      'bio:place',
      'bio:gen',
      'lead:music',
      'bio:items',
      'bio:where',
    ])).toEqual(['bio:card', 'lead:music'])
    expect(oldeDashboardState({
      imageHistory: [{ type: 'dashboardOrder', skipped: ['bio:site', 'bio:items', 'bio:stats'] }],
    }).skipped).toEqual(['bio:card'])
  })

  it('reads a saved record and leaves the rest of image history alone', () => {
    const history = [
      { type: 'folderWalls', walls: { tweets: 'https://example.test/wall.jpg' }, hidden: ['gif'] },
      { type: 'dashboardOrder', order: ['bio:bio', 'lead:music', 'bio:face'] },
    ]
    expect(oldeDashboardOrder({ imageHistory: history })).toEqual(['bio:card', 'lead:music'])
    const next = withOldeDashboardOrder(history, {
      order: ['bio:card', 'lead:video'],
      hidden: [],
      skipped: [],
    })
    expect(next).toEqual([
      { type: 'folderWalls', walls: { tweets: 'https://example.test/wall.jpg' }, hidden: ['gif'] },
      { type: 'dashboardOrder', order: ['bio:card', 'lead:video'] },
    ])
  })

  it('keeps hidden posts when a drag saves only the order', () => {
    const history = [{
      type: 'dashboardOrder',
      order: ['bio:card', 'lead:music'],
      hidden: [9],
      skipped: ['lead:tweets'],
    }]
    const saved = oldeDashboardState({ imageHistory: history })
    expect(saved).toEqual({
      order: ['bio:card', 'lead:music'],
      hidden: [9],
      skipped: ['lead:tweets'],
    })
    const next = withOldeDashboardOrder(history, { ...saved, order: ['lead:music', 'bio:card'] })
    expect(next).toEqual([{
      type: 'dashboardOrder',
      order: ['lead:music', 'bio:card'],
      hidden: [9],
      skipped: ['lead:tweets'],
    }])
  })
})

describe('resolveOldeDashboardQuotes', () => {
  const leads = [
    { id: 2, desk: 'tweets' },
    { id: 5, desk: 'music' },
  ]

  it('starts as one card per folder', () => {
    expect(resolveOldeDashboardQuotes(emptyOldeDashboard(), leads)).toEqual([
      { cardId: 'lead:tweets', quoteId: 2 },
      { cardId: 'lead:music', quoteId: 5 },
    ])
  })

  it('keeps a removed folder removed and still adds a new one', () => {
    const state = {
      order: ['bio:card', 'lead:tweets'],
      hidden: [2],
      skipped: ['lead:music'],
    }
    expect(resolveOldeDashboardQuotes(state, [
      ...leads,
      { id: 8, desk: 'images' },
    ])).toEqual([
      { cardId: 'lead:images', quoteId: 8 },
    ])
  })

  it('lets two posts from one folder sit together', () => {
    const state = {
      order: ['quote:11', 'lead:music'],
      hidden: [],
      skipped: [],
    }
    expect(resolveOldeDashboardQuotes(state, [leads[1]])).toEqual([
      { cardId: 'quote:11', quoteId: 11 },
      { cardId: 'lead:music', quoteId: 5 },
    ])
  })

  it('shows one card when a pin and a lead are the same post', () => {
    expect(resolveOldeDashboardQuotes({
      order: ['quote:5', 'lead:music'],
      hidden: [],
      skipped: [],
    }, [leads[1]])).toEqual([{ cardId: 'quote:5', quoteId: 5 }])
  })
})

describe('applyOldeDashboardOp', () => {
  const leads = [{ id: 5, desk: 'music' }, { id: 2, desk: 'tweets' }]
  const base = emptyOldeDashboard()
  const defaults = ['bio:card', 'lead:music', 'lead:tweets']

  it('moves a dashboard card to the front or the back', () => {
    const front = applyOldeDashboardOp(base, 'front', {
      cardId: 'lead:tweets',
      defaultOrder: defaults,
    })
    expect(front.order[0]).toBe('lead:tweets')
    expect(front.order.at(-1)).toBe('lead:music')
    const back = applyOldeDashboardOp(front, 'back', { cardId: 'lead:tweets' })
    expect(back.order.at(-1)).toBe('lead:tweets')
  })

  it('hides a folder card without filling the hole', () => {
    const next = applyOldeDashboardOp(base, 'hide', {
      quoteId: 5,
      defaultOrder: defaults,
      cardForQuote: 'lead:music',
    })
    expect(next.order).not.toContain('lead:music')
    expect(next.skipped).toContain('lead:music')
    expect(next.hidden).toEqual([5])
    expect(resolveOldeDashboardQuotes(next, leads)).toEqual([
      { cardId: 'lead:tweets', quoteId: 2 },
    ])
  })

  it('pins another post from a folder that already has a card', () => {
    const arranged = applyOldeDashboardOp(base, 'front', {
      cardId: 'bio:card',
      defaultOrder: defaults,
    })
    const next = applyOldeDashboardOp(arranged, 'show', { quoteId: 11 })
    expect(next.order[0]).toBe('quote:11')
    expect(next.order).toContain('lead:music')
    expect(resolveOldeDashboardQuotes(next, leads).map(card => card.quoteId)).toEqual([11, 5, 2])
  })

  it('brings back the same post instead of stacking a second copy', () => {
    const next = applyOldeDashboardOp({
      order: ['bio:card', 'lead:music'],
      hidden: [],
      skipped: [],
    }, 'show', { quoteId: 5, cardForQuote: 'lead:music' })
    expect(next.order).toEqual(['lead:music', 'bio:card'])
  })

  it('a drag replaces the order and leaves hidden posts hidden', () => {
    const next = applyOldeDashboardOp({
      order: ['bio:card', 'lead:music'],
      hidden: [9],
      skipped: ['lead:tweets'],
    }, 'reorder', { order: ['lead:music', 'bio:card'] })
    expect(next).toEqual({
      order: ['lead:music', 'bio:card'],
      hidden: [9],
      skipped: ['lead:tweets'],
    })
  })
})

describe('oldeLockedCardAspect', () => {
  it('snaps to a square or to two squares plus the gutter', () => {
    expect(oldeLockedCardAspect(1.4, 100, 3)).toBe(1)
    expect(oldeLockedCardAspect(0.92, 100, 3)).toBe(1)
    expect(oldeLockedCardAspect(0.75, 100, 3)).toBeCloseTo(100 / 203)
    expect(oldeLockedCardAspect(Number.NaN, 100, 3)).toBe(1)
  })
})

describe('orderOldeDashboardCards', () => {
  const cards = [
    { id: 'bio:card' },
    { id: 'lead:tweets' },
    { id: 'lead:images' },
    { id: 'quote:7' },
  ]

  it('uses the saved order and appends cards it has not met', () => {
    expect(orderOldeDashboardCards(cards, ['lead:images', 'bio:card', 'lead:music']).map(card => card.id))
      .toEqual(['lead:images', 'bio:card', 'lead:tweets', 'quote:7'])
  })

  it('keeps the default order until someone arranges', () => {
    expect(orderOldeDashboardCards(cards, []).map(card => card.id))
      .toEqual(['bio:card', 'lead:tweets', 'lead:images', 'quote:7'])
  })
})

describe('moveOldeListItem', () => {
  const row = ['a', 'b', 'c', 'd']

  it('lands on the target index', () => {
    expect(moveOldeListItem(row, 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveOldeListItem(row, 3, 1)).toEqual(['a', 'd', 'b', 'c'])
    expect(moveOldeListItem(row, 1, 3)).toEqual(['a', 'c', 'd', 'b'])
  })

  it('returns the same list when the card stays put', () => {
    expect(moveOldeListItem(row, 1, 1)).toBe(row)
  })
})

describe('oldeArrangeTargetIndex', () => {
  const slots = [
    { key: 'a', x: 0, y: 0, width: 200, height: 200 },
    { key: 'b', x: 203, y: 0, width: 200, height: 200 },
  ]
  const keys = ['a', 'b']

  it('points at the card under the pointer', () => {
    expect(oldeArrangeTargetIndex(slots, keys, 'a', 250, 100)).toBe(1)
  })

  it('holds still over the card being dragged', () => {
    expect(oldeArrangeTargetIndex(slots, keys, 'a', 40, 40)).toBeNull()
  })

  it('does not swap back once the hole has moved under the pointer', () => {
    const swapped = [
      { key: 'b', x: 0, y: 0, width: 200, height: 200 },
      { key: 'a', x: 203, y: 0, width: 200, height: 200 },
    ]
    expect(oldeArrangeTargetIndex(swapped, ['b', 'a'], 'a', 250, 100)).toBeNull()
  })
})

describe('oldeDashboardRowPosts', () => {
  const desks = [
    { desk: 'tweets', ids: [3, 2, 1] },
    { desk: 'music', ids: [4] },
  ]

  it('gives each folder a row and lets a short row stay short', () => {
    expect(oldeDashboardRowPosts(desks, { order: [], skipped: [] }, 2)).toEqual([
      { desk: 'tweets', ids: [3, 2] },
      { desk: 'music', ids: [4] },
    ])
  })

  it('drops a removed folder and leads with a pinned post', () => {
    expect(oldeDashboardRowPosts(desks, {
      order: ['quote:1', 'lead:music'],
      skipped: [],
    }, 2)).toEqual([
      { desk: 'tweets', ids: [1, 3] },
      { desk: 'music', ids: [4] },
    ])
    expect(oldeDashboardRowPosts(desks, {
      order: [],
      skipped: ['lead:music'],
    }, 2)).toEqual([{ desk: 'tweets', ids: [3, 2] }])
  })

  it('counts columns the way the text mosaic does', () => {
    expect(oldeDashboardColumns(400)).toBe(1)
    expect(oldeDashboardColumns(700)).toBe(2)
    expect(oldeDashboardColumns(900)).toBe(3)
    expect(oldeDashboardColumns(1200)).toBe(4)
  })
})
