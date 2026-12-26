import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedArtifactUser, isSiteAdmin } from '@/lib/artifactAuth'
import {
  articleAssetRules,
  extractEditableDesign,
  galleryAssetRules,
  MASTER_PROMPT_FILES,
  pageAssetRules,
  readMasterPromptFile,
  splitPersonaFromDesign,
} from '@/lib/artifactGeneration'
import {
  ensureMasterOverridesHydrated,
  persistMasterPrompt,
  persistMasterShell,
} from '@/lib/artifactMasterLive'
import { publicGenerationPrompt } from '@/lib/artifactPrompts'
import type { ArtifactPostType } from '@/lib/artifactTypes'
import {
  applyMasterShellToHtml,
  extractStyleBlock,
  readMasterShell,
  writeMasterShell,
} from '@/lib/artifactShell'

const MAX_PROMPT_LENGTH = 40_000
const MAX_HTML_LENGTH = 1_000_000

function masterFileFor(type: string): { type: ArtifactPostType; file: string; fileBase: string } | null {
  const postType = type as ArtifactPostType
  const fileBase = MASTER_PROMPT_FILES[postType]
  if (!fileBase) return null
  return { type: postType, file: `${fileBase}.md`, fileBase }
}

async function requireAdmin() {
  const user = await getAuthenticatedArtifactUser()
  if (!user || !isSiteAdmin(user)) return null
  return user
}

/** Read the current site-wide master prompt for a post type. Admin only. */
export async function GET(request: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: 'Admin sign-in required' }, { status: 403 })
  }
  await ensureMasterOverridesHydrated()
  const master = masterFileFor(request.nextUrl.searchParams.get('type') || '')
  if (!master) return NextResponse.json({ error: 'Unknown post type' }, { status: 400 })
  try {
    return NextResponse.json({
      type: master.type,
      file: master.file,
      prompt: readMasterPromptFile(master.type),
      shell: readMasterShell(master.type),
    })
  } catch {
    return NextResponse.json({ error: `Could not read prompts/${master.file}` }, { status: 500 })
  }
}

/**
 * Rebuild an object X-ray from the live master + this object's maker intent.
 * Always re-reads the live master (DB override or prompts/*.md) so Revert
 * never depends on a stale RSC-rendered baseline from page load.
 */
function rebuildFromMaster(type: ArtifactPostType, objectPrompt: string) {
  return publicGenerationPrompt({
    type,
    attemptPrompt: objectPrompt,
    refreshDesign: true,
  })
}

function buildPromotedMasterBody(type: 'page' | 'gallery' | 'research', design: string) {
  const { rest } = splitPersonaFromDesign(design)
  const cleanRest = rest
    .split(/\n-{3,}\n/)
    .map(section => section.trim())
    .filter(Boolean)
    .join('\n\n---\n\n')
  if (!cleanRest) {
    return { error: 'The design section is empty' as const }
  }

  if (type === 'page') {
    return {
      body: [`# Page`, cleanRest, pageAssetRules()].filter(Boolean).join('\n\n---\n\n'),
    }
  }
  if (type === 'gallery') {
    const galleryRules = galleryAssetRules()
    return {
      body: galleryRules
        ? [`# Gallery`, cleanRest, galleryRules].join('\n\n---\n\n')
        : `# Gallery\n\n${cleanRest}`,
    }
  }
  const articleRules = articleAssetRules()
  return {
    body: articleRules
      ? [`# Article`, cleanRest, articleRules].join('\n\n---\n\n')
      : `# Article\n\n${cleanRest}`,
  }
}

/**
 * Update the site-wide baseline prompt for a post type. Admin only.
 * Editable Page / Gallery / Article X-rays promote only their design section
 * (maker intent stays on the object). Other types write the body verbatim.
 *
 * Masters persist to the database (and best-effort to prompts/*.md) so
 * production Update master / Revert work even when the deploy FS is read-only.
 *
 * Pass `{ rebuildOnly: true }` to rebuild an X-ray around this object's maker
 * intent from the live master — used by Revert to master.
 */
