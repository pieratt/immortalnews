import { vvStationMeta, vvorldwideStationFromUrl } from './vvorldwide'

describe('vvorldwide stations', () => {
  it('reads a station hash into the same card their dial shows', () => {
    const station = vvorldwideStationFromUrl('https://vvorldwide.com/#swu-fm')
    expect(station).toMatchObject({
      id: 'swu-fm',
      name: 'SWU.FM',
      by: 'Rinse FM',
      place: 'Bristol, UK',
      freq: 1868,
      tags: ['electronic', 'techno', 'community'],
    })
    expect(vvStationMeta(station!)).toBe('VV 1868 · Rinse FM · Bristol, UK')
    expect(vvorldwideStationFromUrl('https://vvorldwide.com/#kool-fm')?.freq).toBe(1762)
    expect(vvorldwideStationFromUrl('https://vvorldwide.com/#rinse-fm')?.freq).toBe(1302)
    expect(vvorldwideStationFromUrl('https://vvorldwide.com/#9128')?.freq).toBe(1081)
  })

  it('files the bare dial and ignores other hosts', () => {
    expect(vvorldwideStationFromUrl('https://vvorldwide.com/')?.name).toBe('VVORLDWIDE')
    expect(vvorldwideStationFromUrl('https://vvorldwide.com/#not-a-station')?.name).toBe('Not A Station')
    expect(vvorldwideStationFromUrl('https://rinse.fm/swu/')).toBeNull()
  })
})
