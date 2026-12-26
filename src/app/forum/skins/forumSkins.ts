/**
 * Skins: other ways for the club to look, each one a member's idea of it.
 *
 * A skin is one stylesheet, every rule of it served under the skin's own
 * scope, and one line in the list below. House is the club as built and has
 * no stylesheet: while nobody has picked a skin, nothing in this folder
 * changes a pixel.
 *
 * Each member picks for themself on Settings, and the choice is kept on their
 * own device.
 *
 * A skin marked `workshop` can be reworked by its author from
 * /forum/skins/<id>: they say what should change, the stylesheet is rewritten,
 * and they publish it when they like it. Until something is published, members
 * get the stylesheet built into this folder.
 *
 * To add one: write skins/<id>Source.ts (keep the brief it was made from at
 * its head), add it to scripts/build-forum-skins.ts and to SKIN_SOURCES in
 * lib/forumSkinStore.ts, import the built skins/<id>.css in ForumSkin.tsx, and
 * add a line here.
 * To take one away: delete its line (anyone who had picked it is back on
 * House the next time a page loads), then its files and its import.
 */
export type ForumSkin = {
  id: string
  name: string
  /** The member whose brief it was made from. */
  by: string | null
  about: string
  /** Its author can rework it from the workshop, and publish what they make. */
  workshop?: boolean
}

export const HOUSE_SKIN = 'house'

export const FORUM_SKINS: ForumSkin[] = [
  { id: HOUSE_SKIN, name: 'House', by: null, about: 'The club as it has always looked.' },
  {
    id: 'broadsheet',
    name: 'Broadsheet',
    by: 'whereskap',
    about: 'Edge to edge, a serif for reading, four sizes of type and fine rules.',
    workshop: true,
  },
]

/** Where the choice is kept in the browser. */
export const FORUM_SKIN_KEY = 'forum-skin'

/** A skin that is still on the list, or House. */
export function knownForumSkin(id: string | null | undefined) {
  return FORUM_SKINS.some(skin => skin.id === id) ? (id as string) : HOUSE_SKIN
}

export function forumSkin(id: string | null | undefined) {
  return FORUM_SKINS.find(skin => skin.id === id && skin.id !== HOUSE_SKIN) || null
}

/** Set on the skin wrapper while a published or draft stylesheet is in use. */
export const SKIN_LIVE_ATTRIBUTE = 'data-skin-live'

/** The scope of the stylesheet built into this folder: it steps aside for a newer one. */
export const builtSkinScope = (id: string) =>
  `#forum-skin[data-forum-skin='${id}']:not([${SKIN_LIVE_ATTRIBUTE}])`

/** The scope of a stylesheet that came from the workshop. */
export const liveSkinScope = (id: string) => `#forum-skin[data-forum-skin='${id}'][${SKIN_LIVE_ATTRIBUTE}]`

/** How many times a day a skin's stylesheet may be rewritten by the model. */
export const SKIN_CHANGES_A_DAY = 30
