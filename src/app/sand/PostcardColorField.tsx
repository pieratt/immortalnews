'use client'

import { useEffect, useRef, useState } from 'react'
import { HexColorInput, HexColorPicker } from 'react-colorful'

type EyeDropperResult = { sRGBHex?: string }
type EyeDropperCtor = new () => { open: () => Promise<EyeDropperResult> }

/**
 * One postcard color control — a labeled swatch that opens a react-colorful
 * picker with a hex input, a native EyeDropper (when the browser has one),
 * and a reset back to the postcard default.
 */
export default function PostcardColorField({
  label,
  value,
  defaultHex,
  onChange,
  disabled = false,
}: {
  label: string
  /** Current custom hex, or '' when the postcard default is in use. */
  value: string
  /** Default shown on the chip while no custom color is set. */
  defaultHex: string
  onChange: (hex: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [hasEyeDropper, setHasEyeDropper] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const custom = Boolean(value)
  const shown = value || defaultHex

  useEffect(() => {
    setHasEyeDropper('EyeDropper' in window)
  }, [])

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function pickFromScreen() {
    const Dropper = (window as Window & { EyeDropper?: EyeDropperCtor }).EyeDropper
    if (!Dropper) return
    try {
      const result = await new Dropper().open()
      if (result?.sRGBHex) onChange(result.sRGBHex.toLowerCase())
    } catch {
      /* picker dismissed */
    }
  }

  return (
    <div className="postcard-color-field" ref={rootRef}>
      <button
        type="button"
        className={`postcard-color-swatch${custom ? ' is-custom' : ''}`}
        onClick={() => setOpen(current => !current)}
        disabled={disabled}
        aria-expanded={open}
        aria-label={`${label} color`}
      >
        <span className="postcard-color-chip" style={{ background: shown }} aria-hidden="true" />
        <span className="postcard-color-name">{label}</span>
        <code className="postcard-color-hex">{custom ? value : 'default'}</code>
      </button>
      {open && (
        <div className="postcard-color-pop" role="dialog" aria-label={`${label} color picker`}>
          <HexColorPicker color={shown} onChange={hex => onChange(hex.toLowerCase())} />
          <div className="postcard-color-pop-row">
            <HexColorInput
              className="postcard-color-input"
              color={shown}
              onChange={hex => onChange(hex.toLowerCase())}
              prefixed
              aria-label={`${label} hex value`}
            />
            {hasEyeDropper && (
              <button
                type="button"
                className="postcard-color-tool"
                onClick={() => void pickFromScreen()}
                title="Pick a color from the screen"
                aria-label="Pick a color from the screen"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M19.4 4.6a2.6 2.6 0 0 0-3.7 0l-2.2 2.2-.9-.9-1.4 1.4.9.9-6.6 6.6a1 1 0 0 0-.28.55l-.5 3a1 1 0 0 0 1.15 1.16l3-.5a1 1 0 0 0 .55-.28l6.6-6.6.9.9 1.4-1.4-.9-.9 2.2-2.2a2.6 2.6 0 0 0 0-3.7ZM8.2 16.9l-2.1.35.35-2.1 6.35-6.35 1.75 1.75Z"
                  />
                </svg>
              </button>
            )}
            <button
              type="button"
              className="postcard-color-tool postcard-color-reset"
              onClick={() => onChange('')}
              disabled={!custom}
              title="Back to the default"
            >
              Reset
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
