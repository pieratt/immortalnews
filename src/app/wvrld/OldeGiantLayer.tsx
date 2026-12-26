'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const FADE_MS = 480

/**
 * Full-viewport blur overlay. Open tabs and About now use OldeWindow;
 * this stays for any leftover giant scene.
 */
export default function OldeGiantLayer({
  open,
  onClose,
  onMountedChange,
  label,
  children,
}: {
  open: boolean
  onClose: () => void
  onMountedChange?: (mounted: boolean) => void
  label: string
  children: ReactNode
}) {
  const [mounted, setMounted] = useState(false)
  const [on, setOn] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      onMountedChange?.(true)
      return
    }
    setOn(false)
    if (!mounted) return
    const done = window.setTimeout(() => {
      setMounted(false)
      onMountedChange?.(false)
    }, FADE_MS)
    return () => window.clearTimeout(done)
  }, [open, mounted, onMountedChange])

  useEffect(() => {
    if (!mounted || !open) return
    const frame = window.requestAnimationFrame(() => setOn(true))
    return () => window.cancelAnimationFrame(frame)
  }, [mounted, open])

  useEffect(() => {
    if (!mounted) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mounted, onClose])

  if (!mounted) return null

  const host = document.querySelector('.olde') ?? document.body

  return createPortal(
    <div
      className={`olde-about-layer${on ? ' is-on' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={event => {
        if (event.target !== event.currentTarget) return
        onClose()
      }}
    >
      <div className="olde-about-blur" aria-hidden />
      {children}
    </div>,
    host,
  )
}
