'use client'

import { useState, type ReactNode } from 'react'

type EditTab = 'prompt' | 'html'

/**
 * Shared Edit rail: Prompt (design brief) and optional HTML (published source).
 */
export default function ObjectEditRail({
  prompt,
  html,
  initialTab = 'prompt',
}: {
  prompt?: ReactNode
  html?: ReactNode
  initialTab?: EditTab
}) {
  const tabs = [
    prompt ? ({ id: 'prompt' as const, label: 'Prompt' }) : null,
    html ? ({ id: 'html' as const, label: 'HTML' }) : null,
  ].filter(Boolean) as { id: EditTab; label: string }[]

  const fallback = tabs[0]?.id || 'prompt'
  const [tab, setTab] = useState<EditTab>(
    tabs.some(item => item.id === initialTab) ? initialTab : fallback,
  )
  const active = tabs.some(item => item.id === tab) ? tab : fallback

  if (!tabs.length) return null

  return (
    <div className="object-edit-rail">
      {tabs.length > 1 && (
        <div className="object-edit-rail-tabs" role="tablist" aria-label="Edit mode">
          {tabs.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              className={`object-edit-rail-tab${active === item.id ? ' active' : ''}`}
              aria-selected={active === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <div className="object-edit-rail-pane" hidden={active !== 'prompt'}>
        {prompt}
      </div>
      <div className="object-edit-rail-pane" hidden={active !== 'html'}>
        {html}
      </div>
    </div>
  )
}
