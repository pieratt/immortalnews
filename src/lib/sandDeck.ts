/**
 * Custom Player deck — replaces official Spotify / YouTube widgets at
 * render time. The generated document still emits <div data-embed="URL">;
 * injectEmbeds swaps that for this device face.
 *
 * Engine stays a static provider iframe (sandbox-safe). Chrome, transport,
 * and LCD are ours and skinnable via --deck-* CSS variables.
 */

export type DeckPreview = {
  title?: string | null
  description?: string | null
  image?: string | null
}

export type DeckTrack = {
  url: string
  embedUrl: string
  title: string
  artist: string
  image: string | null
}

export type DeckKind = 'spotify' | 'youtube'

export type DeckPayload = {
  kind: DeckKind
  type: string
  sourceUrl: string
  title: string
  artist: string
  image: string | null
  tracks: DeckTrack[]
}

const SPOTIFY_RE =
  /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/i

let deckSeq = 0
let spotifyToken: { value: string; expires: number } | null = null

export function parseSpotifyResource(rawUrl: string): { type: string; id: string } | null {
  try {
    const url = new URL(rawUrl)
    const host = url.hostname.replace(/^www\./, '')
    if (host !== 'open.spotify.com' && host !== 'spotify.com') return null
    const match = url.pathname.match(SPOTIFY_RE)
    if (!match) return null
    return { type: match[1].toLowerCase(), id: match[2] }
  } catch {
    return null
  }
}

export function parseYouTubeId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    const host = url.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const watchId = url.searchParams.get('v')
      const pathId = url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1]
      return watchId || pathId || null
    }
    return null
  } catch {
    return null
  }
}

