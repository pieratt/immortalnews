'use client'

import { useState, type ReactNode } from 'react'

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v11" />
      <path d="M8 7l4-4 4 4" />
      <path d="M5 13v6a1 1 0 001 1h12a1 1 0 001-1v-6" />
    </svg>
  )
}

export default function ShareButton({
  url,
  title,
  className = '',
  label = 'SHARE',
  copiedLabel,
  icon = false,
  sendArtifactId,
}: {
  url?: string
  title?: string
  className?: string
  label?: string
  /** Shown after a successful copy. Defaults from `label`. */
  copiedLabel?: string
  /** Render a share glyph instead of text (still announces via aria-label). */
  icon?: boolean
  /** When set, each copy bumps the artifact's anonymous "sends" counter. */
  sendArtifactId?: string
}) {
  const [copied, setCopied] = useState(false)
  const doneLabel = copiedLabel
    || (icon || label === '↗' ? '✓' : label.toLowerCase() === 'copy url' ? 'copied' : 'COPIED URL')

  // Low-tech send tally: the same anonymous per-artifact counter the postcard
  // Open button uses ("opens"). No cookies, no identity — a copied link is
  // counted as one send. Fire-and-forget; a failure never blocks the copy.
  function countSend() {
    if (!sendArtifactId) return
    void fetch(`/api/artifacts/${sendArtifactId}/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op: 'increment', key: 'sends' }),
      keepalive: true,
    }).catch(() => undefined)
  }

  async function share() {
    const shareUrl = url ? new URL(url, window.location.origin).toString() : window.location.href
    countSend()
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      const field = document.createElement('textarea')
      field.value = shareUrl
      field.style.position = 'fixed'
      field.style.opacity = '0'
      document.body.appendChild(field)
      field.select()
      document.execCommand('copy')
      field.remove()
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    }
  }

  let content: ReactNode = label
  if (icon) {
    content = copied ? <span aria-hidden="true">{doneLabel}</span> : <ShareIcon />
  } else if (copied) {
    content = doneLabel
  }

  return (
    <button
      type="button"
      className={`${className}${icon ? ' is-icon' : ''}`.trim()}
      onClick={() => void share()}
      aria-label={copied ? `Copied URL for ${title || 'this object'}` : `Share ${title || 'this object'}`}
      title={copied ? 'Copied' : 'Share'}
    >
      {content}
    </button>
  )
}
