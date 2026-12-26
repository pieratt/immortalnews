import { oldeDeskCreator, oldeLooksLikeCreator, oldePrimaryCreator } from './oldeTechShared'

describe('oldePrimaryCreator', () => {
  it('keeps a plain single author untouched', () => {
    expect(oldePrimaryCreator('Annie Dillard')).toBe('Annie Dillard')
    expect(oldePrimaryCreator('Plato')).toBe('Plato')
    expect(oldePrimaryCreator('Ursula K. Le Guin')).toBe('Ursula K. Le Guin')
  })

  it('cuts comma-listed co-credits down to the first name', () => {
    expect(oldePrimaryCreator('Marcus Aurelius, Ryan Holiday, and Gregory Hays')).toBe(
      'Marcus Aurelius',
    )
    expect(oldePrimaryCreator('Marcus Aurelius, Gregory Hays')).toBe('Marcus Aurelius')
  })

  it('drops translator / editor / foreword clauses', () => {
    expect(oldePrimaryCreator('Marcus Aurelius, translated by Gregory Hays')).toBe(
      'Marcus Aurelius',
    )
    expect(oldePrimaryCreator('Seneca, trans. Robin Campbell')).toBe('Seneca')
    expect(oldePrimaryCreator('Michel de Montaigne, edited by M. A. Screech')).toBe(
      'Michel de Montaigne',
    )
    expect(
      oldePrimaryCreator('Simone Weil, with an introduction by Gustave Thibon'),
    ).toBe('Simone Weil')
    expect(oldePrimaryCreator('Lao Tzu, a new English version by Stephen Mitchell')).toBe(
      'Lao Tzu',
    )
    expect(oldePrimaryCreator('Carl Jung et al.')).toBe('Carl Jung')
  })

  it('drops parenthetical credits', () => {
    expect(oldePrimaryCreator('Seneca (translated by Robin Campbell)')).toBe('Seneca')
    expect(oldePrimaryCreator('Homer (trans. Robert Fagles)')).toBe('Homer')
  })

  it('splits "and" pairs only when the left side is a full name', () => {
    expect(oldePrimaryCreator('Will Durant and GP Editors')).toBe('Will Durant')
    expect(oldePrimaryCreator('Douglas Hofstadter & Daniel Dennett')).toBe(
      'Douglas Hofstadter',
    )
    // Shared-billing duos stay whole — the left side alone is not a name.
    expect(oldePrimaryCreator('Will and Ariel Durant')).toBe('Will and Ariel Durant')
    expect(oldePrimaryCreator('Simon & Garfunkel')).toBe('Simon & Garfunkel')
    expect(oldePrimaryCreator('Gilbert and George')).toBe('Gilbert and George')
  })

  it('keeps generational suffixes with the first name', () => {
    expect(oldePrimaryCreator('Martin Luther King, Jr.')).toBe('Martin Luther King, Jr.')
    expect(oldePrimaryCreator('Martin Luther King, Jr., and Coretta Scott King')).toBe(
      'Martin Luther King, Jr.',
    )
  })

  it('does not mistake names for credit words', () => {
    expect(oldePrimaryCreator('Mary Edith Durham')).toBe('Mary Edith Durham')
    expect(oldePrimaryCreator('Ed Ruscha')).toBe('Ed Ruscha')
  })

  it('leaves institutional names whole', () => {
    expect(
      oldePrimaryCreator('St Ethelburga’s Centre for Reconciliation and Peace'),
    ).toBe('St Ethelburga’s Centre for Reconciliation and Peace')
    expect(oldePrimaryCreator('The School of Life')).toBe('The School of Life')
  })

  it('leaves a line that is ONLY a credit alone rather than emptying it', () => {
    expect(oldePrimaryCreator('Translated by Gregory Hays')).toBe(
      'Translated by Gregory Hays',
    )
  })

  it('normalizes whitespace and survives empty input', () => {
    expect(oldePrimaryCreator('  Marcus   Aurelius , translated by Gregory Hays ')).toBe(
      'Marcus Aurelius',
    )
    expect(oldePrimaryCreator('')).toBe('')
  })
})

describe('oldeLooksLikeCreator', () => {
  it('keeps writers, artists, and one-word historical names', () => {
    expect(oldeLooksLikeCreator('Marcus Aurelius')).toBe(true)
    expect(oldeLooksLikeCreator('Ursula K. Le Guin')).toBe(true)
    expect(oldeLooksLikeCreator('Plato')).toBe(true)
    expect(oldeLooksLikeCreator('Moebius')).toBe(true)
    expect(oldeLooksLikeCreator('Aphex Twin')).toBe(true)
  })

  it('drops handles, blogs, playlists, and station names', () => {
    expect(oldeLooksLikeCreator('HighlandRape')).toBe(false)
    expect(oldeLooksLikeCreator('TheTedNelson')).toBe(false)
    expect(oldeLooksLikeCreator('gimmickbook')).toBe(false)
    expect(oldeLooksLikeCreator('Playlist')).toBe(false)
    expect(oldeLooksLikeCreator('ITCH RADIO')).toBe(false)
    expect(oldeLooksLikeCreator('ChartOrigin')).toBe(false)
  })
})

describe('oldeDeskCreator', () => {
  it('returns the primary creator when the name belongs on the Sources grid', () => {
    expect(oldeDeskCreator('Will Durant and GP Editors')).toBe('Will Durant')
    expect(oldeDeskCreator('HighlandRape')).toBe('')
    expect(oldeDeskCreator('gimmickbook')).toBe('')
  })
})
