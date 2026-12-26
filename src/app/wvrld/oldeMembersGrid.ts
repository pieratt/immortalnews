export type OldeMemberSlot = {
  x: number
  y: number
  w: number
  h: number
}

/**
 * The members mosaic as flat cards: 5 across (3 on a phone),
 * portrait 4:5, the same 3px seam as the wall.
 */
export function oldeMemberGridSlots(count: number, vw: number, vh: number): OldeMemberSlot[] {
  if (count <= 0 || vw <= 0 || vh <= 0) return []
  const cols = vw < 640 ? 3 : 5
  const gap = 3
  const pad = 28
  const rows = Math.ceil(count / cols)
  const track = Math.min(1280, Math.max(240, vw - pad * 2))
  let colW = (track - gap * (cols - 1)) / cols
  let cardH = colW * (5 / 4)
  const availH = Math.max(160, vh - pad * 2)
  const naturalH = rows * cardH + (rows - 1) * gap
  if (naturalH > availH) {
    cardH = (availH - (rows - 1) * gap) / rows
    colW = cardH * (4 / 5)
  }
  const gridW = cols * colW + (cols - 1) * gap
  const gridH = rows * cardH + (rows - 1) * gap
  const originX = Math.max(pad, (vw - gridW) / 2)
  /* Sit the pile 20px above vertical center. */
  const originY = Math.max(8, Math.round((vh - gridH) / 2) - 20)
  return Array.from({ length: count }, (_, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    return {
      x: Math.round(originX + col * (colW + gap)),
      y: Math.round(originY + row * (cardH + gap)),
      w: Math.round(colW),
      h: Math.round(cardH),
    }
  })
}
