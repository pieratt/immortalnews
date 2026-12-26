import {
  ARCHIVE_BOTS,
  archiveGridSize,
  archiveHighlight,
  archiveImageUrl,
  archiveInstagramUrl,
  archivePsychoScore,
  archiveTweetUrl,
  nextArchiveSlot,
  pasteArchiveGrid,
  pasteArchiveNote,
} from './archiveBot'

describe('ARCHIVE_BOTS', () => {
  it('couples dienew to punk / nigo / wintour and muir to Durant', () => {
    expect(ARCHIVE_BOTS.map(bot => [bot.handle, bot.name, ...bot.keys])).toEqual([
      ['followsophia', 'Soul', 'jung', 'leguin', 'weil'],
      ['drstrangeloop', 'Mind', 'hofstadter', 'durant', 'muir'],
      ['dienew', 'Aesthetics', 'punk', 'nigo', 'wintour'],
    ])
  })
})

describe('nextArchiveSlot', () => {
  it('seeds words, image, video then a multi-image grid every fifth post', () => {
    expect(nextArchiveSlot(0, 0)).toBe('words')
    expect(nextArchiveSlot(1, 0)).toBe('images')
    expect(nextArchiveSlot(2, 1)).toBe('video')
    expect(nextArchiveSlot(4, 1)).toBe('grid')
    expect(nextArchiveSlot(9, 2)).toBe('grid')
  })
})

describe('archivePsychoScore', () => {
  it('takes the max of the coupled keys', () => {
    const data = {
      classification: { psycho: { jung: 0.4, leguin: 0.9, weil: 0.2 } },
    }
    expect(archivePsychoScore(data, ['jung', 'leguin', 'weil'])).toBe(0.9)
    expect(archivePsychoScore(data, ['hofstadter', 'durant', 'muir'])).toBe(0)
  })
})

describe('pasteArchiveNote', () => {
  it('pastes a Kindle highlight the way a person would', () => {
    const note = pasteArchiveNote(
      {
        url: 'kindle://https%3A%2F%2Fwww.amazon.com%2Fdp%2FB01#hl-1',
        title: 'The Left Hand of Darkness',
        classificationData: {
          feedItem: {
            isHighlight: true,
            fullText: 'The only thing that makes life possible is permanent, intolerable uncertainty: not knowing what comes next.',
            author: 'Ursula K. Le Guin',
            title: 'The Left Hand of Darkness',
          },
        },
      },
      'words',
    )
    expect(note).toContain('permanent, intolerable uncertainty')
    expect(note).toContain('Ursula K. Le Guin')
    expect(note).not.toContain('kindle://')
  })

  it('pastes a YouTube URL as the whole note', () => {
    expect(
      pasteArchiveNote(
        { url: 'https://www.youtube.com/watch?v=abc123', classificationData: {} },
        'video',
      ),
    ).toBe('https://www.youtube.com/watch?v=abc123')
  })

  it('pastes a tweet status URL as the whole note', () => {
    expect(
      pasteArchiveNote(
        { url: 'https://x.com/jack/status/20', source: 'twitter', classificationData: {} },
        'tweets',
      ),
    ).toBe('https://x.com/jack/status/20')
  })

  it('skips twitter profile pages that are not a status', () => {
    expect(archiveTweetUrl({ url: 'https://x.com/jack', source: 'twitter' })).toBe('')
    expect(archiveTweetUrl({ url: 'https://x.com/jack/status/20', source: 'twitter' })).toBe(
      'https://x.com/jack/status/20',
    )
  })

  it('pastes an Instagram permalink as the whole note', () => {
    expect(
      pasteArchiveNote(
        { url: 'https://www.instagram.com/p/abc123/', source: 'instagram', classificationData: {} },
        'instagram',
      ),
    ).toBe('https://www.instagram.com/p/abc123/')
    expect(archiveInstagramUrl({ url: 'https://scontent.cdninstagram.com/v/t51/x.jpg', source: 'instagram' })).toBe('')
  })

  it('pastes an image URL plus its page', () => {
    const note = pasteArchiveNote(
      {
        url: 'https://gimmickbook.com/post/1',
        image1: 'https://64.media.tumblr.com/abc/tumblr_x_640.png',
        classificationData: {
          feedItem: { thumbnail: 'https://64.media.tumblr.com/abc/tumblr_x_640.png' },
        },
      },
      'images',
    )
    expect(note).toContain('https://64.media.tumblr.com/abc/tumblr_x_640.png')
    expect(note).toContain('https://gimmickbook.com/post/1')
  })
})

describe('pasteArchiveGrid', () => {
  it('joins several picture URLs', () => {
    const note = pasteArchiveGrid([
      { image1: 'https://example.com/a.jpg' },
      { image1: 'https://example.com/b.png' },
      { image1: 'https://example.com/c.webp' },
    ])
    expect(note?.split('\n')).toEqual([
      'https://example.com/a.jpg',
      'https://example.com/b.png',
      'https://example.com/c.webp',
    ])
  })

  it('caps a pile at the requested size', () => {
    const rows = [5, 6, 7, 8, 9].map(n => ({ image1: `https://example.com/${n}.jpg` }))
    expect(pasteArchiveGrid(rows, 5)?.split('\n')).toHaveLength(5)
    expect(archiveGridSize(3)).toBe(5)
    expect(archiveGridSize(8)).toBe(8)
    expect(archiveGridSize(99)).toBe(8)
  })
})

describe('archiveImageUrl', () => {
  it('skips data: thumbs in favor of a real http image', () => {
    expect(
      archiveImageUrl({
        image1: 'https://scontent-bos5-1.cdninstagram.com/v/t51/x.jpg',
        classificationData: { feedItem: { thumbnail: 'data:image/jpeg;base64,xxx' } },
      }),
    ).toBe('https://scontent-bos5-1.cdninstagram.com/v/t51/x.jpg')
  })
})

describe('archiveHighlight', () => {
  it('rejects tiny captions', () => {
    expect(
      archiveHighlight({
        classificationData: { feedItem: { isHighlight: true, fullText: 'too short' } },
      }),
    ).toBeNull()
  })

  it('rejects tweet-length captions that are not Kindle highlights', () => {
    expect(
      archiveHighlight({
        source: 'twitter',
        classificationData: {
          feedItem: {
            fullText: 'wowow this is one of the coolest lil apps i’ve seen in a long time give it ur ENS name',
          },
        },
      }),
    ).toBeNull()
  })
})
