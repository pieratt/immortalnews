import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import OldeAcceptInvite from './OldeAcceptInvite'
import {
  isOldeAiHandle,
  oldeAvatarCropStyle,
  oldeAvatarSrc,
  oldeProfileHandle,
  oldeProfilePath,
} from '@/lib/oldeTechShared'

function siteHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  }
}

const DESK_USER_SELECT = {
  id: true,
  slug: true,
  username: true,
  title: true,
  description: true,
  website: true,
  location: true,
  avatarUrl: true,
  imageHistory: true,
  _count: { select: { quotes: { where: { visibility: 'public' as const } } } },
} as const

const HOUSE_HANDLE = 'pieratt'
const WAITING_CHECKERS = [
  { cols: 10, rows: 10 },
  { cols: 7, rows: 14 },
  { cols: 14, rows: 6 },
  { cols: 9, rows: 13 },
] as const
const SEAT_CHECKERS = [
  { cols: 8, rows: 11 },
  { cols: 13, rows: 7 },
  { cols: 6, rows: 9 },
  { cols: 11, rows: 15 },
  { cols: 9, rows: 6 },
] as const

export type OldeDeskUser = Awaited<ReturnType<typeof loadOldeDeskUsers>>[number]

function isHouseHandle(profile: { slug?: string | null; username?: string | null }) {
  return oldeProfileHandle(profile).toLowerCase() === HOUSE_HANDLE
}

function CheckerFace({ cols, rows }: { cols: number; rows: number }) {
  const squares = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if ((row + col) % 2 !== 0) continue
      squares.push(
        <rect
          key={`${col}-${row}`}
          className="olde-user-checker-on"
          x={col}
          y={row}
          width={1}
          height={1}
        />,
      )
    }
  }
  return (
    <span className="olde-user-card-face is-checker" aria-hidden>
      <svg
        className="olde-user-card-checker"
        viewBox={`0 0 ${cols} ${rows}`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        {squares}
      </svg>
    </span>
  )
}

/** House member first; the rest of the five-up are empty seats. */
export async function loadOldeDeskUsers() {
  const profiles = await prisma.userProfile.findMany({
    where: { user: { email: { not: null } } },
    orderBy: { id: 'asc' },
    take: 24,
    select: DESK_USER_SELECT,
  })
  const humans = profiles.filter(profile => !isOldeAiHandle(oldeProfileHandle(profile)))
  const house = humans.find(isHouseHandle)
  return house ? [house] : []
}

export function OldeUserCard({
  profile,
  top = false,
  number,
}: {
  profile: OldeDeskUser
  top?: boolean
  number?: number
}) {
  const handle = oldeProfileHandle(profile)
  const name = profile.title?.trim() || handle
  const bio = profile.description?.trim() || ''
  const place = profile.location?.trim() || ''
  const site = profile.website?.trim() || ''
  const items = profile._count.quotes
  return (
    <Link
      href={oldeProfilePath(handle)}
      className={`olde-user-card${top ? ' is-top' : ''}`}
      aria-label={`@${handle}`}
    >
      {number ? <span className="olde-user-card-number">{number}</span> : null}
      <span
        className="olde-user-card-face"
        style={oldeAvatarCropStyle(profile)}
        aria-hidden
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={oldeAvatarSrc(profile)} alt="" />
      </span>
      <span className="olde-user-card-meta">
        <span className="olde-user-card-name">{name}</span>
        <span className="olde-user-card-handle">@{handle}</span>
        {bio ? <span className="olde-user-card-bio">{bio}</span> : null}
        {site ? <span className="olde-user-card-site">{siteHost(site)}</span> : null}
        {place ? <span className="olde-user-card-place">{place}</span> : null}
        <span className="olde-user-card-count">{items}</span>
      </span>
    </Link>
  )
}

function OldeWaitingCard({
  cols,
  rows,
  top = false,
  number,
}: {
  cols: number
  rows: number
  top?: boolean
  number: number
}) {
  return (
    <article
      className={`olde-user-card is-waiting${top ? ' is-top' : ''}`}
      aria-label="Accept invite"
    >
      <span className="olde-user-card-number">{number}</span>
      <CheckerFace cols={cols} rows={rows} />
      <span className="olde-user-card-meta">
        <OldeAcceptInvite number={number} />
      </span>
    </article>
  )
}

export function oldeDeskUserCards(users: OldeDeskUser[]) {
  const house = users.find(isHouseHandle) ?? users[0] ?? null
  const cards = []
  let number = 1
  if (house) {
    cards.push(<OldeUserCard key={`user-${house.id}`} profile={house} top number={number} />)
    number += 1
  }
  WAITING_CHECKERS.forEach((grid, slot) => {
    cards.push(
      <OldeWaitingCard
        key={`wait-${slot}`}
        cols={grid.cols}
        rows={grid.rows}
        top
        number={number}
      />,
    )
    number += 1
  })
  SEAT_CHECKERS.forEach((grid, slot) => {
    cards.push(
      <OldeWaitingCard
        key={`seat-${slot}`}
        cols={grid.cols}
        rows={grid.rows}
        number={number}
      />,
    )
    number += 1
  })
  return cards
}
