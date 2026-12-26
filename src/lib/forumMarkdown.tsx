import React from 'react'
import Link from 'next/link'
import { FORUM_SPOILER, hideForumSpoilers } from './forumRows'
import { ForumSpoiler } from './forumSpoiler'

/**
 * Small safe markdown for forum bodies: paragraphs, line breaks,
 * **bold**, *italic*, [links](url), ![images](url), "- " lists,
 * @name, which leads to that member's page when there is such a member,
 * and ||spoilers||, which stay under a black box until the reader presses it.
 */
function cleanForumMarkdown(text: string) {
  return text
    .replace(/!\[[^\]]*\]\(\s*\)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Members who may be named in a post: the name as typed, lower case, to the address of their page. */
export type ForumMembers = ReadonlyMap<string, string>

export function ForumMarkdown({ text, members }: { text: string; members?: ForumMembers }) {
  return <div className="forum-md">{renderBlocks(forumBlocks(cleanForumMarkdown(text)), members)}</div>
}

/** A line with nothing drawn but its spoilers: a thread's title, where the rest is plain words. */
export function ForumSpoilerLine({ text }: { text: string }) {
  return <>{splitSpoilers(text, (plain) => [plain])}</>
}

function picture(image: Picture, key: number) {
  // eslint-disable-next-line @next/next/no-img-element
  const drawn = <img key={key} className="forum-md-image" src={image.src} alt={image.alt} />
  return image.spoiler ? <ForumSpoiler key={key} kind="image">{drawn}</ForumSpoiler> : drawn
}

function renderBlocks(blocks: Block[], members?: ForumMembers): React.ReactNode {
  return (
    <>
      {blocks.map((block, index) => {
        if (block.type === 'spoiler') {
          return (
            <ForumSpoiler key={index} kind="block">
              {renderBlocks(block.blocks, members)}
            </ForumSpoiler>
          )
        }
        if (block.type === 'list') {
          return (
            <ul key={index} className="forum-md-list">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{renderInline(item, members)}</li>
              ))}
            </ul>
          )
        }
        if (block.type === 'gallery') {
          return (
            <div
              key={index}
              className={block.images.length === 2 ? 'forum-md-gallery is-pair' : 'forum-md-gallery'}
            >
              {block.images.map(picture)}
            </div>
          )
        }
        if (block.type === 'image') return picture(block, index)
        return (
          <p key={index} className="forum-md-p">
            {block.lines.map((line, lineIndex) => (
              <React.Fragment key={lineIndex}>
                {lineIndex > 0 && <br />}
                {DASH_RULE.test(line.trim())
                  ? <span className="forum-md-rule">{line.trim()}</span>
                  : renderInline(line, members)}
              </React.Fragment>
            ))}
          </p>
        )
      })}
    </>
  )
}

/** A picture, and whether its author put it under a spoiler. */
type Picture = { alt: string; src: string; spoiler?: boolean }

type Block =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'list'; items: string[] }
  | ({ type: 'image' } & Picture)
  | { type: 'gallery'; images: Picture[] }
  | { type: 'spoiler'; blocks: Block[] }

const LIST_ITEM = /^\s*[-*•]\s+/
/** A line drawn out of dashes to divide a post. It is cut to the column, never wrapped. */
const DASH_RULE = /^[-–—─━_=]{5,}$/
const LONE_IMAGE = /^!\[([^\]]*)\]\((https?:[^)\s]+)\)$/
/** A picture on its own line with spoiler marks round it: the picture is hidden, at its own size. */
const LONE_SPOILER_IMAGE = /^\|\|!\[([^\]]*)\]\((https?:[^)\s]+)\)\|\|$/

/**
 * The whole post as blocks. A spoiler that runs over more than one line is a
 * block of its own with the hidden paragraphs inside it; one that sits within
 * a line is left there, and drawn when the line is.
 */
export function forumBlocks(text: string): Block[] {
  const out: Block[] = []
  let last = 0
  for (const match of text.matchAll(new RegExp(FORUM_SPOILER, 'g'))) {
    if (!match[1].includes('\n')) continue
    out.push(...gatherGalleries(splitBlocks(text.slice(last, match.index))))
    out.push({ type: 'spoiler', blocks: gatherGalleries(splitBlocks(match[1])) })
    last = match.index + match[0].length
  }
  out.push(...gatherGalleries(splitBlocks(text.slice(last))))
  return out
}

/**
 * Read the body a line at a time. A "- " line is a list item wherever it sits:
 * straight under a sentence, or with blank lines between the items.
 */
export function splitBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  let list: string[] | null = null

  const closeParagraph = () => {
    if (!paragraph.length) return
    // Pictures and nothing else, one to a line: each is a picture in its own right.
    const images = paragraph.map(line => {
      const shown = line.trim().match(LONE_IMAGE)
      if (shown) return { alt: shown[1] || '', src: shown[2] }
      const hidden = line.trim().match(LONE_SPOILER_IMAGE)
      return hidden ? { alt: hidden[1] || '', src: hidden[2], spoiler: true } : null
    })
    if (images.every(Boolean)) {
      for (const image of images) {
        if (image) blocks.push({ type: 'image', ...image })
      }
    } else {
      blocks.push({ type: 'paragraph', lines: paragraph })
    }
    paragraph = []
  }
  const closeList = () => {
    if (list) blocks.push({ type: 'list', items: list })
    list = null
  }

  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) {
      // A blank line ends a paragraph. A list stays open across it.
      closeParagraph()
      continue
    }
    if (LIST_ITEM.test(line)) {
      closeParagraph()
      list = list || []
      list.push(line.replace(LIST_ITEM, ''))
      continue
    }
    closeList()
    paragraph.push(line)
  }
  closeParagraph()
  closeList()
  return blocks
}

