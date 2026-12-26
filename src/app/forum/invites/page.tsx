'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ForumFrame } from '../ForumBoard'
import { inviteGuideHref, type InviteGuide } from '@/lib/forumInviteGuide'
import { FORUM_SITE_HOST, FORUM_SITE_ORIGIN } from '@/lib/siteHosts'

type Invite = {
  id: number
  code: string
  open: boolean
  status: string
  createdAt: string
  acceptedAt: string | null
  joined: { username: string; slug: string } | null
  anon: boolean
}
type InviteList = { credits: number; invites: Invite[]; guide?: InviteGuide | null }

/** Short link on the real site. Local dev has no /i/ route, so it uses the long form. */
function inviteUrl(code: string) {
  if (typeof window !== 'undefined' && window.location.hostname !== FORUM_SITE_HOST) {
    return `${window.location.origin}/forum?invite=${code}`
  }
  return `${FORUM_SITE_ORIGIN}/i/${code}`
}

const shown = (url: string) => url.replace(/^https?:\/\//, '')

function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
    </svg>
  )
}

export default function ForumInvitesPage() {
  const { data, error, mutate } = useSWR<InviteList>(
    '/api/forum/invites',
    async (url: string) => {
      const res = await fetch(url)
      if (!res.ok) throw new Error('Could not load invitations.')
      return res.json()
    },
    { revalidateOnFocus: true },
  )
  const [problem, setProblem] = useState('')
  const [copied, setCopied] = useState<number | null>(null)

  const copy = async (invite: Invite) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(invite.code))
      setCopied(invite.id)
      setTimeout(() => setCopied(current => (current === invite.id ? null : current)), 1600)
    } catch {
      setProblem('Could not copy. Select the link and copy it by hand.')
    }
  }

  /** Ticked, the seat leaves no trace: neither bio names the other. */
  const setAnon = async (invite: Invite, anon: boolean) => {
    if (!data) return
    setProblem('')
    const next = { ...data, invites: data.invites.map(row => (row.id === invite.id ? { ...row, anon } : row)) }
    try {
      await mutate(
        async () => {
          const res = await fetch('/api/forum/invites', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: invite.id, anon }),
          })
          if (!res.ok) throw new Error('Could not save.')
          return next
        },
        { optimisticData: next, rollbackOnError: true, revalidate: false },
      )
    } catch {
      setProblem('Could not save that. Try again.')
    }
  }

  // The post on how this works. The server finds it by its name, whether it
  // is a thread of its own or one reply inside another.
  const guide = data?.guide

  const left = data ? data.invites.filter(invite => invite.open).length : 0

  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>
          Invites
          {data && <span className="forum-page-count">{left} left</span>}
        </h1>
      </div>
      <p className="forum-invites-note">
        Anons are encouraged.
        {guide && (
          <>
            {' '}
            Read <Link href={inviteGuideHref(guide)}>Invitations &amp; Anon</Link>.
          </>
        )}
      </p>
      {error ? (
        <p className="forum-empty">Could not load invitations.</p>
      ) : !data ? (
        <p className="forum-empty">Loading…</p>
      ) : data.invites.length === 0 ? (
        <p className="forum-empty">You have no invitations.</p>
      ) : (
        <>
          {problem && <p className="forum-invites-problem">{problem}</p>}
          <table className="forum-invites">
            <thead>
              <tr>
                <th>Link</th>
                <th aria-label="Copy" />
                <th>Recipient</th>
                <th className="forum-invites-anon" title="Hide who invited whom on both bios">Anon</th>
              </tr>
            </thead>
            <tbody>
              {data.invites.map(invite => (
                <tr key={invite.id} className={invite.open ? undefined : 'is-used'}>
                  <td className="forum-invites-link">{shown(inviteUrl(invite.code))}</td>
                  <td className="forum-invites-copy">
                    {invite.open && (
                      <button
                        type="button"
                        onClick={() => copy(invite)}
                        aria-label="Copy link"
                        title="Copy link"
                      >
                        {copied === invite.id ? 'Copied' : <CopyIcon />}
                      </button>
                    )}
                  </td>
                  <td className="forum-invites-who">
                    {invite.joined ? (
                      <Link href={`/forum/u/${invite.joined.slug}`}>@{invite.joined.username}</Link>
                    ) : invite.open ? (
                      '—'
                    ) : (
                      'Used'
                    )}
                  </td>
                  <td className="forum-invites-anon">
                    <input
                      type="checkbox"
                      checked={invite.anon}
                      onChange={event => setAnon(invite, event.target.checked)}
                      aria-label="Anon: hide who invited whom"
                      title="Hide who invited whom on both bios"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </ForumFrame>
  )
}
