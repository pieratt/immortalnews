import { descriptionFromMakerNote, POSTCARD_DESCRIPTION_MAX, titleFromMakerNote } from '@/lib/artifacts'
import { wantsPostcardKenBurns } from '@/lib/postcardDocument'
import {
  confinePostcardBackgroundPrompt,
  postcardBackgroundImageAsk,
  postcardEditorStateFromObject,
  postcardIntentBackgroundLine,
} from '@/lib/postcardEditor'
import { extractPostcardThemeFromIntent } from '@/lib/postcardTheme'
import {
  parsePostcardIntakeResponse,
  serializePostcardIntake,
  shouldRunPostcardIntake,
  type PostcardIntakeFields,
} from '@/lib/postcardIntake'

const emptyFields = (): PostcardIntakeFields => ({
  title: '',
  description: '',
  background: '',
  motion: '',
  textColor: '',
  titleColor: '',
  cardColor: '',
  buttonColor: '',
})

describe('shouldRunPostcardIntake', () => {
  it('runs on chaotic prose with links', () => {
    expect(shouldRunPostcardIntake(
      'ok weird plant stuff I keep thinking about, make it forest green\nhttps://a.com https://b.com',
    )).toBe(true)
  })

  it('skips empty and bare link dumps', () => {
    expect(shouldRunPostcardIntake('')).toBe(false)
    expect(shouldRunPostcardIntake('https://a.com\nhttps://b.com')).toBe(false)
  })

  it('skips trivially short notes — the regex title heuristic handles those', () => {
    expect(shouldRunPostcardIntake('cool links https://a.com')).toBe(false)
  })

  it('skips already-structured editor intents', () => {
    expect(shouldRunPostcardIntake(
      'title: Green Thoughts\n\ndescription: plant stuff\n\nhttps://a.com',
    )).toBe(false)
    expect(shouldRunPostcardIntake(
      'textColor: #ffffff\n\nhttps://a.com plus some extra prose here',
    )).toBe(false)
  })
})

describe('parsePostcardIntakeResponse', () => {
  it('parses plain and fenced JSON', () => {
    const json = JSON.stringify({ ...emptyFields(), title: 'Green Thoughts' })
    expect(parsePostcardIntakeResponse(json)?.title).toBe('Green Thoughts')
    expect(parsePostcardIntakeResponse('```json\n' + json + '\n```')?.title).toBe('Green Thoughts')
  })

  it('rejects junk', () => {
    expect(parsePostcardIntakeResponse('not json at all')).toBeNull()
    expect(parsePostcardIntakeResponse('[1,2]')).toBeNull()
  })

  it('drops non-hex colors and strips URLs from prose fields', () => {
    const parsed = parsePostcardIntakeResponse(JSON.stringify({
      ...emptyFields(),
      title: 'Check https://sneaky.com this out',
      textColor: 'forest green',
      cardColor: '#1a1612',
    }))
    expect(parsed?.title).toBe('Check this out')
    expect(parsed?.textColor).toBe('')
    expect(parsed?.cardColor).toBe('#1a1612')
  })

  it('keeps only motion the animation pipeline recognizes', () => {
    const good = parsePostcardIntakeResponse(JSON.stringify({
      ...emptyFields(), motion: 'slow ken burns',
    }))
    expect(good?.motion).toBe('slow ken burns')
    const bad = parsePostcardIntakeResponse(JSON.stringify({
      ...emptyFields(), motion: 'make it sparkle',
    }))
    expect(bad?.motion).toBe('')
  })

  it('clamps overlong titles and descriptions at word boundaries', () => {
    const parsed = parsePostcardIntakeResponse(JSON.stringify({
      ...emptyFields(),
      title: 'word '.repeat(40),
      description: 'note '.repeat(300),
    }))
    expect(parsed!.title.length).toBeLessThanOrEqual(80)
    expect(parsed!.description.length).toBeLessThanOrEqual(POSTCARD_DESCRIPTION_MAX)
    expect(parsed!.title.endsWith('word')).toBe(true)
  })
})

