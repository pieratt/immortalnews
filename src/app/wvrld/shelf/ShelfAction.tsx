'use client'

import { useState, type ReactNode } from 'react'
import { OLDE_SETTINGS_EVENT, SHELF_ADD_EVENT, type ShelfKind } from '@/lib/shelfShared'
import { OLDE_ABOUT_EVENT, OLDE_LOGIN_EVENT } from '../OldeNav'

type ShelfActionName = 'add' | 'login' | 'settings' | 'about' | 'share'

/**
 * A button that asks the page for one of its windows, or copies the
 * page's address. Lets server-rendered sections carry live controls.
 */
export default function ShelfAction({
  action,
  kind,
  className,
  children,
}: {
  action: ShelfActionName
  /** For `add`: the shelf to open the Add window on. */
  kind?: ShelfKind | null
  className?: string
  children: ReactNode
}) {
  const [copied, setCopied] = useState(false)

  const run = async () => {
    if (action === 'add') {
      window.dispatchEvent(new CustomEvent(SHELF_ADD_EVENT, { detail: kind ? { kind } : {} }))
    } else if (action === 'login') {
      window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
    } else if (action === 'settings') {
      window.dispatchEvent(new Event(OLDE_SETTINGS_EVENT))
    } else if (action === 'about') {
      window.dispatchEvent(new Event(OLDE_ABOUT_EVENT))
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
      } catch {
        /* clipboard blocked: leave the label alone */
      }
    }
  }

  return (
    <button type="button" className={className} onClick={() => void run()}>
      {action === 'share' && copied ? 'Link copied' : children}
    </button>
  )
}
