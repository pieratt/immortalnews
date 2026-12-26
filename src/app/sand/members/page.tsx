import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { personalityAura } from '@/lib/personalityAura'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import SandSiteChatsNav from '../SandSiteChatsNav'
import '../sand.css'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Members',
  description: 'Everyone making things on Wvrld.',
}

/** The Members page: everyone here, oldest first. */
export default async function SandMembersPage() {
  const members = await prisma.userProfile.findMany({
    orderBy: { createdAt: 'asc' },
    take: 500,
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      avatarUrl: true,
      createdAt: true,
      _count: { select: { artifacts: true } },
    },
  })

  return (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandSiteChatsNav active="members" />
        </div>
      </aside>

      <section className="public-chat-stage sand-front-stage" data-theme="front">
        <div className="public-chat-page sand-site-page">
          <header className="sand-site-page-head">
            <h1>Members</h1>
            <p>{members.length} member{members.length === 1 ? '' : 's'}.</p>
          </header>

          <section className="sand-site-section" aria-label="All members">
            {members.map(member => {
              const handle = member.slug || member.username
              const displayUsername = sandDisplayUsername(member.username, member.slug)
              const displayTitle = sandDisplayTitle(member.title, member.username, member.slug)
              const avatarUrl = member.avatarUrl
                ? (getOptimizedAvatarUrl(member.avatarUrl, 'small') || member.avatarUrl)
                : null
              return (
                <article key={member.id} className="sand-site-row">
                  <Link
                    className="sand-site-row-avatar"
                    href={`${WWWISH_PREFIX}/${handle}`}
                    aria-label={`View @${displayUsername}'s profile`}
                    style={{ background: personalityAura(handle) }}
                  >
                    {avatarUrl && <img src={avatarUrl} alt="" loading="lazy" />}
                  </Link>
                  <div className="sand-site-row-copy">
                    <Link href={`${WWWISH_PREFIX}/${handle}`}>
                      {displayTitle}
                    </Link>
                    <small>
                      @{displayUsername}
                      {member._count.artifacts > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {member._count.artifacts} thing{member._count.artifacts === 1 ? '' : 's'}
                        </>
                      )}
                    </small>
                  </div>
                </article>
              )
            })}
          </section>
        </div>
      </section>
    </main>
  )
}
