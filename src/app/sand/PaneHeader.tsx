'use client'

import type { ReactNode } from 'react'

/** Expand to fill the workspace (corners out). */
export function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
    </svg>
  )
}

/** Restore from expanded (corners in). */
export function RestoreIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
    </svg>
  )
}

/**
 * Shared pane chrome: identity (left) · actions (middle) · window (right).
 * Expand toggles in place; × always means close — never restore.
 */
export default function PaneHeader({
  identity,
  actions,
  expanded = false,
  onExpand,
  onClose,
  expandLabel = 'Expand',
  restoreLabel = 'Restore',
  closeLabel = 'Close',
  className = '',
  'aria-label': ariaLabel = 'panel controls',
}: {
  identity?: ReactNode
  actions?: ReactNode
  expanded?: boolean
  onExpand?: () => void
  onClose?: () => void
  expandLabel?: string
  restoreLabel?: string
  closeLabel?: string
  className?: string
  'aria-label'?: string
}) {
  const hasWindow = Boolean(onExpand || onClose)

  return (
    <div
      className={`sand-pane-header object-workspace-controls${className ? ` ${className}` : ''}`}
      aria-label={ariaLabel}
    >
      {identity ? (
        <div className="sand-pane-header-identity">{identity}</div>
      ) : null}
      {actions ? (
        <div className="sand-pane-header-actions">{actions}</div>
      ) : null}
      {hasWindow ? (
        <div className="sand-pane-header-window">
          {onExpand ? (
            <button
              type="button"
              className="object-workspace-expand"
              aria-label={expanded ? restoreLabel : expandLabel}
              title={expanded ? restoreLabel : expandLabel}
              onClick={onExpand}
            >
              {expanded ? <RestoreIcon /> : <ExpandIcon />}
            </button>
          ) : null}
          {onClose ? (
            <button
              type="button"
              className="object-workspace-close"
              aria-label={closeLabel}
              title={closeLabel}
              onClick={onClose}
            >
              ×
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
