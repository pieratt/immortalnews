import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { fetchOldeInstagramMedia } from '@/lib/oldeTech'
import {
  applyOldeInstagramExtract,
  oldeInstagramShortcode,
  parseOldeLinks,
  type OldeInstagram,
} from '@/lib/oldeLinks'

export const runtime = 'nodejs'
export const maxDuration = 30

/**
 * GET /api/quotes/instagram-face?url=&id= — account face for an IG permalink.
 * Profile CDNs 403 in the browser, so ingest mirrors the photo. Passing `id`
 * stamps the extract onto that quote so the next render does not refetch.
 */
export async function GET(request: NextRequest) {
  const url = (request.nextUrl.searchParams.get('url') || '').trim()
  if (!oldeInstagramShortcode(url)) {
    return NextResponse.json({ avatar: null, handle: '', name: '' })
  }
  const quoteId = Number.parseInt(request.nextUrl.searchParams.get('id') || '', 10)
  try {
    if (Number.isFinite(quoteId)) {
      const quote = await prisma.quote.findUnique({
        where: { id: quoteId },
        select: { links: true },
      })
      if (quote) {
        const stored = parseOldeLinks(quote.links).find(
          link => oldeInstagramShortcode(link.url)?.code === oldeInstagramShortcode(url)?.code,
        )?.instagram
        if (stored?.avatar) {
          return NextResponse.json({
            avatar: stored.avatar,
            handle: stored.handle,
            name: stored.name,
          })
        }
      }
    }

    const media = await fetchOldeInstagramMedia(url)
    const extract: OldeInstagram = {
      handle: media?.handle || '',
      name: media?.name || media?.handle || '',
      avatar: media?.avatar || null,
    }
    if (!extract.avatar && !extract.handle) {
      return NextResponse.json({ avatar: null, handle: '', name: '' })
    }

    if (Number.isFinite(quoteId)) {
      const quote = await prisma.quote.findUnique({
        where: { id: quoteId },
        select: { links: true },
      })
      if (quote) {
        const links = parseOldeLinks(quote.links)
        const next = applyOldeInstagramExtract(links, url, extract)
        if (next !== links) {
          await prisma.quote.update({
            where: { id: quoteId },
            data: { links: next as Prisma.InputJsonValue },
          })
        }
      }
    }

    return NextResponse.json({
      avatar: extract.avatar,
      handle: extract.handle,
      name: extract.name,
    })
  } catch {
    return NextResponse.json({ avatar: null, handle: '', name: '' })
  }
}