describe('serializePostcardIntake', () => {
  const raw = [
    'ok here are the plant links, weird plant intelligence stuff, forest green page fading to black,',
    'glowing mushroom cover, slow ken burns. call it Green Thoughts',
    'https://example.com/one https://example.com/two',
    'https://res.cloudinary.com/demo/image/upload/cover.jpg',
  ].join('\n')

  const fields: PostcardIntakeFields = {
    title: 'Green Thoughts',
    description: 'weird plant intelligence stuff',
    background: 'a glowing mushroom macro shot',
    motion: 'slow ken burns',
    textColor: '',
    titleColor: '#f5d76e',
    cardColor: '#1d3b2a',
    buttonColor: '#e94f37',
  }

  const intent = serializePostcardIntake(fields, raw)

  it('preserves every URL from the raw note verbatim', () => {
    expect(intent).toContain('https://example.com/one')
    expect(intent).toContain('https://example.com/two')
    expect(intent).toContain('https://res.cloudinary.com/demo/image/upload/cover.jpg')
  })

  it('round-trips the title through the existing extractor', () => {
    expect(titleFromMakerNote(intent)).toBe('Green Thoughts')
  })

  it('round-trips the description without leaking colors or art direction', () => {
    const description = descriptionFromMakerNote(intent, 'Green Thoughts')
    expect(description).toBe('weird plant intelligence stuff')
    expect(description).not.toMatch(/#|mushroom|ken burns/i)
  })

  it('round-trips the theme through the existing extractor', () => {
    const theme = extractPostcardThemeFromIntent(intent)
    expect(theme.titleColor).toBe('#f5d76e')
    expect(theme.cardColor).toBe('#1d3b2a')
    expect(theme.buttonColor).toBe('#e94f37')
    expect(theme.textColor).toBe('')
  })

  it('keeps motion detectable and riding the background line', () => {
    expect(wantsPostcardKenBurns(intent)).toBe(true)
    expect(intent).toContain('background: a glowing mushroom macro shot — slow ken burns')
  })

  it('round-trips into the editor fields', () => {
    const state = postcardEditorStateFromObject({ prompt: intent })
    expect(state.title).toBe('Green Thoughts')
    expect(state.comment).toBe('weird plant intelligence stuff')
    expect(state.titleColor).toBe('#f5d76e')
    expect(state.cardColor).toBe('#1d3b2a')
    expect(state.buttonColor).toBe('#e94f37')
    expect(state.background).toContain('a glowing mushroom macro shot')
  })

  it('is recognized as structured so intake never runs twice', () => {
    expect(shouldRunPostcardIntake(intent)).toBe(false)
  })

  it('yields a drawable FAL brief from the background line, motion stripped', () => {
    const line = postcardIntentBackgroundLine(intent)
    expect(postcardBackgroundImageAsk(line)).toBe('a glowing mushroom macro shot')
    const brief = confinePostcardBackgroundPrompt(line)
    expect(brief).toContain('a glowing mushroom macro shot')
    expect(brief).not.toMatch(/ken burns/i)
  })

  it('finds no image ask on an intent without a background line', () => {
    const noArt = serializePostcardIntake(
      { ...emptyFields(), title: 'Weekend Reads' },
      'weekend reads https://a.com',
    )
    expect(postcardBackgroundImageAsk(postcardIntentBackgroundLine(noArt))).toBe('')
  })

  it('serializes color-only revisions without inventing prose lines', () => {
    const colorOnly = serializePostcardIntake(
      { ...emptyFields(), cardColor: '#7a8ba3' },
      'make the card dusty blue https://a.com',
    )
    expect(colorOnly).toBe('cardColor: #7a8ba3\nhttps://a.com')
    expect(titleFromMakerNote(colorOnly)).toBe('')
  })
})
