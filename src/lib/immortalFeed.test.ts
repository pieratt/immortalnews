import { immortalFeed, immortalFeedItem } from './immortalFeed'
import { immortalEmptyLayout, type ImmortalItem } from './immortalShared'

const item = (extra: Partial<ImmortalItem>): ImmortalItem => ({
  ref: 1, key: '1', type: 'quote', text: '', by: '', work: '', href: null, handle: null, avatar: null,
  image: null, ratio: null, clip: null, youtube: null, ...extra,
})

describe('the feed', () => {
  it('sets a passage as a quotation with who said it', () => {
    expect(immortalFeedItem(item({ text: 'Tell your <secrets>.', by: 'Lewis Hyde', work: 'Trickster', href: 'https://a.co/b?c=1&d=2' })))
      .toBe('<blockquote>Tell your &lt;secrets&gt;.</blockquote><p>— <a href="https://a.co/b?c=1&amp;d=2">Lewis Hyde, Trickster</a></p>')
  })

  it('signs something said on X with the name and the @, and keeps its line breaks', () => {
    const html = immortalFeedItem(item({ text: 'one\ntwo', by: 'Annie', handle: 'annie', href: 'https://x.com/annie/status/1' }))
    expect(html).toContain('one<br>two')
    expect(html).toContain('Annie @annie')
  })

  it('shows a picture, and links a film', () => {
    expect(immortalFeedItem(item({ type: 'image', image: 'https://img/p.jpg', by: 'are.na' }))).toBe('<p><img src="https://img/p.jpg" alt=""></p><p>— are.na</p>')
    expect(immortalFeedItem(item({ type: 'video', youtube: 'abc', text: 'A film' }))).toContain('<a href="https://www.youtube.com/watch?v=abc">A film</a>')
  })

  it('is one entry a day, newest first, each dated when its page went out', () => {
    const layout = { ...immortalEmptyLayout(), feature: 1 }
    const xml = immortalFeed('https://immortal.news', [
      { day: '2026-12-27', layout, items: { 1: item({ text: 'Later ]]> still' }) } },
      { day: '2026-12-26', layout, items: { 1: item({ text: 'Earlier' }) } },
    ])
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml.match(/<item>/g)).toHaveLength(2)
    expect(xml.indexOf('2026-12-27')).toBeLessThan(xml.indexOf('2026-12-26'))
    expect(xml).toContain('<title>Sunday, December 27, 2026</title>')
    expect(xml).toContain('<link>https://immortal.news/immortal/2026-12-27</link>')
    expect(xml).toContain('<pubDate>Sun, 27 Dec 2026 16:00:00 GMT</pubDate>')
    // Nothing on a page can close the block it is carried in.
    expect(xml).not.toContain('Later ]]> still')
  })
})
