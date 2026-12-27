import { immortalLatestDays } from '@/lib/immortal'
import { immortalFeed } from '@/lib/immortalFeed'

export const dynamic = 'force-dynamic'

/** Where the site is, as whoever asked reached it: the host's own name for it, not the machine's. */
function origin(request: Request) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const proto = request.headers.get('x-forwarded-proto') ?? 'https'
  return host ? `${proto.split(',')[0].trim()}://${host.split(',')[0].trim()}` : new URL(request.url).origin
}

/** `/feed.xml` — IMMORTAL as RSS: the last week, a page a day. Kept by the host for ten minutes at a time. */
export async function GET(request: Request) {
  const days = await immortalLatestDays(7)
  return new Response(immortalFeed(origin(request), days), {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600',
    },
  })
}
