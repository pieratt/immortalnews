'use client'

import { SavedURLsProvider } from '@/contexts/SavedURLsContext'
import { VisitedURLsProvider } from '@/contexts/VisitedURLsContext'
import ForumZoom from './ForumZoom'

/** Forum-only client contexts. SessionProvider lives in root `providers.tsx`. */
export default function ForumProviders({ children }: { children: React.ReactNode }) {
  return (
    <SavedURLsProvider>
      <VisitedURLsProvider>
        {children}
        <ForumZoom />
      </VisitedURLsProvider>
    </SavedURLsProvider>
  )
}
