import { getServerSession } from 'next-auth'
import { notFound } from 'next/navigation'
import { getArtifactAdminActor } from '@/lib/artifactAuth'
import { authOptions } from '@/lib/auth'
import { loadImmortal } from '@/lib/immortal'
import { IMMORTAL_NAV_DAYS, immortalDayOf, immortalDays, immortalFront } from '@/lib/immortalShared'
import Immortal from './Immortal'

/**
 * One day's page. With no day named it is the front page: the newest
 * day that has anything on it, which is today whenever today does.
 */
export default async function ImmortalDay({ day }: { day: string | null }) {
  const today = immortalDayOf(new Date())
  const [items, editor, session] = await Promise.all([
    loadImmortal(today),
    getArtifactAdminActor(),
    getServerSession(authOptions),
  ])
  const days = immortalDays(items)
  if (day && !days.includes(day)) notFound()
  const shown = day ?? days[0] ?? today
  return (
    <Immortal
      front={immortalFront(items.filter(item => item.day === shown))}
      day={shown}
      today={today}
      days={days.slice(0, IMMORTAL_NAV_DAYS)}
      editor={Boolean(editor)}
      signedIn={Boolean(session?.user)}
    />
  )
}
