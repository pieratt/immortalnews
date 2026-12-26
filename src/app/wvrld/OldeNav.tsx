'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import MagazineAuthModal from '@/components/interview/MagazineAuthModal'
import { oldePrefixedHandle } from '@/lib/oldeTechShared'
import OldeWindow from './OldeWindow'

export const OLDE_LOGIN_EVENT = 'olde:login-request'
export const OLDE_ABOUT_EVENT = 'olde:about-request'

type Member = {
  handle: string
  name: string
  avatarSrc: string
  email: string
  avatarUrl: string | null
  headerUrl: string | null
  bannerHistory: string[]
  description: string | null
  website: string | null
  location: string | null
  highlightBg: string | null
  highlightInk: string | null
} | null

/**
 * Quiet site machinery: the login modal (summoned from anywhere via
 * OLDE_LOGIN_EVENT) and, for admins only, a faded body-swap dropdown
 * parked in the far-right corner.
 */
export default function OldeNav({
  member,
  inhabit,
}: {
  member: Member
  /** Admin only: every handle the admin can act as (the body-swap list). */
  inhabit?: string[] | null
}) {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [swapping, setSwapping] = useState(false)

  async function inhabitAs(handle: string) {
    if (swapping) return
    setSwapping(true)
    try {
      await fetch('/api/inhabit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle }),
      })
      router.refresh()
    } finally {
      setSwapping(false)
    }
  }

  // Any component (composer, like buttons) can summon the login modal.
  useEffect(() => {
    const onRequest = () => setAuthOpen(true)
    window.addEventListener(OLDE_LOGIN_EVENT, onRequest)
    return () => window.removeEventListener(OLDE_LOGIN_EVENT, onRequest)
  }, [])

  return (
    <>
      {member && inhabit?.length ? (
        <div className="olde-inhabit">
          <select
            className="olde-inhabit-select"
            value={member.handle}
            disabled={swapping}
            aria-label="Act as member"
            onChange={event => void inhabitAs(event.target.value)}
          >
            {!inhabit.includes(member.handle) && (
              <option value={member.handle}>{oldePrefixedHandle(member.handle)}</option>
            )}
            {inhabit.map(handle => (
              <option key={handle} value={handle}>
                {oldePrefixedHandle(handle)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <OldeWindow
        id="login"
        title="Login"
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        defaultSize={{ w: 420, h: 280 }}
        autoHeight
        cascade={3}
        className="olde-window olde-window-flush"
      >
        <div className="olde-window-fill">
          <MagazineAuthModal
            open={authOpen}
            embedded
            onClose={() => setAuthOpen(false)}
            onAuthenticated={() => {
              setAuthOpen(false)
              router.refresh()
            }}
          />
        </div>
      </OldeWindow>
    </>
  )
}
