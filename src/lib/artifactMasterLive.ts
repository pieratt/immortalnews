import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prisma } from '@/lib/prisma'

type LiveMaster = {
  promptMd: string
  shellHtml: string
}

/** Cache keyed by ArtifactPostType (research, page, gallery, …). */
const byType = new Map<string, LiveMaster>()
/** Cache keyed by prompts/*.md basename (article, page, gallery, …). */
const byFile = new Map<string, string>()
let hydratePromise: Promise<void> | null = null
let hydratedAt = 0
/** Serverless instances may miss a sibling write — refresh often. */
const HYDRATE_TTL_MS = 8_000

const TYPE_TO_FILE: Record<string, string> = {
  text: 'text',
  page: 'page',
  scroll: 'scroll',
  postcard: 'postcard',
  gallery: 'gallery',
  research: 'article',
  zine: 'zine',
  blank: 'blank',
}

function remember(type: string, promptMd: string, shellHtml: string) {
  byType.set(type, { promptMd, shellHtml })
  const file = TYPE_TO_FILE[type]
  if (file && promptMd.trim()) byFile.set(file, promptMd.trim())
}

/** Ensure DB overrides are in the process cache (safe to call repeatedly). */
export async function ensureMasterOverridesHydrated() {
  if (hydratePromise && Date.now() - hydratedAt < HYDRATE_TTL_MS) {
    return hydratePromise
  }
  hydratePromise = (async () => {
    try {
      const rows = await prisma.artifactTypeMaster.findMany()
      byType.clear()
      byFile.clear()
      for (const row of rows) {
        remember(row.type, row.promptMd, row.shellHtml || '')
      }
      hydratedAt = Date.now()
    } catch {
      // Table may not exist yet during migrate; fall back to files.
      hydratePromise = null
      hydratedAt = 0
    }
  })()
  return hydratePromise
}

/** Sync read: live DB override for a prompts/*.md basename, else null. */
export function liveMasterPromptForFile(fileBase: string): string | null {
  const hit = byFile.get(fileBase)?.trim()
  return hit || null
}

/** Sync read: live shell override for a post type. */
export function liveMasterShellForType(postType: string): string | null {
  const hit = byType.get(postType)?.shellHtml?.trim()
  return hit || null
}

/**
 * Persist a promoted master prompt. Always writes DB (production source of
 * truth); best-effort writes prompts/{file}.md when the FS is writable.
 */
export async function persistMasterPrompt(args: {
  type: string
  promptMd: string
  fileBase: string
  updatedByUserId?: string | null
}) {
  const promptMd = `${args.promptMd.trim()}\n`
  const existing = byType.get(args.type)
  await prisma.artifactTypeMaster.upsert({
    where: { type: args.type },
    create: {
      type: args.type,
      promptMd,
      shellHtml: existing?.shellHtml || '',
      updatedByUserId: args.updatedByUserId || null,
    },
    update: {
      promptMd,
      updatedByUserId: args.updatedByUserId || null,
    },
  })
  remember(args.type, promptMd, existing?.shellHtml || '')
  hydratedAt = Date.now()

  let diskWritten = false
  try {
    writeFileSync(resolve(process.cwd(), `prompts/${args.fileBase}.md`), promptMd, 'utf8')
    diskWritten = true
  } catch {
    diskWritten = false
  }
  return { diskWritten, file: `${args.fileBase}.md` }
}

export async function persistMasterShell(args: {
  type: string
  shellHtml: string
  updatedByUserId?: string | null
  writeDisk: (html: string) => void
}) {
  const shellHtml = args.shellHtml.trim()
  const existing = byType.get(args.type)
  const fileBase = TYPE_TO_FILE[args.type]
  let promptMd = existing?.promptMd || ''
  if (!promptMd && fileBase) {
    try {
      promptMd = readFileSync(resolve(process.cwd(), `prompts/${fileBase}.md`), 'utf8')
    } catch {
      promptMd = ''
    }
  }

  await prisma.artifactTypeMaster.upsert({
    where: { type: args.type },
    create: {
      type: args.type,
      promptMd,
      shellHtml,
      updatedByUserId: args.updatedByUserId || null,
    },
    update: {
      shellHtml,
      updatedByUserId: args.updatedByUserId || null,
    },
  })
  remember(args.type, promptMd, shellHtml)
  hydratedAt = Date.now()

  let diskWritten = false
  try {
    args.writeDisk(shellHtml)
    diskWritten = true
  } catch {
    diskWritten = false
  }
  return { diskWritten }
}

/** Test helper — inject without DB. */
export function __setLiveMasterForTests(type: string, promptMd: string, shellHtml = '') {
  remember(type, promptMd, shellHtml)
}

export function __clearLiveMasterForTests() {
  byType.clear()
  byFile.clear()
  hydratePromise = null
}
