/**
 * Asking the model to rework a skin's stylesheet.
 *
 * The skin's author says what should change; the model is given the current
 * stylesheet and answers with a short list of edits to it. Edits, not a whole
 * new sheet: an answer is a fraction of the size, so it costs a fraction as
 * much, and whatever the author did not ask about is left exactly as it was.
 *
 * What comes back is not trusted. The caller applies the edits and then runs
 * the result through cleanSkinCss, which is what keeps a skin a skin.
 */
import Anthropic from '@anthropic-ai/sdk'
import type { SkinEdit } from './forumSkinCss'

export const SKIN_DRAFT_MODEL = 'claude-opus-5-5'

/** The longest request an author may type. */
export const SKIN_REQUEST_MAX = 2000

/**
 * A ceiling on one answer, thinking included. A normal change uses a small
 * part of it; it is here so that no single request can run up a bill.
 */
const MAX_TOKENS = 16_000

const SYSTEM = `You look after one skin of The Exploders Club, a small private forum. A skin is a single stylesheet laid over the forum's own look, which is called House: a member who picks the skin gets House plus this sheet. The skin's author will ask you for a change, and you make it by editing the sheet. The author is a designer who notices everything; they will look at the result straight away and ask again if it is not right.

How the sheet is used

- It is plain CSS. When it is served, every selector is put under the skin's own scope automatically, so a rule in the sheet always beats the House rule for the same element. Write selectors the way the sheet already does (".forum-board-main"), never with a scope of your own.
- Only style rules, @media, @supports and @keyframes are kept. @import, @font-face, url(...), image-set(...), backslash escapes and rules nested inside rules are taken out before anyone sees the sheet, so do not write them. Gradients, shadows and anything else that needs no file are fine.
- Two typefaces are loaded and no others can be: 'Relative', a neutral sans with weights 400 and 700, and var(--forum-skin-serif), which is Newsreader, a reading serif with variable weight and true italics. Name anything else and the reader's system font is what they get.
- Phones are @media (max-width: 720px). House rearranges the page there itself: the rail becomes a header across the top, and a bar of links (.forum-bar) sits along the bottom. A phone rule in the sheet should adjust that arrangement, not rebuild it.
- The logo and its bomb (.forum-lockup…, .forum-bomb…) and the signed-out gate (.forum-gate…) are off limits. Any rule that names them is taken out, and broad selectors are kept off them. The logo is pale artwork drawn for a near-black page and cannot be redrawn, so the page background stays dark. If the author asks for a light page, say in the summary that the logo rules it out and offer the nearest thing.
- .forum-board-main has 100px of padding above and 500px below. Leave that vertical padding alone: the bomb falls into it.

The page, outermost first

.forum-board — the whole page. It holds the colour variables: --fff-ink (text), --fff-dim and --fff-faint (quieter text), --fff-line (rules), --fff-col (the width of the page column).
  .forum-board-main — a two-column grid: the rail, then the stage.
    aside.forum-rail — the left column.
      the logo (off limits)
      nav.forum-topics — the topics, each a link holding .forum-mark (an emoji), the name and .forum-topic-count
      .forum-rail-nav holding .forum-rail-item links — New Post, Profile, Invites, Members, Settings, Sign out
      .forum-active — the "New for you" and "Last active" lists: .forum-active-label, .forum-active-row, .forum-active-name, .forum-active-time
    div.forum-stage — everything else.
      .forum-page-head — an h1 with the page's name (and .forum-page-count), and .forum-page-new ("+ new post")
      Front page: .forum-panel > table.forum-table
        th — the column heads (.forum-col-replies, .forum-col-views, .forum-col-last, .forum-col-image — the last holds a.forum-row-image, a small square of the thread's latest picture)
        each thread — .forum-discussion-title, .forum-discussion-meta (the topic's .forum-mark and name), .forum-reply-count, .forum-last (.forum-last-name, .forum-last-time)
      A thread: h1.forum-thread-title, .forum-thread-byline, then one article.forum-comment for each post
        article.forum-comment — a grid: aside.forum-comment-author (the avatar, .forum-comment-name, .forum-comment-role), then div.forum-comment-body
          .forum-comment-text.forum-md — the writing itself: p, .forum-md-list, strong, em, a, .forum-mention, .forum-quote, .forum-spoiler, .forum-md-image, .forum-md-gallery
          .forum-post-actions — the time, the reactions (.forum-reactions: .forum-reaction is one emoji with its count, .is-mine when the reader pressed it, .is-unused for one of the few always shown that nobody has pressed; .forum-reaction-more is the face that takes any other emoji), Reply, Edit and # under a post
      Under a post, what its links become: .forum-embeds — .forum-tweet (.forum-tweet-head, .forum-tweet-avatar, .forum-tweet-name, .forum-tweet-handle, .forum-tweet-text, .forum-tweet-photos, .forum-tweet-video, .forum-tweet-quote, .forum-tweet-foot), .forum-link-preview (a card for a page: .forum-link-preview-thumb, .forum-link-preview-title, .forum-link-preview-desc), .forum-embed-youtube-thumb (a video)
      Writing a post: .forum-compose — .forum-compose-title (an input), a textarea, .forum-topic-choose (the topic buttons), .forum-md-btn (B, I, link), .forum-compose-image (Spoiler, Image), .forum-compose-post (the Post button)
      Members: .forum-members, .forum-members-labels, .forum-member (.forum-member-name, .forum-member-about, .forum-member-joined, .forum-member-seen)
      A profile: .forum-banner, .forum-bio (.forum-bio-copy with an h1, .forum-bio-text, .forum-bio-lineage)
      Invites: .forum-invites, .forum-invites-note, .forum-invites-link
      Settings: .forum-settings-page (.olde-settings-pane, .olde-settings-pane-title, .olde-settings-label, .olde-settings-hint, inputs .sand-modal-input, buttons .sand-modal-btn) and .forum-skins, the skin picker

This map is a guide, not a full list. The sheet you are given is the best evidence of which class names exist and what works; when unsure whether a class exists, prefer one the sheet already uses.

House, where the sheet says nothing

Text is 'Relative' at 14px, weight 500, line-height 1.5, in #ededed on #0a0a0a. The page column is min(1040px, 100% - 48px), centred. The rail is 168px wide with a 72px gap to the stage. Buttons and fields are pills (border-radius 999px). Thread titles are 32px bold. An author's column in a thread is 100px.

What to send back

- summary: one or two plain sentences telling the author what changed, in terms of what they will see on the page. If you could not do part of what was asked, say which part and why.
- edits: each one replaces an exact, unbroken piece of the current sheet (find) with new text (replace). Copy find from the sheet character for character, take enough of it to be the only match, and keep it as small as the change allows. To remove something, replace it with an empty string.
- append: new rules to go at the end of the sheet, or an empty string.

Make the change that was asked for and nothing else. Keep the sheet's comments, and the note at its head, as they are unless the change makes one of them untrue. If the request is not about how the forum looks, change nothing and say so in the summary.`

