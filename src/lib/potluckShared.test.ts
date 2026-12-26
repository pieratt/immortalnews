import {
  isPotluckKind,
  potluckCards,
  potluckCleanText,
  potluckHeadline,
  potluckItemKey,
  potluckKindOf,
  potluckQuoteSplit,
  potluckRecipeKey,
  potluckShareUrl,
  potluckUrl,
  xComposeUrl,
  xPostIdFromUrl,
  type PotluckItem,
  type PotluckPostRow,
} from '@/lib/potluckShared'

function item(title: string, creator: string, quote = ''): PotluckItem {
  return { key: potluckItemKey(title, creator), title, creator, cover: null, link: null, quote }
}

function post(postId: string, handle: string, minute: number, items: PotluckItem[] | null): PotluckPostRow {
  return {
    postId,
    authorId: `id-${handle}`,
    handle,
    name: handle,
    avatar: null,
    text: 'words',
    postedAt: new Date(Date.UTC(2026, 0, 1, 12, minute)),
    items,
  }
}

describe('xPostIdFromUrl', () => {
  it('reads the id from an x.com or twitter.com address', () => {
    expect(xPostIdFromUrl('https://x.com/someone/status/2128310332846436589?s=20')).toBe('2128310332846436589')
    expect(xPostIdFromUrl('twitter.com/someone/statuses/12345678')).toBe('12345678')
  })

  it('turns down what is not a post', () => {
    expect(xPostIdFromUrl('https://x.com/someone')).toBeNull()
    expect(xPostIdFromUrl('https://example.com/someone/status/12345678')).toBeNull()
  })
})

describe('potluckItemKey', () => {
  it('is the same however the book is spelled', () => {
    expect(potluckItemKey('The Razor’s Edge', 'W. Somerset Maugham')).toBe(potluckItemKey('razors edge', 'Maugham'))
    expect(potluckItemKey('2666', 'Roberto Bolaño')).toBe(potluckItemKey('2666', 'bolano'))
  })

  it('keeps two books apart', () => {
    expect(potluckItemKey('The Crossing', 'Cormac McCarthy')).not.toBe(potluckItemKey('The Road', 'Cormac McCarthy'))
  })
})

describe('potluckCleanText', () => {
  it('drops the names at the front and decodes marks', () => {
    expect(potluckCleanText('@one @two East of Eden &amp; 2666')).toBe('East of Eden & 2666')
  })

  it('leaves a name in the middle alone', () => {
    expect(potluckCleanText('ask @one about it')).toBe('ask @one about it')
  })
})

describe('potluckHeadline', () => {
  it('is the opening sentence, capitalized', () => {
    expect(potluckHeadline('i desperately need a great book to read. anything captivating.\n\nmore'))
      .toBe('I desperately need a great book to read.')
  })

  it('cuts a long one short', () => {
    expect(potluckHeadline('a'.repeat(300)).length).toBeLessThanOrEqual(140)
  })
})

describe('potluckQuoteSplit', () => {
  it('finds the quote whatever its case or the curl of its marks', () => {
    expect(potluckQuoteSplit('try The Razor’s Edge now', "the razor's edge")).toEqual(['try ', 'The Razor’s Edge', ' now'])
  })

  it('is null when the text does not hold it', () => {
    expect(potluckQuoteSplit('nothing here', 'Piranesi')).toBeNull()
    expect(potluckQuoteSplit('nothing here', '  ')).toBeNull()
  })
})

describe('potluckCards', () => {
  const posts = [
    post('1', 'asker', 0, [item('Laurus', 'Eugene Vodolazkin')]),
    post('2', 'ann', 1, [item('Piranesi', 'Susanna Clarke'), item('East of Eden', 'John Steinbeck')]),
    post('3', 'bob', 2, [item('east of eden', 'Steinbeck')]),
    post('4', 'bob', 3, [item('East of Eden', 'John Steinbeck')]),
    post('5', 'cat', 4, null),
    post('6', 'dee', 5, []),
  ]

  it('puts everyone who named a book on its one card, most voices first', () => {
    const books = potluckCards(posts, [], { authorId: 'id-asker', handle: 'asker' })
    expect(books.map(book => book.title)).toEqual(['East of Eden', 'Laurus', 'Piranesi'])
    expect(books[0].replies.map(reply => reply.postId)).toEqual(['2', '3', '4'])
  })

  it('marks the asker’s own words and what has been read', () => {
    const books = potluckCards(posts, [potluckItemKey('Piranesi', 'Susanna Clarke')], { authorId: 'id-asker', handle: 'asker' })
    const laurus = books.find(book => book.title === 'Laurus')!
    const piranesi = books.find(book => book.title === 'Piranesi')!
    expect(laurus.replies[0].own).toBe(true)
    expect(piranesi.replies[0].own).toBe(false)
    expect(piranesi.read).toBe(true)
    expect(laurus.read).toBe(false)
  })
})

describe('kinds', () => {
  it('knows books and oatmeal, and reads anything else as books', () => {
    expect(isPotluckKind('oatmeal')).toBe(true)
    expect(isPotluckKind('albums')).toBe(false)
    expect(potluckKindOf('oatmeal')).toBe('oatmeal')
    expect(potluckKindOf('something old')).toBe('books')
  })
})

describe('links', () => {
  it('hands out the live address, except on a machine being worked on', () => {
    expect(potluckUrl('abc1234')).toBe('https://wvrld.com/potluck/abc1234')
    expect(potluckShareUrl('abc1234', { origin: 'https://www.wvrld.com', hostname: 'www.wvrld.com' })).toBe('https://wvrld.com/potluck/abc1234')
    expect(potluckShareUrl('abc1234', { origin: 'http://localhost:3000', hostname: 'localhost' })).toBe('http://localhost:3000/potluck/abc1234')
  })

  it('opens the composer with the words and the link', () => {
    const url = new URL(xComposeUrl('https://wvrld.com/potluck/abc1234', 'How do you make your oatmeal?'))
    expect(url.searchParams.get('text')).toBe('How do you make your oatmeal?')
    expect(url.searchParams.get('url')).toBe('https://wvrld.com/potluck/abc1234')
    expect(new URL(xComposeUrl('https://wvrld.com/potluck/x')).searchParams.has('text')).toBe(false)
  })
})

describe('recipes', () => {
  it('keeps each recipe on a card of its own, even when two are named alike', () => {
    const recipe = (postId: string, at: number): PotluckItem => ({ key: potluckRecipeKey(postId, at), title: 'Honey Oatmeal', creator: 'oats · honey', cover: null, link: null, quote: '' })
    const cards = potluckCards([post('1', 'ann', 0, [recipe('1', 0)]), post('2', 'bob', 1, [recipe('2', 0)])], [], null)
    expect(cards).toHaveLength(2)
  })
})
