import { NextRequest, NextResponse } from 'next/server'
import {
  linkPreviewNeedsBrowser,
  normalizeLinkPreviews,
  resolveZineLink,
  type ZineLinkAsset,
} from '@/lib/embeds'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

function collectUrls(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const urls: string[] = []
  for (const value of input) {
    if (typeof value !== 'string') continue
    const url = value.trim()
    if (/^https?:\/\//i.test(url)) urls.push(url)
  }
  return [...new Set(urls)].slice(0, 32)
}

/**
 * Resolve link preview metadata for Sand collections.
 *
 * POST { urls: string[] }
 *   → server unfurl (Iframely → host APIs → scrape)
 *
 * POST { previews: [...] }
 *   → accept extension/browser-sourced OG rows (ingest)
 *
 * Returns `{ previews, missing }` where missing still need a browser unfurl.
 * Image mirroring to Cloudinary happens later in generate.
 */
export async function POST(request: NextRequest) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)

  const body = await request.json().catch(() => ({}))
  const supplied = normalizeLinkPreviews(body.previews)
  const urls = collectUrls(body.urls)

  const bySource = new Map<string, ZineLinkAsset>()
  for (const [sourceUrl, asset] of supplied) {
    bySource.set(sourceUrl, asset)
  }

  const unresolved = urls.filter(url => {
    const existing = bySource.get(url)
    return !existing || linkPreviewNeedsBrowser(existing)
  })

  await Promise.all(unresolved.map(async url => {
    const asset = await resolveZineLink(url)
    const prior = bySource.get(url)
    bySource.set(url, {
      ...asset,
      title: asset.title || prior?.title || null,
      description: asset.description || prior?.description || null,
      image: asset.image || prior?.image || null,
      kind: asset.kind !== 'card' ? asset.kind : (prior?.kind || asset.kind),
    })
  }))

  const orderedUrls = urls.length ? urls : [...bySource.keys()]
  const previews = orderedUrls.map(url => {
    const asset = bySource.get(url)
    if (asset) return asset
    let host = ''
    try {
      host = new URL(url).hostname.replace(/^www\./, '')
    } catch { /* keep empty */ }
    return {
      url,
      host,
      kind: 'card' as const,
      title: null,
      description: null,
      image: null,
    }
  })

  return NextResponse.json({
    previews,
    missing: orderedUrls.filter(url => {
      const asset = bySource.get(url)
      return !asset || linkPreviewNeedsBrowser(asset)
    }),
  })
}
