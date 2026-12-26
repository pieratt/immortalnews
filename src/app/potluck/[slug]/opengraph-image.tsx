import { loadPotluckHead } from '@/lib/potluck'
import { potluckKindOf } from '@/lib/potluckShared'
import { CARD_SIZE, potluckCardImage } from '../potluckCard'

export const runtime = 'nodejs'
export const size = CARD_SIZE
export const contentType = 'image/png'
export const alt = 'A potluck on wvrld: reply on X with your favorite'

type Props = { params: Promise<{ slug: string }> }

/** The card under a potluck's link on X: the banner of its kind. */
export default async function Image({ params }: Props) {
  const { slug } = await params
  const potluck = /^[a-z0-9]{4,16}$/.test(slug) ? await loadPotluckHead(slug) : null
  const kind = potluckKindOf(potluck?.kind ?? 'books')
  return potluckCardImage(kind)
}
