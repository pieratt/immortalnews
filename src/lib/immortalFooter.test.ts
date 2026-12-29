import { immortalAddress, immortalFooterChanged, immortalFooterEmpty, immortalFooterOf, immortalLines, type ImmortalFooterEdits } from './immortalFooter'
import { immortalArtists, immortalCoverOf, immortalCovers, immortalPagePicture, immortalStillThere, immortalWall, immortalWreckOrder, immortalWrecks } from './immortalPortals'
import { immortalEmptyRecord, immortalRecordOf, withImmortalRecord } from './immortalShared'

const change = (edits: ImmortalFooterEdits, asked: unknown, id = 'new') => immortalFooterChanged(edits, asked, id)

describe("the editor's changes to the foot of the page", () => {
  const made = [{ key: 'a', text: 'A', href: 'https://a.com/' }, { key: 'b', text: 'B', href: null }]

  it('adds a line of words, a link, or words with a link behind them, at the head of the list', () => {
    let edits = change(immortalFooterEmpty(), { do: 'add', list: 'books', text: '  Only   words ', href: '' }, '1')!
    edits = change(edits, { do: 'add', list: 'books', text: '', href: 'www.example.com/shop/' }, '2')!
    edits = change(edits, { do: 'add', list: 'books', text: 'https://example.com/b', href: '' }, '3')!
    edits = change(edits, { do: 'add', list: 'books', text: 'Named', href: 'http://example.com' }, '4')!
    expect(immortalLines('books', made, edits).on.map(({ text, href, mine }) => [text, href, mine])).toEqual([
      ['Only words', null, true],
      ['example.com/shop', 'https://www.example.com/shop/', true],
      ['example.com/b', 'https://example.com/b', true],
      ['Named', 'http://example.com/', true],
      ['A', 'https://a.com/', false],
      ['B', null, false],
    ])
  })

  it('takes an @name among the people for their page on X', () => {
    const edits = change(immortalFooterEmpty(), { do: 'add', list: 'people', text: '@someone', href: '' })!
    expect(edits.added.people).toEqual([{ id: 'new', text: '@someone', href: 'https://x.com/someone' }])
  })

  it('refuses an empty line, a list there is not, and a link that is not an address', () => {
    const empty = immortalFooterEmpty()
    expect(change(empty, { do: 'add', list: 'books', text: ' ', href: '' })).toBeNull()
    expect(change(empty, { do: 'add', list: 'portals', text: 'x', href: '' })).toBeNull()
    expect(change(empty, { do: 'add', list: 'books', text: 'x', href: 'javascript:alert(1)' })).toBeNull()
    expect(change(empty, { do: 'nothing' })).toBeNull()
    expect(immortalAddress('data:text/html,x')).toBeNull()
    expect(immortalAddress('not an address')).toBeNull()
    expect(immortalAddress('example.com:8080/a')).toBe('https://example.com:8080/a')
  })

  it('takes off a line the page made and brings it back; one an editor wrote goes for good', () => {
    const off = change(immortalFooterEmpty(), { do: 'off', list: 'books', key: 'a' })!
    expect(immortalLines('books', made, off).on.map(line => line.key)).toEqual(['b'])
    expect(immortalLines('books', made, off).off.map(line => line.key)).toEqual(['a'])
    expect(immortalLines('books', made, change(off, { do: 'on', list: 'books', key: 'a' })!).on).toHaveLength(2)
    const mine = change(immortalFooterEmpty(), { do: 'add', list: 'meta', text: 'x', href: '' })!
    expect(change(mine, { do: 'off', list: 'meta', key: 'new' })).toEqual(immortalFooterEmpty())
  })

  it('is kept in the record with everything else, and read back clean', () => {
    const footer = change(change(immortalFooterEmpty(), { do: 'off', list: 'portals', key: 'bca' })!, { do: 'artist', artist: 'one' })!
    const read = immortalRecordOf(withImmortalRecord([], { ...immortalEmptyRecord(), footer }))
    expect(immortalFooterOf(read.footer)).toEqual(footer)
    expect(immortalFooterOf({ added: { books: [{ id: '1', text: 'x', href: 'javascript:1' }, 5] }, off: { books: 'a' } }).added.books)
      .toEqual([{ id: '1', text: 'x', href: null }])
    expect(immortalFooterOf(undefined)).toEqual(immortalFooterEmpty())
  })
})

