import { getServerSession } from 'next-auth'
import { notFound } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { immortalEditor, immortalResources, loadImmortalDay, readImmortalRecord } from '@/lib/immortal'
import { immortalFooterOf } from '@/lib/immortalFooter'
import { immortalDayOf, immortalDayOpen, immortalNavDays, immortalTurns } from '@/lib/immortalShared'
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
  const record = await readImmortalRecord()
  const [page, resources] = await Promise.all([
    loadImmortalDay(shown, record),
    immortalResources(),
  ])
  return (
    <Immortal
      page={page}
      turns={immortalTurns(shown, today)}
      today={today}
      days={immortalNavDays(today, editor)}
      editor={editor}
      signedIn={editor || Boolean(session?.user)}
      resources={resources}
      edits={immortalFooterOf(record.footer)}
    />
  )
}
