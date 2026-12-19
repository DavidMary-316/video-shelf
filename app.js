/* Video Shelf behaviour. Loaded by index.html after the page markup and after links.js, so every element and helper it uses already exists. */
(function () {
  var VERSION = '0.16.0';
  var KEY = 'video-shelf-v1', OKEY = 'video-shelf-opts-v1', LKEY = 'video-shelf-last-v1', PKEY = 'video-shelf-pos-v1';
  var items = [], current = -1;
  var visible = [];  /* the videos the list currently shows (after the channel and text filters); Previous / Next step through these */
  var hist = [];     /* videos already played in shuffle mode, so Previous can go back */
  var selecting = false, selected = new Set(); /* "Select videos" mode (tick boxes on the rows), and the videos ticked so far */
  var rowEls = new Map(); /* item -> { li, cb, title, meta, star, x } for the rows currently drawn, so they can be updated in place */
  /* The look being tried: '' (Classic), 'side', 'library' or 'shelves'. The layout itself is in looks.css. */
  var look = document.documentElement.getAttribute('data-look') || '', shelfSig = '';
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

  /* Channel dropdown, placed just above the filter box. It also holds the "Favorites" choice. It is always shown, even when the shelf is empty. */
  var chanSel = document.createElement('select');
  chanSel.className = 'field'; chanSel.id = 'chan';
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
  /* At most 8 lookups at once, so a 450 video import finishes quickly without flooding the network. */
  function pump() {
    while (running < 8 && pending.length) { running++; lookup(pending.shift()); }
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
      /* Saved and refreshed at most every second and a half. A timer that restarts on every result never fires while results keep
         arriving, so nothing was saved, and the dropdown did not update, until the lookups had all finished. */
      if (!saveTimer) saveTimer = setTimeout(function () { saveTimer = null; save(); }, 1500);
      scheduleChannels();
    }).catch(function () {}).then(function () {
      running--; pump();
      if (!running && !pending.length) { clearTimeout(saveTimer); saveTimer = null; save(); scheduleChannels(); } /* all done: save and refresh once more */
    });
  }
  function fetchAllTitles() { items.forEach(fetchTitle); }

  /* Rebuilds the channel dropdown from the shelf: "All channels", then Favorites (when there are any), then channels with the most videos first.
     Keeps the current pick if it still exists. The "Remove a channel" choice in the Manage window is rebuilt at the same time. */
  function addOpt(sel, value, text) {
    var o = document.createElement('option'); o.value = value; o.textContent = text; sel.appendChild(o);
  }
  function updateChannels() {
    var counts = {}, none = 0, wait = 0, favs = 0, keep = chanSel.value;
    items.forEach(function (it) {
      if (it.fav) favs++;
      if (it.channel) counts[it.channel] = (counts[it.channel] || 0) + 1;
      else if (it.channel === undefined) wait++; /* not looked up yet */
      else none++;                               /* looked up, nothing available (private or removed) */
    });
    var names = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    chanSel.textContent = '';
    addOpt(chanSel, '', 'All channels (' + items.length + ')');
    if (favs) addOpt(chanSel, '__fav__', '\u2605 Favorites (' + favs + ')');
    names.forEach(function (n) { addOpt(chanSel, n, n + ' (' + counts[n] + ')'); });
    if (wait) addOpt(chanSel, '__wait__', 'Finding channels\u2026 (' + wait + ' left)');
    if (none) addOpt(chanSel, '__none__', 'Unknown channel (' + none + ')');
    chanSel.value = keep;
    if (chanSel.value !== keep) { chanSel.value = ''; renderList($('filter').value); }
    fillDelSel(counts, names, none, favs);
    updateChips();
    /* Videos move to another shelf as their channel becomes known. */
    if (look === 'shelves' && shelfKey() !== shelfSig) renderList($('filter').value);
  }
  /* Titles arrive in bursts, so the dropdown is refreshed at most every second and a half, and never while it is open. */
  var chanTimer = null;
  function scheduleChannels() {
    if (chanTimer) return;
    chanTimer = setTimeout(function () {
      chanTimer = null;
      if (document.activeElement === chanSel || document.activeElement === delSel) { scheduleChannels(); return; }
      updateChannels();
    }, 1500);
  }
  chanSel.addEventListener('change', function () { updateChips(); renderList($('filter').value); });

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
    var rc = rowEls.get(cur), rail = rc && rc.li.parentNode;
    if (rail && rail.className === 'rail') { /* slide the shelf (not the page) so the playing video is in view */
      var a = rc.li.getBoundingClientRect(), b = rail.getBoundingClientRect();
      if (a.left < b.left || a.right > b.right) rail.scrollLeft += a.left - b.left - 8;
    }
  }

  /* "Back to player" button: shown on phones while a video is playing and the player has scrolled out of view. */
  var toPlayer = $('toPlayer'), screenVisible = true, phoneMq = window.matchMedia('(max-width: 860px)');
  function updateToPlayer() { toPlayer.hidden = !(current >= 0 && !screenVisible && (phoneMq.matches || look === 'shelves')); }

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
    document.body.classList.add('playing');
    updateListStyle();
    $('nowTitle').textContent = label(it);
    $('orig').href = origUrl(it);
    try { localStorage.setItem(LKEY, it.kind + ':' + it.ref); } catch (e) {}
    updateNav();
    setActive();
    updateToPlayer();
  }
  function stop() {
    writePosition(); /* so "Play last video" can carry on from here */
    document.body.classList.remove('playing');
    updateListStyle();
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
    var ul = $('list'), keep = ul.scrollTop, railAt = {}, hadFocus = null;
    ul.querySelectorAll('.rail').forEach(function (r) { railAt[r.getAttribute('data-name')] = r.scrollLeft; });
    if (ul.contains(document.activeElement)) rowEls.forEach(function (r, it) {
      if (r.li.contains(document.activeElement)) hadFocus = { it: it, cls: document.activeElement.classList[0] };
    });
    ul.textContent = ''; ul.classList.remove('shelved');
    rowEls = new Map();
    var q = String(query || '').trim().toLowerCase(), ch = chanSel.value;
    var shown = items.filter(function (it) {
      if (ch === '__fav__') { if (!it.fav) return false; }
      else if (ch === '__wait__') { if (it.channel !== undefined) return false; }
      else if (ch === '__none__') { if (it.channel !== '') return false; }
      else if (ch && it.channel !== ch) return false;
      return !q || (label(it) + ' ' + it.ref + ' ' + (it.channel || '')).toLowerCase().indexOf(q) !== -1;
    });
    /* In the Shelves look the videos are grouped by channel, and Previous / Next follow that order. */
    var groups = look === 'shelves' && !ch && shown.length ? groupShelves(shown) : null;
    if (groups) shown = [].concat.apply([], groups.map(function (g) { return g.list; }));
    shelfSig = shelfKey();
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
    function addRow(it, parent) {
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
        var i = items.indexOf(it); if (i >= 0) { play(i); showPlayer(); }
      });
      var acts = document.createElement('div'); acts.className = 'acts';
      var star = document.createElement('button'); star.type = 'button'; star.className = 'star'; star.innerHTML = STAR; setStar(star, it);
      star.addEventListener('click', function () { toggleFav(it); });
      var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + label(it));
      x.addEventListener('click', function () { removeMany([it]); });
      acts.appendChild(star); acts.appendChild(x);
      li.appendChild(b); li.appendChild(acts); parent.appendChild(li);
      rowEls.set(it, { li: li, cb: cb, title: t, meta: m, star: star, x: x });
    }
    if (groups) {
      ul.classList.add('shelved');
      groups.forEach(function (g) {
        var li = el('li', 'shelf'), hd = el('div', 'listhead'), h = el('h3', '', g.name + ' '), rail = el('ul', 'rail');
        h.appendChild(el('span', '', String(g.list.length))); hd.appendChild(h);
        if (g.channel) {
          var all = mkBtn('See all', 'btn ghost');
          all.setAttribute('aria-label', 'See all from ' + g.name);
          all.addEventListener('click', function () { chanSel.value = g.channel; updateChips(); renderList($('filter').value); chanSel.focus({ preventScroll: true }); $('list').parentNode.scrollIntoView({ block: 'start' }); });
          hd.appendChild(all);
        }
        rail.setAttribute('data-name', g.name);
        g.list.forEach(function (it) { addRow(it, rail); });
        li.appendChild(hd); li.appendChild(rail); li.appendChild(el('div', 'plank')); ul.appendChild(li);
        if (railAt[g.name]) rail.scrollLeft = railAt[g.name];
      });
    } else shown.forEach(function (it) { addRow(it, ul); });
    ul.scrollTop = keep;
    if (hadFocus && rowEls.has(hadFocus.it)) {
      var fb = rowEls.get(hadFocus.it).li.querySelector('.' + hadFocus.cls);
      if (fb) fb.focus({ preventScroll: true });
    }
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

  /* The Manage window, opened from the button beside "Saved videos". Each group of controls has its own heading and its own room:
     remove a channel, choose videos to remove, the automatic switch, and delete everything (last, on its own).
     Removing a channel or ticked videos happens at once and can be undone; deleting everything needs a second tap on the same button. */
  var lab = document.querySelector('label[for="filter"]'), head = el('div', 'listhead'), manageBtn = mkBtn('Manage', 'btn ghost small');
  lab.parentNode.insertBefore(head, lab); head.appendChild(lab); head.appendChild(manageBtn);
  var sheet = el('div', 'sheet'), card = el('div', 'sheet-card'), sheetHead = el('div', 'sheet-head'), sheetClose = mkBtn('Done', 'btn ghost small');
  sheet.hidden = true;
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', 'Manage videos');
  sheetHead.appendChild(el('h2', '', 'Manage videos')); sheetHead.appendChild(sheetClose);
  card.appendChild(sheetHead); card.appendChild(el('p', 'hintline sheet-sub', 'Anything you remove can be undone for 15 seconds.')); sheet.appendChild(card); document.body.appendChild(sheet);
  function openSheet() { resetAllBtn(); updateRemoveBtn(); sheet.hidden = false; document.body.classList.add('noscroll'); card.scrollTop = 0; }
  function closeSheet() { resetAllBtn(); sheet.hidden = true; document.body.classList.remove('noscroll'); }
  manageBtn.addEventListener('click', openSheet);
  sheetClose.addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
  function section(title, hint, danger) {
    var s = el('section', 'msec' + (danger ? ' danger' : ''));
    s.appendChild(el('h3', '', title));
    if (hint) s.appendChild(el('p', 'hintline', hint));
    card.appendChild(s);
    return s;
  }

  var sChan = section('Remove a channel', 'Takes every video from one channel off your shelf.');
  var delSel = el('select', 'field'), delBtn = mkBtn('Remove', 'btn danger block');
  delSel.setAttribute('aria-label', 'Channel to remove'); delBtn.disabled = true;
  sChan.appendChild(delSel); sChan.appendChild(delBtn);
  function groupItems(v) {
    return items.filter(function (it) { return v === '__fav__' ? it.fav : v === '__none__' ? it.channel === '' : it.channel === v; });
  }
  function updateRemoveBtn() {
    var g = delSel.value ? groupItems(delSel.value) : [];
    delBtn.disabled = !g.length;
    delBtn.textContent = g.length ? 'Remove ' + plural(g.length, 'video') : 'Remove';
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
    updateRemoveBtn();
    selBtn.disabled = !items.length;
    allBtn.disabled = !items.length;
  }
  delSel.addEventListener('change', updateRemoveBtn);
  delBtn.addEventListener('click', function () {
    var g = groupItems(delSel.value);
    if (!g.length) return;
    closeSheet();
    removeMany(g);
  });

  var sPick = section('Choose videos', 'Tick the videos you want to remove, then remove them together.');
  var selBtn = mkBtn('Select videos', 'btn ghost block');
  sPick.appendChild(selBtn);
  selBtn.addEventListener('click', function () { closeSheet(); setSelecting(true); });

  var sAuto = section('Automatic');
  var rwLabel = el('label', 'switch'), rwInput = document.createElement('input');
  rwInput.type = 'checkbox'; rwInput.checked = opts.rw;
  rwLabel.appendChild(rwInput); rwLabel.appendChild(el('span', '', 'Remove videos after I watch them'));
  sAuto.appendChild(rwLabel);
  sAuto.appendChild(el('p', 'hintline', 'A video leaves the shelf when it finishes. Favorites are kept. Not for playlists or live streams.'));
  rwInput.addEventListener('change', function () { opts.rw = rwInput.checked; saveOpts(); });

  var sAll = section('Delete everything', 'Empties the whole shelf. You can export a backup first.', true);
  var expBtn = mkBtn('Export a backup first', 'btn ghost block'), allBtn = mkBtn('Delete everything', 'btn danger block'), allTimer = null;
  sAll.appendChild(expBtn); sAll.appendChild(allBtn);
  function resetAllBtn() {
    clearTimeout(allTimer);
    allBtn.textContent = 'Delete everything'; allBtn.classList.remove('solid'); allBtn.removeAttribute('data-armed');
  }
  allBtn.addEventListener('click', function () {
    var n = items.length;
    if (!n) return;
    if (allBtn.getAttribute('data-armed')) { resetAllBtn(); closeSheet(); removeMany(items.slice()); return; }
    allBtn.setAttribute('data-armed', '1'); allBtn.classList.add('solid');
    allBtn.textContent = 'Tap again to delete all ' + n;
    clearTimeout(allTimer); allTimer = setTimeout(resetAllBtn, 4000);
  });
  expBtn.addEventListener('click', function () { $('exportBtn').click(); });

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
    manageBtn.disabled = on;
    document.body.classList.toggle('selecting', on);
    renderList($('filter').value);
    updateSelBar();
  }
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
    setSelecting(false);
    removeMany(g);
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

  /* Export always writes the whole shelf (never just the videos shown by a filter). The file name carries the date and the number of
     videos, and the page says how many it exported, so it is easy to check the file against the shelf. */
  $('exportBtn').addEventListener('click', function () {
    var n = items.length, d = new Date(), p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    if (!n) { say('Nothing to export yet. Add some videos first.', true); return; }
    var name = 'video-shelf-' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '-' + n + '-videos.json';
    var blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    say('Exported all ' + plural(n, 'video') + ' as ' + name + '.');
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

  /* ---- Trial looks ----
     A "Look" choice in the header switches between the classic page and three new layouts. The choice is remembered in this browser.
     The player is never moved in the page (moving a playing video restarts it). Only the link form and a few buttons change place. */
  var LOOKS = [['', 'Classic'], ['side', 'Side by side'], ['library', 'Library'], ['shelves', 'Shelves']];
  var tools = document.querySelector('.tools'), side = document.querySelector('.side');
  var lookPick = el('label', 'look-pick'), lookSel = document.createElement('select');
  lookSel.id = 'look'; LOOKS.forEach(function (l) { addOpt(lookSel, l[0], l[1]); });
  lookPick.appendChild(el('span', '', 'Look')); lookPick.appendChild(lookSel); tools.insertBefore(lookPick, tools.firstChild);
  var more = el('details', 'more'), moreBtn = el('summary', '', '\u22ef'), moreMenu = el('div', 'more-menu');
  moreBtn.setAttribute('aria-label', 'Export, import and light or dark mode');
  more.appendChild(moreBtn); more.appendChild(moreMenu); more.hidden = true; tools.appendChild(more);
  document.addEventListener('click', function (e) { if (more.open && !moreBtn.contains(e.target)) more.open = false; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && more.open) { more.open = false; moreBtn.focus(); } });
  var closeBtn = mkBtn('', 'btn ghost');
  $('next').parentNode.appendChild(closeBtn);
  closeBtn.addEventListener('click', function () { stop(); window.scrollTo(0, 0); $('filter').focus({ preventScroll: true }); });
  var chipBox = el('div', 'chips');
  chipBox.setAttribute('role', 'group'); chipBox.setAttribute('aria-label', 'Filter by channel or favorites');
  $('list').parentNode.insertBefore(chipBox, $('list'));

  /* The channel buttons of the Library look mirror the channel dropdown, so there is only one filter underneath. */
  function updateChips() {
    if (look !== 'library') return;
    var o = chanSel.options, i, b;
    while (chipBox.children.length > o.length) chipBox.lastChild.remove();
    for (i = 0; i < o.length; i++) {
      b = chipBox.children[i];
      if (!b) { b = mkBtn('', ''); chipBox.appendChild(b); }
      if (b.textContent !== o[i].text) b.textContent = o[i].text;
      b.value = o[i].value;
      b.setAttribute('aria-pressed', o[i].selected ? 'true' : 'false');
    }
  }
  chipBox.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) { chanSel.value = b.value; updateChips(); renderList($('filter').value); }
  });

  /* Shelves: one per channel, biggest first. Channels with one or two videos, and videos without a known channel, share the last shelf. */
  function groupShelves(list) {
    var by = new Map(), rest = [], out = [];
    list.forEach(function (it) { var k = it.channel || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(it); });
    by.forEach(function (l, k) { if (k && (l.length > 2 || by.size === 1)) out.push({ name: k, channel: k, list: l }); });
    out.sort(function (a, b) { return b.list.length - a.list.length || a.name.localeCompare(b.name); });
    var own = new Set(out.map(function (g) { return g.channel; }));
    list.forEach(function (it) { if (!own.has(it.channel || '')) rest.push(it); });
    if (rest.length) out.push({ name: out.length ? 'Everything else' : 'All videos', channel: '', list: rest });
    return out;
  }
  function shelfKey() { return look === 'shelves' ? items.map(function (it) { return it.channel || ''; }).join('\n') : ''; }

  /* Cards or rows. Library shows cards, except beside the player on a computer. */
  function updateListStyle() {
    var rows = !look || look === 'side' || (look === 'library' && current >= 0 && !phoneMq.matches);
    $('list').classList.toggle('card', !rows);
  }
  /* After picking a video in one of the new looks, bring the player into view. It does not stick: the page scrolls freely afterwards. */
  function showPlayer() {
    if (!look) return;
    var r = $('screen').getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= window.innerHeight) return;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('screen').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  function applyLook(l, redraw) {
    look = l; lookSel.value = l;
    if (l) root.setAttribute('data-look', l); else root.removeAttribute('data-look');
    var form = $('addForm'), small = [$('exportBtn'), $('importBtn'), themeBtn];
    more.hidden = !l; more.open = false;
    if (l) {
      tools.parentNode.insertBefore(form, tools);
      small.forEach(function (b) { moreMenu.appendChild(b); });
      $('next').parentNode.insertBefore(optsRow, $('orig').nextSibling);
    } else {
      side.insertBefore(form, notice.nextSibling);
      small.forEach(function (b) { tools.insertBefore(b, more); });
      $('now').parentNode.insertBefore(optsRow, $('now').nextSibling);
    }
    closeBtn.hidden = l !== 'library' && l !== 'shelves';
    closeBtn.textContent = l === 'library' ? 'Back to library' : 'Close player';
    updateListStyle(); updateChips(); updateToPlayer();
    if (redraw) renderList($('filter').value);
  }
  lookSel.addEventListener('change', function () {
    try { localStorage.setItem('video-shelf-look-v1', lookSel.value); } catch (e) {}
    applyLook(lookSel.value, true);
  });
  if (phoneMq.addEventListener) phoneMq.addEventListener('change', updateListStyle);

  load();
  applyLook(look, false);
  updateChannels();
  fetchAllTitles();
  renderList('');
  checkBackup();
})();
