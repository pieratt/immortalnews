'use client'

import { useEffect, useState } from 'react'

export const OLDE_QUOTE_FONT_KEY = 'olde-quote-font-v2'
export type OldeQuoteFont = 'montreal' | 'relative' | 'canela'

/* Montreal sans is the house default; Canela is the choice. */
function readFont(): OldeQuoteFont {
  try {
    return localStorage.getItem(OLDE_QUOTE_FONT_KEY) === 'canela' ? 'canela' : 'montreal'
  } catch {
    return 'montreal'
  }
}

function applyFont(next: OldeQuoteFont) {
  document.documentElement.setAttribute('data-olde-quote-font', next)
  try {
    localStorage.setItem(OLDE_QUOTE_FONT_KEY, next)
  } catch {
    /* private mode: the choice just won't persist */
  }
}

/**
 * Passage face: Montreal sans or Canela Thin. Lives next to the gear;
 * the Tt mark itself wears the active face so the swap is visible.
 */
export default function OldeTypeToggle() {
  const [font, setFont] = useState<OldeQuoteFont>('montreal')

  useEffect(() => {
    const current = readFont()
    setFont(current)
    applyFont(current)
  }, [])

  return (
    <button
      type="button"
      className="olde-settings-trigger olde-type-toggle"
      title={font === 'canela' ? 'Passage in Montreal' : 'Passage in Canela'}
      aria-label={font === 'canela' ? 'Use Montreal for quotes' : 'Use Canela for quotes'}
      aria-pressed={font !== 'canela'}
      onClick={() => {
        const next = font === 'canela' ? 'montreal' : 'canela'
        setFont(next)
        applyFont(next)
      }}
    >
      <span className="olde-type-mark" aria-hidden="true">
        Tt
      </span>
    </button>
  )
}
