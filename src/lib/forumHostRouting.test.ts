/** @jest-environment node */

import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'

function visit(host: string, path: string) {
  return middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }))
}

describe('forum hosts', () => {
  it('serves the forum at the root of exploders.club', async () => {
    const response = await visit('exploders.club', '/')
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://exploders.club/forum')
  })

  it.each(['fffforum.com', 'www.fffforum.com', 'www.exploders.club'])(
    'sends %s to exploders.club with the path and query intact',
    async host => {
      const response = await visit(host, '/forum/post/12?x=1')
      expect(response.status).toBe(308)
      expect(response.headers.get('location')).toBe('https://exploders.club/forum/post/12?x=1')
    },
  )

  it('carries a magic link from the old host to the new one', async () => {
    const response = await visit('fffforum.com', '/api/auth/callback/email?token=t')
    expect(response.headers.get('location')).toBe(
      'https://exploders.club/api/auth/callback/email?token=t',
    )
  })
})

describe('invite links', () => {
  it('opens the front page on the seat a short link holds', async () => {
    const response = await visit('exploders.club', '/i/K7m2xqp')
    expect(response.status).toBe(307)
    expect(response.headers.get('location')).toBe('https://exploders.club/?invite=k7m2xqp')
  })
})
