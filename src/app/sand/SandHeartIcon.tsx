/**
 * Heart with a lightning-bolt cutout — the site mark. Used as the fixed
 * top-left home button and as the Like glyph in ReactionButtons.
 */
export default function SandHeartIcon({
  className = 'sand-heart-icon',
}: {
  className?: string
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 16.91 14.07"
      width="1em"
      height="1em"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.52,0c-.88,0-1.69,.27-2.38,.72l-.76,2.33h1.86l-3.39,5.59,1.02-4.41h-1.69l.68-2.49c-.8-1.05-2.05-1.74-3.47-1.74C1.96,0,0,1.96,0,4.39c0,5.42,8.45,9.68,8.45,9.68,0,0,8.45-4.52,8.45-9.68,0-2.42-1.96-4.39-4.39-4.39Z" />
    </svg>
  )
}
