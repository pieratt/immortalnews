import { NextResponse } from 'next/server'
import { immortalEditor, immortalQueue } from '@/lib/immortal'
import { isImmortalHue } from '@/lib/immortalColor'
import { immortalDayOf } from '@/lib/immortalShared'
import { isImmortalTheme } from '@/lib/immortalThemes'

export const dynamic = 'force-dynamic'

/**
 * A screenful of the editor's queue:
 * `?kind=media|quotes&theme=de&hue=red&source=@someone&order=color&from=48`,
 * or the pictures most like one post's: `?like=1295&from=48`.
 */
export async function GET(request: Request) {
  if (!(await immortalEditor())) return NextResponse.json({ error: 'Only an editor can see the queue.' }, { status: 403 })
  const params = new URL(request.url).searchParams
  const from = Number(params.get('from'))
  const theme = params.get('theme')
  const hue = params.get('hue')
  const like = Number(params.get('like'))
  const page = await immortalQueue(
    {
      kind: params.get('kind') === 'quotes' ? 'quotes' : 'media',
      theme: isImmortalTheme(theme) ? theme : null,
      hue: isImmortalHue(hue) ? hue : null,
      source: params.get('source') || null,
      byColor: params.get('order') === 'color',
      like: Number.isInteger(like) && like > 0 ? like : null,
      from: Number.isInteger(from) && from > 0 ? from : 0,
    },
    immortalDayOf(new Date()),
  )
  return NextResponse.json(page)
}
