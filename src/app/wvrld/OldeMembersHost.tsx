'use client'

import type { ReactNode } from 'react'
import OldeMembersLayer from './OldeMembersLayer'
import { useOldeDesk } from './oldeDeskLive'

/**
 * Members sits on whatever page opened it. The cards live in the
 * layout so a profile, a quote, or the mosaic can all host the layer.
 * `/users` is still the dedicated URL.
 */
export default function OldeMembersHost({ children }: { children: ReactNode }) {
  const liveDesk = useOldeDesk()
  const under = liveDesk.feed === 'users' ? 'all' : liveDesk.feed
  return (
    <OldeMembersLayer open={liveDesk.members} onClose={() => liveDesk.setDesk(under)}>
      {children}
    </OldeMembersLayer>
  )
}
