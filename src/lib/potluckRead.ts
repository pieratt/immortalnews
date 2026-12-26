import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { potluckItemKey, potluckRecipeKey, type PotluckItem, type PotluckKind } from '@/lib/potluckShared'

/**
 * The part of Potluck that reads: given the posts of a thread, say what
 * each one brings (books, recipes), then dress each thing for its card.
 *
 * People answer loosely ("anything by Le Guin", a photo of a stack, a
 * bowl with no words), so a model does the reading. Books get their
 * cover and an id from Open Library, so the same book named twice lands
 * on one card. Recipes keep a card each, and the photo that came with
 * them.
 */

/** The reader. `POTLUCK_MODEL` overrides it, to try another. */
const MODEL = process.env.POTLUCK_MODEL || 'claude-haiku-5-5'

/** A post as the reader is shown it. */
export type ReadablePost = {
  postId: string
  handle: string
  name: string
  text: string
  media: { url: string; alt: string }[]
  replyToId: string | null
  /** Written by the person who started the thread. */
  asker: boolean
  /** Report on this one. The rest are only there to be followed. */
  read: boolean
}

/** One thing the model found in a post, the same shape for every kind. */
export type FoundThing = { title: string; creator: string; quote: string; photo: number }

const THREAD = `The thread arrives as a list of posts. Each has an id, its author, the id of the post it answers, and its text. Some have pictures attached, shown right after the post and numbered from 1. The first post is the asker's.

Posts marked READ are the ones to report on. The others are there so you can follow what a reply is answering.`

const QUOTE_RULE = 'Copy it character for character, with the same case and spelling, because it is found in the text and highlighted.'

type Reader = {
  system: string
  /** The name of the list in the answer, and the fields of each thing in it. */
  list: string
  fields: Record<string, unknown>
  /** The last words of the request. */
  ask: string
  /** The model's thing in the common shape. */
  found: (raw: Record<string, unknown>) => FoundThing
}

const READERS: Record<PotluckKind, Reader> = {
  books: {
    system: `You read a thread on X in which someone asked for books, or talked about their favorites, and you list the books each post puts forward.

${THREAD} A photo of a cover or of a stack of books names those books as surely as words do.

For each READ post, list the books it recommends, names as a favorite, or otherwise adds to the list. When someone other than the asker names a book in reply, take it as a recommendation unless they say otherwise. Leave out a book that a post only mentions in passing, argues against, or says it has not read. In the asker's own posts, count the books they hold up as favorites or say they loved, and leave out ones they say they are stuck on, gave up on, or are only asking about.

For each book give:
- title: the book's published title, properly capitalized, even where the post misspells or shortens it.
- author: the author's name as it appears on the book. Supply it from what you know when the post leaves it out. Use an empty string when you cannot tell which book is meant.
- quote: the exact run of characters in the post's text that points at this book. Usually that is the title as the person typed it; when the book is only in a picture, it is the phrase that points at the picture, such as "these two". ${QUOTE_RULE} Use an empty string when nothing in the text points at the book.

A series or an author named with no particular book is not a book: leave it out. A READ post that puts no book forward gets an empty list. Every READ post appears exactly once.`,
    list: 'books',
    fields: {
      title: { type: 'string' },
      author: { type: 'string' },
      quote: { type: 'string' },
    },
    ask: 'List the books each READ post puts forward.',
    found: raw => ({ title: String(raw.title ?? ''), creator: String(raw.author ?? ''), quote: String(raw.quote ?? ''), photo: 0 }),
  },
  oatmeal: {
    system: `You read a thread on X in which someone asked how people make their oatmeal, or shared how they make theirs, and you list the recipes each post brings.

${THREAD} A photo of a bowl can show what went into it.

For each READ post, list each way of making oatmeal that it shares as the writer's own or recommends. Porridge, overnight oats, baked oats and savory oats all count. A recipe can be a full method or only a pairing of oats and toppings ("steel cut, brown butter, flaky salt"). Leave out a recipe a post only mentions in passing, argues against, or asks about. In the asker's own posts, count the recipes they say they make or love.

For each recipe give:
- name: a short name for the dish in title case, at most six words. Use the person's own name for it when they give one. Otherwise name it for what sets it apart, such as "Brown Butter Steel-Cut Oats" or "Peanut Butter Banana Overnight Oats".
- ingredients: the main ingredients and toppings, in the order the post gives them, each a few lowercase words, at most eight. Say what kind of oats when the post does.
- quote: the exact run of characters in the post's text that gives this recipe, usually the list of what goes in it. ${QUOTE_RULE} Keep it to one sentence or one list. Use an empty string when the recipe is only in a picture.
- photo: the number of the picture attached to this post that shows this dish, or 0 when none does.

A READ post that brings no recipe gets an empty list. Every READ post appears exactly once.`,
    list: 'recipes',
    fields: {
      name: { type: 'string' },
      ingredients: { type: 'array', items: { type: 'string' } },
      quote: { type: 'string' },
      photo: { type: 'integer' },
    },
    ask: 'List the recipes each READ post brings.',
    found: raw => ({
      title: String(raw.name ?? ''),
      creator: (Array.isArray(raw.ingredients) ? raw.ingredients : []).map(String).filter(Boolean).slice(0, 8).join(' · '),
      quote: String(raw.quote ?? ''),
      photo: Number.isInteger(raw.photo) ? Number(raw.photo) : 0,
    }),
  },
}

