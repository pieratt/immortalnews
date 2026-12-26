import {
  oldeNewPostsLabel,
  oldeNewestQuoteId,
  oldePackColumnMajor,
  oldeQueueTimestampMix,
  OLDE_PICTURE_LAYOUTS,
  OLDE_PICTURE_LAYOUT_LABELS,
  isOldePictureLayout,
  resolveOldePictureLayout,
  oldeMarkedHandle,
  oldeMarkedName,
  oldePrefixedHandle,
  oldeGalleryCols,
  oldeAiLookupSlugs,
  oldeAiAspectName,
  oldeAspectByHandle,
  oldePosterHandles,
  OLDE_ASPECTS,
} from './oldeTechShared'

describe('oldeNewPostsLabel', () => {
  it('names the count the way a timeline pill does', () => {
    expect(oldeNewPostsLabel(1)).toBe('1 new post')
    expect(oldeNewPostsLabel(3)).toBe('3 new posts')
    expect(oldeNewPostsLabel(20)).toBe('20+ new posts')
  })
})

describe('oldePackColumnMajor', () => {
  it('leaves a single column in source order', () => {
    expect(oldePackColumnMajor([0, 1, 2, 3], 1)).toEqual([0, 1, 2, 3])
  })

  it('feeds CSS columns so the newest sit across the top', () => {
    expect(oldePackColumnMajor([0, 1, 2, 3, 4, 5, 6, 7, 8], 3)).toEqual([
      0, 3, 6, 1, 4, 7, 2, 5, 8,
    ])
  })
})

describe('oldeNewestQuoteId', () => {
  it('uses the highest id, not the first row', () => {
    expect(oldeNewestQuoteId([])).toBe(0)
    expect(oldeNewestQuoteId([{ id: 10 }, { id: 40 }, { id: 12 }])).toBe(40)
  })
})

describe('picture layouts', () => {
  it('knows every layout and labels each one', () => {
    expect(OLDE_PICTURE_LAYOUTS).toEqual([
      'masonry',
      'square',
      'stack',
      'seamless',
    ])
    for (const layout of OLDE_PICTURE_LAYOUTS) {
      expect(isOldePictureLayout(layout)).toBe(true)
      expect(OLDE_PICTURE_LAYOUT_LABELS[layout]).toBeTruthy()
    }
  })

  it('falls back to the pile for null / unknown stored values', () => {
    expect(isOldePictureLayout('polaroid')).toBe(false)
    expect(resolveOldePictureLayout(null)).toBe('masonry')
    expect(resolveOldePictureLayout('seamless')).toBe('seamless')
    expect(resolveOldePictureLayout('small')).toBe('masonry')
    expect(resolveOldePictureLayout('polaroid')).toBe('masonry')
  })
})

describe('oldeQueueTimestampMix', () => {
  it('keeps every id and spreads them across the window', () => {
    const mixed = oldeQueueTimestampMix([1, 2, 3], 1_000_000, 3000)
    expect(mixed.map(row => row.id).sort()).toEqual([1, 2, 3])
    const times = mixed.map(row => row.createdAt.getTime()).sort((a, b) => a - b)
    expect(times[0]).toBe(1_000_000 - 3000)
    expect(times[2]).toBe(1_000_000)
    expect(new Set(times).size).toBe(3)
  })
})

describe('AI radio display marks', () => {
  it('uses two columns for a pair of gallery tiles', () => {
    expect(oldeGalleryCols(1)).toBe(1)
    expect(oldeGalleryCols(2)).toBe(2)
    expect(oldeGalleryCols(3)).toBe(3)
    expect(oldeGalleryCols(9)).toBe(3)
  })

  it('uses / for radio handles and @ for members', () => {
    expect(oldeMarkedHandle('followsophia')).toBe('followsophia')
    expect(oldeMarkedHandle('drstrangeloop')).toBe('drstrangeloop')
    expect(oldeMarkedHandle('dienew')).toBe('dienew')
    expect(oldeMarkedHandle('soul')).toBe('followsophia')
    expect(oldeMarkedHandle('beauty')).toBe('dienew')
    expect(oldeMarkedHandle('pieratt')).toBe('pieratt')
    expect(oldePrefixedHandle('dienew')).toBe('/dienew')
    expect(oldePrefixedHandle('followsophia')).toBe('/followsophia')
    expect(oldePrefixedHandle('pieratt')).toBe('@pieratt')
    expect(oldePosterHandles('pieratt')).toEqual(
      expect.arrayContaining(['pieratt', 'followsophia', 'dienew', 'drstrangeloop']),
    )
    expect(oldePosterHandles('guest')).toEqual([])
    expect(oldeMarkedName('followsophia', 'followsophia')).toBe('followsophia')
    expect(oldeMarkedName('Soul', 'followsophia')).toBe('Soul')
    expect(oldeMarkedName('Ben', 'pieratt')).toBe('Ben')
  })

  it('looks up radios by current or older slugs', () => {
    expect(oldeAiLookupSlugs('followsophia')).toEqual(
      expect.arrayContaining(['followsophia', 'soul', 'followsofia']),
    )
    expect(oldeAiLookupSlugs('soul')[0]).toBe('followsophia')
    expect(oldeAiLookupSlugs('art')).toEqual(
      expect.arrayContaining(['dienew', 'beauty', 'art']),
    )
    expect(oldeAiLookupSlugs('pieratt')).toEqual(['pieratt'])
  })

  it('maps Aesthetics / Mind / Soul orbs onto the three radios', () => {
    expect(OLDE_ASPECTS.map(a => [a.id, a.label, a.handle])).toEqual([
      ['art', 'Aesthetics', 'dienew'],
      ['mind', 'Mind', 'drstrangeloop'],
      ['soul', 'Soul', 'followsophia'],
    ])
    expect(oldeAiAspectName('dienew')).toBe('Aesthetics')
    expect(oldeAiAspectName('drstrangeloop')).toBe('Mind')
    expect(oldeAiAspectName('followsophia')).toBe('Soul')
    expect(oldeAspectByHandle('beauty')?.label).toBe('Aesthetics')
  })
})
