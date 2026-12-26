import {
  deriveOldeFeedQuery,
  oldeFeedBasisFromUrl,
  selectOldeFeedGroups,
  oldeFeedIndex,
  oldeProfileQuoteDesk,
  oldeProfileDashboardRows,
  selectOldeProfileDeskRows,
  selectOldeProfileFolderLeadIds,
  selectOldeProfileFolderLeads,
  type OldeCatalogRow,
} from './oldeFeedPage'

function row(patch: Partial<OldeCatalogRow> & Pick<OldeCatalogRow, 'id' | 'kind'>): OldeCatalogRow {
  return {
    replyToId: null,
    profileId: 1,
    ai: false,
    src: null,
    member: 'pieratt',
    era: null,
    visual: false,
    mosaicVisual: false,
    text: false,
    xHandle: null,
    social: null,
    at: patch.at ?? patch.id,
    gridAt: patch.gridAt ?? {},
    ...patch,
  }
}

describe('oldeFeedIndex', () => {
  it('dates a folder by its newest post, with words on the Amazon desk', () => {
    const index = oldeFeedIndex([
      row({ id: 1, kind: 'tweets', mosaicVisual: true, visual: true, at: 10 }),
      row({ id: 2, kind: 'words', text: true, at: 40 }),
      row({ id: 3, kind: 'music', mosaicVisual: true, visual: true, at: 30 }),
      row({ id: 4, kind: 'amazon', text: true, at: 15 }),
    ])
    expect(index.kindUpdated).toEqual({ tweets: 10, amazon: 40, music: 30 })
  })
})

describe('selectOldeFeedGroups', () => {
  const rows = [
    row({ id: 5, kind: 'words', text: true, replyToId: 4 }),
    row({ id: 4, kind: 'tweets', mosaicVisual: true, visual: true }),
    row({ id: 3, kind: 'images', mosaicVisual: true, visual: true }),
    row({ id: 2, kind: 'tweets', mosaicVisual: false, visual: false, text: true }),
    row({ id: 1, kind: 'words', text: true }),
  ]

  it('fills a mosaic folder with matching threads and keeps the reply on its root', () => {
    const basis = oldeFeedBasisFromUrl({ scope: 'home', view: 'mosaic' })
    const query = deriveOldeFeedQuery(basis, {
      view: 'mosaic',
      feed: 'tweets',
      source: null,
      member: null,
    })
    const page = selectOldeFeedGroups(rows, { ...query, pageSize: 1 })
    expect(page.groups).toEqual([{ rootId: 4, replyIds: [5] }])
    expect(page.hasMore).toBe(false)
  })

  it('asks for the next page instead of the rest of the record', () => {
    const basis = oldeFeedBasisFromUrl({ scope: 'home', view: 'feed' })
    const query = deriveOldeFeedQuery(basis, {
      view: 'feed',
      feed: 'tweets',
      source: null,
      member: null,
    })
    const first = selectOldeFeedGroups(rows, { ...query, pageSize: 2 })
    const second = selectOldeFeedGroups(rows, { ...query, pageSize: 2, offset: 2 })
    expect(first.groups.map(group => group.rootId)).toEqual([4, 3])
    expect(first.groups[0]?.replyIds).toEqual([5])
    expect(first.hasMore).toBe(true)
    expect(second.hasMore).toBe(false)
    expect(second.groups.map(group => group.rootId)).toEqual([2, 1])
  })

  it('orders a profile folder by desk stamps without changing Latest', () => {
    const stamped = [
      row({ id: 3, kind: 'images', mosaicVisual: true, visual: true, at: 30 }),
      row({
        id: 2,
        kind: 'images',
        mosaicVisual: true,
        visual: true,
        at: 20,
        gridAt: { images: 50 },
      }),
      row({ id: 1, kind: 'images', mosaicVisual: true, visual: true, at: 40 }),
    ]
    const profile = deriveOldeFeedQuery(
      oldeFeedBasisFromUrl({ scope: 'profile', profileId: 1, view: 'mosaic', kind: ['images'] }),
      { view: 'mosaic', feed: 'images', source: null, member: null },
    )
    const latest = deriveOldeFeedQuery(
      oldeFeedBasisFromUrl({ scope: 'latest', view: 'mosaic' }),
      { view: 'mosaic', feed: 'all', source: null, member: null },
    )
    expect(selectOldeFeedGroups(stamped, profile).groups.map(group => group.rootId)).toEqual([2, 1, 3])
    expect(selectOldeFeedGroups(stamped, latest).groups.map(group => group.rootId)).toEqual([3, 2, 1])
  })

  it('keeps text notes on the mixed wall and drops a picture-less tweet', () => {
    const basis = oldeFeedBasisFromUrl({ scope: 'latest', view: 'mosaic' })
    const query = deriveOldeFeedQuery(basis, {
      view: 'mosaic',
      feed: 'all',
      source: null,
      member: null,
    })
    const page = selectOldeFeedGroups(rows, query)
    expect(page.groups.map(group => group.rootId)).toEqual([4, 3, 1])
  })
})

