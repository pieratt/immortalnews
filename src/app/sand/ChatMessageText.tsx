'use client'

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

function renderParts(content: string): ReactNode[] {
  const parts = content.split(
    /(\*\*[^*]+\*\*|\*[^*\n]+\*|!\[[^\]]*\]\(https?:\/\/[^)\s]+\)|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<]+)/g,
  )
  return parts.map((part, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(part)
    if (bold) return <strong key={`bold-${index}`}>{bold[1]}</strong>
    const italic = /^\*([^*\n]+)\*$/.exec(part)
    if (italic) return <em key={`em-${index}`}>{italic[1]}</em>
    const image = /^!\[([^\]]*)\]\((https?:\/\/[^)]+)\)$/.exec(part)
    if (image) {
      return (
        <a
          key={`img-${image[2]}-${index}`}
          className="sand-msg-image-link"
          href={image[2]}
          target="_blank"
          rel="noreferrer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="sand-msg-image" src={image[2]} alt={image[1] || 'Generated image'} loading="lazy" />
        </a>
      )
    }
    const markdownLink = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(part)
    if (markdownLink) {
      return (
        <a key={`${markdownLink[2]}-${index}`} href={markdownLink[2]} target="_blank" rel="noreferrer">
          {markdownLink[1]}
        </a>
      )
    }
    if (!/^https?:\/\//.test(part)) return part
    const href = part.replace(/[),.;!?]+$/, '')
    const suffix = part.slice(href.length)
    return (
      <span key={`${href}-${index}`}>
        <a href={href} target="_blank" rel="noreferrer">{href}</a>
        {suffix}
      </span>
    )
  })
}

/**
 * Chat body with optional line clamp + “Show full message”.
 * Clamp only applies when the text actually overflows.
 */
export default function ChatMessageText({
  content,
  clampLines,
}: {
  content: string
  /** When set, collapse long copy and offer an expand control. */
  clampLines?: number
}) {
  const pRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const clamped = Boolean(clampLines) && !expanded

  useLayoutEffect(() => {
    const el = pRef.current
    if (!el || !clampLines || expanded) {
      setOverflows(false)
      return
    }
    setOverflows(el.scrollHeight > el.clientHeight + 2)
  }, [content, clampLines, expanded])

  const style = clamped
    ? ({ WebkitLineClamp: clampLines } as CSSProperties)
    : undefined

  return (
    <>
      <p
        ref={pRef}
        className={clamped ? 'sand-msg-clamp' : undefined}
        style={style}
      >
        {renderParts(content)}
      </p>
      {clampLines && overflows && !expanded && (
        <button
          type="button"
          className="sand-msg-expand"
          onClick={() => setExpanded(true)}
        >
          Show full message
        </button>
      )}
      {clampLines && expanded && (
        <button
          type="button"
          className="sand-msg-expand"
          onClick={() => setExpanded(false)}
        >
          Show less
        </button>
      )}
    </>
  )
}
