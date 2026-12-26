type InquiryLink = {
  url: string
  title: string | null
  description: string | null
  image: string | null
}

export type InquiryTheme = {
  bg: string
  surface: string
  text: string
  accent: string
  font: string
}

type InquiryArtifactInput = {
  slug: string
  ownerHandle: string
  prompt: string | null
  links: InquiryLink[]
  /** Maker's saved style — the object follows it unless a template overrides. */
  theme?: InquiryTheme
}

const FALLBACK_THEME: InquiryTheme = {
  bg: '#0d0f12',
  surface: '#14171b',
  text: '#e5e7eb',
  accent: '#9abcf5',
  font: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function hostFor(rawUrl: string) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '')
  } catch {
    return rawUrl
  }
}

function cleanXDescription(value: string | null) {
  if (!value) return ''
  return value
    .replace(/—\s+[^—]+?\(@[^)]+\)\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4}\s*$/u, '')
    .replace(/\s*pic\.twitter\.com\/\S+/g, '')
    .trim()
}

const baseCss = (theme: InquiryTheme) => `
  :root {
    color-scheme: light dark;
    --bg: ${theme.bg};
    --panel: ${theme.surface};
    --panel-hi: color-mix(in srgb, ${theme.surface} 88%, ${theme.text});
    --text: ${theme.text};
    --muted: color-mix(in srgb, ${theme.text} 62%, ${theme.bg});
    --quiet: color-mix(in srgb, ${theme.text} 45%, ${theme.bg});
    --line: color-mix(in srgb, ${theme.text} 16%, ${theme.bg});
    --accent: ${theme.accent};
  }
  * { box-sizing: border-box; }
  html { background: var(--bg); color: var(--text); font-family: ${theme.font}; }
  body { margin: 0; min-height: 100vh; background: var(--bg); }
  a { color: inherit; }
  main { width: min(920px, 100%); margin: 0 auto; padding: 56px 28px 120px; }
  .eyebrow {
    margin: 0 0 16px;
    color: var(--quiet);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: .12em;
    text-transform: uppercase;
  }
  h1 {
    max-width: 18ch;
    margin: 0;
    color: var(--text);
    font-size: clamp(34px, 6vw, 64px);
    font-weight: 650;
    letter-spacing: -.045em;
    line-height: 1.02;
  }
  .dek {
    max-width: 62ch;
    margin: 22px 0 0;
    color: var(--muted);
    font-size: 17px;
    line-height: 1.62;
  }
  .prompt {
    position: relative;
    margin: 42px 0 0;
    padding: 20px 22px 20px 48px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: var(--panel);
    color: color-mix(in srgb, var(--text) 85%, var(--bg));
    font-size: 16px;
    line-height: 1.55;
  }
  .prompt::before {
    content: "“";
    position: absolute;
    top: 7px;
    left: 16px;
    color: var(--quiet);
    font: 42px/1 Georgia, serif;
  }
  .prompt small {
    display: block;
    margin-top: 9px;
    color: var(--quiet);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: .08em;
    text-transform: uppercase;
  }
  .section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 20px;
    margin: 62px 0 20px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .section-head h2 {
    margin: 0;
    color: var(--text);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: .08em;
    text-transform: uppercase;
  }
  .section-head span { color: var(--quiet); font-size: 11px; }
  .orientation {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1px;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--line);
  }
  .orientation article { padding: 18px; background: var(--panel); }
  .orientation strong { display: block; margin-bottom: 7px; color: var(--text); font-size: 13px; }
  .orientation p { margin: 0; color: var(--muted); font-size: 12px; line-height: 1.55; }
  details {
    margin-top: 56px;
    border-top: 1px solid var(--line);
    color: var(--quiet);
    font-size: 11px;
    line-height: 1.6;
  }
  summary {
    padding: 14px 0;
    cursor: pointer;
    font-weight: 700;
    letter-spacing: .08em;
    text-transform: uppercase;
  }
  details p { max-width: 68ch; }
  @media (max-width: 680px) {
    main { padding: 38px 18px 100px; }
    .orientation { grid-template-columns: 1fr; }
  }
`

