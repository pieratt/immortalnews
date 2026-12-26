import { extractOldeUrls } from '@/lib/oldeLinks'
import { QUOTE_TEXT_MAX } from '@/lib/oldeTechShared'

export type InboundSmsPlan =
  | { file: true; text: string }
  | { file: false; reply: string }

/**
 * A text files only when it carries a link. The same note then goes
 * through the paste path, so a URL with a few words beside it still works.
 */
export function inboundSmsPlan(body: string): InboundSmsPlan {
  const text = body.replace(/\s+/g, ' ').trim().slice(0, QUOTE_TEXT_MAX)
  if (!text || extractOldeUrls(text).length === 0) {
    return { file: false, reply: 'Send a link and it will file on your account.' }
  }
  return { file: true, text }
}
