import { notFound, redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getArtifactUser, getArtifactAdminActor, isSiteAdmin } from '@/lib/artifactAuth'
import {
  quoteInclude,
  viewerLikedQuoteIds,
  viewerRepostedQuoteIds,
  oldeAvatarSrc,
  oldeAvatarCropStyle,
  oldeQuotePath,
  oldeProfileHandle,
  oldeThreadGroups,
  isOldeAiHandle,
} from '@/lib/oldeTech'
import {
  isOldeMosaicKind,
  isOldePageDesk,
  oldeCollapseAmazonProducts,
  oldeKind,
  oldeMosaicKindMatches,
  oldeQuoteHasMosaicText,
  oldeQuoteIsMosaicVisual,
  oldeQuoteSourceCredit,
  oldeTumblrAttrs,
  oldeXUserAttrs,
  type OldePageDesk,
} from '@/lib/oldeLinks'
import QuoteCard, { type QuoteWithRefs } from '../../QuoteCard'
import OldePage from '../../OldePage'
import OldeFeedPager from '../../OldeFeedPager'
import OldePostFeature from '../../OldePostFeature'

export const dynamic = 'force-dynamic'

/** Recent window for the permalink grid. The front page loads the whole record. */
const POST_GRID_TAKE = 360

/** Same folder the post lives on, so the grid matches that front-page desk. */
function postDesk(kind: string): OldePageDesk {
  if (kind === 'words') return 'amazon'
  if (isOldePageDesk(kind)) return kind
  return 'tweets'
}

function onPostDesk(quote: QuoteWithRefs, desk: OldePageDesk) {
  const display = quote.repostOf ?? quote
  const kind = oldeKind(display)
  if (desk === 'amazon') {
    return (kind === 'amazon' || kind === 'words') && oldeQuoteHasMosaicText(display)
  }
  if (
    desk === 'chat'
    || desk === 'images'
    || desk === 'pdf'
    || desk === 'gif'
    || desk === 'xusers'
    || desk === 'tumblr'
    || desk === 'wikipedia'
    || desk === 'websites'
    || desk === 'radio'
  ) {
    return kind === desk
  }
  if (!isOldeMosaicKind(desk) || !oldeQuoteIsMosaicVisual(display)) return false
  return oldeMosaicKindMatches(kind, desk)
}

/**
 * Permalink: the post as a centered picture (a carousel in one row),
 * then the front-page mosaic of recent posts from the same folder.
 * Repost URLs land on the original. Queue drafts keep the ledger.
 */
