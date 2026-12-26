import { useCallback, useEffect, useRef, useState } from 'react'

export type BrowserTab = {
  id?: number
  title: string
  url: string
  favIconUrl?: string
}

type TabsResponse = { ok: true; tabs: BrowserTab[] } | { ok: false; error?: string } | undefined

export function useBrowserTabs() {
  const [tabs, setTabs] = useState<BrowserTab[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [installed, setInstalled] = useState(false)
  const timeoutRef = useRef<number | null>(null)
  const hasLoadedTabsRef = useRef(false)

  const clearTimer = () => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }

  const applyTabsPayload = useCallback((payload: TabsResponse) => {
    setLoading(false)
    if (!payload) {
      setError('No response from extension')
      return
    }
    if ('ok' in payload && payload.ok) {
      const unique = dedupeTabs(payload.tabs)
      hasLoadedTabsRef.current = true
      setTabs(unique)
      setError(null)
    } else {
      setError((payload as any)?.error || 'Failed to fetch tabs')
    }
  }, [])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return
      const msg = event.data
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'WVRLD_EXTENSION_READY' || msg.type === 'WVRLD_PONG') {
        setInstalled(true)
      }

      if (msg.type === 'WVRLD_TABS_RESULT') {
        clearTimer()
        applyTabsPayload(msg.payload)
      }

      if (msg.type === 'WVRLD_TABS_CHANGED') {
        setInstalled(true)
        const payload: TabsResponse = msg.payload?.payload || msg.payload
        applyTabsPayload(payload)
      }
    }

    window.addEventListener('message', onMessage)
    // Try to detect the extension
    try { window.postMessage({ type: 'WVRLD_PING' }, '*') } catch {}
    return () => {
      clearTimer()
      window.removeEventListener('message', onMessage)
    }
  }, [applyTabsPayload])

  const requestTabs = useCallback(() => {
    clearTimer()
    if (!hasLoadedTabsRef.current) setLoading(true)
    setError(null)
    try {
      window.postMessage({ type: 'WVRLD_GET_TABS' }, '*')
      // safety timeout
      timeoutRef.current = window.setTimeout(() => {
        setLoading(false)
        setError('Extension not detected or blocked')
      }, 1500)
    } catch (e) {
      setLoading(false)
      setError('Unable to communicate with extension')
    }
  }, [])

  return { tabs, loading, error, requestTabs, installed }
}

function dedupeTabs(list: BrowserTab[]): BrowserTab[] {
  const seen = new Set<string>()
  const out: BrowserTab[] = []
  for (const t of list) {
    const key = t.url
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}


