'use client'

import { useParams } from 'next/navigation'
import { ForumFrame } from '../../ForumBoard'
import ForumSkinWorkshop from '../ForumSkinWorkshop'

/** A skin's workshop: where its author says what should change, sees it, and publishes it. */
export default function ForumSkinWorkshopPage() {
  const { skin } = useParams<{ skin: string }>()
  return (
    <ForumFrame>
      <ForumSkinWorkshop id={skin} />
    </ForumFrame>
  )
}
