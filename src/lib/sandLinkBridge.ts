/**
 * Injected into rendered Surf/object HTML so Like / Save / Click hooks can
 * talk to the parent Sand page (artifact CSP blocks fetch). Markers:
 *   <button data-sand-like="URL">…</button>
 *   <button data-sand-save="URL">…</button>
 *   <button data-sand-artifact-like>…</button>
 *   <button data-sand-artifact-save>…</button>
 *   <a data-sand-click="URL" href="URL">…</a>
 *   <h1 data-sand-click-count="URL">0</h1>  (shared click total from the host)
 *   <ol data-sand-leaderboard></ol>  (optional ranked list)
 *   <span data-sand-state="clicks">0</span>  (shared JSON memory)
 *   <button data-sand-increment="clicks">…</button>
 *   window.sand.state.get/set/increment/append/delete
 *
 * Count nodes may use .sand-like-count / .like-count (and save equivalents).
 */

export const SAND_LINK_BRIDGE_STYLE = `<style data-sand-link-bridge>
/* Flat host defaults — beat page “boxed” .ls-btn chrome until a rebuild. */
[data-sand-like],
[data-sand-save]{
  display:inline-flex !important;align-items:center;gap:4px;margin:0 !important;padding:0 !important;
  border:0 !important;border-radius:0 !important;background:transparent !important;
  box-shadow:none !important;color:rgba(243,238,247,.62) !important;
  font:600 13px/1 ui-sans-serif,system-ui,sans-serif;cursor:pointer;user-select:none;
}
[data-sand-like]:hover,
[data-sand-save]:hover{color:#fff !important}
[data-sand-like][data-sand-liked="1"],
[data-sand-save][data-sand-saved="1"],
[data-sand-like][aria-pressed="true"],
[data-sand-save][aria-pressed="true"]{color:#e7dbfc !important;background:transparent !important}
[data-sand-like] .sand-like-count,
[data-sand-like] .like-count,
[data-sand-save] .sand-save-count,
[data-sand-save] .save-count{font-variant-numeric:tabular-nums;opacity:.85;min-width:1ch}
[data-sand-leaderboard]{list-style:none;margin:0;padding:0}
[data-sand-leaderboard] li{
  display:grid;grid-template-columns:2ch minmax(0,1fr) auto;gap:10px;align-items:baseline;
  padding:8px 0;border-bottom:1px solid rgba(243,238,247,.1);
  color:rgba(243,238,247,.88);font:14px/1.35 ui-sans-serif,system-ui,sans-serif;
}
[data-sand-leaderboard] li span:last-child{font-variant-numeric:tabular-nums;opacity:.7;font-size:12px}
</style>`

