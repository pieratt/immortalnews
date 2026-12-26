'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { AuthorAvatar, ForumFrame } from '../ForumBoard'
import { forumFetcher } from '../forumShared'
import { forumLastSeen, forumSite } from '@/lib/forumRows'
import type { ForumMember } from '@/lib/forumMembers'

const joined = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** The roll: every member, with whether they are around or when they last were. */
export default function ForumMembersPage() {
  // Read when the page opens, at most once a minute. Nothing here ticks on its own.
  const { data, error } = useSWR<{ members: ForumMember[] }>('/api/forum/members', forumFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  })
  const members = data?.members || []
  const online = members.filter(member => forumLastSeen(member.lastActiveAt) === 'online').length

  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>
          Members
          {data && <span className="forum-page-count">{members.length}</span>}
          {online > 0 && <span className="forum-page-count forum-members-online">{online} online</span>}
        </h1>
      </div>
      {error ? (
        <p className="forum-empty">Could not load the members.</p>
      ) : !data ? (
        <p className="forum-empty">Loading…</p>
      ) : (
        <div className="forum-members" role="table" aria-label="Members">
          <div className="forum-members-labels" role="row">
            <span role="columnheader" aria-label="Member" />
            <span role="columnheader" className="forum-member-about" aria-label="About" />
            <span role="columnheader" className="forum-member-joined">joined</span>
            <span role="columnheader">last seen</span>
          </div>
          {members.map(member => {
            const seen = forumLastSeen(member.lastActiveAt)
            const site = forumSite(member.website)
            return (
              <div
                key={member.slug}
                className={seen === 'online' ? 'forum-member is-online' : 'forum-member'}
                role="row"
              >
                <Link href={`/forum/u/${member.slug}`} className="forum-member-who" role="cell">
                  <span className="forum-face"><AuthorAvatar author={member} size={20} /></span>
                  <span className="forum-member-name">{member.username}</span>
                </Link>
                <span className="forum-member-about" role="cell">
                  {site && (
                    <a className="forum-member-site" href={site.href} rel="noreferrer" target="_blank">
                      {site.label}
                    </a>
                  )}
                  {member.description && <span className="forum-member-bio">{member.description}</span>}
                </span>
                <span className="forum-member-joined" role="cell">{joined(member.joinedAt)}</span>
                <span className="forum-member-seen" role="cell">
                  {seen === 'online' && <span className="forum-member-dot" aria-hidden />}
                  {seen}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </ForumFrame>
  )
}
