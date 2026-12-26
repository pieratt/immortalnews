/** @jest-environment node */

import {
  descriptionFromMakerNote,
  isPlaceholderArtifactTitle,
  replaceHtmlTitle,
  titleFromLinkAssets,
  titleFromMakerNote,
} from './artifacts'

describe('artifact titles', () => {
  it('rejects placeholder titles', () => {
    expect(isPlaceholderArtifactTitle('Untitled thing')).toBe(true)
    expect(isPlaceholderArtifactTitle('New chat')).toBe(true)
    expect(isPlaceholderArtifactTitle('Met Museum, NASA + 2')).toBe(false)
  })

  it('reads maker-named titles from the prompt note', () => {
    expect(titleFromMakerNote(
      'https://a.com\nhttps://b.com\n\ncall this Music on Repeat please',
    )).toBe('Music on Repeat')
    expect(titleFromMakerNote('title: Curiosity picks of the week')).toBe('Curiosity picks of the week')
    expect(titleFromMakerNote('just some links https://a.com')).toBe('just some links')
    expect(titleFromMakerNote(
      'Curiosity-enhancing picks of the week https://map.simonsarris.com/p/viscerality https://science.nasa.gov/mission/landsat/',
    )).toBe('Curiosity-enhancing picks of the week')
    expect(titleFromMakerNote(`# Editable postcard design

Build one self-contained, shareable Postcard: an editorial card.

## Collection, title, and maker intent

Curiosity-enhancing picks of the week
https://map.simonsarris.com/p/viscerality
`)).toBe('Curiosity-enhancing picks of the week')
    expect(titleFromMakerNote(
      'change the cover to use this image please https://darla.com/cdn/shop/files/SeasonalEchoes.jpg?v=1',
    )).toBe('')
    expect(titleFromMakerNote(
      'make the animation a little faster please Also please add a big silver open all N links button to the top right',
    )).toBe('')
    expect(titleFromMakerNote(`
## Collection, title, and maker intent
title: "Links I love"

instruction:
ken burns effect on the background image
Also please add a big silver "open all N links" button.
    `)).toBe('Links I love')
  })

  it('reads leftover maker prose as a description after the title', () => {
    expect(descriptionFromMakerNote(
      'Curiosity picks of the week — a quiet porch stack https://a.com',
      'Curiosity picks of the week',
    )).toBe('a quiet porch stack')
    expect(descriptionFromMakerNote(
      'Curiosity picks of the week https://a.com',
      'Curiosity picks of the week',
    )).toBe('')
    expect(descriptionFromMakerNote(
      'change the cover to use this image please https://darla.com/x.jpg',
      'Summer mix',
    )).toBe('')
    expect(descriptionFromMakerNote(
      'No title, avatar, TLD listing, chrome, or buttons. Those belong on the large object only. Image:',
      'Environmental Music',
    )).toBe('')
    expect(descriptionFromMakerNote(
      'make the animation a little faster and add a silver button',
      'Environmental Music',
    )).toBe('')
    expect(descriptionFromMakerNote(`
title: "Links I love"
instruction:
ken burns effect on the background image
Also please add a big silver "open all N links" button.
    `, 'Links I love')).toBe('')
  })

  it('names a link dump from titles and hosts', () => {
    expect(titleFromLinkAssets([
      { title: 'Your Name in Landsat - NASA Science', host: 'science.nasa.gov' },
      { title: null, host: 'metmuseum.org' },
      { title: 'The Isolated', host: 'noroadshere.com' },
      { title: null, host: 'map.simonsarris.com' },
    ])).toBe('Your Name in Landsat - NASA Science + 3')

    expect(titleFromLinkAssets(
      [
        { title: 'Your Name in Landsat - NASA Science', host: 'science.nasa.gov' },
        { title: null, host: 'metmuseum.org' },
      ],
      'call this Music on Repeat please\nhttps://science.nasa.gov\nhttps://metmuseum.org',
    )).toBe('Music on Repeat')

    expect(titleFromLinkAssets([
      { title: null, host: 'metmuseum.org' },
      { title: null, host: 'science.nasa.gov' },
      { title: null, host: 'noroadshere.com' },
    ])).toBe('metmuseum.org, science.nasa.gov + 1')

    expect(titleFromLinkAssets([
      { title: null, host: 'metmuseum.org' },
    ])).toBe('metmuseum.org')

    expect(titleFromLinkAssets(
      [
        { title: 'Viscerality', host: 'map.simonsarris.com' },
        { title: 'Your Name in Landsat', host: 'science.nasa.gov' },
        { title: 'To Know a Tree', host: 'kismet-mag.com' },
        { title: null, host: 'noroadshere.com' },
      ],
      'Curiosity-enhancing picks of the week https://map.simonsarris.com/p/viscerality https://science.nasa.gov/mission/landsat/',
    )).toBe('Curiosity-enhancing picks of the week')
  })

  it('rewrites placeholder HTML titles', () => {
    const html = '<html><head><title>Untitled thing</title></head><body></body></html>'
    expect(replaceHtmlTitle(html, 'metmuseum.org + 3')).toContain('<title>metmuseum.org + 3</title>')
  })
})
