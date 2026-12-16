// Rendered audit: Canvas places — the Museums index (#/museums), a museum (#/museum/<id>), its deck
// (#/deck/<id>[/<part>], #/deck/by-artists), the Artists index (#/artists) and an artist (#/artist/<id>).
// Usage: node places.js <width> <height> <outDir>        (CDP_PORT=9336 … for another browser)
// Needs: the repo root served on 127.0.0.1:8765 (node rotation/tools/render-audit/serve.js . 8765)
// and a headless Chrome with --remote-debugging-port. Same contract as map.js: press each control with
// real mouse / touch / key input, then ask whether the page did what the control says and whether what
// it shows agrees with the data, recounted in the page from the app's own globals (WORKS, enrich, AD,
// MUS_BY_ID, homeOf, isFloored …). Lines are ok / FINDING / info; it reports and exits 0.
// Privacy: museum visit dates are never read, compared or printed here — the header's "visited" chip is
// dropped before anything is measured, and the exhibitions registry is read for names and venues only.
// In-page code is written as real functions and shipped with Function.prototype.toString, so no regex
// has to survive a template literal.
const fs = require('fs'), path = require('path');
const KEEP = setInterval(() => {}, 1000);   // Node's WebSocket alone does not hold the event loop open
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/places';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('../../../rotation/tools/render-audit/cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [];
  let secErr = [];
  cdp.on(m => {
    let t = null;
    if (m.method === 'Runtime.exceptionThrown') t = m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text;
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') t = m.params.args.map(a => a.value || a.description || '').join(' ');
    if (t && !/in-browser Babel transformer|deoptimised the styling/.test(t)) { errors.push(t); secErr.push(t); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const J = (v) => JSON.stringify(v);
  // every evaluation is raced against a clock: a lost CDP reply must not hang the run
  const x = (js) => Promise.race([cdp.eval(js), new Promise((_, rej) => setTimeout(() => rej(new Error('evaluation timed out')), 45000))]);
  const run = (fn, ...args) => x('(' + fn.toString() + ')(' + args.map(J).join(',') + ')');
  const settle = (ms = 500) => cdp.sleep(ms);
  // the header's visit chip is blanked before every capture, so no screenshot carries a visit date
  const shot = async (name) => { try { await cdp.eval("document.querySelectorAll('.cv-mus-chip').forEach(c => { if (/^visited/i.test(c.textContent.trim())) c.style.visibility = 'hidden'; })"); } catch (e) {} const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const press = async (px, py) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); };
  const click = async (px, py) => { await mv(px - 40, py - 30); await settle(60); await mv(px, py); await settle(120); await press(px, py); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  // press what pl.aim last brought into view: re-measured after the scroll has settled, and refused
  // (reported) when something else sits on top of it at that point
  // A target that is still moving (tiles above it growing as their pictures land) is waited for, up to
  // 3 s, and the drift is logged: a hand aiming at it would have missed by that much.
  const drift = []; let pressY = null, pressTop = null;
  const hit = async (p) => { await settle(120); let q = await x('window.__pl && window.__pl.at ? window.__pl.at() : null'), y0 = q ? q.y : 0;
    for (let k = 0; q && k < 20; k++) { await settle(150); const r = await x('window.__pl.at()'); if (!r) break; const still = Math.abs(r.y - q.y) < 2 && Math.abs(r.x - q.x) < 2; q = r; if (still) break; }
    if (q && Math.abs(q.y - y0) > 6) drift.push(Math.round(q.y - y0) + 'px on ' + q.on);
    // pictures landing above can carry the target out of the view altogether; a hand would scroll to
    // it again, so the audit re-aims once (2026-12-17) rather than pressing at a point off the screen
    if (q && (q.y < 0 || q.y > H)) { await x('window.__pl.last && window.__pl.aim(window.__pl.last)'); for (let k = 0; k < 20; k++) { await settle(150); const r = await x('window.__pl.at()'); if (!r) break; const st = Math.abs(r.y - q.y) < 2; q = r; if (st) break; } say('info', '(the target had moved out of view; aimed again)'); }
    pressY = await x('Math.round(scrollY)');   // where the page stood at the press itself (2026-12-17)
    // and where the pressed thing sat on screen: pictures landing under an open reader move scrollY
    // through the browser's scroll anchoring while the tile itself stays put on screen
    pressTop = await x('window.__pl.last && window.__pl.last.isConnected ? Math.round(window.__pl.last.getBoundingClientRect().top) : null');
    const t = q || p; if (q && !q.top) say('info', '(the press at ' + q.x + ',' + q.y + ' lands on ' + q.on + ', not on the control aimed at)'); await (PHONE ? tap(t.x, t.y) : click(t.x, t.y)); await x('window.__pl && (window.__pl.last = null)'); };
  const keyChar = async (ch) => { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch, code: 'Digit' + ch, windowsVirtualKeyCode: ch.charCodeAt(0) }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code: 'Digit' + ch, windowsVirtualKeyCode: ch.charCodeAt(0) }); await cdp.sleep(160); };
  const key = async (k, code, vk) => { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(160); };
  const enter = async () => { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await cdp.sleep(160); };
  const tab = (shift) => cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 }).then(() => cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: shift ? 8 : 0 })).then(() => cdp.sleep(60));
  const section = async (name, fn) => { console.log('== ' + name); secErr = []; try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } if (secErr.length) say('FINDING', 'page errors during "' + name + '": ' + [...new Set(secErr)].slice(0, 2).join(' | ').slice(0, 260)); };
  const list = (a, n = 6) => a.length ? a.slice(0, n).join(' · ') + (a.length > n ? ' … (+' + (a.length - n) + ')' : '') : 'none';

  // ── in-page helpers (window.__pl). Recounts lean on the app's own globals, never on the DOM. ──
  const BOOT = function () {
    const pl = window.__pl = {};
    pl.t = (e) => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    pl.seenL = (w) => Array.isArray(w.seenAt) ? w.seenAt.filter(Boolean) : (w.seenAt ? [w.seenAt] : []);
    pl.E = WORKS.map(enrich);
    pl.byId = {}; for (const w of pl.E) pl.byId[w.id] = w;
    pl.clean = (s) => String(s || '').replace(/\s*\(.*\)$/, '');
    pl.HL = () => window.CANVAS_HIGHLIGHTS || {};
    // a highlight's title as it should print: a bare Q-number or an address is no title (2026-12-17)
    pl.hlT = (t) => { t = String(t || '').trim(); return !t || /^(https?:\/\/|Q\d+$)/i.test(t) || /\.well-known\/genid/i.test(t) ? 'Untitled' : t; };
    // "met" = seen in person, sure or probably — the app's !isUnseen (Fuad's ruling, 2026-12-17). Every
    // work whose seenAt names the venue has ONE group on its page: met (encounters / on loan), unsure,
    // or — a wish-list row — the reasons to return.
    pl.mus = (id) => {
      const here = pl.E.filter(w => pl.seenL(w).includes(id));
      const met = here.filter(w => !isUnseen(w));
      const metIds = new Set(here.map(w => w.id));
      const held = pl.E.filter(w => { const h = homeOf(w); return h && h.museumId === id && !metIds.has(w.id); });
      const arts = {}; for (const w of met) if (w.artistId) arts[w.artistId] = (arts[w.artistId] || 0) + 1;
      return { met: met.length, here: here.length, enc: met.filter(w => w.via !== 'exhibition').length, loan: met.filter(w => w.via === 'exhibition').length,
        unsure: here.filter(w => !w.wish && isUnseen(w)).length, wishHere: here.filter(w => w.wish).length,
        held: held.length, wish: met.filter(w => w.wish).length, unseenMet: met.filter(isUnseen).length, notMetHere: here.length - met.length,
        floored: met.filter(isFloored).length, loved: met.filter(isLoved).length, liked: met.filter(isLiked).length,
        indexFloored: met.filter(w => w.floored || w.favorite).length, arts, hl: (pl.HL()[id] || []).length,
        notVisited: pl.E.filter(w => !pl.seenL(w).length && homeOf(w) && homeOf(w).museumId === id).length,
        exh: (window.CANVAS_EXHIBITIONS || []).filter(x => x.venue === id).map(x => x.name) };
    };
    pl.artist = (id) => {
      const ws = pl.E.filter(w => w.artistId === id);
      const venues = [...new Set(ws.flatMap(w => (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt || w.at]).filter(Boolean)))].filter(v => MUS_BY_ID[v]);
      const metVenues = [...new Set(ws.filter(w => !isUnseen(w)).flatMap(pl.seenL))].filter(v => MUS_BY_ID[v]);
      const names = [...new Set(ws.map(w => pl.clean(w.artist)))];
      // the heading's spelling: the one most works carry, ties to the shorter, never an
      // "Imitator of / Circle of / … and studio" variant while a plain one exists (2026-12-17)
      const VAR = /^(imitator|circle|follower|workshop|school|studio|manner|style|attributed|copy|pupil)s?\b|^after\b|\b(and|&)\s+(his\s+)?(studio|workshop|assistants?)\b/i;
      const tally = {}; for (const w of ws) { const n = pl.clean(w.artist).trim(); if (n) tally[n] = (tally[n] || 0) + 1; }
      const plain = Object.keys(tally).filter(n => !VAR.test(n)), pool = plain.length ? plain : Object.keys(tally);
      const top = pool.sort((a, b) => tally[b] - tally[a] || a.length - b.length || a.localeCompare(b))[0] || '';
      return { n: ws.length, floored: ws.filter(isFloored).length, loved: ws.filter(isLoved).length, liked: ws.filter(isLiked).length,
        venues: venues.length, metVenues: metVenues.length, seen: ws.filter(w => pl.seenL(w).length && !isUnseen(w)).length,
        names, top, ad: !!AD.artists[id], image: !!(AD.artists[id] || {}).image, born: (AD.artists[id] || {}).born || null, notable: ((AD.artists[id] || {}).notable || []).length };
    };
    // where a #/… href would land, and whether that thing exists
    pl.resolves = (h) => {
      const m = /^#\/([a-z-]+)(?:\/([^/?]+))?/.exec(h || ''); if (!m) return true;
      const v = m[1], id = m[2] ? decodeURIComponent(m[2]) : null;
      if (v === 'work' || v === 'study') return !!WORK_BY_ID[id];
      if (v === 'museum') return !!MUS_BY_ID[id];
      if (v === 'artist') return pl.E.some(w => w.artistId === id);
      return true;
    };
    pl.box = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top) }; };
    // bring an element to the middle of the view and hand back where to press it
    pl.aim = (el) => { if (!el) return null; pl.last = el; let b = el.getBoundingClientRect(); window.scrollBy({ top: Math.round(b.top + b.height / 2 - innerHeight / 2), behavior: 'instant' }); b = el.getBoundingClientRect(); return { x: Math.round(b.left + Math.min(b.width / 2, 60)), y: Math.round(b.top + Math.min(b.height / 2, 40)) }; };
    pl.at = () => { const el = pl.last; if (!el || !el.isConnected) return null; const b = el.getBoundingClientRect(); const px = Math.round(b.left + Math.min(b.width / 2, 60)), py = Math.round(b.top + Math.min(b.height / 2, 40)); const e = document.elementFromPoint(px, py); return { x: px, y: py, top: !!e && (e === el || el.contains(e)), on: e ? e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0] : 'nothing' }; };
    pl.navOn = () => [...document.querySelectorAll('.cv-nav a[data-on="true"]')].map(a => pl.t(a.querySelector('.cv-f-full') || a));
    pl.raw = (root) => { const t = root.innerText || ''; const hits = []; for (const re of [/<\/?[a-z][a-z0-9]*[\s>\/]/i, /\*\*[^*]+\*\*/, /\[\[|\]\]/, /&(amp|lt|gt|quot|nbsp|#\d+);/, /\bundefined\b/, /\bNaN\b/, /\[object /, /https?:\/\/\S+/, /\bQ\d{3,}\b/]) { const mm = re.exec(t); if (mm) hits.push(t.slice(Math.max(0, mm.index - 20), mm.index + 60).replace(/\s+/g, ' ')); } return hits; };
    // caption text that runs out of its own box into the next tile (an unbreakable string)
    pl.spill = (root) => [...root.querySelectorAll('.cv-a-unmet-item span, .cv-card .cv-title, .cv-card .cv-byline, .cv-mus-artchip, .cv-a-chip, .cv-a-kin-chip')].filter(e => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2).map(e => pl.t(e).slice(0, 70));
    pl.side = () => document.documentElement.scrollWidth - innerWidth;
    pl.small = (root) => { const sc = {}; for (const e of root.querySelectorAll('a, button')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue; if (r.height < 24 || r.width < 24) { const k = e.tagName.toLowerCase() + '.' + (String(e.className).split(' ')[0] || '?') + ' ~' + Math.round(r.width) + 'x' + Math.round(r.height); sc[k] = (sc[k] || 0) + 1; } } return Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => v + '× ' + k); };
    pl.clipped = (root) => [...root.querySelectorAll('*')].filter(e => { if (!e.childNodes.length || [...e.childNodes].every(n => n.nodeType !== 3 || !n.textContent.trim())) return false; const cs = getComputedStyle(e); return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap'); }).map(e => pl.t(e).slice(0, 40));
    pl.brokenImgs = (root) => [...root.querySelectorAll('img')].filter(i => i.getAttribute('src') && i.complete && i.naturalWidth === 0 && getComputedStyle(i).display !== 'none').map(i => (i.getAttribute('alt') || '').slice(0, 40) || i.getAttribute('src').slice(-40));
    return true;
  };
  const boot = () => run(BOOT);
  const load = async (hash, ready) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/' + hash });
      const ok = await cdp.waitFor("typeof WORKS === 'object' && !!window.CANVAS_HIGHLIGHTS && !!window.CANVAS_MUSEUM_ABOUT && !!document.querySelector('" + (ready || 'main#cv-main > *') + "')", attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(1500); await boot(); await mv(5, 5); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page ' + hash + ' did not load after three attempts)'); return false;
  };
  // a route change inside the running app (no reload), waiting for a condition
  // the page being left is marked first, so a condition the old page already meets cannot pass early
  const route = async (hash, cond, ms = 15000) => { await x("document.querySelectorAll('main#cv-main > *').forEach(e => e.setAttribute('data-plold', '1')); location.hash = " + J('#/' + hash)); const ok = await cdp.waitFor("!document.querySelector('main#cv-main > [data-plold]') && (" + cond + ")", ms, 120); await settle(150); return ok; };
  // reveal every chunk of a RevealChunks list by scrolling to the bottom until nothing new mounts
  // a page can hold several chunked lists one under another, and each one only grows while its own
  // sentinel is near the view — so walk down the page a screen at a time, as a reader would, until no
  // sentinel is left and the count has stopped moving (jumping to the bottom only grows the last list)
  const revealAll = async (sel) => { let n = 0; for (let k = 0; k < 400; k++) { const s = await x("(() => { window.scrollBy(0, Math.round(innerHeight * 0.8)); return { n: document.querySelectorAll(" + J(sel) + ").length, sent: !!document.querySelector('.cv-reveal-sentinel'), end: Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2 }; })()"); await settle(90); n = s.n; if (s.end && !s.sent) break; if (s.end && s.sent) { await x('window.scrollTo(0, 0)'); await settle(150); } } return n; };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });
  const t0 = Date.now(); await load('museums', '.cv-musidx-card');
  console.log('== Canvas places at ' + W + 'px');
  say('info', 'museums index up ' + (Date.now() - t0) + ' ms after navigation');

  // ── read a museum page off the DOM (the visit chip is removed before anything is read) ──
  const MUSREAD = function () {
    const pl = window.__pl, root = document.querySelector('.cv-museum'); if (!root) return null;
    const h1 = pl.t(root.querySelector('.cv-mus-h1')), sub = pl.t(root.querySelector('.cv-mus-sub'));
    const chips = [...root.querySelectorAll('.cv-mus-chip')].map(c => ({ t: pl.t(c), href: c.getAttribute('href') })).filter(c => !/^visited/i.test(c.t));
    const stats = [...root.querySelectorAll('.cv-mus-stats > span')].map(pl.t);
    // walk the page's blocks in order: each card or item belongs to the last heading above it
    const secs = []; let cur = { label: '(before any heading)', cards: [], items: 0 }; secs.push(cur);
    for (const ch of root.children) {
      if (ch.matches('.cv-mus-head, .cv-mus-read-pane, .cv-peek')) continue;
      if (ch.matches('.cv-a-secl')) { cur = { label: pl.t(ch), cards: [], items: 0 }; secs.push(cur); continue; }
      const lead = ch.querySelector('.cv-mus-lead-l'); if (lead) { cur = { label: pl.t(lead), cards: [], items: 0 }; secs.push(cur); }
      for (const a of ch.querySelectorAll('a.cv-card')) cur.cards.push(a.getAttribute('href').slice(7));
      cur.items += ch.querySelectorAll('.cv-a-unmet-item, .cv-mus-artchip, .cv-mus-row, .cv-mus-palette i, .cv-mus-filters, .cv-mus-filt-none').length + (ch.matches('.cv-mus-exh') ? 1 : 0);
      if (ch.matches('.cv-mus-held-sub')) cur.items += 0;
    }
    const filled = secs.filter(s => s.label !== '(before any heading)');
    const artChips = [...root.querySelectorAll('.cv-mus-artchip')].map(b => ({ name: pl.t(b).replace(/×\d+$/, ''), n: +((pl.t(b.querySelector('i')) || '×0').slice(1)) }));
    const hrefs = [...root.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href'));
    const ext = [...root.querySelectorAll('a[href^="http"]')].map(a => a.getAttribute('href'));
    return { h1, sub, chips, stats, secs: filled.map(s => ({ label: s.label, cards: s.cards, items: s.items })),
      artChips, badLinks: hrefs.filter(h => !pl.resolves(h)), nLinks: hrefs.length, ext, raw: pl.raw(root),
      read: root.querySelector('.cv-r-read-txt') ? pl.t(root.querySelector('.cv-r-read-txt')).length : -1,
      tiers: root.querySelectorAll('.cv-r-tiers button').length, unmetItems: root.querySelectorAll('.cv-a-unmet-item').length,
      exhText: [...root.querySelectorAll('.cv-mus-exh')].map(pl.t).join(' · '),
      // highlight captions: a Wikidata address or a bare Q-number where a name or title belongs
      hlRaw: [...root.querySelectorAll('.cv-a-unmet-item span, .cv-peek-title, .cv-peek-sub')].map(pl.t).filter(s => /https?:\/\/|\.well-known|(^|[·\s])Q\d{3,}\b/.test(s)),
      unmetCanon: [...root.querySelectorAll('.cv-a-unmet-item a[href^="#/work/"]')].map(a => a.getAttribute('href').slice(7)),
      spill: pl.spill(root), text: (root.innerText || '').length, empty: !!root.querySelector('p') && /No museum here/.test(pl.t(root)) };
  };

  // ── A. the Museums index ──
  let IDX = null;
  await section('Museums index — counts, groups, order', async () => {
    IDX = await run(function () {
      const pl = window.__pl, out = { secs: [], cards: [] };
      for (const s of document.querySelectorAll('.cv-musidx-sec')) {
        const sec = { country: pl.t(s.querySelector('.cv-musidx-country')), tally: pl.t(s.querySelector('.cv-musidx-tally')), groups: [] };
        for (const g of s.querySelectorAll(':scope > .cv-musidx-grid, :scope > .cv-musidx-tosee-group')) {
          const label = g.matches('.cv-musidx-tosee-group') ? pl.t(g.querySelector('.cv-musidx-subhead')) : g.matches('.cv-musidx-rest') ? 'rest' : 'main';
          const ids = [...g.querySelectorAll('a.cv-musidx-card')].map(a => a.getAttribute('href').replace('#/museum/', ''));
          sec.groups.push({ label, ids });
        }
        out.secs.push(sec);
      }
      for (const a of document.querySelectorAll('a.cv-musidx-card')) {
        const id = a.getAttribute('href').replace('#/museum/', '');
        const met = a.querySelector('.cv-musidx-met:not(.cv-musidx-none)'), none = a.querySelector('.cv-musidx-none'), fl = a.querySelector('.cv-musidx-floored'), ts = a.querySelector('.cv-musidx-tosee');
        out.cards.push({ id, name: pl.t(a.querySelector('.cv-musidx-name')).replace(/\s*✦$/, ''), city: pl.t(a.querySelector('.cv-musidx-city')),
          met: met ? parseInt(pl.t(met), 10) : 0, none: !!none, fl: fl ? parseInt(pl.t(fl).replace('★', ''), 10) : 0, tosee: ts ? parseInt(pl.t(ts).replace('+', ''), 10) : 0,
          star: !!a.querySelector('.cv-musidx-read'), img: !!a.querySelector('.cv-musidx-thumb'), text: a.classList.contains('cv-musidx-text'), unsure: parseInt(pl.t(a.querySelector('.cv-musidx-unsure')), 10) || 0, metTxt: pl.t(a.querySelector('.cv-musidx-met')) });
      }
      out.data = {}; for (const m of MUSEUMS) { const r = pl.mus(m.id); out.data[m.id] = { met: r.met, fl: r.indexFloored, nv: r.notVisited, country: m.country, name: pl.clean(m.name), city: m.city, about: !!(window.CANVAS_MUSEUM_ABOUT || {})[m.id], dimg: !!((window.CANVAS_MUSEUM_DATA || {})[m.id] || {}).img, unseenMet: r.unseenMet, wish: r.wish, notMetHere: r.notMetHere, here: r.here, unsure: r.unsure, wishHere: r.wishHere }; }
      out.nMus = MUSEUMS.length; out.nav = pl.navOn();
      out.countryNames = {}; for (const m of MUSEUMS) out.countryNames[m.country] = countryName(m.country);
      return out;
    });
    const D = IDX.data, ids = IDX.cards.map(c => c.id);
    const dup = ids.filter((id, i) => ids.indexOf(id) !== i), missing = Object.keys(D).filter(id => !ids.includes(id)), stray = ids.filter(id => !D[id]);
    check(ids.length === IDX.nMus && !dup.length && !missing.length && !stray.length, 'every museum has exactly one card', ids.length + ' cards for ' + IDX.nMus + ' museums · twice: ' + list(dup) + ' · missing: ' + list(missing) + ' · not a museum: ' + list(stray));
    const badMet = IDX.cards.filter(c => c.met !== D[c.id].met).map(c => c.id + ' prints ' + c.met + ', data ' + D[c.id].met);
    check(!badMet.length, 'each card\'s "N met" is the works logged there', list(badMet));
    const badNone = IDX.cards.filter(c => (D[c.id].met === 0) !== (c.none || (!c.met && c.tosee > 0))).map(c => c.id);
    check(!badNone.length, 'a card with no work met says so (or shows only its to-see tally)', list(badNone));
    const badFl = IDX.cards.filter(c => c.fl !== D[c.id].fl).map(c => c.id + ' ★' + c.fl + ' vs ' + D[c.id].fl);
    check(!badFl.length, 'each card\'s ★ is the floored/favourite works met there', list(badFl));
    const badNv = IDX.cards.filter(c => c.tosee !== D[c.id].nv).map(c => c.id + ' ' + c.tosee + ' vs ' + D[c.id].nv);
    check(!badNv.length, 'each card\'s "to see" is the never-met works catalogued there', list(badNv));
    const badStar = IDX.cards.filter(c => c.star !== D[c.id].about).map(c => c.id);
    check(!badStar.length, 'the ✦ "has a read" mark is on exactly the museums with a read', list(badStar));
    const badImg = IDX.cards.filter(c => c.img !== D[c.id].dimg || c.text === c.img).map(c => c.id);
    check(!badImg.length, 'a card has a picture exactly when the museum data has one, and a text card otherwise', IDX.cards.filter(c => c.img).length + ' with a picture, ' + IDX.cards.filter(c => c.text).length + ' text cards · off: ' + list(badImg));
    // "met" is seen in person, sure or probably (Fuad's ruling 2026-12-17): the card's number against
    // ALL the works whose seenAt names the venue — how many unsure / wish rows it must leave out
    const notMet = IDX.cards.filter(c => D[c.id].notMetHere > 0).sort((a, b) => D[b.id].notMetHere - D[a.id].notMetHere);
    const overMet = IDX.cards.filter(c => c.met > D[c.id].met).map(c => c.id + ' ' + c.met + ' met, ' + D[c.id].met + ' by the rule');
    check(!overMet.length, '"N met" counts only works actually met (sure or probably)', notMet.reduce((s, c) => s + D[c.id].notMetHere, 0) + ' unsure / wish works on ' + notMet.length + ' museums are left out of "met" (' + list(notMet.map(c => c.id + ' ' + c.met + ' met, ' + D[c.id].notMetHere + ' not'), 3) + ') · over-counted: ' + list(overMet));
    // a venue whose sightings are all unsure says "N unsure", never "0 met" or nothing
    const badUns = IDX.cards.filter(c => D[c.id].met === 0 && D[c.id].unsure > 0 && c.unsure !== D[c.id].unsure).map(c => c.id + ' "' + c.metTxt + '" vs ' + D[c.id].unsure + ' unsure');
    check(!badUns.length, 'a card with only unsure sightings says how many', IDX.cards.filter(c => D[c.id].met === 0 && D[c.id].unsure > 0).length + ' such cards · off: ' + list(badUns));
    // country sections: tally, order, internal groups
    const badTally = [], badOrder = [], badInner = [], badName = [];
    const secMet = IDX.secs.map(s => { const all = s.groups.flatMap(g => g.ids); return { s, all, met: all.reduce((n, id) => n + D[id].met, 0) }; });
    for (const { s, all, met } of secMet) {
      const want = all.length + ' museum' + (all.length === 1 ? '' : 's') + (met ? ' · ' + met + ' works met' : '');
      if (s.tally.toLowerCase() !== want.toLowerCase()) badTally.push(s.country + ': "' + s.tally + '" vs ' + want);
      const cc = D[all[0]].country; if (all.some(id => D[id].country !== cc)) badInner.push(s.country + ' mixes countries');
      if (s.country !== IDX.countryNames[cc] || /^[A-Z]{2}$/.test(s.country)) badName.push(s.country);
      const main = (s.groups.find(g => g.label === 'main') || { ids: [] }).ids, mets = main.filter(id => D[id].met > 0);
      for (let i = 1; i < mets.length; i++) if (D[mets[i]].met > D[mets[i - 1]].met) { badInner.push(s.country + ': ' + mets[i] + ' (' + D[mets[i]].met + ') after ' + mets[i - 1] + ' (' + D[mets[i - 1]].met + ')'); break; }
      if (main.findIndex(id => !D[id].met) >= 0 && main.slice(main.findIndex(id => !D[id].met)).some(id => D[id].met)) badInner.push(s.country + ': a met venue after an unmet one');
      const nv = s.groups.find(g => /Not visited/i.test(g.label)); if (nv && nv.ids.some(id => D[id].met || !D[id].nv)) badInner.push(s.country + ': "Not visited" holds ' + nv.ids.filter(id => D[id].met || !D[id].nv).join(','));
    }
    for (let i = 1; i < secMet.length; i++) if (secMet[i].met > secMet[i - 1].met || (secMet[i].met === secMet[i - 1].met && secMet[i].all.length > secMet[i - 1].all.length)) badOrder.push(secMet[i].s.country + ' (' + secMet[i].met + ' met, ' + secMet[i].all.length + ') after ' + secMet[i - 1].s.country + ' (' + secMet[i - 1].met + ', ' + secMet[i - 1].all.length + ')');
    say('info', IDX.secs.length + ' country sections, in order: ' + secMet.map(q => q.s.country + ' ' + q.met).join(' · '));
    check(!badTally.length, 'each country\'s "N museums · M works met" adds up', list(badTally));
    check(!badOrder.length, 'countries run by works met, then museum count', list(badOrder));
    check(!badInner.length, 'inside a country: met venues by works met, then "not visited" holders, then the rest', list(badInner));
    check(!badName.length, 'every country heading is a name, not a code', list(badName));
    check(J(IDX.nav) === J(['Museums']), 'the nav lights Museums', 'lit: ' + list(IDX.nav));
    await shot('01-museums-index');
  });

  await section('Museums index — opening a card, Back, images, layout', async () => {
    await load('museums', '.cv-musidx-card');
    // pictures that have come into view load (LazyImg holds the src back until then)
    await x('window.scrollTo(0, 0)'); await settle(2500);
    const im = await run(function () { const imgs = [...document.querySelectorAll('.cv-musidx-thumb img')].filter(i => { const b = i.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }); return { inView: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length, noSrc: imgs.filter(i => !i.getAttribute('src')).length, broken: window.__pl.brokenImgs(document.querySelector('.cv-musidx')) }; });
    check(im.inView === 0 || im.loaded === im.inView, 'the card pictures in view have loaded', im.loaded + ' of ' + im.inView + ' in view after 2.5 s (' + im.noSrc + ' still without a src)');
    check(!im.broken.length, 'no broken card pictures', list(im.broken));
    // a real click/tap on a card well down the page, then Back
    const tgt = await run(function () { const cards = [...document.querySelectorAll('a.cv-musidx-card')]; const a = cards[Math.min(cards.length - 1, 23)]; const p = window.__pl.aim(a); return { id: a.getAttribute('href').slice(9), p, y: Math.round(scrollY), name: window.__pl.t(a.querySelector('.cv-musidx-name')).replace(/\s*✦$/, '') }; });
    await settle(300); const y0 = await x('Math.round(scrollY)');
    await hit(tgt.p); await settle(1500);
    const op = await run(function () { return { hash: decodeURIComponent(location.hash), h1: window.__pl.t(document.querySelector('.cv-mus-h1')), y: Math.round(scrollY), nav: window.__pl.navOn() }; });
    check(op.hash === '#/museum/' + tgt.id && op.h1 === tgt.name, (PHONE ? 'a tap' : 'a click') + ' on a card opens that museum', '"' + tgt.name + '" → ' + op.hash + ' with heading "' + op.h1 + '"');
    check(op.y < 40, 'a museum page opens at its top', 'scrollY ' + op.y + ' after opening from ' + y0 + 'px down the index'); await shot('01b-museum-opened-from-index');
    check(J(op.nav) === J(['Museums']), 'the nav still lights Museums on a museum page', list(op.nav));
    await x('history.back()'); await cdp.waitFor("!!document.querySelector('.cv-musidx-card')", 15000); await settle(1200);
    const bk = await x('({ hash: location.hash, y: Math.round(scrollY) })');
    check(bk.hash === '#/museums' && Math.abs(bk.y - y0) < 150, 'Back from a museum returns to the same place in the index', 'left at ' + y0 + 'px · back at ' + bk.y + 'px (' + bk.hash + ')');
    // reload keeps the index, and its scroll
    await x('window.scrollTo(0, 1200)'); await settle(300);
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-musidx-card')", 60000); await settle(2000); await boot();
    const rl = await x('({ hash: location.hash, y: Math.round(scrollY) })');
    say(rl.hash === '#/museums' ? 'info' : 'FINDING', 'reload of the index stays on ' + rl.hash + ' and comes back at ' + rl.y + 'px (left at 1200px)');
    // keyboard: Tab into the cards; is the focus ring visible; does Enter open the card
    await x('window.scrollTo(0, 0); document.activeElement && document.activeElement.blur && document.activeElement.blur()'); await settle(200);
    let k = null;
    for (let i = 0; i < 40; i++) { await tab(); k = await run(function () { const e = document.activeElement; if (!e || !e.matches('a.cv-musidx-card')) return null; const cs = getComputedStyle(e); return { href: e.getAttribute('href'), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 ? cs.outlineWidth + ' ' + cs.outlineStyle : 'none', shadow: cs.boxShadow }; }); if (k) { k.tabs = i + 1; break; } }
    if (!k) say('FINDING', 'Tab never reaches a museum card in 40 presses');
    else { await enter(); await settle(1200); const h = await x('location.hash');
      check(k.ring !== 'none' && h === k.href, 'a card is reached by Tab, shows its focus, and Enter opens it', 'first card after ' + k.tabs + ' Tabs · focus outline ' + k.ring + ' · Enter → ' + h); }
    await load('museums', '.cv-musidx-card');
    const l = await run(function () { const r = document.querySelector('.cv-musidx'); return { side: window.__pl.side(), small: window.__pl.small(r), clip: window.__pl.clipped(r), longest: [...r.querySelectorAll('.cv-musidx-name')].map(e => ({ t: window.__pl.t(e), h: Math.round(e.getBoundingClientRect().height), sw: e.scrollWidth, cw: e.clientWidth })).sort((a, b) => b.t.length - a.t.length)[0] }; });
    check(l.side <= 0, 'no sideways scroll on the index', l.side + 'px');
    check(!l.clip.length, 'no card text is cut off', list(l.clip));
    say('info', 'longest museum name "' + l.longest.t + '" takes ' + l.longest.h + 'px of height (' + l.longest.sw + ' wide in a ' + l.longest.cw + 'px box)');
    if (PHONE) check(!l.small.length, 'index controls are big enough to tap', list(l.small)); else say('info', 'index controls under 24px in one dimension: ' + list(l.small));
  });

  // ── B. chosen museum pages, then every museum ──
  let CASES = null;
  await section('museum pages — chosen cases', async () => {
    await load('museums', '.cv-musidx-card');
    CASES = await run(function () {
      const pl = window.__pl, rows = MUSEUMS.map(m => ({ id: m.id, ...pl.mus(m.id) }));
      const pick = (f, s) => { const c = rows.filter(f); if (s) c.sort(s); return c.length ? c[0].id : null; };
      return {
        biggest: pick(() => true, (a, b) => b.met - a.met),
        single: pick(r => r.met === 1),
        unwalked: pick(r => r.met === 0 && r.held > 0, (a, b) => b.held - a.held),
        quiet: pick(r => r.met === 0 && r.held === 0),
        withHL: pick(r => r.met > 0 && r.hl > 0, (a, b) => b.hl - a.hl),
        noHL: pick(r => r.met > 0 && r.hl === 0 && r.enc > 0, (a, b) => b.met - a.met),
        mostEnc: pick(() => true, (a, b) => b.enc - a.enc),
        withExh: pick(r => r.exh.length > 0, (a, b) => b.loan - a.loan),
        withWish: pick(r => r.wishHere > 0, (a, b) => b.wishHere - a.wishHere),
        withUnsure: pick(r => r.unsure > 0, (a, b) => b.unsure - a.unsure),
        onlyUnsure: pick(r => r.met === 0 && r.unsure > 0, (a, b) => b.unsure - a.unsure),
      };
    });
    say('info', 'cases: ' + Object.entries(CASES).map(([k, v]) => k + '=' + v).join(' · '));
    for (const [kind, id] of Object.entries(CASES)) {
      if (!id) { say('info', 'no museum fits "' + kind + '"'); continue; }
      await route('museum/' + id, "!!document.querySelector('.cv-museum') && window.__pl.t(document.querySelector('.cv-mus-h1')) === " + J((IDX && IDX.data[id] || {}).name || ''));
      await revealAll('.cv-museum a.cv-card, .cv-museum .cv-a-unmet-item'); await x('window.scrollTo(0, 0)'); await settle(400);
      const p = await run(MUSREAD), d = await run(function (id) { return window.__pl.mus(id); }, id);
      const sec = (re) => p.secs.find(s => re.test(s.label));
      const enc = sec(/encounters/i), loan = sec(/on loan/i), held = sec(/^Held here/i), why = sec(/Reasons to return/i), un = sec(/Still in the building/i), uns = sec(/^Unsure/i);
      const n = (s) => s ? s.cards.length : 0;
      const metPrinted = parseInt((p.stats.find(s => /works? met/.test(s)) || '0'), 10);
      const allCards = p.secs.flatMap(s => s.cards.map(c => c + '@' + s.label.slice(0, 18)));
      const ids = p.secs.flatMap(s => s.cards), twice = [...new Set(ids.filter((c, i) => ids.indexOf(c) !== i))];
      say('info', kind + ' ' + id + ': "' + p.h1 + '" · ' + p.sub + ' · stats: ' + p.stats.join(' ') + ' · sections: ' + p.secs.map(s => s.label.slice(0, 26) + ' [' + (s.cards.length || s.items) + ']').join(' · '));
      check(metPrinted === d.met && n(enc) === d.enc && n(loan) === d.loan, kind + ': "N works met" and the walls agree with the data', id + ': prints ' + metPrinted + ' met · encounters wall ' + n(enc) + ' (data ' + d.enc + ') · on-loan wall ' + n(loan) + ' (data ' + d.loan + ')');
      check(n(held) === d.held, kind + ': "Held here" lists the never-met works catalogued there', id + ': ' + n(held) + ' tiles, data ' + d.held);
      check(n(uns) === d.unsure && n(why) === d.wishHere, kind + ': unsure sightings have their own group, wish-list works are under the reasons to return', id + ': "Unsure" ' + n(uns) + ' tiles (data ' + d.unsure + ') · reasons to return ' + n(why) + ' (data ' + d.wishHere + ')');
      if (!d.met) say('info', kind + ' ' + id + ' with nothing met: stats "' + p.stats.join(' ') + '"');
      check(!twice.length, kind + ': no work appears twice on the page', id + ': ' + twice.length + ' twice — ' + list(twice.map(t => t + ' in ' + allCards.filter(c => c.startsWith(t + '@')).map(c => '"' + c.split('@')[1] + '"').join(' & ')), 3));
      const um = p.stats.find(s => /unmet major/.test(s)); if (um || un) check(parseInt(um, 10) === p.unmetItems, kind + ': "N unmet majors" is the tiles under "Still in the building"', id + ': "' + um + '" · ' + p.unmetItems + ' tiles · ' + d.hl + ' highlights in the data');
      const chipSum = p.artChips.reduce((s, c) => s + c.n, 0), artData = Object.values(d.arts).reduce((s, v) => s + v, 0);
      check(chipSum === artData && p.artChips.length === Object.keys(d.arts).length, kind + ': the artist chips add up to the works met', id + ': ' + p.artChips.length + ' chips summing ' + chipSum + ' · data ' + Object.keys(d.arts).length + ' artists, ' + artData + ' works');
      if (d.exh.length) { const named = d.exh.filter(nm => p.exhText.includes(nm)).length; check(named === d.exh.length, kind + ': the registered exhibitions at the venue are named on its page', id + ': ' + named + ' of ' + d.exh.length + ' named ("' + p.exhText.slice(0, 120) + '") · on-loan wall ' + n(loan)); }
      check(!p.hlRaw.length, kind + ': no highlight caption shows a Wikidata address or a bare Q-number', id + ': ' + list(p.hlRaw, 3));
      check(!p.badLinks.length && !p.raw.length, kind + ': links resolve and no raw markup shows', id + ': ' + p.nLinks + ' in-app links, unresolved ' + list(p.badLinks) + ' · markup ' + list(p.raw));
      const empty = p.secs.filter(s => !s.cards.length && !s.items).map(s => s.label);
      check(!empty.length, kind + ': no heading stands over nothing', id + ': ' + list(empty));
      if (!d.met && !d.held) say('info', kind + ' ' + id + ' has nothing met and nothing held: the page is ' + p.text + ' characters of text under its header, sections ' + list(p.secs.map(s => s.label)));
      await shot('02-museum-' + kind);
    }
  });

  await section('museum page — filters, a work and Back, peek, read tiers', async () => {
    const id = CASES.mostEnc;
    await load('museum/' + id, '.cv-mus-filters');
    const chips = await x("[...document.querySelectorAll('.cv-mus-filters')][0] ? [...document.querySelectorAll('.cv-mus-filters')][0].querySelectorAll('button.cv-mus-filt').length : 0");
    const res = [];
    for (let i = 1; i < chips; i++) {
      const p = await run(function (i) { const b = document.querySelectorAll('.cv-mus-filters')[0].querySelectorAll('button.cv-mus-filt')[i]; return { label: b.title || window.__pl.t(b), p: window.__pl.aim(b) }; }, i);
      await settle(200); await hit(p.p); await settle(700);
      await revealAll('.cv-museum a.cv-card');
      const r = await run(function (id, label) {
        const pl = window.__pl, enc = pl.E.filter(w => pl.seenL(w).includes(id) && w.via !== 'exhibition' && !isUnseen(w));
        const pred = { 'floored': isFloored, 'loved': isLoved, 'liked': isLiked, 'seen': w => w.seenConfidence === 'sure', 'probably': w => w.seenConfidence !== 'sure', 'has a read — a written close reading of the work': hasReadPass, 'has a study tour — a walked close reading of the surface': w => !!(window.CANVAS_INSPECT || {})[w.id] };
        const key = Object.keys(pred).find(k => label.toLowerCase().startsWith(k)) || null;
        const want = key ? enc.filter(pred[key]).length : null;
        const fs = document.querySelectorAll('.cv-mus-filters')[0], nTxt = pl.t(fs && fs.querySelector('.cv-mus-filt-n'));
        const lead = document.querySelector('.cv-mus-lead'); const wall = lead ? lead.closest('.cv-wall') : null;
        const shown = wall ? wall.querySelectorAll('a.cv-card').length : 0;
        const on = [...fs.querySelectorAll('button.cv-mus-filt')].filter(b => b.dataset.on === 'true').map(b => pl.t(b));
        return { key, want, nTxt, shown, on, none: !!document.querySelector('.cv-mus-filt-none') };
      }, id, p.label);
      res.push(p.label.split(' —')[0] + ': "' + r.nTxt + '", ' + r.shown + ' tiles' + (r.want != null ? ', data ' + r.want : '') + (r.none ? ' (empty message)' : ''));
      if (r.want != null) check(r.shown === r.want && (r.nTxt === r.want + ' of ' + (await run(function (id) { const pl = window.__pl; return pl.E.filter(w => pl.seenL(w).includes(id) && w.via !== 'exhibition' && !isUnseen(w)).length; }, id)) || r.want === 0), 'museum filter "' + p.label.split(' —')[0] + '" shows what it says', id + ': ' + res[res.length - 1]);
      // switch it off again
      const off = await run(function (i) { const fs = document.querySelectorAll('.cv-mus-filters')[0]; return window.__pl.aim(fs.querySelectorAll('button.cv-mus-filt')[i]); }, i);
      await settle(150); await hit(off); await settle(500);
    }
    const back = await run(function () { const fs = document.querySelectorAll('.cv-mus-filters')[0]; return [...fs.querySelectorAll('button.cv-mus-filt')].filter(b => b.dataset.on === 'true').map(b => window.__pl.t(b)); });
    check(J(back) === J(['all']), 'pressing a chip twice leaves only "all" lit', 'lit: ' + list(back));
    // open a work from the encounters wall with a real click, check the reader, Back
    await x('window.scrollTo(0, 0)'); await settle(300);
    const card = await run(function () { const a = [...document.querySelectorAll('.cv-museum a.cv-card')][7] || document.querySelector('.cv-museum a.cv-card'); return { href: a.getAttribute('href'), title: window.__pl.t(a.querySelector('.cv-title')), p: window.__pl.aim(a) }; });
    await settle(400);
    await hit(card.p); const y0 = pressY; await settle(1800);
    const rd = await run(function () { return { hash: location.hash, txt: (document.body.innerText || '').slice(0, 0), title: document.title, has: !!document.querySelector('.cv-museum') }; });
    const readerShows = await x('(() => { const t = document.body.innerText; return t.includes(' + J(card.title) + '); })()');
    check(rd.hash === card.href && readerShows, (PHONE ? 'a tap' : 'a click') + ' on a work opens the reader for that work', card.href + ' "' + card.title + '" → ' + rd.hash);
    if (rd.hash.startsWith('#/work/')) { await x('history.back()'); await settle(1500); }
    const top0 = pressTop;
    const bk = await x("({ hash: decodeURIComponent(location.hash), y: Math.round(scrollY), top: (() => { const a = document.querySelector('.cv-museum a.cv-card[href=" + J(J(card.href)).slice(1, -1) + "]'); return a ? Math.round(a.getBoundingClientRect().top) : null; })() })");
    check(bk.hash === '#/museum/' + id && (Math.abs(bk.y - y0) < 150 || (top0 != null && bk.top != null && Math.abs(bk.top - top0) < 150)), 'Back from the work returns to the same place on the museum page', 'left at ' + y0 + 'px (the work at ' + top0 + 'px on screen) · back at ' + bk.y + 'px (the work at ' + bk.top + 'px) on ' + bk.hash);
    // the filter you had on survives a trip to the reader
    const f1 = await run(function () { const b = document.querySelectorAll('.cv-mus-filters')[0].querySelectorAll('button.cv-mus-filt'); const b2 = [...b].find(e => e.title === 'seen') || b[1]; return { t: b2.title, p: window.__pl.aim(b2) }; });
    await settle(200); await hit(f1.p); await settle(600);
    const c2 = await run(function () { const lead = document.querySelector('.cv-mus-lead'); const a = lead ? lead.closest('.cv-wall').querySelector('a.cv-card') : null; return a ? window.__pl.aim(a) : null; });
    if (c2) { await settle(300); await hit(c2); await settle(1500); if ((await x('location.hash')).startsWith('#/work/')) { await x('history.back()'); await settle(1500); }
      const kept = await run(function () { const fs = document.querySelectorAll('.cv-mus-filters')[0]; return fs ? [...fs.querySelectorAll('button.cv-mus-filt')].filter(b => b.dataset.on === 'true').map(b => b.title) : []; });
      check(kept.includes(f1.t), 'a filter you set is still set when you come Back from a work', '"' + f1.t + '" set · after Back lit: ' + list(kept)); }
    // reload keeps the museum
    await x('window.scrollTo(0, 900)'); await settle(300);
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-mus-h1')", 60000); await settle(2000); await boot();
    const rl = await x("({ hash: decodeURIComponent(location.hash), y: Math.round(scrollY) })");
    say(rl.hash === '#/museum/' + id ? 'info' : 'FINDING', 'reload of a museum page stays on ' + rl.hash + ' and comes back at ' + rl.y + 'px (left at 900px)');
    // a highlight that is not in the canon opens the peek in place; Escape closes it
    const hlId = CASES.withHL; await route('museum/' + hlId, "!!document.querySelector('.cv-a-unmet-item')");
    const pk = await run(function () { const a = [...document.querySelectorAll('.cv-a-unmet-item a')].find(a => a.getAttribute('href') === '#'); if (!a) return null; return { title: (a.getAttribute('title') || '').replace(/ — look closer$/, ''), p: window.__pl.aim(a) }; });
    if (!pk) say('info', hlId + ' has no highlight outside the canon to peek at');
    else { await settle(300); await hit(pk.p); await settle(900);
      const pv = await run(function () { const d = document.querySelector('.cv-peek'); return d ? { title: window.__pl.t(d.querySelector('.cv-peek-title')), wd: !!d.querySelector('a[href*="wikidata.org/wiki/Q"]'), hash: location.hash } : null; });
      check(pv && pv.title === pk.title, 'a highlight not in the canon opens a look-closer card for that highlight', hlId + ': "' + pk.title + '" → ' + (pv ? '"' + pv.title + '"' + (pv.wd ? ' with a Wikidata link' : '') + ' at ' + pv.hash : 'nothing'));
      await shot('03-museum-peek');
      await key('Escape', 'Escape', 27); await settle(400);
      check(!(await x("!!document.querySelector('.cv-peek')")), 'Escape closes the look-closer card', ''); }
    // the read pane's Info / Interpretation tiers
    const tierM = await x("(() => { const A = window.CANVAS_MUSEUM_ABOUT || {}; return Object.keys(A).find(k => A[k] && A[k].deep && MUS_BY_ID[k]) || null; })()");
    if (tierM) { await route('museum/' + tierM, "!!document.querySelector('.cv-r-tiers button')");
      const t1 = await x("window.__pl.t(document.querySelector('.cv-r-read-txt'))");
      const b = await run(function () { return window.__pl.aim(document.querySelectorAll('.cv-r-tiers button')[1]); }); await settle(200); await hit(b); await settle(500);
      const t2 = await x("({ t: window.__pl.t(document.querySelector('.cv-r-read-txt')), on: window.__pl.t(document.querySelector('.cv-r-tiers button[data-on=\"true\"]')) })");
      check(t2.t && t2.t !== t1 && /Interpretation/.test(t2.on), 'the museum read\'s Interpretation tier swaps the text', tierM + ': ' + t1.length + ' → ' + t2.t.length + ' characters, lit "' + t2.on + '"'); }
  });

  await section('museum pages — every museum', async () => {
    await load('museums', '.cv-musidx-card');
    const ids = await x('MUSEUMS.map(m => m.id)');
    const bad = { spill: [], open: [], name: [], code: [], met: [], walls: [], held: [], twice: [], links: [], raw: [], empty: [], unmet: [], fl: [], chips: [], idx: [], side: [], img: [], groups: [], exh: [], hlRaw: [], zero: [] };
    let twiceN = 0, twiceMus = 0;
    for (const id of ids) {
      const ok = await route('museum/' + id, "!!document.querySelector('.cv-museum .cv-mus-h1') && location.hash === " + J('#/museum/' + id), 12000);
      if (!ok) { bad.open.push(id); continue; }
      await revealAll('.cv-museum a.cv-card, .cv-museum .cv-a-unmet-item');
      const p = await run(MUSREAD), d = await run(function (id) { const r = window.__pl.mus(id); const D = (window.CANVAS_MUSEUM_DATA || {})[id] || {}; return { ...r, name: window.__pl.clean(MUS_BY_ID[id].name), founded: D.founded || null, visitors: D.visitors || null, site: D.site || null, works: D.works || null, side: window.__pl.side() }; }, id);
      if (p.h1 !== d.name) bad.name.push(id + ' "' + p.h1 + '"');
      if (/· [A-Z]{2}$/.test(p.sub)) bad.code.push(id + ' "' + p.sub + '"');
      const sec = (re) => p.secs.find(s => re.test(s.label)), n = (s) => s ? s.cards.length : 0;
      const metPrinted = parseInt((p.stats.find(s => /works? met/.test(s)) || '0'), 10);
      if (metPrinted !== d.met) bad.met.push(id + ' ' + metPrinted + '/' + d.met);
      if (IDX && IDX.cards.find(c => c.id === id) && IDX.cards.find(c => c.id === id).met !== metPrinted) bad.idx.push(id);
      if (n(sec(/encounters/i)) !== d.enc || n(sec(/on loan/i)) !== d.loan) bad.walls.push(id + ' ' + n(sec(/encounters/i)) + '+' + n(sec(/on loan/i)) + ' vs ' + d.enc + '+' + d.loan);
      if (n(sec(/^Held here/i)) !== d.held) bad.held.push(id + ' ' + n(sec(/^Held here/i)) + '/' + d.held);
      if (n(sec(/^Unsure/i)) !== d.unsure || n(sec(/Reasons to return/i)) !== d.wishHere) bad.groups.push(id + ' unsure ' + n(sec(/^Unsure/i)) + '/' + d.unsure + ', return ' + n(sec(/Reasons to return/i)) + '/' + d.wishHere);
      if (d.exh.length && d.exh.some(nm => !p.exhText.includes(nm))) bad.exh.push(id + ' ' + d.exh.filter(nm => p.exhText.includes(nm)).length + '/' + d.exh.length);
      if (p.hlRaw.length) bad.hlRaw.push(id + ' "' + p.hlRaw[0].slice(0, 60) + '"');
      if (p.stats.some(t => /^0 works? met/.test(t))) bad.zero.push(id);
      const all = p.secs.flatMap(s => s.cards), tw = new Set(all.filter((c, i) => all.indexOf(c) !== i)); if (tw.size) { twiceN += tw.size; twiceMus++; bad.twice.push(id + ' ' + tw.size); }
      if (p.badLinks.length) bad.links.push(id + ' ' + p.badLinks[0]);
      if (p.raw.length) bad.raw.push(id + ' "' + p.raw[0] + '"');
      if (p.spill.length) bad.spill.push(id + ' "' + p.spill[0] + '"');
      const empty = p.secs.filter(s => !s.cards.length && !s.items); if (empty.length) bad.empty.push(id + ' "' + empty[0].label + '"');
      const um = p.stats.find(s => /unmet major/.test(s)); if ((um ? parseInt(um, 10) : 0) !== p.unmetItems) bad.unmet.push(id + ' "' + (um || 'no count') + '" vs ' + p.unmetItems + ' tiles');
      const flP = parseInt(((p.stats.find(s => /peaked/.test(s)) || '★ 0').replace('★', '')), 10); if (flP !== d.floored) bad.fl.push(id + ' ★' + flP + '/' + d.floored);
      const ct = p.chips.map(c => c.t);
      if (d.founded && !ct.includes('est. ' + d.founded)) bad.chips.push(id + ' founded');
      if (d.site && !p.chips.some(c => c.href === d.site)) bad.chips.push(id + ' site');
      if (d.visitors && !ct.some(t => /visitors\/yr$/.test(t))) bad.chips.push(id + ' visitors');
      if (d.works && !p.stats.some(s => s.includes('of ~' + d.works.toLocaleString('en-US')))) bad.chips.push(id + ' collection size');
      if (d.side > 0) bad.side.push(id + ' ' + d.side + 'px');
    }
    say('info', ids.length + ' museum pages opened in turn');
    check(!bad.open.length, 'every museum page opens', list(bad.open));
    check(!bad.name.length, 'every heading is the museum\'s name', list(bad.name));
    check(!bad.code.length, 'every city line names its country', list(bad.code));
    check(!bad.met.length, 'every "N works met" agrees with the data', list(bad.met));
    check(!bad.idx.length, 'every museum page and its index card print the same met count', list(bad.idx));
    check(!bad.walls.length, 'every encounters / on-loan wall holds the works logged there', list(bad.walls));
    check(!bad.held.length, 'every "Held here" holds the never-met works catalogued there', list(bad.held));
    check(!bad.groups.length, 'every unsure sighting is in its own group and every wish-list work under the reasons to return', list(bad.groups));
    check(!bad.zero.length, 'no museum header says "0 works met"', list(bad.zero));
    check(!bad.exh.length, 'every museum page names the registered exhibitions held there', list(bad.exh));
    check(!bad.hlRaw.length, 'no highlight caption on any museum page shows a Wikidata address or a bare Q-number', list(bad.hlRaw));
    check(!bad.fl.length, 'every "★ N peaked" agrees with the data', list(bad.fl));
    check(!bad.unmet.length, 'every "N unmet majors" is the tiles listed', list(bad.unmet));
    check(!bad.chips.length, 'every header fact in the data is on the page', list(bad.chips));
    check(!bad.twice.length, 'no museum page lists a work twice', twiceN + ' works twice on ' + twiceMus + ' pages: ' + list(bad.twice));
    check(!bad.links.length, 'every in-app link on a museum page resolves', list(bad.links));
    check(!bad.raw.length, 'no raw markup on any museum page', list(bad.raw));
    check(!bad.spill.length, 'no caption runs out of its box on a museum page', list(bad.spill));
    check(!bad.empty.length, 'no museum page has a heading over nothing', list(bad.empty));
    check(!bad.side.length, 'no museum page scrolls sideways', list(bad.side));
    const unw = CASES && CASES.unwalked; if (unw) { await route('museum/' + unw, "!!document.querySelector('.cv-mus-h1')"); await settle(2500); const br = await run(function () { return window.__pl.brokenImgs(document.querySelector('.cv-museum')); }); check(!br.length, 'pictures on a museum page are not broken', unw + ': ' + list(br));
      await x('window.scrollTo(0, 0)'); await settle(5000);
      const iv = await run(function () { const im = [...document.querySelectorAll('.cv-museum .cv-a-unmet-item img, .cv-museum .cv-a-unmet-item .cv-lazy, .cv-museum a.cv-card img')].filter(i => { const b = i.getBoundingClientRect(); return b.width > 0 && b.top < innerHeight && b.bottom > 0; }); return { n: im.length, ok: im.filter(i => i.tagName === 'IMG' && i.complete && i.naturalWidth > 0).length, blank: im.filter(i => !(i.tagName === 'IMG' && i.complete && i.naturalWidth > 0)).map(i => (i.getAttribute('alt') || '').slice(0, 40)) }; });
      check(iv.ok === iv.n, 'the pictures in the first screen of a museum page arrive', unw + ': ' + iv.ok + ' of ' + iv.n + ' loaded after 5 s · still blank: ' + list(iv.blank, 5)); await shot('04b-museum-first-screen-5s'); }
  });

  await section('museum page — layout at ' + W + 'px', async () => {
    const id = CASES.biggest;
    await load('museum/' + id, '.cv-mus-h1');
    const l = await run(function () { const r = document.querySelector('.cv-museum'); return { side: window.__pl.side(), small: window.__pl.small(r), clip: window.__pl.clipped(r) }; });
    check(l.side <= 0, 'no sideways scroll on a museum page', l.side + 'px');
    check(!l.clip.length, 'no text on the museum page is cut off', list(l.clip));
    if (PHONE) check(!l.small.length, 'museum page controls are big enough to tap', list(l.small)); else say('info', 'museum page controls under 24px in one dimension: ' + list(l.small));
    // keyboard: the filter chips and the cards take focus
    await x('document.activeElement && document.activeElement.blur && document.activeElement.blur(); window.scrollTo(0,0)');
    const seen = new Set(); let firstCard = null, ring = null;
    for (let i = 0; i < 60; i++) { await tab(); const e = await run(function () { const e = document.activeElement; if (!e) return null; const cs = getComputedStyle(e); return { k: e.className && String(e.className).split(' ')[0], href: e.getAttribute('href'), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 }; }); if (!e) continue; seen.add(e.k); if (e.k === 'cv-card' && !firstCard) { firstCard = i + 1; ring = e.ring; break; } }
    check(firstCard && ring, 'Tab reaches the works on a museum page with a visible focus', 'first work after ' + firstCard + ' Tabs, focus ring ' + ring + ' · stops on the way: ' + [...seen].join(', '));
    await shot('04-museum-layout');
    // the walls here grow by chunks of 30 as you scroll: does the work in the middle of the screen stay
    // where it was when the next chunk mounts? (the artist pages deal into fixed columns instead —
    // Fuad 2026-09-28 on the Wall: "ideally we'd just populate artworks at the bottom and not shuffle")
    const SCROLLWATCH = function () { return new Promise(res => { const out = []; let step = 0;
      const centre = () => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e && e.closest('a.cv-card'); };
      const go = () => { if (step >= 8) return res(out); step++; window.scrollBy(0, Math.round(innerHeight * 0.7)); const a = centre(); const href = a ? a.getAttribute('href') : null; const t0 = a ? a.getBoundingClientRect().top : null; const n0 = document.querySelectorAll('.cv-museum a.cv-card').length; let f = 0;
        const tick = () => { f++; if (f < 40) return requestAnimationFrame(tick); const b = href ? document.querySelector('.cv-museum a.cv-card[href="' + href + '"]') : null; out.push({ step, href: href ? href.slice(7) : null, grew: document.querySelectorAll('.cv-museum a.cv-card').length - n0, moved: t0 != null && b ? Math.round(b.getBoundingClientRect().top - t0) : null }); setTimeout(go, 300); };
        requestAnimationFrame(tick); };
      go(); }); };
    for (const mid of [...new Set([CASES.mostEnc, CASES.withHL])]) {
      await load('museum/' + mid, '.cv-museum a.cv-card'); await settle(1500);
      const r = await run(SCROLLWATCH);
      const jumps = r.filter(s => s.grew > 0 && s.moved != null && Math.abs(s.moved) > 40);
      check(!jumps.length, 'the work under your eyes stays put when the next chunk of a museum wall mounts', mid + ': ' + r.filter(s => s.grew > 0).length + ' chunks mounted over 8 scroll steps; the work at the centre moved ' + (jumps.map(s => s.moved + 'px (' + s.href.slice(0, 36) + ')').join(', ') || 'not at all'));
    }
  });

  // ── C. the deck ──
  await section('deck — a museum\'s highlights, part by part', async () => {
    await load('museums', '.cv-musidx-card');
    const dk = await run(function () { const HL = window.CANVAS_HIGHLIGHTS; const canon = new Set(WORKS.map(w => (AD.artworks[w.id] || {}).qid).filter(Boolean)); const rows = Object.keys(HL).filter(k => MUS_BY_ID[k]).map(k => ({ id: k, n: HL[k].filter(w => !canon.has(w.qid)).length, titles: HL[k].filter(w => !canon.has(w.qid)).map(w => window.__pl.hlT(w.title)) })).sort((a, b) => b.n - a.n); const empty = Object.keys(HL).filter(k => MUS_BY_ID[k] && !rows.find(r => r.id === k).n); return { big: rows[0], small: rows.filter(r => r.n >= 3 && r.n <= 40).pop(), empty, noHL: MUSEUMS.map(m => m.id).find(k => !HL[k]) }; });
    const id = dk.big.id, total = dk.big.n, parts = Math.ceil(total / 40);
    say('info', 'deck of ' + id + ': ' + total + ' cards (highlights minus the canon), ' + parts + ' part(s)');
    // a deck opened cold (deep link or reload): do the number keys answer before anything is clicked?
    await load('deck/' + id, '.cv-deck-prog'); await settle(1000);
    { const a = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))"); await keyChar('1'); await settle(300); const b = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))");
      check(b !== a, 'on a deck opened from its URL, the number keys answer cards', 'pressed 1: "' + a.slice(0, 7) + '" → "' + b.slice(0, 7) + '"');
      if (b === a) { const btn = await run(function () { return window.__pl.aim(document.querySelector('.cv-deck-btns button[data-v="no"]')); }); await hit(btn); await settle(400); await keyChar('1'); await settle(300); const c = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))"); say('info', 'after one press of the "didn\'t see it" button and then the key 1, the readout is "' + c.slice(0, 7) + '" — the keys work from then on: ' + c.startsWith('3 /')); } }
    // reload with answers stored: where does the part reopen?
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-deck-prog')", 60000); await settle(2000); await boot();
    { const nAns = await x("(() => { try { return Object.keys(JSON.parse(localStorage.getItem('canvas-deck-" + id + "')) || {}).length; } catch (e) { return -1; } })()"); const r = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))");
      check(r.startsWith((nAns + 1) + ' / '), 'a reloaded deck reopens on the first card not yet answered', nAns + ' answers stored · reopens at "' + r.slice(0, 7) + '"'); }
    // the walk itself, arriving the way a visitor would (the app already running), on a clean slate
    await x("localStorage.removeItem('canvas-deck-" + id + "')");
    await load('museums', '.cv-musidx-card'); await route('deck/' + id, "!!document.querySelector('.cv-deck-prog')"); await settle(500);
    const st = await run(function () { const pl = window.__pl; return { parts: [...document.querySelectorAll('.cv-deck-part')].map(a => ({ t: pl.t(a), href: a.getAttribute('href'), on: a.classList.contains('cv-deck-part-on') })), prog: pl.t(document.querySelector('.cv-deck-prog')), head: pl.t(document.querySelector('.cv-deck-head')), title: pl.t(document.querySelector('.cv-deck-card .cv-title')), nav: pl.navOn() }; });
    const sum = st.parts.reduce((s, p) => s + parseInt((p.t.match(/·(\d+)/) || [])[1] || '0', 10), 0);
    check(st.parts.length === (parts > 1 ? parts : 0) && (parts === 1 || sum === total), 'the deck\'s parts add up to the whole', st.parts.map(p => p.t + (p.on ? ' (lit)' : '')).join(' · ') + ' = ' + sum + ' · data ' + total);
    check(st.prog.startsWith('1 / ' + Math.min(40, total)) && st.title === dk.big.titles[0], 'the deck opens on card 1 of its part', '"' + st.prog + '" · "' + st.title + '"');
    check(J(st.nav) === J(['Museums']), 'the nav lights Museums on a museum\'s deck', list(st.nav));
    await shot('05-deck-open');
    // walk part 1 with the keyboard: every card once, in order, the readout following
    const n1 = Math.min(40, total), seen = [], progs = [];
    for (let k = 0; k < n1; k++) { const s = await run(function () { const pl = window.__pl; return { t: pl.t(document.querySelector('.cv-deck-card .cv-title')), p: pl.t(document.querySelector('.cv-deck-prog')) }; }); seen.push(s.t); progs.push(s.p); if (k === 1) { await key('Backspace', 'Backspace', 8); const bb = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))"); check(bb.startsWith('1 / '), 'Backspace steps back one card', '"' + s.p + '" → "' + bb + '"'); await keyChar('1'); }
      await keyChar(k % 3 === 0 ? '1' : k % 3 === 1 ? '2' : '3'); }
    const wantT = dk.big.titles.slice(0, n1), badPos = progs.map((p, k) => p.startsWith((k + 1) + ' / ' + n1) ? null : k + 1 + ':"' + p + '"').filter(Boolean);
    check(J(seen) === J(wantT), 'the keys 1–3 walk every card of part 1 once, in order', seen.length + ' cards seen, ' + new Set(seen).size + ' distinct, ' + seen.filter((t, k) => t !== wantT[k]).length + ' out of place');
    check(!badPos.length, 'the position readout follows the walk', list(badPos));
    const end = await run(function () { const pl = window.__pl; const nx = document.querySelector('.cv-deck-btn-next'); return { head: pl.t(document.querySelector('.cv-deck-head')), sum: pl.t(document.querySelector('.cv-deck-sum')), next: nx ? nx.getAttribute('href') : null, hash: location.hash }; });
    check(/Part 1 done/.test(end.head) && (parts === 1 || end.next === '#/deck/' + id + '/2'), 'the end of a part says so and offers the next', '"' + end.head + '" · "' + end.sum + '" · next ' + end.next + ' · URL ' + end.hash);
    const rec = parseInt(end.sum, 10), wantRec = Math.ceil(n1 / 3) - 0; // every third card from the second got "3" = saw it
    say('info', 'summary after answering 1/2/3 in turn across ' + n1 + ' cards: "' + end.sum + '"');
    await shot('06-deck-end');
    // reload: the answers are kept, so the part reopens on its summary
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-deck')", 60000); await settle(2000); await boot();
    const rl = await x("({ hash: location.hash, head: window.__pl.t(document.querySelector('.cv-deck-head')) })");
    check(rl.hash === '#/deck/' + id && /done/.test(rl.head), 'a reload keeps the deck, its part and its answers', rl.hash + ' "' + rl.head + '"');
    if (parts > 1) {
      const nx = await run(function () { return window.__pl.aim(document.querySelector('.cv-deck-btn-next')); });
      if (nx) { await hit(nx); await settle(1200); } else { say('info', '(no "Continue to Part 2" on screen after the reload; part 2 opened from its URL instead)'); await route('deck/' + id + '/2', "location.hash.endsWith('/2') && !!document.querySelector('.cv-deck')"); await settle(800); }
      const p2 = await run(function () { const pl = window.__pl; return { hash: location.hash, prog: pl.t(document.querySelector('.cv-deck-prog')), title: pl.t(document.querySelector('.cv-deck-card .cv-title')), on: pl.t(document.querySelector('.cv-deck-part-on')) }; });
      const n2 = Math.min(40, total - 40);
      check(p2.hash === '#/deck/' + id + '/2' && p2.prog.startsWith('1 / ' + n2) && p2.title === dk.big.titles[40] && /Part 2/.test(p2.on), '"Continue to Part 2" opens part 2 on its first card', p2.hash + ' "' + p2.prog + '" · "' + p2.title + '" · lit "' + p2.on + '"');
      await x('history.back()'); await settle(1500);
      const b1 = await x("({ hash: location.hash, head: window.__pl.t(document.querySelector('.cv-deck-head')) })");
      check(b1.hash === '#/deck/' + id && /done/.test(b1.head), 'Back from part 2 returns to part 1', b1.hash + ' "' + b1.head + '"');
      await route('deck/' + id + '/99', "!!document.querySelector('.cv-deck')"); await settle(600);
      const p99 = await x("({ hash: location.hash, on: window.__pl.t(document.querySelector('.cv-deck-part-on')), prog: window.__pl.t(document.querySelector('.cv-deck-prog')) })");
      check(p99.hash === '#/deck/' + id + '/' + parts && new RegExp('Part ' + parts).test(p99.on), 'an out-of-range part shows the last part and the address follows', 'asked for /99 → ' + p99.hash + ' showing "' + p99.on + '" — ' + p99.prog);
    }
    // the start: a fresh deck with real button presses — feeling then seen
    const sid = dk.small ? dk.small.id : id;
    await load('museums', '.cv-musidx-card'); await route('deck/' + sid, "!!document.querySelector('.cv-deck-btns')"); await settle(500);
    const love = await run(function () { return window.__pl.aim(document.querySelector('.cv-deck-love button[data-love="2"]')); }); await hit(love); await settle(300);
    const lit = await x("window.__pl.t(document.querySelector('.cv-deck-love button[data-on=\"true\"]'))");
    const t1 = await x("window.__pl.t(document.querySelector('.cv-deck-card .cv-title'))");
    const saw = await run(function () { return window.__pl.aim(document.querySelector('.cv-deck-btns button[data-v="no"]')); }); await hit(saw); await settle(500);
    const after = await run(function () { const pl = window.__pl; let st = {}; try { st = JSON.parse(localStorage.getItem('canvas-deck-' + location.hash.split('/')[2])) || {}; } catch (e) {} return { prog: pl.t(document.querySelector('.cv-deck-prog')), love: pl.t(document.querySelector('.cv-deck-love button[data-on="true"]')), stored: Object.values(st) }; });
    check(/love/.test(lit) && after.prog.startsWith('2 / ') && after.stored.length === 1 && after.stored[0].seen === 'no' && after.stored[0].love === 2 && /nothing special/.test(after.love), 'a ♥ then "didn\'t see it" records both and deals the next card with the feeling reset', sid + ': lit "' + lit + '" on "' + t1 + '" → "' + after.prog + '", stored ' + J(after.stored) + ', feeling now "' + after.love + '"');
    // typing digits in the search bar on a deck page
    await x('window.scrollTo(0, 0)'); await settle(250);   // the bar is in the header: scroll up to it, as a hand would (2026-12-17)
    const sb = await x("(() => { const i = document.querySelector('.cv-head input'); if (!i) return null; const b = i.getBoundingClientRect(); return { x: Math.round(b.left + 20), y: Math.round(b.top + b.height / 2) }; })()");
    if (sb) { await hit(sb); await settle(300); const pb = await x("window.__pl.t(document.querySelector('.cv-deck-prog'))"); await keyChar('3'); await keyChar('1'); await settle(300);
      const pa = await x("({ prog: window.__pl.t(document.querySelector('.cv-deck-prog')), val: (document.querySelector('.cv-head input') || {}).value, focus: document.activeElement && document.activeElement.tagName })");
      check(pa.prog === pb, 'typing digits into the search bar does not answer deck cards', 'typed "31" into the search bar (focus ' + pa.focus + ', it holds "' + pa.val + '"): deck "' + pb + '" → "' + pa.prog + '"');
      await x("(() => { const i = document.querySelector('.cv-head input'); if (i) { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, ''); i.dispatchEvent(new Event('input', { bubbles: true })); i.blur(); } })()"); await settle(300); }
    // Escape leaves the deck
    await key('Escape', 'Escape', 27); await settle(900);
    say('info', 'Escape on a deck → ' + (await x('location.hash')));
    // museums with highlights but nothing left to deal, and one with none
    if (dk.empty.length) { await route('deck/' + dk.empty[0], "!!document.querySelector('main#cv-main > *')"); await settle(500); say('info', 'deck of ' + dk.empty[0] + ' (every highlight already in the canon): "' + (await x("window.__pl.t(document.querySelector('main#cv-main'))")).slice(0, 80) + '"'); }
    if (dk.noHL) { await route('deck/' + dk.noHL, "!!document.querySelector('main#cv-main > *')"); await settle(500); say('info', 'deck of ' + dk.noHL + ' (no highlights): "' + (await x("window.__pl.t(document.querySelector('main#cv-main'))")).slice(0, 80) + '"'); }
    say('info', 'no page links to a museum deck — "grade this museum\'s deck" is off by the owner\'s ruling (Fuad 2026-08-22: hidden "for now"; the route stays live)');
  });

  await section('deck — by artists, and "+ deck" on an artist page', async () => {
    await load('deck/by-artists', '.cv-deck');
    const b0 = await run(function () { const pl = window.__pl; const canon = new Set(WORKS.map(w => (AD.artworks[w.id] || {}).qid).filter(Boolean)); const seen = new Set(); const want = (window.CANVAS_BY_ARTISTS || []).filter(w => { if (!w.qid || seen.has(w.qid) || canon.has(w.qid)) return false; seen.add(w.qid); return true; }); return { want: want.length, first: want[0] && pl.hlT(want[0].title), prog: pl.t(document.querySelector('.cv-deck-prog')), head: pl.t(document.querySelector('.cv-deck-head')), title: pl.t(document.querySelector('.cv-deck-card .cv-title')), nav: pl.navOn() }; });
    check(b0.prog.startsWith('1 / ' + Math.min(40, b0.want)) && b0.title === b0.first, '#/deck/by-artists opens on its first card', '"' + b0.head + '" · "' + b0.prog + '" · "' + b0.title + '" · data ' + b0.want + ' cards');
    say('info', 'nav on #/deck/by-artists lights: ' + list(b0.nav) + ' (By Your Artists left the nav by the owner\'s ruling, Fuad 2026-08-22)');
    // an artist with unmet majors that are outside the canon
    const aid = await run(function () { const canon = new Set(WORKS.map(w => (AD.artworks[w.id] || {}).qid).filter(Boolean)); const ids = [...new Set(WORKS.map(w => w.artistId))].filter(id => ((AD.artists[id] || {}).notable || []).filter(n => !canon.has(n.qid) && !WORK_BY_QID[n.qid]).length >= 3); return ids[0] || null; });
    if (!aid) { say('info', 'no artist with three unmet majors outside the canon'); return; }
    await load('artist/' + aid, '.cv-a-name'); await settle(600);
    const btn = await run(function () { const it = [...document.querySelectorAll('.cv-a-unmet-item')].find(i => i.querySelector('a[href="#"]')); if (!it) return null; const b = it.querySelector('.cv-a-unmet-add'); const cs = getComputedStyle(b); return { title: (it.querySelector('a').getAttribute('title') || '').replace(/ — look closer$/, ''), p: window.__pl.aim(b), size: Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height), op: cs.opacity, t: window.__pl.t(b) }; });
    if (!btn) { say('info', aid + ' shows no "+ deck" button'); return; }
    await settle(300); await hit(btn.p); await settle(500);
    const q = await run(function (t) { let a = []; try { a = JSON.parse(localStorage.getItem('canvas-deck-queue')) || []; } catch (e) {} const it = [...document.querySelectorAll('.cv-a-unmet-item')].find(i => (i.querySelector('a').getAttribute('title') || '').startsWith(t)); return { queue: a.map(w => w.title), btn: it ? window.__pl.t(it.querySelector('.cv-a-unmet-add')) : '', dis: it ? it.querySelector('.cv-a-unmet-add').disabled : null, peek: !!document.querySelector('.cv-peek'), hash: location.hash }; }, btn.title);
    check(q.queue.includes(btn.title) && /queued/.test(q.btn) && q.dis && !q.peek, '"+ deck" queues that work and says so', aid + ': "' + btn.t + '" (' + btn.size + 'px, opacity ' + btn.op + ') on "' + btn.title + '" → "' + q.btn + '", queue ' + J(q.queue) + (q.peek ? ', and it ALSO opened the peek' : ''));
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-a-name')", 60000); await settle(1800); await boot();
    const kept = await run(function (t) { const it = [...document.querySelectorAll('.cv-a-unmet-item')].find(i => (i.querySelector('a').getAttribute('title') || '').startsWith(t)); return it ? window.__pl.t(it.querySelector('.cv-a-unmet-add')) : ''; }, btn.title);
    check(/queued/.test(kept), 'a queued work still says "queued" after a reload', '"' + kept + '"');
    await route('deck/by-artists', "!!document.querySelector('.cv-deck-card')"); await settle(500);
    const b1 = await x("({ head: window.__pl.t(document.querySelector('.cv-deck-head')), title: window.__pl.t(document.querySelector('.cv-deck-card .cv-title')), prog: window.__pl.t(document.querySelector('.cv-deck-prog')) })");
    check(b1.title === btn.title && /1 from artist pages/.test(b1.head), 'the queued work leads the By Your Artists deck', '"' + b1.head + '" · "' + b1.prog + '" · first card "' + b1.title + '"');
    await keyChar('1'); await settle(300);
    const q2 = await x("(() => { try { return (JSON.parse(localStorage.getItem('canvas-deck-queue')) || []).length; } catch (e) { return -1; } })()");
    check(q2 === 0, 'answering a queued card takes it off the queue', 'queue now ' + q2);
  });

  // ── D. the Artists index ──
  let AIDX = null;
  await section('Artists index — counts, order, rows', async () => {
    await load('artists', '.cv-artblob');
    AIDX = await run(function () {
      const pl = window.__pl;
      const rows = [...document.querySelectorAll('.cv-artblob')].map(b => ({ name: pl.t(b.querySelector('.cv-artblob-name')), life: pl.t(b.querySelector('.cv-artblob-life')), n: parseInt(pl.t(b.querySelector('.cv-artblob-n')), 10), lk: (pl.t(b.querySelector('.cv-artblob-n')).match(/♡(\d+)/) || [])[1] || 0, star: parseInt((pl.t(b.querySelector('.cv-artblob-star')) || '★0').slice(1), 10), photo: !!b.querySelector('.cv-artblob-photo'), init: pl.t(b.querySelector('.cv-artblob-face > i')) }));
      const by = {}; for (const w of pl.E) { if (!w.artistId) continue; const r = by[w.artistId] = by[w.artistId] || { id: w.artistId, n: 0, fl: 0, lk: 0, names: new Set() }; r.n++; if (isFloored(w)) r.fl++; if (softMark(w)) r.lk++; r.names.add(pl.clean(w.artist)); }
      const data = Object.values(by).map(r => ({ id: r.id, n: r.n, fl: r.fl, lk: r.lk, names: [...r.names], image: !!(AD.artists[r.id] || {}).image, ad: !!AD.artists[r.id] }));
      const rowsByName = {}; for (const r of rows) rowsByName[r.name] = 1;
      const spell = data.filter(d => d.names.length > 1).map(d => { const want = pl.artist(d.id).top; return { id: d.id, want, row: rowsByName[want] ? want : (d.names.find(nm => rowsByName[nm]) || '(none)') }; });
      return { rows, data, spell, lead: pl.t(document.querySelector('.cv-artists .cv-deck-sum')), controls: document.querySelectorAll('.cv-artists select, .cv-artists input, .cv-artists [role="tab"], .cv-artists button:not(.cv-artblob)').length, nav: pl.navOn(), noWorkAD: Object.keys(AD.artists).filter(id => !by[id]).length };
    });
    const R = AIDX.rows, D = AIDX.data;
    check(parseInt(AIDX.lead, 10) === D.length && R.length === D.length, 'the lead\'s count is the artists listed and the artists with works', '"' + AIDX.lead + '" · ' + R.length + ' rows · ' + D.length + ' distinct artists among the works (' + AIDX.noWorkAD + ' artist records with no work are not listed)');
    // match rows to data in order: the index orders unknown last, then works desc
    const want = D.slice().sort((a, b) => (a.id === 'unknown') - (b.id === 'unknown') || b.n - a.n || (b.fl * 3 + b.lk) - (a.fl * 3 + a.lk));
    const badN = [], dupNames = R.map(r => r.name).filter((n, i, a) => a.indexOf(n) !== i);
    for (let i = 1; i < R.length; i++) if (R[i].n > R[i - 1].n && R[i].name !== 'Unknown' && R[i - 1].name !== 'Unknown' && R[i - 1].name) badN.push(R[i].name + ' (' + R[i].n + ') after ' + R[i - 1].name + ' (' + R[i - 1].n + ')');
    check(!badN.length, 'artists run by how many works the canon holds', list(badN));
    const counts = R.map(r => r.n).join(','), wantCounts = want.map(r => r.n).join(',');
    check(counts === wantCounts, 'the works count on each row agrees with the data, row by row', counts === wantCounts ? R.length + ' rows match' : 'first difference at row ' + (counts.split(',').findIndex((c, i) => c !== wantCounts.split(',')[i]) + 1));
    const multi = D.filter(d => d.names.length > 1);
    check(!dupNames.length, 'no artist name appears on two rows', list([...new Set(dupNames)]));
    say('info', multi.length + ' artist ids carry more than one spelling across their works (data, left as it is): ' + list(multi.map(d => d.id + ': ' + d.names.join(' / ')), 4));
    const badSpell = AIDX.spell.filter(r => r.row !== r.want).map(r => r.id + ' "' + r.row + '" (want "' + r.want + '")');
    check(!badSpell.length, 'each index row of a many-spelled artist uses the spelling most of their works carry', AIDX.spell.length + ' such artists · off: ' + list(badSpell, 4));
    const photoWant = D.filter(d => d.image).length, photoGot = R.filter(r => r.photo).length, initials = R.filter(r => !r.photo);
    check(photoGot === photoWant && initials.every(r => r.init.length >= 1), 'a row has a portrait exactly when the artist has one, and initials otherwise', photoGot + ' portraits (data ' + photoWant + '), ' + initials.length + ' initials circles, ' + initials.filter(r => !r.init).length + ' of them blank');
    say('info', 'the index has ' + AIDX.controls + ' sort / filter / letter controls; it is one ranked grid (the owner\'s ruling, Fuad 2026-10-02: "always lists the artists with highest amount of works")');
    check(J(AIDX.nav) === J(['Artists']), 'the nav lights Artists', list(AIDX.nav));
    await settle(2000);
    const im = await run(function () { const imgs = [...document.querySelectorAll('.cv-artblob-photo')].filter(i => { const b = i.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }); return { inView: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length, broken: window.__pl.brokenImgs(document.querySelector('.cv-artists')) }; });
    check(im.loaded === im.inView && !im.broken.length, 'portraits in view load and none are broken', im.loaded + ' of ' + im.inView + ' loaded · broken ' + list(im.broken));
    await shot('07-artists-index');
  });

  await section('Artists index — opening a row, Back, keyboard, layout', async () => {
    await load('artists', '.cv-artblob');
    const tgt = await run(function () { const b = [...document.querySelectorAll('.cv-artblob')][60]; return { name: window.__pl.t(b.querySelector('.cv-artblob-name')), p: window.__pl.aim(b) }; });
    await settle(300); const y0 = await x('Math.round(scrollY)');
    await hit(tgt.p); await settle(1400);
    const op = await x("({ hash: decodeURIComponent(location.hash), h1: window.__pl.t(document.querySelector('.cv-a-name')), y: Math.round(scrollY), nav: window.__pl.navOn() })");
    check(op.h1 === tgt.name && op.hash.startsWith('#/artist/'), (PHONE ? 'a tap' : 'a click') + ' on an artist opens that artist', '"' + tgt.name + '" → ' + op.hash + ' "' + op.h1 + '"');
    check(op.y < 40, 'an artist page opens at its top', 'scrollY ' + op.y); await shot('08b-artist-opened-from-index');
    check(J(op.nav) === J(['Artists']), 'the nav lights Artists on an artist page', list(op.nav));
    await x('history.back()'); await cdp.waitFor("!!document.querySelector('.cv-artblob')", 15000); await settle(1200);
    const bk = await x('({ hash: location.hash, y: Math.round(scrollY) })');
    check(bk.hash === '#/artists' && Math.abs(bk.y - y0) < 150, 'Back from an artist returns to the same place in the index', 'left at ' + y0 + 'px · back at ' + bk.y + 'px');
    await x('window.scrollTo(0,0); document.activeElement && document.activeElement.blur && document.activeElement.blur()');
    let k = null;
    for (let i = 0; i < 40; i++) { await tab(); k = await run(function () { const e = document.activeElement; if (!e || !e.matches('.cv-artblob')) return null; const cs = getComputedStyle(e); return { name: window.__pl.t(e.querySelector('.cv-artblob-name')), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 ? cs.outlineWidth + ' ' + cs.outlineStyle + ' ' + cs.outlineColor : 'none' }; }); if (k) { k.tabs = i + 1; break; } }
    if (!k) say('FINDING', 'Tab never reaches an artist in 40 presses');
    else { await shot('08-artists-focus'); await enter(); await settle(1200); const h1 = await x("window.__pl.t(document.querySelector('.cv-a-name'))");
      check(k.ring !== 'none' && h1 === k.name, 'an artist is reached by Tab, shows its focus, and Enter opens it', 'first after ' + k.tabs + ' Tabs · focus outline ' + k.ring + ' · Enter → "' + h1 + '"'); }
    await load('artists', '.cv-artblob');
    const l = await run(function () { const r = document.querySelector('.cv-artists'); const names = [...r.querySelectorAll('.cv-artblob-name')]; const lg = names.map(e => ({ t: window.__pl.t(e), sw: e.scrollWidth, cw: e.clientWidth, h: Math.round(e.getBoundingClientRect().height) })).sort((a, b) => b.t.length - a.t.length).slice(0, 3); return { side: window.__pl.side(), small: window.__pl.small(r), clip: window.__pl.clipped(r), lg }; });
    check(l.side <= 0, 'no sideways scroll on the artists index', l.side + 'px');
    check(!l.clip.length && l.lg.every(q => q.sw <= q.cw + 1), 'long artist names wrap rather than clip', 'longest: ' + l.lg.map(q => '"' + q.t + '" ' + q.h + 'px tall').join(' · ') + ' · clipped ' + list(l.clip));
    if (PHONE) check(!l.small.length, 'artist rows are big enough to tap', list(l.small));
  });

  // ── E. artist pages ──
  const ARTREAD = function (id) {
    const pl = window.__pl, root = document.querySelector('.cv-artist'); if (!root) return null;
    const chips = [...root.querySelectorAll('.cv-a-chips:not(.cv-a-movrow) .cv-a-chip')].map(pl.t);
    const secs = [...root.querySelectorAll(':scope > .cv-a-secl')].map(s => { let n = 0, e = s.nextElementSibling; while (e && !e.matches('.cv-a-secl')) { n += e.querySelectorAll('a.cv-card, .cv-a-unmet-item, .cv-a-kin-chip').length + (e.matches('.cv-a-filt-none') ? 1 : 0); e = e.nextElementSibling; } return { label: pl.t(s), n }; });
    const more = pl.t(root.querySelector('.cv-more button'));
    const kin = [...root.querySelectorAll('.cv-a-kin-chip[data-in="true"]')].map(a => ({ href: a.getAttribute('href'), name: pl.t(a).replace(/in your canon$/, '') }));
    const unmetCanon = [...root.querySelectorAll('.cv-a-unmet-item a[href^="#/work/"]')].map(a => a.getAttribute('href').slice(7));
    const face = root.querySelector('.cv-a-face');
    return { h1: pl.t(root.querySelector('.cv-a-name')), meta: pl.t(root.querySelector('.cv-a-meta')), chips, secs, more,
      wall: root.querySelectorAll('.cv-a-wall a.cv-card').length, unmet: root.querySelectorAll('.cv-a-unmet-item').length, adds: root.querySelectorAll('.cv-a-unmet-add').length,
      kin, badKin: kin.filter(k => !pl.resolves(k.href)).map(k => k.name), unmetCanon, unmetCanonSeen: unmetCanon.filter(w => pl.byId[w] && pl.seenL(pl.byId[w]).length && !isUnseen(pl.byId[w])),
      unmetCanonOther: unmetCanon.filter(w => pl.byId[w] && pl.byId[w].artistId !== id).length,
      kinDesc: [...root.querySelectorAll('.cv-a-kin-chip:not([data-in="true"]) i')].map(pl.t),
      hrefs: [...root.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href')).filter(h => !pl.resolves(h)), raw: pl.raw(root), read: root.querySelector('.cv-a-read') ? pl.t(root.querySelector('.cv-a-read')).length : 0,
      spill: pl.spill(root), face: face ? { src: !!face.getAttribute('src'), ok: face.complete && face.naturalWidth > 0, done: face.complete } : null, movs: root.querySelectorAll('.cv-a-chip-mov').length, wd: !!root.querySelector('.cv-r-links a[href*="wikidata"]'), side: pl.side() };
  };
  await section('artist pages — chosen cases', async () => {
    await load('artists', '.cv-artblob');
    const C = await run(function () {
      const pl = window.__pl, ids = [...new Set(pl.E.map(w => w.artistId).filter(Boolean))].filter(i => i !== 'unknown');
      const rows = ids.map(id => ({ id, ...pl.artist(id) }));
      const pick = (f, s) => { const c = rows.filter(f); if (s) c.sort(s); return c.length ? c[0].id : null; };
      return { most: pick(() => true, (a, b) => b.n - a.n), one: pick(r => r.n === 1 && r.ad), never: pick(r => r.seen === 0, (a, b) => b.n - a.n), noPortrait: pick(r => !r.image, (a, b) => b.n - a.n), noDates: pick(r => !r.born, (a, b) => b.n - a.n), longName: pick(() => true, (a, b) => b.names[0].length - a.names[0].length), noRecord: pick(r => !r.ad), unknown: ids.length !== pl.E.filter(w => w.artistId).length ? 'unknown' : null };
    });
    say('info', 'cases: ' + Object.entries(C).map(([k, v]) => k + '=' + v).join(' · '));
    for (const [kind, id] of Object.entries(C)) {
      if (!id) continue;
      await route('artist/' + id, "!!document.querySelector('.cv-artist') && location.hash === " + J('#/artist/' + id)); await settle(1500);
      const p = await run(ARTREAD, id), d = await run(function (id) { return window.__pl.artist(id); }, id);
      say('info', kind + ' ' + id + ': "' + p.h1 + '" · "' + p.meta + '" · chips ' + p.chips.join(' | ') + ' · wall ' + p.wall + (p.more ? ' + "' + p.more + '"' : '') + ' · unmet ' + p.unmet + ' · read ' + p.read + ' chars · portrait ' + (p.face ? (p.face.ok ? 'loaded' : 'NOT loaded') : 'none') + ' · sections ' + p.secs.map(s => s.label + ' [' + s.n + ']').join(' · '));
      check(p.chips[0] === d.n + ' in your canon' && p.wall === Math.min(32, d.n) && (d.n <= 32 ? !p.more : p.more === 'show 32 more · ' + (d.n - 32) + ' to go'), kind + ': the canon count, the wall and its pager agree', id + ': "' + p.chips[0] + '" · ' + p.wall + ' tiles · "' + p.more + '" · data ' + d.n);
      const venueChip = p.chips.find(c => /^met at/.test(c));
      const vnC = venueChip ? (/(\d+) museums$/.test(venueChip) ? +venueChip.match(/(\d+) museums$/)[1] : 1) : 0;
      check(vnC === d.metVenues, kind + ': "met at …" counts only places where a work was met', id + ': "' + (venueChip || 'no chip') + '" · ' + d.venues + ' venues from seenAt, ' + d.metVenues + ' of them where a work counted as met hangs');
      if (d.image && p.face && !p.face.ok) { await cdp.waitFor("(() => { const f = document.querySelector('.cv-a-face'); return f && f.complete; })()", 12000); p.face = await x("(() => { const f = document.querySelector('.cv-a-face'); return { src: (f.currentSrc || f.src).slice(0, 140), ok: f.complete && f.naturalWidth > 0, done: f.complete, after: '12 s more' }; })()"); }
      if (!d.image) check(!p.face, kind + ': no portrait means no empty image box', id + ': ' + (p.face ? 'an <img> with ' + J(p.face) : 'no image element'));
      else check(p.face && p.face.ok, kind + ': the portrait loads', id + ': ' + J(p.face));
      if (kind === 'noDates') say('info', 'an artist with no dates: meta line reads "' + p.meta + '"');
      if (kind === 'noRecord') say('info', 'an artist with works but no artist record: "' + p.h1 + '", meta "' + p.meta + '", no Wikidata link ' + !p.wd);
      const empty = p.secs.filter(s => !s.n).map(s => s.label);
      check(!empty.length, kind + ': no heading stands over nothing', id + ': ' + list(empty));
      await shot('09-artist-' + kind);
    }
    // the long name at phone width: wraps or clips?
    if (C.longName) { await route('artist/' + C.longName, "!!document.querySelector('.cv-a-name')"); const ln = await x("(() => { const e = document.querySelector('.cv-a-name'); return { t: window.__pl.t(e), sw: e.scrollWidth, cw: e.clientWidth, h: Math.round(e.getBoundingClientRect().height), side: window.__pl.side() }; })()");
      check(ln.sw <= ln.cw + 1 && ln.side <= 0, 'the longest artist name wraps on its page', '"' + ln.t + '" ' + ln.sw + '/' + ln.cw + 'px wide, ' + ln.h + 'px tall, page overflow ' + ln.side + 'px'); }
  });

  await section('artist pages — filters, a work and Back', async () => {
    await load('artists', '.cv-artblob');
    const id = await x("(() => { const by = {}; for (const w of window.__pl.E) by[w.artistId] = (by[w.artistId] || 0) + 1; return Object.keys(by).filter(k => k !== 'unknown').sort((a, b) => by[b] - by[a])[0]; })()");
    await route('artist/' + id, "!!document.querySelector('.cv-a-filters')"); await settle(800);
    const nb = await x("document.querySelectorAll('.cv-a-filters button.cv-mus-filt').length");
    for (let i = 1; i < nb; i++) {
      const b = await run(function (i) { const b = document.querySelectorAll('.cv-a-filters button.cv-mus-filt')[i]; return { t: b.title, p: window.__pl.aim(b) }; }, i);
      await settle(150); await hit(b.p); await settle(600);
      const r = await run(function (id, t) { const pl = window.__pl, ws = pl.E.filter(w => w.artistId === id);
        const P = { floored: isFloored, loved: isLoved, liked: isLiked, 'has a read': hasReadPass, 'has a study tour': hasTourPass };
        const k = Object.keys(P).find(k => t.toLowerCase().startsWith(k));
        const st = STATUS_FILTERS.find(f => f[1] === t || f[0] === t); const want = k ? ws.filter(P[k]).length : st ? ws.filter(w => statusPass(w, st[0])).length : null;
        const shown = document.querySelectorAll('.cv-a-wall a.cv-card').length, more = pl.t(document.querySelector('.cv-more button')), n = pl.t(document.querySelector('.cv-a-filters .cv-mus-filt-n'));
        return { want, shown, more, n, total: ws.length }; }, id, b.t);
      if (r.want != null) check(r.n === r.want + ' of ' + r.total && r.shown === Math.min(32, r.want) && (r.want > 32 ? r.more === 'show 32 more · ' + (r.want - 32) + ' to go' : !r.more), 'artist filter "' + b.t + '" shows what it says', id + ': "' + r.n + '", ' + r.shown + ' tiles' + (r.more ? ', "' + r.more + '"' : '') + ' · data ' + r.want);
      else say('info', 'artist filter "' + b.t + '": "' + r.n + '", ' + r.shown + ' tiles (no recount for this chip)');
      const off = await run(function (i) { return window.__pl.aim(document.querySelectorAll('.cv-a-filters button.cv-mus-filt')[i]); }, i); await settle(150); await hit(off); await settle(400);
    }
    // the pager, pressed for real
    // the pager, pressed for real — on a fresh load, so the pictures above it are still arriving: does
    // the button hold still under the pointer while they land (2026-12-17), and does a press leave the
    // view where it was, with the new works following below?
    await load('artist/' + id, '.cv-more button'); await settle(300);
    const mb = await run(function () { const b = document.querySelector('.cv-more button'); return b ? window.__pl.aim(b) : null; });
    // (measured from the frame after the aim: the hold arms on the reader's own scroll, which a hand
    // always gives it — the instant scroll above lands within one frame)
    if (mb) {
      const still = await run(function () { return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => { const b = () => document.querySelector('.cv-more button'); const t0 = b().getBoundingClientRect().top, y0 = scrollY; let max = 0, n = 0; const iv = setInterval(() => { const d = Math.abs(b().getBoundingClientRect().top - t0); if (d > max) max = d; if (++n >= 25) { clearInterval(iv); res({ max: Math.round(max), t0: Math.round(t0), page: Math.round(scrollY - y0), loaded: document.querySelectorAll('.cv-a-wall img').length }); } }, 100); }))); });
      check(still.max <= 3, '"show 32 more" holds still under the pointer while the pictures above it land', id + ': the button moved up to ' + still.max + 'px over 2.5 s (at ' + still.t0 + 'px; the page scrolled ' + still.page + 'px to hold it)');
      await settle(200); await hit(mb); await settle(300);
      const after = await run(function () { return new Promise(res => { const cy = innerHeight / 2; const a = [...document.querySelectorAll('.cv-artist a.cv-card, .cv-more, .cv-a-secl, .cv-a-unmet-item')].map(el => ({ el, r: el.getBoundingClientRect() })).filter(o => o.r.height && o.r.bottom > 0 && o.r.top < innerHeight).sort((p, q) => Math.abs(p.r.top + p.r.height / 2 - cy) - Math.abs(q.r.top + q.r.height / 2 - cy)).map(o => o.el)[0] || null; const t0 = a ? a.getBoundingClientRect().top : null, y0 = scrollY; setTimeout(() => res({ moved: a && a.isConnected ? Math.round(a.getBoundingClientRect().top - t0) : Math.round(y0 - scrollY), what: a ? a.className.split(' ')[0] : 'page', scrolled: Math.round(scrollY - y0), shown: document.querySelectorAll('.cv-a-wall a.cv-card').length }), 2500); }); });
      check(Math.abs(after.moved) <= 2 || Math.abs(after.scrolled) <= 2, 'after a press the view stays where it was while the new works fill in below', id + ': what sat at the centre of the screen (' + after.what + ') moved ' + after.moved + 'px in the 2.5 s after the press (scrollY changed ' + after.scrolled + 'px) · ' + after.shown + ' tiles');
      await settle(800); const r = await run(function (id) { return { shown: document.querySelectorAll('.cv-a-wall a.cv-card').length, more: window.__pl.t(document.querySelector('.cv-more button')), n: window.__pl.E.filter(w => w.artistId === id).length }; }, id);
      check(r.shown === Math.min(64, r.n), '"show 32 more" adds 32 works', id + ': ' + r.shown + ' tiles of ' + r.n + ' · "' + r.more + '"'); }
    // a work and Back
    const c = await run(function () { const a = [...document.querySelectorAll('.cv-a-wall a.cv-card')][40] || document.querySelector('.cv-a-wall a.cv-card'); return { href: a.getAttribute('href'), title: window.__pl.t(a.querySelector('.cv-title')), p: window.__pl.aim(a) }; });
    await settle(400); await hit(c.p); const y0 = pressY; await settle(1600);
    const shows = await x('({ hash: location.hash, has: document.body.innerText.includes(' + J(c.title) + ') })');
    check(shows.hash === c.href && shows.has, (PHONE ? 'a tap' : 'a click') + ' on a work on an artist page opens its reader', c.href + ' → ' + shows.hash);
    if (shows.hash.startsWith('#/work/')) { await x('history.back()'); await settle(1500); }
    const top0 = pressTop;
    const bk = await x("({ hash: decodeURIComponent(location.hash), y: Math.round(scrollY), n: document.querySelectorAll('.cv-a-wall a.cv-card').length, top: (() => { const a = document.querySelector('.cv-a-wall a.cv-card[href=" + J(J(c.href)).slice(1, -1) + "]'); return a ? Math.round(a.getBoundingClientRect().top) : null; })() })");
    check(bk.hash === '#/artist/' + id && (Math.abs(bk.y - y0) < 150 || (top0 != null && bk.top != null && Math.abs(bk.top - top0) < 150)) && bk.n >= 41, 'Back from the work returns to the same place with the wall still opened out', 'left at ' + y0 + 'px (the work at ' + top0 + 'px on screen) with ' + (mb ? 64 : 32) + ' tiles · back at ' + bk.y + 'px (the work at ' + bk.top + 'px) with ' + bk.n);
    // a movement chip leads to the wall filtered to it
    const mvb = await run(function () { const b = document.querySelector('.cv-a-chip-mov'); return b ? { t: window.__pl.t(b), p: window.__pl.aim(b) } : null; });
    if (mvb) { await settle(200); await hit(mvb.p); await settle(2500); const h = await x('decodeURIComponent(location.hash)'); check(/^#\/wall\/.+/.test(h), 'a movement chip opens the wall on that movement', '"' + mvb.t + '" → ' + h); }
    // reload keeps the artist
    await route('artist/' + id, "!!document.querySelector('.cv-a-name')"); await x('window.scrollTo(0, 800)'); await settle(300);
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("typeof WORKS === 'object' && !!document.querySelector('.cv-a-name')", 60000); await settle(1800); await boot();
    const rl = await x('({ hash: decodeURIComponent(location.hash), y: Math.round(scrollY) })');
    say(rl.hash === '#/artist/' + id ? 'info' : 'FINDING', 'reload of an artist page stays on ' + rl.hash + ' and comes back at ' + rl.y + 'px (left at 800px)');
  });

  await section('artist pages — ' + (PHONE ? 'a wide sample' : 'every artist'), async () => {
    await load('artists', '.cv-artblob');
    let ids = await x("[...new Set(window.__pl.E.map(w => w.artistId).filter(Boolean))]");
    if (PHONE) ids = ids.filter((_, i) => i % 4 === 0);
    const bad = { spill: [], variant: [], open: [], name: [], count: [], wall: [], fl: [], venue: [], adds: [], kin: [], links: [], raw: [], empty: [], side: [], unmetSeen: [], idx: [], kinCut: [] };
    let unmetCanon = 0, unmetOther = 0, venueOver = 0, venueUnseen = 0;
    const rowName = {}; if (AIDX) for (const r of AIDX.rows) rowName[r.name] = r;
    for (const id of ids) {
      const ok = await route('artist/' + id, "!!document.querySelector('.cv-artist .cv-a-name') && location.hash === " + J('#/artist/' + id), 10000);
      if (!ok) { bad.open.push(id); continue; }
      const p = await run(ARTREAD, id), d = await run(function (id) { return window.__pl.artist(id); }, id);
      if (!d.names.includes(p.h1)) bad.name.push(id + ' "' + p.h1 + '"');
      if (d.names.length > 1 && d.top !== p.h1) bad.variant.push(id + ' heads "' + p.h1 + '" (most works say "' + d.top + '")');
      if (AIDX && !rowName[p.h1]) bad.idx.push(id + ' "' + p.h1 + '"');
      if (p.chips[0] !== d.n + ' in your canon') bad.count.push(id + ' "' + p.chips[0] + '"/' + d.n);
      if (p.wall !== Math.min(32, d.n) || (d.n > 32) !== !!p.more) bad.wall.push(id + ' ' + p.wall + '/' + d.n);
      const fl = p.chips.find(c => /peaked/.test(c)); if ((fl ? parseInt(fl.replace('★', ''), 10) : 0) !== d.floored) bad.fl.push(id);
      const vc = p.chips.find(c => /^met at/.test(c)); const vn = vc ? (/(\d+) museums$/.test(vc) ? +vc.match(/(\d+) museums$/)[1] : 1) : 0;
      if (vn !== d.metVenues) bad.venue.push(id + ' "' + vc + '"/' + d.metVenues); if (vn > d.metVenues) venueOver++; if (d.venues > d.metVenues) venueUnseen++;
      if (p.adds !== p.unmet) bad.adds.push(id);
      if (p.badKin.length) bad.kin.push(id + ' → ' + p.badKin[0]);
      for (const k of p.kinDesc) if (k.length > 41 || (k.length === 41 && !k.endsWith('…')) || ((k.match(/\(/g) || []).length > (k.match(/\)/g) || []).length)) bad.kinCut.push(id + ' "' + k + '"');
      if (p.hrefs.length) bad.links.push(id + ' ' + p.hrefs[0]);
      if (p.raw.length) bad.raw.push(id + ' "' + p.raw[0] + '"');
      if (p.spill.length) bad.spill.push(id + ' "' + p.spill[0] + '"');
      const empty = p.secs.filter(s => !s.n && !/In your canon/.test(s.label)); if (empty.length) bad.empty.push(id + ' "' + empty[0].label + '"');
      if (p.side > 0) bad.side.push(id + ' ' + p.side + 'px');
      unmetCanon += p.unmetCanon.length; unmetOther += p.unmetCanonOther;
      if (p.unmetCanonSeen.length) bad.unmetSeen.push(id + ': ' + p.unmetCanonSeen.slice(0, 2).join(','));
    }
    say('info', ids.length + ' artist pages opened in turn');
    check(!bad.open.length, 'every artist page opens', list(bad.open));
    check(!bad.name.length, 'every heading is the artist\'s name as the works carry it', list(bad.name));
    check(!bad.variant.length, 'where an artist\'s works spell the name differently, the heading uses the spelling most of them carry', list(bad.variant, 8));
    check(!bad.idx.length, 'every artist page\'s name is a row on the index', list(bad.idx));
    check(!bad.count.length, 'every "N in your canon" agrees with the data', list(bad.count));
    check(!bad.wall.length, 'every wall shows 32 (or all) and pages the rest', list(bad.wall));
    check(!bad.fl.length, 'every "★ N peaked" agrees with the data', list(bad.fl));
    check(!bad.venue.length, 'every "met at …" chip agrees with the museums where a work of theirs is met', list(bad.venue));
    check(venueOver === 0, '"met at …" counts only places where a work counted as met hangs', venueOver + ' of ' + ids.length + ' artists count a venue reached only through a wish-list or unsure work · ' + venueUnseen + ' artists have such venues in the data, left out of the chip');
    check(!bad.adds.length, 'every unmet major carries a "+ deck" button', list(bad.adds));
    check(!bad.unmetSeen.length && !unmetOther, '"Their majors you haven\'t met" lists nothing already met, and no canon work filed under another artist', unmetCanon + ' tiles there open a canon work (' + unmetOther + ' of them filed under another artist) · met ones: ' + list(bad.unmetSeen, 4));
    check(!bad.kinCut.length, 'kin descriptions are cut at a word with an ellipsis, never mid-bracket', list(bad.kinCut, 4));
    check(!bad.kin.length, 'every "in your canon" kin chip leads to an artist with works', list(bad.kin));
    check(!bad.links.length, 'every in-app link on an artist page resolves', list(bad.links));
    check(!bad.raw.length, 'no raw markup on any artist page', list(bad.raw));
    check(!bad.spill.length, 'no caption runs out of its box on an artist page', list(bad.spill));
    check(!bad.empty.length, 'no artist page has a heading over nothing', list(bad.empty));
    check(!bad.side.length, 'no artist page scrolls sideways', list(bad.side));
  });

  await section('artist page — layout at ' + W + 'px', async () => {
    const id = await x("(() => { const ids = [...new Set(window.__pl.E.map(w => w.artistId))]; return ids.find(i => ((AD.artists[i] || {}).notable || []).length > 4 && (AD.artists[i] || {}).similar && ARTIST_READ[i]) || ids[0]; })()");
    await load('artist/' + id, '.cv-a-name');
    const l = await run(function () { const r = document.querySelector('.cv-artist'); const add = r.querySelector('.cv-a-unmet-add'); return { side: window.__pl.side(), small: window.__pl.small(r), clip: window.__pl.clipped(r), add: add ? Math.round(add.getBoundingClientRect().width) + 'x' + Math.round(add.getBoundingClientRect().height) : null }; });
    check(l.side <= 0, 'no sideways scroll on an artist page', id + ': ' + l.side + 'px');
    check(!l.clip.length, 'no text on the artist page is cut off', list(l.clip));
    if (PHONE) check(!l.small.length, 'artist page controls are big enough to tap', id + ': ' + list(l.small)); else say('info', 'artist page controls under 24px in one dimension: ' + list(l.small) + ' ("+ deck" ' + l.add + ')');
    await shot('10-artist-layout');
  });

  if (drift.length) say('info', 'controls still moving when aimed at (the audit waited for them to settle before pressing): ' + list(drift, 8));
  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close(); clearInterval(KEEP);
})().catch(e => { console.error('FAIL', e.message); clearInterval(KEEP); process.exit(0); });
