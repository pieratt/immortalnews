import type { Metadata } from 'next'
import { ShelvesHome } from '../shelves/ShelvesPages'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'wvrld | grid' }

/** `/grid`: everyone's things, off their shelves, in one plain grid. */
export default function GridHomePage() {
  return <ShelvesHome grid />
}
