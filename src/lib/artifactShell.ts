import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { liveMasterShellForType } from '@/lib/artifactMasterLive'
import type { ArtifactPostType } from '@/lib/artifactTypes'

const SHELL_FILES: Partial<Record<ArtifactPostType, string>> = {
  page: 'page.shell.html',
  zine: 'page.shell.html',
  scroll: 'scroll.shell.html',
  // Primer + Gallery store shells in DB; disk is best-effort for local/dev.
  research: 'article.shell.html',
  gallery: 'gallery.shell.html',
}

export function masterShellPath(postType: ArtifactPostType | string) {
  const file = SHELL_FILES[postType as ArtifactPostType]
  return file ? resolve(process.cwd(), `prompts/${file}`) : null
}

/** Read the shared HTML/CSS shell for a post type (empty string if none). */
export function readMasterShell(postType: ArtifactPostType | string) {
  const live = liveMasterShellForType(String(postType))
  if (live) return live
  const path = masterShellPath(postType)
  if (!path || !existsSync(path)) return ''
  try {
    return readFileSync(path, 'utf8').trim()
  } catch {
    return ''
  }
}

export function writeMasterShell(postType: ArtifactPostType | string, htmlOrStyle: string) {
  const path = masterShellPath(postType)
  if (!path) throw new Error('This post type has no HTML shell')
  const style = extractStyleBlock(htmlOrStyle) || htmlOrStyle.trim()
  if (!style) throw new Error('No <style> block found to promote')
  const body = style.includes('<style')
    ? style.trim()
    : `<style>\n${style.trim()}\n</style>`
  const contents = [
    '<!-- Object master style shell. Update Master from HTML overwrites this file.',
    '     Generate / Test / Reprompt reuse these CSS rules for layout & chrome. -->',
    body,
    '',
  ].join('\n')
  writeFileSync(path, contents, 'utf8')
  return path
}

export function extractStyleBlock(html: string) {
  const match = html.match(/<style\b[^>]*>[\s\S]*?<\/style>/i)
  return match?.[0]?.trim() || ''
}

/** Replace (or insert) the document's primary <style> with the master shell. */
export function applyMasterShellToHtml(html: string, shell: string) {
  const style = extractStyleBlock(shell)
  if (!style) return html
  if (/<style\b[^>]*>[\s\S]*?<\/style>/i.test(html)) {
    return html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/i, style)
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${style}\n</head>`)
  }
  return `${style}\n${html}`
}

/**
 * Context block for the model: authoritative CSS from the shared shell.
 * Keeps formatting decisions alive across Test / Rebuild / new Surfs.
 */
export function masterShellContext(postType: ArtifactPostType | string) {
  const shell = readMasterShell(postType)
  const style = extractStyleBlock(shell)
  if (!style) return ''
  return [
    '',
    'MASTER STYLE SHELL — authoritative CSS for this object type.',
    'Copy these rules into your document <style> (keep selectors/class names).',
    'Do not invent a different layout system, spacing rhythm, or chrome treatment.',
    'Match the shell\'s structure classes (e.g. .page, .rail, .ledger, .eyebrow) in the HTML.',
    'You may only add rules for new content kinds; never discard or replace the shell.',
    style,
  ].join('\n')
}
