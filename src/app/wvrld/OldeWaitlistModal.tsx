'use client'

import { useEffect, useState } from 'react'
import '@/app/sand/sand-modals.css'
import OldeWindow from './OldeWindow'

type Status = 'idle' | 'busy' | 'done' | 'error'

/**
 * Apply as a desktop Window. Mosaic stays live underneath.
 */
export default function OldeWaitlistModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [xHandle, setXHandle] = useState('')
  const [website, setWebsite] = useState('')
  const [company, setCompany] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName('')
    setEmail('')
    setXHandle('')
    setWebsite('')
    setCompany('')
    setStatus('idle')
    setError('')
  }, [open])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (status === 'busy' || status === 'done') return
    setStatus('busy')
    setError('')
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, xHandle, website, company }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setStatus('error')
        setError(data.error || 'Could not save. Try again.')
        return
      }
      setStatus('done')
    } catch {
      setStatus('error')
      setError('Could not save. Try again.')
    }
  }

  return (
    <OldeWindow
      id="apply"
      title="apply"
      open={open}
      onClose={onClose}
      defaultSize={{ w: 420, h: 520 }}
      autoHeight
      cascade={3}
      className="olde-window olde-window-flush"
    >
      <div className="olde-window-fill">
        <div className="olde-settings-head" data-drag-handle aria-label="Drag">
          <div className="olde-settings-tabs">
            <span className="olde-settings-tab is-on">apply</span>
          </div>
        </div>
        <form className="olde-settings-body olde-waitlist-body" onSubmit={submit}>
          <label className="olde-waitlist-honey" aria-hidden="true">
            Company
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={company}
              onChange={event => setCompany(event.target.value)}
            />
          </label>
          <label className="sand-modal-field">
            <span>name</span>
            <input
              type="text"
              className="sand-modal-input"
              value={name}
              maxLength={80}
              required
              autoFocus
              autoComplete="name"
              placeholder="Your name"
              disabled={status === 'done'}
              onChange={event => setName(event.target.value)}
            />
          </label>
          <label className="sand-modal-field">
            <span>email</span>
            <input
              type="email"
              className="sand-modal-input"
              value={email}
              maxLength={254}
              required
              autoComplete="email"
              placeholder="you@example.com"
              disabled={status === 'done'}
              onChange={event => setEmail(event.target.value)}
            />
          </label>
          <label className="sand-modal-field">
            <span>x account</span>
            <input
              type="text"
              className="sand-modal-input"
              value={xHandle}
              maxLength={64}
              autoComplete="off"
              placeholder="@handle"
              disabled={status === 'done'}
              onChange={event => setXHandle(event.target.value)}
            />
          </label>
          <label className="sand-modal-field">
            <span>your site</span>
            <input
              type="text"
              className="sand-modal-input"
              value={website}
              maxLength={240}
              autoComplete="url"
              placeholder="yoursite.com"
              disabled={status === 'done'}
              onChange={event => setWebsite(event.target.value)}
            />
          </label>
          {error && <p className="sand-modal-error">{error}</p>}
          <button
            type="submit"
            className="sand-modal-btn primary olde-waitlist-submit"
            disabled={status === 'busy' || status === 'done'}
          >
            {status === 'busy' ? 'Saving…' : 'Submit'}
          </button>
          {status === 'done' && (
            <p className="olde-waitlist-thanks">
              thank you, i may or may not be in touch, but either way I deeply
              appreciate the interest. — B
            </p>
          )}
        </form>
      </div>
    </OldeWindow>
  )
}
