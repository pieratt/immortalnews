import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { immortalEditor, immortalFacets } from '@/lib/immortal'
import { immortalDayLabel, immortalDayOf, immortalDayShift, IMMORTAL_LAUNCH } from '@/lib/immortalShared'
import ImmortalQueue from '../ImmortalQueue'
import '../immortal.css'

export const metadata: Metadata = { title: { absolute: 'IMMORTAL, the queue' }, robots: { index: false } }

/** `/immortal/queue` — everything there is to put on a page. For the editor only. */
export default async function ImmortalQueuePage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  if (!(await immortalEditor())) notFound()
  const today = immortalDayOf(new Date())
  const days: { day: string; label: string }[] = []
  for (let by = 7; by >= -3; by--) {
    const day = immortalDayShift(today, by)
    if (day >= IMMORTAL_LAUNCH) days.push({ day, label: immortalDayLabel(day, today) })
  }
  const [asked, facets] = await Promise.all([searchParams.then(params => params.day), immortalFacets()])
  return (
    <div className="immortal ot-queue">
      <ImmortalQueue today={today} days={days} start={days.some(each => each.day === asked) ? asked! : today} facets={facets} />
    </div>
  )
}
