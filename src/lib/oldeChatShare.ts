/**
 * Extract the opening call-and-response from a public AI chat share
 * (ChatGPT, Claude, …). The card only needs the original question and
 * the beginning of the first answer — not the whole thread.
 *
 * ChatGPT share pages embed the conversation as a React Router Flight
 * payload (`streamController.enqueue`). Claude share pages expose a
 * JSON snapshot at `/api/chat_snapshots/:id`. Anything we can't parse
 * returns null and the post still files under .chat from the URL sniff.
 */

import { isOldeChatUrl, oldeChatModelName, type OldeChat } from '@/lib/oldeLinks'

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'

const CHAT_QUESTION_MAX = 720
const CHAT_ANSWER_MAX = 420

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** First ~max characters, ending on a sentence when we can. */
export function clipOldeChatPassage(text: string, max: number): string {
  const clean = text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim()
  if (!clean) return ''
  if (clean.length <= max) return clean
  const slice = clean.slice(0, max)
  const cut = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('\n'),
  )
  const clipped = (cut >= max * 0.45 ? slice.slice(0, cut + 1) : slice).trim()
  return `${clipped.replace(/[,;:\s]+$/, '')}…`
}

function flattenTextParts(content: JsonRecord): string {
  const type = asString(content.content_type)
  // Tool traces, thoughts, and code fences are not the answer.
  if (type && type !== 'text' && type !== 'multimodal_text') return ''
  const parts = content.parts
  if (Array.isArray(parts)) {
    return parts
      .map(part => {
        if (typeof part === 'string') return part
        if (!isRecord(part)) return ''
        const text = part.text
        if (typeof text === 'string') return text
        if (Array.isArray(text)) return text.filter(item => typeof item === 'string').join('')
        return ''
      })
      .join('\n\n')
      .trim()
  }
  const text = asString(content.text) || asString(content.output) || ''
  return text.trim()
}

function cleanChatText(text: string): string {
  return text
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\s*(?:citeturn|navlist|turn\d+\w*)[^,\s]*,?/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
}

function pickOpeningTurn(
  replies: Array<{ role: string; text: string }>,
): { question: string; answer: string } | null {
  const userIndex = replies.findIndex(row => row.role === 'user')
  if (userIndex < 0) return null
  const question = replies[userIndex]?.text || ''
  const answers: string[] = []
  for (let i = userIndex + 1; i < replies.length; i++) {
    const row = replies[i]
    if (row.role === 'user') break
    if (row.role === 'assistant' && row.text) answers.push(row.text)
  }
  // Tool-using chats emit short status lines before the finished answer —
  // take the longest blob in the opening turn, not the first.
  const answer = answers.reduce((best, text) => (text.length > best.length ? text : best), '')
  if (!question || !answer) return null
  return {
    question: clipOldeChatPassage(cleanChatText(question), CHAT_QUESTION_MAX),
    answer: clipOldeChatPassage(cleanChatText(answer), CHAT_ANSWER_MAX),
  }
}

export function oldeChatFromShareData(
  data: JsonRecord,
  model: string,
): OldeChat | null {
  const replies: Array<{ role: string; text: string; time: number }> = []
  const mapping = isRecord(data.mapping) ? data.mapping : {}
  const linear = Array.isArray(data.linear_conversation) ? data.linear_conversation : []
  const nodes = linear.length > 0 ? linear : Object.values(mapping)

  for (const entry of nodes) {
    if (!isRecord(entry)) continue
    const nodeId = asString(entry.id)
    const mapped = nodeId && isRecord(mapping[nodeId]) ? (mapping[nodeId] as JsonRecord) : entry
    const message = isRecord(mapped.message)
      ? mapped.message
      : isRecord(entry.message)
        ? entry.message
        : null
    if (!message) continue
    const author = isRecord(message.author) ? message.author : {}
    const role = asString(author.role)
    if (role !== 'user' && role !== 'assistant') continue
    const content = isRecord(message.content) ? message.content : null
    if (!content) continue
    const text = flattenTextParts(content)
    if (!text) continue
    replies.push({
      role,
      text,
      time: asNumber(message.create_time) ?? replies.length,
    })
  }

  replies.sort((a, b) => a.time - b.time)
  const turn = pickOpeningTurn(replies)
  if (!turn) return null
  const title = asString(data.title)?.trim() || null
  return { ...turn, model, title }
}

