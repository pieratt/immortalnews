import {
  isOldeHistoryPermutation,
  oldeAvatarCrops,
  oldeAvatarHistory,
  oldeAuthorMedia,
  oldeBannerCrops,
  oldeBannerHistory,
  oldeDisplayBannerCrops,
  oldeDisplayBanners,
  OLDE_DEFAULT_BANNER,
  OLDE_DEFAULT_BANNER_CROP,
  OLDE_CHECKER_BANNER,
  oldeBannerSrc,
  reorderOldeImageHistory,
} from './oldeTechShared'

describe('oldeAvatarHistory', () => {
  it('prepends the current avatar and ignores other history types', () => {
    const profile = {
      avatarUrl: 'https://img.example/now.jpg',
      headerUrl: 'https://img.example/banner.jpg',
      imageHistory: [
        { type: 'header', url: 'https://img.example/banner.jpg' },
        { type: 'avatar', url: 'https://img.example/old.jpg' },
        { type: 'avatar', url: 'https://img.example/now.jpg' },
        { type: 'folderWalls', walls: {} },
      ],
    }
    expect(oldeAvatarHistory(profile)).toEqual([
      'https://img.example/now.jpg',
      'https://img.example/old.jpg',
    ])
    expect(oldeBannerHistory(profile)).toEqual(['https://img.example/banner.jpg'])
  })

  it('returns past avatars when the current one is unset', () => {
    expect(
      oldeAvatarHistory({
        avatarUrl: null,
        imageHistory: [{ type: 'avatar', url: 'https://img.example/old.jpg' }],
      }),
    ).toEqual(['https://img.example/old.jpg'])
  })
})

describe('reorderOldeImageHistory', () => {
  const old = 'https://img.example/old.jpg'
  const now = 'https://img.example/now.jpg'
  const banner = 'https://img.example/banner.jpg'

  it('accepts a permutation of the known urls', () => {
    expect(isOldeHistoryPermutation([now, old], [old, now])).toBe(true)
    expect(isOldeHistoryPermutation([now, old], [old])).toBe(false)
    expect(isOldeHistoryPermutation([now, old], [old, old])).toBe(false)
    expect(isOldeHistoryPermutation([now, old], [old, 'https://other/x.jpg'])).toBe(false)
  })

  it('puts the type in the given order and keeps other records after', () => {
    const next = reorderOldeImageHistory(
      [
        { type: 'header', url: banner, focusX: 20 },
        { type: 'avatar', url: old },
        { type: 'avatar', url: now },
        { type: 'folderWalls', walls: {} },
      ],
      'avatar',
      [old, now],
    )
    expect(next.map(rec => rec.type)).toEqual(['avatar', 'avatar', 'header', 'folderWalls'])
    expect(next.map(rec => rec.url)).toEqual([old, now, banner, undefined])
    expect(next[2]).toEqual({ type: 'header', url: banner, focusX: 20 })
  })

  it('keeps banner crop fields when reordering headers', () => {
    const next = reorderOldeImageHistory(
      [
        { type: 'header', url: banner, focusX: 12, zoom: 1.4 },
        { type: 'header', url: now },
      ],
      'header',
      [now, banner],
    )
    expect(next.map(rec => rec.url)).toEqual([now, banner])
    expect(next[1]).toMatchObject({ type: 'header', url: banner, focusX: 12, zoom: 1.4 })
  })
})

describe('oldeAvatarCrops', () => {
  it('reads framing from avatar records and ignores banners', () => {
    const profile = {
      imageHistory: [
        { type: 'header', url: 'https://img.example/banner.jpg', focusX: 10, zoom: 1.5 },
        { type: 'avatar', url: 'https://img.example/now.jpg', focusX: 30, focusY: 70, zoom: 1.8 },
        { type: 'avatar', url: 'https://img.example/old.jpg' },
      ],
    }
    expect(oldeAvatarCrops(profile)).toEqual({
      'https://img.example/now.jpg': { focusX: 30, focusY: 70, zoom: 1.8 },
    })
    expect(oldeBannerCrops(profile)['https://img.example/banner.jpg']).toMatchObject({
      focusX: 10,
      zoom: 1.5,
    })
  })

  it('keeps avatar crop fields when reordering faces', () => {
    const now = 'https://img.example/now.jpg'
    const old = 'https://img.example/old.jpg'
    const next = reorderOldeImageHistory(
      [
        { type: 'avatar', url: now, focusX: 22, zoom: 1.3 },
        { type: 'avatar', url: old },
      ],
      'avatar',
      [old, now],
    )
    expect(next.map(rec => rec.url)).toEqual([old, now])
    expect(next[1]).toMatchObject({ type: 'avatar', url: now, focusX: 22, zoom: 1.3 })
  })
})

describe('oldeDisplayBanners', () => {
  it('uses the off-black checker when a member has no banner of their own', () => {
    expect(oldeBannerHistory({ headerUrl: null, imageHistory: [] })).toEqual([])
    expect(oldeBannerSrc({ headerUrl: null })).toBe(OLDE_CHECKER_BANNER)
    expect(oldeDisplayBanners({ headerUrl: null, imageHistory: [] })).toEqual([
      OLDE_CHECKER_BANNER,
    ])
    expect(oldeDisplayBannerCrops({ headerUrl: null, imageHistory: [] })).toEqual({})
  })

  it('keeps the cave wall as the front-page house fallback', () => {
    expect(oldeBannerSrc({ headerUrl: null }, 'house')).toBe(OLDE_DEFAULT_BANNER)
    expect(oldeDisplayBanners({ headerUrl: null, imageHistory: [] }, 'house')).toEqual([
      OLDE_DEFAULT_BANNER,
    ])
    expect(oldeDisplayBannerCrops({ headerUrl: null, imageHistory: [] }, 'house')).toEqual({
      [OLDE_DEFAULT_BANNER]: OLDE_DEFAULT_BANNER_CROP,
    })
  })

  it('does not inject the stock painting into a member library', () => {
    const own = 'https://img.example/mine.jpg'
    const profile = {
      headerUrl: own,
      imageHistory: [{ type: 'header', url: own, focusX: 40, focusY: 20, zoom: 1.2 }],
    }
    expect(oldeBannerHistory(profile)).toEqual([own])
    expect(oldeDisplayBanners(profile)).toEqual([own])
    expect(oldeDisplayBannerCrops(profile)[OLDE_DEFAULT_BANNER]).toBeUndefined()
    expect(oldeDisplayBannerCrops(profile)[own]).toMatchObject({
      focusX: 40,
      focusY: 20,
      zoom: 1.2,
    })
  })
})

describe('oldeAuthorMedia', () => {
  it('maps a source portrait onto the member library shape', () => {
    const media = oldeAuthorMedia({
      imageUrl: 'https://img.example/plato.jpg',
      headerUrl: null,
      imageHistory: [],
    })
    expect(media.avatarUrl).toBe('https://img.example/plato.jpg')
    expect(oldeAvatarHistory(media)).toEqual(['https://img.example/plato.jpg'])
    expect(oldeBannerHistory(media)).toEqual([])
    expect(oldeDisplayBanners(media)).toEqual([OLDE_CHECKER_BANNER])
  })
})
