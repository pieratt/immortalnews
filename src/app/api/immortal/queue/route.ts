import { NextResponse } from 'next/server'
import { immortalEditor, immortalQueue } from '@/lib/immortal'
import { immortalDayOf } from '@/lib/immortalShared'

export const dynamic = 'force-dynamic'

/** A screenful of the editor's queue: `?kind=media|quotes&before=<cursor>`. */
export async function GET(request: Request) {
  if (!(await immortalEditor())) return NextResponse.json({ error: 'Only an editor can see the queue.' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const before = Number(params.get('before'))
  const page = await immortalQueue(
    params.get('kind') === 'quotes' ? 'quotes' : 'media',
    Number.isInteger(before) && before > 0 ? before : null,
    immortalDayOf(new Date()),
  )
  return NextResponse.json(page)
}
