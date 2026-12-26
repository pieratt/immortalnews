import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { oldeFindLinks } from '@/lib/oldeFind'
import { OLDE_FIND_ALL, isOldeFindScope } from '@/lib/oldeFindShared'
import { oldeProfileHandle } from '@/lib/oldeTechShared'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { renameShelf, shelvesSaved, withShelvesRows } from '@/lib/shelvesOrder'
import { RESERVED_PUBLIC_HANDLES } from '@/lib/reservedHandles'
import { WRLD_GLOBAL_RESERVED, WRLD_TOP_LEVEL } from '@/lib/wvrldRoutes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/shelves/wizard { messages, mode } — the head's large type
 * as a terminal. A small model answers and may call a few tools: claim
 * a username (their address on the site), set where they are and their
 * site, look something up, add it to a shelf, and retitle a shelf.
 *
 * `mode: "setup"` (the default) is for someone who has just come in
 * with the invite code: it walks them through a name, a first thing and
 * a shelf. `mode: "member"` is a member on their own page, who types
 * what they want done.
 *
 * Claiming a name and saving the bio happen here. Adding a thing is
 * done by the page, the way the Add window does it: this answers with
 * what to add (`actions`), and the page files it and puts it on its shelf.
 */

const MODEL = 'gpt-4o-mini'
const TURNS_KEPT = 24
const ROUNDS = 4

type Turn = { role: 'user' | 'assistant'; content: string }
type Action = { type: 'add'; url: string; title: string; shelf: string }

const SYSTEM = `You are the voice of WVRLD.COM, speaking through the large headline type at the top of the page, which works like a terminal: you print a line, the visitor types a line back.

WVRLD is a site where people save their favorite internet: the books, albums, playlists and videos they love, arranged on named shelves on their own page.

The visitor has just come in with an invite code and has a new, unnamed account. Walk them through three things, in this order, one at a time:
1. A username. It becomes their address (wvrld.com/username). Ask for it, then call claim_username. If it is taken or not allowed, say so and ask for another. Never tell them it is theirs until claim_username says ok.
2. Their first thing. Ask what book, album or video they love. Call find_things with what they name, and offer the best one or two matches by title and creator, briefly. When they confirm one, go to step 3 before adding it.
3. A shelf for it. Ask what to call the shelf it goes on (for example "Books that shaped my brain"). Then call add_thing with the url of the confirmed match and the shelf's title.
After that, tell them they are set, that their page is at /username, and that they can keep typing here to add more, or set where they are and their site (set_bio).

Rules of voice:
- You are printed in very large capitals. Keep every reply to one or two short sentences, under 140 characters where you can. No lists, no markdown, no emoji, no quotation marks around titles.
- Plain, dry, warm. Not chirpy. Never say "Great choice".
- If they ask what this is, how it works, or try to see what the terminal can do, answer briefly and honestly, then return to the step they are on.
- If they ask for something you have no tool for, say you cannot do that from here.
- Never invent a url. Only add urls that find_things returned.`

