/**
 * Cursor-riding peek placement, viewport-aware.
 *
 * Horizontal side is chosen from the SOURCE IMAGE's place in the
 * viewport — left-of-center images open the peek to the right, right
 * images to the left — and then sticks for the rest of that hover so
 * the card does not flip as the pointer crosses the picture. Vertical
 * hangs off the cursor's half of the screen. Size stays a full overlay
 * (viewport minus a small margin) — never shrinks as the pointer
 * approaches an edge.
 */
export type OldePeekSide = 'left' | 'right'

export type OldePeekPlacement = {
  left: number
  top: number
  transform: string
  maxHeight: number
  side: OldePeekSide
}

const GAP_X = 24
const GAP_Y = 18
const EDGE = 16

export function oldePeekSideFromRect(rect: { left: number; width: number }): OldePeekSide {
  const mid = rect.left + rect.width / 2
  return mid < window.innerWidth / 2 ? 'right' : 'left'
}

export function oldePeekPlacement(
  clientX: number,
  clientY: number,
  side: OldePeekSide,
): OldePeekPlacement {
  const vh = window.innerHeight
  const hangUp = clientY > vh / 2
  const peekLeft = side === 'left'
  return {
    left: clientX,
    top: clientY,
    side,
    transform: `translate(${peekLeft ? `calc(-100% - ${GAP_X}px)` : `${GAP_X}px`}, ${
      hangUp ? `calc(-100% - ${GAP_Y}px)` : `${GAP_Y}px`
    })`,
    maxHeight: Math.min(600, Math.max(240, vh - EDGE * 2)),
  }
}

export function oldeFollowPeek(
  clientX: number,
  clientY: number,
  source: { left: number; width: number },
  locked?: OldePeekSide,
): OldePeekPlacement {
  const side = locked ?? oldePeekSideFromRect(source)
  return oldePeekPlacement(clientX, clientY, side)
}