function extractScripts(html: string): string[] {
  const out: string[] = []
  const pattern = /<script\b[^>]*>([\s\S]*?)<\/script>/gi
  for (const match of html.matchAll(pattern)) out.push(match[1] ?? '')
  return out
}

function findCallArgument(text: string, startIndex: number): string | null {
  let quote: string | null = null
  let escaped = false
  let depth = 1
  for (let index = startIndex; index < text.length; index++) {
    const char = text[index]
    if (quote) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      continue
    }
    if (char === '(') depth++
    else if (char === ')') {
      depth--
      if (depth === 0) return text.slice(startIndex, index).trim()
    }
  }
  return null
}

function parseEnqueuedLoader(argument: string): unknown[] | null {
  let stripped = argument.trim()
  while (stripped.startsWith('(') && stripped.endsWith(')')) {
    stripped = stripped.slice(1, -1).trim()
  }
  try {
    const chunk = stripped.startsWith('"') ? (JSON.parse(stripped) as unknown) : stripped
    const text = typeof chunk === 'string' ? chunk.trim() : null
    const parsed = text
      ? (JSON.parse(text) as unknown)
      : Array.isArray(chunk)
        ? chunk
        : stripped.startsWith('[')
          ? (JSON.parse(stripped) as unknown)
          : null
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function extractChatGptLoader(html: string): unknown[] | null {
  for (const text of extractScripts(html)) {
    if (!text.includes('streamController.enqueue')) continue
    let start = 0
    const call = 'streamController.enqueue('
    while (start < text.length) {
      const anchor = text.indexOf(call, start)
      if (anchor === -1) break
      const argument = findCallArgument(text, anchor + call.length)
      if (!argument) break
      const payload = parseEnqueuedLoader(argument)
      if (payload) return payload
      start = anchor + call.length + argument.length
    }
  }
  return null
}

export function decodeChatGptLoader(loader: unknown[]): JsonRecord {
  const cache = new Map<number, unknown>()

  function decodeKey(rawKey: string): string {
    if (!/^_\d+$/.test(rawKey)) return rawKey
    const candidate = loader[Number(rawKey.slice(1))]
    return typeof candidate === 'string' ? candidate : rawKey
  }

  function resolve(value: unknown): unknown {
    if (typeof value === 'number' && Number.isInteger(value)) {
      if (cache.has(value)) return cache.get(value)
      if (value < 0 || value >= loader.length) return value
      cache.set(value, null)
      const resolved = resolve(loader[value])
      cache.set(value, resolved)
      return resolved
    }
    if (Array.isArray(value)) return value.map(item => resolve(item))
    if (isRecord(value)) {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [decodeKey(key), resolve(item)]),
      )
    }
    return value
  }

  const decoded: JsonRecord = {}
  for (let index = 1; index < loader.length - 1; index += 2) {
    const key = loader[index]
    if (typeof key === 'string' && !(key in decoded)) {
      decoded[key] = resolve(loader[index + 1]) as unknown
    }
  }
  return decoded
}

function chatFromDecodedLoader(decoded: JsonRecord, model: string): OldeChat | null {
  const loaderData = isRecord(decoded.loaderData) ? decoded.loaderData : decoded
  const route = isRecord(loaderData['routes/share.$shareId.($action)'])
    ? loaderData['routes/share.$shareId.($action)']
    : loaderData
  const serverResponse = isRecord(route.serverResponse) ? route.serverResponse : route
  const data = isRecord(serverResponse.data) ? serverResponse.data : serverResponse
  return oldeChatFromShareData(data, model)
}

function parseLegacyChatGptShare(html: string, model: string): OldeChat | null {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i)
  if (!match?.[1]) return null
  try {
    const payload = JSON.parse(match[1]) as unknown
    const props = isRecord(payload) && isRecord(payload.props) ? payload.props : {}
    const pageProps = isRecord(props.pageProps) ? props.pageProps : {}
    const serverResponse = isRecord(pageProps.serverResponse) ? pageProps.serverResponse : {}
    const data = isRecord(serverResponse.data) ? serverResponse.data : null
    return data ? oldeChatFromShareData(data, model) : null
  } catch {
    return null
  }
}