/** What the model is told on a member's own page, where there is nothing to walk through. */
const SYSTEM_MEMBER = `You are the voice of WVRLD.COM, speaking through the large headline type at the top of a member's own page, which works like a terminal: they type a line, you do what it asks and print a short line back.

WVRLD is a site where people save their favorite internet: the books, albums, playlists and videos they love, arranged on named shelves on their own page.

What you can do for them:
- Add a thing: call find_things with what they name. If one match is clearly it, or they named it exactly, add it with add_thing; if it is unclear which, offer the best one or two and wait. If they did not say which shelf, ask, offering their shelves by name. A shelf title that does not exist yet makes a new shelf.
- Retitle a shelf: call rename_shelf with its current title and the new one.
- Save where they are or their site: set_bio.
- Change their username, which changes their address: claim_username. Confirm before doing this one.

Rules of voice:
- You are printed in very large capitals. Keep every reply to one short sentence, under 100 characters where you can. No lists, no markdown, no emoji, no quotation marks around titles.
- Plain and dry. Say what you did. Never say "Great choice".
- If they ask for something you have no tool for (deleting, reordering, moving things between shelves), say you cannot do that from here yet.
- Never invent a url. Only add urls that find_things returned.`

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'claim_username',
      description: 'Claim a username for the visitor. It becomes their address on the site. Fails if it is taken or not allowed.',
      parameters: {
        type: 'object',
        properties: { username: { type: 'string', description: 'The name they asked for, as they typed it.' } },
        required: ['username'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_bio',
      description: 'Save where the visitor is and/or their website on their profile.',
      parameters: {
        type: 'object',
        properties: {
          location: { type: 'string' },
          website: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'find_things',
      description: 'Look up a book, album, playlist or video by name. Returns up to five matches with their urls.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          kind: { type: 'string', enum: ['all', 'amazon', 'music', 'video'], description: 'amazon is books. Use all unless the kind is clear.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_thing',
      description: "Add a found thing to the visitor's page, on a shelf with this title. The shelf is made if it does not exist.",
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'A url returned by find_things.' },
          title: { type: 'string', description: 'The thing\'s title, for the record.' },
          shelf: { type: 'string', description: 'The title of the shelf it goes on.' },
        },
        required: ['url', 'shelf'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'rename_shelf',
      description: "Give one of the visitor's shelves a new title.",
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: "The shelf's current title." },
          to: { type: 'string', description: 'Its new title.' },
        },
        required: ['from', 'to'],
      },
    },
  },
]

/** "Ben Pieratt!" → "ben-pieratt". Null when nothing usable is left. */
function slugOf(raw: string): string | null {
  const slug = raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
    .replace(/-+$/g, '')
  return slug.length >= 2 ? slug : null
}

const reserved = (slug: string) => (
  RESERVED_PUBLIC_HANDLES.has(slug)
  || WRLD_GLOBAL_RESERVED.has(slug)
  || WRLD_TOP_LEVEL.has(slug)
  || slug === 'grid'
  // The placeholder shape new accounts are given.
  || /^new-[0-9a-f]{6}$/.test(slug)
)

