import {
  shouldRunQuoteIntake,
  parseQuoteIntakeResponse,
  mergeQuoteIntake,
  splitOldeStatedAttribution,
  applyOldeStatedAttribution,
  looksLikeQuotedPassage,
  fileMediaAnchoredProse,
} from '@/lib/quoteIntake'

describe('splitOldeStatedAttribution', () => {
  it('peels a trailing em-dash author and work, even with hyphens in the passage', () => {
    const note = [
      'In both life and art the cultures of the Far East appreciate nothing more highly than spontaneity or naturalness (tzu-jan). This is the unmistakable tone of sincerity marking the action which is not studied and contrived.',
      '',
      '— Alan W. Watts, The Way of Zen',
    ].join('\n')
    const stated = splitOldeStatedAttribution(note)
    expect(stated?.authorName).toBe('Alan W. Watts')
    expect(stated?.workTitle).toBe('The Way of Zen')
    expect(stated?.text).toContain('tzu-jan')
    expect(stated?.text).not.toContain('Alan W. Watts')
  })

  it('peels a same-paragraph em-dash attribution', () => {
    const stated = splitOldeStatedAttribution(
      'How we spend our days is, of course, how we spend our lives. — Annie Dillard, The Writing Life (1989)',
    )
    expect(stated).toMatchObject({
      text: 'How we spend our days is, of course, how we spend our lives.',
      authorName: 'Annie Dillard',
      workTitle: 'The Writing Life',
      workYear: '1989',
    })
  })

  it('peels an ASCII " - Author Last" tail', () => {
    const stated = splitOldeStatedAttribution(
      'Be yourself; everyone else is already taken. - Oscar Wilde',
    )
    expect(stated?.authorName).toBe('Oscar Wilde')
    expect(stated?.text).toBe('Be yourself; everyone else is already taken.')
  })

  it('peels a Goodreads horizontal-bar attribution', () => {
    const stated = splitOldeStatedAttribution(
      '"Give me one free miracle." ― Rupert Sheldrake, The Science Delusion',
    )
    expect(stated).toMatchObject({
      text: '"Give me one free miracle."',
      authorName: 'Rupert Sheldrake',
      workTitle: 'The Science Delusion',
    })
  })

  it('does not treat a mid-sentence em dash as attribution', () => {
    const note =
      'The most promising words ever written on the maps of human knowledge are terra incognita—unknown territory.'
    expect(splitOldeStatedAttribution(note)).toBeNull()
  })

  it('peels coauthors joined with "and"', () => {
    const note = [
      'Once warmed, RNA will produce a billion copies in one hour.',
      '',
      '— Kevin Kelly and Andreas Lloyd, Bootstrapping Complexity',
    ].join('\n')
    const stated = splitOldeStatedAttribution(note)
    expect(stated?.authorName).toBe('Kevin Kelly and Andreas Lloyd')
    expect(stated?.workTitle).toBe('Bootstrapping Complexity')
    expect(stated?.text).toContain('billion copies')
    expect(stated?.text).not.toContain('Kevin Kelly')
  })
})

describe('applyOldeStatedAttribution', () => {
  it('fills blank fields and peels the tail without overwriting a stated author', () => {
    const posted = applyOldeStatedAttribution({
      text: 'Exuberance is beauty. — William Blake, The Marriage of Heaven and Hell',
      authorName: 'Blake',
      workTitle: '',
      workYear: '',
    })
    expect(posted.text).toBe('Exuberance is beauty.')
    expect(posted.authorName).toBe('Blake')
    expect(posted.workTitle).toBe('The Marriage of Heaven and Hell')
  })
})

describe('looksLikeQuotedPassage', () => {
  it('recognizes an opening-quoted long passage', () => {
    expect(looksLikeQuotedPassage(
      `"It's almost as if science said, "Give me one free miracle, and from there the entire thing will proceed with a seamless, causal explanation."'17 The one free miracle was the sudden appearance of all the matter and energy in the universe." ― Rupert Sheldrake, The Science Delusion`,
    )).toBe(true)
  })

  it('rejects a short caption and unmarked leftover', () => {
    expect(looksLikeQuotedPassage('love this whole thread')).toBe(false)
    expect(looksLikeQuotedPassage('"wow"')).toBe(false)
  })
})

