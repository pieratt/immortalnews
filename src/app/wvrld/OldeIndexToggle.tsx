'use client'

/**
 * The caret that folds the meta index. Controlled when the desk owns
 * the open state; otherwise it toggles `is-index-open` on the nearest
 * .olde-feed-unit.
 */
export default function OldeIndexToggle({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      className={`olde-index-toggle${open ? ' is-open' : ''}`}
      aria-expanded={open}
      aria-label={open ? 'Show less' : 'Show all'}
      title="Show all"
      onClick={() => onToggle(!open)}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M5.5 8l4.5 4.5L14.5 8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    </button>
  )
}
