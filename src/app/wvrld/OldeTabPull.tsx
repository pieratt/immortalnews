'use client'

import { useEffect } from 'react'
import { useBrowserTabs } from '@/hooks/useBrowserTabs'
import { wvrldDeskKindFromUrl, wvrldDeskLabel } from '@/lib/wvrldAcceptedUrls'
import { OLDE_COMPOSE_EVENT } from './oldeCompose'
import { OLDE_LOGIN_EVENT } from './OldeNav'

function hostPath(url: string) {
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname}`.replace(/\/$/, '')
  } catch {
    return url
  }
}

/**
 * Matching desk tabs from the extension, listed under the Add input.
 * Choosing one drops that URL into the composer.
 */
export default function OldeTabPull({ signedIn }: { signedIn: boolean }) {
  const { tabs, installed, requestTabs } = useBrowserTabs()

  useEffect(() => {
    if (installed) requestTabs()
  }, [installed, requestTabs])

  if (!installed || tabs.length === 0) return null

  return (
    <div className="olde-tab-pull">
      <ul className="olde-tab-pull-list">
        {tabs.map(tab => {
          const kind = tab.url ? wvrldDeskKindFromUrl(tab.url) : null
          return (
            <li key={tab.id ?? tab.url}>
              <button
                type="button"
                className="olde-tab-pull-row"
                onClick={() => {
                  if (!signedIn) {
                    window.dispatchEvent(new Event(OLDE_LOGIN_EVENT))
                    return
                  }
                  if (!tab.url) return
                  window.dispatchEvent(
                    new CustomEvent(OLDE_COMPOSE_EVENT, { detail: { text: tab.url } }),
                  )
                }}
              >
                {kind ? <span className="olde-tab-pull-kind">{wvrldDeskLabel(kind)}</span> : null}
                <span className="olde-tab-pull-title">{tab.title || hostPath(tab.url)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
