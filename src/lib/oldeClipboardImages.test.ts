import { uniqueClipboardImages } from '@/app/wvrld/oldeImageFile'

function pic(name: string, type: string, size: number) {
  return new File([new Uint8Array(size)], name, { type })
}

describe('uniqueClipboardImages', () => {
  it('keeps the PNG and drops the macOS TIFF twin of a screenshot', () => {
    const png = pic('image.png', 'image/png', 1200)
    const tiff = pic('image.tiff', 'image/tiff', 8400)
    expect(uniqueClipboardImages([png, tiff])).toEqual([png])
  })

  it('does not double a file listed on both files[] and items[]', () => {
    const a = pic('image.png', 'image/png', 1200)
    const b = pic('image.png', 'image/png', 1200)
    expect(uniqueClipboardImages([a, b])).toHaveLength(1)
  })

  it('still keeps two different pictures', () => {
    const one = pic('one.png', 'image/png', 1200)
    const two = pic('two.png', 'image/png', 2400)
    expect(uniqueClipboardImages([one, two])).toEqual([one, two])
  })

  it('drops an untyped TIFF twin next to a PNG', () => {
    const png = pic('image.png', 'image/png', 1200)
    const tiff = pic('image.tiff', '', 8400)
    expect(uniqueClipboardImages([png, tiff])).toEqual([png])
  })

  it('keeps PNG when the clipboard also offers BMP of the same grab', () => {
    const png = pic('image.png', 'image/png', 1200)
    const bmp = pic('image.bmp', 'image/bmp', 3600)
    expect(uniqueClipboardImages([png, bmp])).toEqual([png])
  })
})
