import {
  OLDE_CHECKER_BANNER,
  OLDE_DEFAULT_BANNER,
  OLDE_DEFAULT_BANNER_CROP,
} from './oldeTechShared'
import {
  clampOldeWallFit,
  defaultOldeWallFit,
  isOldeWallStock,
  OLDE_PAPER_BLACK,
  oldePageWallClass,
  oldePageWallpaper,
  oldeWallImageSrc,
  oldeWallKind,
  oldeWallpaperOrPaper,
  oldeWallTileSize,
} from './oldeWallpaper'

describe('oldePageWallpaper', () => {
  it('falls back to the member banner as a flush wall', () => {
    const url = 'https://img.example/banner.jpg'
    expect(oldePageWallpaper({
      headerUrl: url,
      imageHistory: [{ type: 'header', url, focusX: 20, focusY: 80, zoom: 1.4 }],
    })).toMatchObject({
      url,
      fit: 'flush',
      crop: { focusX: 20, focusY: 80, zoom: 1.4 },
    })
  })

  it('lets an explicit pageWall beat the banner', () => {
    expect(oldePageWallpaper({
      headerUrl: 'https://img.example/banner.jpg',
      imageHistory: [{
        type: 'pageWall',
        url: 'https://img.example/wall.jpg',
        fit: 'tile',
        focusX: 10,
        focusY: 90,
        zoom: 2,
      }],
    })).toMatchObject({
      url: 'https://img.example/wall.jpg',
      fit: 'tile',
      crop: { focusX: 10, focusY: 90, zoom: 2 },
    })
  })

  it('reads a retired white, haze, or field paper as black', () => {
    for (const url of ['olde:paper:white', 'olde:paper:haze', 'olde:paper:field']) {
      expect(oldePageWallpaper({
        headerUrl: 'https://img.example/banner.jpg',
        imageHistory: [{ type: 'pageWall', url, fit: 'flush' }],
      })).toMatchObject({ url: OLDE_PAPER_BLACK, fit: 'flush' })
    }
  })

  it('leaves visitor paper alone when nothing is saved', () => {
    expect(oldePageWallpaper({ headerUrl: null, imageHistory: [] })).toBeNull()
    expect(oldeWallpaperOrPaper({ headerUrl: null, imageHistory: [] })).toMatchObject({
      url: OLDE_PAPER_BLACK,
      fit: 'flush',
    })
  })

  it('keeps house cave framing when that stock is chosen without a crop', () => {
    expect(oldePageWallpaper({
      imageHistory: [{ type: 'pageWall', url: OLDE_DEFAULT_BANNER }],
    })).toMatchObject({
      url: OLDE_DEFAULT_BANNER,
      fit: 'flush',
      crop: OLDE_DEFAULT_BANNER_CROP,
    })
  })
})

describe('olde wall stock', () => {
  it('knows papers, the checker, and real pictures', () => {
    expect(isOldeWallStock(OLDE_PAPER_BLACK)).toBe(true)
    expect(isOldeWallStock(OLDE_CHECKER_BANNER)).toBe(true)
    expect(oldeWallKind(OLDE_PAPER_BLACK)).toBe('paper')
    expect(oldeWallKind(OLDE_CHECKER_BANNER)).toBe('pattern')
    expect(oldeWallKind('https://img.example/x.jpg')).toBe('image')
    expect(oldeWallImageSrc(OLDE_PAPER_BLACK)).toBeNull()
    expect(oldeWallImageSrc(OLDE_DEFAULT_BANNER)).toBe(OLDE_DEFAULT_BANNER)
    expect(defaultOldeWallFit(OLDE_CHECKER_BANNER)).toBe('tile')
    expect(clampOldeWallFit('zoom', 'flush')).toBe('flush')
    expect(oldeWallTileSize(1)).toBe(96)
    expect(oldeWallTileSize(2)).toBe(192)
    expect(oldePageWallClass({
      url: OLDE_PAPER_BLACK,
      fit: 'flush',
      crop: { focusX: 50, focusY: 50, zoom: 1 },
    })).toContain('is-wall-paper-black')
  })
})
