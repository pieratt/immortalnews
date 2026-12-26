import { PrismaClient } from '@prisma/client'

// Bump when Prisma schema changes so `next dev` hot reload doesn't keep a
// stale singleton that predates `prisma generate`.
const PRISMA_CLIENT_VERSION = 'potlucks-v1'

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined
  // eslint-disable-next-line no-var
  var prismaClientVersion: string | undefined
}

if (
  process.env.NODE_ENV !== 'production'
  && global.prisma
  && global.prismaClientVersion !== PRISMA_CLIENT_VERSION
) {
  void global.prisma.$disconnect()
  global.prisma = undefined
}

export const prisma = global.prisma || new PrismaClient()

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma
  global.prismaClientVersion = PRISMA_CLIENT_VERSION
}


