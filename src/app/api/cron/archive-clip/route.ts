import { NextResponse } from 'next/server'

export const runtime = 'nodejs'

/** Disabled 2026-09-28. This job was re-downloading the classified library. */
export async function GET() {
  return NextResponse.json({ ok: true, disabled: true })
}

export const POST = GET
