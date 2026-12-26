'use client'

import { useRef, useState, type ChangeEvent } from 'react'

/** Insert Cloudinary image URLs into a prompt at the caret (or append). */
export function insertImageUrlsAtCursor(
  text: string,
  urls: string[],
  selectionStart: number,
  selectionEnd: number,
) {
  const start = Math.max(0, Math.min(selectionStart, text.length))
  const end = Math.max(start, Math.min(selectionEnd, text.length))
  const before = text.slice(0, start)
  const after = text.slice(end)
  const labeled = /(?:^|\n)(?:image|cover|photo|picture|background)\s*:\s*$/i.test(before)
  const block = labeled
    ? urls.join('\n')
    : urls.map(url => `Image: ${url}`).join('\n')
  const lead = before.length > 0 && !before.endsWith('\n') && !labeled ? '\n' : ''
  const trail = after.length > 0 && !after.startsWith('\n') ? '\n' : ''
  const inserted = `${lead}${block}${trail}`
  return {
    next: `${before}${inserted}${after}`,
    cursor: before.length + inserted.length,
  }
}

/**
 * Hidden file picker → `/api/artifacts/uploads` (Cloudinary `wvrld/sand-posts`).
 * Used by PROMPT.md and CARD.md editors so makers can drop local images into
 * their aesthetics / content briefs.
 */
export default function PromptImageUploadButton({
  disabled,
  onUploaded,
  onError,
  multiple = true,
  label = 'Image',
}: {
  disabled?: boolean
  onUploaded: (urls: string[]) => void
  onError?: (message: string) => void
  multiple?: boolean
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length || uploading) return
    setUploading(true)
    try {
      const form = new FormData()
      for (const file of files) form.append('files', file)
      const response = await fetch('/api/artifacts/uploads', { method: 'POST', body: form })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not upload images')
      const urls = (Array.isArray(data.uploads) ? data.uploads : [])
        .map((row: { url?: string }) => (typeof row?.url === 'string' ? row.url.trim() : ''))
        .filter(Boolean)
      if (!urls.length) throw new Error('Upload returned no image URLs')
      onUploaded(urls)
    } catch (reason) {
      onError?.(reason instanceof Error ? reason.message : 'Could not upload images')
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={event => void handleChange(event)}
      />
      <button
        type="button"
        className="upload"
        disabled={disabled || uploading}
        onClick={() => inputRef.current?.click()}
        title="Upload image(s) from your computer to Cloudinary and insert the URL"
      >
        {uploading ? 'Uploading…' : label}
      </button>
    </>
  )
}
