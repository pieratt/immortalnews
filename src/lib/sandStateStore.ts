import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import {
  applySandStateOp,
  asSandStateData,
  type SandStateData,
  type SandStateRequest,
  type SandStateResult,
} from '@/lib/sandState'

function jsonData(data: SandStateData): Prisma.InputJsonValue {
  return data as Prisma.InputJsonValue
}

export async function readArtifactState(artifactId: string): Promise<SandStateData> {
  try {
    // Stale Prisma clients (pre-generate) omit this model — never blank the object.
    if (!prisma.artifactState?.findUnique) return {}
    const row = await prisma.artifactState.findUnique({
      where: { artifactId },
      select: { data: true },
    })
    return asSandStateData(row?.data)
  } catch {
    return {}
  }
}

export async function mutateArtifactState(
  artifactId: string,
  request: SandStateRequest,
): Promise<SandStateResult> {
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(872461, hashtext(${artifactId}))`
    const row = await tx.artifactState.findUnique({
      where: { artifactId },
      select: { data: true },
    })
    const result = applySandStateOp(asSandStateData(row?.data), request)
    await tx.artifactState.upsert({
      where: { artifactId },
      create: { artifactId, data: jsonData(result.data) },
      update: { data: jsonData(result.data) },
    })
    return result
  })
}

export async function resetArtifactState(artifactId: string): Promise<SandStateData> {
  await prisma.artifactState.upsert({
    where: { artifactId },
    create: { artifactId, data: {} },
    update: { data: {} },
  })
  return {}
}
