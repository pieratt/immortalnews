'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { signIn } from 'next-auth/react'

interface SignInModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function SignInModal({ isOpen, onClose }: SignInModalProps) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [mounted, setMounted] = useState(false)
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setMounted(true)
    let el = document.getElementById('wvrld-modal-root') as HTMLElement | null
    if (!el) {
      el = document.createElement('div')
      el.id = 'wvrld-modal-root'
      el.style.position = 'fixed'
      el.style.inset = '0'
      el.style.zIndex = '2147483647'
      el.style.pointerEvents = 'none'
      document.body.appendChild(el)
    }
    setPortalEl(el)
  }, [])

  useEffect(() => {
    if (!portalEl) return
    portalEl.style.pointerEvents = isOpen ? 'auto' : 'none'
  }, [isOpen, portalEl])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address')
      return
    }

    setStatus('sending')
    setErrorMessage('')

    try {
      const callbackUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}${window.location.search}`
          : '/forum'
      const result = await signIn('email', {
        email: email.trim().toLowerCase(),
        redirect: false,
        callbackUrl,
      })

      if (result?.error) {
        setStatus('error')
        setErrorMessage('Failed to send magic link. Please try again.')
      } else {
        setStatus('sent')
      }
    } catch (error) {
      setStatus('error')
      setErrorMessage('Something went wrong. Please try again.')
    }
  }

  const handleClose = () => {
    setEmail('')
    setStatus('idle')
    setErrorMessage('')
    onClose()
  }

  if (!isOpen || !mounted || !portalEl) return null

  const modal = (
    <div 
      className="fixed inset-0 flex items-center justify-center"
      onClick={handleClose}
    >
      <div 
        className="p-8 type-small"
        style={{ 
          backgroundColor: 'var(--c2, #ffffff)',
          color: 'var(--c1, #000000)',
          borderRadius: '0.5rem',
          width: '420px',
          maxWidth: '90vw',
          border: '1px solid var(--c1)',
          padding: '22px 26px 22px 32px'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div className="type-small" style={{ opacity: 0.9 }}>
            {status === 'sent' ? 'CHECK YOUR EMAIL' : 'SIGN IN'}
          </div>
          <button 
            className="type-small hover:underline" 
            onClick={handleClose} 
            style={{ marginLeft: 'auto', cursor: 'pointer' }}
          >
            Close
          </button>
        </div>
        <div style={{ height: 1, background: 'color-mix(in srgb, var(--c1) 20%, transparent)', margin: '10px 0 18px' }} />

        {status === 'sent' ? (
          <div className="type-small" style={{ lineHeight: 1.6 }}>
            <p style={{ marginBottom: '12px' }}>
              We sent a magic link to <strong>{email}</strong>
            </p>
            <p style={{ opacity: 0.7 }}>
              Click the link in your email to sign in. You can close this window.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label className="type-small" style={{ display: 'block', marginBottom: '16px' }}>
              <span style={{ display: 'block', marginBottom: '8px', opacity: 0.7 }}>EMAIL ADDRESS</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                disabled={status === 'sending'}
                className="w-full rounded type-small"
                style={{
                  background: 'transparent',
                  color: 'inherit',
                  border: '1px solid color-mix(in srgb, var(--c1) 20%, transparent)',
                  padding: '10px 12px',
                  outline: 'none'
                }}
                autoFocus
              />
            </label>

            {errorMessage && (
              <div className="type-small" style={{ color: 'tomato', marginBottom: '12px' }}>
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={status === 'sending'}
              className="type-small"
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                background: 'var(--c1)',
                color: 'var(--c2)',
                cursor: status === 'sending' ? 'not-allowed' : 'pointer',
                opacity: status === 'sending' ? 0.6 : 1,
                border: 'none'
              }}
            >
              {status === 'sending' ? 'Sending...' : 'Send magic link'}
            </button>

            <div className="type-small" style={{ marginTop: '16px', opacity: 0.6, lineHeight: 1.5 }}>
              We&apos;ll email you a magic link for a password-free sign in.
            </div>
          </form>
        )}
      </div>
    </div>
  )

  return createPortal(modal, portalEl)
}

