import { NextRequest, NextResponse } from 'next/server'
import { getArtifactUser } from '@/lib/artifactAuth'
import { resolveAICredential } from '@/lib/ai/credentials'
import { applySkinEdits, cleanSkinCss, SKIN_MAX_LENGTH } from '@/lib/forumSkinCss'
import { draftSkinChange, SkinDraftError, SKIN_REQUEST_MAX } from '@/lib/forumSkinDraft'
import {
  addForumSkinVersion,
  builtSkinSource,
  canReworkForumSkin,
  forumSkinChangesLeft,
  forumSkinHeadSource,
  forumSkinVersionSource,
  forumSkinWorkshop,
  publishForumSkinVersion,
  unpublishForumSkin,
  workshopSkin,
} from '@/lib/forumSkinStore'

export const dynamic = 'force-dynamic'
// A change is one request to the model, which usually answers in well under a minute.
export const maxDuration = 120

type Params = { params: Promise<{ skin: string }> }

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

/** The skin and the member, or the reason they may not be here. */
async function enter(params: Params['params']) {
  const { skin: id } = await params
  const skin = workshopSkin(id)
  if (!skin) return { refused: refuse('No such skin.', 404) }
  const user = await getArtifactUser()
  if (!user) return { refused: refuse('Sign in first.', 401) }
  if (!canReworkForumSkin(user, skin)) {
    return { refused: refuse(`Only @${skin.by} can rework this skin.`, 403) }
  }
  return { skin, user, by: user.profile?.username || user.profile?.slug || 'member' }
}

/** The workshop as it stands: the stylesheet, its versions, and how many changes are left today. */
export async function GET(_request: NextRequest, { params }: Params) {
  const here = await enter(params)
  if ('refused' in here) return here.refused
  return NextResponse.json(await forumSkinWorkshop(here.skin.id))
}

/**
 * POST { action }:
 *   change { request }  ask the model to rework the stylesheet (counted against the daily limit)
 *   save { source }     keep a stylesheet typed by hand
 *   use { version }     go back to an earlier version
 *   reset               go back to the skin as built
 *   publish { version } give a version to everyone wearing the skin
 *   unpublish           take the published version down
 * Every one of them answers with the workshop as it then stands.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const here = await enter(params)
  if ('refused' in here) return here.refused
  const { skin, user, by } = here
  const body = (await request.json().catch(() => ({}))) as {
    action?: unknown
    request?: unknown
    source?: unknown
    version?: unknown
  }
  const version = typeof body.version === 'number' && Number.isInteger(body.version) ? body.version : null
  const keep = (source: string, prompt: string, more: { summary?: string; generated?: boolean } = {}) =>
    addForumSkinVersion({ skin: skin.id, source, prompt, userId: user.id, by, ...more })
  let note: { summary: string; missed: number; dropped: string[]; changed: boolean } | undefined

  if (body.action === 'change') {
    const asked = typeof body.request === 'string' ? body.request.trim() : ''
    if (!asked) return refuse('Say what should change.', 400)
    if (asked.length > SKIN_REQUEST_MAX) return refuse('That is too long. Ask for less at a time.', 400)
    if ((await forumSkinChangesLeft(skin.id)) < 1) {
      return refuse('That is all of today’s changes. There will be more tomorrow.', 429)
    }
    // The club pays for these, whoever is asking.
    const apiKey = await resolveAICredential({ provider: 'anthropic', allowServiceCredential: true }).catch(() => null)
    if (!apiKey) return refuse('The club has no key for the model yet. Tell @pieratt.', 503)

    const before = await forumSkinHeadSource(skin.id)
    let draft
    try {
      draft = await draftSkinChange({ apiKey, source: before, request: asked, signal: request.signal })
    } catch (error) {
      if (error instanceof SkinDraftError) return refuse(error.message, error.status)
      console.error('skin change failed', error)
      return refuse('That did not work. Try again in a minute.', 502)
    }
    const applied = applySkinEdits(before, draft.edits, draft.append)
    const cleaned = cleanSkinCss(applied.source)
    if (cleaned.source.length > SKIN_MAX_LENGTH) {
      return refuse('The stylesheet has grown too long. Ask for something to be taken out first.', 422)
    }
    console.info('skin change', skin.id, by, draft.usage)
    // Kept even when nothing changed: the request was made, and it counts.
    await keep(cleaned.source, asked, { summary: draft.summary, generated: true })
    note = {
      summary: draft.summary,
      missed: applied.missed,
      dropped: cleaned.dropped,
      changed: cleaned.source !== before,
    }
  } else if (body.action === 'save') {
    if (typeof body.source !== 'string' || !body.source.trim()) return refuse('There is nothing to save.', 400)
    if (body.source.length > SKIN_MAX_LENGTH) return refuse('That stylesheet is too long.', 422)
    const cleaned = cleanSkinCss(body.source)
    const before = await forumSkinHeadSource(skin.id)
    if (cleaned.source !== before) await keep(cleaned.source, 'Edited by hand')
    note = { summary: '', missed: 0, dropped: cleaned.dropped, changed: cleaned.source !== before }
  } else if (body.action === 'use') {
    const source = version == null ? null : await forumSkinVersionSource(skin.id, version)
    if (source == null) return refuse('No such version.', 404)
    await keep(source, `Back to version ${version}`)
  } else if (body.action === 'reset') {
    await keep(builtSkinSource(skin.id), `Back to ${skin.name} as first built`)
  } else if (body.action === 'publish') {
    if (version == null || !(await publishForumSkinVersion(skin.id, version))) {
      return refuse('No such version.', 404)
    }
  } else if (body.action === 'unpublish') {
    await unpublishForumSkin(skin.id)
  } else {
    return refuse('Not something the workshop does.', 400)
  }

  return NextResponse.json({ ...(await forumSkinWorkshop(skin.id)), note })
}
