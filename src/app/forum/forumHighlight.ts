/**
 * The words highlighted inside `words`, trimmed to its own text (ending before `stopBefore`),
 * so a sloppy drag past its edges still quotes only what was said. Empty when nothing is.
 */
export function highlightedIn(words: Element | null | undefined, stopBefore?: Element | null): string {
  const picked = window.getSelection()
  if (!words || !picked || picked.isCollapsed || !picked.rangeCount) return ''
  const range = picked.getRangeAt(0)
  if (!range.intersectsNode(words)) return ''
  const whole = document.createRange()
  whole.selectNodeContents(words)
  if (stopBefore) whole.setEndBefore(stopBefore)
  const clip = range.cloneRange()
  if (clip.compareBoundaryPoints(Range.START_TO_START, whole) < 0) clip.setStart(whole.startContainer, whole.startOffset)
  if (clip.compareBoundaryPoints(Range.END_TO_END, whole) > 0) clip.setEnd(whole.endContainer, whole.endOffset)
  return clip.toString().replace(/\s+/g, ' ').trim()
}
