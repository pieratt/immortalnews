'use client'

import { SessionProvider } from 'next-auth/react'

export default function Providers({ children }: { children: React.ReactNode }) {
  // Database sessions: every focus check is a Postgres query, and a focused
  // tab was enough to keep Neon from sleeping. The cookie still lasts.
  return (
    <SessionProvider refetchInterval={0} refetchOnWindowFocus={false}>
      {children}
    </SessionProvider>
  )
}
