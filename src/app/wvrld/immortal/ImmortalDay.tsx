import { getServerSession } from 'next-auth'
import { notFound } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { immortalEditor, immortalResources, loadImmortalDay } from '@/lib/immortal'
import { immortalDayOf, immortalDayOpen, immortalNavDays } from '@/lib/immortalShared'
import Immortal from './Immortal'

/**
 * One day's page. With no day named it is the front page: today's.
 * A reader can open any day from the first to today; an editor can
 * open the days ahead as well, to set them.
 */
export default async function ImmortalDay({ day }: { day: string | null }) {
  const today = immortalDayOf(new Date())
  const [editor, session] = await Promise.all([immortalEditor(), getServerSession(authOptions)])
  const shown = day ?? today
  if (!immortalDayOpen(shown, today, editor)) notFound()
  const [page, resources] = await Promise.all([loadImmortalDay(shown), immortalResources()])
  return (
    <Immortal
      page={page}
      today={today}
      days={immortalNavDays(today, editor)}
      editor={editor}
      signedIn={editor || Boolean(session?.user)}
      resources={resources}
    />
  )
}
