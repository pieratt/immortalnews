import { defaultAvatarSrc, seedFrom } from './defaultAvatar'

describe('defaultAvatarSrc', () => {
  it('picks a house portrait and stays stable for a handle', () => {
    const first = defaultAvatarSrc('brewmaker')
    expect(first).toMatch(/^\/wvrld_avatars\/Asset%20\d+-8\.png$/)
    expect(defaultAvatarSrc('brewmaker')).toBe(first)
  })

  it('spreads different handles across the set', () => {
    const picks = ['brewmaker', 'pieratt', 'longhousenda', 'wvrld', 'anon'].map(
      handle => defaultAvatarSrc(handle),
    )
    expect(new Set(picks).size).toBeGreaterThan(1)
    expect(seedFrom('brewmaker')).not.toBe(seedFrom('pieratt'))
  })
})