export function isDeckUrl(rawUrl: string) {
  return Boolean(parseSpotifyResource(rawUrl) || parseYouTubeId(rawUrl))
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function cleanTitle(value: string | null | undefined, fallback: string) {
  const text = (value || '').replace(/\s+/g, ' ').trim()
  return text || fallback
}

function spotifyEmbedUrl(type: string, id: string) {
  return `https://open.spotify.com/embed/${type}/${id}?theme=0`
}

function youtubeEmbedUrl(id: string) {
  return `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&rel=0&modestbranding=1&playsinline=1&controls=0`
}

export async function spotifyAppToken(): Promise<string | null> {
  const id = process.env.SPOTIFY_CLIENT_ID
  const secret = process.env.SPOTIFY_CLIENT_SECRET
  if (!id || !secret) return null
  if (spotifyToken && spotifyToken.expires > Date.now() + 10_000) return spotifyToken.value
  try {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return null
    const data = await response.json() as { access_token?: string; expires_in?: number }
    if (!data.access_token) return null
    spotifyToken = {
      value: data.access_token,
      expires: Date.now() + Math.max(30, (data.expires_in || 3600) - 60) * 1000,
    }
    return spotifyToken.value
  } catch {
    return null
  }
}

type SpotifyApiTrack = {
  id?: string
  name?: string
  duration_ms?: number
  artists?: { name?: string }[]
  album?: { images?: { url?: string }[] }
  external_urls?: { spotify?: string }
}

function trackFromApi(track: SpotifyApiTrack | null | undefined, fallbackImage: string | null): DeckTrack | null {
  if (!track?.id || !track.name) return null
  const artist = (track.artists || []).map(item => item.name).filter(Boolean).join(', ')
  return {
    url: track.external_urls?.spotify || `https://open.spotify.com/track/${track.id}`,
    embedUrl: spotifyEmbedUrl('track', track.id),
    title: track.name,
    artist,
    image: track.album?.images?.[0]?.url || fallbackImage,
  }
}

async function expandSpotifyTracks(type: string, id: string, fallbackImage: string | null): Promise<DeckTrack[]> {
  const token = await spotifyAppToken()
  if (!token) return []
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  try {
    if (type === 'track') {
      const response = await fetch(`https://api.spotify.com/v1/tracks/${id}`, {
        headers,
        signal: AbortSignal.timeout(6000),
      })
      if (!response.ok) return []
      const track = await response.json() as SpotifyApiTrack
      const row = trackFromApi(track, fallbackImage)
      return row ? [row] : []
    }

    if (type === 'album') {
      const response = await fetch(`https://api.spotify.com/v1/albums/${id}/tracks?limit=50`, {
        headers,
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) return []
      const data = await response.json() as { items?: SpotifyApiTrack[] }
      return (data.items || []).map(item => trackFromApi(item, fallbackImage)).filter((row): row is DeckTrack => Boolean(row))
    }

    if (type === 'playlist') {
      const response = await fetch(
        `https://api.spotify.com/v1/playlists/${id}/tracks?limit=50&fields=items(track(id,name,artists(name),album(images),external_urls))`,
        { headers, signal: AbortSignal.timeout(8000) },
      )
      if (!response.ok) return []
      const data = await response.json() as { items?: { track?: SpotifyApiTrack | null }[] }
      return (data.items || [])
        .map(item => trackFromApi(item.track, fallbackImage))
        .filter((row): row is DeckTrack => Boolean(row))
    }
  } catch {
    return []
  }
  return []
}

export async function resolveDeckPayload(rawUrl: string, preview?: DeckPreview | null): Promise<DeckPayload | null> {
  const spotify = parseSpotifyResource(rawUrl)
  if (spotify) {
    const title = cleanTitle(preview?.title, spotify.type === 'playlist' ? 'Playlist' : 'Track')
    const image = preview?.image || null
    const expanded = await expandSpotifyTracks(spotify.type, spotify.id, image)
    const fallback: DeckTrack = {
      url: rawUrl,
      embedUrl: spotifyEmbedUrl(spotify.type, spotify.id),
      title,
      artist: cleanTitle(preview?.description, ''),
      image,
    }
    return {
      kind: 'spotify',
      type: spotify.type,
      sourceUrl: rawUrl,
      title,
      artist: expanded[0]?.artist || fallback.artist,
      image: expanded[0]?.image || image,
      tracks: expanded.length ? expanded : [fallback],
    }
  }

  const youtubeId = parseYouTubeId(rawUrl)
  if (youtubeId) {
    const title = cleanTitle(preview?.title, 'YouTube')
    const image = preview?.image || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
    return {
      kind: 'youtube',
      type: 'video',
      sourceUrl: rawUrl,
      title,
      artist: cleanTitle(preview?.description, ''),
      image,
      tracks: [{
        url: rawUrl,
        embedUrl: youtubeEmbedUrl(youtubeId),
        title,
        artist: '',
        image,
      }],
    }
  }

  return null
}

function deckStyles() {
  return `<style>
.wvrld-deck{
  --deck-shell:#141418;
  --deck-bezel:#1b1b21;
  --deck-screen:#07080b;
  --deck-lcd:#b8f3c4;
  --deck-lcd-dim:rgba(184,243,196,.42);
  --deck-accent:#e6c36a;
  --deck-btn:#26262e;
  --deck-btn-ink:#f3eef7;
  --deck-glow:rgba(184,243,196,.22);
  --deck-line:rgba(243,238,247,.08);
  width:100%;
  position:relative;
  background:
    linear-gradient(180deg,rgba(255,255,255,.035),transparent 28%),
    var(--deck-shell);
  border-radius:22px 22px 0 0;
  overflow:hidden;
  color:var(--deck-btn-ink);
  font-family:'PP Neue Montreal',ui-sans-serif,system-ui,sans-serif;
  user-select:none;
}
.wvrld-deck-face{padding:14px 14px 12px}
.wvrld-deck-screen{
  position:relative;
  aspect-ratio:16/9;
  border-radius:12px;
  background:var(--deck-screen);
  overflow:hidden;
  box-shadow:
    inset 0 0 0 1px rgba(255,255,255,.05),
    inset 0 18px 40px rgba(0,0,0,.45),
    0 1px 0 rgba(255,255,255,.04);
}
.wvrld-deck-art{
  position:absolute;inset:0;width:100%;height:100%;
  object-fit:cover;opacity:.48;filter:saturate(.75) contrast(1.08);
  transition:opacity .25s ease;
}
.wvrld-deck.is-playing .wvrld-deck-art{opacity:.62}
.wvrld-deck-scan{
  position:absolute;inset:0;pointer-events:none;z-index:2;
  background:repeating-linear-gradient(
    to bottom,
    rgba(255,255,255,.025) 0 1px,
    transparent 1px 3px
  );
  mix-blend-mode:soft-light;
}
.wvrld-deck-viz{
  position:absolute;left:0;right:0;bottom:0;height:46%;
  z-index:1;pointer-events:none;
}
.wvrld-deck-lcd{
  position:absolute;left:14px;right:14px;bottom:12px;z-index:3;
  color:var(--deck-lcd);
  text-shadow:0 0 10px var(--deck-glow);
  font-variant-numeric:tabular-nums;
}
.wvrld-deck-meta{
  display:flex;justify-content:space-between;gap:12px;
  font-size:10px;letter-spacing:.14em;text-transform:uppercase;
  color:var(--deck-lcd-dim);margin-bottom:5px;
}
.wvrld-deck-title{
  font-size:18px;font-weight:700;letter-spacing:-.03em;
  line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.wvrld-deck-artist{
  margin-top:3px;font-size:12px;letter-spacing:.02em;
  color:var(--deck-lcd-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.wvrld-deck .img-hidden{display:none!important}
.wvrld-deck-engine{
  position:absolute;width:152px;height:152px;left:0;top:0;
  opacity:0;pointer-events:none;border:0;z-index:0;
}
.wvrld-deck-engine.is-visible{
  position:absolute;inset:0;width:100%;height:100%;opacity:1;pointer-events:auto;
  z-index:0;
}
.wvrld-deck-transport{
  display:flex;align-items:center;justify-content:center;
  gap:16px;margin-top:13px;
}
.wvrld-deck-btn{
  appearance:none;margin:0;padding:0;cursor:pointer;
  width:44px;height:44px;border-radius:999px;
  border:1px solid rgba(255,255,255,.08);
  background:radial-gradient(circle at 32% 28%,#3a3a44,var(--deck-btn));
  color:var(--deck-btn-ink);
  box-shadow:0 2px 0 #0a0a0c,0 6px 14px rgba(0,0,0,.35);
  font:700 13px/1 inherit;
  transition:transform .12s ease,color .12s ease,filter .12s ease;
}
.wvrld-deck-btn:hover,.wvrld-deck-btn:focus-visible{
  color:#fff;filter:brightness(1.08);outline:none;
}
.wvrld-deck-btn:active{transform:translateY(1px)}
.wvrld-deck-btn[data-deck-play]{
  width:58px;height:58px;font-size:18px;
  background:radial-gradient(circle at 32% 28%,#5a5136,#2a2618);
  color:var(--deck-accent);
}
.wvrld-deck.is-playing .wvrld-deck-btn[data-deck-play]{
  box-shadow:0 2px 0 #0a0a0c,0 0 18px rgba(230,195,106,.28);
}
.wvrld-deck-seek{
  margin:12px 18px 2px;height:4px;border-radius:999px;
  background:rgba(243,238,247,.1);overflow:hidden;
}
.wvrld-deck-seek-fill{
  height:100%;width:0;border-radius:inherit;
  background:linear-gradient(90deg,var(--deck-lcd),var(--deck-accent));
  box-shadow:0 0 10px var(--deck-glow);
}
.wvrld-deck-stamp{
  display:flex;justify-content:space-between;align-items:center;
  margin:8px 6px 0;padding:0 4px;
  font-size:10px;letter-spacing:.16em;text-transform:uppercase;
  color:rgba(243,238,247,.45);
}
.wvrld-deck[data-deck-kind="youtube"] .wvrld-deck-art,
.wvrld-deck[data-deck-kind="youtube"] .wvrld-deck-viz,
.wvrld-deck[data-deck-kind="youtube"] .wvrld-deck-scan{display:none}
.wvrld-deck[data-deck-kind="youtube"] .wvrld-deck-lcd{
  background:linear-gradient(180deg,transparent,rgba(7,8,11,.82));
  left:0;right:0;bottom:0;padding:18px 14px 10px;
}
</style>`
}

function deckScript() {
  return `<script>
(function(){
  var deck=document.currentScript&&document.currentScript.closest
    ?document.currentScript.closest('.wvrld-deck')
    :null;
  if(!deck) return;
  var iframe=deck.querySelector('.wvrld-deck-engine');
  var playBtn=deck.querySelector('[data-deck-play]');
  var prevBtn=deck.querySelector('[data-deck-prev]');
  var nextBtn=deck.querySelector('[data-deck-next]');
  var titleEl=deck.querySelector('[data-deck-title]');
  var artistEl=deck.querySelector('[data-deck-artist]');
  var countEl=deck.querySelector('[data-deck-count]');
  var fill=deck.querySelector('.wvrld-deck-seek-fill');
  var canvas=deck.querySelector('.wvrld-deck-viz');
  var kind=deck.getAttribute('data-deck-kind')||'spotify';
  var tracks=[];
  try{tracks=JSON.parse(deck.getAttribute('data-deck-tracks')||'[]')}catch(e){tracks=[]}
  if(!tracks.length) return;
  var index=0;
  var playing=false;
  var raf=0;
  var bars=24;
  var levels=new Array(bars).fill(0.08);

  function engine(){return iframe&&iframe.contentWindow}
  function spotify(cmd){
    var w=engine();
    if(w) w.postMessage({command:cmd},'https://open.spotify.com');
  }
  function youtube(func){
    var w=engine();
    if(w) w.postMessage(JSON.stringify({event:'command',func:func,args:[]}),'*');
  }
  function setPlaying(on){
    playing=on;
    deck.classList.toggle('is-playing',on);
    if(playBtn){
      playBtn.setAttribute('aria-pressed',on?'true':'false');
      playBtn.setAttribute('aria-label',on?'Pause':'Play');
      playBtn.textContent=on?'❚❚':'▶';
    }
    if(on) pulse(); else if(raf) cancelAnimationFrame(raf);
  }
  function paintLcd(){
    var track=tracks[index]||tracks[0];
    if(titleEl) titleEl.textContent=track.title||'';
    if(artistEl){
      artistEl.textContent=track.artist||'';
      artistEl.hidden=!track.artist;
    }
    if(countEl) countEl.textContent=tracks.length>1?(index+1)+'/'+tracks.length:'LIVE';
  }
  function load(i,autoplay){
    if(!tracks.length) return;
    index=(i+tracks.length)%tracks.length;
    var track=tracks[index];
    paintLcd();
    if(iframe&&track.embedUrl&&iframe.getAttribute('src')!==track.embedUrl){
      iframe.setAttribute('src',track.embedUrl);
      if(autoplay){
        iframe.addEventListener('load',function onLoad(){
          iframe.removeEventListener('load',onLoad);
          if(kind==='youtube') youtube('playVideo');
          else spotify('toggle');
        });
      }
    } else if(autoplay){
      if(kind==='youtube') youtube('playVideo');
      else spotify('toggle');
    }
  }
  function pageCollection(dir){
    document.dispatchEvent(new KeyboardEvent('keydown',{
      key:dir<0?'ArrowLeft':'ArrowRight',
      bubbles:true
    }));
  }
  function pulse(){
    if(!canvas||!canvas.getContext) return;
    var ctx=canvas.getContext('2d');
    var dpr=window.devicePixelRatio||1;
    function frame(){
      var w=canvas.clientWidth||1;
      var h=canvas.clientHeight||1;
      if(canvas.width!==w*dpr||canvas.height!==h*dpr){
        canvas.width=w*dpr;canvas.height=h*dpr;
        ctx.setTransform(dpr,0,0,dpr,0,0);
      }
      ctx.clearRect(0,0,w,h);
      var gap=3;
      var barW=Math.max(3,(w-(bars-1)*gap)/bars);
      for(var i=0;i<bars;i++){
        var target=playing?(0.12+Math.abs(Math.sin(Date.now()/240+i*0.55))*0.78):0.08;
        levels[i]+=(target-levels[i])*0.18;
        var bh=Math.max(3,levels[i]*h);
        ctx.fillStyle='rgba(184,243,196,'+(0.28+levels[i]*0.7)+')';
        ctx.fillRect(i*(barW+gap),h-bh,barW,bh);
      }
      if(fill){
        var loop=playing?((Date.now()/18000)%1):0;
        fill.style.width=(loop*100).toFixed(2)+'%';
      }
      raf=requestAnimationFrame(frame);
    }
    if(raf) cancelAnimationFrame(raf);
    raf=requestAnimationFrame(frame);
  }

  if(playBtn) playBtn.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    if(playing){
      if(kind==='youtube') youtube('pauseVideo');
      else spotify('pause');
      setPlaying(false);
    } else {
      if(kind==='youtube') youtube('playVideo');
      else spotify('toggle');
      setPlaying(true);
    }
  });
  if(prevBtn) prevBtn.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    if(tracks.length>1){ load(index-1,playing); return; }
    pageCollection(-1);
  });
  if(nextBtn) nextBtn.addEventListener('click',function(e){
    e.preventDefault();e.stopPropagation();
    if(tracks.length>1){ load(index+1,playing); return; }
    pageCollection(1);
  });

  window.addEventListener('message',function(event){
    var data=event.data;
    if(!data) return;
    if(typeof data==='string'){
      try{data=JSON.parse(data)}catch(err){return}
    }
    if(data.event==='infoDelivery'&&data.info){
      if(typeof data.info.playerState==='number'){
        if(data.info.playerState===1) setPlaying(true);
        if(data.info.playerState===2) setPlaying(false);
      }
    }
    if(data.type==='playback_update'&&data.payload){
      if(typeof data.payload.isPaused==='boolean') setPlaying(!data.payload.isPaused);
    }
  });

  if(iframe&&kind==='youtube'){
    iframe.addEventListener('load',function(){
      try{engine()&&engine().postMessage(JSON.stringify({event:'listening',id:1}),'*')}catch(e){}
    });
  }

  paintLcd();
  pulse();
})();
</script>`
}

export function renderSandDeck(payload: DeckPayload): string {
  if (!payload.tracks.length) return ''
  const id = `wvrld-deck-${++deckSeq}`
  const first = payload.tracks[0]
  const visibleEngine = payload.kind === 'youtube'
  const countLabel = payload.tracks.length > 1 ? `1/${payload.tracks.length}` : 'LIVE'
  const artist = first?.artist || payload.artist
  const art = first?.image || payload.image
  const tracksJson = escapeHtml(JSON.stringify(payload.tracks))

  return `${deckStyles()}
<div class="wvrld-deck" id="${id}" data-deck-kind="${payload.kind}" data-deck-type="${escapeHtml(payload.type)}" data-deck-tracks="${tracksJson}">
  <div class="wvrld-deck-face">
    <div class="wvrld-deck-screen">
      ${art ? `<img class="wvrld-deck-art" src="${escapeHtml(art)}" alt="" onerror="this.classList.add('img-hidden')">` : ''}
      <canvas class="wvrld-deck-viz" aria-hidden="true"></canvas>
      <div class="wvrld-deck-scan" aria-hidden="true"></div>
      <iframe class="wvrld-deck-engine${visibleEngine ? ' is-visible' : ''}" src="${escapeHtml(first.embedUrl)}" title="${escapeHtml(payload.title)}" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen tabindex="-1"${visibleEngine ? '' : ' aria-hidden="true"'}></iframe>
      <div class="wvrld-deck-lcd">
        <div class="wvrld-deck-meta">
          <span>${payload.kind === 'youtube' ? 'VIDEO' : payload.type.toUpperCase()}</span>
          <span data-deck-count>${countLabel}</span>
        </div>
        <div class="wvrld-deck-title" data-deck-title>${escapeHtml(first.title || payload.title)}</div>
        <div class="wvrld-deck-artist" data-deck-artist${artist ? '' : ' hidden'}>${escapeHtml(artist)}</div>
      </div>
    </div>
    <div class="wvrld-deck-transport">
      <button type="button" class="wvrld-deck-btn" data-deck-prev aria-label="Previous">⏮</button>
      <button type="button" class="wvrld-deck-btn" data-deck-play aria-label="Play" aria-pressed="false">▶</button>
      <button type="button" class="wvrld-deck-btn" data-deck-next aria-label="Next">⏭</button>
    </div>
    <div class="wvrld-deck-seek" aria-hidden="true"><div class="wvrld-deck-seek-fill"></div></div>
    <div class="wvrld-deck-stamp"><span>Sand Deck</span><span>01</span></div>
  </div>
  ${deckScript()}
</div>`
}

export async function buildSandDeck(rawUrl: string, preview?: DeckPreview | null): Promise<string | null> {
  const payload = await resolveDeckPayload(rawUrl, preview)
  if (!payload) return null
  return renderSandDeck(payload)
}
