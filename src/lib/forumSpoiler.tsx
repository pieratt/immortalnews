'use client'

import React, { useState } from 'react'

/**
 * Something the author hid: a black box until the reader presses it, then
 * the words or the picture as written. What is under the box cannot be read,
 * selected or followed until then, and once shown it stays shown.
 *
 * `text` runs along a line, `image` stands in for one picture at its own size,
 * and `block` covers whole paragraphs.
 */
export function ForumSpoiler({
  kind,
  children,
}: {
  kind: 'text' | 'image' | 'block'
  children: React.ReactNode
}) {
  const [shown, setShown] = useState(false)
  // A span everywhere but round paragraphs: it may sit in the middle of a sentence.
  const Tag = kind === 'block' ? 'div' : 'span'
  const Body = kind === 'block' ? 'div' : 'span'
  const name = `forum-spoiler is-${kind}`

  if (shown) {
    return (
      <Tag className={`${name} is-shown`}>
        <Body className={kind === 'block' ? 'forum-spoiler-body forum-md' : 'forum-spoiler-body'}>{children}</Body>
      </Tag>
    )
  }

  const show = (event: React.SyntheticEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setShown(true)
  }
  return (
    <Tag
      className={name}
      role="button"
      tabIndex={0}
      aria-label="Spoiler. Press to show it."
      title="Spoiler: click to show"
      onClick={show}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') show(event)
      }}
    >
      {kind !== 'text' && (
        <span className="forum-spoiler-label" aria-hidden>
          Spoiler
        </span>
      )}
      <Body
        className={kind === 'block' ? 'forum-spoiler-body forum-md' : 'forum-spoiler-body'}
        aria-hidden
      >
        {children}
      </Body>
    </Tag>
  )
}
