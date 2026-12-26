'use client'

import { FormEvent, Suspense, useMemo, useState } from 'react'
import { signIn } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'

function LoginForm() {
  const searchParams = useSearchParams()
  const callbackUrl = useMemo(
    () => searchParams.get('callbackUrl') || '/',
    [searchParams],
  )
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!email.includes('@')) {
      setStatus('error')
      setErrorMessage('Enter a valid email address.')
      return
    }
    setStatus('sending')
    setErrorMessage('')
    const result = await signIn('email', {
      email: email.trim().toLowerCase(),
      redirect: false,
      callbackUrl,
    })
    if (result?.error) {
      setStatus('error')
      setErrorMessage('Failed to send magic link. Please try again.')
      return
    }
    setStatus('sent')
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        width: 'min(100%, 360px)',
        display: 'grid',
        gap: 14,
        border: '1px solid rgba(255,255,255,0.2)',
        borderRadius: 16,
        padding: 22,
        background: '#111',
      }}
    >
      <h1 style={{ margin: 0, fontSize: 28, fontWeight: 500 }}>Sign in</h1>
      <p style={{ margin: 0, opacity: 0.7, fontSize: 14, lineHeight: 1.45 }}>
        We&apos;ll email you a magic link.
      </p>
      <input
        type="email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="you@example.com"
        autoFocus
        style={{
          width: '100%',
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.25)',
          background: '#0a0a0a',
          color: '#fff',
          fontSize: 15,
        }}
      />
      {errorMessage && <div style={{ color: '#ff6f6f', fontSize: 13 }}>{errorMessage}</div>}
      {status === 'sent' ? (
        <p style={{ margin: 0, opacity: 0.85, fontSize: 14 }}>
          Check your email for the sign-in link.
        </p>
      ) : (
        <button
          type="submit"
          disabled={status === 'sending'}
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.35)',
            background: 'transparent',
            color: '#fff',
            cursor: 'pointer',
            fontSize: 14,
          }}
        >
          {status === 'sending' ? 'Sending…' : 'Email magic link'}
        </button>
      )}
    </form>
  )
}

export default function LoginPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: '#0a0a0a',
        color: '#f2f2f2',
        fontFamily: 'Georgia, "Times New Roman", serif',
      }}
    >
      <Suspense fallback={<p style={{ opacity: 0.7 }}>Loading…</p>}>
        <LoginForm />
      </Suspense>
    </main>
  )
}