export function parseChatGptShareHtml(html: string, model = 'ChatGPT'): OldeChat | null {
  const loader = extractChatGptLoader(html)
  if (loader) {
    const chat = chatFromDecodedLoader(decodeChatGptLoader(loader), model)
    if (chat) return chat
  }
  return parseLegacyChatGptShare(html, model)
}

export function chatgptShareId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (!['chatgpt.com', 'chat.openai.com', 'chat.com'].includes(host)) return null
    const segments = parsed.pathname.split('/').filter(Boolean)
    if (segments[0] !== 'share') return null
    return segments[1] === 'e' ? segments[2] ?? null : segments[1] ?? null
  } catch {
    return null
  }
}

export function claudeShareId(url: string): string | null {
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase()
    if (host !== 'claude.ai' && host !== 'claude.com') return null
    const match = parsed.pathname.match(/^\/share\/([a-zA-Z0-9-]+)/)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

function claudeMessageText(message: JsonRecord): string {
  const blocks = Array.isArray(message.content) ? message.content : []
  const fromBlocks = blocks
    .map(block => {
      if (!isRecord(block)) return ''
      if (asString(block.type) !== 'text') return ''
      return asString(block.text) || ''
    })
    .filter(Boolean)
    .join('\n\n')
  return (fromBlocks || asString(message.text) || '').trim()
}

export function oldeChatFromClaudeSnapshot(data: JsonRecord, model = 'Claude'): OldeChat | null {
  const messages = Array.isArray(data.chat_messages) ? data.chat_messages : []
  const replies: Array<{ role: string; text: string }> = []
  for (const row of messages) {
    if (!isRecord(row)) continue
    const sender = asString(row.sender)
    const role = sender === 'human' || sender === 'user' ? 'user' : sender === 'assistant' || sender === 'claude' ? 'assistant' : ''
    if (!role) continue
    const text = claudeMessageText(row)
    if (!text) continue
    replies.push({ role, text })
  }
  const turn = pickOpeningTurn(replies)
  if (!turn) return null
  const title =
    asString(data.snapshot_name)?.trim()
    || asString(data.name)?.trim()
    || asString(data.title)?.trim()
    || null
  return { ...turn, model, title }
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    return await response.text()
  } catch {
    return null
  }
}

async function fetchChatGptShare(url: string, model: string): Promise<OldeChat | null> {
  const html = await fetchHtml(url)
  if (!html) return null
  return parseChatGptShareHtml(html, model)
}

async function fetchClaudeShare(url: string, model: string): Promise<OldeChat | null> {
  const id = claudeShareId(url)
  if (!id) return null
  try {
    const response = await fetch(
      `https://claude.ai/api/chat_snapshots/${encodeURIComponent(id)}?rendering_mode=messages`,
      {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'application/json',
          Referer: url,
        },
        signal: AbortSignal.timeout(8000),
      },
    )
    if (response.ok) {
      const data = (await response.json()) as unknown
      if (isRecord(data)) {
        const chat = oldeChatFromClaudeSnapshot(data, model)
        if (chat) return chat
      }
    }
  } catch {
    /* HTML fallback below */
  }
  const html = await fetchHtml(url)
  if (!html) return null
  // Some Claude shares still inline the snapshot JSON.
  const inline = html.match(/"chat_messages"\s*:\s*\[/)
  if (!inline) return null
  try {
    const start = html.lastIndexOf('{', inline.index)
    if (start < 0) return null
    // Best-effort: only works when the snapshot is a self-contained object.
    const slice = html.slice(start, start + 200_000)
    const data = JSON.parse(slice) as unknown
    return isRecord(data) ? oldeChatFromClaudeSnapshot(data, model) : null
  } catch {
    return null
  }
}

/**
 * Unfurl a public AI-chat share into the opening question + answer.
 * Returns null when the host isn't a chat share, the page is private,
 * or the transcript can't be read — the URL still files under .chat.
 */
export async function fetchOldeChat(url: string): Promise<OldeChat | null> {
  if (!isOldeChatUrl(url)) return null
  const model = oldeChatModelName(url)
  if (chatgptShareId(url)) return fetchChatGptShare(url, model)
  if (claudeShareId(url)) return fetchClaudeShare(url, model)
  return null
}
