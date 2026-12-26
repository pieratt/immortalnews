'use client'

/** Hover-reveal × on an image the viewer can edit. Parent must be
 *  `position: relative` — the button is absolutely pinned to its corner. */
export default function OldePicRemove({
  label = 'Remove picture',
  disabled,
  onClick,
}: {
  label?: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="olde-pic-remove"
      disabled={disabled}
      aria-label={label}
      title={label}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => {
        event.preventDefault()
        event.stopPropagation()
        onClick()
      }}
    >
      ×
    </button>
  )
}
