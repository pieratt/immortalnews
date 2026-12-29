import { immortalInstagramPage, immortalInstagramSaid, immortalOpening, immortalTumblrBy } from './immortalBylines'

describe('who posted a thing elsewhere', () => {
  it('reads an Instagram account and its words from the title and the description', () => {
    expect(immortalInstagramSaid(
      'Paul Sahre on Instagram: "Cover design, "Void""',
      '1,240 likes, 6 comments - psahre on October 22, 2025: "Cover design, "Void"".',
    )).toEqual({ handle: 'psahre', name: 'Paul Sahre', text: 'Cover design, "Void"' })
    expect(immortalInstagramSaid('Zak Jensen on Instagram', '314 likes, 2 comments - zakjensen on May 11, 2019'))
      .toEqual({ handle: 'zakjensen', name: 'Zak Jensen', text: '' })
    expect(immortalInstagramSaid('Re-Up Inc. (@thereupinc) • Instagram photo', '16K likes, 4 comments - thereupinc on July 2, 2018: "⚽️".'))
      .toEqual({ handle: 'thereupinc', name: 'Re-Up Inc.', text: '⚽️' })
    expect(immortalInstagramSaid('斉藤 和 on Instagram: "天翔る。"', '「天翔る。」 - 2026年6月12日、「いいね！」437件、コメント3件 - kazu.saitou.3'))
      .toEqual({ handle: 'kazu.saitou.3', name: '斉藤 和', text: '天翔る。' })
    expect(immortalInstagramSaid('outlier', null)).toEqual({ handle: '', name: '', text: '' })
  })

  it('reads them off the page, and takes nothing from a wall', () => {
    const page = '<meta property="og:title" content="&#064;a.b on Instagram: &quot;Two\nlines&quot;" /><meta property="og:description" content="3 likes, 0 comments - a.b on May 1, 2026: &quot;Two\nlines&quot;. " />'
    expect(immortalInstagramPage(page)).toEqual({ handle: 'a.b', name: 'a.b', text: 'Two\nlines' })
    expect(immortalInstagramPage('<title>Login • Instagram</title>')).toBeNull()
  })

  it('gives the beginning of a long piece of writing, cut between words', () => {
    expect(immortalOpening('Short.\n.\n.\n\nTwo')).toBe('Short.\nTwo')
    const cut = immortalOpening('word, '.repeat(80))
    expect(cut.endsWith('word…')).toBe(true)
    expect(Array.from(cut).length).toBeLessThanOrEqual(181)
    expect(Array.from(immortalOpening('天'.repeat(400)))).toHaveLength(181)
  })

  it("knows Ben's Tumblrs, and anyone's", () => {
    expect(immortalTumblrBy('https://gimmickbook.com/post/1/x')).toMatchObject({ handle: 'gimmickbook', name: 'Gimmick Book' })
    expect(immortalTumblrBy('https://deadbookstore.tumblr.com/post/1')?.handle).toBe('deadbookstore')
    expect(immortalTumblrBy('https://64.media.tumblr.com/a.jpg')).toBeNull()
    expect(immortalTumblrBy('')).toBeNull()
  })
})
