import { NextResponse } from 'next/server'
import { changeImmortalRecord, immortalEditor, immortalExists, loadImmortalDay } from '@/lib/immortal'
import {
  immortalAdded,
  immortalCleanLayout,
  immortalDayOf,
  immortalDayOpen,
  immortalRecordWithout,
  isImmortalRef,
} from '@/lib/immortalShared'

export const dynamic = 'force-dynamic'

const refused = (status: number, error: string) => NextResponse.json({ error }, { status })

/**
 * The editor's changes to IMMORTAL. One of:
 *
 *   { action: 'layout', day, layout }   set a day's page as arranged
 *   { action: 'add', day, ref }         put a post or passage on a day (off any other it was set on)
 *   { action: 'hold', ref, held }       delete a thing from the site, or bring it back
 *
 * The Wvrld post is never changed by any of them.
 */
export async function POST(request: Request) {
  if (!(await immortalEditor())) return refused(403, 'Only an editor can change the page.')
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const today = immortalDayOf(new Date())
  const day = typeof body?.day === 'string' && immortalDayOpen(body.day, today, true) ? body.day : null

  if (body?.action === 'layout') {
    const layout = immortalCleanLayout(body.layout)
    if (!day || !layout) return refused(400, 'A day and its layout are needed.')
    await changeImmortalRecord(record => ({ ...record, days: { ...record.days, [day]: layout } }))
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'add') {
    const ref = body.ref
    if (!day || !isImmortalRef(ref)) return refused(400, 'A day and a thing to add are needed.')
    if (!(await immortalExists(ref))) return refused(404, 'There is no such post or passage.')
    // The day as it stands now, so adding to a page made by rule keeps the rest of it.
    const page = await loadImmortalDay(day)
    await changeImmortalRecord(record => {
      const cleared = immortalRecordWithout(record, ref)
      return {
        days: { ...cleared.days, [day]: immortalAdded(cleared.days[day] ?? page.layout, ref) },
        held: cleared.held.filter(other => String(other) !== String(ref)),
      }
    })
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'hold') {
    const ref = body.ref
    if (!isImmortalRef(ref)) return refused(400, 'A thing to delete or bring back is needed.')
    await changeImmortalRecord(record => {
      const others = record.held.filter(other => String(other) !== String(ref))
      return body.held === false ? { ...record, held: others } : { ...immortalRecordWithout(record, ref), held: [...others, ref] }
    })
    return NextResponse.json({ ok: true })
  }

  return refused(400, 'No such action.')
}
