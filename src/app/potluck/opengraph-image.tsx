import { CARD_SIZE, potluckHomeCardImage } from './potluckCard'

export const runtime = 'nodejs'
export const size = CARD_SIZE
export const contentType = 'image/png'
export const alt = 'Potluck: ask for favorites on X, everyone brings one'

/** The card under wvrld.com/potluck itself. */
export default function Image() {
  return potluckHomeCardImage()
}
