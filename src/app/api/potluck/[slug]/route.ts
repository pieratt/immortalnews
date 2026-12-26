import { NextRequest, NextResponse } from 'next/server'
import {
  bindPotluckPost,
  canManagePotluck,
  loadPotluck,
  loadPotluckViewer,
  setPotluckRead,
  potluckView,
} from '@/lib/potluck'
import { xPostIdFromUrl } from '@/lib/potluckShared'
import { XApiError } from '@/lib/potluckX'

export const runtime = 'nodejs'

type Context = { params: Promise<{ slug: string }> }

/**
 * PATCH /api/potluck/{slug} — the potluck's maker changes it.
 * `{ post: 'https://x.com/…/status/…' }` points the potluck at a post.
 * `{ key, read }` moves one thing between the inbox and the read pile.
 * Answers with the potluck as it now stands.
 */
export async function PATCH(request: NextRequest, { params }: Context) {
  const { slug } = await params
  const [potluck, viewer] = await Promise.all([loadPotluck(slug), loadPotluckViewer()])
  if (!potluck) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (!canManagePotluck(potluck, viewer)) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const body = await request.json().catch(() => null)

  if (typeof body?.post === 'string') {
    const postId = xPostIdFromUrl(body.post)
    if (!postId) return NextResponse.json({ error: 'not_a_post' }, { status: 400 })
    try {
      if (!(await bindPotluckPost(potluck.id, postId))) {
        return NextResponse.json({ error: 'post_not_found' }, { status: 404 })
      }
    } catch (error) {
      const credits = error instanceof XApiError && error.kind === 'credits'
      return NextResponse.json({ error: credits ? 'x_credits' : 'x_failed' }, { status: 502 })
    }
  } else if (typeof body?.key === 'string' && typeof body?.read === 'boolean') {
    await setPotluckRead(potluck, body.key, body.read)
  } else {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const now = await loadPotluck(slug)
  return NextResponse.json(await potluckView(now!, viewer))
}
