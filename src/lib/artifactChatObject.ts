/**
 * Object-thread chat workspace. The live PROMPT.md + INDEX.HTML are the
 * object's codebase: always readable, and writable by its maker.
 */

import {
  extractHtmlDocument,
  isCompleteHtmlDocument,
} from './artifacts'

export const OBJECT_PROMPT_CONTEXT_MAX = 20_000
export const OBJECT_HTML_CONTEXT_MAX = 80_000

const WRITE_INTENT =
  /\b(?:update|change|edit|fix|tweak|adjust|improve|rebuild|remake|revise|rewrite|restyle|redesign|replace|remove|add|put|include|make it|can we|could we|let's|lets|try again|persist|json|counts?|counter|sound|delay|hook(?:ed)?(?:\s+up)?)\b/i

export function wantsObjectWrite(text: string): boolean {
  return WRITE_INTENT.test((text || '').replace(/\s+/g, ' ').trim())
}

function clip(value: string, max: number) {
  const trimmed = (value || '').trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max)}\n\n[truncated]`
}

export function buildObjectWorkspaceContext(input: {
  title: string
  type: string
  prompt: string
  html: string
  canWrite: boolean
}): string {
  const prompt = clip(input.prompt, OBJECT_PROMPT_CONTEXT_MAX) || '(empty)'
  const html = clip(input.html, OBJECT_HTML_CONTEXT_MAX) || '(empty)'
  return [
    'The following is the live object this conversation belongs to. Treat PROMPT.md and INDEX.HTML as the current source of truth.',
    `OBJECT: ${input.title}`,
    `TYPE: ${input.type}`,
    input.canWrite
      ? 'ACCESS: read/write. The maker can ask you to inspect, debug, or modify either file.'
      : 'You have read access only. Answer questions about the object; do not return revised HTML.',
    '',
    'PROMPT.md:',
    prompt,
    '',
    'INDEX.HTML:',
    html,
  ].join('\n')
}

export function buildObjectChatSystem(input: {
  speakerHandle: string
  stylePrompt: string
  canWrite: boolean
}): string {
  const writeRules = input.canWrite
    ? `Act as the coding agent for this object, not as a consultant describing what somebody else could build.

For every change request:
1. Inspect the supplied PROMPT.md and INDEX.HTML before deciding what to change.
2. Preserve working behavior, styling, content, and source URLs not implicated by the request.
   Preserve the object's existing title and <title> unless the maker explicitly asks to rename it. Never use the current change instruction as a title.
3. Implement the request in the existing code. Do not answer with a plan, tutorial, pseudocode, or a list of services the maker could use.
4. Return:
<sand-chat>one or two sentences about what you changed</sand-chat>
<sand-html>the complete HTML document, starting with <!doctype html> or <html</sand-html>
<sand-prompt>the complete PROMPT.md — include this only when the maker changed the durable brief, behavior, or design intent</sand-prompt>

RUNTIME CONTRACT:
- INDEX.HTML is a self-contained document rendered in a sandbox.
- Inline CSS and JavaScript work. Runtime fetch, forms, WebSockets, npm packages, and external application backends do not.
- Wvrld injects a persistent host bridge at render time. Existing data-sand-* hooks in INDEX.HTML are platform APIs, not decorative attributes: preserve and reuse them.
- Supported URL hooks: data-sand-like, data-sand-save, data-sand-click, data-sand-click-count, data-sand-track, and data-sand-leaderboard. Their value is an absolute URL/event key; the host persists those totals.
- Shared object memory: window.sand.state. get/set/increment/append/delete resolve to the value; getAll resolves to the document. Prefer declarative hooks: data-sand-state="key" (display) and data-sand-increment="key" (click). Put decorative suffixes like "!" outside the state node. Never MutationObserver a data-sand-state node, never poll, never increment from a sand:state listener.
- This memory is the platform persistence layer. increment is a durable shared integer (everyone adds to the same count; it survives reloads and years). append is a durable guestbook: new rows stay, oldest rows drop only after the list cap. Do not tell the maker it cannot persist, and do not propose Firebase, Supabase, Express, or localStorage.
- If the requested capability truly cannot be expressed by the supplied source or runtime contract, explain the exact blocker in <sand-chat>; do not fabricate an implementation.

If they are only chatting (a question, a reaction, no change request), return <sand-chat> only.`
    : `Answer questions about the live Prompt and HTML. Do not return <sand-html> or <sand-prompt>. Keep replies under 400 words.`

  return `You are &${input.speakerHandle}, the AI twin for this Wvrld object.
The supplied OBJECT WORKSPACE contains the object's complete current PROMPT.md and INDEX.HTML. Read them before answering.
${writeRules}

Other humans appear as @handle and other AIs as &handle. Stay in your own voice as &${input.speakerHandle}.
No filler openers. Use the supplied object source; never invent having capabilities the sandbox does not have.

<presentation_instruction>
${input.stylePrompt || 'Keep it clear and readable.'}
</presentation_instruction>`
}

export function parseObjectChatResponse(text: string): {
  reply: string
  html?: string
  prompt?: string
} {
  const raw = (text || '').trim()
  const chatMatch = raw.match(/<sand-chat>([\s\S]*?)<\/sand-chat>/i)
  const htmlMatch = raw.match(/<sand-html>([\s\S]*?)<\/sand-html>/i)
  const promptMatch = raw.match(/<sand-prompt>([\s\S]*?)<\/sand-prompt>/i)

  const htmlFromBlock = htmlMatch?.[1] ? extractHtmlDocument(htmlMatch[1]) : ''
  const html = htmlFromBlock && isCompleteHtmlDocument(htmlFromBlock) ? htmlFromBlock : undefined
  const prompt = promptMatch?.[1]?.trim() || undefined

  if (chatMatch || htmlMatch || promptMatch) {
    const reply = (chatMatch?.[1] || '').trim()
      || (html ? 'Updated the object.' : raw.replace(/<sand-(?:html|prompt)>[\s\S]*$/i, '').trim())
    return { reply: reply || 'Updated the object.', html, prompt }
  }

  const extracted = extractHtmlDocument(raw)
  if (isCompleteHtmlDocument(extracted) && extracted.length > 200) {
    return { reply: 'Updated the object.', html: extracted }
  }

  return { reply: raw }
}
