import { getArtifactUser } from '@/lib/artifactAuth'
import { getOptimizedAvatarUrl } from '@/lib/cloudinary'
import { normalizeAesthetic } from '@/lib/makerAesthetic'
import { personalityAura } from '@/lib/personalityAura'
import { prisma } from '@/lib/prisma'
import { getSiteProfile, sandDisplayTitle, sandDisplayUsername } from '@/lib/siteProfile'
import AccountNook from '../AccountNook'
import ChatComposer from '../ChatComposer'
import SandSiteChatsNav from '../SandSiteChatsNav'
import '../sand.css'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'New Postcard',
}

export default async function NewChatPage() {
  const viewer = await getArtifactUser()
  const profile = viewer?.profile || await getSiteProfile()
  if (!profile) return null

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
  const avatar = profile?.avatarUrl
    ? (getOptimizedAvatarUrl(profile.avatarUrl, 'small') || profile.avatarUrl)
    : null
  const aura = personalityAura(profile?.slug || profile?.username || 'sand-guest')
  const aesthetic = normalizeAesthetic(
    profile?.makerAesthetic || null,
    profile?.slug || profile?.username,
  )
  const displayTitle = sandDisplayTitle(profile.title, profile.username, profile.slug)
  const displayUsername = sandDisplayUsername(profile.username, profile.slug)

  return (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandSiteChatsNav active="home" />
        </div>
        <AccountNook
          username={displayUsername}
          slug={profile.slug || profile.username}
          title={displayTitle}
          avatarUrl={profile.avatarUrl}
          switchProfiles={switchProfiles}
        />
      </aside>

      <section
        className="public-chat-stage sand-front-stage sand-profile-stage sand-new-chat-stage"
        data-theme="front"
      >
        <div className="public-chat-page">
          <div className="sand-front-composer sand-new-page-composer">
            <div className="sand-front-composer-form">
              <ChatComposer
                variant="front"
                userAvatarUrl={avatar}
                userHandle={displayUsername}
                userAura={aura}
                aiFacet={aesthetic.aiFacet}
                accessLocked={!viewer?.email}
              />
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