function documentShell(title: string, body: string, extraCss = '', theme: InquiryTheme = FALLBACK_THEME) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>${baseCss(theme)}${extraCss}</style>
</head>
<body>${body}</body>
</html>`
}

const READING_CUES: Record<string, string> = {
  'Reality has a surprising amount of detail': 'Perception changes when ordinary work is inspected closely enough.',
  'How to Time Travel': 'A short encounter about memory, perspective, and the stories that reorganize a life.',
  'Quit Your Job': 'A provocation about agency and the institutions that absorb it.',
  'Meditations On Moloch': 'The canonical systems essay: individually rational choices producing collectively disastrous worlds.',
  'Rick and Morty and the Meaning of Life | HackerNoon': 'Pop culture used as an accessible route into existential questions.',
  'Dynasty Mindset': 'Identity stretched backward through ancestors and forward through descendants.',
  'The Egg': 'A compact metaphysical fiction about identity, death, and universal personhood.',
  'Things You Should Never Do, Part I': 'The enduring argument against discarding accumulated knowledge and beginning again.',
  'The AI Revolution: The Road to Superintelligence': 'An illustrated escalation from ordinary computation to civilizational-scale intelligence.',
}

function blogInquiry({ ownerHandle, prompt, links, theme }: InquiryArtifactInput) {
  const promptLink = links.find(link => /(?:twitter|x)\.com/.test(link.url))
  const readings = links.filter(link => link !== promptLink)
  const promptText = cleanXDescription(promptLink?.description) || prompt || 'What is the greatest blog post on the internet?'

  const cards = readings.map((link, index) => {
    const cue = READING_CUES[link.title || ''] || link.description || 'Open the source to read.'
    return `<article class="reading">
      <div class="reading-number">${String(index + 1).padStart(2, '0')}</div>
      <div class="reading-preview"><div data-embed="${escapeHtml(link.url)}"></div></div>
      <div class="reading-note">
        <strong>${escapeHtml(link.title || hostFor(link.url))}</strong>
        <p>${escapeHtml(cue.slice(0, 190))}</p>
      </div>
    </article>`
  }).join('')

  return documentShell(
    'What is the greatest blog post on the internet?',
    `<main>
      <p class="eyebrow">A public inquiry by @${escapeHtml(ownerHandle)} · ${readings.length} responses</p>
      <h1>What’s the greatest blog post on the internet?</h1>
      <p class="dek">Not “best written.” The request was for writing capable of violently shifting a reader’s perception of reality. This is the resulting reading room.</p>
      <blockquote class="prompt">${escapeHtml(promptText)}<small>The opening salvo</small></blockquote>

      <div class="section-head"><h2>Three ways in</h2><span>AI orientation, not a verdict</span></div>
      <section class="orientation">
        <article><strong>Begin with perception</strong><p>“Reality Has a Surprising Amount of Detail” changes the scale at which ordinary life becomes visible.</p></article>
        <article><strong>Then examine systems</strong><p>“Meditations on Moloch” names why intelligent people repeatedly build outcomes nobody actually wants.</p></article>
        <article><strong>End with identity</strong><p>“The Egg” and “Dynasty Mindset” stretch the self across other lives, ancestors, and descendants.</p></article>
      </section>

      <div class="section-head"><h2>The reading room</h2><span>Open any source</span></div>
      <section class="readings">${cards}</section>

      <details>
        <summary>How this became part of @${escapeHtml(ownerHandle)}’s public model</summary>
        <p>This collection records an appetite for sources that change the frame rather than merely add information: close observation, institutional incentives, agency, mortality, inheritance, and intelligence. The conversation can continue without requiring these links to resolve into one thesis.</p>
      </details>
    </main>`,
    `
      .readings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
      .reading {
        position: relative;
        min-width: 0;
        overflow: hidden;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--panel);
      }
      .reading-number {
        position: absolute;
        top: 10px;
        left: 10px;
        z-index: 2;
        padding: 4px 6px;
        border-radius: 5px;
        background: color-mix(in srgb, var(--bg) 80%, transparent);
        color: var(--muted);
        font: 700 10px/1 ui-monospace, monospace;
        backdrop-filter: blur(8px);
      }
      .reading-preview .wvrld-embed { margin: 0 !important; }
      .reading-preview .wvrld-embed > a {
        border: 0 !important;
        border-radius: 0 !important;
        background: var(--panel-hi) !important;
      }
      .reading-note { padding: 13px 14px 16px; border-top: 1px solid var(--line); }
      .reading-note strong { display: block; font-size: 13px; line-height: 1.35; }
      .reading-note p { margin: 7px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
      @media (max-width: 680px) { .readings { grid-template-columns: 1fr; } }
    `,
    theme,
  )
}

function displayName(link: InquiryLink) {
  const title = link.title || hostFor(link.url)
  return title
    .replace(/\s+\(@[^)]+\)\s+on X$/i, '')
    .replace(/\s+on Twitter\s*\/\s*X$/i, '')
}

function handleFor(link: InquiryLink) {
  try {
    return `@${new URL(link.url).pathname.split('/').filter(Boolean)[0] || ''}`
  } catch {
    return ''
  }
}

function fwbInquiry({ ownerHandle, prompt, links, theme }: InquiryArtifactInput) {
  const event = links.find(link => /\/status\//.test(link.url))
  const people = links.filter(link => link !== event && link.image)
  const roster = people.map(link => `<a class="person" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">
    <img src="${escapeHtml(link.image || '')}" alt="" loading="lazy">
    <span><strong>${escapeHtml(displayName(link))}</strong><small>${escapeHtml(handleFor(link))}</small></span>
    <p>${escapeHtml((link.description || 'Participant in the field trip.').slice(0, 145))}</p>
  </a>`).join('')

  const eventText = cleanXDescription(event?.description) || prompt || 'Field Trip to the Future'
  const eventImage = event?.image
    ? `<img class="event-image" src="${escapeHtml(event.image)}" alt="Field Trip to the Future schedule" loading="eager">`
    : ''

  return documentShell(
    'FWB Field Trip to the Future',
    `<main>
      <p class="eyebrow">A social field guide collected by @${escapeHtml(ownerHandle)}</p>
      <h1>Field Trip to the Future</h1>
      <p class="dek">This is not primarily a link collection. It is a temporary public made of people working across creative technology, internet culture, community infrastructure, art, and strategy.</p>

      <section class="event">
        ${eventImage}
        <div><p>${escapeHtml(eventText)}</p>${event ? `<a href="${escapeHtml(event.url)}" target="_blank" rel="noopener noreferrer">View the announcement ↗</a>` : ''}</div>
      </section>

      <div class="section-head"><h2>What the roster suggests</h2><span>AI orientation</span></div>
      <section class="orientation">
        <article><strong>Interfaces become places</strong><p>Several participants build software and institutions designed to produce encounters, not merely transactions.</p></article>
        <article><strong>Online culture returns to rooms</strong><p>The group repeatedly crosses between internet-native identity and physical gatherings, studios, games, and communities.</p></article>
        <article><strong>The future is social practice</strong><p>The strongest common signal is not a technology but a concern with how people coordinate, create, and belong.</p></article>
      </section>

      <div class="section-head"><h2>The people</h2><span>${people.length} public identities</span></div>
      <section class="roster">${roster}</section>

      <details>
        <summary>How this became part of @${escapeHtml(ownerHandle)}’s public model</summary>
        <p>Saving the roster makes a claim about the event: its meaning lives in the assembled people. The page preserves that social shape while leaving room for future questions, notes, and connections to accumulate around it.</p>
      </details>
    </main>`,
    `
      .event {
        display: grid;
        grid-template-columns: minmax(0, 1.25fr) minmax(220px, .75fr);
        gap: 0;
        overflow: hidden;
        margin-top: 42px;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--panel);
      }
      .event-image { display: block; width: 100%; height: 100%; min-height: 240px; object-fit: cover; background: var(--panel-hi); }
      .event > div { display: flex; flex-direction: column; justify-content: space-between; padding: 22px; }
      .event p { margin: 0; color: color-mix(in srgb, var(--text) 88%, var(--bg)); font-size: 15px; line-height: 1.55; }
      .event a { margin-top: 28px; color: var(--accent); font-size: 12px; text-decoration: none; }
      .roster { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
      .person {
        display: grid;
        grid-template-columns: 42px minmax(0, 1fr);
        gap: 10px;
        min-width: 0;
        padding: 12px;
        border: 1px solid var(--line);
        border-radius: 10px;
        background: var(--panel);
        text-decoration: none;
        transition: background .15s ease, border-color .15s ease;
      }
      .person:hover { border-color: color-mix(in srgb, var(--text) 28%, var(--bg)); background: var(--panel-hi); }
      .person img { width: 42px; height: 42px; border-radius: 50%; object-fit: cover; background: var(--panel-hi); }
      .person span { min-width: 0; align-self: center; }
      .person strong, .person small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .person strong { color: var(--text); font-size: 12px; }
      .person small { margin-top: 3px; color: var(--quiet); font-size: 10px; }
      .person p { grid-column: 1 / -1; margin: 3px 0 0; color: var(--muted); font-size: 11px; line-height: 1.45; }
      @media (max-width: 760px) {
        .event { grid-template-columns: 1fr; }
        .roster { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 480px) { .roster { grid-template-columns: 1fr; } }
    `,
    theme,
  )
}

export function renderInquiryArtifact(input: InquiryArtifactInput) {
  if (input.slug === 'from-post-20') return blogInquiry(input)
  if (input.slug === 'from-post-29') return fwbInquiry(input)
  return null
}
