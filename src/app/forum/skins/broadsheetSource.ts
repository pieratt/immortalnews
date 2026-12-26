/**
 * Broadsheet as it was first built: the stylesheet every later version of the
 * skin starts from, and the one members get while nothing newer has been
 * published from the workshop.
 *
 * It is written as plain CSS against the forum's own class names. The scope
 * that keeps it to members wearing the skin is added when it is built:
 * broadsheet.css is made from this by scripts/build-forum-skins.ts, and a test
 * fails if the two have drifted apart. Change it here, then run
 *
 *   npx tsx scripts/build-forum-skins.ts
 */
export const BROADSHEET_SOURCE = `/*
 * Broadsheet — a skin by @whereskap.
 *
 * Every rule is under the skin's own scope, so none of this exists for a
 * member who has not picked it. The lockup, the bomb and everything they do
 * are left exactly as built: nothing here names them.
 *
 * THE BRIEF IT WAS MADE FROM, as @whereskap wrote it:
 *
 *   Interface & Typographic Direction
 *
 *   Design the interface for a private message board composed of exceptionally
 *   accomplished graphic designers, typographers, and creative practitioners.
 *   The visual language should reflect the sensibilities of its audience:
 *   discerning, understated, precise, and editorially sophisticated.
 *
 *   The interface should sit somewhere between a contemporary, high-end
 *   newspaper and a beautifully engineered software product. It should feel
 *   quietly exclusive without explicitly communicating luxury or exclusivity.
 *
 *   Typography. Typography is the primary design material. Establish a
 *   restrained, highly systematic typographic hierarchy with as few font
 *   sizes, weights, and styles as possible.
 *   - Use a refined, neutral sans serif for interface elements, navigation,
 *     controls, labels, and metadata.
 *   - Introduce an elegant editorial serif selectively for long-form writing,
 *     prominent discussions, and editorial content.
 *   - Limit the typographic system to two typefaces, three or four font
 *     sizes, and two primary weights wherever possible.
 *   - Prioritize legibility, optical alignment, considered tracking, and
 *     generous line heights.
 *   - Establish hierarchy through placement, spacing, and proportion rather
 *     than excessive variation in size, weight, or color.
 *   - Avoid unnecessarily oversized headings, excessively small metadata, and
 *     decorative typography.
 *
 *   Layout & Spatial System. The interface should feel exceptionally
 *   spacious, composed, and breathable. Negative space should be treated as
 *   an intentional structural element.
 *   - Utilize 100% of the browser viewport, avoiding an unnecessarily
 *     constrained outer container.
 *   - Establish a fluid, responsive grid with consistent margins, gutters,
 *     and alignment.
 *   - Constrain individual reading columns where necessary to maintain
 *     comfortable line lengths.
 *   - Use generous padding and vertical rhythm without sacrificing
 *     information density.
 *   - Maintain spatial and typographic consistency across every page,
 *     component, and interaction.
 *
 *   Responsive Behavior. Design the interface as an inherently fluid system
 *   rather than a desktop composition adapted for smaller screens. Layouts
 *   should reorganize naturally across viewport sizes. On mobile devices and
 *   compressed browser windows, the interface should feel equally
 *   intentional, native, and complete. Preserve the same visual language,
 *   typographic proportions, and spatial logic across devices.
 *
 *   Visual Language. The aesthetic should be minimalist, editorial,
 *   technical, and quietly chic.
 *   - Predominantly monochromatic, with a restrained use of color where
 *     functionally necessary.
 *   - Fine rules, subtle dividers, and precise structural alignment.
 *   - Minimal ornamentation, iconography, and visual noise.
 *   - Avoid gratuitous cards, rounded containers, shadows, gradients, badges,
 *     and decorative treatments.
 *   - Favor open compositions over heavily compartmentalized interfaces.
 *   - Make interactive elements immediately recognizable without drawing
 *     unnecessary attention to them.
 *
 *   Design Principles. The interface should communicate sophistication
 *   through restraint, not embellishment. Every detail should feel
 *   deliberate, but nothing should feel overworked. Favor uniformity over
 *   variety, rhythm over ornament, clarity over expression, and precision
 *   over novelty. Establish a coherent set of design tokens and apply them
 *   rigorously throughout the entire experience.
 *
 *   The result should feel timeless, intelligent, and contemporary —
 *   combining the editorial sensibility of an independent design
 *   publication, the typographic discipline of Swiss modernism, and the
 *   functional precision of a well-engineered digital instrument.
 *
 *   Design for people who notice everything, but prefer to see very little.
 */

/* ------------------------------------------------------------------ tokens
 * Two typefaces: the club's own sans for the instrument, a serif for reading.
 * Four sizes. Two weights of each face. Two tones of one ink, and one rule.
 */
.forum-board {
  --bs-sans: 'Relative', sans-serif;
  --bs-serif: var(--forum-skin-serif), 'Iowan Old Style', 'Palatino Linotype', Georgia, serif;
  --bs-s: 13px; /* labels and metadata */
  --bs-m: 15px; /* the interface */
  --bs-l: 19px; /* reading, and a discussion's name in a list */
  --bs-xl: 30px; /* the title of the page you are on */
  --bs-ink: #ededed;
  --bs-dim: rgba(237, 237, 237, 0.6);
  --bs-rule: rgba(237, 237, 237, 0.16);
  --bs-margin: clamp(20px, 4vw, 64px);
  --bs-gutter: clamp(24px, 3.2vw, 56px);
  --bs-measure: 580px; /* about 68 characters of the reading size */
  --fff-ink: var(--bs-ink);
  --fff-dim: var(--bs-dim);
  --fff-faint: var(--bs-dim);
  --fff-line: var(--bs-rule);
  --fff-col: calc(100% - 2 * var(--bs-margin));
  font-family: var(--bs-sans);
  font-size: var(--bs-m);
  line-height: 1.45;
  font-kerning: normal;
  text-rendering: optimizeLegibility;
}

/* ------------------------------------------------------------------ the grid
 * The whole window, in twelve: two columns for the rail, ten for the page.
 * Inside the page a post keeps its author close: a column just wide enough for
 * a face and a name, then what they said, however wide the window is.
 */
@media (min-width: 721px) {
  .forum-board-main {
    grid-template-columns: minmax(168px, 2fr) minmax(0, 10fr);
    gap: var(--bs-gutter);
  }

  .forum-comment {
    grid-template-columns: 136px minmax(0, 1fr);
    column-gap: 24px;
  }
}

/* ------------------------------------------------------------------ the rail */
.forum-rail-nav,
.forum-rail-item,
.forum-topics a {
  font-size: var(--bs-m);
}

.forum-topic-count,
.forum-active,
.forum-active-label,
.forum-active-row {
  font-size: var(--bs-s);
}

/* Topics are named, not pictured. */
.forum-mark {
  display: none;
}

/* ------------------------------------------------------------------ page head */
.forum-page-head {
  font-size: var(--bs-m);
}

.forum-page-head h1 {
  font-size: var(--bs-m);
  font-weight: 700;
}

.forum-thread-title,
.forum-page-head h1.forum-thread-title {
  max-width: 26em;
  font-family: var(--bs-serif);
  font-size: var(--bs-xl);
  font-weight: 400;
  line-height: 1.16;
  letter-spacing: -0.012em;
  text-wrap: balance;
}

.forum-thread-byline {
  margin-top: 12px;
  color: var(--bs-dim);
  font-size: var(--bs-s);
}

/* ------------------------------------------------------------------ the index */
.forum-table th {
  color: var(--bs-dim);
  font-size: var(--bs-s);
  font-weight: 400;
  letter-spacing: 0.02em;
}

.forum-discussion-title {
  font-family: var(--bs-serif);
  font-size: var(--bs-l);
  font-weight: 400;
  line-height: 1.3;
  letter-spacing: -0.004em;
}

.forum-discussion-meta,
.forum-discussion-excerpt,
.forum-last,
.forum-last-time,
.forum-last-name {
  color: var(--bs-dim);
  font-size: var(--bs-s);
}

.forum-reply-count,
.forum-col-views {
  font-size: var(--bs-m);
  font-variant-numeric: tabular-nums;
}

/* ------------------------------------------------------------------ a post */
.forum-comment-name {
  font-size: var(--bs-m);
  font-weight: 700;
}

.forum-comment-role {
  color: var(--bs-dim);
  font-size: var(--bs-s);
}

.forum-comment-text {
  max-width: var(--bs-measure);
  font-family: var(--bs-serif);
  font-size: var(--bs-l);
  line-height: 1.58;
}

.forum-comment-text .forum-md {
  gap: 0.85em;
}

.forum-comment-text strong {
  font-weight: 600;
}

.forum-comment-text .forum-md-list li + li {
  margin-top: 0.3em;
}

.forum-post-actions,
.forum-post-actions button,
.forum-post-actions a,
.forum-comment-link,
.forum-comment-empty {
  font-family: var(--bs-sans);
  font-size: var(--bs-s);
}

.forum-quote {
  max-width: var(--bs-measure);
  border-radius: 0;
  font-size: var(--bs-s);
}

.forum-quote .forum-name {
  font-size: var(--bs-s);
}

.forum-spoiler {
  border-radius: 0;
}

.forum-spoiler-label {
  font-family: var(--bs-sans);
  font-size: var(--bs-s);
  font-weight: 700;
}

/* ------------------------------------------------------------------ writing
 * You write in the face you will be read in.
 */
.forum-compose {
  max-width: 760px;
}

.forum-compose label,
.forum-compose-meta,
.forum-edit-hint {
  color: var(--bs-dim);
  font-size: var(--bs-s);
}

.forum-compose textarea,
.forum-compose-title {
  border-radius: 0;
  font-family: var(--bs-serif);
  font-size: var(--bs-l);
  line-height: 1.5;
}

.forum-compose-title {
  font-weight: 600;
}

/* Controls are plain rectangles: recognizable, and no more than that. */
.forum-stage button,
.forum-stage input,
.forum-stage select,
.forum-stage textarea,
.forum-stage .forum-new,
.forum-stage .forum-page-new {
  border-radius: 0;
}

.forum-compose-post,
.forum-md-btn,
.forum-compose-image,
.forum-text-button {
  font-family: var(--bs-sans);
  font-size: var(--bs-m);
}

.forum-md-btn,
.forum-compose-image {
  font-size: var(--bs-s);
}

/* ------------------------------------------------------------------ one voice
 * Whatever a page borrows from elsewhere in the site speaks in these two faces.
 */
.forum-board {
  font-weight: 400;
}

.forum-stage h1,
.forum-stage h2,
.forum-stage h3 {
  font-family: var(--bs-sans);
}

.forum-stage strong,
.forum-stage b {
  font-family: inherit;
}

.forum-avatar-fallback {
  font-family: var(--bs-sans);
}

/* ------------------------------------------------------------------ members */
.forum-members-labels,
.forum-members-labels span {
  color: var(--bs-dim);
  font-size: var(--bs-s);
  letter-spacing: 0.02em;
}

/* ------------------------------------------------------------------ settings, profile */
.olde-settings-pane-title,
.forum-skins-title,
.forum-bio-copy h1 {
  font-size: var(--bs-m);
  font-weight: 700;
}

.forum-settings-page .sand-modal-field > span,
.forum-settings-page .olde-settings-label,
.forum-settings-page .olde-settings-notice,
.forum-topic-choose span {
  font-size: var(--bs-s);
}

.forum-settings-page .sand-modal-input,
.forum-settings-page .sand-modal-btn,
.forum-settings-page .olde-settings-add,
.forum-settings-page .olde-settings-pane > .olde-settings-hint,
.forum-skins-hint {
  font-family: var(--bs-sans);
  font-size: var(--bs-m);
}

.forum-settings-page .sand-modal-btn.primary {
  font-weight: 700;
}

.forum-banner,
.forum-banner img,
.forum-banner * {
  border-radius: 0;
}

/* ------------------------------------------------------------------ small screens
 * The same faces, sizes and rules. Only the arrangement changes, and the forum
 * already rearranges itself; these keep that tidy without the topic pictures.
 */
@media (max-width: 720px) {
  /* The line under a title starts with the topic's name now that its picture is gone. */
  .forum-discussion-meta > .forum-mark + * {
    margin-left: var(--sep);
  }
}
`