function schemaFor(reader: Reader) {
  return {
    type: 'object',
    properties: {
      posts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            post_id: { type: 'string' },
            [reader.list]: {
              type: 'array',
              items: {
                type: 'object',
                properties: reader.fields,
                required: Object.keys(reader.fields),
                additionalProperties: false,
              },
            },
          },
          required: ['post_id', reader.list],
          additionalProperties: false,
        },
      },
    },
    required: ['posts'],
    additionalProperties: false,
  }
}

let client: Anthropic | null = null

/** The thread as the model is handed it: each post as text, its pictures after it, numbered. */
function threadContent(posts: ReadablePost[], ask: string) {
  const content: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; source: { type: 'url'; url: string } }
  > = []
  for (const post of posts) {
    const head = [
      `id: ${post.postId}`,
      `author: ${post.name} (@${post.handle})${post.asker ? ', the asker' : ''}`,
      post.replyToId ? `answers: ${post.replyToId}` : 'the first post',
      post.read ? 'READ' : 'context only',
    ].join(' | ')
    const alts = post.media.map(one => one.alt).filter(Boolean)
    content.push({
      type: 'text',
      text: `<post>\n${head}\n<text>\n${post.text}\n</text>${alts.length ? `\n<picture_descriptions>\n${alts.join('\n')}\n</picture_descriptions>` : ''}\n</post>`,
    })
    // Pictures on posts that are only context are not worth the reading.
    if (post.read) {
      post.media.slice(0, 4).forEach((one, at) => {
        content.push({ type: 'text', text: `picture ${at + 1} of post ${post.postId}:` })
        content.push({ type: 'image', source: { type: 'url', url: one.url } })
      })
    }
  }
  content.push({ type: 'text', text: ask })
  return content
}

/**
 * Ask the model what each post marked `read` brings. Returns the things
 * by post id. Throws when the model could not answer, so the posts stay
 * unread and are tried again.
 */
export async function readThread(kind: PotluckKind, posts: ReadablePost[]): Promise<Map<string, FoundThing[]>> {
  const reader = READERS[kind]
  client ??= new Anthropic()
  // Haiku has no server-side fallback; the larger models do, and use it if they decline a thread.
  const fallback = MODEL.startsWith('claude-haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    ...fallback,
    system: reader.system,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schemaFor(reader) } },
    messages: [{ role: 'user', content: threadContent(posts, reader.ask) }],
    // `fallbacks` and `output_config` are newer than the installed SDK's types.
  } as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming)

  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') {
    throw new Error(`reading stopped: ${response.stop_reason}`)
  }
  const text = response.content.flatMap(block => (block.type === 'text' ? [block.text] : [])).join('')
  const parsed = JSON.parse(text) as { posts: ({ post_id: string } & Record<string, unknown>)[] }

  const wanted = new Set(posts.filter(post => post.read).map(post => post.postId))
  const found = new Map<string, FoundThing[]>()
  for (const post of parsed.posts) {
    if (!wanted.has(post.post_id)) continue
    const raw = Array.isArray(post[reader.list]) ? post[reader.list] as Record<string, unknown>[] : []
    found.set(post.post_id, raw.map(reader.found).filter(thing => thing.title.trim()))
  }
  return found
}

