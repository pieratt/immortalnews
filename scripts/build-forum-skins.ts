/**
 * Builds each skin's stylesheet from its source:
 *
 *   npx tsx scripts/build-forum-skins.ts
 *
 * A skin is written as plain CSS (skins/<id>Source.ts). This puts every rule
 * under the skin's scope and writes skins/<id>.css, the file the forum loads.
 */
import { writeFileSync } from 'fs'
import { join } from 'path'
import { builtForumSkinCss } from '../src/app/forum/skins/builtSkins'

for (const [id, css] of Object.entries(builtForumSkinCss())) {
  const file = join(__dirname, '..', 'src', 'app', 'forum', 'skins', `${id}.css`)
  writeFileSync(file, css)
  console.log(`built ${id}.css (${css.length} characters)`)
}
