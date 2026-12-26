import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default function BinaryIndexPage() {
  return (
    <div className="olde-page">
      <div className="olde-feed" style={{ paddingTop: 48 }}>
        <h1 className="olde-profile-name">Binary</h1>
        <p className="olde-profile-bio">
          Two desks on the same classified library. Tools split the medium. Sims live inside.
        </p>
        <p className="olde-binary-switch">
          <Link href="/binary/text?kind=tweets" className="olde-binary-switch-link is-active">
            Text
          </Link>
          <Link href="/binary/image?kind=tweets" className="olde-binary-switch-link">
            Image
          </Link>
        </p>
      </div>
    </div>
  )
}