type OpenLibraryDoc = {
  key?: string
  title?: string
  author_name?: string[]
  author_alternative_name?: string[]
  cover_i?: number
}

const looked = new Map<string, Promise<Pick<PotluckItem, 'key' | 'cover' | 'link'>>>()

async function searchOpenLibrary(params: Record<string, string>): Promise<OpenLibraryDoc[]> {
  const query = new URLSearchParams({ ...params, limit: '5', fields: 'key,title,author_name,author_alternative_name,cover_i' })
  const response = await fetch(`https://openlibrary.org/search.json?${query}`, {
    signal: AbortSignal.timeout(7000),
    headers: { 'User-Agent': 'wvrld-potluck-covers' },
  }).catch(() => null)
  if (!response?.ok) return []
  const data = await response.json().catch(() => null) as { docs?: OpenLibraryDoc[] } | null
  return data?.docs ?? []
}

function plainWords(text: string) {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

/**
 * A book's id, cover and page at Open Library. A book it does not know
 * keeps a key made from its own title and author, and has no cover.
 */
async function lookUpBook(title: string, author: string): Promise<Pick<PotluckItem, 'key' | 'cover' | 'link'>> {
  const unknown = { key: potluckItemKey(title, author), cover: null, link: null }
  // A title alone is shared by too many books to pick one by.
  if (!author) return unknown

  let docs = await searchOpenLibrary({ title, author })
  // A subtitle after a colon often spoils the match.
  if (!docs.length && title.includes(':')) docs = await searchOpenLibrary({ title: title.split(':')[0].trim(), author })
  if (!docs.length) {
    // A book filed under its first language, or its author under another spelling.
    // The loose search finds those, and other books besides: keep only the author's.
    const last = plainWords(author).split(' ').pop() || ''
    const loose = await searchOpenLibrary({ q: `${title} ${author}` })
    docs = loose.filter(doc =>
      plainWords(doc.title || '') === plainWords(title)
      || [...(doc.author_name ?? []), ...(doc.author_alternative_name ?? [])]
        .some(name => plainWords(name).split(' ').includes(last)),
    ).slice(0, 1)
  }
  const doc = docs.find(one => typeof one.cover_i === 'number') ?? docs[0]
  if (!doc?.key) return unknown
  return {
    key: `ol:${doc.key.replace(/^\/works\//, '')}`,
    cover: typeof doc.cover_i === 'number' ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null,
    link: `https://openlibrary.org${doc.key}`,
  }
}

/** Books as stored: covers looked up a few at a time. */
async function bookItems(books: FoundThing[]): Promise<PotluckItem[]> {
  const items: PotluckItem[] = new Array(books.length)
  let next = 0
  const work = async () => {
    while (next < books.length) {
      const at = next++
      const book = books[at]
      const title = book.title.trim()
      const creator = book.creator.trim()
      const memo = `${title}\n${creator}`.toLowerCase()
      if (!looked.has(memo)) looked.set(memo, lookUpBook(title, creator))
      const facts = await looked.get(memo)!
      // A miss that was only a failed request is not worth remembering.
      if (!facts.link) looked.delete(memo)
      items[at] = { ...facts, title, creator, quote: book.quote.trim() }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, books.length) }, work))
  return items
}

/** The stored form of what was found in one post. */
export async function potluckItemsFor(kind: PotluckKind, found: FoundThing[], post: Pick<ReadablePost, 'postId' | 'media'>): Promise<PotluckItem[]> {
  if (kind === 'books') return bookItems(found)
  return found.map((recipe, at) => ({
    key: potluckRecipeKey(post.postId, at),
    title: recipe.title.trim(),
    creator: recipe.creator.trim(),
    // The photo that shows this dish, when the post came with one.
    cover: (recipe.photo > 0 && post.media[recipe.photo - 1]?.url) || null,
    link: null,
    quote: recipe.quote.trim(),
  }))
}