describe('fileMediaAnchoredProse', () => {
  const quote = `"Give me one free miracle, and from there the entire thing will proceed with a seamless, causal explanation." ― Rupert Sheldrake`

  it('keeps a quotation as the passage when intake dumps it into comment', () => {
    expect(fileMediaAnchoredProse(quote, { text: '', comment: quote })).toEqual({
      text: quote,
      comment: '',
    })
  })

  it('files an unmarked leftover as the remark', () => {
    expect(fileMediaAnchoredProse('love this whole thread', null)).toEqual({
      text: '',
      comment: 'love this whole thread',
    })
  })

  it('prefers intake\'s split passage', () => {
    expect(fileMediaAnchoredProse(
      `${quote} been thinking about this`,
      { text: '"Give me one free miracle, and from there the entire thing will proceed with a seamless, causal explanation."', comment: 'been thinking about this' },
    )).toEqual({
      text: '"Give me one free miracle, and from there the entire thing will proceed with a seamless, causal explanation."',
      comment: 'been thinking about this',
    })
  })
})

describe('shouldRunQuoteIntake', () => {
  it('runs when attribution fields are missing', () => {
    expect(shouldRunQuoteIntake({ text: 'A long enough passage of words.' })).toBe(true)
  })

  it('runs when text carries inline attribution even with fields filled', () => {
    expect(shouldRunQuoteIntake({
      text: 'Exuberance is beauty. — William Blake',
      authorName: 'William Blake',
      workTitle: 'The Marriage of Heaven and Hell',
      workYear: '1793',
    })).toBe(true)
  })

  it('skips when everything is already supplied and text is clean', () => {
    expect(shouldRunQuoteIntake({
      text: 'Exuberance is beauty.',
      authorName: 'William Blake',
      workTitle: 'The Marriage of Heaven and Hell',
      workYear: '1793',
    })).toBe(false)
  })

  it('skips trivially short notes', () => {
    expect(shouldRunQuoteIntake({ text: 'hi there' })).toBe(false)
  })
})

