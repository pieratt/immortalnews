import Link from 'next/link'

/** Tiny one-line linked summary of the bubble this message replies to. */
export default function ReplyFootprint({
  who,
  excerpt,
  href,
}: {
  who?: string | null
  excerpt?: string | null
  href?: string | null
}) {
  const line = [who?.trim(), excerpt?.trim()].filter(Boolean).join(' · ')
  if (!line) return null
  if (href) {
    return (
      <Link className="sand-reply-footprint" href={href} title="Jump to original">
        {line}
      </Link>
    )
  }
  return <span className="sand-reply-footprint">{line}</span>
}

export function replyFootprintExcerpt(text: string, max = 72) {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`
}
