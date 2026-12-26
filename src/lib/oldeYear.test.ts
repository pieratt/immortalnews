import {
  OLDE_ERA_ANCIENT,
  formatOldeYear,
  oldeEra,
  oldeEraLabel,
  oldeEraSortValue,
  parseOldeYear,
} from './oldeTechShared'

describe('parseOldeYear / formatOldeYear', () => {
  it('reads AD years and BC forms', () => {
    expect(parseOldeYear('1989')).toBe(1989)
    expect(parseOldeYear('380 BC')).toBe(-380)
    expect(parseOldeYear('380 BCE')).toBe(-380)
    expect(parseOldeYear('-380')).toBe(-380)
    expect(parseOldeYear('44 AD')).toBe(44)
    expect(parseOldeYear('')).toBeNull()
    expect(parseOldeYear('99999')).toBeNull()
  })

  it('prints BC years as "N BC"', () => {
    expect(formatOldeYear(1989)).toBe('1989')
    expect(formatOldeYear(-380)).toBe('380 BC')
  })
})

describe('oldeEra', () => {
  it('uses decades from 1900, centuries before, and Ancient for BC', () => {
    expect(oldeEra(1982)).toBe('1980')
    expect(oldeEraLabel('1980')).toBe('1980s')
    expect(oldeEra(1872)).toBe('1800')
    expect(oldeEraLabel('1800')).toBe('1800s')
    expect(oldeEra(167)).toBe('100')
    expect(oldeEraLabel('100')).toBe('100s')
    expect(oldeEra(44)).toBe('1')
    expect(oldeEraLabel('1')).toBe('1st century')
    expect(oldeEra(-380)).toBe(OLDE_ERA_ANCIENT)
    expect(oldeEraLabel(OLDE_ERA_ANCIENT)).toBe('Ancient')
    expect(oldeEra(null)).toBeNull()
  })

  it('sorts Ancient after every AD bucket', () => {
    const eras = ['1800', OLDE_ERA_ANCIENT, '1980', '1']
    eras.sort((a, b) => oldeEraSortValue(b) - oldeEraSortValue(a))
    expect(eras).toEqual(['1980', '1800', '1', OLDE_ERA_ANCIENT])
  })
})