export default async function OldeQuotePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: rawId } = await params
  const id = Number.parseInt(rawId, 10)
  if (!Number.isFinite(id)) notFound()

  const quote = await prisma.quote.findUnique({ where: { id }, include: quoteInclude })
  const viewer = await getArtifactUser()
  const admin = isSiteAdmin(viewer)
  const queueAdmin = Boolean(await getArtifactAdminActor())
  const queueDraft = quote?.visibility === 'private' && Boolean(quote.queueFrom)
  if (!quote) notFound()
  if (quote.visibility !== 'public' && !(queueDraft && queueAdmin)) notFound()
  if (quote.repostOfId) redirect(oldeQuotePath(quote.repostOfId))

  const isMember = Boolean(viewer?.email && viewer?.profile)
  const viewerProfile = viewer?.profile ?? null
  const viewerHandle = viewerProfile ? oldeProfileHandle(viewerProfile) : null

  if (queueDraft) {
    const ancestors: QuoteWithRefs[] = []
    let parentId = quote.replyToId
    for (let hop = 0; parentId && hop < 12; hop++) {
      const parent = await prisma.quote.findUnique({
        where: { id: parentId },
        include: quoteInclude,
      })
      if (!parent || parent.visibility !== 'public') break
      ancestors.unshift(parent)
      parentId = parent.replyToId
    }

    const replies = await prisma.quote.findMany({
      where: { replyToId: quote.id, visibility: 'public' },
      include: quoteInclude,
      orderBy: { createdAt: 'asc' },
    })

    const everyQuote = [...ancestors, quote, ...replies]
    const displayIds = [...new Set(everyQuote.map(q => q.repostOfId ?? q.id))]
    const [likedIds, repostedIds] = await Promise.all([
      viewerLikedQuoteIds(isMember ? viewer!.id : null, displayIds),
      viewerRepostedQuoteIds(isMember ? viewer!.id : null, displayIds),
    ])
    const queuePoster = viewerProfile
      ? {
          handle: viewerHandle!,
          name: viewerProfile.title ?? null,
          src: oldeAvatarSrc(viewerProfile),
          style: oldeAvatarCropStyle(viewerProfile),
        }
      : null

    const card = (entry: QuoteWithRefs, inThread: boolean) => {
      const displayId = entry.repostOfId ?? entry.id
      return (
        <QuoteCard
          key={entry.id}
          quote={entry}
          likedByViewer={likedIds.has(displayId)}
          repostedByViewer={repostedIds.has(displayId)}
          canDelete={isMember && (entry.userId === viewer!.id || admin)}
          viewerCanAct={isMember}
          inThread={inThread}
          queueMode={entry.id === quote.id}
          queuePoster={queuePoster}
          viewerHandle={viewerHandle}
          viewerName={viewerProfile?.title ?? null}
        />
      )
    }

    return (
      <>
        <div className="olde-feed">
          <div className="olde-thread is-page">
            {ancestors.map(ancestor => card(ancestor, ancestors[0] !== ancestor))}
            {card(quote, ancestors.length > 0)}
            {replies.length > 0 && (
              <div className="olde-thread-replies">{replies.map(reply => card(reply, true))}</div>
            )}
          </div>
        </div>
      </>
    )
  }

  const display = quote.repostOf ?? quote
  const desk = postDesk(oldeKind(display))
  const loaded = await prisma.quote.findMany({
    where: { visibility: 'public', id: { not: quote.id } },
    include: quoteInclude,
    orderBy: { createdAt: 'desc' },
    take: POST_GRID_TAKE,
  })
  const related = oldeCollapseAmazonProducts(
    loaded.filter(entry => entry.repostOfId !== quote.id && !isOldeAiHandle(oldeProfileHandle(entry.userProfile))),
  ).filter(entry => onPostDesk(entry, desk))
  const groups = oldeThreadGroups(related)
  const displayIds = [...new Set([quote.id, ...related.map(entry => entry.repostOfId ?? entry.id)])]
  const [likedIds, repostedIds] = await Promise.all([
    viewerLikedQuoteIds(isMember ? viewer!.id : null, displayIds),
    viewerRepostedQuoteIds(isMember ? viewer!.id : null, displayIds),
  ])

  const card = (entry: QuoteWithRefs, inThread = false) => {
    const displayId = entry.repostOfId ?? entry.id
    return (
      <QuoteCard
        key={entry.id}
        quote={entry}
        likedByViewer={likedIds.has(displayId)}
        repostedByViewer={repostedIds.has(displayId)}
        canDelete={isMember && (entry.userId === viewer!.id || admin)}
        viewerCanAct={isMember}
        inThread={inThread}
        viewerHandle={viewerHandle}
        viewerName={viewerProfile?.title ?? null}
      />
    )
  }

  return (
    <OldePage view="mosaic" lockView sinceId={0} fresh={false}>
      <OldePostFeature
        quote={display}
        plate={card(quote)}
        desk={desk}
        marks={{
          quoteId: display.id,
          likeCount: display._count.quoteLikes,
          replyCount: display._count.replies,
          repostCount: display._count.reposts,
          liked: likedIds.has(display.id),
          reposted: repostedIds.has(display.id),
          canDelete: isMember && (quote.userId === viewer!.id || admin),
          viewerCanAct: isMember,
          handle: oldeProfileHandle(display.userProfile),
          avatarSrc: oldeAvatarSrc(display.userProfile ?? {}),
          avatarStyle: oldeAvatarCropStyle(display.userProfile),
        }}
      />
      <div className="olde-feed">
        <OldeFeedPager view="mosaic" lockView desk={desk} hideIds={[quote.id]}>
          {groups.map(group => (
            <div
              key={group.root.id}
              className="olde-thread"
              data-olde-quote={group.root.id}
              data-olde-visual={oldeQuoteIsMosaicVisual(group.root.repostOf ?? group.root) ? '1' : '0'}
              data-olde-kind={oldeKind(group.root.repostOf ?? group.root)}
              data-olde-src={oldeQuoteSourceCredit(group.root.repostOf ?? group.root)?.slug}
              data-olde-member={oldeProfileHandle(group.root.userProfile)}
              data-olde-text={oldeQuoteHasMosaicText(group.root.repostOf ?? group.root) ? '1' : '0'}
              {...oldeXUserAttrs(group.root.repostOf ?? group.root)}
              {...oldeTumblrAttrs(group.root.repostOf ?? group.root)}
            >
              {card(group.root)}
              {group.replies.length > 0 && (
                <div className="olde-thread-replies">
                  {group.replies.map(reply => card(reply, true))}
                </div>
              )}
            </div>
          ))}
        </OldeFeedPager>
      </div>
    </OldePage>
  )
}
