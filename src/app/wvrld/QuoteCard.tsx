'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Prisma } from '@prisma/client'
import {
  quoteInclude,
  oldeAvatarSrc,
  oldeAvatarCropStyle,
  oldeProfilePath,
  oldeQuotePath,
  oldeAuthorPath,
  oldeWorkPath,
  oldeDate,
  oldeWhen,
  formatOldeYear,
  OLDE_YEAR_MAX,
  isOldeAiHandle,
  oldeAspectByHandle,
  oldeProfileHandle,
  oldeMarkedName,
  oldePrefixedHandle,
  oldePosterHandles,
  oldeSourceFace,
  OLDE_CHANNELS,
  oldeCanPostAsRadios,
  OLDE_PICTURE_LAYOUTS,
  OLDE_PICTURE_LAYOUT_LABELS,
  OLDE_PICTURE_EXPAND_MAX,
  oldePackColumnMajor,
  oldeGalleryCols,
  resolveOldePictureLayout,
  type OldePictureLayout,
  looksLikeQuotedPassage,
} from '@/lib/oldeTechShared'
import {
  parseOldeLinks,
  quoteHasLinks,
  appendMissingOldeUrls,
  oldeEmbedFor,
  oldeInstagramShortcode,
  oldeInstagramStill,
  oldeInstagramStillHref,
  isOldeInstagramCdnUrl,
  oldeLinkTitle,
  oldeCardUrlLabel,
  oldeChatWindowTitle,
  oldeWikipediaTitle,
  oldeWebsiteTitle,
  oldeXProfileHandle,
  isOldeChatUrl,
  isOldeKind,
  isOldePdfUrl,
  isOldeWikipediaUrl,
  isOldeImageUrl,
  isOldeExplicitGifFileUrl,
  oldeExplicitRasterUrls,
  oldeFaviconSrc,
  oldeQuotePictures,
  oldeQuoteMediaPictures,
  oldePicturesMatch,
  oldePictureSourceUrl,
  oldeQuoteOutboundUrl,
  oldeAmazonBookHref,
  oldeAmazonLinkFace,
  oldePlayableUrls,
  oldePassageTexts,
  isOldePassageLink,
  isOldePlayableUrl,
  oldeStripVideoPosters,
  oldeQuoteSocialSource,
  oldeQuoteInstagramHealLink,
  oldeTweetFaceStills,
  oldePostFeatureStills,
  oldeKind,
  isOldeTweetUrl,
  isOldeYoutubeUrl,
  oldeYoutubeVideoId,
  isOldeSpotifyUrl,
  oldeSpotifyDisplayTitle,
  isOldeAmazonUrl,
  OLDE_TUMBLR_SHEET,
  tumblrSquareRows,
  type OldeKind,
  type OldeLink,
  type OldeTweet,
} from '@/lib/oldeLinks'

import OldeRadioCard from './OldeRadioCard'
import { isVvorldwideUrl } from '@/lib/vvorldwide'
import {
  OLDE_HIGHLIGHT_EVENT,
  oldeHighlightVars,
  resolveOldeHighlight,
  isOldeKindleCard,
  type OldeHighlight,
} from './oldeHighlight'
import OldeAmazonCover from './OldeAmazonCover'
import OldeStarRating from './OldeStarRating'
import { snapshotOldeQuote } from '@/lib/oldeUndo'
import { OLDE_POSTED_EVENT, submitOldeEmend, type OldeEmend } from './oldeSubmission'
import { OLDE_EMEND_PASTE_EVENT, type OldeComposeDetail } from './oldeCompose'
import { OLDE_TRY_UNDO_EVENT, pushOldeUndo } from './oldeUndo'
import { oldePostedPictureUrl } from '@/lib/cloudinary'
import { prepareOldeUpload } from './oldeImageFile'
import { oldeFollowPeek, type OldePeekPlacement } from './oldePeek'
import {
  GENERATION_STOPPED_EVENT,
  finishGenerationActivity,
  oldeExpandArtifactId,
  startGenerationActivity,
} from '@/lib/generationActivity'
import QuoteActions, { type OldeProfileDeskMenu } from './QuoteActions'
import { announceOldeFeedRemove } from './oldePendingPost'
import OldeQueueChoice from './OldeQueueChoice'
import QuoteComposer from './QuoteComposer'
import OldeLinkList from './OldeLinkList'
import OldeInstagram from './OldeInstagram'
import OldeSpotifyCover from './OldeSpotifyCover'
import OldeYoutubeCover from './OldeYoutubeCover'
import OldeTabFolder from './OldeTabFolder'
import { MOSAIC_APP_FACE } from './OldeFeedTabs'
import OldePicRemove from './OldePicRemove'
import OldeImagePeek from './OldeImagePeek'
import OldeFeatureRow, { oldePictureFrame } from './OldeFeatureRow'
import OldeWindow from './OldeWindow'
import { useOldeAmazonCatalog, useOldeAspectOwner, useOldeView } from './oldeView'
import { oldeDeskHref, useOldeDesk } from './oldeDeskLive'
import { oldeDeskFromSlug } from '@/lib/oldeDeskSlugs'
import type { OldeGridMove } from '@/lib/oldeGridOrder'
import {
  beginOldeQueueDrag,
  endOldeQueueDrag,
  peekOldeQueueDrag,
  sourceHasRemainder,
  OLDE_QUEUE_ITEM_MOVED,
  type OldeQueueDrag,
} from './oldeQueueDrag'
export type QuoteWithRefs = Prisma.QuoteGetPayload<{ include: typeof quoteInclude }>

/** Display name on a post: title if it is a real name, else a capital handle. */
function creditDisplayName(title: string | null | undefined, handle: string) {
  const trimmed = (title || '').trim()
  if (!trimmed || trimmed.toLowerCase() === handle.toLowerCase()) {
    return handle ? handle.charAt(0).toUpperCase() + handle.slice(1) : ''
  }
  return oldeMarkedName(trimmed, handle)
}
function remarkUrlLabel(url: string): string {
  const bare = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')
  return bare.length > 32 ? `${bare.slice(0, 32)}…` : bare
}

/** The tab verbs — Type files the entry under Read / Watch / Listen / Look. */
const TYPE_TABS = [
  { kind: 'words', label: 'Read' },
  { kind: 'video', label: 'Watch' },
  { kind: 'music', label: 'Listen' },
  { kind: 'images', label: 'Look' },
] as const


type Draft = {
  text: string
  comment: string
  authorName: string
  workTitle: string
  workKind: string
  workYear: string
  citation: string
  /** Category override ('' = auto: picture → Images, links sniff, else Words). */
  kind: string
  /** Picture entry: the posted image. Empty string means remove. Synced to imageUrls[0]. */
  imageUrl: string
  /** Posted pictures in display order — lead plus companions. */
  imageUrls: string[]
  /** Work cover / book jacket. Empty string means remove. */
  workImageUrl: string
  /** House account this post should belong to after save. */
  postAs: string
}

function sourceLink(href: string | undefined, children: ReactNode) {
  if (!href) return children
  if (/^https?:\/\//i.test(href)) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="olde-quote-card-source-link"
        onClick={event => event.stopPropagation()}
      >
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className="olde-quote-card-source-link">
      {children}
    </Link>
  )
}

/** Speaker / author tucked into the highlighter card's bottom-right. */
function QuoteCardSource({
  name,
  meta,
  nameHref,
  metaHref,
}: {
  name: string
  meta?: string | null
  nameHref?: string
  metaHref?: string
}) {
  const nameNode = sourceLink(nameHref, name)
  const metaNode = meta ? sourceLink(metaHref, meta) : null
  return (
    <span className="olde-quote-card-source">
      <span className="olde-quote-card-source-name">{nameNode}</span>
      {metaNode ? <span className="olde-quote-card-source-meta">{metaNode}</span> : null}
    </span>
  )
}

const ACTIVITY_FALLBACK: Partial<Record<OldeKind, string>> = {
  tweets: 'Added a post',
  instagram: 'Added a photo',
  music: 'Added a song',
  video: 'Added a video',
  images: 'Added a picture',
  gif: 'Added a GIF',
  amazon: 'Added a book',
  words: 'Added a passage',
  websites: 'Added a link',
  pdf: 'Added a PDF',
  chat: 'Added a chat',
  wikipedia: 'Added an article',
  tumblr: 'Added a post',
  xusers: 'Added a profile',
  radio: 'Added a station',
}

/** The folder a filing landed in, as a reader would say it. */
const ACTIVITY_PLACE: Partial<Record<OldeKind, string>> = {
  tweets: 'X',
  instagram: 'Instagram',
  music: 'Spotify',
  video: 'YouTube',
  images: 'jpg',
  gif: 'GIF',
  amazon: 'Amazon',
  words: 'Amazon',
  websites: 'www',
  pdf: 'PDF',
  chat: 'Chat',
  wikipedia: 'Wikipedia',
  tumblr: 'Tumblr',
  xusers: 'Profiles',
  radio: 'VVorldwide',
}

