import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { canEditMakerAesthetic } from '@/lib/makerSettingsAuth'
import { personalityAura } from '@/lib/personalityAura'
import { loadSandActivityFeed } from '@/lib/sandActivity'
import { sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import AccountNook from '../../AccountNook'
import ActivityFeed from '../../ActivityFeed'
import MakerThemeSettings from '../../MakerThemeSettings'
import { ColumnMasthead } from '../../SandMasthead'
import SandNavLinks from '../../SandNavLinks'
import { loadSandNavCounts, sandNavIdsFromCounts } from '../../sandNavCounts'
import '../../sand.css'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  return {
    title: `@${handle} • Activity`,
    description: `Activity by and about @${handle} on Wvrld.`,
  }
}

/** Per-profile activity: everything by or about this maker. */
export default async function SandProfileActivityPage({
  params,
}: {
  params: Promise<{ handle: string }>
}) {
  const { handle } = await params
  const viewer = await getArtifactUser()
  const profile = await prisma.userProfile.findFirst({
    where: {
      OR: [{ slug: handle.toLowerCase() }, { username: handle.toLowerCase() }],
    },
    select: {
      id: true,
      username: true,
      slug: true,
      title: true,
      description: true,
      website: true,
      location: true,
      avatarUrl: true,
      makerAesthetic: true,
      user: { select: { email: true } },
    },
  })
  if (!profile) notFound()

  const privileged = viewer?.role === 'owner'
    || viewer?.role === 'admin'
    || (viewer?.profile?.slug || viewer?.profile?.username || '').toLowerCase() === 'pieratt'
  const switchProfiles = privileged
    ? await prisma.userProfile.findMany({
        orderBy: [{ title: 'asc' }, { username: 'asc' }],
        take: 200,
        select: { username: true, slug: true, title: true, avatarUrl: true },
      })
    : []

  const [rows, navCounts] = await Promise.all([
    loadSandActivityFeed({ aboutProfileId: profile.id, take: 100 }),
    loadSandNavCounts({ userProfileId: profile.id }),
  ])
  const aesthetic = normalizeAesthetic(profile.makerAesthetic || null, profile.slug || profile.username)
  const canEditTheme = canEditMakerAesthetic({ viewer, targetProfile: profile })
  const displayUsername = sandDisplayUsername(profile.username, profile.slug)

  return (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandNavLinks
            hideHome
            homeBrand="wordmark"
            only={sandNavIdsFromCounts(navCounts)}
            counts={navCounts}
            leading={(
              <>
                <ColumnMasthead
                  href={`${WWWISH_PREFIX}/${profile.slug}`}
                  name={sandDisplayTitle(profile.title, profile.username, profile.slug)}
                  subtitle={`@${displayUsername}`}
                  avatarUrl={profile.avatarUrl ? (getOptimizedAvatarUrl(profile.avatarUrl, 'medium') || profile.avatarUrl) : null}
                  aura={personalityAura(profile.slug || profile.username)}
                  bio={profile.description}
                />
                <nav className="sand-nav-links sand-profile-activity-nav" aria-label="Profile views">
                  <Link href={`${WWWISH_PREFIX}/${profile.slug}`} className="sand-nav-row">
                    <span className="sand-nav-row-icon" aria-hidden="true">○</span>
                    <strong>Chats</strong>
                  </Link>
                  <Link
                    href={`${WWWISH_PREFIX}/${profile.slug}/activity`}
                    className="sand-nav-row active"
                    aria-current="page"
                  >
                    <span className="sand-nav-row-icon is-activity" aria-hidden="true">∿</span>
                    <strong>Activity</strong>
                  </Link>
                </nav>
              </>
            )}
          />
        </div>
        <AccountNook
          username={displayUsername}
          slug={profile.slug || profile.username}
          title={sandDisplayTitle(profile.title, profile.username, profile.slug)}
          avatarUrl={profile.avatarUrl}
          switchProfiles={switchProfiles}
        >
          <MakerThemeSettings
            handle={profile.slug || profile.username}
            initialAesthetic={aesthetic}
            canEdit={canEditTheme}
            isSignedIn={Boolean(viewer?.email)}
            accountEmail={canEditTheme ? profile.user.email : null}
            avatarUrl={profile.avatarUrl}
            initialTitle={profile.title}
            initialDescription={profile.description}
            initialLocation={profile.location}
            initialWebsite={profile.website}
            showWhenLocked
            compact
          />
        </AccountNook>
      </aside>

      <section className="public-chat-stage sand-front-stage sand-profile-stage" data-theme="front">
        <div className="public-chat-page sand-site-page">
          <header className="sand-site-page-head">
            <h1>Activity</h1>
            <p>By and about @{displayUsername}.</p>
          </header>
          <ActivityFeed rows={rows} emptyLabel={`No activity for @${displayUsername} yet.`} />
        </div>
      </section>
    </main>
  )
}
