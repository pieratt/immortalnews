import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ForumMarkdown, gatherGalleries } from './forumMarkdown'
/** @jest-environment node */

import { forumBlocks, forumBodyWithoutTitle, forumMentionNames, splitBlocks } from './forumMarkdown'
import { parsePrompt } from './parsePrompt'

describe('forum body formatting', () => {
  it('keeps newlines when parsing a post', () => {
    const parsed = parsePrompt('Title line\n\n- one\n- two')
    expect(parsed.comment).toBe('Title line\n\n- one\n- two')
  })

  it('strips the title line from the body', () => {
    expect(forumBodyWithoutTitle('Title line\n\nBody copy', 'Title line')).toBe('Body copy')
  })

  it('keeps an uploaded image in the comment and out of the link list', () => {
    const parsed = parsePrompt('A note\n\n![image](https://res.cloudinary.com/demo/image/upload/pic.jpg)')
    expect(parsed.urls).toEqual([])
    expect(parsed.comment).toBe('A note\n\n![image](https://res.cloudinary.com/demo/image/upload/pic.jpg)')
  })

  it('drops an empty image token left behind by an older upload', () => {
    const parsed = parsePrompt('A note. ![image]()')
    expect(parsed.comment).toBe('A note.')
  })

  it('reads a list that starts straight under a sentence', () => {
    expect(splitBlocks('Club Rules:\n- one\n- **two**\n\nAfter')).toEqual([
      { type: 'paragraph', lines: ['Club Rules:'] },
      { type: 'list', items: ['one', '**two**'] },
      { type: 'paragraph', lines: ['After'] },
    ])
  })

  it('keeps one list when blank lines sit between the items', () => {
    expect(splitBlocks('- one\n\n- two\n\n- three')).toEqual([
      { type: 'list', items: ['one', 'two', 'three'] },
    ])
  })

  it('leaves bold and italic stars at the start of a line alone', () => {
    expect(splitBlocks('**Bold** start\n*italic* start')).toEqual([
      { type: 'paragraph', lines: ['**Bold** start', '*italic* start'] },
    ])
  })

  it('gathers pictures posted one after another into one gallery, and leaves a lone one alone', () => {
    const a = '![image](https://example.com/a.jpg)'
    const b = '![image](https://example.com/b.jpg)'
    const c = '![image](https://example.com/c.jpg)'
    expect(gatherGalleries(splitBlocks(`A note\n\n${a}\n\n${b}\n${c}\n\nAfter\n\n${a}`))).toEqual([
      { type: 'paragraph', lines: ['A note'] },
      { type: 'gallery', images: ['a', 'b', 'c'].map(n => ({ alt: 'image', src: `https://example.com/${n}.jpg` })) },
      { type: 'paragraph', lines: ['After'] },
      { type: 'image', alt: 'image', src: 'https://example.com/a.jpg' },
    ])
  })

  it('still lifts a picture on its own line into an image block', () => {
    expect(splitBlocks('A note\n\n![image](https://example.com/a.jpg)')).toEqual([
      { type: 'paragraph', lines: ['A note'] },
      { type: 'image', alt: 'image', src: 'https://example.com/a.jpg' },
    ])
  })
})