export async function POST(request: NextRequest) {
  const admin = await requireAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Admin sign-in required' }, { status: 403 })
  }
  await ensureMasterOverridesHydrated()

  const body = await request.json().catch(() => ({}))
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  const html = typeof body.html === 'string' ? body.html.trim() : ''
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json({ error: 'Prompt is too long' }, { status: 413 })
  }
  if (html.length > MAX_HTML_LENGTH) {
    return NextResponse.json({ error: 'HTML is too large' }, { status: 413 })
  }

  const master = masterFileFor(typeof body.type === 'string' ? body.type : 'page')
  if (!master) return NextResponse.json({ error: 'Unknown post type' }, { status: 400 })

  // HTML tab: promote/revert the shared style shell (CSS), independent of markdown.
  if (html || body.shellOnly === true) {
    if (body.rebuildOnly === true) {
      const shell = readMasterShell(master.type)
      if (!shell) {
        return NextResponse.json({ error: 'No shared HTML shell yet — Update Master from HTML first.' }, { status: 404 })
      }
      const nextHtml = html
        ? applyMasterShellToHtml(html, shell)
        : shell
      return NextResponse.json({
        shell,
        html: nextHtml,
        file: master.type === 'page' || master.type === 'zine' ? 'page.shell.html' : master.file,
      })
    }
    if (!html || !extractStyleBlock(html)) {
      return NextResponse.json({ error: 'HTML must include a <style> block to promote' }, { status: 400 })
    }
    try {
      const persisted = await persistMasterShell({
        type: master.type,
        shellHtml: extractStyleBlock(html) || html,
        updatedByUserId: admin.id,
        writeDisk: (shell) => { writeMasterShell(master.type, shell) },
      })
      return NextResponse.json({
        promoted: true,
        file: master.type === 'page' || master.type === 'zine'
          ? 'page.shell.html'
          : master.type === 'research'
            ? 'article.shell.html'
            : master.type === 'gallery'
              ? 'gallery.shell.html'
              : `${master.type}.shell.html`,
        shell: readMasterShell(master.type),
        diskWritten: persisted.diskWritten,
      })
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Could not write the HTML shell' },
        { status: 500 },
      )
    }
  }

  if (!prompt) return NextResponse.json({ error: 'Prompt cannot be empty' }, { status: 400 })

  if (body.rebuildOnly === true) {
    const originalPrompt = rebuildFromMaster(master.type, prompt)
    return NextResponse.json({
      originalPrompt,
      file: master.file,
      shell: readMasterShell(master.type),
      masterDigest: readMasterPromptFile(master.type).slice(0, 120),
    })
  }

  const design = extractEditableDesign(prompt, master.type)
  let nextMasterBody = prompt

  if (design && (master.type === 'page' || master.type === 'gallery' || master.type === 'research')) {
    const promoted = buildPromotedMasterBody(master.type, design)
    if ('error' in promoted) {
      return NextResponse.json({ error: promoted.error }, { status: 400 })
    }
    nextMasterBody = promoted.body
  }

  try {
    const persisted = await persistMasterPrompt({
      type: master.type,
      fileBase: master.fileBase,
      promptMd: nextMasterBody,
      updatedByUserId: admin.id,
    })

    // Prove the design actually landed in the live master (DB cache / file).
    const { rest } = design
      ? splitPersonaFromDesign(design)
      : { rest: nextMasterBody }
    const written = readMasterPromptFile(master.type)
    const probe = rest.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (probe && !written.replace(/\s+/g, ' ').includes(probe.slice(0, 40))) {
      return NextResponse.json(
        { error: 'Master write could not be verified after save.' },
        { status: 500 },
      )
    }

    const originalPrompt = rebuildFromMaster(master.type, prompt)
    return NextResponse.json({
      promoted: true,
      file: master.file,
      originalPrompt,
      masterDigest: readMasterPromptFile(master.type).slice(0, 120),
      diskWritten: persisted.diskWritten,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error
          ? error.message
          : 'Could not persist the master prompt',
      },
      { status: 500 },
    )
  }
}
