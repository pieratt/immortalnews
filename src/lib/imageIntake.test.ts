import {
  shouldRunImageIntake,
  parseImageIntakeResponse,
  mergeImageIntake,
} from '@/lib/imageIntake'

describe('shouldRunImageIntake', () => {
  it('runs when attribution fields are missing', () => {
    expect(shouldRunImageIntake({ imageUrl: 'https://res.cloudinary.com/x/image/upload/wvrld/oldetech/abc' })).toBe(true)
  })

  it('skips when everything is already supplied', () => {
    expect(shouldRunImageIntake({
      imageUrl: 'https://res.cloudinary.com/x/image/upload/wvrld/oldetech/abc',
      authorName: 'Dorothea Lange',
      workTitle: 'Migrant Mother',
      workYear: '1936',
    })).toBe(false)
  })

  it('skips without an image', () => {
    expect(shouldRunImageIntake({ imageUrl: '' })).toBe(false)
  })
})

describe('parseImageIntakeResponse', () => {
  const good = JSON.stringify({
    authorName: 'Dorothea Lange',
    workTitle: 'Migrant Mother',
    workKind: 'photograph',
    workYear: '1936',
    citation: '',
    attribution: 'recognized',
  })

  it('accepts a clean recognition', () => {
    const fields = parseImageIntakeResponse(good)
    expect(fields).not.toBeNull()
    expect(fields!.authorName).toBe('Dorothea Lange')
    expect(fields!.workTitle).toBe('Migrant Mother')
    expect(fields!.workKind).toBe('photograph')
    expect(fields!.workYear).toBe('1936')
    expect(fields!.attribution).toBe('recognized')
  })

  it('extracts JSON wrapped in a code fence', () => {
    expect(parseImageIntakeResponse('```json\n' + good + '\n```')).not.toBeNull()
  })

  it('extracts JSON surrounded by web-search narration', () => {
    const narrated = `I searched for the image and confirmed it.\n${good}\nThat is my final answer.`
    expect(parseImageIntakeResponse(narrated)?.authorName).toBe('Dorothea Lange')
  })

  it('strips all attribution fields when no channel is claimed', () => {
    const fields = parseImageIntakeResponse(JSON.stringify({
      authorName: 'Someone Plausible',
      workTitle: 'A Guessed Title',
      workKind: 'painting',
      workYear: '1900',
      citation: '',
      attribution: '',
    }))
    expect(fields).not.toBeNull()
    expect(fields!.authorName).toBe('')
    expect(fields!.workTitle).toBe('')
    expect(fields!.workKind).toBe('')
    expect(fields!.workYear).toBe('')
    expect(fields!.attribution).toBe('')
  })

  it('drops a work without a creator', () => {
    const fields = parseImageIntakeResponse(JSON.stringify({
      authorName: '',
      workTitle: 'Orphan Title',
      workKind: 'painting',
      workYear: '1900',
      citation: '',
      attribution: 'recognized',
    }))
    expect(fields!.workTitle).toBe('')
    expect(fields!.workYear).toBe('')
    expect(fields!.attribution).toBe('')
  })

  it('rejects unknown kinds and impossible years, and URL citations', () => {
    const fields = parseImageIntakeResponse(JSON.stringify({
      authorName: 'Claude Monet',
      workTitle: 'Impression, Sunrise',
      workKind: 'daguerreotype',
      workYear: '9999',
      citation: 'https://example.com/monet',
      attribution: 'recognized',
    }))
    expect(fields!.workKind).toBe('')
    expect(fields!.workYear).toBe('')
    expect(fields!.citation).toBe('')
  })

  it('accepts the new visual kinds', () => {
    for (const kind of ['painting', 'photograph', 'sculpture', 'illustration']) {
      const fields = parseImageIntakeResponse(JSON.stringify({
        authorName: 'A Creator',
        workTitle: 'A Work',
        workKind: kind,
        workYear: '',
        citation: '',
        attribution: 'recognized',
      }))
      expect(fields!.workKind).toBe(kind)
    }
  })

  it('returns null on garbage', () => {
    expect(parseImageIntakeResponse('no json here')).toBeNull()
  })
})

describe('mergeImageIntake', () => {
  it('lets the poster\'s own fields win verbatim', () => {
    const merged = mergeImageIntake(
      { authorName: 'My Grandmother', workTitle: '', workKind: '', workYear: '', citation: '' },
      {
        authorName: 'Dorothea Lange',
        workTitle: 'Migrant Mother',
        workKind: 'photograph',
        workYear: '1936',
        citation: '',
        attribution: 'recognized',
      },
    )
    expect(merged.authorName).toBe('My Grandmother')
    expect(merged.workTitle).toBe('Migrant Mother')
    expect(merged.workYear).toBe('1936')
  })
})