describe('selectOldeProfileFolderLeadIds', () => {
  it('keeps the newest root in each folder, in dock order', () => {
    const rows = [
      row({ id: 9, profileId: 2, kind: 'tweets', mosaicVisual: true, at: 100 }),
      row({ id: 1, kind: 'tweets', mosaicVisual: true, at: 10 }),
      row({ id: 2, kind: 'tweets', mosaicVisual: true, at: 20 }),
      row({ id: 3, kind: 'tweets', mosaicVisual: true, at: 30, replyToId: 2 }),
      row({ id: 4, kind: 'tweets', mosaicVisual: false, text: true, at: 40 }),
      row({ id: 5, kind: 'instagram', mosaicVisual: true, at: 15 }),
      row({ id: 6, kind: 'words', text: true, at: 12 }),
      row({ id: 7, kind: 'images', mosaicVisual: true, visual: true, at: 8 }),
    ]
    expect(selectOldeProfileFolderLeadIds(rows, 1)).toEqual([2, 5, 6, 7])
    expect(selectOldeProfileFolderLeads(rows, 1).map(lead => lead.desk)).toEqual([
      'tweets',
      'instagram',
      'amazon',
      'images',
    ])
    expect(selectOldeProfileFolderLeadIds(rows, 1, ['instagram'])).toEqual([2, 6, 7])
    expect(selectOldeProfileFolderLeadIds(rows, 1, [], [2])).toEqual([1, 5, 6, 7])
    expect(oldeProfileQuoteDesk(row({ id: 6, kind: 'words', text: true }))).toBe('amazon')
  })
})

describe('selectOldeProfileDeskRows', () => {
  it('keeps up to the row cap of newest roots in each folder', () => {
    const rows = [
      row({ id: 1, kind: 'tweets', mosaicVisual: true, at: 10 }),
      row({ id: 2, kind: 'tweets', mosaicVisual: true, at: 20 }),
      row({ id: 3, kind: 'tweets', mosaicVisual: true, at: 30 }),
      row({ id: 4, kind: 'music', mosaicVisual: true, at: 15 }),
      row({ id: 5, kind: 'tweets', mosaicVisual: true, at: 40, replyToId: 3 }),
    ]
    expect(selectOldeProfileDeskRows(rows, 1, [], [], 2)).toEqual([
      { desk: 'tweets', ids: [3, 2] },
      { desk: 'music', ids: [4] },
    ])
    expect(oldeProfileDashboardRows(rows, 1, [], {
      order: ['quote:1', 'lead:music'],
      skipped: [],
      hidden: [],
    }).map(item => item.desk)).toEqual(['tweets', 'music'])
    expect(oldeProfileDashboardRows(rows, 1, [], {
      order: ['quote:1'],
      skipped: ['lead:music'],
      hidden: [3],
    })).toEqual([{ desk: 'tweets', ids: [1, 2] }])
  })
})

describe('deriveOldeFeedQuery', () => {
  it('opens the front page on one folder, not the whole record', () => {
    const query = deriveOldeFeedQuery(
      oldeFeedBasisFromUrl({ scope: 'home', view: 'mosaic' }),
      { view: 'mosaic', feed: 'tweets', source: null, member: null },
    )
    expect(query.mode).toBe('threads')
    expect(query.desk).toBe('tweets')
    expect(query.pageSize).toBe(48)
  })

  it('uses a short feed page', () => {
    const query = deriveOldeFeedQuery(
      oldeFeedBasisFromUrl({ scope: 'home', view: 'feed' }),
      { view: 'feed', feed: 'tweets', source: null, member: null },
    )
    expect(query.mode).toBe('rows')
    expect(query.pageSize).toBe(16)
  })
})
