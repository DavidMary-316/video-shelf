/* Video Shelf: understanding links. Loaded before app.js. Everything is shared on the global VS object. */
(function () {
  var VS = window.VS = window.VS || {};

  /* Accepts watch, short, shorts, embed, live and playlist links, or a bare 11 character YouTube ID. */
  function timeToSecs(t) {
    if (!t) return 0;
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  VS.parseLink = function (text) {
    text = String(text || '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(text)) return { kind: 'yt', ref: text, start: 0 };
    var u;
    try { u = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text); } catch (e) { return null; }
    var host = u.hostname.replace(/^www\.|^m\./, ''), parts = u.pathname.split('/').filter(Boolean), id = null;
    var start = timeToSecs(u.searchParams.get('t') || u.searchParams.get('start'));
    if (host === 'youtu.be') id = parts[0];
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
      if (parts[0] === 'playlist' && u.searchParams.get('list')) return { kind: 'list', ref: u.searchParams.get('list'), start: 0 };
      if (u.searchParams.get('v')) id = u.searchParams.get('v');
      else if (/^(shorts|embed|live|v)$/.test(parts[0])) id = parts[1];
    } else if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      var vid = parts.filter(function (p) { return /^\d+$/.test(p); })[0];
      return vid ? { kind: 'vimeo', ref: vid, start: 0 } : null;
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { kind: 'yt', ref: id, start: start } : null;
  };

  VS.embedUrl = function (it) {
    if (it.kind === 'vimeo') return 'https://player.vimeo.com/video/' + it.ref + '?autoplay=1&dnt=1';
    if (it.kind === 'list') return 'https://www.youtube-nocookie.com/embed/videoseries?list=' + it.ref + '&rel=0&playsinline=1';
    return 'https://www.youtube-nocookie.com/embed/' + it.ref + '?rel=0&modestbranding=1&autoplay=1&playsinline=1' + (it.start ? '&start=' + it.start : '');
  };
  VS.origUrl = function (it) {
    if (it.kind === 'vimeo') return 'https://vimeo.com/' + it.ref;
    if (it.kind === 'list') return 'https://www.youtube.com/playlist?list=' + it.ref;
    return 'https://www.youtube.com/watch?v=' + it.ref + (it.start ? '&t=' + it.start + 's' : '');
  };

  /* A plain text list: one video per line, link first or last, title and other columns split by | or a tab. */
  var LINK_RE = /(?:https?:\/\/)?(?:(?:www|m|player)\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com)\/[^\s|,;]*/i;
  VS.parseTextList = function (text) {
    var found = [], skipped = 0;
    text.split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
      if (!line || /^(#|\/\/)/.test(line)) return;
      var m = LINK_RE.exec(line), p = null, rest = line;
      if (m) { p = VS.parseLink(m[0]); rest = line.replace(m[0], '|'); }
      else { var first = line.split(/[|\t,;]/)[0].trim(); p = VS.parseLink(first); rest = line.replace(first, '|'); }
      if (!p) { skipped++; return; }
      var title = rest.split(/\s*[|\t]\s*/).map(function (s) { return s.trim().replace(/^["']|["']$/g, ''); })
        .filter(function (s) { return s && !/^(?:https?:\/\/|www\.)/i.test(s); })[0] || '';
      found.push({ kind: p.kind, ref: p.ref, start: p.start, title: title.slice(0, 140) });
    });
    return { found: found, skipped: skipped };
  };
})();
