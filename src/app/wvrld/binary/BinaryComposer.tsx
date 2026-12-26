'use client'

import QuoteComposer from '../QuoteComposer'
import { newBinaryArtifactId, submitBinaryPost } from './binarySubmission'
import type { BinaryProduct } from '@/lib/binaryLab'

export default function BinaryComposer({
  product,
  accessLocked,
  viewerHandle,
  viewerName,
  viewerBanner,
}: {
  product: BinaryProduct
  accessLocked: boolean
  viewerHandle?: string | null
  viewerName?: string | null
  viewerBanner: string
}) {
  return (
    <QuoteComposer
      accessLocked={accessLocked}
      viewerHandle={viewerHandle}
      viewerName={viewerName}
      viewerBanner={viewerBanner}
      mode={product === 'image' ? 'image' : 'text'}
      newArtifactId={newBinaryArtifactId}
      submitPost={(input, artifactId) => submitBinaryPost({ ...input, product }, artifactId)}
    />
  )
}
