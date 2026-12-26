import {
  addUploadedImage,
  patchImageLibrary,
  removeImageFromLibrary,
} from './oldeImageLibrary'

describe('oldeImageLibrary', () => {
  it('crowns an upload as current and remembers the previous face', () => {
    const next = addUploadedImage(
      {
        currentUrl: 'https://img.example/old.jpg',
        imageHistory: [{ type: 'avatar', url: 'https://img.example/old.jpg' }],
      },
      'avatar',
      'https://img.example/new.jpg',
    )
    expect(next.currentUrl).toBe('https://img.example/new.jpg')
    const history = next.imageHistory as { type: string; url: string }[]
    expect(history.map(rec => rec.url)).toEqual([
      'https://img.example/new.jpg',
      'https://img.example/old.jpg',
    ])
  })

  it('saves crop without changing the current banner', () => {
    const patched = patchImageLibrary(
      {
        currentUrl: 'https://img.example/cave.jpg',
        imageHistory: [{ type: 'header', url: 'https://img.example/cave.jpg' }],
      },
      'header',
      { url: 'https://img.example/cave.jpg', focusX: 15, focusY: 64, zoom: 1.53 },
    )
    expect(patched.ok).toBe(true)
    if (!patched.ok) return
    expect(patched.currentUrl).toBe('https://img.example/cave.jpg')
    const rec = (patched.imageHistory as { focusX: number; zoom: number }[])[0]
    expect(rec).toMatchObject({ focusX: 15, zoom: 1.53 })
  })

  it('drops a face and crowns the next one', () => {
    const next = removeImageFromLibrary(
      {
        currentUrl: 'https://img.example/a.jpg',
        imageHistory: [
          { type: 'avatar', url: 'https://img.example/a.jpg' },
          { type: 'avatar', url: 'https://img.example/b.jpg' },
        ],
      },
      'avatar',
      'https://img.example/a.jpg',
    )
    expect(next.currentUrl).toBe('https://img.example/b.jpg')
  })
})
