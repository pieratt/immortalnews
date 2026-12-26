import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { getArtifactUser } from '@/lib/artifactAuth'
import { ARTIFACT_TYPE_LABELS, isArtifactPostType } from '@/lib/artifactTypes'
import { WWWISH_PREFIX } from '@/lib/sandRoutes'
import {
  EMPTY_REACTIONS,
  artifactReactionCounts,
  urlReactionCounts,
} from '@/lib/sandReactions'
import ArtifactTypeIcon from '../ArtifactTypeIcon'
import ReactionButtons from '../ReactionButtons'
import LocalBookmarks from '../LocalBookmarks'
import SandSiteChatsNav from '../SandSiteChatsNav'
import '../sand.css'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Bookmarks',
  description: 'Everything you have bookmarked on Wvrld.',
}

/** Bookmarks saved locally for everyone, with legacy account sync when present. */
export default async function SandLibraryPage() {
  const viewer = await getArtifactUser()

  const saves = viewer
    ? await prisma.collect.findMany({
        where: {
          userId: viewer.id,
          OR: [{ artifactId: { not: null } }, { urlId: { not: null } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          id: true,
          createdAt: true,
          artifact: {
            select: {
              id: true,
              title: true,
              slug: true,
              type: true,
              userProfile: { select: { username: true, slug: true } },
            },
          },
          savedUrl: {
            select: { url: true, title: true, domain: true, image1: true },
          },
        },
      })
    : []

  const savedThings = saves.filter(save => save.artifact)
  const savedLinks = saves.filter(save => save.savedUrl)
  const serverBookmarkKeys = [
    ...savedThings.map(save => `artifact:${save.artifact!.id}`),
    ...savedLinks.map(save => `url:${save.savedUrl!.url}`),
  ]
  const [thingReactions, linkReactions] = await Promise.all([
    artifactReactionCounts(savedThings.map(save => save.artifact!.id), viewer?.id),
    urlReactionCounts(savedLinks.map(save => save.savedUrl!.url), viewer?.id),
  ])

  return (
    <main className="public-thing-shell chat-only is-nav-collapsed">
      <aside className="public-thing-projects">
        <div className="sand-projects-scroll">
          <SandSiteChatsNav active="bookmarks" />
        </div>
      </aside>

      <section className="public-chat-stage sand-front-stage" data-theme="front">
        <div className="public-chat-page sand-site-page">
          <header className="sand-site-page-head">
            <h1>Bookmarks</h1>
            <p>
              {viewer
                ? saves.length
                  ? `${saves.length} synced bookmark${saves.length === 1 ? '' : 's'}, plus bookmarks stored in this browser.`
                  : 'Bookmarks are stored in this browser.'
                : 'Bookmarks are stored in this browser — no account required.'}
            </p>
          </header>

          <LocalBookmarks excludeKeys={serverBookmarkKeys} />

          {savedThings.length > 0 && (
            <section className="sand-site-section" aria-label="Bookmarked chats and objects">
              <h2>Chats &amp; objects</h2>
              {savedThings.map(save => {
                const thing = save.artifact!
                const postType = isArtifactPostType(thing.type) ? thing.type : null
                const reactions = thingReactions.get(thing.id) || EMPTY_REACTIONS
                return (
                  <article key={save.id} className="sand-site-row">
                    <span className={`sand-site-row-icon${postType ? ` is-${postType}` : ''}`} aria-hidden="true">
                      {postType ? <ArtifactTypeIcon type={postType} /> : '⬡'}
                    </span>
                    <div className="sand-site-row-copy">
                      <Link href={`${WWWISH_PREFIX}/${thing.userProfile.slug}/${thing.slug}`}>
                        {thing.title}
                      </Link>
                      <small>
                        {postType ? ARTIFACT_TYPE_LABELS[postType] : 'Object'}
                        <span aria-hidden="true"> · </span>
                        @{thing.userProfile.username}
                      </small>
                    </div>
                    <ReactionButtons
                      target="artifact"
                      artifactId={thing.id}
                      likes={reactions.likes}
                      saves={reactions.saves}
                      likedByMe={reactions.likedByMe}
                      savedByMe={reactions.savedByMe}
                    />
                  </article>
                )
              })}
            </section>
          )}

          {savedLinks.length > 0 && (
            <section className="sand-site-section" aria-label="Bookmarked links">
              <h2>Links</h2>
              {savedLinks.map(save => {
                const link = save.savedUrl!
                const reactions = linkReactions.get(link.url) || EMPTY_REACTIONS
                return (
                  <article key={save.id} className="sand-site-row">
                    {link.image1 ? (
                      <img className="sand-site-row-thumb" src={link.image1} alt="" loading="lazy" />
                    ) : (
                      <span className="sand-site-row-icon" aria-hidden="true">↗</span>
                    )}
                    <div className="sand-site-row-copy">
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.title || link.url}
                      </a>
                      <small>{link.domain || new URL(link.url).hostname}</small>
                    </div>
                    <ReactionButtons
                      target="url"
                      url={link.url}
                      likes={reactions.likes}
                      saves={reactions.saves}
                      likedByMe={reactions.likedByMe}
                      savedByMe={reactions.savedByMe}
                    />
                  </article>
                )
              })}
            </section>
          )}
        </div>
      </section>
    </main>
  )
}
