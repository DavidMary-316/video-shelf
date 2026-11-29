/* Video Shelf behaviour. Loaded by index.html after the page markup and after links.js, so every element and helper it uses already exists. */
(function () {
  var VERSION = '0.15.0';
  var KEY = 'video-shelf-v1', OKEY = 'video-shelf-opts-v1', LKEY = 'video-shelf-last-v1', PKEY = 'video-shelf-pos-v1';
  var items = [], current = -1;
  var visible = [];  /* the videos the list currently shows (after the channel and text filters); Previous / Next step through these */
  var hist = [];     /* videos already played in shuffle mode, so Previous can go back */
  var selecting = false, selected = new Set(); /* "Select videos" mode in the Manage menu, and the videos ticked so far */
  var rowEls = new Map(); /* item -> { li, cb, title, meta, star, x } for the rows currently drawn, so they can be updated in place */
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function mkBtn(text, cls) { var b = el('button', cls, text); b.type = 'button'; return b; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* Link reading lives in links.js. */
  var parseLink = VS.parseLink, embedUrl = VS.embedUrl, origUrl = VS.origUrl, parseTextList = VS.parseTextList;

  /* Play options, remembered in this browser. Auto-play mode: 'off' (stop after each video), 'order' (next video in the list) or 'shuffle'
     (a random one). opts.auto and opts.shuffle are just handy yes/no versions of the mode. Older versions stored two separate checkboxes,
     which are converted. opts.rw is "remove videos after I watch them". */
  var opts = { mode: 'off', auto: false, shuffle: false, rw: false };
  function applyMode(m) { opts.mode = m; opts.auto = m !== 'off'; opts.shuffle = m === 'shuffle'; }
  try {
    var oj = JSON.parse(localStorage.getItem(OKEY));
    if (oj) {
      applyMode(oj.mode === 'order' || oj.mode === 'shuffle' ? oj.mode : (oj.shuffle ? 'shuffle' : (oj.auto ? 'order' : 'off')));
      opts.rw = !!oj.rw;
    }
  } catch (e) {}
  function saveOpts() { try { localStorage.setItem(OKEY, JSON.stringify({ mode: opts.mode, rw: opts.rw })); } catch (e) {} }

  /* The version shown at the bottom of the page. */
  var verEl = $('version');
  if (verEl) verEl.textContent = 'Video Shelf v' + VERSION;

  /* Channel dropdown, placed just above the filter box. It also holds the "Favorites" choice. It stays hidden until there is something to pick. */
  var chanSel = document.createElement('select');
  chanSel.className = 'field'; chanSel.id = 'chan'; chanSel.hidden = true;
  chanSel.setAttribute('aria-label', 'Filter by channel or favorites');
  $('filter').parentNode.insertBefore(chanSel, $('filter'));

  function load() {
    try { var raw = localStorage.getItem(KEY); if (raw) { var a = JSON.parse(raw); if (Array.isArray(a)) items = a.filter(valid); } } catch (e) {}
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
  function valid(it) {
    return it && typeof it.ref === 'string' && /^(yt|vimeo|list)$/.test(it.kind) && /^[A-Za-z0-9_-]{2,64}$/.test(it.ref);
  }

  function label(it) { return it.title || (it.kind === 'vimeo' ? 'Vimeo ' : it.kind === 'list' ? 'Playlist ' : 'Video ') + it.ref; }
  function metaText(it) {
    var k = it.kind === 'yt' ? 'YouTube' : it.kind === 'list' ? 'YouTube playlist' : 'Vimeo';
    return it.channel ? k + ' \u00b7 ' + it.channel : k;
  }

  /* Look up the creator's real title and channel name for a video via oEmbed (no key needed). The title is only filled in when none was typed.
     channel === undefined means "not looked up yet"; an empty string means "looked up, nothing available" (private or removed videos). */
  var tried = {}, pending = [], running = 0, saveTimer = null;
  function fetchTitle(it) {
    if (!it || (it.title && it.channel !== undefined) || tried[it.kind + it.ref]) return;
    tried[it.kind + it.ref] = true;
    pending.push(it);
    pump();
  }
  /* At most 4 lookups at once, so a 450 video import does not flood the network. */
  function pump() {
    while (running < 4 && pending.length) { running++; lookup(pending.shift()); }
  }
  function lookup(it) {
    var q = it.kind === 'yt'
      ? 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + it.ref)
      : it.kind === 'list'
        ? 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/playlist?list=' + it.ref)
        : 'https://vimeo.com/api/oembed.json?url=' + encodeURIComponent('https://vimeo.com/' + it.ref);
    fetch(q).then(function (r) {
      /* A definite "no" (private, removed, embedding off) is remembered; a network failure is retried on the next visit. */
      return r.ok ? r.json() : (r.status === 401 || r.status === 403 || r.status === 404 ? {} : null);
    }).then(function (d) {
      if (!d) return;
      if (!it.title && d.title) it.title = String(d.title).slice(0, 140);
      it.channel = d.author_name ? String(d.author_name).slice(0, 100) : '';
      if (items[current] === it) $('nowTitle').textContent = label(it);
      /* Update just this row's text. The list is never rebuilt here, so scrolling is not interrupted. */
      var r = rowEls.get(it);
      if (r) { r.title.textContent = label(it); r.meta.textContent = metaText(it); r.x.setAttribute('aria-label', 'Remove ' + label(it)); setStar(r.star, it); }
      if (it === resumeItem) updateResume();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(save, 400);
      scheduleChannels();
    }).catch(function () {}).then(function () { running--; pump(); });
  }
  function fetchAllTitles() { items.forEach(fetchTitle); }

  /* Rebuilds the channel dropdown from the shelf: "All channels", then Favorites (when there are any), then channels with the most videos first.
     Keeps the current pick if it still exists. The "remove a channel" choice in the Manage menu is rebuilt at the same time. */
  function addOpt(sel, value, text) {
    var o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o);
  }
  function updateChannels() {
    var counts = {}, none = 0, favs = 0, keep = chanSel.value;
    items.forEach(function (it) {
      if (it.fav) favs++;
      if (it.channel) counts[it.channel] = (counts[it.channel] || 0) + 1; else none++;
    });
    var names = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    chanSel.textContent = '';
    addOpt(chanSel, '', 'All channels (' + items.length + ')');
    if (favs) addOpt(chanSel, '__fav__', '\u2605 Favorites (' + favs + ')');
    names.forEach(function (n) { addOpt(chanSel, n, n + ' (' + counts[n] + ')'); });
    if (none) addOpt(chanSel, '__none__', 'Unknown channel (' + none + ')');
    chanSel.value = keep;
    if (chanSel.value !== keep) { chanSel.value = ''; renderList($('filter').value); }
    chanSel.hidden = !names.length && !favs;
    fillDelSel(counts, names, none, favs);
  }
  /* Titles arrive in bursts, so the dropdown is refreshed once things settle, and never while it is open. */
  var chanTimer = null;
  function scheduleChannels() {
    clearTimeout(chanTimer);
    chanTimer = setTimeout(function () {
      if (document.activeElement === chanSel || document.activeElement === delSel) { scheduleChannels(); return; }
      updateChannels();
    }, 800);
  }
  chanSel.addEventListener('change', function () { renderList($('filter').value); });

  /* Favorites: the star on a row marks a video as a favorite (saved with the video, and included in exports). */
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.9z"/></svg>';
  function setStar(btn, it) {
    btn.classList.toggle('on', !!it.fav);
    btn.setAttribute('aria-pressed', it.fav ? 'true' : 'false');
    btn.setAttribute('aria-label', (it.fav ? 'Remove from favorites: ' : 'Add to favorites: ') + label(it));
    btn.title = it.fav ? 'Remove from favorites' : 'Add to favorites';
  }
  function toggleFav(it) {
    if (it.fav) delete it.fav; else it.fav = true;
    save();
    updateChannels();
    if (chanSel.value === '__fav__') { renderList($('filter').value); return; } /* an un-starred video leaves the Favorites view */
    var r = rowEls.get(it);
    if (r) setStar(r.star, it);
  }

  /* Moves the highlight to the playing item without touching the rest of the list. */
  function setActive() {
    var cur = items[current];
    rowEls.forEach(function (r, it) { r.li.classList.toggle('on', it === cur); });
  }

  /* "Back to player" button: shown on phones while a video is playing and the player has scrolled out of view. */
  var toPlayer = $('toPlayer'), screenVisible = true, phoneMq = window.matchMedia('(max-width: 860px)');
  function updateToPlayer() { toPlayer.hidden = !(current >= 0 && !screenVisible && phoneMq.matches); }

  /* Auto-play button under the player: one square button that cycles off, then in order, then shuffle, then off again.
     The icon shows the current mode: a circle with a bar (off), a loop (in order), crossing arrows (shuffle). */
  var ICONS = {
    off: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/></svg>',
    order: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11V9a3 3 0 0 1 3-3h11"/><path d="M16 3l3 3-3 3"/><path d="M20 13v2a3 3 0 0 1-3 3H6"/><path d="M8 21l-3-3 3-3"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h2.5c2.5 0 4 1.2 5.4 3.4l2.2 3.2c1.4 2.2 2.9 3.4 5.4 3.4H21"/><path d="M3 17h2.5c1.9 0 3.2-.7 4.3-2.1l.4-.5"/><path d="M13.8 9.8c1.2-1.6 2.6-2.8 4.7-2.8H21"/><path d="M18 4l3 3-3 3"/><path d="M18 14l3 3-3 3"/></svg>'
  };
  var MODES = ['off', 'order', 'shuffle'];
  var MODE_NAMES = { off: 'Auto-play off', order: 'Auto-play in order', shuffle: 'Auto-play shuffle' };
  var optsRow = document.createElement('div'), optsLabel = document.createElement('span'), modeBtn = document.createElement('button');
  optsRow.className = 'nav'; optsLabel.className = 'hintline'; optsLabel.textContent = 'Auto-play';
  modeBtn.type = 'button'; modeBtn.className = 'mode-btn';
  optsRow.appendChild(optsLabel); optsRow.appendChild(modeBtn);
  $('now').parentNode.insertBefore(optsRow, $('now').nextSibling);
  function renderMode() {
    modeBtn.innerHTML = ICONS[opts.mode];
    modeBtn.classList.toggle('on', opts.mode !== 'off');
    modeBtn.title = MODE_NAMES[opts.mode];
    modeBtn.setAttribute('aria-label', MODE_NAMES[opts.mode] + '. Press to change.');
  }
  modeBtn.addEventListener('click', function () {
    applyMode(MODES[(MODES.indexOf(opts.mode) + 1) % MODES.length]);
    hist = [];
    saveOpts(); renderMode(); updateNav();
  });
  renderMode();

  /* Previous / Next step through the videos the list is showing, so a channel or favorites filter makes them stay inside that set.
     In shuffle mode, Next picks a random video from the same set and Previous goes back through what was played. */
  function updateNav() {
    var cur = items[current], pos = visible.indexOf(cur);
    if (opts.shuffle) {
      $('prev').disabled = !hist.length;
      $('next').disabled = visible.filter(function (x) { return x !== cur; }).length === 0;
    } else {
      $('prev').disabled = pos < 0 ? !visible.length : pos <= 0;
      $('next').disabled = pos < 0 ? !visible.length : pos >= visible.length - 1;
    }
  }
  function step(dir) {
    var cur = items[current], pos = visible.indexOf(cur), target = null;
    if (opts.shuffle && dir > 0) {
      var pool = visible.filter(function (x) { return x !== cur; });
      target = pool[Math.floor(Math.random() * pool.length)];
      if (target && cur) { hist.push(cur); if (hist.length > 50) hist.shift(); }
    } else if (opts.shuffle) {
      while (hist.length && !target) { var h = hist.pop(); if (items.indexOf(h) >= 0) target = h; }
    } else {
      target = visible[pos < 0 ? (dir > 0 ? 0 : visible.length - 1) : pos + dir];
    }
    if (target) play(items.indexOf(target));
  }

  /* Where the video is up to. The YouTube and Vimeo players report their time through the page's message channel, and the page keeps the
     latest value (written to this browser every few seconds) so "Play last video" can carry on from there. Only the last video is kept. */
  var pos = { k: null, t: 0 }, posSaved = 0;
  function writePosition() {
    posSaved = Date.now();
    if (pos.k) { try { localStorage.setItem(PKEY, JSON.stringify(pos)); } catch (e) {} }
  }
  function notePosition(t, dur) {
    var it = items[current];
    if (!it || typeof t !== 'number' || t < 0) return;
    if (dur && t > dur - 10) t = 0; /* nearly finished: start over next time */
    pos = { k: it.kind + ':' + it.ref, t: Math.floor(t) };
    if (Date.now() - posSaved > 5000) writePosition();
  }
  function savedTime(it) {
    try {
      var p = JSON.parse(localStorage.getItem(PKEY));
      if (p && p.k === it.kind + ':' + it.ref && p.t >= 5) return p.t;
    } catch (e) {}
    return 0;
  }
  function fmtTime(s) {
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return h ? h + ':' + p2(m) + ':' + p2(x) : m + ':' + p2(x);
  }
  window.addEventListener('pagehide', writePosition);
  document.addEventListener('visibilitychange', function () { if (document.hidden) writePosition(); });

  /* Detect the end of a video so auto-play can move on, and follow the playing time. The player inside the frame is not always ready
     the moment the frame loads, so the request to listen is repeated for a few seconds. Playlists are skipped. Some phones refuse
     to start a video without a tap, in which case the next video waits for one. */
  var endTimer = null, endHandled = null;
  function listenForEnd(f, it) {
    clearInterval(endTimer);
    if (it.kind !== 'yt' && it.kind !== 'vimeo') return;
    var tries = 0;
    function send() {
      if (f !== $('screen').querySelector('iframe') || ++tries > 48) { clearInterval(endTimer); return; }
      try {
        if (it.kind === 'yt') {
          f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
          f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' }), '*');
        } else {
          f.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: 'finish' }), '*');
          f.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: 'timeupdate' }), '*');
        }
      } catch (e) {}
    }
    send();
    endTimer = setInterval(send, 250);
  }
  window.addEventListener('message', function (e) {
    var f = $('screen').querySelector('iframe');
    if (!f || e.source !== f.contentWindow) return;
    var d = e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (err) { return; } }
    if (!d) return;
    if (d.event === 'infoDelivery' && d.info && typeof d.info.currentTime === 'number') notePosition(d.info.currentTime, d.info.duration);
    else if (d.event === 'timeupdate' && d.data) notePosition(d.data.seconds, d.data.duration);
    var ended = (d.event === 'onStateChange' && d.info === 0) || (d.event === 'infoDelivery' && d.info && d.info.playerState === 0) || d.event === 'finish';
    if (!ended || endHandled === f) return;
    endHandled = f;
    var done = items[current];
    notePosition(0); writePosition(); /* a finished video starts from the beginning next time */
    if (opts.auto) step(1);
    /* "Remove videos after I watch them": the finished video leaves the shelf (favorites are kept). Undo is offered as usual. */
    if (opts.rw && done && !done.fav) removeMany([done]);
  });

  /* When nothing is playing, offer to play the video that was playing last time, from where it was left. */
  var resumeBtn = document.createElement('button'), resumeItem = null;
  resumeBtn.type = 'button'; resumeBtn.className = 'btn'; resumeBtn.hidden = true;
  $('empty').appendChild(resumeBtn);
  function updateResume() {
    var k = null, t = 0;
    resumeItem = null;
    if (current < 0) {
      try { k = localStorage.getItem(LKEY); } catch (e) {}
      if (k) resumeItem = items.filter(function (x) { return x.kind + ':' + x.ref === k; })[0] || null;
    }
    resumeBtn.hidden = !resumeItem;
    if (resumeItem) {
      t = savedTime(resumeItem);
      resumeBtn.textContent = 'Play last video' + (t ? ' from ' + fmtTime(t) : '') + ': ' + label(resumeItem).slice(0, 60);
    }
  }
  resumeBtn.addEventListener('click', function () { if (resumeItem) play(items.indexOf(resumeItem), savedTime(resumeItem)); });

  function play(i, at) {
    if (i < 0 || i >= items.length) return;
    writePosition(); /* keep where the previous video was up to */
    current = i;
    var it = items[i], screen = $('screen'), old = screen.querySelector('iframe');
    if (old) old.remove();
    $('empty').hidden = true;
    var f = document.createElement('iframe'), src = embedUrl(at ? { kind: it.kind, ref: it.ref, start: Math.floor(at) } : it);
    if (it.kind === 'vimeo' && at) src += '#t=' + Math.floor(at) + 's';
    if (it.kind === 'yt') src += '&enablejsapi=1' + (/^https?:$/.test(location.protocol) ? '&origin=' + encodeURIComponent(location.origin) : '');
    f.src = src;
    f.title = label(it);
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    screen.appendChild(f);
    listenForEnd(f, it);
    $('now').hidden = false;
    $('nowTitle').textContent = label(it);
    $('orig').href = origUrl(it);
    try { localStorage.setItem(LKEY, it.kind + ':' + it.ref); } catch (e) {}
    updateNav();
    setActive();
    updateToPlayer();
  }
  function stop() {
    var old = $('screen').querySelector('iframe');
    if (old) old.remove();
    clearInterval(endTimer);
    $('empty').hidden = false; $('now').hidden = true; current = -1;
    setActive();
    updateToPlayer();
    updateResume();
  }

  /* Rebuilds the list. Only used when the set of rows changes (add, remove, import, filter), never for play or title updates. */
  function renderList(query) {
    var ul = $('list'), keep = ul.scrollTop;
    ul.textContent = '';
    rowEls = new Map();
    var q = String(query || '').trim().toLowerCase(), ch = chanSel.value;
    var shown = items.filter(function (it) {
      if (ch === '__fav__') { if (!it.fav) return false; }
      else if (ch && (ch === '__none__' ? it.channel : it.channel !== ch)) return false;
      return !q || (label(it) + ' ' + it.ref + ' ' + (it.channel || '')).toLowerCase().indexOf(q) !== -1;
    });
    visible = shown;
    if (selecting) { /* only videos that are on screen can stay ticked, so "Remove" never includes something out of sight */
      var shownSet = new Set(shown);
      selected.forEach(function (it) { if (!shownSet.has(it)) selected.delete(it); });
      updateSelBar();
    }
    if (current >= 0) updateNav();
    updateResume();
    $('count').textContent = items.length
      ? ((q || ch) && shown.length !== items.length ? '(' + shown.length + ' of ' + items.length + ')' : '(' + items.length + ')')
      : '';
    if (!items.length) {
      var p = document.createElement('li'); p.className = 'none'; p.textContent = 'No videos yet. Paste a link above to start your shelf.'; ul.appendChild(p); return;
    }
    if (!shown.length) {
      var e = document.createElement('li'); e.className = 'none'; e.textContent = 'Nothing matches that filter.'; ul.appendChild(e); return;
    }
    var cur = items[current];
    shown.forEach(function (it) {
      var li = document.createElement('li'); li.className = 'row' + (it === cur ? ' on' : '');
      var cb = null;
      if (selecting) {
        li.className += ' sel' + (selected.has(it) ? ' picked' : '');
        cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'pickbox'; cb.checked = selected.has(it);
        cb.setAttribute('aria-label', 'Select ' + label(it));
        cb.addEventListener('change', function () { toggleSel(it, cb.checked); });
        li.appendChild(cb);
      }
      var b = document.createElement('button'); b.type = 'button'; b.className = 'pick';
      var th;
      if (it.kind === 'yt') { th = document.createElement('img'); th.className = 'thumb'; th.alt = ''; th.loading = 'lazy'; th.src = 'https://i.ytimg.com/vi/' + it.ref + '/mqdefault.jpg'; th.onerror = function () { th.replaceWith(blank(it)); }; }
      else th = blank(it);
      var box = document.createElement('div');
      var t = document.createElement('div'); t.className = 'title'; t.textContent = label(it);
      var m = document.createElement('div'); m.className = 'meta'; m.textContent = metaText(it);
      box.appendChild(t); box.appendChild(m); b.appendChild(th); b.appendChild(box);
      b.addEventListener('click', function () {
        if (selecting) { toggleSel(it, !selected.has(it)); return; }
        var i = items.indexOf(it); if (i >= 0) play(i);
      });
      var acts = document.createElement('div'); acts.className = 'acts';
      var star = document.createElement('button'); star.type = 'button'; star.className = 'star'; star.innerHTML = STAR; setStar(star, it);
      star.addEventListener('click', function () { toggleFav(it); });
      var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + label(it));
      x.addEventListener('click', function () { removeMany([it]); });
      acts.appendChild(star); acts.appendChild(x);
      li.appendChild(b); li.appendChild(acts); ul.appendChild(li);
      rowEls.set(it, { li: li, cb: cb, title: t, meta: m, star: star, x: x });
    });
    ul.scrollTop = keep;
  }
  function blank(it) { var d = document.createElement('div'); d.className = 'thumb blank'; d.textContent = it.kind === 'vimeo' ? 'Vimeo' : 'List'; return d; }

  /* Undo for delete: the most recent removal (one video, or a whole batch) can be put back for a few seconds, each video in its old place. */
  var toast = document.createElement('div'), toastText = document.createElement('span'), toastBtn = document.createElement('button');
  toast.className = 'toast'; toast.setAttribute('role', 'status'); toast.hidden = true;
  toastBtn.type = 'button'; toastBtn.textContent = 'Undo';
  toast.appendChild(toastText); toast.appendChild(toastBtn); document.body.appendChild(toast);
  var undoInfo = null, toastTimer = null;
  function hideToast() { clearTimeout(toastTimer); toast.hidden = true; undoInfo = null; }
  function showUndo(entries, playing) {
    undoInfo = { entries: entries, playing: playing };
    toastText.textContent = entries.length === 1 ? 'Removed \u201c' + label(entries[0].item) + '\u201d' : 'Removed ' + entries.length + ' videos';
    toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, entries.length > 1 ? 15000 : 8000);
  }
  toastBtn.addEventListener('click', function () {
    var u = undoInfo;
    if (!u) return;
    hideToast();
    var curItem = items[current];
    u.entries.forEach(function (en) { items.splice(Math.min(en.index, items.length), 0, en.item); }); /* oldest position first, so each lands where it was */
    current = curItem ? items.indexOf(curItem) : -1;
    save(); updateChannels(); renderList($('filter').value); checkBackup();
    if (u.playing) play(items.indexOf(u.playing));
  });

  /* Removes one or many videos at once (the x button, a channel, the ticked videos, everything, or a video that has been watched). */
  function removeMany(list) {
    var set = new Set(list), curItem = items[current], entries = [];
    items.forEach(function (it, i) { if (set.has(it)) entries.push({ item: it, index: i }); });
    if (!entries.length) return;
    var playing = curItem && set.has(curItem) ? curItem : null;
    items = items.filter(function (it) { return !set.has(it); });
    entries.forEach(function (en) { selected.delete(en.item); });
    save();
    if (playing) stop(); else current = curItem ? items.indexOf(curItem) : -1;
    updateChannels();
    renderList($('filter').value);
    updateSelBar();
    showUndo(entries, playing);
  }
  function say(text, err) { var m = $('msg'); m.textContent = text; m.className = 'msg' + (err ? ' err' : ''); }

  /* The "Are you sure?" box shown over the page before anything is removed. */
  var modal = el('div', 'modal'), dlg = el('div', 'dialog'), dTitle = el('h3'), dText = el('p'), dActs = el('div', 'dactions');
  var dExport = mkBtn('Export backup first', 'btn ghost export'), dCancel = mkBtn('Cancel', 'btn ghost'), dGo = mkBtn('Remove', 'btn danger solid'), pendingAct = null;
  modal.hidden = true; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  dActs.appendChild(dExport); dActs.appendChild(dCancel); dActs.appendChild(dGo);
  dlg.appendChild(dTitle); dlg.appendChild(dText); dlg.appendChild(dActs); modal.appendChild(dlg); document.body.appendChild(modal);
  function askConfirm(title, text, goText, fn, withExport) {
    dTitle.textContent = title; dText.textContent = text; dGo.textContent = goText; dExport.hidden = !withExport;
    dlg.setAttribute('aria-label', title);
    pendingAct = fn; modal.hidden = false; dCancel.focus();
  }
  function closeConfirm() { pendingAct = null; modal.hidden = true; }
  dGo.addEventListener('click', function () { var f = pendingAct; closeConfirm(); if (f) f(); });
  dCancel.addEventListener('click', closeConfirm);
  dExport.addEventListener('click', function () { $('exportBtn').click(); });
  modal.addEventListener('click', function (e) { if (e.target === modal) closeConfirm(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeConfirm(); });

  /* The Manage menu, opened from the button beside "Saved videos". Each group of controls has its own heading:
     the automatic switch, remove a channel, choose videos to remove, and delete everything (last, on its own). Every removal asks first and can be undone. */
  var lab = document.querySelector('label[for="filter"]'), head = el('div', 'listhead'), manageBtn = mkBtn('Manage', 'btn ghost small');
  lab.parentNode.insertBefore(head, lab); head.appendChild(lab); head.appendChild(manageBtn);
  manageBtn.setAttribute('aria-expanded', 'false');
  var menu = el('div', 'manage');
  menu.hidden = true;
  head.parentNode.insertBefore(menu, head.nextSibling);
  function openMenu() { menu.hidden = false; manageBtn.textContent = 'Close'; manageBtn.setAttribute('aria-expanded', 'true'); }
  function closeMenu() { menu.hidden = true; manageBtn.textContent = 'Manage'; manageBtn.setAttribute('aria-expanded', 'false'); }
  manageBtn.addEventListener('click', function () { if (menu.hidden) openMenu(); else closeMenu(); });
  function section(title, hint, danger) {
    var s = el('section', 'msec' + (danger ? ' danger' : ''));
    s.appendChild(el('h3', '', title));
    if (hint) s.appendChild(el('p', 'hintline', hint));
    menu.appendChild(s);
    return s;
  }

  var sAuto = section('Automatic');
  var rwLabel = el('label', 'switch'), rwInput = document.createElement('input');
  rwInput.type = 'checkbox'; rwInput.checked = opts.rw;
  rwLabel.appendChild(rwInput); rwLabel.appendChild(el('span', '', 'Remove videos after I watch them'));
  sAuto.appendChild(rwLabel);
  sAuto.appendChild(el('p', 'hintline', 'A video leaves the shelf when it finishes playing. Favorites are kept. Works for YouTube and Vimeo videos, not playlists or live streams.'));
  rwInput.addEventListener('change', function () { opts.rw = rwInput.checked; saveOpts(); });

  var sChan = section('Remove a channel', 'Takes every video from one channel off the shelf.');
  var delRow = el('div', 'inline'), delSel = el('select', 'field'), delBtn = mkBtn('Remove', 'btn danger');
  delSel.setAttribute('aria-label', 'Channel to remove'); delBtn.disabled = true;
  delRow.appendChild(delSel); delRow.appendChild(delBtn); sChan.appendChild(delRow);
  function groupItems(v) {
    return items.filter(function (it) { return v === '__fav__' ? it.fav : v === '__none__' ? !it.channel : it.channel === v; });
  }
  function fillDelSel(counts, names, none, favs) {
    var keep = delSel.value;
    delSel.textContent = '';
    addOpt(delSel, '', 'Choose a channel\u2026');
    if (favs) addOpt(delSel, '__fav__', '\u2605 Favorites (' + favs + ')');
    names.forEach(function (n) { addOpt(delSel, n, n + ' (' + counts[n] + ')'); });
    if (none) addOpt(delSel, '__none__', 'Unknown channel (' + none + ')');
    delSel.value = keep;
    if (delSel.value !== keep) delSel.value = '';
    delBtn.disabled = !delSel.value;
  }
  delSel.addEventListener('change', function () { delBtn.disabled = !delSel.value; });
  delBtn.addEventListener('click', function () {
    var g = groupItems(delSel.value), name = delSel.options[delSel.selectedIndex].text.replace(/ \(\d+\)$/, '');
    if (!g.length) return;
    askConfirm('Remove \u201c' + name + '\u201d?', 'This takes ' + plural(g.length, 'video') + ' off your shelf. You can undo for 15 seconds.', 'Remove ' + g.length,
      function () { closeMenu(); removeMany(g); }, false);
  });

  var sPick = section('Choose videos', 'Tick the videos you want to remove, then remove them all at once.');
  var selBtn = mkBtn('Select videos', 'btn ghost block');
  sPick.appendChild(selBtn);

  var sAll = section('Delete everything', 'Empties the whole shelf. You will be asked to confirm first.', true);
  var allBtn = mkBtn('Delete everything\u2026', 'btn danger block');
  sAll.appendChild(allBtn);
  allBtn.addEventListener('click', function () {
    var n = items.length;
    if (!n) return;
    askConfirm('Delete everything?', 'All ' + plural(n, 'video') + ' will be taken off your shelf. You can undo for 15 seconds, or export a backup first.', 'Delete all ' + n,
      function () { closeMenu(); removeMany(items.slice()); }, true);
  });

  /* Selection bar, fixed at the bottom of the screen while videos are being ticked: how many are ticked, All shown / None, Remove, and Done. */
  var selbar = el('div', 'selbar'), selTop = el('div', 'selrow'), selBottom = el('div', 'selrow');
  var selCount = el('span', 'selcount', '0 selected'), selDone = mkBtn('Done', ''), selAll = mkBtn('All shown', ''), selNone = mkBtn('None', ''), selGo = mkBtn('Remove', 'go');
  selbar.hidden = true; selbar.setAttribute('role', 'region'); selbar.setAttribute('aria-label', 'Selected videos'); selGo.disabled = true;
  selTop.appendChild(selCount); selTop.appendChild(selDone);
  selBottom.appendChild(selAll); selBottom.appendChild(selNone); selBottom.appendChild(selGo);
  selbar.appendChild(selTop); selbar.appendChild(selBottom); document.body.appendChild(selbar);
  function updateSelBar() {
    selCount.textContent = selected.size + ' selected';
    selGo.textContent = selected.size ? 'Remove ' + selected.size : 'Remove';
    selGo.disabled = !selected.size;
  }
  function toggleSel(it, on) {
    if (on) selected.add(it); else selected.delete(it);
    var r = rowEls.get(it);
    if (r && r.cb) { r.cb.checked = on; r.li.classList.toggle('picked', on); }
    updateSelBar();
  }
  function setSelecting(on) {
    selecting = on; selected.clear();
    selbar.hidden = !on;
    document.body.classList.toggle('selecting', on);
    selBtn.textContent = on ? 'Done selecting' : 'Select videos';
    if (on) closeMenu();
    renderList($('filter').value);
    updateSelBar();
  }
  selBtn.addEventListener('click', function () { setSelecting(!selecting); });
  selDone.addEventListener('click', function () { setSelecting(false); });
  selAll.addEventListener('click', function () {
    visible.forEach(function (it) { selected.add(it); });
    rowEls.forEach(function (r) { if (r.cb) { r.cb.checked = true; r.li.classList.add('picked'); } });
    updateSelBar();
  });
  selNone.addEventListener('click', function () {
    selected.clear();
    rowEls.forEach(function (r) { if (r.cb) { r.cb.checked = false; r.li.classList.remove('picked'); } });
    updateSelBar();
  });
  selGo.addEventListener('click', function () {
    var g = Array.from(selected);
    if (!g.length) return;
    askConfirm('Remove ' + plural(g.length, 'selected video') + '?', 'They will be taken off your shelf. You can undo for 15 seconds.', 'Remove ' + g.length,
      function () { setSelecting(false); removeMany(g); }, false);
  });

  /* Backup reminder. The list only lives in this browser, so a gentle note appears when there is a good amount of
     unsaved work: 5 or more videos and never exported, or 10 or more added since the last export. "Later" hides it for 3 days. */
  var BKEY = 'video-shelf-backup-v1', backup = { last: 0, snooze: 0 };
  try { var bj = JSON.parse(localStorage.getItem(BKEY)); if (bj) backup = { last: +bj.last || 0, snooze: +bj.snooze || 0 }; } catch (e) {}
  function saveBackup() { try { localStorage.setItem(BKEY, JSON.stringify(backup)); } catch (e) {} }
  var notice = document.createElement('div'), noticeText = document.createElement('p'), noticeActs = document.createElement('div');
  var noticeNow = document.createElement('button'), noticeLater = document.createElement('button');
  notice.className = 'notice'; notice.hidden = true; noticeActs.className = 'notice-actions';
  noticeNow.type = 'button'; noticeNow.className = 'btn'; noticeNow.textContent = 'Export now';
  noticeLater.type = 'button'; noticeLater.className = 'btn ghost'; noticeLater.textContent = 'Later';
  noticeActs.appendChild(noticeNow); noticeActs.appendChild(noticeLater);
  notice.appendChild(noticeText); notice.appendChild(noticeActs);
  $('addForm').parentNode.insertBefore(notice, $('addForm'));
  function checkBackup() {
    var since = backup.last ? items.filter(function (it) { return (+it.added || 0) > backup.last; }).length : items.length;
    var due = backup.last ? since >= 10 : items.length >= 5;
    if (due && Date.now() > backup.snooze) {
      noticeText.textContent = backup.last
        ? since + ' videos added since your last backup. Your list only lives in this browser, so it is worth exporting a copy.'
        : 'Your list only lives in this browser. Export a copy now and then, so you can restore it if browser data is cleared.';
      notice.hidden = false;
    } else notice.hidden = true;
  }
  noticeNow.addEventListener('click', function () { $('exportBtn').click(); });
  noticeLater.addEventListener('click', function () {
    backup.snooze = Date.now() + 3 * 24 * 3600 * 1000; saveBackup(); notice.hidden = true;
  });

  $('addForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var p = parseLink($('url').value);
    if (!p) { say('That does not look like a YouTube or Vimeo link.', true); return; }
    var dup = items.findIndex(function (x) { return x.kind === p.kind && x.ref === p.ref; });
    if (dup >= 0) { say('Already on your shelf. Playing it now.'); play(dup); return; }
    items.unshift({ kind: p.kind, ref: p.ref, start: p.start, title: $('ttl').value.trim().slice(0, 140), added: Date.now() });
    save();
    $('url').value = ''; $('ttl').value = '';
    say('Added.');
    fetchTitle(items[0]);
    updateChannels();
    renderList($('filter').value);
    checkBackup();
    play(0);
  });
  $('prev').addEventListener('click', function () { step(-1); });
  $('next').addEventListener('click', function () { step(1); });
  $('filter').addEventListener('input', function () { renderList($('filter').value); });

  /* Left / Right arrows change videos when the focus is not in a text field. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (current < 0) return;
    if (e.key === 'ArrowLeft') step(-1); else step(1);
  });

  $('exportBtn').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'video-shelf.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    backup.last = Date.now(); saveBackup(); checkBackup();
  });
  $('importBtn').addEventListener('click', function () { $('importFile').click(); });
  $('importFile').addEventListener('change', function (e) {
    var f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var text = String(r.result || '').replace(/^\uFEFF/, ''), found = [], skippedLines = 0;
      if (/^\s*\[/.test(text)) {
        /* A Video Shelf .json export. */
        try {
          var a = JSON.parse(text);
          if (!Array.isArray(a)) throw new Error('bad');
          found = a.filter(valid);
          skippedLines = a.length - found.length;
        } catch (err) { say('That file looks like JSON but has a syntax error. Check for a missing comma or quote.', true); return; }
      } else {
        var res = parseTextList(text); found = res.found; skippedLines = res.skipped;
      }
      var added = 0, dupes = 0;
      found.forEach(function (it) {
        if (items.some(function (x) { return x.kind === it.kind && x.ref === it.ref; })) { dupes++; return; }
        items.push({ kind: it.kind, ref: it.ref, start: +it.start || 0, title: String(it.title || '').slice(0, 140), channel: typeof it.channel === 'string' ? it.channel.slice(0, 100) : undefined, fav: it.fav === true ? true : undefined, added: +it.added || Date.now() }); added++;
      });
      if (!found.length) { say('No video links found in that file.', true); return; }
      save(); fetchAllTitles(); updateChannels(); renderList($('filter').value); checkBackup();
      var parts = [added + ' video' + (added === 1 ? '' : 's') + ' imported'];
      if (dupes) parts.push(dupes + ' already on the shelf');
      if (skippedLines) parts.push(skippedLines + ' line' + (skippedLines === 1 ? '' : 's') + ' skipped');
      say(parts.join(', ') + '.');
    };
    r.readAsText(f);
  });

  /* Watch the player: when less than a fifth of it is on screen, the "back to player" button can appear. */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      screenVisible = entries[entries.length - 1].intersectionRatio >= 0.2;
      updateToPlayer();
    }, { threshold: [0, 0.2] }).observe($('screen'));
  }
  if (phoneMq.addEventListener) phoneMq.addEventListener('change', updateToPlayer);
  else if (phoneMq.addListener) phoneMq.addListener(updateToPlayer);
  toPlayer.addEventListener('click', function () {
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('screen').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  });

  /* Light / dark switch. The choice is remembered in this browser; until it is used, the device setting decides. */
  var root = document.documentElement, themeBtn = $('themeBtn'), darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  function effectiveTheme() { return root.getAttribute('data-theme') || (darkMq.matches ? 'dark' : 'light'); }
  function updateThemeBtn() {
    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    themeBtn.textContent = next === 'dark' ? 'Dark mode' : 'Light mode';
    themeBtn.setAttribute('aria-label', 'Switch to ' + next + ' mode');
  }
  themeBtn.addEventListener('click', function () {
    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('video-shelf-theme', next); } catch (e) {}
    updateThemeBtn();
  });
  if (darkMq.addEventListener) darkMq.addEventListener('change', updateThemeBtn);
  else if (darkMq.addListener) darkMq.addListener(updateThemeBtn);
  updateThemeBtn();

  load();
  updateChannels();
  fetchAllTitles();
  renderList('');
  checkBackup();
})();
