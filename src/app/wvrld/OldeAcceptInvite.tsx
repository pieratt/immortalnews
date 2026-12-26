'use client'

import { useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

import OldeWindow from './OldeWindow'

type Phase = 'form' | 'waitlisted' | 'removed'
type Status = 'idle' | 'busy' | 'error'

function readInviteToken() {
  return new URLSearchParams(window.location.search).get('invite')?.trim() || ''
}

/**
 * Every empty card offers accept invite. The window asks for an email.
 * An invited address joins. Any other address is waitlisted.
 */
export default function OldeAcceptInvite({
  number,
  face,
}: {
  number: number
  face?: ReactNode
}) {
  const [token, setToken] = useState('')
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [phase, setPhase] = useState<Phase>('form')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    const read = () => setToken(readInviteToken())
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (status === 'busy') return
    const next = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      setStatus('error')
      setError('Enter an email address.')
      return
    }
    setStatus('busy')
    setError('')
    try {
      const res = await fetch('/api/invitations/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: next, token: token || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus('error')
        setError(typeof data.error === 'string' ? data.error : 'Could not continue. Try again.')
        return
      }
      if (data.invited) {
        window.location.href = data.fresh ? '/?welcome=1' : '/'
        return
      }
      setStatus('idle')
      setPhase('waitlisted')
    } catch {
      setStatus('error')
      setError('Could not continue. Try again.')
    }
  }

  async function remove() {
    if (status === 'busy') return
    setStatus('busy')
    setError('')
    try {
      const res = await fetch('/api/invitations/join', { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus('error')
        setError(typeof data.error === 'string' ? data.error : 'Could not remove that email.')
        return
      }
      setStatus('idle')
      setPhase('removed')
    } catch {
      setStatus('error')
      setError('Could not remove that email.')
    }
  }

  const holdPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation()
  }

  return (
    <>
      {face ? (
        <button
          type="button"
          className="olde-source-pick-face olde-source-invite-face"
          aria-label="Accept invite"
          onPointerDown={holdPointer}
          onClick={() => setOpen(true)}
        >
          {face}
        </button>
      ) : null}
      <button
        type="button"
        className="olde-user-card-invite olde-user-card-accept"
        onPointerDown={holdPointer}
        onClick={() => setOpen(true)}
      >
        accept invite
      </button>
      {open ? (
        <OldeWindow
          id={`invite-${number}`}
          title="accept invite"
          open
          onClose={() => setOpen(false)}
          defaultSize={{ w: 400, h: 300 }}
          centered
          className="olde-window olde-window-flush"
        >
          <div className="olde-settings-body olde-waitlist-body">
            {phase === 'removed' ? (
              <p className="olde-invite-note">Your email was removed from the waitlist.</p>
            ) : null}
            {phase === 'waitlisted' ? (
              <>
                <p className="olde-invite-note">
                  Thank you but you have not yet been invited. Your email has been added to the waitlist.
                </p>
                <button
                  type="button"
                  className="sand-modal-btn olde-invite-remove"
                  disabled={status === 'busy'}
                  onClick={() => void remove()}
                >
                  {status === 'busy' ? 'Removing…' : 'Remove from Waitlist'}
                </button>
              </>
            ) : null}
            {phase === 'form' ? (
              <form onSubmit={submit}>
                <p className="sand-modal-quiet" id={`invite-ask-${number}`}>what&apos;s your email?</p>
                <label className="sand-modal-field">
                  <input
                    type="email"
                    className="sand-modal-input"
                    value={email}
                    maxLength={254}
                    required
                    autoFocus
                    autoComplete="email"
                    aria-labelledby={`invite-ask-${number}`}
                    placeholder="gully@foyle.com"
                    onChange={event => setEmail(event.target.value)}
                  />
                </label>
                {error ? <p className="sand-modal-error">{error}</p> : null}
                <button
                  type="submit"
                  className="sand-modal-btn primary olde-waitlist-submit"
                  disabled={status === 'busy'}
                >
                  {status === 'busy' ? 'Checking…' : 'Continue'}
                </button>
              </form>
            ) : null}
            {phase !== 'form' && error ? <p className="sand-modal-error">{error}</p> : null}
          </div>
        </OldeWindow>
      ) : null}
    </>
  )
}