describe('reading the other sites', () => {
  it("reads the covers out of Book Cover Archive's feed, in its order", () => {
    const item = (title: string, at: string) => `<item><title><![CDATA[${title}]]></title>
      <description><![CDATA[<img src="https://img/${at}.jpg" alt="x" />]]></description><link>https://bookcoverarchive.com/book/${at}</link></item>`
    const feed = `<rss><channel><title>No</title>${item('Lost &amp; Found', 'a')}${item('Two', 'b')}<item><title>No picture</title></item>${item('Three', 'c')}</channel></rss>`
    expect(immortalCovers(feed, 2)).toEqual([
      { title: 'Lost & Found', href: 'https://bookcoverarchive.com/book/a', image: 'https://img/a.jpg' },
      { title: 'Two', href: 'https://bookcoverarchive.com/book/b', image: 'https://img/b.jpg' },
    ])
    expect(immortalCovers('<html>down</html>', 2)).toEqual([])
  })

  it('has one cover for a day, and another each day until all have been', () => {
    const covers = Array.from({ length: 7 }, (_, nth) => ({ title: String(nth), href: `https://b/${nth}`, image: 'https://i' }))
    const days = Array.from({ length: 7 }, (_, nth) => `2026-12-${26 + nth}`).map((day, nth) => (nth > 5 ? '2027-01-01' : day))
    expect(new Set(days.map(day => immortalCoverOf(covers, day)?.title)).size).toBe(7)
    expect(immortalCoverOf(covers, days[2])).toEqual(immortalCoverOf(covers.slice().reverse(), days[2]))
    expect(immortalCoverOf([], days[0])).toBeNull()
  })

  it('reads the artists, the newest first, with what is featured of each', () => {
    const image = (id: string, w = 100, h = 200) => ({ id, file: `${id}.jpg`, w, h })
    const found = immortalArtists({ sources: [
      { id: 'old', name: 'Old', createdAt: '2026-01-01', images: [image('a'), image('b')], order: ['b', 'a'] },
      { id: 'new', name: 'New', createdAt: '2026-02-01', images: [image('c'), image('d', 300, 200)], featured: ['d', 'gone'] },
    ] }, 'https://blob/img')
    expect(found.map(artist => artist.id)).toEqual(['new', 'old'])
    expect(found[0].pictures).toEqual([{ src: 'https://blob/img/new/t/d.webp', ratio: 1.5 }])
    expect(found[1].pictures.map(picture => picture.src)).toEqual(['https://blob/img/old/t/b.webp', 'https://blob/img/old/t/a.webp'])
    expect(immortalArtists({ error: 'x' }, '')).toEqual([])
  })

  it('hangs pictures of any shape in two filled rows under a large one', () => {
    for (const ratio of [0.56, 0.8, 1, 1.78]) {
      const wall = immortalWall(Array.from({ length: 14 }, (_, at) => ({ src: String(at), ratio })))!
      expect(wall.rows).toHaveLength(2)
      for (const row of wall.rows) expect(row.ratio).toBeGreaterThanOrEqual(1.7)
    }
    expect(immortalWall([{ src: 'a', ratio: 1 }])).toEqual({ first: { src: 'a', ratio: 1 }, rows: [] })
    expect(immortalWall([])).toBeNull()
  })

  it('reads the links out of Daywreckers with their dates, each once, without its credits', () => {
    const page = `<marquee>Daywreckers</marquee><!-- <a href="https://hidden.com">x</a> -->
5/12/24
<ul>
  <li><a target=_blank href="https://one.com/">https://one.com/</a></li>
</ul>
01/2/2016
<ul><li><a target=_blank href="https://two.com/?a=1&amp;b=2">x</a></li><li><a href="https://one.com/">again</a></li></ul>
Submissions: <a href="http://twitter.com/pieratt">@pieratt</a>`
    expect(immortalWrecks(page)).toEqual([{ href: 'https://one.com/', day: '5/12/24' }, { href: 'https://two.com/?a=1&b=2', day: '01/2/2016' }])
  })

  it('draws them in one order all day and another the next', () => {
    const wrecks = Array.from({ length: 40 }, (_, at) => ({ href: `https://${at}.com/`, day: '' }))
    const one = immortalWreckOrder(wrecks, '2026-12-28')
    expect(immortalWreckOrder(wrecks, '2026-12-28')).toEqual(one)
    expect(immortalWreckOrder(wrecks, '2026-12-29').slice(0, 3)).not.toEqual(one.slice(0, 3))
    expect(new Set(one.map(wreck => wreck.href)).size).toBe(40)
  })

  it('finds the picture a page puts forward for itself', () => {
    expect(immortalPagePicture('<meta charset="x"><meta property="og:image" content="/a.jpg?b=1&amp;c=2">', 'https://a.com/x')).toBe('https://a.com/a.jpg?b=1&c=2')
    expect(immortalPagePicture("<meta content='https://b.com/i.png' name='twitter:image'/>", 'http://a.com/')).toBe('https://b.com/i.png')
    expect(immortalPagePicture('<meta property="og:image:width" content="600"><meta property="og:image" content="http://a.com/i.png">', 'http://a.com/')).toBeNull()
    expect(immortalPagePicture('<title>x</title>', 'https://a.com/')).toBeNull()
  })

  it('passes over a link that is gone, has moved to another site, or is up for sale', () => {
    expect(immortalStillThere('http://a.com/x', 'https://www.a.com/x', true, 'A')).toBe(true)
    expect(immortalStillThere('https://twitter.com/a', 'https://x.com/a', true, '')).toBe(true)
    expect(immortalStillThere('http://a.com/', 'https://casino.net/', true, 'Win')).toBe(false)
    expect(immortalStillThere('http://a.com/', 'http://a.com/', false, 'A')).toBe(false)
    expect(immortalStillThere('http://a.com/', 'http://a.com/', true, 'a.com is for sale: buy this domain')).toBe(false)
  })
})