export function sandLinkBridgeScript(artifactId: string) {
  const id = JSON.stringify(artifactId)
  return `<script data-sand-link-bridge>
(function(){
  var artifactId = ${id};
  var stats = {};
  var stateData = {};
  var statePending = {};
  var stateSeq = 0;

  function hostOrigin(){
    try {
      var origin = new URL(location.href).origin;
      return origin && origin !== 'null' ? origin : '';
    } catch (e) {
      return '';
    }
  }

  function postState(payload, requestId){
    parent.postMessage({
      source: 'sand-link-bridge',
      type: 'sand:state',
      artifactId: artifactId,
      requestId: requestId,
      op: payload.op,
      key: payload.key,
      value: payload.value,
      by: payload.by,
    }, '*');
  }

  function stateRequest(payload){
    return new Promise(function(resolve, reject){
      var requestId = 's' + (++stateSeq);
      var timer = setTimeout(function(){
        if (!statePending[requestId]) return;
        delete statePending[requestId];
        reject(new Error('State request timed out'));
      }, 8000);
      statePending[requestId] = {
        resolve: function(result){ clearTimeout(timer); resolve(result); },
        reject: function(err){ clearTimeout(timer); reject(err); },
      };
      var origin = hostOrigin();
      if (!origin || typeof fetch !== 'function') {
        postState(payload, requestId);
        return;
      }
      fetch(origin + '/api/artifacts/' + encodeURIComponent(artifactId) + '/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: payload.op,
          key: payload.key,
          value: payload.value,
          by: payload.by,
        }),
      }).then(function(res){
        return res.json().then(function(body){
          return { ok: res.ok, body: body || {} };
        }).catch(function(){
          return { ok: res.ok, body: {} };
        });
      }).then(function(result){
        if (!statePending[requestId]) return;
        if (!result.ok) {
          postState(payload, requestId);
          return;
        }
        var pending = statePending[requestId];
        delete statePending[requestId];
        if (result.body.data && typeof result.body.data === 'object') applyState(result.body.data);
        pending.resolve({ data: result.body.data || {}, value: result.body.value });
      }).catch(function(){
        if (!statePending[requestId]) return;
        postState(payload, requestId);
      });
    });
  }

  function pullState(){
    var origin = hostOrigin();
    if (!origin || typeof fetch !== 'function') return;
    fetch(origin + '/api/artifacts/' + encodeURIComponent(artifactId) + '/state')
      .then(function(res){ return res.ok ? res.json() : null; })
      .then(function(result){
        if (result && result.data && typeof result.data === 'object') applyState(result.data);
      })
      .catch(function(){});
  }

  function applyState(data){
    if (!data || typeof data !== 'object') return;
    stateData = data;
    document.querySelectorAll('[data-sand-state]').forEach(function(node){
      var key = node.getAttribute('data-sand-state') || '';
      if (!key) return;
      var val = data[key];
      var next;
      if (val == null) {
        var empty = node.getAttribute('data-sand-empty');
        next = empty != null ? empty : '0';
      } else if (typeof val === 'object') {
        return;
      } else {
        next = String(val);
      }
      if (node.textContent === next) return;
      node.textContent = next;
    });
    try {
      window.dispatchEvent(new CustomEvent('sand:state', { detail: { data: data } }));
    } catch (e) {}
  }

  function stateValue(result){
    return result && Object.prototype.hasOwnProperty.call(result, 'value')
      ? result.value
      : (result && result.data);
  }

  window.sand = window.sand || {};
  window.sand.state = {
    getAll: function(){ return stateRequest({ op: 'getAll' }).then(function(r){ return r.data; }); },
    get: function(key){ return stateRequest({ op: 'get', key: key }).then(stateValue); },
    set: function(key, value){ return stateRequest({ op: 'set', key: key, value: value }).then(stateValue); },
    increment: function(key, by){ return stateRequest({ op: 'increment', key: key, by: by }).then(stateValue); },
    append: function(key, value){ return stateRequest({ op: 'append', key: key, value: value }).then(stateValue); },
    delete: function(key){ return stateRequest({ op: 'delete', key: key }).then(stateValue); },
  };

  function esc(value){
    return String(value || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function nodesFor(attr, url){
    return Array.prototype.filter.call(document.querySelectorAll('[' + attr + ']'), function(node){
      return node.getAttribute(attr) === url;
    });
  }

  function ensureCount(node, kind){
    var countSel = kind === 'like'
      ? '.sand-like-count, .like-count'
      : '.sand-save-count, .save-count';
    if (node.querySelector(countSel)) return;
    var span = document.createElement('span');
    span.className = kind === 'like' ? 'sand-like-count like-count' : 'sand-save-count save-count';
    span.textContent = '0';
    node.appendChild(span);
  }

  function readCount(node, sel){
    if (!node) return 0;
    var count = node.querySelector(sel);
    var n = parseInt(count && count.textContent, 10);
    return isFinite(n) ? n : 0;
  }

  function optimisticArtifactToggle(kind, on){
    var likeBtn = document.querySelector('[data-sand-artifact-like]');
    var saveBtn = document.querySelector('[data-sand-artifact-save]');
    var likes = readCount(likeBtn, '.sand-like-count, .like-count');
    var saves = readCount(saveBtn, '.sand-save-count, .save-count');
    var liked = Boolean(likeBtn && likeBtn.getAttribute('data-sand-liked') === '1');
    var saved = Boolean(saveBtn && saveBtn.getAttribute('data-sand-saved') === '1');
    if (kind === 'like') {
      if (liked === on) return;
      liked = on;
      likes = Math.max(0, likes + (on ? 1 : -1));
    } else {
      if (saved === on) return;
      saved = on;
      saves = Math.max(0, saves + (on ? 1 : -1));
    }
    applyArtifactReact({ likes: likes, saves: saves, likedByMe: liked, savedByMe: saved });
  }

  function applyArtifactReact(data){
    var likes = data && data.likes ? data.likes : 0;
    var saves = data && data.saves ? data.saves : 0;
    var liked = Boolean(data && data.likedByMe);
    var saved = Boolean(data && data.savedByMe);
    document.querySelectorAll('[data-sand-artifact-like]').forEach(function(node){
      node.setAttribute('data-sand-liked', liked ? '1' : '0');
      node.setAttribute('aria-pressed', liked ? 'true' : 'false');
      node.classList.toggle('liked', liked);
      var count = node.querySelector('.sand-like-count, .like-count');
      if (count) {
        count.textContent = likes > 0 ? String(likes) : '';
        count.classList.toggle('is-empty', likes <= 0);
      }
    });
    document.querySelectorAll('[data-sand-artifact-save]').forEach(function(node){
      node.setAttribute('data-sand-saved', saved ? '1' : '0');
      node.setAttribute('aria-pressed', saved ? 'true' : 'false');
      node.classList.toggle('saved', saved);
      var count = node.querySelector('.sand-save-count, .save-count');
      if (count) {
        count.textContent = saves > 0 ? String(saves) : '';
        count.classList.toggle('is-empty', saves <= 0);
      }
    });
  }

  function enhance(){
    document.querySelectorAll('[data-sand-like]').forEach(function(node){
      if (node.dataset.sandLikeReady) return;
      node.dataset.sandLikeReady = '1';
      if (!node.getAttribute('type') && node.tagName === 'BUTTON') node.setAttribute('type','button');
      ensureCount(node, 'like');
      applyReact(node.getAttribute('data-sand-like') || '', 'like');
    });
    document.querySelectorAll('[data-sand-save]').forEach(function(node){
      if (node.dataset.sandSaveReady) return;
      node.dataset.sandSaveReady = '1';
      if (!node.getAttribute('type') && node.tagName === 'BUTTON') node.setAttribute('type','button');
      ensureCount(node, 'save');
      applyReact(node.getAttribute('data-sand-save') || '', 'save');
    });
    document.querySelectorAll('[data-sand-artifact-like]').forEach(function(node){
      if (node.dataset.sandLikeReady) return;
      node.dataset.sandLikeReady = '1';
      if (!node.getAttribute('type') && node.tagName === 'BUTTON') node.setAttribute('type','button');
      ensureCount(node, 'like');
    });
    document.querySelectorAll('[data-sand-artifact-save]').forEach(function(node){
      if (node.dataset.sandSaveReady) return;
      node.dataset.sandSaveReady = '1';
      if (!node.getAttribute('type') && node.tagName === 'BUTTON') node.setAttribute('type','button');
      ensureCount(node, 'save');
    });
  }

  function applyReact(url, kind){
    if (!url) return;
    var row = stats[url] || { likes: 0, saves: 0, clicks: 0, likedByMe: false, savedByMe: false };
    var attr = kind === 'like' ? 'data-sand-like' : 'data-sand-save';
    var flag = kind === 'like' ? 'data-sand-liked' : 'data-sand-saved';
    var on = kind === 'like' ? Boolean(row.likedByMe) : Boolean(row.savedByMe);
    var total = kind === 'like' ? (row.likes || 0) : (row.saves || 0);
    var countSel = kind === 'like'
      ? '.sand-like-count, .like-count'
      : '.sand-save-count, .save-count';
    nodesFor(attr, url).forEach(function(node){
      var count = node.querySelector(countSel);
      if (count) count.textContent = String(total);
      node.setAttribute(flag, on ? '1' : '0');
      node.setAttribute('aria-pressed', on ? 'true' : 'false');
      node.classList.toggle(kind === 'like' ? 'liked' : 'saved', on);
    });
  }

  function renderLeaderboard(){
    var boards = document.querySelectorAll('[data-sand-leaderboard]');
    if (!boards.length) return;
    var rows = Object.keys(stats).map(function(url){
      return {
        url: url,
        likes: stats[url].likes || 0,
        saves: stats[url].saves || 0,
        clicks: stats[url].clicks || 0,
      };
    }).filter(function(row){ return row.likes || row.saves || row.clicks; })
      .sort(function(a,b){
        return b.likes - a.likes || b.saves - a.saves || b.clicks - a.clicks;
      });
    boards.forEach(function(board){
      if (!rows.length) {
        board.innerHTML = '<li><span></span><span>No likes yet</span><span></span></li>';
        return;
      }
      board.innerHTML = rows.slice(0, 24).map(function(row, index){
        var host = '';
        try { host = new URL(row.url).hostname.replace(/^www\\./,''); } catch (e) { host = row.url; }
        return '<li><span>' + (index + 1) + '</span><span><a href="' + esc(row.url) + '" target="_blank" rel="noopener noreferrer" style="color:inherit">' + esc(host) + '</a></span><span>' + row.likes + '♥ · ' + row.saves + '★</span></li>';
      }).join('');
    });
  }

  function applyClicks(url){
    var row = stats[url] || { clicks: 0 };
    var total = row.clicks || 0;
    document.querySelectorAll('[data-sand-click-count]').forEach(function(node){
      if ((node.getAttribute('data-sand-click-count') || '') === url) {
        node.textContent = String(total);
      }
    });
  }

  function applyAll(){
    document.querySelectorAll('[data-sand-like]').forEach(function(node){
      applyReact(node.getAttribute('data-sand-like') || '', 'like');
    });
    document.querySelectorAll('[data-sand-save]').forEach(function(node){
      applyReact(node.getAttribute('data-sand-save') || '', 'save');
    });
    document.querySelectorAll('[data-sand-click-count]').forEach(function(node){
      applyClicks(node.getAttribute('data-sand-click-count') || '');
    });
    renderLeaderboard();
  }

  window.addEventListener('message', function(event){
    var data = event.data;
    if (!data || data.source !== 'sand-link-bridge') return;
    if (data.artifactId !== artifactId) return;
    if (data.type === 'sand:link-stats' && data.links) {
      stats = {};
      data.links.forEach(function(row){
        if (row && row.url) stats[row.url] = row;
      });
      applyAll();
    }
    if (data.type === 'sand:link-stat' && data.url) {
      stats[data.url] = {
        likes: data.likes || 0,
        saves: data.saves || 0,
        clicks: data.clicks || 0,
        likedByMe: Boolean(data.likedByMe),
        savedByMe: Boolean(data.savedByMe),
      };
      applyReact(data.url, 'like');
      applyReact(data.url, 'save');
      applyClicks(data.url);
      renderLeaderboard();
    }
    // Parent forwards physical ←/→ from the host window. Do not rely on the
    // page script alone — synthetic KeyboardEvents are easy to miss, and many
    // Surfs omit #pager-left / #pager-right.
    if (data.type === 'sand:state-result') {
      if (data.data && !data.error) applyState(data.data);
      var pending = data.requestId && statePending[data.requestId];
      if (pending) {
        delete statePending[data.requestId];
        if (data.error) pending.reject(new Error(data.error));
        else pending.resolve({ data: data.data || {}, value: data.value });
      }
    }
    if (data.type === 'sand:artifact-reactions') {
      applyArtifactReact(data);
    }
    if (data.type === 'sand:page-nav') {
      navigatePages(Number(data.delta) || 0);
    }
  });

  function selectedIndex(rows){
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].classList.contains('selected') || rows[i].getAttribute('aria-current') === 'true') {
        return i;
      }
    }
    var zones = document.querySelectorAll('.player-mediazone');
    for (var z = 0; z < zones.length; z++) {
      if (!zones[z].hidden && zones[z].getAttribute('hidden') == null) {
        var page = zones[z].getAttribute('data-page');
        if (page != null && page !== '') return Number(page) || z;
        return z;
      }
    }
    return 0;
  }

  function applySelection(page, rows){
    var n = rows.length;
    if (!n) return;
    if (page < 0) page = n - 1;
    if (page >= n) page = 0;
    for (var i = 0; i < n; i++) {
      var on = i === page;
      rows[i].classList.toggle('selected', on);
      if (on) rows[i].setAttribute('aria-current', 'true');
      else rows[i].removeAttribute('aria-current');
    }
    var zones = document.querySelectorAll('.player-mediazone');
    for (var z = 0; z < zones.length; z++) {
      var zone = zones[z];
      var idx = zone.hasAttribute('data-page') ? Number(zone.getAttribute('data-page')) : z;
      var show = idx === page;
      zone.hidden = !show;
      if (show) {
        zone.removeAttribute('hidden');
        if (zone.style.display === 'none') zone.style.display = '';
      } else {
        zone.setAttribute('hidden', '');
      }
    }
    var pagerText = document.getElementById('pager-text');
    if (pagerText) pagerText.textContent = (page + 1) + '/' + n;
  }

  function navigatePages(delta){
    if (!delta) return;
    var rows = Array.prototype.slice.call(document.querySelectorAll('.player-index-row'));
    if (rows.length) {
      var next = (selectedIndex(rows) + delta + rows.length) % rows.length;
      // Prefer a real row click so the page script's goTo/sel stay in sync.
      try { rows[next].click(); } catch (e) { /* ignore */ }
      if (!rows[next].classList.contains('selected') && rows[next].getAttribute('aria-current') !== 'true') {
        applySelection(next, rows);
      }
      return;
    }
    var pager = document.getElementById(delta < 0 ? 'pager-left' : 'pager-right');
    if (pager) {
      pager.click();
      return;
    }
    var keys = document.querySelectorAll('.surf-pager-key');
    if (keys.length >= 2) {
      (delta < 0 ? keys[0] : keys[keys.length - 1]).click();
      return;
    }
    var key = delta < 0 ? 'ArrowLeft' : 'ArrowRight';
    window.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true }));
  }

  function incrementKey(key){
    if (!key) return;
    var current = typeof stateData[key] === 'number' && isFinite(stateData[key])
      ? stateData[key]
      : 0;
    var optimistic = {};
    for (var k in stateData) optimistic[k] = stateData[k];
    optimistic[key] = current + 1;
    applyState(optimistic);
    window.sand.state.increment(key);
  }

  // Capture so object scripts that stopPropagation still persist the count.
  document.addEventListener('click', function(event){
    var inc = event.target && event.target.closest && event.target.closest('[data-sand-increment]');
    if (!inc) return;
    incrementKey(inc.getAttribute('data-sand-increment') || '');
  }, true);

  document.addEventListener('click', function(event){
    var artifactLike = event.target && event.target.closest && event.target.closest('[data-sand-artifact-like]');
    if (artifactLike) {
      event.preventDefault();
      event.stopPropagation();
      var artifactLikeOn = artifactLike.getAttribute('data-sand-liked') !== '1';
      optimisticArtifactToggle('like', artifactLikeOn);
      parent.postMessage({
        source: 'sand-link-bridge',
        type: 'sand:artifact-like',
        artifactId: artifactId,
        on: artifactLikeOn,
      }, '*');
      return;
    }
    var artifactSave = event.target && event.target.closest && event.target.closest('[data-sand-artifact-save]');
    if (artifactSave) {
      event.preventDefault();
      event.stopPropagation();
      var artifactSaveOn = artifactSave.getAttribute('data-sand-saved') !== '1';
      optimisticArtifactToggle('save', artifactSaveOn);
      parent.postMessage({
        source: 'sand-link-bridge',
        type: 'sand:artifact-save',
        artifactId: artifactId,
        on: artifactSaveOn,
      }, '*');
      return;
    }
    var like = event.target && event.target.closest && event.target.closest('[data-sand-like]');
    if (like) {
      event.preventDefault();
      event.stopPropagation();
      var likeUrl = like.getAttribute('data-sand-like') || '';
      if (!likeUrl) return;
      var likeOn = like.getAttribute('data-sand-liked') !== '1';
      parent.postMessage({
        source: 'sand-link-bridge',
        type: 'sand:link-like',
        artifactId: artifactId,
        url: likeUrl,
        on: likeOn,
      }, '*');
      return;
    }
    var save = event.target && event.target.closest && event.target.closest('[data-sand-save]');
    if (save) {
      event.preventDefault();
      event.stopPropagation();
      var saveUrl = save.getAttribute('data-sand-save') || '';
      if (!saveUrl) return;
      var saveOn = save.getAttribute('data-sand-saved') !== '1';
      parent.postMessage({
        source: 'sand-link-bridge',
        type: 'sand:link-save',
        artifactId: artifactId,
        url: saveUrl,
        on: saveOn,
      }, '*');
      return;
    }
    var clickable = event.target && event.target.closest && event.target.closest('[data-sand-click], a.open-link-btn[href], a[data-sand-track]');
    if (!clickable) return;
    var clickUrl = clickable.getAttribute('data-sand-click')
      || clickable.getAttribute('data-sand-track')
      || clickable.getAttribute('href')
      || '';
    if (!/^https?:\\/\\//i.test(clickUrl)) return;
    if (!stats[clickUrl]) stats[clickUrl] = { likes: 0, saves: 0, clicks: 0, likedByMe: false, savedByMe: false };
    stats[clickUrl].clicks = (stats[clickUrl].clicks || 0) + 1;
    applyClicks(clickUrl);
    parent.postMessage({
      source: 'sand-link-bridge',
      type: 'sand:link-click',
      artifactId: artifactId,
      url: clickUrl,
    }, '*');
  }, true);

  enhance();
  pullState();
  parent.postMessage({
    source: 'sand-link-bridge',
    type: 'sand:link-ready',
    artifactId: artifactId,
  }, '*');
})();
</script>`
}

/** Wire Like/Save/Click bridge into a rendered artifact document. */
export function injectSandLinkBridge(source: string, artifactId: string) {
  if (!artifactId || !source) return source
  const assets = `${SAND_LINK_BRIDGE_STYLE}${sandLinkBridgeScript(artifactId)}`
  if (/<\/head>/i.test(source)) {
    return source.replace(/<\/head>/i, `${assets}</head>`)
  }
  if (/<\/body>/i.test(source)) {
    return source.replace(/<\/body>/i, `${assets}</body>`)
  }
  return `${source}${assets}`
}