describe('ForumMarkdown links', () => {
  const html = (text: string) => renderToStaticMarkup(createElement(ForumMarkdown, { text }))

  it('turns a typed address into a plain link that opens in a new tab', () => {
    const out = html('see https://symboltheory.com/a?b=1, and thisisasymbol.com. Also www.example.org/x')
    expect(out).toContain('<a href="https://symboltheory.com/a?b=1" rel="noreferrer" target="_blank">https://symboltheory.com/a?b=1</a>,')
    expect(out).toContain('<a href="https://thisisasymbol.com" rel="noreferrer" target="_blank">thisisasymbol.com</a>.')
    expect(out).toContain('<a href="https://www.example.org/x" rel="noreferrer" target="_blank">www.example.org/x</a>')
  })

  it('leaves ordinary words, emails and written links alone', () => {
    const out = html('etc.welcome me@example.com [site](https://example.com) **bold** *it*')
    expect(out).not.toContain('href="https://etc')
    expect(out).not.toContain('href="https://example.com" rel="noreferrer" target="_blank">example.com')
    expect(out).toContain('<a href="https://example.com" rel="noreferrer" target="_blank">site</a>')
    expect(out).toContain('<strong>bold</strong> <em>it</em>')
  })

  it('links a named member to their page, and leaves other @words as written', () => {
    const members = new Map([['eric_wvgg', 'eric_wvgg'], ['pieratt', 'pieratt'], ['a-b', 'a-b']])
    const out = renderToStaticMarkup(createElement(ForumMarkdown, {
      text: '"@mentions link to profiles" - @eric_wvgg\n\n- thanks @Pieratt, and (@a-b).',
      members,
    }))
    expect(out).toContain('<a class="forum-mention" href="/forum/u/eric_wvgg">@eric_wvgg</a>')
    expect(out).toContain('<a class="forum-mention" href="/forum/u/pieratt">@Pieratt</a>,')
    expect(out).toContain('(<a class="forum-mention" href="/forum/u/a-b">@a-b</a>).')
    expect(out).toContain('&quot;@mentions link to profiles&quot;')
    expect(html('hello @pieratt')).not.toContain('forum-mention')
  })

  it('lists the names a post calls out, for looking them up', () => {
    expect(forumMentionNames('hi @Eric_wvgg and @eric_wvgg, cc @x-y. me@example.com https://x.com/@handle @'))
      .toEqual(['eric_wvgg', 'x-y'])
  })

  it('does not take an email, a lone @ or a mid-word @ for a member', () => {
    const members = new Map([['example', 'example'], ['b', 'b'], ['handle', 'handle'], ['you', 'you']])
    const out = renderToStaticMarkup(createElement(ForumMarkdown, {
      text: 'me@example.com, 5 @ 3, a@b, @ you, https://x.com/@handle and @x',
      members,
    }))
    expect(out).not.toContain('forum-mention')
  })
})

describe('ForumMarkdown spoilers', () => {
  const html = (text: string) => renderToStaticMarkup(createElement(ForumMarkdown, { text }))

  it('puts ||words|| in a line under a box, with the rest of the line left open', () => {
    const out = html('He is ||the **butler** all along|| I think')
    expect(out).toContain('He is <span class="forum-spoiler is-text" role="button"')
    expect(out).toContain('<span class="forum-spoiler-body" aria-hidden="true">the <strong>butler</strong> all along</span>')
    expect(out).toContain('</span> I think')
  })

  it('finds a spoiler before any other mark, so bold round one cannot leave it open', () => {
    const out = html('**bold ||secret||**')
    expect(out).toContain('aria-hidden="true">secret</span>')
    expect(out).not.toContain('||')
  })

  it('leaves two bars written in a sentence or in code alone', () => {
    const out = html('use a || b, or c || d')
    expect(out).not.toContain('forum-spoiler')
    expect(out).toContain('a || b, or c || d')
  })

  it('hides a picture on its own line, and keeps it in the gallery it was posted in', () => {
    expect(splitBlocks('||![image](https://a.test/1.png)||')).toEqual([
      { type: 'image', alt: 'image', src: 'https://a.test/1.png', spoiler: true },
    ])
    const blocks = forumBlocks('![image](https://a.test/1.png)\n\n||![image](https://a.test/2.png)||')
    expect(blocks).toEqual([
      {
        type: 'gallery',
        images: [
          { alt: 'image', src: 'https://a.test/1.png' },
          { alt: 'image', src: 'https://a.test/2.png', spoiler: true },
        ],
      },
    ])
    const out = html('||![image](https://a.test/1.png)||')
    expect(out).toContain('<span class="forum-spoiler is-image" role="button"')
    expect(out).toContain('<span class="forum-spoiler-label" aria-hidden="true">Spoiler</span>')
  })

  it('covers whole paragraphs when the marks run over several lines', () => {
    const blocks = forumBlocks('Before\n\n||First hidden\n\nSecond hidden||\n\nAfter')
    expect(blocks.map(block => block.type)).toEqual(['paragraph', 'spoiler', 'paragraph'])
    const out = html('Before\n\n||First hidden\n\nSecond hidden||\n\nAfter')
    expect(out).toContain('<div class="forum-spoiler is-block" role="button"')
    expect(out).toContain('<p class="forum-md-p">Second hidden</p>')
  })

  it('still takes a title with something hidden in it off the top of the body', () => {
    expect(forumBodyWithoutTitle('The ending ||he dies||\n\nThoughts?', 'The ending [spoiler]')).toBe('Thoughts?')
  })
})
