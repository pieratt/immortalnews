import OldeStackGraveyard from './OldeStackGraveyard'

/** Unlisted Chrome Web Store listing (wwwish you were here). */
export const WVRLD_EXTENSION_STORE_URL =
  'https://chromewebstore.google.com/detail/mgoifjdknbloiiabokghnapjnddnnogm'

/**
 * About copy that lives inside the desktop Window.
 * Welcome is a shorter intro: two matching blocks, then a small sign-off.
 */
export default function OldeAboutBoard({ welcome = false }: { welcome?: boolean }) {
  return (
    <div className="olde-about-board" aria-label={welcome ? 'Welcome' : 'About'}>
      <article className="olde-about-card">
        {welcome ? (
          <>
            <p className="olde-about-card-lede">
              Welcome! Wvrld is for your favorite internet - the links, music, videos, quotes you love and want to show off, all in one place that you can keep coming back to.
            </p>
            <p className="olde-about-card-use">
              To use: visit wvrld.com and ⌘v any link from X, Youtube, Spotify, IG* that you want to save. To add a book paste a favorite quote or excerpt. Install the{' '}
              <a href={WVRLD_EXTENSION_STORE_URL} target="_blank" rel="noreferrer">
                extension
              </a>
              {' '}to pull all the open tabs in that window. An API is available when you&apos;re ready to run an archivist on your platform history.
            </p>
            <p className="olde-about-card-use">
              *more domains will be added over time. Talk to pieratt if you have thoughts.
              {' '}if you have any issues, questions or ideas, DM me on twitter{' '}
              <a href="https://x.com/pieratt" target="_blank" rel="noreferrer">@pieratt</a>
              {' '}or feel free to text me at{' '}
              <a href="tel:+19784917637">978 491 7637</a>
              . <br/><br/>Very excited to have you here,<br/>—B
            </p>
          </>
        ) : (
          <>
            <p className="olde-about-card-lede">
              &quot;The kingdom of heaven is spread out upon the earth, and we do not see it.&quot;
              {' '}– The Gospel of Thomas.  Wvrld is a library for your favorite internet, the posts, profiles, playlists, music and media you love, all in one place you can keep coming back to. 
            </p>
            <OldeStackGraveyard />
            <p className="olde-about-card-use">
              Wvrld is slowly rolling out to friends and heroes. Built with love and Cursor in beautiful New England by{' '}
              <a href="https://x.com/pieratt" target="_blank" rel="noreferrer">@pieratt</a>
            </p>
          </>
        )}
      </article>
    </div>
  )
}
