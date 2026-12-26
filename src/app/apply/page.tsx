'use client'

import Link from 'next/link'
import React from 'react'

const sans = "'Inter', system-ui, sans-serif"
const serif = "Times New Roman, serif"
const mono = "'Geist Mono', monospace"

type Status = 'idle' | 'submitting' | 'submitted' | 'error'

export default function ApplyPage() {
  const [built, setBuilt] = React.useState('')
  const [building, setBuilding] = React.useState('')
  const [contact, setContact] = React.useState('')
  const [status, setStatus] = React.useState<Status>('idle')
  const [message, setMessage] = React.useState('')

  const submitApplication = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (status === 'submitting') return

    setStatus('submitting')
    setMessage('')
    try {
      const response = await fetch('/api/forum/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ built, building, contact }),
      })
      const data = await response.json()
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'Could not submit application.')
      }
      setBuilt('')
      setBuilding('')
      setContact('')
      setStatus('submitted')
      setMessage('Application received. Thank you.')
    } catch (error: unknown) {
      setStatus('error')
      setMessage(error instanceof Error ? error.message : 'Could not submit application.')
    }
  }

  const c1 = 'var(--c1, #0b0b0e)'
  const c2 = 'var(--c2, #f3f3f3)'
  const isSubmitting = status === 'submitting'

  return (
    <main
      style={{
        minHeight: '100dvh',
        background: c1,
        color: c2,
        fontFamily: sans,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
      }}
    >
      <section style={{ width: '100%', maxWidth: 560 }}>
        <Link
          href="/forum"
          style={{
            display: 'inline-block',
            marginBottom: 28,
            color: c2,
            fontFamily: mono,
            fontSize: 10,
            letterSpacing: '0.04em',
            opacity: 0.5,
            textDecoration: 'none',
          }}
        >
          back to forum
        </Link>

        <h1 style={{ margin: 0, fontFamily: serif, fontSize: 36, fontWeight: 400, lineHeight: 1 }}>
          apply
        </h1>
        <p style={{ margin: '10px 0 28px', maxWidth: 420, fontSize: 13, lineHeight: 1.55, opacity: 0.58 }}>
          A small forum for people building a more beautiful internet. Tell us what you have made and where we can reach you.
        </p>

        {status === 'submitted' ? (
          <div
            style={{
              border: `1px solid color-mix(in srgb, ${c2} 14%, transparent)`,
              background: `color-mix(in srgb, ${c2} 4%, transparent)`,
              padding: 18,
              fontSize: 14,
              lineHeight: 1.5,
              color: c2,
            }}
          >
            {message}
          </div>
        ) : (
          <form onSubmit={submitApplication} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <FieldLabel label="What have you built?">
              <textarea
                value={built}
                onChange={(event) => setBuilt(event.target.value)}
                disabled={isSubmitting}
                required
                rows={7}
                placeholder="Projects, links, essays, prototypes, communities, companies, weird corners of the web..."
                style={textareaStyle(c2)}
              />
            </FieldLabel>

            <FieldLabel label="What are you building?">
              <textarea
                value={building}
                onChange={(event) => setBuilding(event.target.value)}
                disabled={isSubmitting}
                required
                rows={7}
                placeholder="What are you working toward now? Links and unfinished things are welcome."
                style={textareaStyle(c2)}
              />
            </FieldLabel>

            <FieldLabel label="Contact">
              <input
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                disabled={isSubmitting}
                required
                autoComplete="email"
                placeholder="email, website, X handle, or anything reliable"
                style={inputStyle(c2)}
              />
            </FieldLabel>

            {message && (
              <div style={{ color: status === 'error' ? '#ff7a66' : c2, fontSize: 12, lineHeight: 1.4, opacity: 0.8 }}>
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                width: '100%',
                border: `1px solid ${c2}`,
                borderRadius: 0,
                background: c2,
                color: c1,
                padding: '12px 14px',
                fontFamily: sans,
                fontWeight: 700,
                fontSize: 13,
                cursor: isSubmitting ? 'default' : 'pointer',
                opacity: isSubmitting ? 0.65 : 1,
              }}
            >
              {isSubmitting ? 'submitting...' : 'submit application'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

function FieldLabel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'block' }}>
      <span
        style={{
          display: 'block',
          marginBottom: 7,
          opacity: 0.58,
          fontFamily: mono,
          fontSize: 9,
          fontWeight: 700,
        }}
      >
        {label}
      </span>
      {children}
    </label>
  )
}

function inputStyle(c2: string): React.CSSProperties {
  return {
    width: '100%',
    boxSizing: 'border-box',
    border: `1px solid color-mix(in srgb, ${c2} 16%, transparent)`,
    borderRadius: 0,
    background: `color-mix(in srgb, ${c2} 3%, transparent)`,
    color: c2,
    padding: '11px 12px',
    fontFamily: sans,
    fontSize: 14,
    outline: 'none',
  }
}

function textareaStyle(c2: string): React.CSSProperties {
  return {
    ...inputStyle(c2),
    minHeight: 150,
    resize: 'vertical',
    lineHeight: 1.45,
  }
}
