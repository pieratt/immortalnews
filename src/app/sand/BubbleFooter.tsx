/**
 * Formerly a full-bubble click overlay (`sand-msg-link`). That blocked
 * text selection/copy, so navigation now lives on the meta timestamp and
 * object preview links instead. Kept as a no-op so call sites can drain.
 */
export default function BubbleFooter(_props: {
  url: string
  openHref?: string
  title?: string
  reactions?: unknown
  target?: unknown
}) {
  return null
}
