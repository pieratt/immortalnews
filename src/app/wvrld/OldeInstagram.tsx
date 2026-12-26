'use client'

/**
 * Instagram permalink as a Look picture: the official embed, cropped
 * to the photograph (profile bar and "View more" stay off-canvas).
 * The frame is tall (3:4) so a gallery still is not sliced to 4:5.
 * Clicking through opens the post on Instagram.
 */
export default function OldeInstagram({
  href,
  src,
  title,
  reel = false,
}: {
  href: string
  src: string
  title: string
  reel?: boolean
}) {
  return (
    <a
      className={`olde-instagram${reel ? ' is-reel' : ''}`}
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={title}
    >
      <iframe
        src={src}
        title={title}
        loading="lazy"
        scrolling="no"
        tabIndex={-1}
        allow="encrypted-media; picture-in-picture"
        suppressHydrationWarning
      />
    </a>
  )
}
