/** @jest-environment node */

import {
  FORUM_HOSTS,
  FORUM_SITE_HOST,
  LEGACY_FORUM_HOSTS,
  CANONICAL_SITE_HOST,
  isSandHost,
  LEGACY_SAND_HOSTS,
  PRODUCT_NAME,
  SAND_AUTH_EMAIL_FROM_DEFAULT,
  WWWISH_PROJECT_HOSTS,
} from './siteHosts'

describe('site hosts', () => {
  it('treats wvrld.com and the shelved wwwish hosts as the same auth product', () => {
    expect(isSandHost('wvrld.com')).toBe(true)
    expect(isSandHost('www.wvrld.com')).toBe(true)
    expect(isSandHost('wwwishyouwerehere.com')).toBe(true)
    expect(isSandHost('sandsandsand.com')).toBe(true)
    expect(isSandHost('aenternet.com')).toBe(false)
    expect(isSandHost('exploders.club')).toBe(false)
  })

  it('serves the forum on exploders.club and retires fffforum.com to a redirect', () => {
    expect(FORUM_SITE_HOST).toBe('exploders.club')
    expect(FORUM_HOSTS).toEqual(
      expect.arrayContaining(['exploders.club', 'aenternet.com']),
    )
    expect(FORUM_HOSTS).not.toContain('fffforum.com')
    expect(LEGACY_FORUM_HOSTS.has('fffforum.com')).toBe(true)
    expect(LEGACY_FORUM_HOSTS.has('www.fffforum.com')).toBe(true)
    expect(LEGACY_FORUM_HOSTS.has('www.exploders.club')).toBe(true)
  })

  it('sends the wwwish domain to the Sand project folder, not a same-path host hop', () => {
    expect(CANONICAL_SITE_HOST).toBe('wvrld.com')
    expect(WWWISH_PROJECT_HOSTS.has('wwwishyouwerehere.com')).toBe(true)
    expect(LEGACY_SAND_HOSTS.has('wwwishyouwerehere.com')).toBe(false)
    expect(LEGACY_SAND_HOSTS.has('sandsandsand.com')).toBe(true)
    expect(LEGACY_SAND_HOSTS.has(CANONICAL_SITE_HOST)).toBe(false)
  })

  it('sends Resend from the canonical domain by default', () => {
    expect(SAND_AUTH_EMAIL_FROM_DEFAULT).toBe(
      `${PRODUCT_NAME} <login@${CANONICAL_SITE_HOST}>`,
    )
  })
})
