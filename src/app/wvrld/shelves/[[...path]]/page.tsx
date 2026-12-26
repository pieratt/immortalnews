import { notFound, permanentRedirect } from 'next/navigation'

type ShelvesProps = {
  params: Promise<{ path?: string[] }>
}

/**
 * The shelves were first built at `/shelves` and `/shelves/pieratt`.
 * They are the site now: `/` and `/pieratt`. The old addresses forward.
 */
export default async function ShelvesForward({ params }: ShelvesProps) {
  const path = (await params).path ?? []
  if (path.length > 1) notFound()
  permanentRedirect(path.length ? `/${encodeURIComponent(decodeURIComponent(path[0]))}` : '/')
}
