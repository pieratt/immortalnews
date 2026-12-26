import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { canManageArtifact, getAuthenticatedArtifactUser } from '@/lib/artifactAuth'
import { requestIpHash } from '@/lib/ai/attempts'
import {
  allowSandStateWrite,
  applySandStateOp,
  isSandStateOp,
  isSandStateReadOp,
  SandStateError,
  type SandStateRequest,
} from '@/lib/sandState'
import {
  mutateArtifactState,
  readArtifactState,
  resetArtifactState,
} from '@/lib/sandStateStore'

export const dynamic = 'force-dynamic'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function json(data: unknown, init?: { status?: number }) {
  return NextResponse.json(data, {
    status: init?.status,
    headers: CORS,
  })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

async function publicArtifact(artifactId: string) {
  return prisma.artifact.findFirst({
    where: {
      id: artifactId,
      visibility: { in: ['public', 'unlisted'] },
      publishedRevisionId: { not: null },
    },
    select: { id: true, userId: true, userProfileId: true },
  })
}

function errorResponse(error: unknown) {
  if (error instanceof SandStateError) {
    const status = error.code === 'too_large' ? 413 : 400
    return json({ error: error.message, code: error.code }, { status })
  }
  return json({ error: 'Could not update object memory' }, { status: 500 })
}

/**
 * GET — public JSON document for this object.
 * POST — get / set / increment / append / delete (anonymous, rate-limited).
 * DELETE — maker wipe.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await publicArtifact(artifactId)
  if (!artifact) {
    return json({ error: 'Thing not found' }, { status: 404 })
  }
  const data = await readArtifactState(artifactId)
  return json({ data })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await publicArtifact(artifactId)
  if (!artifact) {
    return json({ error: 'Thing not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => ({}))
  if (!isSandStateOp(body.op)) {
    return json({ error: 'Unknown state operation' }, { status: 400 })
  }
  const opRequest: SandStateRequest = {
    op: body.op,
    key: typeof body.key === 'string' ? body.key : undefined,
    value: body.value,
    by: typeof body.by === 'number' ? body.by : undefined,
  }

  if (!isSandStateReadOp(opRequest.op)) {
    const ipHash = requestIpHash(request.headers)
    if (!allowSandStateWrite(ipHash, artifactId)) {
      return json({ error: 'Too many updates. Try again in a minute.' }, { status: 429 })
    }
  }

  try {
    if (isSandStateReadOp(opRequest.op)) {
      const data = await readArtifactState(artifactId)
      return json(applySandStateOp(data, opRequest))
    }
    const result = await mutateArtifactState(artifactId, opRequest)
    return json(result)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ artifactId: string }> },
) {
  const { artifactId } = await params
  const artifact = await publicArtifact(artifactId)
  if (!artifact) {
    return json({ error: 'Thing not found' }, { status: 404 })
  }
  const user = await getAuthenticatedArtifactUser()
  if (!user || !canManageArtifact(user, artifact.userId, artifact.userProfileId)) {
    return json({ error: 'Only the maker can reset this object’s memory' }, { status: 403 })
  }
  const data = await resetArtifactState(artifactId)
  return json({ data })
}
