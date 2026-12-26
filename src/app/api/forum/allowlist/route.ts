import { NextRequest, NextResponse } from 'next/server'
import { getArtifactAdminActor, isSiteAdmin } from '@/lib/artifactAuth'
import { getArtifactUser } from '@/lib/artifactAuth'
import { prisma } from '@/lib/prisma'
import {
  detectForumAllowlistKind,
  normalizeForumAllowlistValue,
  type ForumAllowlistKind,
} from '@/lib/forumAllowlist'

async function requireForumAdmin() {
  const admin = await getArtifactAdminActor()
  if (admin && isSiteAdmin(admin)) return admin
  const viewer = await getArtifactUser()
  if (viewer && isSiteAdmin(viewer)) return viewer
  return null
}

export async function GET() {
  const admin = await requireForumAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const entries = await prisma.forumAllowlistEntry.findMany({
    orderBy: [{ kind: 'asc' }, { value: 'asc' }],
  })
  return NextResponse.json({
    entries: entries.map(row => ({
      id: row.id,
      kind: row.kind as ForumAllowlistKind,
      value: row.value,
      createdAt: row.createdAt.toISOString(),
    })),
  })
}

export async function POST(request: NextRequest) {
  const admin = await requireForumAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const body = (await request.json().catch(() => ({}))) as {
    value?: unknown
    kind?: unknown
  }
  const raw = typeof body.value === 'string' ? body.value : ''
  const kindHint = body.kind === 'email' || body.kind === 'username' ? body.kind : null
  const kind = kindHint || detectForumAllowlistKind(raw)
  if (!kind) {
    return NextResponse.json({ error: 'Enter an email or username.' }, { status: 400 })
  }
  const value = normalizeForumAllowlistValue(kind, raw)
  if (!value) {
    return NextResponse.json({ error: 'Enter an email or username.' }, { status: 400 })
  }

  try {
    const row = await prisma.forumAllowlistEntry.create({
      data: {
        kind,
        value,
        createdByUserId: admin.id,
      },
    })
    return NextResponse.json({
      entry: {
        id: row.id,
        kind: row.kind as ForumAllowlistKind,
        value: row.value,
        createdAt: row.createdAt.toISOString(),
      },
    })
  } catch {
    return NextResponse.json({ error: 'Already on the list.' }, { status: 409 })
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await requireForumAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  }

  const id = Number(request.nextUrl.searchParams.get('id'))
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  }

  await prisma.forumAllowlistEntry.deleteMany({ where: { id } })
  return NextResponse.json({ ok: true })
}