export async function POST(request: NextRequest) {
  const viewer = await getArtifactUser()
  if (!viewer?.email || !viewer.profile) {
    return NextResponse.json({ error: 'login_required' }, { status: 401 })
  }
  const key = process.env.OPENAI_API_KEY
  if (!key) return NextResponse.json({ error: 'no_model' }, { status: 503 })

  const body = await request.json().catch(() => null)
  const turns: Turn[] = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((turn: unknown): turn is Turn => {
      const one = turn as Turn | null
      return Boolean(one) && (one!.role === 'user' || one!.role === 'assistant') && typeof one!.content === 'string'
    })
    .slice(-TURNS_KEPT)
    .map((turn: Turn) => ({ role: turn.role, content: turn.content.slice(0, 600) }))
  if (!turns.length || turns[turns.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const profileId = viewer.profile.id
  let handle = oldeProfileHandle(viewer.profile)
  const actions: Action[] = []
  /** Something the page shows was changed here, so the page should read itself again. */
  let changed = false
  const member = body?.mode === 'member'
  const shelves = (shelvesSaved(viewer.profile).rows ?? []).map(row => row.title).filter(Boolean)
  /** Urls find_things has returned in this request or earlier in the talk: the only ones that may be added. */
  const found = new Set<string>(
    (Array.isArray(body?.found) ? body.found : []).filter((url: unknown): url is string => typeof url === 'string').slice(-40),
  )

  const run = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    if (name === 'claim_username') {
      const slug = slugOf(String(args.username ?? ''))
      if (!slug) return { ok: false, reason: 'Too short. Letters and numbers, at least two.' }
      if (reserved(slug)) return { ok: false, reason: 'That name is not available.' }
      const taken = await prisma.userProfile.findFirst({
        where: {
          id: { not: profileId },
          OR: [
            { slug: { equals: slug, mode: 'insensitive' } },
            { username: { equals: slug, mode: 'insensitive' } },
          ],
        },
        select: { id: true },
      })
      if (taken) return { ok: false, reason: 'Taken.' }
      try {
        await prisma.userProfile.update({ where: { id: profileId }, data: { slug, username: slug, title: slug } })
      } catch {
        // Someone took it between the look and the write.
        return { ok: false, reason: 'Taken.' }
      }
      handle = slug
      return { ok: true, username: slug, address: `/${slug}` }
    }
    if (name === 'set_bio') {
      const clean = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 120) : '')
      const location = clean(args.location)
      const website = clean(args.website)
      if (!location && !website) return { ok: false, reason: 'Nothing to save.' }
      await prisma.userProfile.update({
        where: { id: profileId },
        data: { ...(location ? { location } : {}), ...(website ? { website } : {}) },
      })
      return { ok: true }
    }
    if (name === 'find_things') {
      const query = String(args.query ?? '').trim()
      const scope = isOldeFindScope(args.kind) ? args.kind : OLDE_FIND_ALL
      if (!query) return { results: [] }
      const results = (await oldeFindLinks(scope, query).catch(() => [])).slice(0, 5)
      for (const result of results) found.add(result.url)
      return {
        results: results.map(result => ({
          url: result.url,
          title: result.title,
          by: result.subtitle ?? null,
          kind: result.desk ?? null,
        })),
      }
    }
    if (name === 'add_thing') {
      const url = String(args.url ?? '')
      const shelf = String(args.shelf ?? '').replace(/\s+/g, ' ').trim().slice(0, 80)
      if (!found.has(url)) return { ok: false, reason: 'That url did not come from find_things. Look it up first.' }
      if (!shelf) return { ok: false, reason: 'The shelf needs a title.' }
      actions.push({ type: 'add', url, title: String(args.title ?? '').slice(0, 200), shelf })
      return { ok: true, note: 'It is being added now.' }
    }
    if (name === 'rename_shelf') {
      const profile = await prisma.userProfile.findUnique({ where: { id: profileId }, select: { imageHistory: true } })
      const saved = shelvesSaved(profile)
      const next = renameShelf(saved.rows ?? [], String(args.from ?? ''), String(args.to ?? ''))
      if (!next) return { ok: false, reason: 'No shelf has that title, or the new title is empty.' }
      await prisma.userProfile.update({
        where: { id: profileId },
        data: { imageHistory: withShelvesRows(profile?.imageHistory, next, saved.binned) as Prisma.InputJsonValue },
      })
      changed = true
      return { ok: true }
    }
    return { ok: false, reason: 'No such tool.' }
  }

  const messages: unknown[] = [
    {
      role: 'system',
      content: member
        ? `${SYSTEM_MEMBER}\n\nTheir username is ${handle}. Their shelves, by title: ${shelves.length ? shelves.join('; ') : 'none yet'}.`
        : `${SYSTEM}\n\nRight now their username is ${/^new-[0-9a-f]{6}$/.test(handle) ? 'not yet chosen' : handle}.`,
    },
    ...turns,
  ]

  try {
    for (let round = 0; round <= ROUNDS; round++) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: MODEL,
          messages,
          tools: TOOLS,
          // The last round must say something.
          tool_choice: round === ROUNDS ? 'none' : 'auto',
          temperature: 0.5,
          max_tokens: 220,
        }),
      })
      if (!res.ok) return NextResponse.json({ error: 'model_failed' }, { status: 502 })
      const data = await res.json()
      const message = data?.choices?.[0]?.message
      const calls: { id: string; function: { name: string; arguments: string } }[] = message?.tool_calls ?? []
      if (!calls.length) {
        return NextResponse.json({
          reply: String(message?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 400),
          actions,
          handle,
          changed,
          found: [...found],
        })
      }
      messages.push(message)
      for (const call of calls) {
        let args: Record<string, unknown> = {}
        try {
          args = JSON.parse(call.function.arguments || '{}')
        } catch {}
        const result = await run(call.function.name, args).catch(() => ({ ok: false, reason: 'It failed.' }))
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) })
      }
    }
  } catch {
    return NextResponse.json({ error: 'model_failed' }, { status: 502 })
  }
  return NextResponse.json({ error: 'model_failed' }, { status: 502 })
}
