/**
 * Client-side link unfurl for Sand collections.
 * Server (Iframely-first) first; browser extension fills gaps.
 */

export type SandLinkPreview = {
  url: string
  host: string
  kind: 'embed' | 'iframe' | 'card'
  title: string | null
  description: string | null
  image: string | null
}

const PAGE_SOURCE = 'wvrld-page'
const EXT_SOURCE = 'wvrld-ext'

/** Unique http(s) URLs in text, capped at 32 (same rule as Surf unfurl). */
export function extractSandUrls(text: string) {
  return [...new Set(text.match(/https?:\/\/[^\s<>"')\]]+/gi) || [])].slice(0, 32)
}

function extensionRequest<T>(type: string, body: Record<string, unknown>, timeoutMs: number) {
  return new Promise<T | null>(resolve => {
    if (typeof window === 'undefined') {
      resolve(null)
      return
    }
    const replyType = `${type}:reply`
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMessage)
      resolve(null)
    }, timeoutMs)
    function onMessage(event: MessageEvent) {
      if (event.source !== window) return
      const data = event.data
      if (!data || data.source !== EXT_SOURCE || data.type !== replyType) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      resolve((data.payload || null) as T | null)
    }
    window.addEventListener('message', onMessage)
    window.postMessage({ source: PAGE_SOURCE, type, ...body }, '*')
  })
}

async function pingExtension() {
  const reply = await extensionRequest<{ version?: string }>('wvrld/ping', {}, 900)
  return Boolean(reply?.version)
}

/**
 * Resolve previews for every URL in a link dump. Uses the server first,
 * then asks the Capture extension to open hard URLs in a real browser tab.
 */
export async function resolveSandLinkPreviews(
  text: string,
  onStatus?: (status: string) => void,
): Promise<SandLinkPreview[]> {
  const urls = extractSandUrls(text)
  if (!urls.length) return []

  onStatus?.('Unfurling links…')
  let response = await fetch('/api/artifacts/link-previews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls }),
  })
  if (response.status === 401) {
    response = await fetch('/api/artifacts/link-previews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls }),
    })
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Could not unfurl these links')
  }

  let previews = (Array.isArray(data.previews) ? data.previews : []) as SandLinkPreview[]
  let missing = (Array.isArray(data.missing) ? data.missing : []) as string[]
  if (!missing.length) return previews

  const hasExtension = await pingExtension()
  if (!hasExtension) return previews

  onStatus?.(`Reading ${missing.length} link${missing.length === 1 ? '' : 's'} in your browser…`)
  const unfurled = await extensionRequest<{
    ok?: boolean
    previews?: Array<{
      url?: string
      sourceUrl?: string
      title?: string | null
      description?: string | null
      image?: string | null
    }>
  }>('wvrld/unfurl', { urls: missing }, 90_000)

  const browserRows = Array.isArray(unfurled?.previews) ? unfurled.previews : []
  if (!browserRows.length) return previews

  const ingest = await fetch('/api/artifacts/link-previews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      urls: missing,
      previews: browserRows.map(row => ({
        url: row.sourceUrl || row.url,
        title: row.title,
        description: row.description,
        image: row.image,
        kind: 'card',
      })),
    }),
  })
  const ingested = await ingest.json().catch(() => ({}))
  if (ingest.ok && Array.isArray(ingested.previews)) {
    const filled = new Map<string, SandLinkPreview>()
    missing.forEach((sourceUrl, index) => {
      const row = ingested.previews[index] as SandLinkPreview | undefined
      if (row) filled.set(sourceUrl, row)
    })
    previews = urls.map((url, index) => filled.get(url) || previews[index])
  }

  return previews
}
