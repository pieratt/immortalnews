import { oldeSourceFrom } from './oldeSourceFrom'

describe('oldeSourceFrom', () => {
  it('names a single attributed source', () => {
    expect(
      oldeSourceFrom({
        authorName: 'Ralph Waldo Emerson',
        authorSlug: 'ralph-waldo-emerson',
        workTitle: 'Self-Reliance',
        workSlug: 'self-reliance',
        workYear: 1841,
        pictureCount: 1,
      }),
    ).toEqual({
      kind: 'named',
      authorName: 'Ralph Waldo Emerson',
      authorSlug: 'ralph-waldo-emerson',
      workTitle: 'Self-Reliance',
      workSlug: 'self-reliance',
      workYear: 1841,
    })
  })

  it('summarizes an unattributed image gallery', () => {
    expect(oldeSourceFrom({ pictureCount: 4 })).toEqual({ kind: 'various' })
  })

  it('keeps a gallery attributed to one source', () => {
    expect(
      oldeSourceFrom({
        authorName: 'Dorothea Lange',
        authorSlug: 'dorothea-lange',
        workTitle: 'Migrant Mother',
        workSlug: 'migrant-mother',
        pictureCount: 3,
      }).kind,
    ).toBe('named')
  })

  it('stays quiet when a lone post has no source', () => {
    expect(oldeSourceFrom({ pictureCount: 1 })).toEqual({ kind: 'none' })
    expect(oldeSourceFrom({ pictureCount: 0 })).toEqual({ kind: 'none' })
  })
})
