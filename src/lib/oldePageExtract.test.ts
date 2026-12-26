import {
  htmlToOldePageText,
  splitOldePageCaption,
  oldeTumblrPostId,
  oldePageFromTumblrApi,
  oldePageFromHtml,
} from './oldePageExtract'
import { canonicalizeOldeImageUrl, oldeImageDedupeKey } from './oldeLinks'

describe('oldeTumblrPostId', () => {
  it('reads custom-domain and tumblr.com permalinks', () => {
    expect(
      oldeTumblrPostId(
        'https://blog.pieratt.com/post/34710185590/in-honor-of-sandy-two-waves-that-are-not-waves',
      ),
    ).toBe('34710185590')
    expect(oldeTumblrPostId('https://www.tumblr.com/pieratt/34710185590/sandy')).toBe('34710185590')
    expect(oldeTumblrPostId('https://example.com/about')).toBeNull()
  })
})

describe('splitOldePageCaption', () => {
  it('keeps the note and drops the Links block', () => {
    expect(
      splitOldePageCaption(
        'In honor of Sandy, two waves that are not waves.\n- -\nLinks:\nWave Rock on Wikipedia',
      ),
    ).toBe('In honor of Sandy, two waves that are not waves.')
  })
})

describe('canonicalizeOldeImageUrl', () => {
  it('upgrades a Tumblr photoset still to 1280 without touching avatars', () => {
    expect(
      canonicalizeOldeImageUrl('https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_500.png'),
    ).toBe('https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_1280.png')
    expect(
      canonicalizeOldeImageUrl('https://64.media.tumblr.com/avatar_ee331815dcbb_128.pnj'),
    ).toBe('https://64.media.tumblr.com/avatar_ee331815dcbb_128.pnj')
    expect(
      oldeImageDedupeKey('https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_500.png'),
    ).toBe(oldeImageDedupeKey('https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_1280.png'))
  })
})

describe('oldePageFromTumblrApi', () => {
  it('lifts both photos, the caption, and caption hrefs', () => {
    const page = oldePageFromTumblrApi(
      {
        posts: [
          {
            type: 'photo',
            'photo-url-1280': 'https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_1280.png',
            photos: [
              { 'photo-url-1280': 'https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_1280.png' },
              { 'photo-url-1280': 'https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo3_1280.jpg' },
            ],
            'photo-caption':
              '<p>In honor of Sandy, two waves that are not waves.</p><p>- - </p><p>Links:<br/><a href="http://en.wikipedia.org/wiki/Wave_Rock">Wave Rock</a> on Wikipedia<br/><a href="http://www.mfa.org/collections/object/storm-in-the-mountains-33126">Bierstadt</a></p>',
          },
        ],
      },
      'https://blog.pieratt.com/post/34710185590/in-honor-of-sandy-two-waves-that-are-not-waves',
    )
    expect(page?.text).toBe('In honor of Sandy, two waves that are not waves.')
    expect(page?.images).toEqual([
      'https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo1_1280.png',
      'https://64.media.tumblr.com/tumblr_mcrrc71btT1qzpb8wo3_1280.jpg',
    ])
    expect(page?.urls).toEqual([
      'https://en.wikipedia.org/wiki/Wave_Rock',
      'https://www.mfa.org/collections/object/storm-in-the-mountains-33126',
    ])
  })
})

describe('oldePageFromHtml', () => {
  it('reads JSON-LD photos and caption hrefs from the post body', () => {
    const html = `
      <script type="application/ld+json">
        {"@type":"SocialMediaPosting","image":{"@list":["https://64.media.tumblr.com/tumblr_a_1280.png","https://64.media.tumblr.com/tumblr_b_1280.jpg"]},"articleBody":"In honor of Sandy, two waves that are not waves.\\n- -\\nLinks:\\nWave Rock on Wikipedia"}
      </script>
      <li class="post photo">
        <section class="content">
          <p>In honor of Sandy, two waves that are not waves.</p>
          <p>Links:<br /><a href="http://en.wikipedia.org/wiki/Wave_Rock">Wave Rock</a></p>
        </section>
      </li>
    `
    const page = oldePageFromHtml(
      html,
      'https://blog.pieratt.com/post/34710185590/in-honor-of-sandy-two-waves-that-are-not-waves',
    )
    expect(page?.text).toBe('In honor of Sandy, two waves that are not waves.')
    expect(page?.images).toHaveLength(2)
    expect(page?.urls).toContain('https://en.wikipedia.org/wiki/Wave_Rock')
  })

  it('does not treat a Wikipedia article JSON-LD as a photoset', () => {
    const html = `
      <script type="application/ld+json">
        {"@type":"Article","headline":"Wave Rock","image":"https://upload.wikimedia.org/wave.jpg","articleBody":"Wave Rock is a natural rock formation."}
      </script>
    `
    expect(oldePageFromHtml(html, 'https://en.wikipedia.org/wiki/Wave_Rock')).toBeNull()
  })
})

describe('htmlToOldePageText', () => {
  it('turns caption HTML into readable lines', () => {
    expect(htmlToOldePageText('<p>Hello</p><p>there</p>')).toMatch(/Hello/)
  })
})
