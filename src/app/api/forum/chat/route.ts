import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { forumChatText } from '@/lib/forumChat'
import { forumEmoji } from '@/lib/forumReactions'
import { ChatRefused, countForumChat, deleteForumChat, editForumChat, readForumChat, sayInForumChat, toggleForumChatReaction } from '@/lib/forumChatStore'
import { touchForumPresence } from '@/lib/forumPulse'

/**
 * The forum's chatroom. Members only.
 * GET → { lines } the last stretch of the room as it stands now.
 * GET ?count=1&after=ID → { count } how many lines others have said since, for a shut room.
 * POST { text, replyTo?, quote? } → { line }. replyTo is the id of the line it answers; quote, the words of it highlighted.
 * PUT { id, emoji } → { id, reactions } puts an emoji on a line, or takes it back.
 * PATCH { id, text } → { line } a member changes their own line; it is marked edited.
 * DELETE ?id=ID → { ok } a member removes their own line, leaving nothing behind.
 */
function failure(error: unknown) {
  console.error('chat failed', error)
  const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
  const message = code === 'P2021' || code === 'P2022'
    ? 'The chatroom is not set up in the database yet.'
    : `That did not work${code ? ` (${code})` : ''}. Try again.`
  return NextResponse.json({ error: message }, { status: 500 })
}

export async function GET(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.profile) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const asked = Number(request.nextUrl.searchParams.get('after') || 0)
  const after = Number.isInteger(asked) && asked > 0 ? asked : 0
  try {
    if (request.nextUrl.searchParams.has('count')) {
      return NextResponse.json({ count: await countForumChat(after, user.id) })
    }
    return NextResponse.json({ lines: await readForumChat(user.id) })
  } catch (error) {
    return failure(error)
  }
}

export async function POST(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.profile) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const text = forumChatText(body?.text)
  if (!text) return NextResponse.json({ error: 'Say something first.' }, { status: 400 })
  const replyTo = body?.replyTo == null ? null : Number(body.replyTo)
  if (replyTo !== null && (!Number.isInteger(replyTo) || replyTo < 1)) {
    return NextResponse.json({ error: 'Which line?' }, { status: 400 })
  }
  try {
    const line = await sayInForumChat(user.id, text, replyTo, replyTo ? body?.quote : null)
    void touchForumPresence(user.id).catch(() => undefined)
    return NextResponse.json({ line })
  } catch (error) {
    if (error instanceof ChatRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
    if (replyTo && (code === 'P2021' || code === 'P2022')) {
      console.error('chat reply failed', error)
      return NextResponse.json({ error: 'Chat replies are not set up in the database yet.' }, { status: 500 })
    }
    return failure(error)
  }
}

export async function PUT(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.profile) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const id = Number(body?.id)
  const emoji = forumEmoji(body?.emoji)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Which line?' }, { status: 400 })
  if (!emoji) return NextResponse.json({ error: 'That is not an emoji.' }, { status: 400 })
  try {
    return NextResponse.json({ id, reactions: await toggleForumChatReaction(id, user.id, emoji) })
  } catch (error) {
    if (error instanceof ChatRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    const code = typeof (error as { code?: unknown })?.code === 'string' ? (error as { code: string }).code : ''
    if (code === 'P2021' || code === 'P2022') {
      console.error('chat reaction failed', error)
      return NextResponse.json({ error: 'Chat reactions are not set up in the database yet.' }, { status: 500 })
    }
    return failure(error)
  }
}

export async function PATCH(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.profile) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  const id = Number(body?.id)
  const text = forumChatText(body?.text)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Which line?' }, { status: 400 })
  if (!text) return NextResponse.json({ error: 'Say something first.' }, { status: 400 })
  try {
    return NextResponse.json({ line: await editForumChat(id, user.id, text) })
  } catch (error) {
    if (error instanceof ChatRefused) return NextResponse.json({ error: error.message }, { status: error.status })
    return failure(error)
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getArtifactUser()
  if (!user?.profile) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const id = Number(request.nextUrl.searchParams.get('id'))
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Which line?' }, { status: 400 })
  try {
    await deleteForumChat(id, user.id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return failure(error)
  }
}
