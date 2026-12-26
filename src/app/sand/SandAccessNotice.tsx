'use client'

import Link from 'next/link'

/** Shown when create/upload/publish APIs return invite_required or sign_in_required. */
export default function SandAccessNotice({
  code,
  message,
  onDismiss,
}: {
  code?: 'sign_in_required' | 'invite_required'
  message?: string
  onDismiss?: () => void
}) {
  const isSignIn = code === 'sign_in_required'
  const copy = message || (isSignIn
    ? 'Sign in to create on Wvrld.'
    : 'Wvrld is invite-only. Sign in with an invited email to create or publish.')

  return (
    <div className="sand-access-notice" role="status">
      <p>{copy}</p>
      <div className="sand-access-notice__actions">
        <Link href="/api/auth/signin" className="sand-access-notice__link">
          Sign in
        </Link>
        {onDismiss && (
          <button type="button" onClick={onDismiss} className="sand-access-notice__dismiss">
            Dismiss
          </button>
        )}
      </div>
    </div>
  )
}

export function sandAccessMessage(data: { code?: string; error?: string }) {
  if (data.code === 'sign_in_required' || data.code === 'invite_required') {
    return {
      code: data.code as 'sign_in_required' | 'invite_required',
      message: data.error || undefined,
    }
  }
  return null
}
