import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { oldeAuthorPath, oldeWorkPath, oldeSourceFace, formatOldeYear } from '@/lib/oldeTech'

export const dynamic = 'force-dynamic'

export default async function OldeLibraryPage() {
  const authors = await prisma.quoteAuthor.findMany({
    include: {
      works: {
        include: { _count: { select: { quotes: true } } },
        orderBy: { quotes: { _count: 'desc' } },
      },
      _count: { select: { quotes: true } },
    },
    orderBy: { quotes: { _count: 'desc' } },
  })

  const shelved = authors.filter(author => author._count.quotes > 0)

  return (
    <>
      <header className="olde-page-head">
        <h1 className="olde-page-title">The Library</h1>
        <p className="olde-page-sub">
          Every source on record, accumulated one quotation at a time.
        </p>
      </header>

      {shelved.length === 0 ? (
        <p className="olde-empty">The shelves are bare. Post a quote to found the collection.</p>
      ) : (
        <div className="olde-library">
          {shelved.map(author => {
            const works = author.works.filter(w => w._count.quotes > 0)
            return (
              <section key={author.id} className="olde-library-author">
                <h2 className="olde-library-name">
                  <Link href={oldeAuthorPath(author.slug)} className="olde-library-name-link">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={oldeSourceFace(author)} alt="" className="olde-source-face" />
                    {author.name}
                  </Link>
                  <span className="olde-source-count">×{author._count.quotes}</span>
                </h2>
                {works.length > 0 && (
                  <ul className="olde-library-works">
                    {works.map(work => (
                      <li key={work.id} className="olde-work-row">
                        <Link href={oldeWorkPath(author.slug, work.slug)} className="olde-source-work olde-work-row-link">
                          {work.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={work.imageUrl} alt="" className="olde-cover-thumb" />
                          ) : (
                            <span className="olde-cover-thumb olde-cover-thumb-empty" aria-hidden />
                          )}
                          {work.title}
                        </Link>
                        {work.year != null ? <span className="olde-source-year"> ({formatOldeYear(work.year)})</span> : null}
                        <span className="olde-source-count">×{work._count.quotes}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
