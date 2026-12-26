import { vvStationMeta, vvStationTuneUrl, vvorldwideStationFromUrl } from '@/lib/vvorldwide'

/** A filed VVORLDWIDE station. The card opens that station on their dial. */
export default function OldeRadioCard({ url }: { url: string }) {
  const station = vvorldwideStationFromUrl(url)
  if (!station) return null
  const meta = vvStationMeta(station)
  return (
    <a
      className="olde-radio-card"
      href={vvStationTuneUrl(station)}
      target="_blank"
      rel="noreferrer"
      title={station.home || undefined}
    >
      <blockquote className="olde-quote-text">
        <span className="olde-quote-marklight">
          <span className="olde-quote-mark-text">{station.name}</span>
          <span className="olde-title-url">{meta}</span>
          {station.tags.length > 0 ? (
            <span className="olde-radio-tags">
              {station.tags.map(tag => (
                <span key={tag} className="olde-radio-tag">{tag}</span>
              ))}
            </span>
          ) : null}
        </span>
      </blockquote>
    </a>
  )
}
