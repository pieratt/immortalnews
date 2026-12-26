import type { ArtifactPostType } from '@/lib/artifactTypes'
import { ARTIFACT_TYPE_ICONS } from '@/lib/artifactTypes'

/**
 * Object-type marks for Sand. Player / Primer / Moodboard / Sandbox use the
 * authored SVGs (currentColor so nav + selectors can tint them).
 */
export default function ArtifactTypeIcon({
  type,
  className,
}: {
  type: ArtifactPostType | string
  className?: string
}) {
  const cls = `sand-type-icon sand-type-icon-${type} ${className || ''}`.trim()

  if (type === 'text') {
    // Speech bubble — same stroke weight / viewBox language as the object marks.
    return (
      <svg className={cls} viewBox="0 0 2.61 2.61" width="1em" height="1em" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="0.2"
          strokeMiterlimit={10}
          d="M2.2.35c.17,0,.31.14.31.31v.95c0,.17-.14.31-.31.31H1.15L.55,2.35v-.43H.41c-.17,0-.31-.14-.31-.31V.66c0-.17.14-.31.31-.31H2.2z"
        />
      </svg>
    )
  }

  if (type === 'page' || type === 'zine') {
    // Cinema UI — landscape player on top, two index underlines beneath.
    // Same stroke / viewBox language as Primer / Moodboard / Sandbox marks.
    return (
      <svg className={cls} viewBox="0 0 2.61 2.61" width="1em" height="1em" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10}>
          <rect x="0.15" y="0.2" width="2.31" height="1.35" rx="0.22" ry="0.22" />
          <line x1="0.15" y1="1.9" x2="2.46" y2="1.9" />
          <line x1="0.15" y1="2.41" x2="2.46" y2="2.41" />
        </g>
      </svg>
    )
  }

  if (type === 'postcard') {
    // Landscape 3:2 card — the packed-link surface.
    return (
      <svg className={cls} viewBox="0 0 2.61 2.61" width="1em" height="1em" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10}>
          <rect x="0.18" y="0.58" width="2.25" height="1.45" rx="0.16" ry="0.16" />
        </g>
      </svg>
    )
  }

  if (type === 'scroll') {
    // Stacked chapters — vertical reading document.
    return (
      <svg className={cls} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </g>
      </svg>
    )
  }

  if (type === 'research') {
    // Same viewBox / left gutter as Surf so the nav column lines up.
    return (
      <svg className={cls} viewBox="0 0 2.61 2.61" width="1em" height="1em" aria-hidden="true">
        <line x1="0.05" y1="0.15" x2="2.56" y2="0.15" fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10} />
        <line x1="0.05" y1="0.76" x2="2.56" y2="0.76" fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10} />
        <line x1="0.05" y1="1.37" x2="2.56" y2="1.37" fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10} />
        <line x1="0.05" y1="1.98" x2="2.56" y2="1.98" fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10} />
        <line x1="0.05" y1="2.46" x2="2.56" y2="2.46" fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10} />
      </svg>
    )
  }

  if (type === 'gallery') {
    return (
      <svg className={cls} viewBox="0 0 2.81 2.81" width="1em" height="1em" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="0.2" strokeMiterlimit={10}>
          <line x1="2.66" y1="0.83" x2="0.15" y2="0.83" />
          <line x1="2.66" y1="1.46" x2="0.15" y2="1.46" />
          <line x1="2.66" y1="2.09" x2="0.15" y2="2.09" />
          <line x1="0.78" y1="0.21" x2="0.78" y2="2.71" />
          <line x1="1.41" y1="0.21" x2="1.41" y2="2.71" />
          <line x1="2.03" y1="0.21" x2="2.03" y2="2.71" />
          <rect x="0.1" y="0.1" width="2.61" height="2.61" rx="0.38" ry="0.38" />
        </g>
      </svg>
    )
  }

  if (type === 'blank') {
    return (
      <svg className={cls} viewBox="0 0 2.61 2.61" width="1em" height="1em" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2.16,.2c.14,0,.25,.11,.25,.25v1.72c0,.14-.11,.25-.25,.25H.45c-.14,0-.25-.11-.25-.25V.45c0-.14,.11-.25,.25-.25h1.72m0-.2H.45c-.25,0-.45,.2-.45,.45v1.72c0,.25,.2,.45,.45,.45h1.72c.25,0,.45-.2,.45-.45V.45c0-.25-.2-.45-.45-.45h0Z"
        />
      </svg>
    )
  }

  const glyph = (type in ARTIFACT_TYPE_ICONS)
    ? ARTIFACT_TYPE_ICONS[type as ArtifactPostType]
    : '⬡'
  return (
    <span className={className} aria-hidden="true">{glyph}</span>
  )
}