/**
 * Pictures posted one after another are shown together, side by side, instead
 * of each taking the full column and stacking into a tower. One alone is left as it is.
 */
export function gatherGalleries(blocks: Block[]): Block[] {
  const out: Block[] = []
  let run: Picture[] = []
  const closeRun = () => {
    if (run.length === 1) out.push({ type: 'image', ...run[0] })
    else if (run.length > 1) out.push({ type: 'gallery', images: run })
    run = []
  }
  for (const block of blocks) {
    if (block.type === 'image') {
      run.push({ alt: block.alt, src: block.src, ...(block.spoiler ? { spoiler: true } : {}) })
      continue
    }
    closeRun()
    out.push(block)
  }
  closeRun()
  return out
}

/**
 * An address typed straight into a post: anything with a scheme, anything
 * starting www., or a plain name ending in a common domain.
 */
const BARE_URL =
  '(?:https?:\\/\\/|www\\.)[^\\s<]+'
  + '|(?<![\\w@.\\/-])(?:[a-z0-9-]+\\.)+(?:com|org|net|io|co|app|dev|club|xyz|ai|fm|tv|me|us|uk|ca|de|fr|design|studio|art|land|gg|so|cc|edu|gov|info)(?:\\/[^\\s<]*)?(?![\\w-])'

/**
 * A member named in a post. Names are letters, numbers, dashes and underscores,
 * two to 24 long. An email address, or an @ in the middle of a word, is not one.
 */
const MENTION = '(?<![\\w@.\\/-])@([a-z0-9][a-z0-9_-]{1,23})(?![\\w-])'

/** Every name a post calls out with an @, lower case, each once. Not all of them are members. */
export function forumMentionNames(text: string): string[] {
  const names = new Set<string>()
  for (const match of text.matchAll(new RegExp(MENTION, 'gi'))) names.add(match[1].toLowerCase())
  return Array.from(names)
}

/**
 * Cut a line at its spoilers and draw each stretch with `draw`: the open ones
 * as they are, the hidden ones under a box. Spoilers are found before any other
 * mark, so nothing else on the line can leave one lying open.
 */
function splitSpoilers(
  input: string,
  draw: (text: string, keys: string) => React.ReactNode[],
): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  let last = 0
  let count = 0
  for (const match of input.matchAll(new RegExp(FORUM_SPOILER, 'g'))) {
    if (match.index > last) nodes.push(...draw(input.slice(last, match.index), `t${count}`))
    nodes.push(
      <ForumSpoiler key={`s${count}`} kind="text">
        {draw(match[1], `h${count}`)}
      </ForumSpoiler>,
    )
    last = match.index + match[0].length
    count += 1
  }
  if (last < input.length) nodes.push(...draw(input.slice(last), `t${count}`))
  return nodes
}

function renderInline(input: string, members?: ForumMembers): React.ReactNode[] {
  return splitSpoilers(input, (text, keys) => renderMarks(text, keys, members))
}

function renderMarks(input: string, keys: string, members?: ForumMembers): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  const pattern = new RegExp(
    '(!\\[([^\\]]*)\\]\\((https?:[^)\\s]+)\\))'
    + '|(\\[([^\\]]+)\\]\\((https?:[^)\\s]+)\\))'
    + '|(\\*\\*([^*]+)\\*\\*)'
    + '|(\\*([^*]+)\\*)'
    + `|(${BARE_URL})`
    + `|(${MENTION})`,
    'gi',
  )
  let last = 0
  let match: RegExpExecArray | null
  let count = 0
  const key = () => `${keys}-${count++}`
  while ((match = pattern.exec(input))) {
    if (match.index > last) nodes.push(input.slice(last, match.index))
    if (match[1]) {
      nodes.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img key={key()} className="forum-md-image is-inline" src={match[3]} alt={match[2] || ''} />,
      )
    } else if (match[4]) {
      nodes.push(
        <a key={key()} href={match[6]} rel="noreferrer" target="_blank">
          {match[5]}
        </a>,
      )
    } else if (match[7]) {
      nodes.push(<strong key={key()}>{match[8]}</strong>)
    } else if (match[9]) {
      nodes.push(<em key={key()}>{match[10]}</em>)
    } else if (match[11]) {
      // The address itself is the link text: no title, no preview.
      const shown = match[11].replace(/[).,;:!?'"]+$/, '')
      nodes.push(
        <a key={key()} href={/^https?:/i.test(shown) ? shown : `https://${shown}`} rel="noreferrer" target="_blank">
          {shown}
        </a>,
      )
      last = match.index + shown.length
      pattern.lastIndex = last
      continue
    } else if (match[12]) {
      // "@mentions are neat" names nobody: only a real member's name becomes a link.
      const slug = members?.get(match[13].toLowerCase())
      nodes.push(slug
        ? (
          <Link key={key()} className="forum-mention" href={`/forum/u/${slug}`}>
            @{match[13]}
          </Link>
        )
        : match[0])
    }
    last = match.index + match[0].length
  }
  if (last < input.length) nodes.push(input.slice(last))
  return nodes
}

/** Drop the title line from a body that still carries it. */
export function forumBodyWithoutTitle(text: string, title: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const first = (lines[0] || '').trim()
  // A title with something hidden in it is shown with that covered: it is still the title line.
  if (first && (first === title.trim() || hideForumSpoilers(first) === title.trim())) {
    return lines.slice(1).join('\n').replace(/^\n+/, '')
  }
  return text
}
