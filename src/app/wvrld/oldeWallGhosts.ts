/** Blank seats that finish any short row of a folder grid. */

export type OldeGhostSlot = {
  key: string
  x: number
  y: number
  width: number
  height: number
}

type OldeGhostSource = {
  x: number
  y: number
  height: number
  span: number
}

/**
 * How many blank cards a folder needs so its first row is full.
 * A full first row needs none. An empty folder needs a whole row.
 * A new desk gets this for free by packing through the wall.
 */
export function oldeFirstRowGhostCount(itemCount: number, columns: number) {
  if (columns < 1 || itemCount >= columns) return 0
  return columns - Math.max(0, itemCount)
}

/** Place blanks in every column a row left open, including the last row. */
export function oldeFirstRowGhosts(input: {
  columns: number
  width: number
  gap: number
  colWidth: number
  aspect: number
  slots: OldeGhostSource[]
}): OldeGhostSlot[] {
  const columns = Math.max(0, Math.floor(input.columns))
  const width = input.width
  const gap = input.gap
  if (columns < 1 || width <= 0 || input.aspect <= 0) return []
  const colWidth = input.colWidth > 0
    ? input.colWidth
    : (width - gap * (columns - 1)) / columns
  if (colWidth <= 0) return []
  const stride = colWidth + gap
  const bands = ghostBands(input.slots)
  if (!bands.length) bands.push({ y: 0, height: colWidth / input.aspect })
  const ghosts: OldeGhostSlot[] = []
  for (const band of bands) {
    for (let col = 0; col < columns; col++) {
      const seat = { x: col * stride, y: band.y, width: colWidth, height: band.height }
      if (input.slots.some(slot => ghostHits(slot, seat, colWidth, gap))) continue
      ghosts.push({ key: `ghost-${Math.round(band.y)}-${col}`, ...seat })
    }
  }
  return ghosts
}

/** One band per row of cards. An empty folder is a single band at the top. */
function ghostBands(slots: OldeGhostSource[]) {
  const bands: { y: number; height: number }[] = []
  const ys = [...slots].sort((a, b) => a.y - b.y)
  for (const slot of ys) {
    const band = bands.find(row => Math.abs(row.y - slot.y) <= 0.5)
    if (band) {
      band.height = Math.max(band.height, slot.height)
      continue
    }
    bands.push({ y: slot.y, height: slot.height })
  }
  return bands
}

function ghostHits(
  slot: OldeGhostSource,
  seat: { x: number; y: number; width: number; height: number },
  colWidth: number,
  gap: number,
) {
  const span = Math.max(1, slot.span)
  const width = span * colWidth + gap * Math.max(0, span - 1)
  return slot.x < seat.x + seat.width - 0.5
    && seat.x < slot.x + width - 0.5
    && slot.y < seat.y + seat.height - 0.5
    && seat.y < slot.y + slot.height - 0.5
}
