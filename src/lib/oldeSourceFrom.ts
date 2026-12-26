/** How a post names its origin under the keeper credit. */

export type OldeSourceFrom =
  | { kind: 'none' }
  | { kind: 'various' }
  | {
      kind: 'named'
      authorName: string
      authorSlug: string
      workTitle?: string
      workSlug?: string
      workYear?: number | null
    }

/**
 * One quiet line under the poster: "from Name and Title", or
 * "from various sources" when a gallery has no single attribution.
 */
export function oldeSourceFrom(input: {
  authorName?: string | null
  authorSlug?: string | null
  workTitle?: string | null
  workSlug?: string | null
  workYear?: number | null
  pictureCount: number
}): OldeSourceFrom {
  const authorName = input.authorName?.trim() || ''
  const authorSlug = input.authorSlug?.trim() || ''
  const workTitle = input.workTitle?.trim() || ''
  const workSlug = input.workSlug?.trim() || ''
  const pictures = Math.max(0, input.pictureCount)

  if (pictures > 1 && !authorName) return { kind: 'various' }
  if (!authorName || !authorSlug) return { kind: 'none' }

  return {
    kind: 'named',
    authorName,
    authorSlug,
    ...(workTitle && workSlug
      ? { workTitle, workSlug, workYear: input.workYear ?? null }
      : {}),
  }
}
