'use client'

import { EmojiPicker } from 'frimousse'
import './forum-emoji-picker.css'

/**
 * Every emoji, to search or scroll through. The picker itself is Frimousse,
 * which comes with no look of its own: all of how it looks is in
 * forum-emoji-picker.css. The list of emoji is fetched the first time a
 * picker is opened, and kept by the browser after that.
 */
export default function ForumEmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  // On a touch screen the keyboard would come up over the picker: it waits to be asked for.
  const typing = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  return (
    <EmojiPicker.Root className="forum-emoji-picker" columns={7} onEmojiSelect={({ emoji }) => onPick(emoji)}>
      <EmojiPicker.Search className="forum-emoji-search" placeholder="Search emoji" aria-label="Search emoji" autoFocus={typing} />
      <EmojiPicker.Viewport className="forum-emoji-viewport">
        <EmojiPicker.Loading className="forum-emoji-note">Loading…</EmojiPicker.Loading>
        <EmojiPicker.Empty className="forum-emoji-note">Nothing by that name.</EmojiPicker.Empty>
        <EmojiPicker.List
          className="forum-emoji-list"
          components={{
            CategoryHeader: ({ category, ...props }) => (
              <div {...props} className="forum-emoji-category">{category.label}</div>
            ),
            Row: ({ children, ...props }) => (
              <div {...props} className="forum-emoji-row">{children}</div>
            ),
            Emoji: ({ emoji, ...props }) => (
              <button {...props} type="button" className="forum-emoji" title={emoji.label}>{emoji.emoji}</button>
            ),
          }}
        />
      </EmojiPicker.Viewport>
    </EmojiPicker.Root>
  )
}
