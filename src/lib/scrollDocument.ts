/**
 * Deterministic Scroll builder — same verified-link assets as Surf, but a
 * full-viewport reading document: one link entity per screen, fixed side nav,
 * native scrolling, and a seamless loop (01 cloned under the last chapter).
 */

import type { ZineLinkAsset } from '@/lib/embeds'

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function hostLabel(url: string, fallbackHost: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return fallbackHost.replace(/^www\./, '')
  }
}

function diamondTile() {
  return 'repeating-conic-gradient(from 45deg, #1c1c1c 0deg 90deg, #141414 0deg 180deg)'
}

/** Image card with diamond underlay — img paints above the fallback. */
function imageCard(asset: ZineLinkAsset, url: string): string {
  const host = escapeHtml(hostLabel(asset.url, asset.host))
  if (!asset.image) {
    return `
      <a class="scroll-card-media is-tile" href="${url}" target="_blank" rel="noopener">
        <span class="scroll-card-fallback" aria-hidden="true"></span>
        <em>${host}</em>
      </a>`
  }
  return `
    <a class="scroll-card-media" href="${url}" target="_blank" rel="noopener">
      <span class="scroll-card-fallback" aria-hidden="true"></span>
      <img
        src="${escapeHtml(asset.image)}"
        alt=""
        loading="lazy"
        onerror="this.classList.add('is-broken')"
      />
    </a>`
}

function mediaForAsset(asset: ZineLinkAsset): string {
  const url = escapeHtml(asset.url)
  if (asset.kind === 'embed') {
    // Player first; poster image underneath if the host leaves a blank box.
    if (asset.image) {
      return `
        <div class="scroll-embed-stack">
          ${imageCard(asset, url)}
          <div class="scroll-embed" data-embed="${url}"></div>
        </div>`
    }
    return `<div class="scroll-embed" data-embed="${url}"></div>`
  }
  if (asset.kind === 'iframe') {
    // Framed sites often paint blank in the sandbox — prefer the OG image when
    // we have one, and keep a scaled iframe as a secondary attempt underneath.
    if (asset.image) {
      return `
        <div class="scroll-iframe-stack">
          ${imageCard(asset, url)}
          <div class="scroll-frame-wrap" aria-hidden="true">
            <iframe class="scroll-frame" src="${url}" loading="lazy" referrerpolicy="no-referrer" title=""></iframe>
          </div>
        </div>`
    }
    return `
      <div class="scroll-frame-wrap">
        <span class="scroll-card-fallback" aria-hidden="true"></span>
        <iframe class="scroll-frame" src="${url}" loading="lazy" referrerpolicy="no-referrer" title="${escapeHtml(asset.title || asset.host)}"></iframe>
      </div>`
  }
  return imageCard(asset, url)
}

function chapterHeadline(page: ZineLinkAsset[]): string {
  if (!page.length) return 'Untitled'
  if (page.length > 1) return page[0]?.title || 'Tracks'
  const asset = page[0]
  return asset.title || hostLabel(asset.url, asset.host)
}

function pageBody(page: ZineLinkAsset[], headerHtml: string): string {
  if (page.length > 1) {
    return `
      <div class="scroll-stack">
        ${page.map((asset, i) => `
          <div class="scroll-stack-item">
            ${mediaForAsset(asset)}
            ${i === 0 ? headerHtml : ''}
            <p class="scroll-caption">
              <span>${escapeHtml(asset.title || hostLabel(asset.url, asset.host))}</span>
              <a href="${escapeHtml(asset.url)}" target="_blank" rel="noopener" data-sand-click="${escapeHtml(asset.url)}">open ↗</a>
            </p>
          </div>`).join('')}
      </div>`
  }
  const asset = page[0]
  if (!asset) return ''
  const description = asset.description || ''
  return `
    <div class="scroll-unit is-${asset.kind}">
      <div class="scroll-media">${mediaForAsset(asset)}</div>
      ${headerHtml}
      <div class="scroll-meta">
        ${description ? `<p class="scroll-item-dek">${escapeHtml(description.slice(0, 280))}</p>` : ''}
        <p class="scroll-caption">
          <span>${escapeHtml(hostLabel(asset.url, asset.host))}</span>
          <a href="${escapeHtml(asset.url)}" target="_blank" rel="noopener" data-sand-click="${escapeHtml(asset.url)}">open ↗</a>
        </p>
      </div>
    </div>`
}