function clipActivity(value: string | null | undefined, max = 90) {
  const text = (value || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return ''
  if (/^(instagram|twitter|x|spotify|youtube|amazon|tumblr|wikipedia|chatgpt)$/i.test(text)) return ''
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

/**
 * What a Latest row says was filed: a title when the thing has one
 * ("Jungle", "Trickster Makes This World"), otherwise a noun phrase
 * ("a post by @nasa"). The content itself stays in the preview.
 */
function oldeActivityObject(input: {
  kind: OldeKind
  profileName: string | null
  workTitle?: string | null
  links: OldeLink[]
  tweet?: OldeTweet | null
  chat: OldeLink | null
  wikipedia: OldeLink | null
  website: OldeLink | null
  pdf: OldeLink | null
  radio: OldeLink | null
}): { lead: string; text: string } {
  const { kind } = input
  const titled = (text: string) => ({ lead: '', text })
  const noun = ACTIVITY_FALLBACK[kind]?.replace(/^Added /, '') || 'something'
  const fallback = { lead: noun, text: '' }

  if (kind === 'tweets' || kind === 'instagram') {
    const by = kind === 'tweets'
      ? input.tweet?.handle?.trim()
      : input.links.find(link => link.instagram?.handle)?.instagram?.handle?.trim()
    return by ? { lead: `${noun} by`, text: `@${by}` } : fallback
  }
  if (kind === 'xusers') {
    const name = clipActivity(input.profileName)
    return name ? titled(name) : fallback
  }
  let title = ''
  if (kind === 'music') {
    const spotify = input.links.find(link => isOldeSpotifyUrl(link.url))
    title = clipActivity(oldeSpotifyDisplayTitle(spotify ? oldeLinkTitle(spotify) : ''))
  } else if (kind === 'video') {
    const watch = input.links.find(link => oldeYoutubeVideoId(link.url))
    title = clipActivity(watch ? oldeLinkTitle(watch).replace(/\s*[-|–—]\s*YouTube$/i, '') : '')
  } else if (kind === 'amazon' || kind === 'words') {
    const linked = input.links.find(link => isOldeAmazonUrl(link.url))?.title
    title = clipActivity(
      (input.workTitle || linked || '')
        .replace(/^amazon\.com:\s*/i, '')
        .replace(/\s*:\s*kindle store$/i, '')
        .replace(/\s*[-–—|]\s*kindle edition\b[\s\S]*$/i, '')
        .replace(/\s+(kindle\s+)?e-?book\b[\s\S]*$/i, '')
        .replace(/\s+,\s[\s\S]*$/, '')
        .replace(/^([^:]{4,}):\s[\s\S]*$/, '$1'),
    )
  } else if (kind === 'chat' && input.chat) {
    title = clipActivity(oldeChatWindowTitle(input.chat))
  } else if (kind === 'wikipedia' && input.wikipedia) {
    title = clipActivity(oldeWikipediaTitle(input.wikipedia))
  } else if (kind === 'websites' && input.website) {
    title = clipActivity(oldeWebsiteTitle(input.website))
  } else if (kind === 'pdf' && input.pdf) {
    title = clipActivity(oldeLinkTitle(input.pdf))
  } else if (kind === 'radio' && input.radio) {
    title = clipActivity(oldeLinkTitle(input.radio))
  } else if (kind === 'tumblr') {
    const tumblr = input.links.find(link => link.tumblr)
    title = clipActivity(tumblr?.tumblr?.title || tumblr?.title)
  }
  return title ? titled(title) : fallback
}

function ActivityShell({
  activity,
  meta,
  children,
}: {
  activity: boolean
  meta: ReactNode
  children: ReactNode
}) {
  if (!activity) return children
  return (
    <>
      {meta}
      <div className="olde-activity-thumb">{children}</div>
    </>
  )
}

/** Same lozenge the mega nav uses for a desk, small enough for a hover mark.
    `avatar` is that mark as a circle beside the poster — the folder's
    color and glyph, without the folder shape. */
function MosaicFolder({
  kind,
  href,
  label,
  avatar = false,
  row = false,
}: {
  kind: OldeKind
  href?: string | null
  label: string
  avatar?: boolean
  /** Inline in an activity row, linking to the folder on this site. */
  row?: boolean
}) {
  const face = MOSAIC_APP_FACE[kind]
  const channel = OLDE_CHANNELS.find(row => row.kind === kind)
  if (!face && !channel) return null
  const emoji =
    kind === 'websites' ? '🌐'
    : kind === 'gif' ? 'GIF'
    : kind === 'xusers' ? '@'
    : row && kind === 'radio' ? 'VV'
    : undefined
  const icon = emoji || kind === 'images' ? undefined : face?.icon
  const faceNode = (
    <OldeTabFolder
      id={`${row ? 'activity' : avatar ? 'kind' : 'mosaic'}-${kind}`}
      brand={channel?.folder ?? channel?.brand ?? '#333'}
      icon={icon}
      emoji={emoji}
      wash={face?.wash ?? channel?.folder}
      tilt={false}
      outline={false}
      shape="lozenge"
    />
  )
  const className = row
    ? `olde-mosaic-x olde-activity-folder is-${kind}`
    : avatar
      ? `olde-mosaic-kind is-${kind}`
      : `olde-mosaic-x is-${kind}`
  if (!href) return <span className={className}>{faceNode}</span>
  if (row) {
    return (
      <Link href={href} className={className} aria-label={label} onClick={event => event.stopPropagation()}>
        {faceNode}
      </Link>
    )
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={className}
      aria-label={label}
      onClick={avatar ? event => event.stopPropagation() : undefined}
    >
      {faceNode}
    </a>
  )
}

/**
 * Tweet extract: stills (photos or the clip poster) plus the words.
 * Native X video is a still that opens the permalink — no player.
 */
function OldeTweetExtract({
  link,
  quoteId,
  markStyle,
  mosaicX = false,
  mosaicHref,
  mosaicPoster,
  mosaicKind,
  mosaicPost,
  mosaicTools,
  onPictureClick,
  videoOnly = false,
  hiddenPhotos,
  onRemovePhoto,
  onBrokenPhoto,
  removeBusy = false,
}: {
  link: OldeLink
  quoteId?: number
  markStyle: ReturnType<typeof oldeHighlightVars>
  mosaicX?: boolean
  mosaicHref?: string | null
  mosaicPoster?: ReactNode
  mosaicKind?: ReactNode
  mosaicPost?: ReactNode
  mosaicTools?: (src?: string) => ReactNode
  onPictureClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void
  videoOnly?: boolean
  hiddenPhotos?: string[]
  onRemovePhoto?: (src: string) => void
  onBrokenPhoto?: (src: string) => void
  removeBusy?: boolean
}) {
  const tweet = link.tweet
  const stored = videoOnly ? [] : oldeTweetFaceStills(link)
  const [stills, setStills] = useState(stored)
  const needsHeal = Boolean(tweet?.video) && stored.length === 0 && !videoOnly

  useEffect(() => {
    setStills(videoOnly ? [] : oldeTweetFaceStills(link))
  }, [link, videoOnly])

  useEffect(() => {
    if (!needsHeal || !quoteId) return
    let cancelled = false
    void fetch(`/api/quotes/tweet-still?id=${quoteId}`)
      .then(res => (res.ok ? res.json() : null))
      .then((data: { poster?: string | null } | null) => {
        const next = data?.poster?.trim()
        if (!cancelled && next) setStills([next])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [needsHeal, quoteId])

  const shown = stills.filter(
    src => !(hiddenPhotos ?? []).some(hidden => oldePicturesMatch(hidden, src)),
  )

  if (!tweet) return null
  const tweetHref = mosaicHref || link.url
  const xMark = mosaicX ? (
    <MosaicFolder kind="tweets" href={tweetHref} label="Open on X" />
  ) : null

  return (
    <figure className="olde-tweet">
      {shown.length ? (
        <div className={`olde-tweet-photos${shown.length > 1 ? ' is-gallery' : ''}`}>
          {shown.map(src => (
            <span key={src} className="olde-tweet-photo">
              <a
                href={mosaicHref || link.url}
                target="_blank"
                rel="noreferrer"
                className="olde-pic-source olde-tweet-cover"
                onClick={onPictureClick}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={oldePostedPictureUrl(src)} alt="" onError={() => onBrokenPhoto?.(src)} />
              </a>
              {onRemovePhoto ? (
                <OldePicRemove
                  disabled={removeBusy}
                  onClick={() => onRemovePhoto(src)}
                />
              ) : null}
              {xMark}
              {mosaicPoster}
              {mosaicKind}
              {mosaicPost}
              {mosaicTools?.(src)}
            </span>
          ))}
        </div>
      ) : needsHeal ? (
        <div className="olde-tweet-photos">
          <span className="olde-tweet-photo">
            <a
              href={tweetHref}
              target="_blank"
              rel="noreferrer"
              className="olde-pic-source olde-tweet-cover is-blank"
              aria-label="Open on X"
              onClick={onPictureClick}
            />
            {xMark}
            {mosaicPoster}
            {mosaicKind}
            {mosaicPost}
            {mosaicTools?.()}
          </span>
        </div>
      ) : null}
      <blockquote className="olde-quote-text olde-tweet-text" style={markStyle as CSSProperties}>
        <a
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="olde-tweet-words"
        >
          <span className="olde-quote-marklight">
            <span className="olde-quote-mark-text">{tweet.text}</span>
            <QuoteCardSource name={tweet.name} meta={`@${tweet.handle}`} />
          </span>
        </a>
      </blockquote>
    </figure>
  )
}

/**
 * One ledger row. The passage sits in the body; beneath it the keeper,
 * a quiet "from …" source line, and the social icons share a row.
 *
 * The precise attribution fields surface ONLY here, in edit mode ("Emend"),
 * so a poster can correct whatever the librarian misread. Posting itself is
 * a single box parsed by AI.
 */
export default function QuoteCard({
  quote,
  likedByViewer,
  repostedByViewer = false,
  canDelete,
  viewerCanAct,
  inThread = false,
  queueMode = false,
  queuePoster = null,
  viewerHandle,
  viewerName,
  viewerBanner = '',
  profileDesk = null,
  activityMove = null,
  forceActivity = false,
}: {
  quote: QuoteWithRefs
  likedByViewer: boolean
  repostedByViewer?: boolean
  canDelete: boolean
  viewerCanAct: boolean
  /** Rendered inside a thread group — parent context line is redundant. */
  inThread?: boolean
  /** Private suggestion desk: Post / Delete sit in the react row. */
  queueMode?: boolean
  /** Desk identity — the signed-in admin, not the radio that suggested. */
  queuePoster?: {
    handle: string
    name: string | null
    src: string
    style: CSSProperties
  } | null
  viewerHandle?: string | null
  viewerName?: string | null
  viewerBanner?: string
  /** Owner's dashboard: front/back move this card, and it can be pinned or hidden. */
  profileDesk?: OldeProfileDeskMenu | null
  /** Latest: this row reports rearranging a folder, previewed by the post it moved. */
  activityMove?: OldeGridMove | null
  /** Draw the Latest row even when the desk underneath is a folder. */
  forceActivity?: boolean
}) {
  const router = useRouter()

  // A repost row displays its original; likes/replies/reposts act on it.
  const isRepost = Boolean(quote.repostOf)
  const display = quote.repostOf ?? quote
  // A reply with no reference is just talk — body type, no source line.
  const isComment = Boolean(display.replyToId) && !display.author && !display.citation
  /** Owner/admin: drag, reorder, and layout on live posts — not queue drafts. */
  const canArrange = canDelete && !isRepost && !queueMode
  const profile = display.userProfile
  const handle = queueMode && queuePoster ? queuePoster.handle : oldeProfileHandle(profile)
  const canRate = Boolean(
    viewerHandle &&
    oldeProfileHandle(quote.userProfile).toLowerCase() === viewerHandle.toLowerCase()
  )
  const stars = (
    <OldeStarRating quoteId={quote.id} rating={quote.rating ?? null} editable={canRate} />
  )
  const aspect = queueMode ? null : oldeAspectByHandle(handle)
  const aspectOwner = useOldeAspectOwner()
  const { view } = useOldeView()
  const liveDesk = useOldeDesk()
  const amazonCatalog = useOldeAmazonCatalog()
  const mosaic = view === 'mosaic'
  /** Latest: one event per row, the square kept as the preview. */
  const activity = forceActivity || (mosaic && liveDesk.feed === 'all')
  const kind = oldeKind(display)
  const kindleCard = isOldeKindleCard(kind)
  const kindlePage = mosaic && kindleCard
  const titlePage = mosaic && (kind === 'chat' || kind === 'wikipedia' || kind === 'websites' || kind === 'pdf')
  const videoMosaic = mosaic && kind === 'video'
  const storedSocial = oldeQuoteSocialSource(display)
  const [healedSocial, setHealedSocial] = useState<{ slug: string; name: string; face: string } | null>(null)
  const kindleSource = kindlePage
    ? display.author
      ? {
          slug: display.author.slug,
          name: display.author.name,
          face: oldeSourceFace(display.author),
        }
      : {
          slug: 'amazon',
          name: 'Amazon',
          face: oldeFaviconSrc('https://www.amazon.com', 64),
        }
    : null
  const social = healedSocial?.face
    ? healedSocial
    : storedSocial?.face
      ? storedSocial
      : kindleSource
  const igHeal = mosaic ? oldeQuoteInstagramHealLink(display) : null
  const igHealUrl = igHeal?.url ?? null

  useEffect(() => {
    setHealedSocial(null)
  }, [display.id])

  useEffect(() => {
    if (!igHealUrl) return
    let cancelled = false
    const qs = new URLSearchParams({ url: igHealUrl })
    if (display.id) qs.set('id', String(display.id))
    void fetch(`/api/quotes/instagram-face?${qs}`)
      .then(res => (res.ok ? res.json() : null))
      .then((data: { avatar?: string | null; handle?: string; name?: string } | null) => {
        if (cancelled || !data?.avatar) return
        const handle = (data.handle || '').replace(/^@/, '')
        setHealedSocial({
          slug: (handle || storedSocial?.slug || 'instagram').toLowerCase(),
          name: handle ? `@${handle}` : (data.name || storedSocial?.name || 'instagram'),
          face: data.avatar,
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [igHealUrl, display.id, storedSocial?.slug, storedSocial?.name])

  const storedHighlight = resolveOldeHighlight(profile)
  const [liveHighlight, setLiveHighlight] = useState<OldeHighlight | null>(null)
  const markStyle = oldeHighlightVars(liveHighlight ?? storedHighlight)

  useEffect(() => {
    const onHighlight = (event: Event) => {
      const detail = (event as CustomEvent<{ handle?: string; bg?: string; ink?: string }>).detail
      if (!detail?.handle || detail.handle !== handle) return
      setLiveHighlight(resolveOldeHighlight({ highlightBg: detail.bg, highlightInk: detail.ink }))
    }
    window.addEventListener(OLDE_HIGHLIGHT_EVENT, onHighlight)
    return () => window.removeEventListener(OLDE_HIGHLIGHT_EVENT, onHighlight)
  }, [handle])

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const draftRef = useRef<Draft | null>(null)
  draftRef.current = draft
  const draftHistory = useRef<Draft[]>([])
  const burstAnchor = useRef<Draft | null>(null)
  const burstTimer = useRef(0)
  const [busy, setBusy] = useState(false)
  const [expanding, setExpanding] = useState(false)
  const [imageBusy, setImageBusy] = useState(false)
  const [error, setError] = useState('')
  const [queuedAway, setQueuedAway] = useState(false)
  const [picOpen, setPicOpen] = useState(false)
  const [picSum, setPicSum] = useState<number | null>(null)
  const [gridUrls, setGridUrls] = useState<string[] | null>(null)
  const [gridEmbeds, setGridEmbeds] = useState<string[] | null>(null)
  const [gridPassages, setGridPassages] = useState<string[] | null>(null)
  const [hideNativeText, setHideNativeText] = useState(false)
  const [commenting, setCommenting] = useState(false)
  const [dropOver, setDropOver] = useState(false)
  const [gridGallery, setGridGallery] = useState<Array<
    | { type: 'image'; url: string; source?: string }
    | { type: 'embed'; url: string }
    | { type: 'text'; text: string; fromNative?: boolean }
  > | null>(null)
  const [reorderOver, setReorderOver] = useState<number | null>(null)
  const [droppedPics, setDroppedPics] = useState<string[]>([])
  /* Tumblr card: squares already swapped for a reserve picture, old → new,
     so the swap shows before the server round-trip lands. */
  const [swappedPics, setSwappedPics] = useState<Record<string, string>>({})
  /* Width ÷ height, so a row of pictures can share one height and fill the card. */
  const [tumblrRatios, setTumblrRatios] = useState<Record<string, number>>({})
  const hideBrokenPicture = (src: string) => {
    setDroppedPics(prev =>
      prev.some(hidden => oldePicturesMatch(hidden, src)) ? prev : [...prev, src],
    )
  }

  // The cover stays out of the layout; hovering the row summons it as a
  // large peek riding the cursor's top right.
  const coverSrc = isComment ? null : display.work?.imageUrl || display.author?.imageUrl || null

  // Media rails: the first playable link (YouTube / Spotify / …) renders its
  // actual player in the picture's left-column slot; tweet links with a
  // content extract print the tweet itself instead of a bare link row.
  const displayLinks = parseOldeLinks(display.links).filter(
    link => !isOldeYoutubeUrl(link.url) || Boolean(oldeYoutubeVideoId(link.url)),
  )
  const radioLink = kind === 'radio'
    ? displayLinks.find(link => isVvorldwideUrl(link.url)) ?? null
    : null
  const radioPage = mosaic && Boolean(radioLink)
  const profileLink = kind === 'xusers'
    ? displayLinks.find(link => oldeXProfileHandle(link.url)) ?? null
    : null
  const profilePage = mosaic && Boolean(profileLink)
  const profileHandle = profileLink
    ? profileLink.xProfile?.handle || oldeXProfileHandle(profileLink.url)
    : null
  const profileName = profileLink
    ? profileLink.xProfile?.name || profileLink.title || profileHandle
    : null
  const titleLinks = !titlePage
    ? []
    : kind === 'chat'
      ? displayLinks.filter(link => isOldeChatUrl(link.url))
      : kind === 'wikipedia'
        ? displayLinks.filter(link => isOldeWikipediaUrl(link.url)).slice(0, 1)
        : kind === 'pdf'
          ? displayLinks.filter(link => isOldePdfUrl(link.url)).slice(0, 1)
          : displayLinks.filter(link => !isOldeImageUrl(link.url)).slice(0, 1)
  const instagramLink = displayLinks.find(link => oldeInstagramShortcode(link.url)) ?? null
  const instagramStill = oldeInstagramStill(display)
  const derivedPictures = [
    ...(instagramStill ? [instagramStill] : []),
    ...oldeQuotePictures(display).filter(
      url => url !== instagramStill && !isOldeInstagramCdnUrl(url),
    ),
  ]
  const embedUrlsRaw = gridEmbeds ?? oldePlayableUrls(display)
  const isTweetOwnedPicture = (url: string) =>
    displayLinks.some(
      link =>
        Boolean(link.tweet) &&
        ((link.tweet?.photos ?? []).some(photo => oldePicturesMatch(photo, url)) ||
          (link.image != null && oldePicturesMatch(link.image, url))),
    )
  const pictureUrls = oldeStripVideoPosters(gridUrls ?? derivedPictures, embedUrlsRaw).filter(
    url =>
      !isTweetOwnedPicture(url) &&
      !droppedPics.some(hidden => oldePicturesMatch(hidden, url)),
  )
  const sourceHref = oldePictureSourceUrl(display)
  const outboundHref = oldeQuoteOutboundUrl(display)
  useEffect(() => {
    setGridUrls(null)
    setGridEmbeds(null)
    setGridPassages(null)
    setGridGallery(null)
    setHideNativeText(false)
    setReorderOver(null)
    setDroppedPics([])
  }, [quote.id, display.imageUrl, display.links, display.text])
  const embedUrls = embedUrlsRaw
  const passages = gridPassages ?? oldePassageTexts(display)
  const storedText = (display.text ?? '').trim()
  const storedComment = (display.comment ?? '').trim()
  const liftedPassage = !storedText && looksLikeQuotedPassage(storedComment)
  const nativeText = storedText || (liftedPassage ? storedComment : '')
  const storedLayout = resolveOldePictureLayout(display.pictureLayout)
  const [layoutPick, setLayoutPick] = useState<OldePictureLayout | null>(null)
  const picLayout = layoutPick ?? storedLayout
  type GalleryTile =
    | { type: 'image'; url: string; source?: string }
    | { type: 'embed'; url: string }
    | { type: 'text'; text: string; fromNative?: boolean }

  const storedGallery: GalleryTile[] = [
    ...pictureUrls.map(url => {
      const source = oldePictureSourceUrl(display, url)
      return {
        type: 'image' as const,
        url,
        ...(source ? { source } : {}),
      }
    }),
    ...passages.map(text => ({ type: 'text' as const, text })),
    ...embedUrls.map(url => ({ type: 'embed' as const, url })),
  ]
  const allItems = gridGallery ?? storedGallery
  const gallery = allItems.filter((item): item is { type: 'image'; url: string } => item.type === 'image')
  const passageQuotes = allItems.filter(
    (item): item is { type: 'text'; text: string; fromNative?: boolean } => item.type === 'text',
  )
  const playerUrls = allItems
    .filter((item): item is { type: 'embed'; url: string } => item.type === 'embed')
    .map(item => item.url)
  const galleryCols = oldeGalleryCols(gallery.length)
  const currentSnapshot = () =>
    snapshotOldeQuote(
      {
        ...quote,
        pictureLayout: layoutPick ?? quote.pictureLayout,
      },
      allItems,
    )
  const packedGallery =
    picLayout === 'masonry' && gallery.length > 1
      ? oldePackColumnMajor(gallery, galleryCols)
      : gallery
  const useGalleryGrid =
    !videoMosaic
    && (gallery.length > 1 || (pictureUrls.length === 1 && picLayout !== 'masonry'))
  useEffect(() => {
    setLayoutPick(null)
  }, [quote.id, display.pictureLayout])
  const instagramFrame =
    instagramLink
    && !instagramStill
    && !mosaic
    && (!videoMosaic || oldeInstagramShortcode(instagramLink.url)?.type === 'reel')
      ? oldeEmbedFor(instagramLink.url)
      : null
  const igMosaicStills = mosaic && instagramLink
    ? [
        ...new Set(
          [
            instagramStill,
            ...pictureUrls,
            !instagramStill ? oldeInstagramStillHref(display.id) : null,
          ].filter(
            (url): url is string =>
              Boolean(url) && !droppedPics.some(hidden => oldePicturesMatch(hidden, url)),
          ),
        ),
      ]
    : []
  const playerFrames = (() => {
    const frames: {
      url: string
      embed: NonNullable<ReturnType<typeof oldeEmbedFor>>
      link: (typeof displayLinks)[number]
    }[] = []
    for (const url of playerUrls) {
      const embed = oldeEmbedFor(url)
      if (!embed || embed.frame === 'picture') continue
      const link = displayLinks.find(row => row.url === url) ?? {
        url,
        host: '',
        kind: 'embed' as const,
        title: null,
        description: null,
        image: null,
      }
      const videoId = oldeYoutubeVideoId(url)
      if (videoId) {
        const at = frames.findIndex(row => oldeYoutubeVideoId(row.url) === videoId)
        if (at >= 0) {
          if (!frames[at].link.image && link.image) frames[at] = { url, embed, link }
          continue
        }
      }
      frames.push({ url, embed, link })
    }
    return frames
  })()
  const isPicturePost = pictureUrls.length > 0 || Boolean(instagramFrame)
  const hasPlayers = playerFrames.length > 0
  const quotePassages = [
    ...(!hideNativeText && nativeText && !passageQuotes.some(item => item.text === nativeText)
      ? [{ text: nativeText, fromNative: true as const }]
      : []),
    ...passageQuotes,
  ]
  const isMixedPost = isPicturePost && (hasPlayers || quotePassages.length > 0)
  const extraLinks = displayLinks.filter(
    link =>
      !isOldeImageUrl(link.url) &&
      !embedUrls.includes(link.url) &&
      !isOldePassageLink(link) &&
      !link.tweet &&
      !link.chat,
  )
  // A picture-only post keeps its card for the picture; mixed posts still
  // show players and extra text as tiles in the same gallery.
  const remarkLinks = isPicturePost && !isMixedPost ? extraLinks : []
  const tweetLinks = displayLinks.filter(link => link.tweet)
  const chatLinks = isPicturePost ? [] : displayLinks.filter(link => link.chat && !link.tweet)
  const hasQuoteRows = quotePassages.length > 0 && !isComment && !chatLinks.length
  const stacked = hasPlayers || (isPicturePost && hasQuoteRows)
  // Extracted tweets and chats ARE their own rows; everything else keeps a
  // link row — except the link playing in the player, whose credit says it all.
  // Mixed picture posts (caption + photoset) show cited page links the same way.
  const rowLinks = isPicturePost ? (isMixedPost ? extraLinks : []) : extraLinks
  const [peek, setPeek] = useState<{ x: number; y: number } | null>(null)
  // The posted picture prints short in the flow; hovering IT summons the
  // full view — a cursor-riding, viewport-aware peek.
  const [picPeek, setPicPeek] = useState<(OldePeekPlacement & { src: string }) | null>(null)

  const tweetHref =
    tweetLinks.find(link => link.tweet)?.url
    ?? displayLinks.find(link => isOldeTweetUrl(link.url))?.url
    ?? (outboundHref && isOldeTweetUrl(outboundHref) ? outboundHref : null)
  const mosaicMark = (() => {
    if (!mosaic) return null
    const deskLabel: Partial<Record<OldeKind, string>> = {
      chat: 'Open chat',
      wikipedia: 'Open on Wikipedia',
      websites: 'Open site',
      pdf: 'Open PDF',
      gif: 'Open GIF',
      images: 'Open image',
      tumblr: 'Open on Tumblr',
    }
    const desk = deskLabel[kind]
    if (desk) {
      const fileHref = kind === 'images' || kind === 'gif'
        ? oldeExplicitRasterUrls(display).find(url => kind === 'gif' ? isOldeExplicitGifFileUrl(url) : !isOldeExplicitGifFileUrl(url))
          ?? oldeExplicitRasterUrls(display)[0]
          ?? null
        : null
      const href = fileHref || (kind === 'images' || kind === 'gif' ? null : outboundHref)
      if (!href) return null
      return { href, kind, label: desk }
    }
    // A tweet that carries YouTube files on YouTube. The folder is YouTube;
    // the click still opens the tweet.
    if (kind === 'video') {
      const watch = displayLinks.find(link => oldeYoutubeVideoId(link.url))
      const href = tweetHref || watch?.url
      if (!href) return null
      return {
        href,
        kind: 'video' as const,
        label: tweetHref ? 'Open the post' : 'Open on YouTube',
      }
    }
    if (tweetHref) return { href: tweetHref, kind: 'tweets' as const, label: 'Open on X' }
    if (instagramLink) {
      return { href: instagramLink.url, kind: 'instagram' as const, label: 'Open on Instagram' }
    }
    const spotify = displayLinks.find(link => isOldeSpotifyUrl(link.url))
    if (spotify) return { href: spotify.url, kind: 'music' as const, label: 'Open on Spotify' }
    const amazonHref =
      oldeAmazonBookHref({
        links: display.links,
        author: display.author?.name,
        work: display.work?.title,
        catalog: amazonCatalog,
      }) ||
      displayLinks.find(link => isOldeAmazonUrl(link.url))?.url
    if (amazonHref || kind === 'amazon') {
      return {
        href: amazonHref || outboundHref,
        kind: 'amazon' as const,
        label: 'Open on Amazon',
      }
    }
    return null
  })()

  const markBadge = () =>
    mosaicMark?.href ? (
      <MosaicFolder kind={mosaicMark.kind} href={mosaicMark.href} label={mosaicMark.label} />
    ) : null

  const kindBadge = () => {
    const typeKind = mosaicMark?.kind ?? kind
    if (!mosaic || !typeKind) return null
    return (
      <MosaicFolder
        avatar
        kind={typeKind}
        href={mosaicMark?.kind === typeKind ? mosaicMark.href : null}
        label={mosaicMark?.kind === typeKind ? mosaicMark.label : typeKind}
      />
    )
  }

  const posterBadge = () =>
    mosaic ? (
      <Link
        href={oldeProfilePath(handle)}
        className="olde-mosaic-poster"
        aria-label={`${oldePrefixedHandle(handle)} on wvrld`}
        title={oldePrefixedHandle(handle)}
        onClick={event => event.stopPropagation()}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={oldeAvatarSrc(profile)}
          alt=""
          style={oldeAvatarCropStyle(profile)}
        />
      </Link>
    ) : null

  const postBadge = () =>
    mosaic ? (
      <Link
        href={oldeQuotePath(display.id)}
        className="olde-mosaic-post"
        aria-label="Open post"
        onClick={event => event.stopPropagation()}
      />
    ) : null

  const mosaicFaces = () => (
    <>
      {markBadge()}
      {posterBadge()}
      {kindBadge()}
      {postBadge()}
    </>
  )

  const mosaicImageCount = oldeQuoteMediaPictures(display).filter(
    url => !droppedPics.some(hidden => oldePicturesMatch(hidden, url)),
  ).length

  const tumblrLink = kind === 'tumblr' ? displayLinks.find(link => link.tumblr) : null
  const tumblrCollection = tumblrLink?.tumblr?.images ?? []
  const tumblrTitle = tumblrLink?.tumblr?.title || tumblrLink?.title || tumblrLink?.tumblr?.name || ''
  const tumblrReserve = Math.max(0, tumblrCollection.length - OLDE_TUMBLR_SHEET)
  const tumblrKey = tumblrCollection.join('|')
  useEffect(() => {
    /* The refreshed row already carries the swap, so the local map retires. */
    setSwappedPics({})
  }, [tumblrKey])

  const replaceTumblrPicture = async (src: string) => {
    if (busy || tumblrReserve === 0) return
    setBusy(true)
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replaceImage: src }),
      })
      if (!res.ok) return
      const data = (await res.json()) as { incoming?: string | null }
      if (data.incoming) setSwappedPics(prev => ({ ...prev, [src]: data.incoming! }))
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const mosaicActions = (src?: string) =>
    mosaic && !queueMode ? (
      <QuoteActions
        quoteId={display.id}
        arrangeId={quote.id}
        initialCount={display._count.quoteLikes}
        initialLiked={likedByViewer}
        replyCount={display._count.replies}
        repostCount={display._count.reposts}
        initialReposted={repostedByViewer}
        canDelete={canDelete}
        viewerCanAct={viewerCanAct}
        queueMode={queueMode}
        undoSnapshot={canArrange ? currentSnapshot() : null}
        onQueueDone={() => setQueuedAway(true)}
        surface="mosaic"
        shareUrl={outboundHref}
        profileDesk={profileDesk}
        imageSetCount={mosaicImageCount}
        onRemoveImage={
          src && mosaicImageCount > 1 && canDelete
            ? () => void removeQueuePicture(src)
            : null
        }
        onReplaceImage={
          src && kind === 'tumblr' && tumblrReserve > 0 && canDelete
            ? () => void replaceTumblrPicture(src)
            : null
        }
      />
    ) : null

  const holdMosaicPicture = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!mosaic || queueMode) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    if (!oldePostFeatureStills(display).length) return
    event.preventDefault()
    setPicOpen(true)
  }

  const followPic = (src: string, event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation()
    setPeek(null)
    if (queueMode || mosaic) return
    const x = event.clientX
    const y = event.clientY
    const box = event.currentTarget.getBoundingClientRect()
    setPicPeek((current: (OldePeekPlacement & { src: string }) | null) => ({
      src,
      ...oldeFollowPeek(x, y, box, current?.src === src ? current.side : undefined),
    }))
  }

  const postedPicture = (src: string, className?: string) => {
    const img = (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={oldePostedPictureUrl(src)}
        alt=""
        className={className}
        loading="lazy"
        onError={() => hideBrokenPicture(src)}
        draggable={canArrange}
        onDragStart={
          canArrange
            ? event => {
                setPicPeek(null)
                beginOldeQueueDrag(queuePayload('image', { url: src }), event.dataTransfer)
              }
            : undefined
        }
        onDragEnd={canArrange ? endOldeQueueDrag : undefined}
      />
    )
    const hover = mosaic
      ? {}
      : {
          onMouseMove: (event: React.MouseEvent<HTMLElement>) => followPic(src, event),
          onMouseLeave: () => setPicPeek(null),
        }
    if (queueMode) {
      return (
        <span className="olde-pic-source" {...hover}>
          {img}
          {mosaicFaces()}
          {mosaicActions(src)}
        </span>
      )
    }
    const href = oldeQuoteOutboundUrl(display, src)
    return (
      <>
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="olde-pic-source"
            onClick={holdMosaicPicture}
            {...hover}
          >
            {img}
          </a>
        ) : (
          <span className="olde-pic-source" {...hover}>
            {img}
          </span>
        )}
        {mosaicFaces()}
        {mosaicActions(src)}
      </>
    )
  }

  const beginEmend = () => {
    const storedLinks = parseOldeLinks(quote.links)
    // Picture companions render in the gallery — keep only page/tweet URLs
    // in the prose so Cloudinary addresses do not pile up in the note.
    const proseLinks = storedLinks.filter(link => !isOldeImageUrl(link.url))
    // URLs were lifted into the link list on post — put them back in the
    // field they came from so the editor shows the raw typed note.
    const comment = quote.imageUrl
      ? appendMissingOldeUrls(quote.comment ?? '', proseLinks)
      : (quote.comment ?? '')
    const text = quote.imageUrl
      ? quote.text
      : appendMissingOldeUrls(quote.text, proseLinks)
    const imageUrls = oldeQuotePictures(quote)
    const liftRemark = !text.trim() && looksLikeQuotedPassage(comment)
    setDraft({
      text: liftRemark ? comment : text,
      comment: liftRemark ? '' : comment,
      authorName: quote.author?.name ?? '',
      workTitle: quote.work?.title ?? '',
      workKind: quote.work?.kind ?? '',
      workYear: quote.work?.year != null ? formatOldeYear(quote.work.year) : '',
      citation: quote.citation ?? '',
      kind: quote.kind ?? '',
      imageUrl: imageUrls[0] ?? '',
      imageUrls,
      workImageUrl: quote.work?.imageUrl ?? '',
      postAs: handle,
    })
    setError('')
    setEditing(true)
    draftHistory.current = []
    burstAnchor.current = null
    window.clearTimeout(burstTimer.current)
  }

  const flushDraftBurst = () => {
    window.clearTimeout(burstTimer.current)
    if (burstAnchor.current) {
      draftHistory.current.push(burstAnchor.current)
      if (draftHistory.current.length > 40) draftHistory.current.shift()
      burstAnchor.current = null
    }
  }

  const rememberDraft = (mode: 'burst' | 'step') => {
    const current = draftRef.current
    if (!current) return
    if (mode === 'step') {
      flushDraftBurst()
      draftHistory.current.push(structuredClone(current))
      if (draftHistory.current.length > 40) draftHistory.current.shift()
      return
    }
    if (!burstAnchor.current) burstAnchor.current = structuredClone(current)
    window.clearTimeout(burstTimer.current)
    burstTimer.current = window.setTimeout(() => {
      if (burstAnchor.current) {
        draftHistory.current.push(burstAnchor.current)
        if (draftHistory.current.length > 40) draftHistory.current.shift()
        burstAnchor.current = null
      }
    }, 450)
  }

  const undoDraft = () => {
    if (burstAnchor.current) {
      const prev = burstAnchor.current
      burstAnchor.current = null
      window.clearTimeout(burstTimer.current)
      setDraft(prev)
      return true
    }
    const prev = draftHistory.current.pop()
    if (!prev) return false
    setDraft(prev)
    return true
  }

  const set = (patch: Partial<Draft>) => {
    rememberDraft('burst')
    setDraft(d => (d ? { ...d, ...patch } : d))
  }

  const setGallery = (imageUrls: string[]) => {
    rememberDraft('step')
    setDraft(d => (d ? { ...d, imageUrls, imageUrl: imageUrls[0] ?? '' } : d))
  }

  /** Only ship image fields the poster actually changed — re-sending hunt URLs trips validation. */
  function buildEmendPayload(draft: Draft): OldeEmend {
    const payload: OldeEmend = {
      quoteId: quote.id,
      text: draft.text,
      comment: draft.comment,
      authorName: draft.authorName,
      workTitle: draft.workTitle,
      workKind: draft.workKind,
      workYear: draft.workYear,
      citation: draft.citation,
      kind: draft.kind,
      imageUrls: draft.imageUrls,
    }
    const storedWorkImage = quote.work?.imageUrl ?? ''
    if (draft.workImageUrl !== storedWorkImage) payload.workImageUrl = draft.workImageUrl
    if (draft.postAs && draft.postAs !== handle) payload.postAs = draft.postAs
    return payload
  }

  function pickPostedImages() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.onchange = () => {
      const files = [...(input.files ?? [])]
      if (files.length) void uploadPostedImages(files)
    }
    input.click()
  }

  function pickCoverImage() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      if (file) void uploadCoverImage(file)
    }
    input.click()
  }

  async function uploadOneImage(file: File): Promise<string | null> {
    const prepared = await prepareOldeUpload(file)
    const form = new FormData()
    form.append('file', prepared)
    const response = await fetch('/api/uploads', { method: 'POST', body: form })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || typeof data.url !== 'string') {
      setError(typeof data.error === 'string' ? data.error : 'The image would not take.')
      return null
    }
    return data.url
  }

  async function uploadPostedImages(files: File[]) {
    setImageBusy(true)
    setError('')
    try {
      for (const file of files) {
        const url = await uploadOneImage(file)
        if (!url) return
        rememberDraft('step')
        setDraft(d => {
          if (!d) return d
          if (d.imageUrls.includes(url)) return d
          const imageUrls = [...d.imageUrls, url]
          return { ...d, imageUrls, imageUrl: imageUrls[0] ?? '' }
        })
      }
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : 'The image would not take.')
    } finally {
      setImageBusy(false)
    }
  }

  async function uploadCoverImage(file: File) {
    setImageBusy(true)
    setError('')
    try {
      const url = await uploadOneImage(file)
      if (url) {
        rememberDraft('step')
        setDraft(d => (d ? { ...d, workImageUrl: url } : d))
      }
    } catch (error) {
      setError(error instanceof Error && error.message ? error.message : 'The image would not take.')
    } finally {
      setImageBusy(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft || busy) return
    // A picture entry may run captionless; a text entry cannot run empty.
    if (!draft.text.trim() && !draft.imageUrls.length && !quoteHasLinks(quote)) return
    const before = currentSnapshot()
    setBusy(true)
    setError('')
    // The utility bar narrates the sort from here; the form steps aside.
    setEditing(false)
    try {
      const outcome = await submitOldeEmend(buildEmendPayload(draft))
      if (outcome === 'saved') {
        pushOldeUndo([before])
        router.refresh()
      } else if (outcome === 'failed') {
        // The bar shows the error; reopen the form with the draft intact.
        setEditing(true)
        setError('The correction did not take. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (busy) return
    if (!window.confirm('Delete this post?')) return
    const before = currentSnapshot()
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, { method: 'DELETE' })
      if (!res.ok) {
        setError('The post would not leave. Try again.')
        return
      }
      announceOldeFeedRemove(quote.id)
      setEditing(false)
      pushOldeUndo([before])
      router.push('/')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const pictureHasRemainder = (next: string[]) =>
    next.length > 0 ||
    embedUrls.length > 0 ||
    passages.length > 0 ||
    Boolean((display.comment ?? '').trim()) ||
    Boolean(nativeText) ||
    displayLinks.some(
      link =>
        !isOldeImageUrl(link.url) &&
        !isOldePlayableUrl(link.url) &&
        !isOldePassageLink(link),
    )

  const pictureIsDropped = (url: string) =>
    droppedPics.some(hidden => oldePicturesMatch(hidden, url))

  const removeQueuePicture = async (src: string) => {
    if (busy) return
    const current = oldeQuoteMediaPictures(display).filter(url => !pictureIsDropped(url))
    const next = current.filter(url => !oldePicturesMatch(url, src))
    if (next.length === current.length) return
    if (!pictureHasRemainder(next)) {
      if (!window.confirm('Delete this post?')) return
      const before = currentSnapshot()
      setBusy(true)
      try {
        const res = await fetch(`/api/quotes/${quote.id}`, { method: 'DELETE' })
        if (!res.ok) return
        announceOldeFeedRemove(quote.id)
        setQueuedAway(true)
        pushOldeUndo([before])
        router.refresh()
      } finally {
        setBusy(false)
      }
      return
    }
    const before = currentSnapshot()
    setDroppedPics(prev => [...prev, src])
    setGridUrls(pictureUrls.filter(url => !oldePicturesMatch(url, src)))
    setBusy(true)
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ removeImage: src }),
      })
      if (!res.ok) {
        setDroppedPics(prev => prev.filter(url => !oldePicturesMatch(url, src)))
        setGridUrls(pictureUrls)
        return
      }
      pushOldeUndo([before])
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const queuePayload = (kind: OldeQueueDrag['kind'], extra: { url?: string; text?: string; fromNative?: boolean }): OldeQueueDrag => {
    const base = {
      fromId: quote.id,
      fromImages: pictureUrls,
      fromEmbeds: embedUrls,
      fromPassages: passages,
      fromText: display.text ?? '',
      fromKeep: Boolean((display.comment ?? '').trim()),
      snapshot: currentSnapshot(),
    }
    if (kind === 'image') {
      const source = oldePictureSourceUrl(display, extra.url)
      return { ...base, kind, url: extra.url!, ...(source ? { source } : {}) }
    }
    if (kind === 'embed') return { ...base, kind, url: extra.url! }
    return { ...base, kind: 'text', text: extra.text!, fromNative: Boolean(extra.fromNative) }
  }

  const patchGallery = (id: number, body: Record<string, unknown>) =>
    fetch(`/api/quotes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

  const galleryTileKey = (item: GalleryTile) =>
    item.type === 'image'
      ? `i:${item.url}`
      : item.type === 'embed'
        ? `e:${item.url}`
        : `t:${item.fromNative ? 'n:' : ''}${item.text}`

  const galleryIndexFromPacked = (packedIndex: number) => {
    const item = packedGallery[packedIndex]
    if (!item) return -1
    return gallery.findIndex(row => galleryTileKey(row) === galleryTileKey(item))
  }

  const findGalleryDragIndex = (drag: OldeQueueDrag, items: GalleryTile[]) => {
    if (drag.kind === 'image') return items.findIndex(item => item.type === 'image' && item.url === drag.url)
    if (drag.kind === 'embed') return items.findIndex(item => item.type === 'embed' && item.url === drag.url)
    return items.findIndex(item => item.type === 'text' && item.text === drag.text)
  }

  const persistItems = (items: GalleryTile[]) => {
    setGridGallery(items)
    setGridUrls(items.filter(item => item.type === 'image').map(item => item.url))
    setGridEmbeds(items.filter(item => item.type === 'embed').map(item => item.url))
    setGridPassages(
      items
        .filter((item): item is { type: 'text'; text: string } => item.type === 'text' && !item.fromNative)
        .map(item => item.text),
    )
  }

  const reorderWithinPost = async (drag: OldeQueueDrag, toIndex: number) => {
    if (busy) return
    const fromIndex = findGalleryDragIndex(drag, gallery)
    if (fromIndex < 0 || fromIndex === toIndex) return
    const nextTiles = [...gallery]
    const [moved] = nextTiles.splice(fromIndex, 1)
    const insertAt = fromIndex < toIndex ? toIndex - 1 : toIndex
    nextTiles.splice(insertAt, 0, moved)
    const next: GalleryTile[] = [
      ...nextTiles,
      ...passageQuotes,
      ...playerUrls.map(url => ({ type: 'embed' as const, url })),
    ]
    const before = currentSnapshot()
    persistItems(next)
    setReorderOver(null)
    setBusy(true)
    try {
      const res = await patchGallery(quote.id, { galleryOrder: next })
      if (!res.ok) {
        setGridGallery(null)
        setGridUrls(null)
        setGridEmbeds(null)
        setGridPassages(null)
        return
      }
      pushOldeUndo([before])
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const onGalleryTileOver = (packedIndex: number) => (event: React.DragEvent) => {
    if (!canArrange) return
    const drag = peekOldeQueueDrag()
    if (!drag) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    if (drag.fromId === quote.id) setReorderOver(packedIndex)
    else setDropOver(true)
  }

  const onGalleryTileDrop = (packedIndex: number) => (event: React.DragEvent) => {
    if (!canArrange) return
    const drag = peekOldeQueueDrag()
    if (!drag) return
    event.preventDefault()
    event.stopPropagation()
    endOldeQueueDrag()
    setReorderOver(null)
    if (drag.fromId === quote.id) {
      const galleryIndex = galleryIndexFromPacked(packedIndex)
      if (galleryIndex >= 0) void reorderWithinPost(drag, galleryIndex)
      return
    }
    void acceptQueueDrag(drag)
  }

  const appendGalleryDrag = (drag: OldeQueueDrag): GalleryTile[] => {
    const next = [...allItems]
    if (drag.kind === 'image') {
      next.push({
        type: 'image',
        url: drag.url,
        ...(drag.source ? { source: drag.source } : {}),
      })
    }
    else if (drag.kind === 'embed') next.push({ type: 'embed', url: drag.url })
    else next.push({ type: 'text', text: drag.text, fromNative: drag.fromNative })
    return next
  }

  const acceptQueueDrag = async (drag: OldeQueueDrag) => {
    if (!canArrange || drag.fromId === quote.id || busy) return
    setDropOver(false)
    if (drag.kind === 'image' && pictureUrls.includes(drag.url)) return
    if (drag.kind === 'embed' && embedUrls.includes(drag.url)) return
    if (drag.kind === 'text' && (passages.includes(drag.text) || nativeText === drag.text)) return

    const before = currentSnapshot()
    const nextGallery = appendGalleryDrag(drag)
    setGridGallery(nextGallery)
    setGridUrls(nextGallery.filter(item => item.type === 'image').map(item => item.url))
    setGridEmbeds(nextGallery.filter(item => item.type === 'embed').map(item => item.url))
    setGridPassages(
      nextGallery
        .filter((item): item is { type: 'text'; text: string } => item.type === 'text' && !item.fromNative)
        .map(item => item.text),
    )
    setBusy(true)
    try {
      const targetRes = await patchGallery(quote.id, { galleryOrder: nextGallery })
      if (!targetRes.ok) {
        setGridGallery(null)
        setGridUrls(null)
        setGridEmbeds(null)
        setGridPassages(null)
        return
      }

      const keepSource = sourceHasRemainder(drag)
      if (!keepSource) {
        await fetch(queueMode ? `/api/queue/${drag.fromId}` : `/api/quotes/${drag.fromId}`, {
          method: 'DELETE',
        })
      } else if (drag.kind === 'image') {
        await patchGallery(drag.fromId, { imageUrls: drag.fromImages.filter(url => url !== drag.url) })
      } else if (drag.kind === 'embed') {
        await patchGallery(drag.fromId, { embedUrls: drag.fromEmbeds.filter(url => url !== drag.url) })
      } else if (drag.fromNative) {
        await patchGallery(drag.fromId, {
          passages: drag.fromPassages,
          clearText: true,
        })
      } else {
        await patchGallery(drag.fromId, {
          passages: drag.fromPassages.filter(text => text !== drag.text),
        })
      }
      window.dispatchEvent(
        new CustomEvent(OLDE_QUEUE_ITEM_MOVED, { detail: drag }),
      )
      pushOldeUndo([before, drag.snapshot])
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!canArrange) return
    const onMoved = (event: Event) => {
      const drag = (event as CustomEvent<OldeQueueDrag>).detail
      if (!drag || drag.fromId !== quote.id) return
      if (drag.kind === 'image') {
        const next = pictureUrls.filter(url => url !== drag.url)
        setGridUrls(next)
        if (!sourceHasRemainder(drag)) setQueuedAway(true)
      } else if (drag.kind === 'embed') {
        setGridEmbeds(embedUrls.filter(url => url !== drag.url))
        if (!sourceHasRemainder(drag)) setQueuedAway(true)
      } else {
        if (drag.fromNative) setHideNativeText(true)
        else setGridPassages(passages.filter(text => text !== drag.text))
        if (!sourceHasRemainder(drag)) setQueuedAway(true)
      }
    }
    window.addEventListener(OLDE_QUEUE_ITEM_MOVED, onMoved)
    return () => window.removeEventListener(OLDE_QUEUE_ITEM_MOVED, onMoved)
  }, [canArrange, quote.id, pictureUrls, embedUrls, passages])

  useEffect(() => {
    if (!commenting) return
    const onPosted = () => {
      setCommenting(false)
      router.refresh()
    }
    window.addEventListener(OLDE_POSTED_EVENT, onPosted)
    return () => window.removeEventListener(OLDE_POSTED_EVENT, onPosted)
  }, [commenting, router])

  const setQueueLayout = async (next: OldePictureLayout) => {
    if (busy || next === picLayout) return
    const previous = picLayout
    const before = currentSnapshot()
    setLayoutPick(next)
    setBusy(true)
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pictureLayout: next }),
      })
      if (!res.ok) {
        setLayoutPick(previous)
        return
      }
      pushOldeUndo([before])
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const expandQueuePictures = async () => {
    if (busy || expanding || pictureUrls.length >= OLDE_PICTURE_EXPAND_MAX) return
    const before = currentSnapshot()
    const artifactId = oldeExpandArtifactId(quote.id)
    const controller = new AbortController()
    let stopped = false
    const onStopped = (event: Event) => {
      const detail = (event as CustomEvent<{ artifactId?: string }>).detail
      if (detail?.artifactId !== artifactId) return
      stopped = true
      controller.abort()
    }
    window.addEventListener(GENERATION_STOPPED_EVENT, onStopped)
    setExpanding(true)
    setError('')
    startGenerationActivity({
      artifactId,
      href: window.location.pathname,
      title: 'More pictures',
      status: 'Looking for more pictures…',
    })
    try {
      const res = await fetch(`/api/quotes/${quote.id}/expand`, {
        method: 'POST',
        signal: controller.signal,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok || !Array.isArray(data.imageUrls)) {
        const message =
          data?.error === 'no_neighbors' || data?.error === 'no_clip'
            ? 'Nothing close enough in the library yet.'
            : data?.error === 'full'
              ? 'This grid is already full.'
              : 'Could not find more pictures.'
        finishGenerationActivity(artifactId, { error: message })
        return
      }
      setGridUrls(data.imageUrls.filter((url: unknown): url is string => typeof url === 'string'))
      finishGenerationActivity(artifactId, { status: 'Added pictures' })
      pushOldeUndo([before])
      window.dispatchEvent(new Event(OLDE_POSTED_EVENT))
      router.refresh()
    } catch (error) {
      if (stopped || (error instanceof DOMException && error.name === 'AbortError')) return
      finishGenerationActivity(artifactId, { error: 'Could not find more pictures.' })
    } finally {
      window.removeEventListener(GENERATION_STOPPED_EVENT, onStopped)
      setExpanding(false)
    }
  }

  // Paste while this form is open lands here (OldePasteCatcher).
  useEffect(() => {
    if (!editing) return
    const onPaste = (event: Event) => {
      const detail = (event as CustomEvent<OldeComposeDetail>).detail
      if (!detail) return
      const clip = detail.text?.trim() ?? ''
      if (clip) {
        rememberDraft('step')
        const focused = document.activeElement
        const intoComment = Boolean(
          focused instanceof HTMLElement && focused.closest('.olde-editor-remark'),
        )
        setDraft(d => {
          if (!d) return d
          const field = intoComment ? 'comment' : 'text'
          const prev = d[field]
          return { ...d, [field]: prev.trim() ? `${prev}\n${clip}` : clip }
        })
      }
      const files = detail.images?.length ? detail.images : detail.image ? [detail.image] : []
      if (files.length) void uploadPostedImages(files)
    }
    window.addEventListener(OLDE_EMEND_PASTE_EVENT, onPaste)
    return () => window.removeEventListener(OLDE_EMEND_PASTE_EVENT, onPaste)
  }, [editing])

  useEffect(() => {
    if (!editing) return
    const onTryUndo = (event: Event) => {
      event.preventDefault()
      undoDraft()
    }
    window.addEventListener(OLDE_TRY_UNDO_EVENT, onTryUndo)
    return () => window.removeEventListener(OLDE_TRY_UNDO_EVENT, onTryUndo)
  }, [editing])

  if (editing && draft) {
    return (
      <article className="olde-quote" data-editing>
        <form className="olde-quote-editor" onSubmit={save}>
          <div className="olde-editor-image">
            {draft.imageUrls.length === 1 && (
              <span className="olde-quote-pic">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={oldePostedPictureUrl(draft.imageUrls[0])} alt="" className="olde-quote-picture olde-editor-picture" />
                <OldePicRemove disabled={imageBusy} onClick={() => setGallery([])} />
              </span>
            )}
            {draft.imageUrls.length > 1 && (
              <div className="olde-quote-pictures olde-image-grid olde-editor-pictures">
                {draft.imageUrls.map(src => (
                  <span key={src} className="olde-image-item olde-quote-slab olde-editor-pic">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={oldePostedPictureUrl(src)} alt="" />
                    <OldePicRemove
                      disabled={imageBusy}
                      onClick={() => setGallery(draft.imageUrls.filter(url => url !== src))}
                    />
                  </span>
                ))}
              </div>
            )}
            <span className="olde-settings-actions">
              <button
                type="button"
                className="olde-action"
                disabled={imageBusy}
                onClick={pickPostedImages}
              >
                {imageBusy ? 'Working…' : 'Add image'}
              </button>
            </span>
            <span className="olde-editor-paste-hint">⌘v pastes a picture into this post</span>
          </div>
          {!draft.imageUrls.length && (
            <div className="olde-editor-image">
              <span className="olde-field-label">Source image</span>
              {draft.workImageUrl && (
                <span className="olde-quote-pic">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={oldePostedPictureUrl(draft.workImageUrl)} alt="" className="olde-quote-picture olde-editor-picture" />
                  <OldePicRemove
                    label="Remove cover"
                    disabled={imageBusy}
                    onClick={() => set({ workImageUrl: '' })}
                  />
                </span>
              )}
              <span className="olde-settings-actions">
                <button
                  type="button"
                  className="olde-action"
                  disabled={imageBusy}
                  onClick={pickCoverImage}
                >
                  {imageBusy ? 'Working…' : draft.workImageUrl ? 'Replace cover' : 'Add cover'}
                </button>
              </span>
            </div>
          )}
          <textarea
            className="olde-composer-text"
            value={draft.text}
            onChange={e => set({ text: e.target.value })}
            maxLength={2000}
            rows={4}
            required={!draft.imageUrls.length && !quoteHasLinks(quote)}
            placeholder={
              quoteHasLinks(quote) || draft.imageUrls.length
                ? '⌘v a picture, more links, a passage, or your own note…'
                : '⌘v a picture, quote, or link…'
            }
          />
          <label className="olde-field">
            <span className="olde-field-label">Your note</span>
            <textarea
              className="olde-composer-text olde-editor-remark"
              value={draft.comment}
              onChange={e => set({ comment: e.target.value })}
              maxLength={2000}
              rows={2}
              placeholder="Your own words about the passage (optional)"
            />
          </label>
          <div className="olde-composer-row">
            <label className="olde-field">
              <span className="olde-field-label">Source</span>
              <input
                type="text"
                value={draft.authorName}
                onChange={e => set({ authorName: e.target.value })}
                maxLength={160}
                placeholder="Author or speaker"
              />
            </label>
            <label className="olde-field">
              <span className="olde-field-label">Found in</span>
              <input
                type="text"
                value={draft.workTitle}
                onChange={e => set({ workTitle: e.target.value })}
                maxLength={160}
                placeholder="Book, essay, speech…"
                disabled={!draft.authorName.trim()}
              />
            </label>
            <label className="olde-field">
              <span className="olde-field-label">Location notes</span>
              <input
                type="text"
                value={draft.citation}
                onChange={e => set({ citation: e.target.value })}
                maxLength={200}
                placeholder="page, chapter, occasion"
              />
            </label>
          </div>
          <div className="olde-composer-row">
            <label className="olde-field olde-field-year">
              <span className="olde-field-label">Year</span>
              <input
                type="text"
                inputMode="numeric"
                value={draft.workYear}
                onChange={e => set({ workYear: e.target.value.slice(0, OLDE_YEAR_MAX) })}
                placeholder="380 BC"
                disabled={!draft.workTitle.trim()}
              />
            </label>
            {/* Files under the same verbs as the tab row. Auto re-derives
                from the content; tweets sit under Read. */}
            <label className="olde-field olde-field-kind">
              <span className="olde-field-label">Type</span>
              <select
                value={
                  draft.kind === 'tweets'
                  || draft.kind === 'chat'
                  || draft.kind === 'pdf'
                  || draft.kind === 'wikipedia'
                  || draft.kind === 'websites'
                  || draft.kind === 'amazon'
                    ? 'words'
                    : draft.kind === 'instagram'
                      ? 'images'
                      : draft.kind
                }
                onChange={e => set({ kind: e.target.value })}
              >
                <option value="">Auto</option>
                {TYPE_TABS.map(tab => (
                  <option key={tab.kind} value={tab.kind}>
                    {tab.label}
                  </option>
                ))}
              </select>
            </label>
            {oldePosterHandles(viewerHandle).length > 0 && (
              <label className="olde-field">
                <span className="olde-field-label">Posted as</span>
                <select
                  value={draft.postAs}
                  onChange={e => set({ postAs: e.target.value })}
                  aria-label="Posted as"
                >
                  {[...new Set([handle, ...oldePosterHandles(viewerHandle)])].map(choice => (
                    <option key={choice} value={choice}>
                      {oldePrefixedHandle(choice)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="olde-composer-foot">
            {error ? <span className="olde-composer-error">{error}</span> : <span />}
            <span className="olde-editor-buttons">
              <button
                type="button"
                className="olde-action olde-editor-delete"
                onClick={remove}
                disabled={busy}
              >
                Delete
              </button>
              <button
                type="button"
                className="olde-btn olde-btn-quiet"
                onClick={() => setEditing(false)}
                disabled={busy}
              >
                Nevermind
              </button>
              <button
                type="submit"
                className="olde-btn"
                disabled={busy || (!draft.text.trim() && !draft.imageUrls.length && !quoteHasLinks(quote))}
              >
                {busy ? 'Saving…' : 'Save'}
              </button>
            </span>
          </div>
        </form>
      </article>
    )
  }

  // The attribution wears a small preview left of its text: the work's
  // cover (or the author's face), falling back to the lead link's favicon.
  // Hovering a real cover summons the same big peek the row hover does.
  const sourceThumb =
    coverSrc ||
    (isComment
      ? null
      : playerFrames[0]
        ? oldeFaviconSrc(playerFrames[0].link.url, 128)
        : displayLinks[0]
          ? oldeFaviconSrc(displayLinks[0].url, 128)
          : null)

  // The source attribution — author, work, citation — prints as marginalia
  // in the right-hand column beside the credits, not inside the passage.
  // A comment is just talk: no source, no "Unattributed" stamp.
  const sourceCredit =
    !isComment && (display.author || display.citation || !quoteHasLinks(display)) ? (
      <div className="olde-credit olde-credit-source">
        {sourceThumb && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={oldePostedPictureUrl(sourceThumb)}
            alt=""
            className="olde-credit-preview"
            onMouseMove={event => {
              if (!coverSrc) return
              event.stopPropagation()
              setPeek({ x: event.clientX, y: event.clientY })
            }}
            onMouseLeave={() => setPeek(null)}
          />
        )}
        <div className="olde-credit-text">
          {display.author ? (
            playerFrames[0] && display.work ? (
              <>
                <Link
                  href={oldeWorkPath(display.author.slug, display.work.slug)}
                  className="olde-byline-name"
                >
                  {display.work.title}
                  {display.work.year != null ? ` (${formatOldeYear(display.work.year)})` : ''}
                </Link>
                <Link href={oldeAuthorPath(display.author.slug)} className="olde-byline-work">
                  {display.author.name}
                </Link>
                {display.citation && (
                  <span className="olde-attrib-citation">{display.citation}</span>
                )}
              </>
            ) : (
              <>
                <Link href={oldeAuthorPath(display.author.slug)} className="olde-byline-name">
                  {display.author.name}
                </Link>
                {display.work && (
                  <Link
                    href={oldeWorkPath(display.author.slug, display.work.slug)}
                    className="olde-byline-work"
                  >
                    {display.work.title}
                    {display.work.year != null ? ` (${formatOldeYear(display.work.year)})` : ''}
                  </Link>
                )}
                {display.citation && (
                  <span className="olde-attrib-citation">{display.citation}</span>
                )}
              </>
            )
          ) : (
            <>
              <span className="olde-byline-name olde-attrib-unknown">Unattributed</span>
              {display.citation && (
                <span className="olde-attrib-citation">{display.citation}</span>
              )}
            </>
          )}
        </div>
      </div>
    ) : null

  const amazonHref = kindleCard
    ? oldeAmazonBookHref({
        links: display.links,
        author: display.author?.name,
        work: display.work?.title,
        catalog: amazonCatalog,
      })
    : null
  const passageSource =
    !isComment && display.author ? (
      <QuoteCardSource
        name={display.author.name}
        meta={
          display.work
            ? `${display.work.title}${display.work.year != null ? ` (${formatOldeYear(display.work.year)})` : ''}`
            : display.citation || null
        }
        nameHref={amazonHref || oldeAuthorPath(display.author.slug)}
        metaHref={
          amazonHref
            || (display.work ? oldeWorkPath(display.author.slug, display.work.slug) : undefined)
        }
      />
    ) : !isComment && display.citation ? (
      <QuoteCardSource name={display.citation} />
    ) : null

  const sourceInCards = hasQuoteRows || tweetLinks.length > 0 || chatLinks.length > 0

  const remark =
    (!liftedPassage && display.comment) || remarkLinks.length > 0 ? (
      <p className="olde-quote-remark">
        {liftedPassage ? '' : display.comment}
        {remarkLinks.map(link => (
          <span key={link.url}>
            {' '}
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="olde-remark-link"
            >
              {remarkUrlLabel(link.url)}
            </a>
          </span>
        ))}
      </p>
    ) : null

  const who = (
    <div className="olde-quote-who">
      <div className="olde-credit-flow">
        <div className="olde-credit olde-credit-keeper">
          {outboundHref ? (
          <a
            href={outboundHref}
            target="_blank"
            rel="noreferrer"
            className={`olde-credit-banner-link${
              !aspect && isOldeAiHandle(handle) ? ' olde-ai-face' : ''
            }`}
            aria-label="Open source"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aspect ? aspectOwner.src : queuePoster?.src ?? oldeAvatarSrc(profile)}
              alt=""
              className="olde-credit-banner"
              style={aspect ? aspectOwner.style : queuePoster?.style ?? oldeAvatarCropStyle(profile)}
            />
          </a>
          ) : (
          <span
            className={`olde-credit-banner-link${
              !aspect && isOldeAiHandle(handle) ? ' olde-ai-face' : ''
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={aspect ? aspectOwner.src : queuePoster?.src ?? oldeAvatarSrc(profile)}
              alt=""
              className="olde-credit-banner"
              style={aspect ? aspectOwner.style : queuePoster?.style ?? oldeAvatarCropStyle(profile)}
            />
          </span>
          )}
          <div className="olde-credit-id">
            <p className="olde-credit-name">
              <Link
                href={oldeProfilePath(aspect ? aspectOwner.handle : handle)}
                className="olde-credit-poster"
              >
                {aspect
                  ? creditDisplayName(aspectOwner.name, aspectOwner.handle)
                  : creditDisplayName(queuePoster?.name ?? profile.title, handle)}
              </Link>
              {aspect ? (
                <Link href={oldeProfilePath(aspectOwner.handle)} className="olde-credit-handle">
                  {oldePrefixedHandle(aspectOwner.handle)}
                </Link>
              ) : (
                <Link href={oldeProfilePath(handle)} className="olde-credit-handle">
                  {oldePrefixedHandle(handle)}
                </Link>
              )}
              {outboundHref ? (
              <a
                href={outboundHref}
                target="_blank"
                rel="noreferrer"
                className="olde-quote-permalink"
                title={oldeDate(new Date(display.createdAt))}
              >
                <time
                  className="olde-quote-when"
                  dateTime={new Date(display.createdAt).toISOString()}
                  suppressHydrationWarning
                >
                  {oldeWhen(new Date(display.createdAt))}
                </time>
              </a>
              ) : (
              <span
                className="olde-quote-permalink"
                title={oldeDate(new Date(display.createdAt))}
              >
                <time
                  className="olde-quote-when"
                  dateTime={new Date(display.createdAt).toISOString()}
                  suppressHydrationWarning
                >
                  {oldeWhen(new Date(display.createdAt))}
                </time>
              </span>
              )}
            </p>
            {aspect && (
              <p className="olde-credit-found">
                found by{' '}
                <Link href={oldeProfilePath(handle)}>{aspect.label}</Link>
              </p>
            )}
            {isRepost && <p className="olde-credit-eyebrow">reposted</p>}
          </div>
        </div>
      </div>
      {remark}
    </div>
  )

  const tweetStills = tweetLinks.flatMap(link =>
    oldeTweetFaceStills(link).filter(src => !droppedPics.some(hidden => oldePicturesMatch(hidden, src))),
  )
  /* The card shows the first block of the collection. A swapped square
     reads its replacement until the refreshed row arrives; the incoming
     picture also sits in the reserve past the block, so it never doubles. */
  const tumblrImages = tumblrCollection
    .map(src => swappedPics[src] ?? src)
    .filter(src => !droppedPics.some(hidden => oldePicturesMatch(hidden, src)))
    .slice(0, OLDE_TUMBLR_SHEET)
  const mosaicHasFace =
    igMosaicStills.length > 0 ||
    pictureUrls.length > 0 ||
    tweetStills.length > 0 ||
    tumblrImages.length > 0 ||
    Boolean(instagramFrame) ||
    hasPlayers ||
    tweetLinks.some(link => Boolean(link.tweet?.video)) ||
    kind === 'words' ||
    kind === 'amazon' ||
    kind === 'music' ||
    kind === 'video' ||
    kind === 'chat' ||
    kind === 'pdf' ||
    kind === 'gif' ||
    kind === 'tumblr' ||
    kind === 'wikipedia' ||
    kind === 'websites' ||
    kind === 'radio' ||
    kind === 'xusers'
  const mosaicShowsTileFaces =
    mosaic &&
    (igMosaicStills.length > 0 ||
      Boolean(instagramFrame) ||
      hasPlayers ||
      tweetStills.length > 0 ||
      tumblrImages.length > 0 ||
      tweetLinks.some(link => Boolean(link.tweet?.video)) ||
      (pictureUrls.length > 0 && kind !== 'words' && kind !== 'amazon' && !titlePage))
  if (queuedAway || (mosaic && !mosaicHasFace)) return null

  const activityKind = (activityMove && isOldeKind(activityMove.desk) ? activityMove.desk : null)
    ?? mosaicMark?.kind
    ?? kind
  const activityChannel = OLDE_CHANNELS.find(channel => channel.kind === activityKind)
  const activityDesk = activityKind ? oldeDeskFromSlug(activityKind) : null
  const filedAt = new Date(activityMove?.at ?? display.createdAt)
  const activityWhen = Number.isNaN(filedAt.getTime()) ? '' : oldeWhen(filedAt)
  const activityObject = activity ? oldeActivityObject({
    kind,
    profileName,
    workTitle: display.work?.title,
    links: displayLinks,
    tweet: tweetLinks.find(link => link.tweet)?.tweet,
    chat: titleLinks.find(link => isOldeChatUrl(link.url)) ?? null,
    wikipedia: titleLinks.find(link => isOldeWikipediaUrl(link.url)) ?? null,
    website: kind === 'websites' ? titleLinks[0] ?? null : null,
    pdf: kind === 'pdf' ? titleLinks[0] ?? null : null,
    radio: radioLink,
  }) : null
  const activityPlace = activityKind
    ? ACTIVITY_PLACE[activityKind] ?? activityChannel?.label.replace(/^\./, '') ?? activityKind
    : ''
  const activityName = profile?.title?.trim() || handle

  return (
    // Poster first, then their remark, then the passage, then the
    // action row. Replies hang under the unit in .olde-thread-replies.
    <article
      className={`${isComment ? 'olde-quote olde-quote-talk' : 'olde-quote'}${activity ? ' is-activity' : ''}${activity && activityMove ? ` is-move${activityMove.newTop ? ' is-move-top' : ''}` : ''}${canArrange ? ' is-queue' : ''}${queueMode ? ' is-queue-pick' : ''}${dropOver ? ' is-drop-target' : ''}${kindlePage ? ' is-kindle-page' : ''}${titlePage || profilePage ? ' is-title-page' : ''}${profilePage ? ' is-profile-page' : ''}${radioPage ? ' is-radio-page' : ''}`}
      style={markStyle}
      onDragOver={
        canArrange
          ? event => {
              if (!peekOldeQueueDrag() || peekOldeQueueDrag()?.fromId === quote.id) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDropOver(true)
            }
          : undefined
      }
      onDragLeave={
        canArrange
          ? event => {
              if (event.currentTarget.contains(event.relatedTarget as Node)) return
              setDropOver(false)
            }
          : undefined
      }
      onDrop={
        canArrange
          ? event => {
              event.preventDefault()
              const drag = peekOldeQueueDrag()
              endOldeQueueDrag()
              setDropOver(false)
              if (drag) void acceptQueueDrag(drag)
            }
          : undefined
      }
    >
      <ActivityShell
        activity={activity}
        meta={activity ? (
          <div className="olde-activity-meta">
            <Link
              href={oldeProfilePath(handle)}
              className="olde-activity-avatar"
              aria-label={`${oldePrefixedHandle(handle)} on wvrld`}
              title={oldePrefixedHandle(handle)}
              onClick={event => event.stopPropagation()}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={oldeAvatarSrc(profile)}
                alt=""
                style={oldeAvatarCropStyle(profile)}
              />
            </Link>
            {activityKind ? (
              <MosaicFolder
                row
                kind={activityKind}
                href={activityDesk ? oldeDeskHref(activityDesk) : null}
                label={activityPlace || activityKind}
              />
            ) : null}
            <div className="olde-activity-copy">
              <p className="olde-activity-line">
                <Link href={oldeProfilePath(handle)} className="olde-activity-who">{activityName}</Link>
                {activityMove && !activityMove.newTop && activityMove.count > 1 ? (
                  ' rearranged'
                ) : (
                  <>
                    {activityMove ? ' moved a post ' : ' added a post '}
                    {activityPlace
                      ? activityMove?.newTop ? 'to the top of ' : activityMove ? 'in ' : 'to '
                      : null}
                  </>
                )}
                {activityPlace ? (
                  activityDesk ? (
                    <Link href={oldeDeskHref(activityDesk)} className="olde-activity-where">{activityPlace}</Link>
                  ) : (
                    <span className="olde-activity-where">{activityPlace}</span>
                  )
                ) : null}
              </p>
              <p className="olde-activity-sub">
                {activityWhen ? (
                  <time dateTime={filedAt.toISOString()} title={oldeDate(filedAt)}>
                    {activityWhen}
                  </time>
                ) : null}
                {activityObject && (activityObject.lead || activityObject.text) ? (
                  <Link href={oldeQuotePath(display.id)} className="olde-activity-detail">
                    {[activityObject.lead, activityObject.text].filter(Boolean).join(' ')}
                  </Link>
                ) : null}
                {activityName !== handle ? <span>{oldePrefixedHandle(handle)}</span> : null}
                {activityMove && activityMove.count > 1 ? (
                  <span>{activityMove.count} posts moved</span>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}
      >
      {kindlePage && (
        <OldeAmazonCover
          image={display.work?.imageUrl || oldeAmazonLinkFace(display.links).image}
          workId={display.work?.id}
          href={
            oldeAmazonBookHref({
              links: display.links,
              author: display.author?.name,
              work: display.work?.title,
              catalog: amazonCatalog,
            })
          }
          links={display.links}
          title={display.work?.title || oldeAmazonLinkFace(display.links).title}
          author={display.author?.name}
          stars={stars}
        />
      )}
      {coverSrc && peek && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={oldePostedPictureUrl(coverSrc)}
          alt=""
          className="olde-quote-cover-peek"
          style={{ left: peek.x + 24, top: Math.max(8, peek.y - 224) }}
        />
      )}
      {picOpen && (
        <OldeWindow
          id={`pic-${display.id}`}
          title="Pictures"
          ariaLabel="Pictures"
          open
          onClose={() => {
            setPicOpen(false)
            setPicSum(null)
          }}
          centered
          defaultSize={oldePictureFrame(
            picSum ?? Math.max(oldePostFeatureStills(display).length, 1) * 1.25,
            Math.max(oldePostFeatureStills(display).length, 1),
          )}
          className="olde-window olde-window-flush olde-pic-modal"
        >
          <div className="olde-page is-mosaic olde-pic-stage">
            <OldeFeatureRow
              tiles={oldePostFeatureStills(display).map(src => {
                const own = oldePictureSourceUrl(display, src)
                const href = own && !isOldeImageUrl(own) ? own : (oldeQuoteOutboundUrl(display) || own)
                return { src: oldePostedPictureUrl(src), href, raw: src }
              })}
              alt={(display.text || '').replace(/\s+/g, ' ').trim()}
              desk={kind}
              onMeasure={setPicSum}
              onTileClick={() => {
                setPicOpen(false)
                setPicSum(null)
              }}
              renderMarks={tile => (
                <>
                  {mosaicFaces()}
                  {mosaicActions(tile.raw)}
                </>
              )}
            />
          </div>
        </OldeWindow>
      )}

      {picPeek && (
        <OldeImagePeek at={picPeek} src={oldePostedPictureUrl(picPeek.src)}>
          <div className="olde-credit olde-credit-keeper olde-peek-post-credit">
            <span className={`olde-credit-banner-link${isOldeAiHandle(aspect ? aspectOwner.handle : handle) ? ' olde-ai-face' : ''}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={aspect ? aspectOwner.src : queuePoster?.src ?? oldeAvatarSrc(profile)}
                alt=""
                className="olde-credit-banner"
                style={aspect ? aspectOwner.style : queuePoster?.style ?? oldeAvatarCropStyle(profile)}
              />
            </span>
            <div className="olde-credit-id">
              <p className="olde-credit-eyebrow">
                {aspect
                  ? `posted by ${oldePrefixedHandle(aspectOwner.handle)} · ${oldeWhen(new Date(display.createdAt))}`
                  : `posted by ${oldePrefixedHandle(handle)} · ${oldeWhen(new Date(display.createdAt))}`}
              </p>
              {aspect && (
                <p className="olde-credit-eyebrow">found by {aspect.label}</p>
              )}
              {display.author?.name && <p className="olde-credit-name">{display.author.name}</p>}
              {display.work?.title && <p className="olde-credit-name">{display.work.title}</p>}
              {sourceHref && (
                <p className="olde-credit-eyebrow">{remarkUrlLabel(sourceHref)}</p>
              )}
            </div>
          </div>
        </OldeImagePeek>
      )}

      {who}

      <div className="olde-quote-card">
      <div className="olde-quote-body">
        {!isRepost && !inThread && quote.replyTo && (
          <p className="olde-quote-context">
            replying to{' '}
            <Link href={oldeProfilePath(oldeProfileHandle(quote.replyTo.userProfile))} className="olde-quote-handle">
              {oldePrefixedHandle(quote.replyTo.userProfile)}
            </Link>
          </p>
        )}

        {/* The passage block. The cover peek rides hovers over it only,
            not the row. */}
        <div
          className={`olde-quote-slab${stacked ? ' olde-slab-media' : ''}${instagramFrame ? ' olde-slab-instagram' : ''}`}
          onMouseMove={e => {
            if (mosaic || !coverSrc) return
            setPeek({ x: e.clientX, y: e.clientY })
          }}
          onMouseLeave={() => setPeek(null)}
        >
          {radioPage && radioLink ? <OldeRadioCard url={radioLink.url} /> : null}
          {profilePage && profileLink && profileName ? (
            <a
              className="olde-chat-open"
              href={profileLink.url}
              target="_blank"
              rel="noreferrer"
            >
              <blockquote className="olde-quote-text" style={markStyle}>
                <span className="olde-quote-marklight">
                  <span className="olde-profile-face" aria-hidden>
                    {profileLink.xProfile?.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profileLink.xProfile.avatar} alt="" />
                    ) : (
                      <span className="olde-x-circle-glyph" />
                    )}
                  </span>
                  <span className="olde-quote-mark-text">{profileName}</span>
                  {profileHandle ? <span className="olde-title-url">@{profileHandle}</span> : null}
                </span>
              </blockquote>
            </a>
          ) : null}
          {igMosaicStills.length > 0 && (
            <div className={`olde-tweet-photos${igMosaicStills.length > 1 ? ' is-gallery' : ''}`}>
              {igMosaicStills.map(src => (
                <span key={src} className="olde-tweet-photo">
                  {postedPicture(src)}
                  {canArrange && (
                    <OldePicRemove disabled={busy} onClick={() => void removeQueuePicture(src)} />
                  )}
                </span>
              ))}
            </div>
          )}
          {instagramFrame && instagramLink && (
            <div className="olde-mosaic-media">
              <OldeInstagram
                href={instagramLink.url}
                src={instagramFrame.src}
                title={oldeLinkTitle(instagramLink)}
                reel={oldeInstagramShortcode(instagramLink.url)?.type === 'reel'}
              />
              {mosaicFaces()}
              {mosaicActions()}
            </div>
          )}
          {kind !== 'websites' && kind !== 'xusers' && !videoMosaic && !igMosaicStills.length && isPicturePost && pictureUrls.length === 1 && picLayout === 'masonry' && !useGalleryGrid && (
            <span className="olde-quote-pic">
              {postedPicture(pictureUrls[0], 'olde-quote-picture')}
              {canArrange && (
                <OldePicRemove disabled={busy} onClick={() => void removeQueuePicture(pictureUrls[0])} />
              )}
            </span>
          )}
          {kind !== 'websites' && kind !== 'xusers' && useGalleryGrid && !igMosaicStills.length && (
            <div
              className={`olde-quote-pictures ${
                picLayout === 'masonry' ? 'olde-image-grid' : `olde-pictures-${picLayout}`
              }${galleryCols === 2 ? ' is-cols-2' : ''}`}
            >
              {packedGallery.map((item, index) => {
                const reorderClass =
                  canArrange && reorderOver === index ? ' is-reorder-target' : ''
                return (
                <span
                  key={item.url}
                  className={`olde-image-item olde-quote-slab${reorderClass}`}
                  onDragOver={canArrange ? onGalleryTileOver(index) : undefined}
                  onDragLeave={canArrange ? () => setReorderOver(null) : undefined}
                  onDrop={canArrange ? onGalleryTileDrop(index) : undefined}
                >
                  {postedPicture(item.url)}
                  {canArrange && item.type === 'image' && (
                    <OldePicRemove disabled={busy} onClick={() => void removeQueuePicture(item.url)} />
                  )}
                </span>
                )
              })}
            </div>
          )}
          {(() => {
            // The slab's reading matter — shared between the plain stack and
            // the column under a full-width player.
            const body = (
              <>
                {mosaic && tumblrImages.length > 0 ? (
                  <div className={`olde-tweet-photos${tumblrImages.length > 1 ? ' is-gallery' : ''}`}>
                    {(() => {
                      const bands = tumblrSquareRows(tumblrImages, tumblrRatios)
                      const spans = bands.map(band => {
                        const sum = band.reduce((total, src) => total + (tumblrRatios[src] ?? 1), 0) || 1
                        return 1 / sum
                      })
                      const spanTotal = spans.reduce((total, span) => total + span, 0) || 1
                      return bands.map((band, bandIndex) => {
                      const ratios = band.map(src => tumblrRatios[src] ?? 1)
                      const sum = ratios.reduce((total, ratio) => total + ratio, 0) || 1
                      let used = 0
                      return (
                        <div
                          className="olde-tumblr-row"
                          key={band[0]}
                          style={{ '--tumblr-span': spans[bandIndex] / spanTotal } as CSSProperties}
                        >
                          {band.map((src, index) => {
                            const share = index === band.length - 1
                              ? 100 - used
                              : (ratios[index] / sum) * 100
                            if (index < band.length - 1) used += share
                            return (
                            <span
                              key={src}
                              className="olde-tweet-photo"
                              style={{
                                '--tumblr-ratio': ratios[index],
                                '--tumblr-share': `${share}%`,
                              } as CSSProperties}
                            >
                              <a
                                href={outboundHref || src}
                                target="_blank"
                                rel="noreferrer"
                                className="olde-pic-source olde-tweet-cover"
                                onClick={holdMosaicPicture}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={oldePostedPictureUrl(src)}
                                  alt=""
                                  onLoad={event => {
                                    const img = event.currentTarget
                                    if (!img.naturalWidth || !img.naturalHeight) return
                                    const ratio = img.naturalWidth / img.naturalHeight
                                    setTumblrRatios(prev => (prev[src] === ratio ? prev : { ...prev, [src]: ratio }))
                                  }}
                                  onError={() => hideBrokenPicture(src)}
                                />
                              </a>
                              {canArrange ? (
                                <OldePicRemove disabled={busy} onClick={() => void removeQueuePicture(src)} />
                              ) : null}
                              {mosaicFaces()}
                              {mosaicActions(src)}
                            </span>
                            )
                          })}
                        </div>
                      )
                    })
                    })()}
                    {tumblrTitle ? <span className="olde-hover-title">{tumblrTitle}</span> : null}
                  </div>
                ) : null}
                {/* Tweet extracts: the tweet's words as the passage. */}
                {tweetLinks.map(link => (
                  <OldeTweetExtract
                    key={link.url}
                    link={link}
                    quoteId={display.id}
                    markStyle={markStyle}
                    mosaicX={mosaic}
                    mosaicHref={link.url}
                    mosaicPoster={posterBadge()}
                    mosaicKind={kindBadge()}
                    mosaicPost={postBadge()}
                    mosaicTools={mosaicActions}
                    onPictureClick={holdMosaicPicture}
                    videoOnly={videoMosaic}
                    hiddenPhotos={droppedPics}
                    onRemovePhoto={canArrange ? src => void removeQueuePicture(src) : undefined}
                    onBrokenPhoto={hideBrokenPicture}
                    removeBusy={busy}
                  />
                ))}
                {titleLinks.map(link => (
                  <a
                    key={link.url}
                    className="olde-chat-open"
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <blockquote className="olde-quote-text" style={markStyle}>
                      <span className="olde-quote-marklight">
                        <span className="olde-quote-mark-text">
                          {kind === 'chat'
                            ? oldeChatWindowTitle(link)
                            : kind === 'wikipedia'
                              ? oldeWikipediaTitle(link)
                              : oldeWebsiteTitle(link)}
                        </span>
                        <span className="olde-title-url">{oldeCardUrlLabel(link.url)}</span>
                      </span>
                    </blockquote>
                  </a>
                ))}
                {!titlePage && chatLinks.map(link => (
                  <figure key={link.url} className="olde-chat">
                    <blockquote className="olde-quote-text olde-chat-q" style={markStyle}>
                      <span className="olde-quote-marklight">
                        <span className="olde-quote-mark-text">{link.chat!.question}</span>
                        <QuoteCardSource
                          name={link.chat!.model}
                          meta={link.chat!.title || null}
                        />
                      </span>
                    </blockquote>
                    <p className="olde-chat-a">{link.chat!.answer}</p>
                  </figure>
                ))}
                {isComment && display.text && !hideNativeText && !chatLinks.length && (
                    <p
                      className="olde-quote-comment"
                      draggable={canArrange}
                      onDragStart={
                        canArrange
                          ? event => {
                              beginOldeQueueDrag(
                                queuePayload('text', { text: display.text, fromNative: true }),
                                event.dataTransfer,
                              )
                            }
                          : undefined
                      }
                      onDragEnd={canArrange ? endOldeQueueDrag : undefined}
                    >
                      {display.text}
                    </p>
                )}
                {quotePassages.map((passage, index) =>
                  isComment || titlePage ? null : (
                    <blockquote
                      key={`passage-${index}`}
                      className="olde-quote-text"
                      style={markStyle}
                      draggable={canArrange && !kindlePage}
                      onDragStart={
                        canArrange
                          ? event => {
                              beginOldeQueueDrag(
                                queuePayload('text', {
                                  text: passage.text,
                                  fromNative: Boolean(passage.fromNative),
                                }),
                                event.dataTransfer,
                              )
                            }
                          : undefined
                      }
                      onDragEnd={canArrange ? endOldeQueueDrag : undefined}
                    >
                      <span className="olde-quote-marklight">
                        {kindlePage ? null : (
                          <>
                            <span className="olde-quote-mark-text">{passage.text}</span>
                            {passageSource}
                          </>
                        )}
                      </span>
                    </blockquote>
                  ),
                )}
                {rowLinks.length > 0 && !titlePage && <OldeLinkList links={rowLinks} />}
              </>
            )
            return (
              <>
                {playerFrames.map(player => (
                  <div
                    key={player.url}
                    className="olde-media-frame"
                    onDragOver={
                      canArrange
                        ? event => {
                            if (!peekOldeQueueDrag()) return
                            event.preventDefault()
                            event.dataTransfer.dropEffect = 'move'
                            setDropOver(true)
                          }
                        : undefined
                    }
                    onDrop={
                      canArrange
                        ? event => {
                            event.preventDefault()
                            const drag = peekOldeQueueDrag()
                            endOldeQueueDrag()
                            setDropOver(false)
                            if (drag && drag.fromId !== quote.id) void acceptQueueDrag(drag)
                          }
                        : undefined
                    }
                  >
                    {canArrange && (
                      <span
                        className="olde-media-drag"
                        draggable
                        title="Drag into another post"
                        onDragStart={event => {
                          event.stopPropagation()
                          beginOldeQueueDrag(
                            queuePayload('embed', { url: player.url }),
                            event.dataTransfer,
                          )
                        }}
                        onDragEnd={endOldeQueueDrag}
                      />
                    )}
                    {isOldeYoutubeUrl(player.url) ? (
                      <OldeYoutubeCover
                        href={player.url}
                        openHref={tweetHref}
                        image={player.link.image}
                        title={oldeLinkTitle(player.link)}
                        source={player.link.creator}
                        stars={stars}
                      />
                    ) : mosaic && isOldeSpotifyUrl(player.url) ? (
                      <OldeSpotifyCover
                        href={player.url}
                        image={player.link.image}
                        title={oldeLinkTitle(player.link)}
                        stars={stars}
                      />
                    ) : (
                      <iframe
                        src={player.embed.src}
                        title={oldeLinkTitle(player.link)}
                        loading="lazy"
                        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                        allowFullScreen
                        scrolling={player.embed.height ? 'no' : undefined}
                        suppressHydrationWarning
                        style={
                          player.embed.aspect
                            ? { aspectRatio: player.embed.aspect }
                            : { height: player.embed.height }
                        }
                      />
                    )}
                    {mosaicFaces()}
                    {mosaicActions()}
                  </div>
                ))}
                {body}
              </>
            )
          })()}
        </div>

        {sourceCredit && !sourceInCards && (
          <div className="olde-quote-credits">
            {/* Source hangs under the passage, same indent. */}
            <div className="olde-credit-margin">
              {sourceCredit}
            </div>
          </div>
        )}
      </div>
      </div>

      {mosaic && !mosaicShowsTileFaces && !radioPage ? mosaicFaces() : null}
      {queueMode ? (
        <OldeQueueChoice quoteId={display.id} onDone={() => setQueuedAway(true)} />
      ) : null}
      {mosaic && !mosaicShowsTileFaces ? mosaicActions() : null}

      <div className="olde-quote-foot">
        <div className="olde-credit olde-credit-react">
          <QuoteActions
            quoteId={display.id}
            arrangeId={quote.id}
            initialCount={display._count.quoteLikes}
            initialLiked={likedByViewer}
            replyCount={display._count.replies}
            repostCount={display._count.reposts}
            initialReposted={repostedByViewer}
            canDelete={canDelete}
            viewerCanAct={viewerCanAct}
            onEmend={canDelete && !isRepost ? beginEmend : undefined}
            queueMode={queueMode}
            onQueueDone={() => setQueuedAway(true)}
            onComment={queueMode ? () => setCommenting(open => !open) : undefined}
            commenting={commenting}
            undoSnapshot={canArrange ? currentSnapshot() : null}
            canQueue={!queueMode && canDelete && oldeCanPostAsRadios(viewerHandle)}
            shareUrl={outboundHref}
            profileDesk={profileDesk}
            pictureEditor={
              !queueMode && canArrange && useGalleryGrid
                ? {
                    layout: picLayout,
                    busy: busy || expanding,
                    expanding,
                    onLayout: next => void setQueueLayout(next),
                    onMore:
                      pictureUrls.length < OLDE_PICTURE_EXPAND_MAX
                        ? () => void expandQueuePictures()
                        : undefined,
                  }
                : null
            }
          />
        </div>
        {queueMode && commenting && (
          <QuoteComposer
            accessLocked={!viewerCanAct}
            viewerHandle={viewerHandle}
            viewerName={viewerName}
            viewerBanner={viewerBanner}
            replyToId={display.id}
            embedded
          />
        )}
      </div>
      </ActivityShell>
    </article>
  )
}
