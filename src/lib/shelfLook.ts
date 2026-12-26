/**
 * The shelf pages are drawn in more than one look. Each is a whole idea
 * of its own, kept side by side so they can be compared in the browser:
 *
 * · `tiles`  — the pieratt.com/product page carried over: gradient
 *   ground, white tiles, Relative at two sizes. `src/app/wvrld/shelf`.
 * · `poster` — drawn from the product designs themselves and set at a
 *   magazine's volume: a centered masthead, a title page in display
 *   serif, ruled cells for the shelves, over the Tiles look's
 *   ground and tile grid. `src/app/wvrld/poster`.
 *
 * Both read the same data and share the grid, stars, and Add window.
 * The foot of every shelf page switches between them; the choice is
 * kept in a cookie. `?look=tiles` on any shelf address shows one look
 * for that page without changing the choice.
 */

export const SHELF_LOOKS = ['poster', 'tiles'] as const
export type ShelfLook = (typeof SHELF_LOOKS)[number]

/** The look a visitor sees before choosing. */
export const SHELF_LOOK_DEFAULT: ShelfLook = 'poster'

export const SHELF_LOOK_COOKIE = 'wvrld-look'

export const SHELF_LOOK_LABEL: Record<ShelfLook, string> = {
  poster: 'Poster',
  tiles: 'Tiles',
}

export function parseShelfLook(value: unknown): ShelfLook | null {
  return typeof value === 'string' && (SHELF_LOOKS as readonly string[]).includes(value)
    ? (value as ShelfLook)
    : null
}
