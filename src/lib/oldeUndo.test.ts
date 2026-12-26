import { oldeEmbedLink, oldeImageLink } from './oldeLinks'
import { parseOldeUndoPayload, snapshotOldeQuote } from './oldeUndo'

const pic = 'https://res.cloudinary.com/demo/image/upload/a'
const extra = 'https://res.cloudinary.com/demo/image/upload/b'
const video = 'https://www.youtube.com/watch?v=abcdefghijk'

describe('snapshotOldeQuote', () => {
  it('copies the stored fields', () => {
    const snap = snapshotOldeQuote({
      id: 12,
      userId: 'user-1',
      userProfileId: 3,
      text: 'hello',
      comment: 'note',
      imageUrl: pic,
      links: [oldeImageLink(extra)],
      kind: null,
      pictureLayout: 'square',
      citation: null,
      authorId: 8,
      workId: 9,
      work: { imageUrl: pic },
      replyToId: null,
      visibility: 'private',
      queueFrom: 'dienew',
      createdAt: '2026-09-11T12:00:00.000Z',
    })
    expect(snap.id).toBe(12)
    expect(snap.imageUrl).toBe(pic)
    expect(snap.pictureLayout).toBe('square')
    expect(snap.queueFrom).toBe('dienew')
    expect(snap.workImageUrl).toBe(pic)
  })

  it('applies a live gallery so undo can restore a video above pictures', () => {
    const snap = snapshotOldeQuote(
      {
        id: 1,
        userId: 'user-1',
        userProfileId: 3,
        text: '',
        imageUrl: pic,
        links: [oldeImageLink(extra), oldeEmbedLink(video)],
        visibility: 'public',
        createdAt: new Date('2026-09-11T12:00:00.000Z'),
      },
      [
        { type: 'embed', url: video },
        { type: 'image', url: pic },
        { type: 'image', url: extra },
      ],
    )
    expect(snap.imageUrl).toBe(pic)
    expect(
      Array.isArray(snap.links) && snap.links.map(link => (link as { url: string }).url),
    ).toEqual([video, pic, extra])
  })
})

describe('parseOldeUndoPayload', () => {
  it('keeps well-formed snapshots', () => {
    const quotes = parseOldeUndoPayload({
      quotes: [
        {
          id: 12,
          userId: 'user-1',
          userProfileId: 3,
          text: 'hello',
          comment: null,
          imageUrl: pic,
          links: [],
          kind: null,
          pictureLayout: null,
          citation: null,
          authorId: null,
          workId: null,
          workImageUrl: null,
          replyToId: null,
          visibility: 'private',
          queueFrom: 'dienew',
          createdAt: '2026-09-11T12:00:00.000Z',
        },
      ],
    })
    expect(quotes).toHaveLength(1)
    expect(quotes?.[0].id).toBe(12)
    expect(quotes?.[0].visibility).toBe('private')
  })

  it('drops junk', () => {
    expect(parseOldeUndoPayload(null)).toBeNull()
    expect(parseOldeUndoPayload({ quotes: [] })).toBeNull()
    expect(parseOldeUndoPayload({ quotes: [{ id: 1 }] })).toBeNull()
  })
})
