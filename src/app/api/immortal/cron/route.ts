import { NextResponse } from 'next/server'
import { immortalPutOut } from '@/lib/immortal'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * The daily job (`vercel.json`): once the morning's page is out, write
 * it down as it stands, so that it stays as it was. The page itself
 * turns over by the clock at eleven, New York time, whether or not this
 * has run; this only fixes what went out. It changes nothing on a day
 * already written down, so running it twice, or by hand, does no harm.
 *
 * Where the host has a `CRON_SECRET`, only a call carrying it is heard.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Not for you.' }, { status: 401 })
  }
  return NextResponse.json({ ok: true, ...(await immortalPutOut()) })
}
