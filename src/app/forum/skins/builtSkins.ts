import { scopeSkinCss } from '../../../lib/forumSkinCss'
import { BROADSHEET_SOURCE } from './broadsheetSource'
import { builtSkinScope } from './forumSkins'

/** Each skin's stylesheet as first built, by id. Later versions start from these. */
export const SKIN_SOURCES: Record<string, string> = {
  broadsheet: BROADSHEET_SOURCE,
}

const HEAD = (id: string) =>
  `/* Built from ${id}Source.ts by scripts/build-forum-skins.ts. Change the source, not this file. */\n\n`

/** What skins/<id>.css should hold. The build script writes it and a test checks it. */
export function builtForumSkinCss() {
  return Object.fromEntries(
    Object.entries(SKIN_SOURCES).map(([id, source]) => [
      id,
      HEAD(id) + scopeSkinCss(source, builtSkinScope(id), { comments: true }),
    ]),
  )
}
