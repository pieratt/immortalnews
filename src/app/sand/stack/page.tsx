import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { defaultAvatarDataUri } from '@/lib/defaultAvatar'
import { personalityAura } from '@/lib/personalityAura'
import { extractPostcardUrlsFromHtml } from '@/lib/postcardDocument'
import { asSandStateData } from '@/lib/sandState'
import { getSiteProfile, sandDisplayUsername } from '@/lib/siteProfile'
import StackView from './StackView'
import { loadStackItems } from './stackItems'
import '../sand.css'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Stack',
  description: 'Vertical postcard stack front page test.',
}

/**
 * /stack — front-page prototype: the wordmark masthead over the stack's
 * top, the newest live postcards cycling vertically WITHOUT looping, and
 * the rest of the front page (tagline, members grid, stats, footer) in
 * normal flow below — reached by scrolling on past the last card.
 */
export default async function SandStackPage() {
  const [items, siteProfile, members, statCards] = await Promise.all([
    loadStackItems(),
    getSiteProfile(),
    prisma.userProfile.findMany({
      orderBy: { id: 'asc' },
      select: { username: true, slug: true, avatarUrl: true },
    }),
    prisma.artifact.findMany({
      where: {
        type: 'postcard',
        visibility: 'public',
        publishedRevisionId: { not: null },
        hiddenFromHome: false,
      },
      select: {
        publishedRevision: { select: { source: true } },
        state: { select: { data: true } },
      },
    }),
  ])

  const homeStats = { postcards: statCards.length, links: 0, sends: 0 }
  for (const card of statCards) {
    homeStats.links += extractPostcardUrlsFromHtml(card.publishedRevision?.source || '').length
    const sends = asSandStateData(card.state?.data).sends
    if (typeof sends === 'number' && Number.isFinite(sends)) homeStats.sends += sends
  }

  const tagline = siteProfile?.description?.trim() || ''

  return (
    <StackView items={items} loop={false}>
      {/* The last of the page draws up once the stack runs out. */}
      <div className="sand-vstack-below">
        {tagline && <h2 className="sand-home-tagline">{tagline}</h2>}
        {members.length > 0 && (
          <div className="sand-home-members" aria-label="Members">
            {members.map(member => {
              const handle = member.slug || member.username
              const name = `@${sandDisplayUsername(member.username, member.slug)}`
              return (
                <Link
                  key={handle}
                  className="sand-home-member"
                  href={`${WWWISH_PREFIX}/${handle}`}
                  aria-label={name}
                >
                  <span
                    className={`sand-home-member-face${member.avatarUrl ? '' : ' is-default'}`}
                    style={{ background: personalityAura(handle) }}
                    aria-hidden="true"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={member.avatarUrl
                        ? (getOptimizedAvatarUrl(member.avatarUrl, 'small') || member.avatarUrl)
                        : defaultAvatarDataUri(handle)}
                      alt=""
                      loading="lazy"
                    />
                  </span>
                  <span className="sand-home-member-name">{name}</span>
                </Link>
              )
            })}
          </div>
        )}
        <div className="sand-home-stats" aria-label="Site stats">
          <div className="sand-home-stat">
            <b>{homeStats.postcards.toLocaleString('en-US')}</b>
            <span>{homeStats.postcards === 1 ? 'postcard' : 'postcards'}</span>
          </div>
          <div className="sand-home-stat">
            <b>{homeStats.links.toLocaleString('en-US')}</b>
            <span>{homeStats.links === 1 ? 'link' : 'links'}</span>
          </div>
          <div className="sand-home-stat">
            <b>{homeStats.sends.toLocaleString('en-US')}</b>
            <span>{homeStats.sends === 1 ? 'send' : 'sends'}</span>
          </div>
        </div>
        <footer className="sand-home-footer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="sand-home-footer-mark"
            src="/wvrld-chrome.svg"
            alt=""
            width={100}
            height={47}
          />
          <p className="sand-home-footer-text">Beautiful internet • No © Aenternet 2029</p>
        </footer>
      </div>
    </StackView>
  )
}
