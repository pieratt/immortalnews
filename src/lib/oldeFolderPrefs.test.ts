import { oldeFolderHidden, oldeFolderIsHidden, oldeFolderWalls, oldeFolderWallHistory, oldeFolderWallLibrary, oldeFolderWallCrops, oldeFolderWallBox, oldeAspectWalls, oldeAspectArt, oldeAspectDefaultMap, oldeSimArt, oldeSimWalls, oldeStoredWalls, isOldeWallSlotId } from './oldeTechShared'

describe('folder prefs', () => {
  it('defaults to every folder visible when nothing is stored', () => {
    expect(oldeFolderHidden(null)).toEqual([])
    expect(oldeFolderHidden({ imageHistory: [] })).toEqual([])
    expect(oldeFolderIsHidden('chat', [])).toBe(false)
    expect(oldeFolderIsHidden('all', ['chat'])).toBe(false)
  })

  it('reads hidden type folders and ignores all', () => {
    const profile = {
      imageHistory: [
        {
          type: 'folderWalls',
          walls: { chat: 'https://img.example/wall.jpg' },
          hidden: ['chat', 'all', 'nope'],
        },
      ],
    }
    expect(oldeFolderHidden(profile)).toEqual(['chat'])
    expect(oldeFolderWalls(profile)).toEqual({ chat: 'https://img.example/wall.jpg' })
    expect(oldeFolderIsHidden('chat', oldeFolderHidden(profile))).toBe(true)
    expect(oldeFolderIsHidden('words', oldeFolderHidden(profile))).toBe(false)
  })

  it('builds a per-slot wallpaper library with the current wall first', () => {
    const profile = {
      imageHistory: [
        { type: 'folderWalls', walls: { words: 'https://img.example/now.jpg' } },
        { type: 'folderWall', id: 'words', url: 'https://img.example/old.jpg' },
        { type: 'folderWall', id: 'words', url: 'https://img.example/now.jpg', focusX: 20, zoom: 1.4 },
        { type: 'folderWall', id: 'chat', url: 'https://img.example/chat.jpg' },
      ],
    }
    expect(oldeFolderWallHistory(profile, 'words')).toEqual([
      'https://img.example/now.jpg',
      'https://img.example/old.jpg',
    ])
    expect(oldeFolderWallLibrary(profile)).toEqual({
      words: ['https://img.example/now.jpg', 'https://img.example/old.jpg'],
      chat: ['https://img.example/chat.jpg'],
    })
    expect(oldeFolderWallCrops(profile)['https://img.example/now.jpg']).toMatchObject({
      focusX: 20,
      zoom: 1.4,
    })
  })
})

describe('oldeFolderWallBox', () => {
  it('centers a 1× cover in the 80×60 folder viewBox', () => {
    expect(oldeFolderWallBox(null)).toEqual({ x: 0, y: 0, width: 80, height: 60 })
  })

  it('pans a zoomed wall from the focus point', () => {
    expect(oldeFolderWallBox({ zoom: 2, focusX: 50, focusY: 50 })).toEqual({
      x: -40,
      y: -30,
      width: 160,
      height: 120,
    })
    expect(oldeFolderWallBox({ zoom: 2, focusX: 0, focusY: 0 })).toEqual({
      x: 0,
      y: 0,
      width: 160,
      height: 120,
    })
  })
})

describe('aspect walls', () => {
  it('reads Aesthetics / Mind / Soul pictures from the folderWalls record', () => {
    const profile = {
      imageHistory: [
        {
          type: 'folderWalls',
          walls: {
            words: 'https://img.example/txt.jpg',
            art: 'https://img.example/art.jpg',
            mind: 'https://img.example/mind.jpg',
          },
        },
        { type: 'folderWall', id: 'art', url: 'https://img.example/art.jpg', focusX: 30, zoom: 1.2 },
      ],
    }
    expect(oldeFolderWalls(profile)).toEqual({ words: 'https://img.example/txt.jpg' })
    expect(oldeAspectWalls(profile)).toEqual({
      art: 'https://img.example/art.jpg',
      mind: 'https://img.example/mind.jpg',
    })
    expect(oldeStoredWalls(profile)).toEqual({
      words: 'https://img.example/txt.jpg',
      art: 'https://img.example/art.jpg',
      mind: 'https://img.example/mind.jpg',
    })
    expect(oldeFolderWallHistory(profile, 'art')).toEqual(['https://img.example/art.jpg'])
    expect(oldeFolderWallLibrary(profile).art).toEqual(['https://img.example/art.jpg'])
    expect(isOldeWallSlotId('art')).toBe(true)
    expect(isOldeWallSlotId('words')).toBe(true)
    expect(isOldeWallSlotId('jung')).toBe(true)
    expect(isOldeWallSlotId('nope')).toBe(false)
  })

  it('reads sim avatars from the folderWalls record and falls through to the house', () => {
    const house = {
      imageHistory: [
        { type: 'folderWalls', walls: { jung: 'https://img.example/house-jung.jpg', wintour: 'https://img.example/house-wintour.jpg' } },
        { type: 'folderWall', id: 'jung', url: 'https://img.example/house-jung.jpg', focusX: 40, zoom: 1.2 },
      ],
    }
    const member = {
      imageHistory: [
        { type: 'folderWalls', walls: { jung: 'https://img.example/mine-jung.jpg' } },
      ],
    }
    expect(oldeSimWalls(house)).toEqual({
      jung: 'https://img.example/house-jung.jpg',
      wintour: 'https://img.example/house-wintour.jpg',
    })
    expect(oldeStoredWalls(house).jung).toBe('https://img.example/house-jung.jpg')
    expect(oldeSimArt(member, 'jung', house)).toEqual({
      src: 'https://img.example/mine-jung.jpg',
      crop: null,
      own: true,
    })
    expect(oldeSimArt({ imageHistory: [] }, 'jung', house)).toEqual({
      src: 'https://img.example/house-jung.jpg',
      crop: expect.objectContaining({ focusX: 40, zoom: 1.2 }),
      own: false,
    })
    expect(oldeSimArt(member, 'wintour', house)).toEqual({
      src: 'https://img.example/house-wintour.jpg',
      crop: null,
      own: false,
    })
    expect(oldeSimArt(member, 'leguin', house)).toBeNull()
  })

  it('falls through to the Wvrld house picture when a member has not set one', () => {
    const house = {
      imageHistory: [
        { type: 'folderWalls', walls: { art: 'https://img.example/house-art.jpg', soul: 'https://img.example/house-soul.jpg' } },
        { type: 'folderWall', id: 'soul', url: 'https://img.example/house-soul.jpg', focusY: 80, zoom: 1.4 },
      ],
    }
    const member = {
      imageHistory: [
        { type: 'folderWalls', walls: { art: 'https://img.example/mine-art.jpg' } },
      ],
    }
    expect(oldeAspectArt(member, 'art', house)).toEqual({
      src: 'https://img.example/mine-art.jpg',
      crop: null,
      own: true,
    })
    expect(oldeAspectArt(member, 'soul', house)).toEqual({
      src: 'https://img.example/house-soul.jpg',
      crop: expect.objectContaining({ focusY: 80, zoom: 1.4 }),
      own: false,
    })
    expect(oldeAspectArt(member, 'mind', house)).toBeNull()
    expect(oldeAspectDefaultMap(house)).toEqual({
      art: { src: 'https://img.example/house-art.jpg', crop: null },
      soul: {
        src: 'https://img.example/house-soul.jpg',
        crop: expect.objectContaining({ focusY: 80, zoom: 1.4 }),
      },
    })
  })
})
