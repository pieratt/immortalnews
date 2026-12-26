import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest): Promise<NextResponse> {
  const url = req.nextUrl.searchParams.get('url')
  if (!url) return NextResponse.json({ image: null })

  try {
    const isTweet = /(?:x\.com|twitter\.com)\/\w+\/status\/(\d+)/.test(url)

    if (isTweet) {
      const match = url.match(/status\/(\d+)/)
      if (match) {
        try {
          const synRes = await fetch(
            `https://cdn.syndication.twimg.com/tweet-result?id=${match[1]}&token=x`,
            { headers: { 'User-Agent': 'Mozilla/5.0' } }
          )
          if (synRes.ok) {
            const data = await synRes.json()
            const photo = data?.mediaDetails?.[0]?.media_url_https
            if (photo) return NextResponse.json({ image: photo + '?format=jpg&name=small' })
          }
        } catch { /* fall through */ }
      }
    }

    const isReddit = /reddit\.com\/(r\/[^/]+\/comments\/|comments\/)/.test(url)
    if (isReddit) {
      try {
        const jsonUrl = url.replace(/\/?(\?.*)?$/, '.json$1')
        const rRes = await fetch(jsonUrl, {
          headers: { 'User-Agent': 'aenternet-bot/1.0' },
          signal: AbortSignal.timeout(5000),
        })
        if (rRes.ok) {
          const rData = await rRes.json()
          const post = rData?.[0]?.data?.children?.[0]?.data
          if (post) {
            const previewUrl = post.preview?.images?.[0]?.source?.url?.replace(/&amp;/g, '&')
            if (previewUrl) return NextResponse.json({ image: previewUrl })
            if (post.url && /\.(jpg|jpeg|png|gif|webp)/i.test(post.url))
              return NextResponse.json({ image: post.url })
            if (post.thumbnail && !/^(self|default|nsfw|spoiler|image)$/.test(post.thumbnail) && post.thumbnail.startsWith('http'))
              return NextResponse.json({ image: post.thumbnail })
          }
        }
      } catch { /* fall through to OG scrape */ }
    }

    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' },
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return NextResponse.json({ image: null })

    const html = await res.text()
    const ogMatch = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)
      || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i)
      || html.match(/<meta[^>]+name="twitter:image"[^>]+content="([^"]+)"/i)
      || html.match(/<meta[^>]+content="([^"]+)"[^>]+name="twitter:image"/i)

    return NextResponse.json({ image: ogMatch?.[1] || null })
  } catch {
    return NextResponse.json({ image: null })
  }
}