function pageSection(
  page: ZineLinkAsset[],
  index: number,
  opts: { collectionTitle?: string; dek?: string; clone?: boolean },
): string {
  const headline = chapterHeadline(page)
  const eyebrow = index === 0 && opts.collectionTitle
    && opts.collectionTitle.trim().toLowerCase() !== headline.trim().toLowerCase()
    ? `<p class="scroll-eyebrow">${escapeHtml(opts.collectionTitle)}</p>`
    : ''
  const dek = index === 0 && opts.dek
    ? `<p class="scroll-dek">${escapeHtml(opts.dek)}</p>`
    : ''
  const headerHtml = `
      <header class="scroll-header">
        ${eyebrow}
        <h1 class="scroll-title">${escapeHtml(headline)}</h1>
        ${dek}
      </header>`
  const cloneClass = opts.clone ? ' is-loop-clone' : ''
  const id = opts.clone ? 'scroll-page-loop' : `scroll-page-${index}`
  return `
    <section class="scroll-page${cloneClass}" id="${id}" data-index="${index}"${opts.clone ? ' aria-hidden="true"' : ''}>
      ${pageBody(page, headerHtml)}
    </section>`
}

function navThumb(page: ZineLinkAsset[], index: number): string {
  const asset = page[0]
  const label = escapeHtml((asset?.title || hostLabel(asset?.url || '', asset?.host || '')).slice(0, 42))
  const n = String(index + 1)
  return `
    <button type="button" class="scroll-nav-item" data-scroll-to="${index}" aria-label="Go to ${label}">
      ${n}
    </button>`
}

