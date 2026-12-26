import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isCompleteHtmlDocument } from '@/lib/artifacts'
import { requireSandCreator, sandAccessErrorResponse } from '@/lib/sandAccess'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const access = await requireSandCreator()
  if (!access.ok) return sandAccessErrorResponse(access.code)
  const user = access.user

  const { artifactId } = await params
  const body = await request.json().catch(() => ({}))
  const source = typeof body.source === 'string' ? body.source.trim() : ''
  if (!source || !isCompleteHtmlDocument(source)) {
    return NextResponse.json(
      { error: 'Source must be a complete HTML document' },
      { status: 400 },
    )
  }
  if (source.length > 1_000_000) {
    return NextResponse.json({ error: 'Source is too large' }, { status: 413 })
  }

  const owned = await prisma.artifact.findFirst({
    where: { id: artifactId, userId: user.id },
    select: { id: true },
  })
  if (!owned) {
    return NextResponse.json({ error: 'Thing not found' }, { status: 404 })
  }

  const revision = await prisma.$transaction(async tx => {
    const latest = await tx.artifactRevision.findFirst({
      where: { artifactId },
      orderBy: { revisionNumber: 'desc' },
      select: { revisionNumber: true },
    })
    const created = await tx.artifactRevision.create({
      data: {
        artifactId,
        revisionNumber: (latest?.revisionNumber || 0) + 1,
        source,
      },
    })
    await tx.artifact.update({
      where: { id: artifactId },
      data: { currentRevisionId: created.id },
    })
    return created
  })

  return NextResponse.json({ revision }, { status: 201 })
}
