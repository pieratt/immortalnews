import { oldeSendBackDate } from './oldeSendBack'

describe('oldeSendBackDate', () => {
  it('lands one second before the oldest sibling', () => {
    const current = new Date('2026-09-18T12:00:00.000Z')
    const oldest = new Date('2024-01-01T00:00:00.000Z')
    expect(oldeSendBackDate(oldest, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
  })

  it('steps behind itself when it is already last', () => {
    const current = new Date('2024-01-01T00:00:00.000Z')
    expect(oldeSendBackDate(null, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
    expect(oldeSendBackDate(current, current).toISOString()).toBe('2023-12-31T23:59:59.000Z')
  })
})