describe('parseQuoteIntakeResponse', () => {
  const note = '“How we spend our days is, of course, how we spend our lives.” — Annie Dillard, The Writing Life'
  const good = JSON.stringify({
    text: 'How we spend our days is, of course, how we spend our lives.',
    authorName: 'Annie Dillard',
    workTitle: 'The Writing Life',
    workKind: 'book',
    workYear: '1989',
    citation: '',
    attribution: 'stated',
  })

  it('accepts a clean split with stated attribution', () => {
    const fields = parseQuoteIntakeResponse(good, note)
    expect(fields).not.toBeNull()
    expect(fields!.text).toBe('How we spend our days is, of course, how we spend our lives.')
    expect(fields!.authorName).toBe('Annie Dillard')
    expect(fields!.workYear).toBe('1989')
    expect(fields!.attribution).toBe('stated')
  })

  it('keeps BC years instead of dropping them', () => {
    const plato = 'The unexamined life is not worth living.'
    const fields = parseQuoteIntakeResponse(JSON.stringify({
      text: plato,
      comment: '',
      authorName: 'Plato',
      workTitle: 'Apology',
      workKind: 'book',
      workYear: '399 BC',
      citation: '',
      attribution: 'recognized',
    }), plato)
    expect(fields?.workYear).toBe('399 BC')
  })

  it('extracts JSON wrapped in a code fence', () => {
    expect(parseQuoteIntakeResponse('```json\n' + good + '\n```', note)).not.toBeNull()
  })

  it('extracts JSON surrounded by web-search narration', () => {
    const noisy = 'Let me verify this attribution.\nSearched the web.\n' + good + '\nDone.'
    const fields = parseQuoteIntakeResponse(noisy, note)
    expect(fields?.authorName).toBe('Annie Dillard')
  })

  it('rejects a response that rewrote the passage', () => {
    const rewritten = JSON.stringify({
      text: 'How we spend our days is how we spend our lives.',
      authorName: 'Annie Dillard',
      workTitle: '',
      workKind: '',
      workYear: '',
      citation: '',
      attribution: 'stated',
    })
    expect(parseQuoteIntakeResponse(rewritten, note)).toBeNull()
  })

  it('drops attribution fields when no attribution channel is claimed', () => {
    const sneaky = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      authorName: 'Somebody Plausible',
      workTitle: 'A Made-Up Book',
      workKind: 'book',
      workYear: '1990',
      citation: '',
      attribution: '',
    })
    const fields = parseQuoteIntakeResponse(sneaky, note)
    expect(fields?.authorName).toBe('')
    expect(fields?.workTitle).toBe('')
    expect(fields?.workYear).toBe('')
  })

  it('keeps an author the poster wrote in the note even if the model forgot the tag', () => {
    const forgetful = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      authorName: 'Annie Dillard',
      workTitle: 'The Writing Life',
      workKind: 'book',
      workYear: '1989',
      citation: '',
      attribution: '',
    })
    const fields = parseQuoteIntakeResponse(forgetful, note)
    expect(fields?.authorName).toBe('Annie Dillard')
    expect(fields?.workTitle).toBe('The Writing Life')
    expect(fields?.attribution).toBe('stated')
  })

  it('drops work and year when there is no author', () => {
    const orphan = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      authorName: '',
      workTitle: 'The Writing Life',
      workKind: 'book',
      workYear: '1989',
      citation: '',
      attribution: 'recognized',
    })
    const fields = parseQuoteIntakeResponse(orphan, note)
    expect(fields?.workTitle).toBe('')
    expect(fields?.workYear).toBe('')
    expect(fields?.attribution).toBe('')
  })

  it('rejects invalid kinds, absurd years, and URL citations', () => {
    const messy = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      authorName: 'Annie Dillard',
      workTitle: 'The Writing Life',
      workKind: 'podcast',
      workYear: '99999',
      citation: 'https://example.com/quote',
      attribution: 'recognized',
    })
    const fields = parseQuoteIntakeResponse(messy, note)
    expect(fields?.workKind).toBe('')
    expect(fields?.workYear).toBe('')
    expect(fields?.citation).toBe('')
  })

  it('accepts a remark split from the note, checked piecewise across " / "', () => {
    const chatty =
      'been thinking about this all week: “How we spend our days is, of course, how we spend our lives.” — Annie Dillard. it reframes everything'
    const split = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      comment: 'been thinking about this all week / it reframes everything',
      authorName: 'Annie Dillard',
      workTitle: '',
      workKind: '',
      workYear: '',
      citation: '',
      attribution: 'stated',
    })
    const fields = parseQuoteIntakeResponse(split, chatty)
    expect(fields?.comment).toBe('been thinking about this all week / it reframes everything')
  })

  it('drops a remark the model wrote itself, keeping the rest', () => {
    const invented = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      comment: 'a profound meditation on time',
      authorName: 'Annie Dillard',
      workTitle: 'The Writing Life',
      workKind: 'book',
      workYear: '1989',
      citation: '',
      attribution: 'stated',
    })
    const fields = parseQuoteIntakeResponse(invented, note)
    expect(fields).not.toBeNull()
    expect(fields?.comment).toBe('')
    expect(fields?.authorName).toBe('Annie Dillard')
  })

  it('drops a remark that merely repeats the passage', () => {
    const echo = JSON.stringify({
      text: 'How we spend our days is, of course, how we spend our lives.',
      comment: '“How we spend our days is, of course, how we spend our lives.”',
      authorName: '',
      workTitle: '',
      workKind: '',
      workYear: '',
      citation: '',
      attribution: '',
    })
    expect(parseQuoteIntakeResponse(echo, note)?.comment).toBe('')
  })

  it('tolerates smart-quote and dash typography differences in containment', () => {
    const straight = JSON.stringify({
      text: '"How we spend our days is, of course, how we spend our lives."',
      authorName: '',
      workTitle: '',
      workKind: '',
      workYear: '',
      citation: '',
      attribution: '',
    })
    expect(parseQuoteIntakeResponse(straight, note)).not.toBeNull()
  })

  it('rejects empty text without the media-anchored escape hatch', () => {
    const allRemark = JSON.stringify({
      text: '',
      comment: 'love this whole thread',
      authorName: '', workTitle: '', workKind: '', workYear: '', citation: '', attribution: '',
    })
    expect(parseQuoteIntakeResponse(allRemark, 'love this whole thread')).toBeNull()
  })

  it('accepts a comment-only result when media-anchored', () => {
    const allRemark = JSON.stringify({
      text: '',
      comment: 'love this whole thread',
      authorName: '', workTitle: '', workKind: '', workYear: '', citation: '', attribution: '',
    })
    const fields = parseQuoteIntakeResponse(allRemark, 'love this whole thread', {
      allowEmptyText: true,
    })
    expect(fields).not.toBeNull()
    expect(fields!.text).toBe('')
    expect(fields!.comment).toBe('love this whole thread')
  })

  it('recovers a quotation dumped into comment on media-anchored intake', () => {
    const note = `"It's almost as if science said, "Give me one free miracle, and from there the entire thing will proceed with a seamless, causal explanation." The one free miracle was the sudden appearance of all the matter and energy in the universe." ― Rupert Sheldrake, The Science Delusion`
    const dumped = JSON.stringify({
      text: '',
      comment: note,
      authorName: '', workTitle: '', workKind: '', workYear: '', citation: '', attribution: '',
    })
    const fields = parseQuoteIntakeResponse(dumped, note, { allowEmptyText: true })
    expect(fields?.text).toBe(note)
    expect(fields?.comment).toBe('')
  })

  it('zeroes attribution on a comment-only result — nothing to attribute', () => {
    const sneaky = JSON.stringify({
      text: '',
      comment: 'reading Dillard again',
      authorName: 'Annie Dillard', workTitle: 'The Writing Life',
      workKind: 'book', workYear: '1989', citation: '', attribution: 'recognized',
    })
    const fields = parseQuoteIntakeResponse(sneaky, 'reading Dillard again', {
      allowEmptyText: true,
    })
    expect(fields).not.toBeNull()
    expect(fields!.authorName).toBe('')
    expect(fields!.workTitle).toBe('')
    expect(fields!.attribution).toBe('')
  })

  it('rejects a media-anchored result with neither text nor a valid comment', () => {
    const empty = JSON.stringify({
      text: '',
      comment: 'words that are not in the note at all',
      authorName: '', workTitle: '', workKind: '', workYear: '', citation: '', attribution: '',
    })
    expect(parseQuoteIntakeResponse(empty, 'sdfsdf hello', { allowEmptyText: true })).toBeNull()
  })
})

describe('mergeQuoteIntake', () => {
  it('lets poster fields win and intake fill the blanks', () => {
    const merged = mergeQuoteIntake(
      {
        text: 'raw note — somebody',
        authorName: 'My Stated Author',
        workTitle: '',
        workKind: '',
        workYear: '',
        citation: 'p. 40',
      },
      {
        text: 'raw note',
        authorName: 'Researched Author',
        workTitle: 'Researched Work',
        workKind: 'book',
        workYear: '1970',
        citation: 'closing lines',
        attribution: 'recognized',
      },
    )
    expect(merged.text).toBe('raw note')
    expect(merged.authorName).toBe('My Stated Author')
    expect(merged.workTitle).toBe('Researched Work')
    expect(merged.workYear).toBe('1970')
    expect(merged.citation).toBe('p. 40')
  })
})
