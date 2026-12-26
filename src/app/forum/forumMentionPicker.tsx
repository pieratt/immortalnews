'use client'

import React, { useCallback, useMemo, useState } from 'react'
import useSWR from 'swr'
import type { ForumMember } from '@/lib/forumMembers'
import { forumFetcher } from './forumShared'

/** A name a post can say: what forumMarkdown turns into a link. */
const SAYABLE = /^[a-z0-9][a-z0-9_-]{1,23}$/i
/** "@" and the start of a name, just before the caret, not inside an address or another word. */
const TYPING = /(?:^|[^\w@./-])@([a-z0-9_-]{0,23})$/i
const SHOWN = 6

type Typing = { start: number; end: number; partial: string }

/**
 * Names to pick from while typing "@" in a text box: the members whose names start with
 * what has been typed (then those that only contain it). ↑ ↓ to move, ↵ or Tab to fill in,
 * Esc to leave it. The roll is read only once someone starts a name, and at most once a minute.
 */
export function useForumMentionPicker(
  fieldRef: React.RefObject<HTMLTextAreaElement | null>,
  text: string,
  setText: (text: string) => void,
) {
  const [typing, setTyping] = useState<Typing | null>(null)
  const [picked, setPicked] = useState(0)
  const { data } = useSWR<{ members: ForumMember[] }>(typing ? '/api/forum/members' : null, forumFetcher, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
  })

  /** Look at what is just before the caret. Call on every change and caret move. */
  const look = useCallback(() => {
    const field = fieldRef.current
    if (!field || field.selectionStart !== field.selectionEnd) return setTyping(null)
    const end = field.selectionStart
    const found = field.value.slice(0, end).match(TYPING)
    if (!found) return setTyping(null)
    setTyping(now => {
      const next = { start: end - found[1].length - 1, end, partial: found[1].toLowerCase() }
      if (now?.start !== next.start || now.partial !== next.partial) setPicked(0)
      return next
    })
  }, [fieldRef])

  const matches = useMemo(() => {
    if (!typing || !data?.members) return []
    const named = data.members.map(member => ({
      member,
      say: SAYABLE.test(member.username) ? member.username : member.slug,
    })).filter(({ say }) => SAYABLE.test(say))
    const want = typing.partial
    const starts = named.filter(({ member, say }) => [say, member.username, member.slug].some(name => name.toLowerCase().startsWith(want)))
    const within = want
      ? named.filter(({ member, say }) => !starts.some(one => one.say === say) && [say, member.username].some(name => name.toLowerCase().includes(want)))
      : []
    return [...starts, ...within].slice(0, SHOWN)
  }, [typing, data])

  const choose = useCallback((say: string) => {
    if (!typing) return
    const after = text.slice(typing.end)
    const filled = `@${say}${/^\s/.test(after) ? '' : ' '}`
    setText(text.slice(0, typing.start) + filled + after)
    setTyping(null)
    const caret = typing.start + filled.length
    requestAnimationFrame(() => {
      const field = fieldRef.current
      if (!field) return
      field.focus()
      field.setSelectionRange(caret, caret)
    })
  }, [typing, text, setText, fieldRef])

  /** Call first in the box's onKeyDown: true when the key was the picker's. */
  const keyDown = useCallback((event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!typing || !matches.length || event.nativeEvent.isComposing) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setPicked(now => (now + step + matches.length) % matches.length)
      return true
    }
    if ((event.key === 'Enter' && !event.metaKey && !event.ctrlKey && !event.shiftKey) || event.key === 'Tab') {
      event.preventDefault()
      choose(matches[Math.min(picked, matches.length - 1)].say)
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setTyping(null)
      return true
    }
    return false
  }, [typing, matches, picked, choose])

  const menu = typing && matches.length ? (
    <ul className="forum-mention-menu" role="listbox" aria-label="Members">
      {matches.map(({ member, say }, at) => (
        <li
          key={member.slug}
          role="option"
          aria-selected={at === picked}
          className={at === picked ? 'is-picked' : undefined}
          // Pressing a name must not take the caret out of the box first.
          onMouseDown={event => { event.preventDefault(); choose(say) }}
          onMouseEnter={() => setPicked(at)}
        >
          @{say}
        </li>
      ))}
    </ul>
  ) : null

  return { look, keyDown, close: () => setTyping(null), menu }
}
