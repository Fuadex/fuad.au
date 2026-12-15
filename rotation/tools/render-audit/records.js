// Rendered audit: the Records page (route #shelves), control by control.
// Usage: node records.js <width> <height> <outDir>
// Same contract as explore.js: press each control, then ask whether the page did what the control
// says and whether what it now shows agrees with the data (window.ROTATION_MEDIA and friends, read
// in the page). Lines read ok / FINDING / info; it reports and exits 0.
// Under 700px wide it runs as a phone (touch taps instead of a mouse).
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/records';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], findings = [], files = new Map(), reqUrl = new Map();
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer/.test(t)) errors.push(t); }
    if (m.method === 'Network.requestWillBeSent') reqUrl.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.loadingFinished') { const u = reqUrl.get(m.params.requestId) || ''; if (/127[.]0[.]0[.]1:8765[/]rotation[/][^/]+[.]js/.test(u)) files.set(u.split('/').pop().split('?')[0], m.params.encodedDataLength); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 450) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const press = async (px, py) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const metrics = async () => { const r = await cdp.send('Performance.getMetrics'); const o = {}; for (const q of r.metrics) o[q.name] = q.value; return o; };
  const timed = (js) => x(`(async () => { const t0 = performance.now(); ${js}; await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); return Math.round(performance.now() - t0); })()`);
  const kb = (kilo) => Math.round((kilo || 0) / 1024) + ' KB';

  // helpers living in the page
  const BOOT = `(() => { const R = window.ROTATION; const rc = window.__rc = {
    num: (s) => +String(s).replace(/[^0-9.-]/g, ''),
    aid: (name) => (R.idForName && R.idForName(name)) || R.slug(name),
    // exact title, case-folded. NOT R.matchKey: it reduces every title in a non-Latin script to the
    // same key, which made two different Japanese albums by one artist look like one record twice.
    mk: (t) => String(t).toLowerCase().replace(/ +/g, ' ').trim(),
    shelves: () => [...document.querySelectorAll('.sh-shelf')].map(s => { const m = ((s.querySelector('.sh-shelf-n') || {}).textContent || '').split('·'); return { name: s.querySelector('.sh-shelf-name').textContent, records: rc.num(m[0]), plays: rc.num(m[1] || ''), depth: +s.dataset.depth, spines: s.querySelectorAll('.sh-spine').length, more: ((s.querySelector('.sh-more') || {}).textContent || '') }; }),
    btn: (label, sel) => { const e = [...document.querySelectorAll(sel || 'button')].find(q => q.textContent.trim() === label); if (e) e.click(); return !!e; },
    lens: (label) => rc.btn(label, '.sh-lens'),
    // the page's own universe, rebuilt from the index: every album with 3+ plays and a title
    albums: () => { if (rc._a) return rc._a; const M = window.ROTATION_MEDIA, cnt = new Map(); for (const t of M.tracks) if (t[3] >= 0) cnt.set(t[3], (cnt.get(t[3]) || 0) + 1);
      rc._a = []; M.albums.forEach((a, i) => { if (a[2] >= 3 && a[0]) rc._a.push({ i, title: a[0], artist: M.artists[a[1]], plays: a[2], first: a[3], last: a[4], cover: a[6] || '', meta: a[7] || 0, dna: a[8] || 0, tt: a[9] || 0, played: cnt.get(i) || 0 }); }); return rc._a; },
    expect: (lens) => { const g = {}; const put = (k) => { g[k] = (g[k] || 0) + 1; };
      for (const a of rc.albums()) {
        if (lens === 'decade') { const y = (a.meta && a.meta[0]) || 0; put(y ? (Math.floor(y / 10) * 10) + 's' : 'year unknown'); }
        else if (lens === 'found') put(a.first ? a.first + ' — when you found them' : 'undated');
        else if (lens === 'mood') { const d = a.dna; if (!d || !d.length) put('unmeasured'); else put((d[1] < 50 ? 'dark' : 'bright') + ' · ' + (d[0] >= 50 ? 'intense' : 'calm')); }
        else if (lens === 'done') { if (!a.tt) put('length unknown'); else { const p = Math.min(1, a.played / a.tt); put(p >= 0.9 ? 'finished — nine tracks in ten, or more' : p >= 0.34 ? 'half-heard' : 'barely opened'); } }
      } return g; },
    spineInfo: (e) => { const t = e.getAttribute('title') || ''; const i = t.lastIndexOf(' · '), j = t.lastIndexOf(' — ', i); return { title: t.slice(0, j), artist: t.slice(j + 3, i), plays: rc.num(t.slice(i + 3)), worn: +e.dataset.worn, wrap: +e.dataset.wrap }; },
    find: (title, artist) => rc.albums().find(a => a.title === title && a.artist === artist) || null,
    rect: (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), t: Math.round(b.top) }; },
    reader: () => { const r = document.querySelector('.sh-reader'); if (!r) return null; return { kicker: r.querySelector('.r-kicker').textContent, title: r.querySelector('.sh-reader-title').textContent.replace(' →', ''), artist: r.querySelector('.sh-reader-artist').textContent.replace(' →', ''), stats: r.querySelector('.sh-reader-stats').textContent, needle: !!r.querySelector('.sh-needle'), actions: [...r.querySelectorAll('.sh-reader-actions > *')].map(q => q.textContent.trim()), role: r.getAttribute('role') || r.parentElement.getAttribute('role') || '', focusIn: r.contains(document.activeElement) }; },
    closeReader: () => { const b = document.querySelector('.sh-x'); if (b) b.click(); },
    setSel: (v) => { const s = document.querySelector('.sh-gwin'); if (!s) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v); s.dispatchEvent(new Event('change', { bubbles: true })); return true; },
  }; })()`;
  const load = async (hash) => {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#' + hash });
    const ok = await cdp.waitFor("document.querySelectorAll('.sh-shelf').length >= 3 && !!window.ROTATION_MEDIA", 120000);
    await settle(1500); await x(BOOT); return ok;
  };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Performance.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  const t0 = Date.now(); await load('shelves'); const tLoad = Date.now() - t0;
  console.log('== Records at ' + W + 'px');
  say('info', 'shelves on screen ' + tLoad + ' ms after navigation · fetched on open: ' + ['media-index.js', 'track-previews.js', 'shelves-unplayed.js', 'mb-album-labels.js', 'label-parents.js'].filter(f => files.has(f)).map(f => f + ' ' + kb(files.get(f))).join(', '));
  await shot('01-open');
  const base = await x(`(() => { const A = __rc.albums(), sh = __rc.shelves(), T = (window.ROTATION.TOTALS || {}); const k = document.querySelector('.r-kicker').textContent;
    const types = {}; for (const a of A) { const t = a.meta && a.meta[1] ? a.meta[1] : '?'; types[t] = (types[t] || 0) + 1; }
    const seen = new Map(); let dup = 0; const dups = []; for (const a of A) { const k2 = __rc.aid(a.artist) + '|' + __rc.mk(a.title); if (seen.has(k2)) { dup++; if (dups.length < 4) dups.push(a.artist + ': "' + a.title + '" (' + a.plays + ') and "' + seen.get(k2) + '"'); } else seen.set(k2, a.title); }
    return { n: A.length, plays: A.reduce((s, a) => s + a.plays, 0), kicker: k, kn: __rc.num(k.split('·')[1] || ''), shelves: sh.length, sumRec: sh.reduce((s, q) => s + q.records, 0), sumPlays: sh.reduce((s, q) => s + q.plays, 0), types, dup, dups, noCover: A.filter(a => !a.cover).length, albumsLP: T.albumsLP, eps: T.epsSingles, nodes: document.querySelectorAll('*').length, spines: document.querySelectorAll('.sh-spine').length, docH: document.documentElement.scrollHeight }; })()`);
  check(base.kn === base.n && base.sumRec === base.n && base.sumPlays === base.plays, 'the head count, and the shelves added up, are the albums with 3+ plays', '"' + base.kicker.trim() + '" · ' + base.shelves + ' shelves hold ' + base.sumRec + ' records, ' + base.sumPlays + ' plays (data: ' + base.n + ', ' + base.plays + ')');
  say('info', 'what is racked, by release type: ' + Object.entries(base.types).map(([k, v]) => (({ a: 'albums', s: 'singles', c: 'compilations', e: 'EPs', '?': 'type unknown' })[k] || k) + ' ' + v).join(' · ') + ' · no cover art: ' + base.noCover);
  say('info', 'Overview links here from its "albums" figure: ' + base.albumsLP + ' albums (+' + base.eps + ' EPs and singles) there, ' + base.n + ' records here');
  { // the racks have no line under the title (Fuad 2026-12-16); the kicker states the rule and its tooltip the kinds
    const hd = await x("({ lede: !!document.querySelector('.r-lede'), tip: (document.querySelector('.r-kicker').getAttribute('title') || '').replace(/,/g, '') })");
    check(!hd.lede && /3[+] plays/.test(base.kicker) && hd.tip.includes((base.types.a || 0) + ' albums') && hd.tip.includes((base.types.s || 0) + ' singles'), 'the head says what the wall holds: the rule in the kicker, the kinds on hover, no line under it', '"' + base.kicker.trim() + '" · hover: "' + hd.tip + '"'); }
  check(base.dup === 0, 'no record is racked twice', base.dup ? base.dup + ' share an artist and a title with another record, e.g. ' + base.dups.join(' ; ') : 'every artist + title pair appears once');
  say('info', 'page: ' + base.nodes + ' nodes, ' + base.spines + ' spines drawn, document ' + base.docH + 'px tall');

  // ── B. the order of the genre shelves ──
  console.log('== genre shelves: order');
  const order = () => x(`(() => { const R = window.ROTATION, GF = R.GENRE_FLOW, sel = document.querySelector('.sh-gwin'); const v = sel ? sel.value : null;
    const w = !GF || v === 'all' ? null : v === 'r12' ? GF.r12 : ((GF.years || []).find(y => String(y.year) === v) || {}).fams;
    const els = [...document.querySelectorAll('.sh-shelf')];
    const sh = __rc.shelves().filter(s => s.depth === 0).map(s => { const f = R.FAMILIES.find(q => q.family === s.name); return { name: s.name, plays: s.plays, fam: f ? f.i : -1, w: w && f ? (w[f.i] || 0) : null }; });
    let ok = true; const body = sh.filter(s => s.fam !== -1); for (let i = 1; i < body.length; i++) { const a = body[i - 1], b = body[i]; if (w ? (b.w > a.w) : (b.plays > a.plays)) ok = false; }
    const miscLast = !sh.some(s => s.fam === -1) || sh[sh.length - 1].fam === -1;
    const shows = w ? body.slice(0, 6).some(s => { const el = els.find(q => q.querySelector('.sh-shelf-name').textContent === s.name); return s.w > 0 && s.w !== s.plays && el && el.querySelector('.sh-shelf-h').textContent.replace(/,/g, '').includes(String(s.w)); }) : true;
    let inv = 0; for (let i = 1; i < body.length; i++) if (body[i].plays > body[i - 1].plays) inv++;
    return { v, ok, miscLast, shows, inv, top: sh.slice(0, 5).map(s => s.name + (s.w != null ? ' ' + s.w : '') + ' (' + s.plays + ' shown)').join(' · ') }; })()`);
  { const o = await order();
    check(o.ok && o.miscLast, 'genre shelves open ordered by the last 12 months, Misc last', o.top);
    check(o.shows, 'the number the shelves are ordered by is on the page', o.shows ? 'shown' : 'each shelf prints its all-time records and plays only; ' + o.inv + ' shelves sit above one with a bigger number shown, and the figure that put them there appears nowhere');
    await x("__rc.setSel('2015')"); await settle(700);
    const o2 = await order(); check(o2.v === '2015' && o2.ok, 'sorted by 2015 reorders them by that year', o2.top);
    await x("__rc.setSel('all')"); await settle(700);
    const o3 = await order(); check(o3.v === 'all' && o3.ok, 'sorted by all time orders them by the plays shown', o3.top);
    await x("__rc.setSel('r12')"); await settle(600); }

  // ── C. a shelf: spine order, the cap, dig deeper ──
  console.log('== a shelf');
  { const s = await x(`(() => { const el = document.querySelector('.sh-shelf'), sp = [...el.querySelectorAll('.sh-spine')].map(__rc.spineInfo); let ok = true; for (let i = 1; i < sp.length; i++) if (sp[i].plays > sp[i - 1].plays) ok = false;
      const worn = sp.every(q => q.worn === (q.plays >= 300 ? 3 : q.plays >= 100 ? 2 : q.plays >= 25 ? 1 : 0)); const sh = __rc.shelves()[0]; return { ok, worn, n: sp.length, first: sp[0], last: sp[sp.length - 1], sh }; })()`);
    check(s.ok && s.worn, 'spines run most-played first, and wear follows plays (25 / 100 / 300)', s.sh.name + ': ' + s.first.title + ' ' + s.first.plays + ' … ' + s.last.title + ' ' + s.last.plays);
    const exp = Math.min(540, s.sh.records), moreN = s.sh.records - 540;
    check(s.n === exp && (moreN <= 0 || +String(s.sh.more).replace(/[^0-9]/g, '') === moreN), 'a shelf shows its first 540 and says how many are left', s.n + ' spines of ' + s.sh.records + (moreN > 0 ? ' · "' + s.sh.more.replace('dig', ' dig ') + '"' : ''));
    if (moreN > 0) { const ms = await timed("document.querySelector('.sh-shelf .sh-more').click()"); await settle(500);
      const a = await x('__rc.shelves()[0]'); check(a.spines === Math.min(s.sh.records, 540 + 720), '"dig deeper" brings 720 more', a.spines + ' spines now · ' + ms + ' ms'); } }

  // ── D. fan a spine open, open the Reader ──
  console.log('== spine → cover → Reader');
  const spineAt = (shelf, n) => x(`(() => { const el = document.querySelectorAll('.sh-shelf')[${shelf}]; el.scrollIntoView({ block: 'center' }); el.querySelector('.sh-row').scrollLeft = 0; const sp = el.querySelectorAll('.sh-spine')[${n}]; return Object.assign(__rc.rect(sp), __rc.spineInfo(sp)); })()`);
  let opened = null;
  if (!PHONE) {
    await x('window.scrollTo(0, 0)'); await settle(300);
    await spineAt(0, 6); await settle(300); const sp2 = await spineAt(0, 6);
    // come at it from above, not along the row: a spine fanned open on the way pushes the rest 110px
    // to the right and the pointer ends up on a neighbour (which is what a reader's hand does too)
    await mv(sp2.x, sp2.y - 140); await settle(120); await mv(sp2.x, sp2.y); await settle(1800);
    const fan = await x(`(() => { const on = document.querySelectorAll('.sh-spine.on'); if (on.length !== 1) return { n: on.length }; const im = on[0].querySelector('img'); return { n: 1, title: __rc.spineInfo(on[0]).title, w: Math.round(on[0].getBoundingClientRect().width), img: !!im, loaded: im ? im.naturalWidth : 0 }; })()`);
    check(fan.n === 1 && fan.title === sp2.title && fan.w > 100 && (fan.loaded > 0 || !fan.img), 'brushing a spine with the mouse fans it open to its cover', fan.n === 1 ? fan.title + (fan.title === sp2.title ? '' : ' (aimed at ' + sp2.title + ')') + ' · ' + fan.w + 'px · cover ' + (fan.loaded ? fan.loaded + 'px loaded' : fan.img ? 'NOT LOADED' : 'drawn') : fan.n + ' spines open');
    await shot('02-fan');
    const r2 = await x("__rc.rect(document.querySelector('.sh-spine.on'))"); await press(r2.x, r2.y); await settle(700);
    opened = await x('__rc.reader()');
    check(!!opened && opened.title === fan.title, 'clicking the open cover brings up the Reader for that record', opened ? opened.title + ' — ' + opened.artist : 'no Reader');
  } else {
    await x('window.scrollTo(0, 0)'); await settle(300);
    await spineAt(0, 3); await settle(300); const sp2 = await spineAt(0, 3);
    await tap(sp2.x, sp2.y); await settle(1200);
    const fan = await x(`(() => { const on = document.querySelectorAll('.sh-spine.on'); return { n: on.length, title: on.length ? __rc.spineInfo(on[0]).title : '', reader: !!document.querySelector('.sh-reader') }; })()`);
    check(fan.n === 1 && fan.title === sp2.title && !fan.reader, 'first tap fans the spine open and does not open the Reader', fan.reader ? 'THE READER OPENED ON THE FIRST TAP' : fan.n + ' open: ' + fan.title + ' (tapped ' + sp2.title + ')');
    await shot('02-fan');
    if (!fan.reader && fan.n === 1) { const r2 = await x("__rc.rect(document.querySelector('.sh-spine.on'))"); await tap(r2.x, r2.y); await settle(900); }
    opened = await x('__rc.reader()');
    check(!!opened && opened.title === sp2.title, 'second tap brings up the Reader for that record', opened ? opened.title + ' — ' + opened.artist : 'no Reader');
  }
  await shot('03-reader');
  if (opened) {
    const d = await x(`(() => { const r = __rc.reader(), a = __rc.find(r.title, r.artist); if (!a) return null; const el = document.querySelector('.sh-reader'), b = el.getBoundingClientRect(), act = el.querySelector('.sh-reader-actions');
      return { a, r, fits: b.top >= 0 && b.bottom <= innerHeight + 1 && b.left >= 0 && b.right <= innerWidth + 1, box: Math.round(b.width) + 'x' + Math.round(b.height), actOver: Math.max(act.scrollWidth - act.clientWidth, 0), clipped: [...act.children, el.querySelector('.r-kicker')].filter(q => q.scrollWidth > q.clientWidth + 1 || q.getBoundingClientRect().right > Math.min(b.right, innerWidth) + 1).map(q => q.textContent.trim().slice(0, 28) + ' (runs ' + Math.round(q.getBoundingClientRect().right - Math.min(b.right, innerWidth)) + 'px past the sheet)'), closeBtn: __rc.rect(el.querySelector('.sh-x')) }; })()`);
    if (d) {
      const st = d.r.stats.replace(/,/g, '').toLowerCase(); const want = [d.a.plays + ' plays', d.a.first ? 'first ' + d.a.first : '', d.a.last && d.a.last !== d.a.first ? 'last ' + d.a.last : '', d.a.tt ? (Math.min(d.a.played, d.a.tt) || '?') + '/' + d.a.tt + ' tracks' : ''].filter(Boolean);
      check(want.every(q => st.replace(/ +/g, ' ').includes(q)), 'the Reader states that record\'s plays, years and tracks as the data has them', d.r.stats.trim() + ' · "' + d.r.kicker + '" (data: ' + want.join(', ') + ')');
      check(d.fits && d.actOver <= 1 && !d.clipped.length, 'the Reader sits inside the screen with its buttons whole', d.box + (d.actOver > 1 ? ' · button row overflows by ' + d.actOver + 'px' : '') + (d.clipped.length ? ' · cut off: ' + d.clipped.join(', ') : '') + ' · ' + d.r.actions.join(' | '));
      check(d.r.role === 'dialog' && d.r.focusIn, 'the Reader is announced as a dialog and takes the keyboard focus', 'role "' + (d.r.role || 'none') + '" · focus ' + (d.r.focusIn ? 'inside' : 'left behind on the page'));
      say('info', 'close button is ' + d.closeBtn.w + 'x' + d.closeBtn.h + 'px');
    } else say('FINDING', 'the Reader names a record the index does not have: ' + opened.title + ' — ' + opened.artist);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await settle(400);
    check(!(await x("!!document.querySelector('.sh-reader')")), 'Escape closes the Reader');
  }
  await x('__rc.closeReader()');

  // ── E. full page and back ──
  console.log('== Reader → album page → back');
  { await x("__rc.lens('decade')"); await settle(900);
    await x("(() => { const s = document.querySelectorAll('.sh-shelf')[2]; s.scrollIntoView({ block: 'center' }); s.querySelector('.sh-row').scrollLeft = 400; })()"); await settle(500);
    const before = await x("({ y: Math.round(scrollY), sl: document.querySelectorAll('.sh-shelf')[2].querySelector('.sh-row').scrollLeft, hash: location.hash })");
    // open a record on that shelf through the page's own click path (two clicks: fan, then open)
    await x("document.querySelectorAll('.sh-shelf')[2].querySelectorAll('.sh-spine')[30].click()"); await settle(400);
    await x("(() => { const sp = document.querySelector('.sh-spine.on'); if (sp) sp.click(); })()"); await settle(600);
    const rd = await x('__rc.reader()');
    if (rd) {
      await x("__rc.btn('full page →', '.sh-open')"); const okNav = await cdp.waitFor("location.hash.startsWith('#album')", 8000); await settle(2500);
      const al = await x('({ hash: location.hash, text: document.body.innerText.slice(0, 4000) })');
      check(okNav && al.text.toLowerCase().includes(rd.title.toLowerCase()), '"full page" opens that album\'s page', al.hash);
      await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.sh-shelf').length >= 3", 15000); await settle(1800); await x(BOOT);
      const after = await x("({ y: Math.round(scrollY), sl: (document.querySelectorAll('.sh-shelf')[2].querySelector('.sh-row') || {}).scrollLeft, hash: location.hash, lens: (document.querySelector('.sh-lens[data-on=\"true\"]') || {}).textContent })");
      check(after.lens === 'decade' && Math.abs(after.y - before.y) < 80 && Math.abs(after.sl - before.sl) < 40, 'Back returns to the same wall, the same place on it', 'lens ' + after.lens + ' (was decade) · page at ' + after.y + 'px (was ' + before.y + ') · that shelf scrolled to ' + after.sl + 'px (was ' + before.sl + ')');
    } else say('FINDING', 'two clicks on a spine did not open the Reader');
    await x("__rc.lens('genre')"); await settle(800); await x('window.scrollTo(0, 0)'); await settle(300); }

  // ── F. moving along a shelf ──
  console.log('== moving along a shelf');
  if (!PHONE) {
    await x("(() => { const s = document.querySelector('.sh-shelf'); s.scrollIntoView({ block: 'center' }); s.querySelector('.sh-row').scrollLeft = 0; })()"); await settle(400);
    const row2 = await x("__rc.rect(document.querySelector('.sh-shelf .sh-row'))");
    await mv(row2.x, row2.y); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: row2.x, y: row2.y, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 10; i++) { await mv(row2.x - i * 40, row2.y); await cdp.sleep(16); }
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: row2.x - 400, y: row2.y, button: 'left', clickCount: 1 }); await settle(400);
    const dr = await x("({ sl: document.querySelector('.sh-shelf .sh-row').scrollLeft, reader: !!document.querySelector('.sh-reader'), pct: document.querySelector('.sh-shelf .sh-prog span').textContent })");
    check(Math.abs(dr.sl - 400) < 30 && !dr.reader, 'dragging a shelf pans it and opens nothing', 'moved ' + dr.sl + 'px for a 400px drag · progress reads ' + dr.pct);
    await x('__rc.closeReader()');
    await mv(row2.x, row2.y); await settle(200);
    const ar = await x("(() => { const a = document.querySelector('.sh-shelf .sh-arrow-r'); return Object.assign(__rc.rect(a), { op: getComputedStyle(a).opacity }); })()");
    await press(ar.x, ar.y); await settle(900);
    const a2 = await x("({ sl: document.querySelector('.sh-shelf .sh-row').scrollLeft, cw: document.querySelector('.sh-shelf .sh-row').clientWidth })");
    check(a2.sl - dr.sl > a2.cw * 0.6, 'the arrow moves the shelf on by most of a screen', (a2.sl - dr.sl) + 'px of ' + a2.cw + 'px · arrow opacity while the pointer is on the row ' + ar.op);
    const tr = await x("__rc.rect(document.querySelector('.sh-shelf .sh-prog-track'))"); await press(tr.l + Math.round(tr.w / 2), tr.y); await settle(400);
    const p = await x("(() => { const r = document.querySelector('.sh-shelf .sh-row'); return { pct: document.querySelector('.sh-shelf .sh-prog span').textContent, sl: r.scrollLeft, max: r.scrollWidth - r.clientWidth }; })()");
    check(Math.abs(p.sl / p.max - 0.5) < 0.04, 'clicking the middle of the progress line jumps to the middle of the shelf', p.pct + ' · the line is ' + tr.h + 'px tall to hit');
    const y0 = await x('Math.round(scrollY)'); await mv(row2.x, row2.y); for (let i = 0; i < 3; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: row2.x, y: row2.y, deltaX: 0, deltaY: 120 }); await settle(120); }
    const y1 = await x('Math.round(scrollY)'); check(y1 - y0 > 200, 'the mouse wheel over a shelf still scrolls the page', (y1 - y0) + 'px');
    await mv(5, 5); await x('window.scrollTo(0, 0)');
  } else {
    const m = await x("(() => { const s = document.querySelector('.sh-shelf'), r = s.querySelector('.sh-row'), t = s.querySelector('.sh-prog-track'); return { sw: r.scrollWidth, cw: r.clientWidth, track: __rc.rect(t), spine: __rc.rect(s.querySelector('.sh-spine')), arrows: getComputedStyle(s.querySelector('.sh-arrow')).display }; })()");
    say('info', 'a shelf is ' + m.sw + 'px of spines in a ' + m.cw + 'px window (' + Math.round(m.sw / m.cw) + ' screens) · progress line hit band ' + m.track.h + 'px · arrows ' + m.arrows);
    check(m.spine.w >= 24, 'a spine is wide enough to tap on purpose', m.spine.w + 'x' + m.spine.h + 'px, 2px apart (24px is the usual floor for a touch target)');
  }

  // ── G. the lenses ──
  console.log('== shelve by');
  for (const [k, label] of [['decade', 'decade'], ['found', 'when you found them'], ['mood', 'mood'], ['done', 'completeness']]) {
    const ms = await timed('__rc.lens(' + JSON.stringify(label) + ')'); await settle(900);
    const r = await x(`(() => { const exp = __rc.expect(${JSON.stringify(k)}), sh = __rc.shelves(), got = {}; sh.forEach(s => { got[s.name] = s.records; }); const names = Object.keys(exp); const ok = names.length === sh.length && names.every(n => got[n] === exp[n]);
      return { ok, got: sh.map(s => s.name.replace(' — when you found them', '') + ' ' + s.records).join(' · '), miss: names.filter(n => got[n] !== exp[n]).map(n => n + ' ' + exp[n] + ' vs ' + got[n]).join(', '), hash: location.hash, lede: (document.querySelector('.r-lede') || { textContent: '' }).textContent }; })()`);
    check(r.ok, 'shelved by ' + label + ': every shelf holds what the data says', r.got.slice(0, 260) + (r.miss ? ' · MISMATCH ' + r.miss : '') + ' · ' + ms + ' ms');
    if (k === 'decade') { check(!/racked by genre/.test(r.lede), 'nothing on the page says "racked by genre" while it is shelved by decade', r.lede ? '"' + r.lede.trim().slice(0, 48) + '…"' : 'no line under the title'); check(r.hash === '#shelves/l=decade', 'the lens is in the URL', r.hash);
      const f = await x('(() => { const A = __rc.albums(); return { un: A.filter(a => !(a.meta && a.meta[0])).length, n: A.length }; })()'); say('info', 'no release year for ' + f.un + ' of ' + f.n + ' records'); }
    if (k === 'done') { const f = await x('(() => { const A = __rc.albums().filter(a => a.tt); const fin = A.filter(a => Math.min(1, a.played / a.tt) >= 0.9); return { fin: fin.length, notAll: fin.filter(a => a.played < a.tt).length, over: A.filter(a => a.played > a.tt).length, unknown: __rc.albums().filter(a => !a.tt).length, n: __rc.albums().length }; })()');
      const fname = await x("(__rc.shelves().find(s => s.name.startsWith('finished')) || {}).name || ''");
      check(f.notAll === 0 || !/every track/.test(fname), 'the "finished" shelf does not claim more than its rule', '"' + fname + '" · ' + f.notAll + ' of its ' + f.fin + ' have a track unplayed (the shelf starts at 90%)');
      say('info', f.over + ' records count more played tracks than the album has (the Reader caps them at n/n) · length unknown for ' + f.unknown + ' of ' + f.n); }
    if (k === 'mood') { const f = await x('(() => { const A = __rc.albums(); return { un: A.filter(a => !a.dna || !a.dna.length).length, n: A.length }; })()'); say('info', 'no sound measurement for ' + f.un + ' of ' + f.n + ' records'); }
    await shot('04-lens-' + k);
  }
  console.log('== splits');
  { await x("__rc.lens('genre')"); await settle(900);
    const before = await x('__rc.shelves()[0]');
    const ms = await timed("document.querySelector('.sh-shelf .sh-split').click()"); await settle(1100);
    const sp = await x(`(() => { const g = document.querySelector('.sh-famgroup'); if (!g) return null; const rows = [...g.querySelectorAll('.sh-shelf')].map(s => ({ name: s.querySelector('.sh-shelf-name').textContent, records: __rc.num(s.querySelector('.sh-shelf-n').textContent.split('·')[0]) })); return { head: g.querySelector('.sh-shelf-h').textContent, rows, sum: rows.reduce((s, q) => s + q.records, 0), other: (rows.find(q => q.name === 'other') || {}).records || 0 }; })()`);
    check(!!sp && sp.sum === before.records, 'splitting a genre shelf into subgenres keeps every record', sp ? before.name + ': ' + sp.rows.length + ' rows, ' + sp.sum + ' of ' + before.records + ' · ' + ms + ' ms' : 'no split');
    if (sp) { check(/records/.test(sp.head), 'a split shelf keeps its count in the header', '"' + sp.head.replace(/ +/g, ' ').trim() + '"'); await shot('05-split'); }
    await x("__rc.btn('merge ▴', '.sh-split')"); await settle(700);
    // across the whole wall: how much of each family falls into "other"
    const oth = await x(`(async () => { const out = []; const names = __rc.shelves().map(s => s.name); for (const name of names) { const sh = [...document.querySelectorAll('.sh-shelf')].find(s => s.querySelector('.sh-shelf-name').textContent === name); const b = sh && sh.querySelector('.sh-split'); if (!b) continue; const tot = __rc.num(sh.querySelector('.sh-shelf-n').textContent.split('·')[0]); b.click(); await new Promise(q => setTimeout(q, 300)); const g = [...document.querySelectorAll('.sh-famgroup')].find(q => q.querySelector('.sh-shelf-name').textContent === name); if (!g) continue; const o = [...g.querySelectorAll('.sh-shelf')].find(s => s.querySelector('.sh-shelf-name').textContent === 'other'); out.push({ name, tot, other: o ? __rc.num(o.querySelector('.sh-shelf-n').textContent.split('·')[0]) : 0, rows: g.querySelectorAll('.sh-shelf').length }); g.querySelector('.sh-split').click(); await new Promise(q => setTimeout(q, 250)); } return out; })()`);
    const tot = oth.reduce((s, q) => s + q.tot, 0), o = oth.reduce((s, q) => s + q.other, 0);
    check(o / tot < 0.15, 'split into subgenres, the rows name most of each shelf', o + ' of ' + tot + ' records (' + Math.round(100 * o / tot) + '%) land in a row called "other" · most: ' + oth.slice().sort((a, b) => b.other / b.tot - a.other / a.tot).slice(0, 5).map(q => q.name + ' ' + Math.round(100 * q.other / q.tot) + '% of ' + q.tot).join(' · '));
    await settle(500); }

  // ── H. labels ──
  console.log('== shelve by label');
  { const tL = Date.now(); await x("__rc.lens('label')"); const okL = await cdp.waitFor("!!window.ROTATION_ALB_LABELS && document.querySelectorAll('.sh-shelf').length >= 3", 60000); await settle(900);
    const SPECIAL = ['labels with one record here', 'self-released', 'no label on record'];
    const l = await x(`(() => { const sh = __rc.shelves(), b = [...document.querySelectorAll('.sh-expand-btn')].map(q => q.textContent.trim()); const sp = ${JSON.stringify(SPECIAL)}; return { n: sh.filter(s => !sp.includes(s.name)).length, special: sh.filter(s => sp.includes(s.name)).map(s => s.name + ' ' + s.records), names: sh.map(s => s.name + ' ' + s.records).join(' · '), btn: b.join(' | '), shown: (document.querySelector('.sh-expand-n') || {}).textContent || '', hash: location.hash }; })()`);
    check(okL && l.n === 8 && /more/.test(l.btn) && /all/.test(l.btn), 'label lens loads and shows the eight largest companies with a way to the rest', l.names.slice(0, 260) + ' · "' + l.btn + '" · ' + l.shown + ' · ' + (Date.now() - tL) + ' ms · ' + ['mb-album-labels.js', 'label-parents.js'].map(f => f + ' ' + kb(files.get(f))).join(', '));
    check(l.special.length === 3, 'the shelves that are not a label are on the page without expanding', l.special.join(' · '));
    await x("document.querySelector('.sh-expand-btn[data-act=\"more\"]').click()"); await settle(900);
    const more = await x("__rc.shelves().length"); check(more === 8 + 40 + l.special.length, '"more" adds forty shelves', more + ' shelves');
    const msE = await timed("document.querySelector('.sh-expand-btn[data-act=\"all\"]').click()"); await settle(2000);
    const e = await x(`(() => { const sh = __rc.shelves(), A = __rc.albums(), R = window.ROTATION, ALB = window.ROTATION_ALB_LABELS; const no = sh.find(s => s.name === 'no label on record');
      let noExp = 0; for (const a of A) { const row = ALB[__rc.aid(a.artist) + '~' + R.slug(a.title)]; if (!(row && row[0]) && !(a.meta && a.meta[2])) noExp++; }
      const sp = ${JSON.stringify(SPECIAL)};
      return { n: sh.length, sum: sh.reduce((s, q) => s + q.records, 0), total: A.length, no: no ? no.records : 0, noExp, nodes: document.querySelectorAll('*').length, one: sh.filter(s => s.records === 1).length, docH: document.documentElement.scrollHeight, top: sh.slice(0, 14).map(s => s.name + ' ' + s.records).join(' · '), big: sh.filter(s => !sp.includes(s.name)).slice(0, 1).map(s => s.records)[0] }; })()`);
    check(e.sum === e.total && e.one === 0, 'with all of them shown, the label shelves hold every record once and none holds a single record', e.n + ' shelves, ' + e.sum + ' of ' + e.total + ' · showing all took ' + msE + ' ms · page now ' + e.nodes + ' nodes, ' + e.docH + 'px tall');
    say('info', 'largest label shelves: ' + e.top);
    check(e.no / e.total < 0.25, 'most records have a label to be shelved under', '"no label on record" holds ' + e.no + ' of ' + e.total + ' (' + Math.round(100 * e.no / e.total) + '%)');
    check(e.no === e.noExp, 'a record is on "no label on record" only when neither source names one', e.no + ' on the shelf, ' + e.noExp + ' records with no label in MusicBrainz or the index');
    await x("document.querySelector('.sh-expand-btn[data-act=\"collapse\"]').click()"); await settle(900);
    // the Reader, opened from a label shelf, names a label that shelf holds
    { await x("document.querySelector('.sh-shelf .sh-spine').click()"); await settle(350); await x("(() => { const sp = document.querySelector('.sh-spine.on'); if (sp) sp.click(); })()"); await settle(600);
      const rl = await x("(() => { const r = __rc.reader(); const sh = document.querySelector('.sh-shelf'); const sub = sh.parentElement.querySelector('.sh-labelsub'); return r ? { kicker: r.kicker, shelf: sh.querySelector('.sh-shelf-name').textContent, labels: sub ? sub.getAttribute('title') : '' } : null; })()");
      const lab = rl ? rl.kicker.split('·').pop().trim() : '';
      check(!!rl && lab.length > 0 && (rl.labels ? rl.labels.split(' · ').includes(lab) : lab === rl.shelf), 'the Reader names the label its shelf filed the record under', rl ? '"' + rl.kicker + '" on the ' + rl.shelf + ' shelf' : 'no Reader');
      await x('__rc.closeReader()'); await settle(300); }
    const pill = await x(`(() => { const b = document.querySelector('.sh-groupsplit'); if (!b) return null; const sh = b.closest('.sh-shelf'); const o = { name: sh.querySelector('.sh-shelf-name').textContent, tot: __rc.num(sh.querySelector('.sh-shelf-n').textContent.split('·')[0]), label: b.textContent }; b.click(); return o; })()`); await settle(900);
    if (pill) { const g = await x(`(() => { const g = document.querySelector('.sh-famgroup'); if (!g) return null; const rows = [...g.querySelectorAll('.sh-shelf')].map(s => __rc.num(s.querySelector('.sh-shelf-n').textContent.split('·')[0])); return { rows: rows.length, sum: rows.reduce((a, b) => a + b, 0) }; })()`);
      check(!!g && g.sum === pill.tot, 'splitting one company into its labels keeps every record', pill.name + ' "' + pill.label + '" → ' + (g ? g.rows + ' shelves, ' + g.sum + ' of ' + pill.tot : 'nothing')); await shot('06-label-split'); }
    await x("__rc.btn('every label', '.sh-labelseg button')"); await settle(1200);
    const ev = await x("({ hash: location.hash, n: __rc.shelves().length, btn: [...document.querySelectorAll('.sh-expand-btn')].map(q => q.textContent.trim()).join(' | ') })");
    check(ev.hash === '#shelves/l=labels;g=split' && /labels/.test(ev.btn), '"every label" splits them all and is in the URL', ev.hash + ' · "' + ev.btn.trim() + '"');
    await x("__rc.btn('parent company', '.sh-labelseg button')"); await settle(600); }

  // ── I. shrinkwrapped ──
  console.log('== shrinkwrapped');
  { const tU = Date.now(); await x("__rc.btn('shrinkwrapped', '.r-seg button')"); const okU = await cdp.waitFor("document.querySelectorAll('.sh-spine[data-wrap=\"1\"]').length > 20", 60000); await settle(900);
    const u = await x(`(() => { const UN = window.ROTATION_UNPLAYED, R = window.ROTATION, sh = __rc.shelves(); let n = 0, overlap = 0; const ex = [];
      const M = window.ROTATION_MEDIA, anyPlay = new Map(); M.albums.forEach(a => { anyPlay.set(__rc.aid(M.artists[a[1]]) + '|' + __rc.mk(a[0]), a[2]); }); let low = 0; const lowEx = [];
      // the file is a snapshot; what belongs on the wall today is re-derived here from its two rules
      let keep = 0; for (const [artist, list] of Object.entries(UN)) { const id = __rc.aid(artist); const rec = (R.expById && R.expById[id]) || R.byId[id]; const lowA = !rec || rec.plays < 20; if (lowA) { low += list.length; if (lowEx.length < 3) lowEx.push(artist + ' ' + (rec ? rec.plays : 'no record')); } for (const q of list) { n++; const k = id + '|' + __rc.mk(q[0]); const pl = anyPlay.get(k) > 0; if (pl) { overlap++; if (ex.length < 4) ex.push(artist + ' — ' + q[0] + ' (' + anyPlay.get(k) + ' plays)'); } if (!lowA && !pl) keep++; } }
      const sp = [...document.querySelectorAll('.sh-spine')].slice(0, 400).map(e => ({ worn: +e.dataset.worn, tip: e.getAttribute('title') })); const k = document.querySelector('.r-kicker').textContent;
      return { n, keep, kn: __rc.num(k.split('·')[1] || ''), kicker: k, sum: sh.reduce((s, q) => s + q.records, 0), overlap, ex, low, lowEx, wornN: sp.filter(q => q.worn > 0).length, claims: sp.filter(q => /[0-9] plays/.test(q.tip)).length, sampled: sp.length, tip: sp[0].tip, head: document.querySelector('.sh-shelf .sh-shelf-h').textContent.replace(/split.*$/, '').trim(), hash: location.hash }; })()`);
    check(okU && u.kn === u.keep && u.sum === u.keep, 'the sealed wall holds the unplayed LPs that are still unplayed, by artists with 20+ plays', '"' + u.kicker.trim() + '" · ' + u.sum + ' on shelves · rule applied to the file today: ' + u.keep + ' of its ' + u.n + ' (' + u.overlap + ' played since, ' + u.low + ' by artists under 20 plays) · ' + (Date.now() - tU) + ' ms · shelves-unplayed.js ' + kb(files.get('shelves-unplayed.js')) + ' · ' + u.hash);
    check(u.claims === 0 && !/plays/.test(u.head), 'a sealed record does not claim plays', 'spine tooltip: "' + u.tip + '" · shelf header: "' + u.head + '"' + (u.claims ? ' · ' + u.claims + ' of ' + u.sampled + ' tooltips state plays' : ''));
    check(u.wornN === 0, 'a sealed record is not drawn as worn', u.wornN + ' of the first ' + u.sampled + ' sealed spines carry a wear tone');
    await shot('07-wrap');
    // the Reader for a sealed record, preferring a "The …" artist
    const pick = await x(`(() => { const sps = [...document.querySelectorAll('.sh-spine')]; const i = sps.findIndex(e => __rc.spineInfo(e).artist.startsWith('The ')); const e = sps[i >= 0 ? i : 0]; e.click(); return __rc.spineInfo(e); })()`); await settle(400);
    await x("(() => { const sp = document.querySelector('.sh-spine.on'); if (sp) sp.click(); })()"); await settle(600);
    const r = await x('__rc.reader()');
    if (r) { check(r.stats.includes(pick.artist), 'the sealed Reader names the artist it counts', '"' + r.stats.replace(/ +/g, ' ').trim() + '" for ' + pick.artist);
      await shot('08-wrap-reader'); }
    else say('FINDING', 'a sealed spine did not open the Reader');
    await x('__rc.closeReader()'); await settle(300);
    // The needle on a sealed record is looked up over the network (iTunes), by exact album title,
    // and is hidden when the record is not found — so one record without it proves nothing. Ask
    // for sixteen from across the wall; then open one that answered and look for the button.
    { const nd = await x(`(async () => { const sps = [...document.querySelectorAll('.sh-spine')].map(__rc.spineInfo); const out = []; for (let i = 0; i < 16; i++) { const q = sps[Math.floor((i + 0.5) * sps.length / 16)]; const h = await window.itunesAlbumPreview({ artist: q.artist, album: q.title }); out.push({ title: q.title, artist: q.artist, hit: !!h, track: h ? h.track : '' }); await new Promise(z => setTimeout(z, 300)); } return out; })()`);
      const hits = nd.filter(q => q.hit);
      if (hits.length) {
        await x(`(() => { const e = [...document.querySelectorAll('.sh-spine')].find(q => { const s = __rc.spineInfo(q); return s.title === ${JSON.stringify(hits[0].title)} && s.artist === ${JSON.stringify(hits[0].artist)}; }); e.click(); })()`); await settle(400);
        await x("(() => { const sp = document.querySelector('.sh-spine.on'); if (sp) sp.click(); })()"); await settle(600);
        await cdp.waitFor("!!document.querySelector('.sh-reader .sh-needle')", 8000);
        const nt = await x("(() => { const b = document.querySelector('.sh-reader .sh-needle'); return b ? { text: b.textContent, title: b.getAttribute('title') || '' } : null; })()");
        check(!!nt && nt.title.includes(hits[0].track), 'a sealed record that can be found has a needle drop, and says which track it plays', hits[0].artist + ' — ' + hits[0].title + ': ' + (nt ? '"' + nt.text + '" · ' + nt.title : 'no button') + ' · ' + hits.length + ' of 16 sealed records across the wall resolved');
        await shot('09-wrap-needle'); await x('__rc.closeReader()'); await settle(300);
      } else say('FINDING', 'no sealed record out of 16 resolved to a preview — the needle never shows on the sealed wall'); }
    await x("__rc.btn('the racks', '.r-seg button')"); await settle(900); }

  // ── J. crate dig ──
  console.log('== crate dig');
  { const got = []; for (let i = 0; i < 6; i++) { await x("document.querySelector('.sh-dig').click()"); await settle(350); const r = await x('(() => { const r = __rc.reader(); if (!r) return null; const a = __rc.find(r.title, r.artist); return { t: r.title, plays: a ? a.plays : -1 }; })()'); if (r) got.push(r); await x('__rc.closeReader()'); await settle(150); }
    check(got.length === 6 && got.every(g => g.plays >= 20), 'crate dig pulls a record with 20+ plays each time', got.map(g => g.t + ' ' + g.plays).join(' · ').slice(0, 220));
    check(new Set(got.map(g => g.t)).size >= 5, 'and a different one each time'); }

  // ── K. what a reload keeps ──
  console.log('== reload and links');
  { const stuck = await x("({ lens: (document.querySelector('.sh-lens[data-on=\"true\"]') || {}).textContent, hash: location.hash })");
    say('info', 'back on the racks after the sealed wall, the lens is still "' + stuck.lens + '" · ' + stuck.hash);
    await x("__rc.lens('genre')"); await settle(900);
    await x("__rc.setSel('2015')"); await settle(500); await x("document.querySelector('.sh-shelf .sh-split').click()"); await settle(700);
    const h = await x('location.hash'); await load(h.slice(1));
    const a = await x("({ sel: (document.querySelector('.sh-gwin') || {}).value, split: document.querySelectorAll('.sh-famgroup').length, hash: location.hash })");
    check(a.sel === '2015', 'the "sorted by" period survives a reload', 'came back as "' + a.sel + '" · URL ' + a.hash);
    say('info', 'an open split ' + (a.split ? 'survives' : 'does not survive') + ' a reload');
    await load('shelves/m=wrap'); const okW = await cdp.waitFor("document.querySelectorAll('.sh-spine[data-wrap=\"1\"]').length > 20", 60000);
    check(okW, 'a link to the sealed wall opens the sealed wall');
    await load('shelves/l=mood'); check((await x("(document.querySelector('.sh-lens[data-on=\"true\"]') || {}).textContent")) === 'mood', 'a link to a lens opens that lens');
    await load('records'); check((await x("document.querySelectorAll('.sh-shelf').length")) >= 3, '#records opens this page', await x('location.hash')); }

  // ── L. keyboard ──
  console.log('== keyboard');
  { await load('shelves');
    const k = await x(`(() => { const foc = (e) => e.tabIndex >= 0; const sp = document.querySelectorAll('.sh-spine'); return { spines: sp.length, spFoc: [...sp].filter(foc).length, arrows: [...document.querySelectorAll('.sh-arrow')].filter(foc).length, track: [...document.querySelectorAll('.sh-prog-track')].filter(foc).length, rows: [...document.querySelectorAll('.sh-row')].filter(foc).length, lensPressed: [...document.querySelectorAll('.sh-lens')].filter(e => e.hasAttribute('aria-pressed')).length, selLabel: (document.querySelector('.sh-gwin') || { getAttribute: () => '' }).getAttribute('aria-label') }; })()`);
    check(k.spFoc > 0, 'a record can be reached and opened from the keyboard', k.spFoc + ' of ' + k.spines + ' spines take focus · shelf rows that take focus: ' + k.rows + ' · arrows: ' + k.arrows + ' · progress lines: ' + k.track);
    say('info', 'lens buttons say which is on to a screen reader: ' + (k.lensPressed ? 'yes' : 'no (colour only)') + ' · the period picker is labelled "' + k.selLabel + '" beside the visible words "sorted by"'); }

  // ── M. cost ──
  console.log('== cost');
  if (!PHONE) {
    await x('window.scrollTo(0, 0)'); await settle(400);
    await x("(() => { const s = document.querySelector('.sh-shelf'); s.scrollIntoView({ block: 'center' }); s.querySelector('.sh-row').scrollLeft = 0; })()"); await settle(400);
    const r2 = await x("__rc.rect(document.querySelector('.sh-shelf .sh-row'))");
    await x("window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}");
    const m0 = await metrics(); const steps = 60;
    for (let i = 0; i < steps; i++) { await mv(r2.l + 40 + i * 14, r2.y); await cdp.sleep(16); }
    await settle(300); const m1 = await metrics(); const lt = await x('window.__lt');
    const ms = (k) => Math.round((m1[k] - m0[k]) * 1000);
    const per = Math.round(ms('TaskDuration') / steps);
    check(per < 20 && lt.length <= 2, 'brushing along a shelf stays light', steps + ' moves across the shelf: script ' + ms('ScriptDuration') + ' ms · style ' + ms('RecalcStyleDuration') + ' ms · layout ' + ms('LayoutDuration') + ' ms · ' + per + ' ms of main thread per move · ' + lt.length + ' tasks over 50 ms' + (lt.length ? ' (worst ' + Math.max(...lt) + ' ms)' : ''));
    await mv(5, 5);
  }
  { // do the covers a spine fans open to actually arrive? forty records spread through the wall
    const cv = await x(`(async () => { const A = __rc.albums().filter(a => a.cover); const pick = []; for (let i = 0; i < 40; i++) pick.push(A[Math.floor(i * A.length / 40)]);
      const small = (u) => u.includes('i.scdn.co/image/ab67616d0000b273') ? u.replace('ab67616d0000b273', 'ab67616d00001e02') : u.includes('600x600') ? u.replace('600x600', '300x300') : u;
      const res = await Promise.all(pick.map(a => new Promise(done => { const im = new Image(); const t = setTimeout(() => done({ a, ok: false, why: 'timeout' }), 12000); im.onload = () => { clearTimeout(t); done({ a, ok: im.naturalWidth > 0 }); }; im.onerror = () => { clearTimeout(t); done({ a, ok: false, why: 'error' }); }; im.src = (window.imgProxied ? window.imgProxied(small(a.cover)) : small(a.cover)); })));
      const hosts = {}; for (const a of A) { let h = 'other'; try { h = new URL(a.cover).host; } catch (e) {} hosts[h] = (hosts[h] || 0) + 1; }
      return { n: res.length, bad: res.filter(r => !r.ok).map(r => r.a.artist + ' — ' + r.a.title + ' (' + r.why + ')'), hosts: Object.entries(hosts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(q => q[0] + ' ' + q[1]).join(' · ') }; })()`);
    check(cv.bad.length <= 1, 'covers arrive when asked for (40 records from across the wall)', (cv.n - cv.bad.length) + ' of ' + cv.n + ' loaded' + (cv.bad.length ? ' · failed: ' + cv.bad.slice(0, 5).join(' ; ') : '') + ' · sources: ' + cv.hosts); }

  console.log('');
  console.log(findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + errors.slice(0, 5).join(' | ').slice(0, 600) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