export function buildScrollHtml(input: {
  title: string
  prompt?: string
  pages: ZineLinkAsset[][]
}): string {
  const pages = input.pages.filter(page => page.length > 0)
  const title = (input.title || 'Scroll').trim() || 'Scroll'
  const dek = (input.prompt || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180)

  if (!pages.length) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><p>No links to scroll.</p></body></html>`
  }

  const sections = pages.map((page, index) =>
    pageSection(page, index, { collectionTitle: title, dek }),
  ).join('')

  // Identical copy of chapter 1 directly under the last chapter — the scroll
  // root teleports back to the real first with the same in-section offset so the
  // loop never visually jumps.
  const loopClone = pageSection(pages[0], 0, { collectionTitle: title, dek, clone: true })
  const nav = pages.map((page, index) => navThumb(page, index)).join('')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  html, body {
    margin: 0;
    height: 100%;
    background: transparent;
    color: #f3eef7;
    font: 15px/1.45 ui-sans-serif, system-ui, -apple-system, sans-serif;
  }
  body {
    overflow: hidden;
  }
  .scroll-root {
    height: 100vh;
    height: 100dvh;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: rgba(243,238,247,.28) transparent;
  }
  .scroll-page {
    /* Left inset tracks the object pane: ~18% of its width, clamped so a
       wide/no-nav stage gets ~300px air while a narrow pane (nav open) sits
       ~50–100px off the left edge. */
    --scroll-inline-start: clamp(56px, 18%, 300px);
    box-sizing: border-box;
    min-height: 100vh;
    min-height: 100dvh;
    width: min(600px, calc(100% - var(--scroll-inline-start) - 48px));
    max-width: 600px;
    margin: 0 auto 0 var(--scroll-inline-start);
    padding: 10vh 20px 12vh;
    display: grid;
    justify-items: start;
    align-content: center;
    gap: 22px;
  }
  .scroll-header { margin: 4px 0 0; width: 100%; }
  .scroll-eyebrow {
    margin: 0 0 10px;
    color: rgba(243,238,247,.5);
    font: 600 12px/1.2 Inconsolata, ui-monospace, monospace;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .scroll-title {
    margin: 0;
    /* ~25% under the prior display size — still large, not billboard. */
    font-size: clamp(31.5px, 5.25vw, 54px);
    font-weight: 700;
    letter-spacing: -0.045em;
    line-height: 0.96;
    color: #f3eef7;
    max-width: 14ch;
  }
  .scroll-dek {
    margin: 14px 0 0;
    max-width: 36rem;
    color: rgba(243,238,247,.72);
    font-size: 16px;
  }
  .scroll-unit {
    display: grid;
    gap: 18px;
    width: 100%;
    justify-items: start;
  }
  .scroll-media {
    position: relative;
    width: 400px;
    max-width: 100%;
    min-height: 280px;
    border-radius: 14px;
    overflow: hidden;
    background: #141416;
    box-shadow: 0 18px 48px rgba(0,0,0,.45);
    justify-self: start;
  }
  .scroll-embed-stack,
  .scroll-iframe-stack {
    position: relative;
    width: 100%;
    min-height: 280px;
  }
  .scroll-embed-stack .scroll-card-media,
  .scroll-iframe-stack .scroll-card-media {
    position: absolute;
    inset: 0;
    z-index: 1;
    min-height: 0;
    width: 100%;
  }
  .scroll-embed-stack .scroll-embed {
    position: relative;
    z-index: 2;
    background: #141416;
  }
  /* Image leads for iframe chapters — framed sites often blank in sandbox. */
  .scroll-iframe-stack .scroll-card-media { z-index: 2; }
  .scroll-iframe-stack .scroll-frame-wrap {
    position: absolute;
    inset: 0;
    z-index: 1;
    height: auto;
  }
  .scroll-embed,
  .scroll-embed > * {
    display: block;
    width: 100%;
    min-height: 280px;
    border: 0;
  }
  .scroll-frame-wrap {
    position: relative;
    width: 100%;
    height: 280px;
    overflow: hidden;
    background: #0d0d0f;
  }
  .scroll-frame {
    position: absolute;
    top: 0;
    left: 0;
    width: 1100px;
    height: 720px;
    border: 0;
    transform-origin: top left;
    transform: scale(0.364);
  }
  .scroll-card-media {
    position: relative;
    display: block;
    width: 100%;
    min-height: 280px;
    background: #141416;
    text-decoration: none;
    color: #f3eef7;
  }
  .scroll-card-fallback {
    position: absolute;
    inset: 0;
    z-index: 0;
    background: ${diamondTile()} 0 0 / 14px 14px;
  }
  .scroll-card-media img {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
  }
  .scroll-card-media img.is-broken {
    display: none;
  }
  .scroll-card-media.is-tile {
    display: grid;
    place-items: center;
  }
  .scroll-card-media.is-tile em {
    position: relative;
    z-index: 1;
    font-style: normal;
    font-size: clamp(22px, 4vw, 36px);
    letter-spacing: -0.03em;
    opacity: .88;
  }
  .scroll-meta { display: grid; gap: 8px; }
  .scroll-item-dek {
    margin: 0;
    max-width: 40rem;
    color: rgba(243,238,247,.68);
    font-size: 15px;
  }
  .scroll-caption {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin: 0;
    color: rgba(243,238,247,.55);
    font-size: 13px;
  }
  .scroll-caption a {
    color: rgba(243,238,247,.82);
    text-decoration: none;
  }
  .scroll-caption a:hover { color: #fff; }
  .scroll-stack { display: grid; gap: 18px; }
  .scroll-stack-item .scroll-embed,
  .scroll-stack-item .scroll-embed > * {
    min-height: 152px;
  }
  .scroll-rail {
    position: fixed;
    top: 50%;
    right: 18px;
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 10px;
    transform: translateY(-50%);
    max-height: 80vh;
    overflow: auto;
    padding: 0;
    background: transparent;
    scrollbar-width: none;
  }
  .scroll-rail::-webkit-scrollbar { display: none; }
  .scroll-nav-item {
    display: block;
    width: auto;
    height: auto;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: rgba(243,238,247,.45);
    font: 600 14px/1 Inconsolata, ui-monospace, monospace;
    letter-spacing: .02em;
    cursor: pointer;
  }
  .scroll-nav-item.is-active {
    color: rgba(243,238,247,.95);
  }
  .scroll-nav-item:hover {
    color: #fff;
  }
  @media (max-width: 720px) {
    .scroll-page {
      --scroll-inline-start: clamp(40px, 12%, 120px);
      width: min(600px, calc(100% - var(--scroll-inline-start) - 40px));
      padding: 8vh 14px 10vh;
    }
    .scroll-media { width: min(400px, 100%); }
    .scroll-rail { right: 6px; }
  }
</style>
</head>
<body>
  <nav class="scroll-rail" aria-label="Scroll pages">${nav}</nav>
  <main class="scroll-root" id="scroll-root">
    ${sections}
    ${loopClone}
  </main>
  <script>
(function () {
  var root = document.getElementById('scroll-root');
  if (!root) return;
  var pages = Array.prototype.slice.call(root.querySelectorAll('.scroll-page:not(.is-loop-clone)'));
  var clone = root.querySelector('.scroll-page.is-loop-clone');
  var navItems = Array.prototype.slice.call(document.querySelectorAll('.scroll-nav-item'));
  var looping = false;

  function setActive(index) {
    navItems.forEach(function (btn, i) {
      btn.classList.toggle('is-active', i === index);
    });
  }

  function nearestIndex() {
    var mid = root.scrollTop + root.clientHeight * 0.35;
    var best = 0;
    var bestDist = Infinity;
    for (var i = 0; i < pages.length; i++) {
      var top = pages[i].offsetTop;
      var dist = Math.abs(mid - top);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  }

  function goTo(index) {
    var target = pages[index];
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActive(index);
  }

  navItems.forEach(function (btn) {
    btn.addEventListener('click', function () {
      goTo(Number(btn.getAttribute('data-scroll-to') || '0'));
    });
  });

  root.addEventListener('scroll', function () {
    if (looping || !clone || !pages[0]) {
      if (!looping) setActive(nearestIndex());
      return;
    }
    // Once the cloned 01 is the chapter under the viewport, teleport to the
    // real 01 with the same in-section offset — visually identical, no jump.
    var cloneTop = clone.offsetTop;
    if (root.scrollTop >= cloneTop) {
      looping = true;
      var offset = root.scrollTop - cloneTop;
      root.scrollTop = pages[0].offsetTop + offset;
      setActive(0);
      requestAnimationFrame(function () { looping = false; });
      return;
    }
    setActive(nearestIndex());
  }, { passive: true });

  setActive(0);
})();
  </script>
</body>
</html>`
}
