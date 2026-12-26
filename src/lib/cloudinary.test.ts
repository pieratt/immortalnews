import { oldePostedPictureUrl } from './cloudinary'

describe('oldePostedPictureUrl', () => {
  it('caps a Cloudinary upload at 1200px in a modern format', () => {
    expect(oldePostedPictureUrl('https://res.cloudinary.com/demo/image/upload/v1/wvrld/oldetech/a.jpg'))
      .toBe('https://res.cloudinary.com/demo/image/upload/c_limit,w_1200,f_auto,q_auto/v1/wvrld/oldetech/a.jpg')
  })

  it('leaves an address that is not ours', () => {
    expect(oldePostedPictureUrl('https://pbs.twimg.com/media/a.jpg')).toBe('https://pbs.twimg.com/media/a.jpg')
  })

  it('does not stack a second transformation', () => {
    const sized = 'https://res.cloudinary.com/demo/image/upload/c_limit,w_1200,f_auto,q_auto/v1/a.jpg'
    expect(oldePostedPictureUrl(sized)).toBe(sized)
  })

  it('returns an empty string for a missing picture', () => {
    expect(oldePostedPictureUrl(null)).toBe('')
    expect(oldePostedPictureUrl('')).toBe('')
  })
})