const ANSWER = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'edits', 'append'],
  properties: {
    summary: { type: 'string' },
    edits: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['find', 'replace'],
        properties: { find: { type: 'string' }, replace: { type: 'string' } },
      },
    },
    append: { type: 'string' },
  },
}

export type SkinDraft = {
  summary: string
  edits: SkinEdit[]
  append: string
  /** What the request used, for keeping an eye on what a change costs. */
  usage: { input: number; cached: number; output: number }
}

/** Something went wrong that the author can be told about in a sentence. */
export class SkinDraftError extends Error {
  constructor(message: string, public status = 502) {
    super(message)
  }
}

function readAnswer(text: string) {
  let answer: unknown
  try {
    answer = JSON.parse(text)
  } catch {
    throw new SkinDraftError('The answer came back garbled. Try asking again.')
  }
  const { summary, edits, append } = (answer || {}) as { summary?: unknown; edits?: unknown; append?: unknown }
  if (typeof summary !== 'string' || !Array.isArray(edits)) {
    throw new SkinDraftError('The answer came back garbled. Try asking again.')
  }
  return {
    summary: summary.trim().slice(0, 600),
    edits: edits.filter(
      (edit): edit is SkinEdit =>
        Boolean(edit) && typeof edit.find === 'string' && typeof edit.replace === 'string',
    ),
    append: typeof append === 'string' ? append : '',
  }
}

/** One request to the model: the sheet as it stands, and what should change. */
export async function draftSkinChange(args: {
  apiKey: string
  source: string
  request: string
  signal?: AbortSignal
}): Promise<SkinDraft> {
  const client = new Anthropic({ apiKey: args.apiKey })
  let message: Anthropic.Message
  try {
    message = await client.messages
      .stream(
        {
          model: SKIN_DRAFT_MODEL,
          max_tokens: MAX_TOKENS,
          thinking: { type: 'adaptive' },
          output_config: { effort: 'medium', format: { type: 'json_schema', schema: ANSWER } },
          // The instructions are the same every time, so a run of changes reads them from the cache.
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          messages: [
            {
              role: 'user',
              content: `<sheet>\n${args.source}\n</sheet>\n\n<request>\n${args.request}\n</request>`,
            },
          ],
        },
        { signal: args.signal },
      )
      .finalMessage()
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new SkinDraftError('The club’s key for the model was refused. Tell @pieratt.', 502)
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new SkinDraftError('The model is busy. Try again in a minute.', 503)
    }
    if (error instanceof Anthropic.APIError) {
      console.error('skin draft failed', error.status, error.message)
      throw new SkinDraftError('The model could not be reached. Try again in a minute.', 502)
    }
    throw error
  }

  if (message.stop_reason === 'refusal') {
    throw new SkinDraftError('The model would not take that request. Try wording it differently.', 422)
  }
  if (message.stop_reason === 'max_tokens') {
    throw new SkinDraftError('That was too much to change at once. Ask for it in smaller pieces.', 422)
  }
  const text = message.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map(block => block.text)
    .join('')
  return {
    ...readAnswer(text),
    usage: {
      input: message.usage.input_tokens + (message.usage.cache_creation_input_tokens || 0),
      cached: message.usage.cache_read_input_tokens || 0,
      output: message.usage.output_tokens,
    },
  }
}
