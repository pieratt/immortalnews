'use client'

import { ForumFrame } from '../ForumBoard'
import ForumSettings from '../ForumSettings'
import { ForumSkinPicker } from '../skins/ForumSkin'

/** Settings: your account, your face, your banner and the skin you see the club in, all on the one page. */
export default function ForumSettingsPage() {
  return (
    <ForumFrame>
      <div className="forum-page-head">
        <h1>Settings</h1>
      </div>
      <ForumSettings />
      <ForumSkinPicker />
    </ForumFrame>
  )
}
