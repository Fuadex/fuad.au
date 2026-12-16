// Rendered audit: the Canvas Wall (routes #/ and #/wall/<styleIds>) and the site shell around it.
// Usage: node wall.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Needs: the repo root served on 127.0.0.1:8765 (node rotation/tools/render-audit/serve.js . 8765)
// and a headless Chrome with --remote-debugging-port. Same contract as map.js: press each control
// with real mouse / touch / key input, then ask whether the page did what the control says and
// whether what it shows agrees with the data, recounted in the page from the app's own globals
// (WORKS, enrich, isFloored, softMark, movsOf, mediumOf, qualMatch, CANVAS_INSPECT …). Lines are
// ok / FINDING / info; it reports and exits 0. Sections run on their own.
// The search bar, the Map and Portrait have audits of their own and are not touched here.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/wall';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('../../../rotation/tools/render-audit/cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer|deoptimised the styling/.test(t)) errors.push(t); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const J = (v) => JSON.stringify(v === undefined ? null : v);
  // run a real function in the page (serialised with toString, so no escaping games with backslashes)
  const ev = (fn, ...args) => x('(' + fn.toString() + ')(' + args.map(J).join(',') + ')');
  const settle = (ms = 500) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py, buttons) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: buttons ? 'left' : 'none', buttons: buttons || 0, pointerType: 'mouse' });
  const press = async (px, py) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', buttons: 0, clickCount: 1 }); };
  const click = async (px, py) => { await mv(px - 60, py - 40); await settle(80); await mv(px - 12, py - 8); await settle(80); await mv(px, py); await settle(150); await press(px, py); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const keyDown = async (k, code, vk, text) => { await cdp.send('Input.dispatchKeyEvent', text ? { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, text } : { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(160); };
  const enter = () => keyDown('Enter', 'Enter', 13, String.fromCharCode(13));
  const key = (k, code, vk) => keyDown(k, code, vk);
  const tab = () => keyDown('Tab', 'Tab', 9);
  // a drag the way a hand makes one: press, travel in steps, (look), release
  const drag = async (x0, y0, x1, y1, during) => {
    const steps = 10;
    if (PHONE) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); await cdp.sleep(30); }
      const mid = during ? await during() : null;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return mid;
    }
    await mv(x0, y0); await settle(100);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= steps; i++) { await mv(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, 1); await cdp.sleep(30); }
    const mid = during ? await during() : null;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', buttons: 0, clickCount: 1 }); return mid;
  };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };

  // ── in-page helpers. Everything a check compares against is recounted here, from the globals.
  function boot() {
    const cw = window.__cw = {};
    cw.t = (e) => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    cw.all = WORKS.map(enrich);
    cw.byId = new Map(cw.all.map(w => [w.id, w]));
    cw.cards = () => [...document.querySelectorAll('.cv-wall .cv-card')];
    cw.idOf = (a) => a.getAttribute('href').replace(/^#\/work\//, '');
    cw.ids = () => cw.cards().map(cw.idOf);
    cw.count = () => { const m = cw.t(document.querySelector('.cv-count')).replace(/,/g, '').match(/(\d+) of (\d+)/); return m ? { vis: +m[1], of: +m[2] } : null; };
    cw.yr = () => { const s = cw.t(document.querySelector('.cv-yr-out')); const m = s.replace(/,/g, '').match(/(\d+)\s*$/); return { text: s, n: m ? +m[1] : null }; };
    cw.fb = () => [...document.querySelectorAll('.cv-filters > button')];
    cw.mark = (k) => cw.fb().find(b => (b.title || '').startsWith({ floored: 'peaked', loved: 'loved', liked: 'liked', unmarked: 'OK' }[k]));
    cw.status = (k) => cw.fb().find(b => b.title === { sure: 'seen', unsure: 'unsure', wish: 'not seen' }[k]);
    cw.allBtn = () => cw.fb().find(b => cw.t(b) === 'all');
    cw.hangBtn = () => document.querySelector('.cv-hang-chip');
    cw.tourBtn = () => cw.fb().find(b => (b.title || '').startsWith('only works with a study tour'));
    cw.more = () => document.querySelector('.cv-more button');
    const QL = new Set(QUALITY.map(q => q[1]));
    const chipsIn = (root) => [...root.querySelectorAll('button')].filter(b => b.querySelector('i')).map(b => { const i = b.querySelector('i'); const all = cw.t(b), n = cw.t(i); return { b, label: all.slice(0, all.length - n.length).trim(), n: +n.replace(/,/g, ''), on: b.dataset.on === 'true', empty: b.dataset.empty === 'true' }; });
    cw.styleChips = () => [...document.querySelectorAll('.cv-styles:not(.cv-objrow)')].flatMap(chipsIn).filter(c => !QL.has(c.label));
    cw.qualChips = () => [...document.querySelectorAll('.cv-styles:not(.cv-objrow)')].flatMap(chipsIn).filter(c => QL.has(c.label));
    cw.mediaChips = () => chipsIn(document.querySelector('.cv-objrow'));
    cw.chip = (kind, label) => (kind === 'style' ? cw.styleChips() : kind === 'qual' ? cw.qualChips() : cw.mediaChips()).find(c => c.label === label);
    // THE RECOUNT: a work passes a wall state when it passes every axis (OR inside an axis)
    const MK = { floored: w => isFloored(w), loved: w => !!w.loved && !isFloored(w), liked: w => !!w.liked && !w.loved && !isFloored(w), unmarked: w => !isFloored(w) && !w.loved && !w.liked };
    const ST = { sure: w => w.seenConfidence === 'sure', unsure: w => w.seenConfidence != null && w.seenConfidence !== 'sure', wish: w => !!(w.wish || (w.seenConfidence === 'unsure' && (softMark(w) || isFloored(w)))) };
    const MPMIN = { mp150: 150, mp500: 500 };
    cw.pass = (w, s) => {
      if (s.marks && s.marks.length && !s.marks.some(k => MK[k](w))) return false;
      if (s.status && s.status.length && !s.status.some(k => ST[k](w))) return false;
      if (s.span && !(typeof w.year === 'number' && w.year >= s.span[0] && w.year <= s.span[1])) return false;
      if (s.sel && s.sel.length && !movsOf(w).some(m => s.sel.includes(m))) return false;
      if (s.media && s.media.length) { const m = mediumOf(w); if (!(m && m[0] && s.media.includes(m[0]))) return false; }
      if (s.qual && s.qual.length && !qualMatch(w, s.qual)) return false;
      if (s.mp) { const h = (window.CANVAS_HIRES || {})[w.id]; if (!(h && h.w && h.h && h.w * h.h / 1e6 >= MPMIN[s.mp])) return false; }
      if (s.tour && !(window.CANVAS_INSPECT || {})[w.id]) return false;
      return true;
    };
    cw.expect = (s) => cw.all.filter(w => cw.pass(w, s || {}));
    cw.box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    cw.reader = () => document.querySelector('.cv-reader');
    return { works: cw.all.length };
  }

  const load = async (hash, ready) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/' + (hash || '') });
      const ok = await cdp.waitFor(ready || "document.querySelectorAll('.cv-wall .cv-card').length > 0", attempt === 1 ? 90000 : 120000);
      if (ok) { await settle(2500); await cdp.waitFor("!!window.CANVAS_INSPECT && Object.keys(window.CANVAS_INSPECT).length > 0", 20000); await ev(boot); await mv(5, 5); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };
  // find an element by an expression, bring it on screen, and say where its middle is and whether it
  // is the thing on top there
  const aim = async (expr) => {
    const p = await x('(() => { const e = ' + expr + '; if (!e) return null; e.scrollIntoView({ block: "center", inline: "center" }); return 1; })()');
    if (!p) return null; await settle(350);
    return x('(() => { const e = ' + expr + '; const b = e.getBoundingClientRect(); const cx = b.left + b.width / 2, cy = b.top + b.height / 2; const top = document.elementFromPoint(cx, cy); return { x: Math.round(cx), y: Math.round(cy), w: Math.round(b.width), h: Math.round(b.height), mine: !!top && (top === e || e.contains(top) || top.contains(e)) }; })()');
  };
  const hit = async (expr, what, wait = 1100) => {
    const p = await aim(expr);
    if (!p || !p.w) { say('FINDING', 'could not find ' + what + ' on screen'); return false; }
    if (!p.mine) say('info', what + ' is covered at its middle by another element');
    if (PHONE) await tap(p.x, p.y); else await click(p.x, p.y);
    await settle(wait); return true;
  };
  const hash = () => x('decodeURIComponent(location.hash)');
  const st = () => ev(() => ({ c: __cw.count(), ids: __cw.ids(), hash: decodeURIComponent(location.hash), yr: __cw.yr() }));
  // the cards on screen against a recount of a state: count line, number of tiles, tiles all belong
  const agree = async (s, what) => {
    const r = await ev((s) => { const exp = __cw.expect(s); const ids = __cw.ids(); const set = new Set(exp.map(w => w.id)); const c = __cw.count(); return { exp: exp.length, of: c && c.of, vis: c && c.vis, cards: ids.length, uniq: new Set(ids).size, stray: ids.filter(i => !set.has(i)).slice(0, 3), yr: __cw.yr() }; }, s);
    const ok = r.of === r.exp && r.cards === Math.min(r.vis, r.exp) && r.uniq === r.cards && r.stray.length === 0;
    check(ok, what, 'count line "' + r.vis + ' of ' + r.of + '" · recount ' + r.exp + ' · ' + r.cards + ' tiles' + (r.uniq !== r.cards ? ' (' + (r.cards - r.uniq) + ' doubled)' : '') + (r.stray.length ? ' · tiles outside the filter: ' + r.stray.join(', ') : ''));
    return r;
  };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening: today's hang ──
  const t0 = Date.now(); await load(''); const tLoad = Date.now() - t0;
  console.log('== Canvas Wall at ' + W + 'px');
  await section('opening on today\'s hang', async () => {
    const o = await ev(() => { const cw = __cw; const hung = homeHang(cw.all); const ids = cw.ids(); const first = new Set(hung.slice(0, 48).map(w => w.id)); return { cards: ids.length, uniq: new Set(ids).size, hung: hung.length, count: cw.count(), yr: cw.yr(), inHang: ids.filter(i => first.has(i)).length, hangOn: cw.hangBtn().dataset.on, allOn: cw.allBtn().dataset.on, notPeakedMet: hung.filter(w => isUnseen(w) || !isFloored(w)).map(w => w.id).slice(0, 4), total: cw.all.length, more: cw.more() ? cw.t(cw.more()) : null, hash: location.hash, docH: document.documentElement.scrollHeight, countShown: getComputedStyle(document.querySelector('.cv-count')).display !== 'none' }; });
    say('info', 'page up ' + tLoad + ' ms after navigation · ' + o.total + ' works in the collection · today\'s hang holds ' + o.hung + ' · document ' + o.docH + 'px · hash "' + o.hash + '"');
    check(o.hangOn === 'true' && o.allOn !== 'true', 'the landing wall is today\'s hang, and "all" is not lit beside it', 'hang chip lit: ' + o.hangOn + ' · "all" lit: ' + o.allOn + ' (Fuad 2026-09-13: the two can never both be true)');
    check(o.cards === Math.min(48, o.hung) && o.inHang === o.cards && o.uniq === o.cards, 'the tiles are the first of today\'s hang, once each', o.cards + ' tiles, ' + o.inHang + ' of them in the hang\'s first 48, ' + (o.cards - o.uniq) + ' doubled');
    check(o.count && o.count.of === o.hung, 'the count line counts the hang', '"' + (o.count ? o.count.vis + ' of ' + o.count.of : 'none') + '"' + (o.countShown ? '' : ' (hidden at this width by design, Fuad 2026-08-22)') + ' · hang ' + o.hung);
    check(o.notPeakedMet.length === 0, 'every work in the hang is one he peaked at and met', o.notPeakedMet.length ? 'not: ' + o.notPeakedMet.join(', ') : 'all ' + o.hung);
    check(o.hung <= 48 ? !o.more : o.more === 'hang ' + Math.min(48, o.hung - 48) + ' more', 'the pager offers what is left of the hang', o.more ? '"' + o.more + '"' : 'no pager');
    say('info', 'the year readout beside the bar says "' + o.yr.text + '" while the wall shows the ' + o.hung + '-work hang: it counts what the bar would give, and any drag turns the hang off');
    await shot('01-open');
  });

  // ── B. cards ──
  await section('cards', async () => {
    await settle(2500);
    const c = await ev(() => {
      const cw = __cw; const bad = []; let imgs = 0, loaded = 0, inView = 0, inViewLoaded = 0, noImg = 0, honest = 0, alt = 0;
      const glyph = (w) => isFloored(w) ? '★' : (w.loved && !isFloored(w)) ? '♥' : (w.liked && !w.loved && !isFloored(w)) ? 'thumb' : '';
      for (const a of cw.cards()) {
        const w = cw.byId.get(cw.idOf(a)); if (!w) { bad.push(cw.idOf(a) + ': no such work'); continue; }
        const title = cw.t(a.querySelector('.cv-title')), want = w.title.replace(/^TBC — /, '');
        if (title !== want) bad.push(w.id + ' title "' + title + '" ≠ "' + want + '"');
        const by = a.querySelector('.cv-byline'), yrEl = by && by.querySelector('.cv-byline-yr');
        const artist = cw.t(by).replace(cw.t(yrEl), '').trim(), wantA = (w.artist || '').replace(/\s*\(.*\)$/, '');
        if (artist !== wantA) bad.push(w.id + ' artist "' + artist + '" ≠ "' + wantA + '"');
        if ((yrEl ? cw.t(yrEl).replace('·', '').trim() : '') !== (w.year ? String(w.year) : '')) bad.push(w.id + ' year "' + cw.t(yrEl) + '" ≠ ' + w.year);
        const f = a.querySelector('.cv-fav'); const g = f ? (f.querySelector('svg') ? 'thumb' : cw.t(f)) : '';
        if (g !== glyph(w)) bad.push(w.id + ' badge "' + g + '" ≠ "' + glyph(w) + '"');
        const im = a.querySelector('img');
        if (w.imgGrid) { if (!im) bad.push(w.id + ' has an image and no <img>'); else { imgs++; if (im.alt && im.alt.indexOf(want) === 0) alt++; const ok = im.complete && im.naturalWidth > 0; if (ok) loaded++; const b = im.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) { inView++; if (ok) inViewLoaded++; } if (b.height < 20) bad.push(w.id + ' image box ' + Math.round(b.height) + 'px tall'); } }
        else { noImg++; if (a.classList.contains('cv-text') && cw.t(a.querySelector('.cv-why'))) honest++; }
      }
      return { n: cw.cards().length, bad, imgs, loaded, inView, inViewLoaded, noImg, honest, alt, hosts: [...new Set(cw.cards().map(a => a.querySelector('img')).filter(Boolean).map(i => (i.currentSrc || i.src || '').split('/')[2]).filter(Boolean))].join(', ') };
    });
    check(c.bad.length === 0, 'every tile\'s title, artist, year and badge agree with the data', c.n + ' tiles · ' + (c.bad.slice(0, 4).join(' · ') || 'all agree'));
    check(c.inView === 0 || c.inViewLoaded === c.inView, 'the images on screen have arrived', c.inViewLoaded + ' of ' + c.inView + ' on screen loaded after ~5 s (' + c.loaded + ' of ' + c.imgs + ' on the page; hosts ' + c.hosts + ')');
    check(c.alt === c.imgs, 'every image carries its title as alt text', c.alt + ' of ' + c.imgs);
    check(c.honest === c.noImg, 'a tile with no image says why', c.noImg + ' image-less tiles, ' + c.honest + ' with a reason');
    if (!PHONE) {
      const p = await aim("__cw.cards().find(a => a.querySelector('.cv-fav'))");
      if (p) {
        const before = await ev(() => { const a = __cw.cards().find(a => a.querySelector('.cv-fav')); return { op: getComputedStyle(a.querySelector('.cv-fav')).opacity, sh: getComputedStyle(a).boxShadow, cur: getComputedStyle(a).cursor }; });
        await mv(p.x - 30, p.y - 30); await settle(100); await mv(p.x, p.y); await settle(600);
        const after = await ev(() => { const a = __cw.cards().find(a => a.querySelector('.cv-fav')); return { op: getComputedStyle(a.querySelector('.cv-fav')).opacity, sh: getComputedStyle(a).boxShadow, title: a.title }; });
        check(+before.op === 0 && +after.op === 1 && after.sh !== before.sh, 'hovering a tile lifts it and shows its mark', 'badge opacity ' + before.op + ' → ' + after.op + ' · shadow ' + (after.sh !== before.sh ? 'changes' : 'does not change') + ' · cursor ' + before.cur + ' · tooltip "' + after.title.slice(0, 70) + '" (Fuad 2026-09-13: the badge is a hover affordance)');
        await shot('02-hover-card'); await mv(5, 5);
      }
    } else say('info', 'on a phone the corner badge never shows: it is a hover affordance (Fuad 2026-09-13), and the year is dropped from the byline (Fuad 2026-09-28)');
    // what a click or tap opens
    await x('scrollTo(0, 0)'); await settle(400);
    const first = await ev(() => { const a = __cw.cards().map(a => ({ a, b: a.getBoundingClientRect() })).filter(q => q.b.top >= 0).sort((p, q) => p.b.top - q.b.top || p.b.left - q.b.left)[0].a; a.setAttribute('data-aud', 'first'); return __cw.idOf(a); });
    await hit("document.querySelector('[data-aud=first]')", 'the first tile', 1800);
    const r = await ev(() => ({ hash: decodeURIComponent(location.hash), reader: !!__cw.reader(), h1: __cw.t(document.querySelector('.cv-r-title')), cards: __cw.cards().length }));
    const want = await ev((id) => __cw.byId.get(id).title.replace(/^TBC — /, ''), first);
    check(r.hash === '#/work/' + first && r.reader && r.h1 === want && r.cards > 0, (PHONE ? 'a tap' : 'a click') + ' on a tile opens that work over the wall', r.hash + ' · reader ' + (r.reader ? 'open' : 'NOT open') + ' titled "' + r.h1 + '" · ' + r.cards + ' tiles still behind it');
    await shot('03-reader');
    await key('Escape', 'Escape', 27); await settle(1200);
    const back = await ev(() => ({ hash: location.hash, reader: !!__cw.reader() }));
    check(!back.reader && (back.hash === '#/' || back.hash === ''), 'Escape closes the work and leaves the hang', 'hash "' + back.hash + '" · reader ' + (back.reader ? 'still open' : 'closed'));
  });

  // ── C. leaving the hang ──
  await section('the full wall', async () => {
    await hit('__cw.hangBtn()', 'the today\'s-wall chip');
    const r = await ev(() => { const all = __cw.all; const sal = salonOrder(all, 0).slice(0, 48).map(w => w.id); const ids = __cw.ids(); const s = new Set(sal); return { c: __cw.count(), n: all.length, cards: ids.length, inSalon: ids.filter(i => s.has(i)).length, hangOn: __cw.hangBtn().dataset.on, allOn: __cw.allBtn().dataset.on, hash: location.hash, more: __cw.more() ? __cw.t(__cw.more()) : null, sort: document.querySelector('.cv-filters select').value }; });
    check(r.hangOn === 'false' && r.allOn === 'true' && r.c.of === r.n, 'turning the hang off shows the whole collection with "all" lit', '"' + r.c.vis + ' of ' + r.c.of + '" against ' + r.n + ' works · hang lit ' + r.hangOn + ' · all lit ' + r.allOn);
    check(r.cards === 48 && r.inSalon === 48, 'the full wall opens on the first 48 of the rhythm order', r.inSalon + ' of ' + r.cards + ' tiles are salonOrder\'s first 48 (sort box "' + r.sort + '")');
    check(r.more === 'hang 48 more', 'the pager offers the next 48', '"' + r.more + '"');
    say('info', 'the hash after turning the hang off is "' + r.hash + '": the hang is not part of the permalink, so a reload lands on today\'s hang again');
  });

  // ── D. marks and status ──
  await section('mark and status chips', async () => {
    const total = await x('__cw.all.length');
    const sums = {};
    for (const k of ['floored', 'loved', 'liked', 'unmarked']) {
      await hit('__cw.mark(' + J(k) + ')', 'the ' + k + ' chip');
      const r = await agree({ marks: [k] }, 'the "' + k + '" chip shows exactly its tier');
      sums[k] = r.exp;
      const h = await hash(); check(h.indexOf('mk=' + k) >= 0, 'the "' + k + '" chip is written into the URL', h);
      await hit('__cw.mark(' + J(k) + ')', 'the ' + k + ' chip again');
      const c = await x('__cw.count().of'); check(c === total, 'pressing "' + k + '" again lets go of it', c + ' of ' + total);
    }
    const s = Object.values(sums).reduce((a, b) => a + b, 0);
    check(s === total, 'the four tiers add up to the wall, as the code\'s note promises', Object.entries(sums).map(([k, v]) => k + ' ' + v).join(' + ') + ' = ' + s + ' of ' + total);
    for (const k of ['sure', 'unsure', 'wish']) {
      await hit('__cw.status(' + J(k) + ')', 'the ' + k + ' chip');
      await agree({ status: [k] }, 'the "' + ({ sure: 'seen', unsure: 'unsure', wish: 'not seen' })[k] + '" chip shows exactly its status');
      await hit('__cw.status(' + J(k) + ')', 'the ' + k + ' chip again');
    }
    const ov = await ev(() => { const a = __cw.all; const sure = a.filter(w => w.seenConfidence === 'sure').length, uns = a.filter(w => w.seenConfidence != null && w.seenConfidence !== 'sure').length; const wish = a.filter(w => w.wish || (w.seenConfidence === 'unsure' && (softMark(w) || isFloored(w)))).length; const none = a.filter(w => w.seenConfidence == null && !w.wish).length; const unseenNotChip = a.filter(w => isUnseen(w) && !(w.wish || (w.seenConfidence === 'unsure' && (softMark(w) || isFloored(w))))).length; const conf = {}; a.forEach(w => { const k = String(w.seenConfidence); conf[k] = (conf[k] || 0) + 1; }); return { sure, uns, wish, none, unseenNotChip, conf }; });
    say('info', 'status chips overlap by design: seen ' + ov.sure + ' + unsure ' + ov.uns + ' + not seen ' + ov.wish + ' vs ' + total + ' works · seenConfidence values ' + JSON.stringify(ov.conf) + ' · ' + ov.none + ' works answer none of the three · ' + ov.unseenNotChip + ' unsure sightings count as "still to see" elsewhere (isUnseen) but sit outside the "not seen" chip because they carry no mark');
    // combining: AND across the rows, OR inside one
    await hit("__cw.mark('floored')", 'peaked'); await hit("__cw.status('wish')", 'not seen');
    await agree({ marks: ['floored'], status: ['wish'] }, 'peaked × not seen gives the intersection');
    await hit("__cw.mark('loved')", 'loved');
    await agree({ marks: ['floored', 'loved'], status: ['wish'] }, 'adding loved widens the mark row (OR) inside the same status');
    await shot('04-marks');
    await hit('__cw.allBtn()', 'the "all" chip');
    const r = await ev(() => ({ c: __cw.count(), on: [...document.querySelectorAll('.cv-filters > button[data-on=true]')].map(b => __cw.t(b) || b.title), hash: decodeURIComponent(location.hash) }));
    check(r.c.of === total && r.on.length === 1 && r.on[0] === 'all', '"all" clears both rows', '"' + r.c.vis + ' of ' + r.c.of + '" · lit: ' + r.on.join(', ') + ' · hash ' + r.hash);
  });

  // ── E. styles, and the counts on the other rows following them ──
  await section('style chips and the counts that follow', async () => {
    const cmp = async (s, what) => {
      const r = await ev((s) => {
        const out = [];
        const sOf = (extra) => Object.assign({}, s, extra);
        for (const c of __cw.styleChips()) { const n = __cw.expect(sOf({ sel: [c.label] })).length; if (n !== c.n) out.push('style ' + c.label + ' ' + c.n + '≠' + n); }
        for (const c of __cw.mediaChips()) { const k = MEDIA.find(m => m[1] === c.label); const n = k ? __cw.expect(sOf({ media: [k[0]] })).length : -1; if (n !== c.n) out.push('medium ' + c.label + ' ' + c.n + '≠' + n); }
        for (const c of __cw.qualChips()) { const k = QUALITY.find(q => q[1] === c.label); const n = __cw.expect(sOf({ qual: [k[0]] })).length; if (n !== c.n) out.push('quality ' + c.label + ' ' + c.n + '≠' + n); }
        const yr = __cw.yr(), yn = __cw.expect(s).length;
        if (yr.n !== yn) out.push('year readout ' + yr.n + '≠' + yn);
        return { bad: out, chips: __cw.styleChips().length + __cw.mediaChips().length + __cw.qualChips().length };
      }, s);
      const kinds = {}; for (const b of r.bad) { const k = b.split(' ')[0] + (b.startsWith('year') ? ' readout' : ''); kinds[k] = (kinds[k] || 0) + 1; }
      check(r.bad.length === 0, what, r.chips + ' chip numbers and the year readout against a recount' + (r.bad.length ? ': ' + r.bad.length + ' wrong (' + Object.entries(kinds).map(([k, v]) => v + ' ' + k).join(', ') + ') — ' + r.bad.filter(b => b.startsWith('year')).concat(r.bad.filter(b => b.startsWith('medium')).slice(0, 2), r.bad.filter(b => b.startsWith('quality')).slice(0, 2), r.bad.filter(b => b.startsWith('style')).slice(0, 3)).join(' · ') : ': all agree'));
      return r;
    };
    await cmp({}, 'on the full wall every chip number is what pressing it would leave');
    const top = await ev(() => __cw.styleChips().slice(0, 2).map(c => ({ label: c.label, n: c.n, slug: movSlug(c.label) })));
    await hit('__cw.chip("style", ' + J(top[0].label) + ').b', 'the ' + top[0].label + ' chip');
    let r = await st();
    const note = await x("__cw.t(document.querySelector('.cv-styles-note'))");
    check(r.hash.indexOf('#/wall/' + top[0].slug) === 0 && r.c.of === top[0].n, 'a style chip opens #/wall/<style> and leaves the number it printed', top[0].label + ' printed ' + top[0].n + ' → "' + r.c.vis + ' of ' + r.c.of + '" · ' + r.hash);
    check(note.indexOf(String(r.c.of)) === 0, 'the note under the styles agrees', '"' + note + '"');
    await agree({ sel: [top[0].label] }, 'the tiles are all by artists in that style');
    await cmp({ sel: [top[0].label] }, 'with one style on, medium, quality and year numbers follow it');
    await hit('__cw.chip("style", ' + J(top[1].label) + ').b', 'the ' + top[1].label + ' chip');
    r = await st();
    check(r.hash.indexOf('#/wall/' + top[0].slug + '+' + top[1].slug) === 0, 'a second style joins the path', r.hash);
    await agree({ sel: [top[0].label, top[1].label] }, 'two styles widen (OR)');
    await hit("__cw.mark('floored')", 'peaked');
    await cmp({ sel: [top[0].label, top[1].label], marks: ['floored'] }, 'with peaked on as well, every chip number follows');
    await hit('__cw.tourBtn()', 'the tour chip');
    await agree({ sel: [top[0].label, top[1].label], marks: ['floored'], tour: true }, 'adding ⤢ tour narrows to works with a study tour');
    await cmp({ sel: [top[0].label, top[1].label], marks: ['floored'], tour: true }, 'with ⤢ tour on, every chip number follows');
    await shot('05-styles-tour');
    // the tour chip on its own, against the lazy tour file
    await hit('__cw.allBtn()', 'all'); await hit("document.querySelector('.cv-styles:not(.cv-objrow) .cv-styles-clear')", 'the styles ✕ clear');
    r = await st();
    await agree({ tour: true }, 'the ⤢ tour chip alone shows every work with a tour');
    check(r.hash.indexOf('#/wall/') !== 0, 'the styles "✕ clear" leaves the style path', r.hash);
    await cmp({ tour: true }, 'with only ⤢ tour on, every chip number follows');
    await hit('__cw.tourBtn()', 'the tour chip again');
    const total = await x('__cw.all.length'); const c = await x('__cw.count().of');
    check(c === total, 'with every chip let go the whole collection is back', c + ' of ' + total);
    // the +N more fold
    const moreTxt = await x("__cw.t(document.querySelector('.cv-styles-more'))");
    await hit("document.querySelector('.cv-styles-more')", 'the "+ N more" chip', 1200);
    const ext = await ev(() => ({ n: document.querySelectorAll('.cv-styles-ext button').length, all: movIndex().length, txt: __cw.t(document.querySelector('.cv-styles-more')) }));
    check(+moreTxt.replace(/[^0-9]/g, '') === ext.n && ext.n === ext.all - 12 && ext.txt === 'fewer', '"+ N more" opens exactly the rest of the styles', '"' + moreTxt + '" → ' + ext.n + ' more chips (' + ext.all + ' styles in all) · button now "' + ext.txt + '"');
    await cmp({}, 'the opened styles count right too');
    await hit("document.querySelector('.cv-styles-more')", 'the "fewer" chip', 1400);
    const shut = await x("document.querySelectorAll('.cv-styles-ext button').length");
    check(shut === 0, '"fewer" folds them away again', shut + ' extra chips left in the page');
  });

  // ── F. medium and quality ──
  await section('medium and quality chips', async () => {
    const meds = await ev(() => __cw.mediaChips().map(c => c.label));
    for (const m of meds) {
      const k = await ev((l) => MEDIA.find(x => x[1] === l)[0], m);
      await hit('__cw.chip("media", ' + J(m) + ').b', 'the ' + m + ' chip');
      await agree({ media: [k] }, 'the "' + m + '" chip shows that medium');
      await hit('__cw.chip("media", ' + J(m) + ').b', 'the ' + m + ' chip again');
    }
    await hit('__cw.chip("media", "paintings").b', 'paintings');
    await hit('__cw.chip("qual", "500MP+").b', '500MP+');
    await agree({ media: ['painting'], qual: ['q500'] }, 'paintings × 500MP+ gives the intersection');
    await hit('__cw.chip("qual", "tiled · IIIF").b', 'tiled · IIIF');
    await agree({ media: ['painting'], qual: ['q500', 'iiif'] }, 'adding "tiled · IIIF" widens the quality row (OR)');
    const h = await hash(); check(/md=painting/.test(h) && /ql=q500\+iiif/.test(h), 'medium and quality are written into the URL', h);
    const tip = await ev(() => { const l = [...document.querySelectorAll('.cv-styles-lbl')].find(e => __cw.t(e) === 'quality'); return { tip: l ? l.title : '', chips: QUALITY.map(q => q[1]).join(' ') }; });
    check(!/gigapixel|ultra|plate below/.test(tip.tip), 'the "quality" label\'s tooltip names the chips it sits beside', 'tooltip "' + tip.tip + '" · chips: ' + tip.chips);
    for (const lbl of ['.cv-objrow .cv-styles-clear', '.cv-styles:not(.cv-objrow) .cv-styles-clear']) await hit('document.querySelector(' + J(lbl) + ')', 'a ✕ clear');
    const total = await x('__cw.all.length'); const c = await x('__cw.count().of');
    check(c === total, 'the two ✕ clear buttons give the whole collection back', c + ' of ' + total);
  });

  // ── G. arrangement ──
  await section('sort, reshuffle, colour', async () => {
    const opts = await ev(() => [...document.querySelector('.cv-filters select').options].map(o => o.value + '=' + o.text).join(' · '));
    say('info', 'the sort box offers ' + opts);
    // page down once, so the "sort keeps how far you loaded" rule can be seen
    await hit('__cw.more()', 'the pager', 1500);
    const before = await x('__cw.cards().length');
    await x("document.querySelector('.cv-filters select').focus()"); await key('ArrowDown', 'ArrowDown', 40); await settle(1500);
    let v = await x("document.querySelector('.cv-filters select').value");
    if (v === 'hang') { say('info', '(ArrowDown on the focused sort box did not change it here; the change is dispatched instead)'); await x("(() => { const s = document.querySelector('.cv-filters select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'affinity'); s.dispatchEvent(new Event('change', { bubbles: true })); })()"); await settle(1500); v = await x("document.querySelector('.cv-filters select').value"); }
    const a = await ev(() => { const ord = affinityOrder(__cw.all); const ids = __cw.ids(); const s = new Set(ord.slice(0, ids.length).map(w => w.id)); const aff = window.CANVAS_AFFINITY || []; const firstArtists = [...new Set(ord.slice(0, 48).map(w => w.artistId))].slice(0, 4); return { cards: ids.length, inOrd: ids.filter(i => s.has(i)).length, firstArtists, declared: firstArtists.filter(id => aff.includes(id)).length, aff0: aff[0], hash: decodeURIComponent(location.hash) }; });
    check(v === 'affinity' && a.inOrd === a.cards, '"affinity" hangs the affinity order', a.inOrd + ' of ' + a.cards + ' tiles in affinityOrder\'s first ' + a.cards + ' · ' + a.hash);
    check(a.cards === before, 'changing the sort keeps how far the wall was paged', before + ' tiles before, ' + a.cards + ' after (Fuad 2026-09-14)');
    say('info', 'affinity opens on artists ' + a.firstArtists.join(', ') + ' (' + a.declared + ' of them declared affinities; the declared list starts with ' + a.aff0 + ')');
    await x("document.querySelector('.cv-filters select').focus()"); await key('ArrowUp', 'ArrowUp', 38); await settle(1500);
    v = await x("document.querySelector('.cv-filters select').value");
    if (v !== 'hang') { await x("(() => { const s = document.querySelector('.cv-filters select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, 'hang'); s.dispatchEvent(new Event('change', { bubbles: true })); })()"); await settle(1500); }
    await x('document.activeElement && document.activeElement.blur()');
    // ↻
    const s0 = await x('__cw.ids()'); const __TOTAL__ = await x('__cw.all.length');
    await hit("document.querySelector('.cv-reshuffle')", 'the ↻ reshuffle', 1500);
    const rs = await ev((s0) => { const ord = salonOrder(__cw.all, 1); const ids = __cw.ids(); const s = new Set(ord.slice(0, ids.length).map(w => w.id)); const was = new Set(s0); return { cards: ids.length, inOrd: ids.filter(i => s.has(i)).length, changed: ids.filter(i => !was.has(i)).length, c: __cw.count(), hash: decodeURIComponent(location.hash) }; }, s0);
    check(/sh=1/.test(rs.hash) && rs.inOrd === rs.cards && rs.changed > 0 && rs.c.of === __TOTAL__, '↻ re-casts the hang with a new seed and keeps the same works', rs.hash + ' · ' + rs.changed + ' of ' + rs.cards + ' tiles changed · all in salonOrder(seed 1) · "' + rs.c.vis + ' of ' + rs.c.of + '"');
    // colour
    if (PHONE) {
      const pc = await ev(() => ({ dots: [...document.querySelectorAll('.cv-pick-dot')].filter(e => e.getBoundingClientRect().width > 0).length, custom: !!document.querySelector('.cv-pick-custom input') && document.querySelector('.cv-pick-custom input').getBoundingClientRect().width > 0 }));
      say('info', 'a phone shows ' + pc.dots + ' preset colour dots and ' + (pc.custom ? 'the' : 'no') + ' custom colour well (Fuad 2026-09-28: phones keep only the custom well); the native picker is not driven here');
      return;
    }
    await hit("document.querySelector('.cv-pick-dot[title=\"sort toward red\"]')", 'the red dot', 1600);
    const col = await ev(() => {
      const t = [0xb2, 0x3b, 0x2e]; const P = window.CANVAS_PALETTE || {};
      const d = (w) => { const p = P[w.id]; if (!p || !p.length) return 1e9; let b = 1e9; for (const h of p) { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); if (!m) continue; const c = [1, 2, 3].map(i => parseInt(m[i], 16)); const q = (c[0] - t[0]) ** 2 + (c[1] - t[1]) ** 2 + (c[2] - t[2]) ** 2; if (q < b) b = q; } return b; };
      const ids = new Set(__cw.ids()); const on = __cw.all.filter(w => ids.has(w.id)).map(d), off = __cw.all.filter(w => !ids.has(w.id)).map(d);
      return { cards: ids.size, worst: Math.max(...on), bestOff: Math.min(...off), sel: document.querySelector('.cv-filters select').value, lit: !!document.querySelector('.cv-pick-dot[data-on=true]'), off: !!document.querySelector('.cv-pick-off'), hash: decodeURIComponent(location.hash) };
    });
    check(col.worst <= col.bestOff && col.sel === 'colour' && col.lit, 'a colour dot hangs the works nearest that colour', 'farthest tile on the wall ' + col.worst + ' · nearest left off ' + col.bestOff + ' (squared RGB distance to the nearest swatch) · box reads "' + col.sel + '" · dot lit ' + col.lit + ' · ' + col.hash);
    await shot('06-colour');
    await hit("document.querySelector('.cv-pick-off')", 'the colour ✕', 1500);
    const off = await ev(() => ({ sel: document.querySelector('.cv-filters select').value, lit: !!document.querySelector('.cv-pick-dot[data-on=true]'), hash: decodeURIComponent(location.hash) }));
    check(off.sel === 'hang' && !off.lit && !/sort=colour/.test(off.hash), 'the colour ✕ goes back to rhythm', 'box "' + off.sel + '" · ' + off.hash);
  });

  // ── H. paging ──
  await section('paging and the stable wall', async () => {
    await load(''); await hit('__cw.hangBtn()', 'the today\'s-wall chip');
    // let the first 48 images land before taking the baseline, so a tile settling as its own picture
    // arrives is not blamed on the pager (measured separately below)
    const posA = await ev(() => { const o = {}; for (const a of __cw.cards()) { const b = a.getBoundingClientRect(); o[__cw.idOf(a)] = Math.round(b.top + scrollY); } return o; });
    await x('scrollTo(0, document.documentElement.scrollHeight)'); await settle(6000);
    const drift = await ev((posA) => { let n = 0, mx = 0; for (const a of __cw.cards()) { const b = a.getBoundingClientRect(); const d = Math.abs(Math.round(b.top + scrollY) - posA[__cw.idOf(a)]); if (d > 2) { n++; mx = Math.max(mx, d); } } return { n, mx }; }, posA);
    say('info', 'with nothing pressed, ' + drift.n + ' of the first 48 tiles shifted (up to ' + drift.mx + 'px) while their images landed');
    const pos0 = await ev(() => { const o = {}; for (const a of __cw.cards()) { const b = a.getBoundingClientRect(); o[__cw.idOf(a)] = [Math.round(b.left), Math.round(b.top + scrollY)]; } return o; });
    const first = Object.keys(pos0);
    await hit('__cw.more()', 'the pager', 1800);
    const p = await ev((pos0) => { const ord = salonOrder(__cw.all, 0); const ids = __cw.ids(); const exp = new Set(ord.slice(0, 96).map(w => w.id)); let moved = 0, gone = 0; const cur = {}; for (const a of __cw.cards()) { const b = a.getBoundingClientRect(); cur[__cw.idOf(a)] = [Math.round(b.left), Math.round(b.top + scrollY)]; } for (const id in pos0) { if (!cur[id]) gone++; else if (Math.abs(cur[id][0] - pos0[id][0]) > 2 || Math.abs(cur[id][1] - pos0[id][1]) > 2) moved++; } return { cards: ids.length, uniq: new Set(ids).size, inExp: ids.filter(i => exp.has(i)).length, moved, gone, c: __cw.count(), more: __cw.more() ? __cw.t(__cw.more()) : null }; }, pos0);
    check(p.cards === 96 && p.uniq === 96 && p.inExp === 96 && p.c.vis === 96, '"hang 48 more" adds the next 48 of the order', p.cards + ' tiles, ' + p.uniq + ' distinct, ' + p.inExp + ' in the first 96 of the order · count line "' + p.c.vis + ' of ' + p.c.of + '" · pager now "' + p.more + '"');
    check(p.moved === 0 && p.gone === 0, 'the tiles already hung stay where they were', p.moved + ' of ' + first.length + ' moved, ' + p.gone + ' gone (Fuad 2026-09-28: populate at the bottom, shuffle nothing)');
    // later images arrive as you scroll down
    await x('scrollTo(0, document.documentElement.scrollHeight)'); await settle(400);
    await x('scrollTo(0, document.documentElement.scrollHeight - innerHeight * 1.6)'); await settle(4500);
    const im = await ev(() => { let v = 0, l = 0; for (const i of document.querySelectorAll('.cv-wall .cv-card img')) { const b = i.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight) { v++; if (i.complete && i.naturalWidth > 0) l++; } } return { v, l }; });
    check(im.v === 0 || im.l === im.v, 'scrolled down, the later tiles\' images arrive', im.l + ' of ' + im.v + ' on screen loaded after 4.5 s');
    await shot('07-paged');
    // a filter resets the paging; the year bar does not (Fuad 2026-09-14)
    await hit("__cw.mark('liked')", 'liked');
    const af = await x('__cw.cards().length'); check(af === 48, 'a new filter starts the paging over', af + ' tiles');
    await hit('__cw.more()', 'the pager', 1500);
    // run a small set to its end
    await hit("__cw.mark('liked')", 'liked'); await hit("__cw.mark('floored')", 'peaked');
    let presses = 0; while (presses < 12 && await x('!!__cw.more()')) { await hit('__cw.more()', 'the pager', 1300); presses++; }
    const end = await ev(() => { const exp = __cw.expect({ marks: ['floored'] }); const ids = __cw.ids(); const s = new Set(ids); return { exp: exp.length, cards: ids.length, uniq: s.size, missing: exp.filter(w => !s.has(w.id)).length, c: __cw.count(), more: !!__cw.more() }; });
    check(end.cards === end.exp && end.uniq === end.cards && end.missing === 0 && !end.more, 'paging to the end of "peaked" hangs every one of them once and the pager goes', presses + ' presses · ' + end.cards + ' tiles, ' + end.uniq + ' distinct, ' + end.missing + ' missing of ' + end.exp + ' · "' + end.c.vis + ' of ' + end.c.of + '" · pager ' + (end.more ? 'still there' : 'gone'));
  });

  // ── I. the year range ──
  await section('year range', async () => {
    await load(''); await hit('__cw.hangBtn()', 'the today\'s-wall chip');
    await x("document.querySelector('.cv-yr').scrollIntoView({ block: 'center' })"); await settle(500);
    const geo = () => ev(() => { const t = document.querySelector('.cv-yr-track').getBoundingClientRect(); const h = [...document.querySelectorAll('.cv-yr-h')].map(e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, now: +e.getAttribute('aria-valuenow'), txt: e.getAttribute('aria-valuetext') }; }); return { l: t.left, w: t.width, y: t.top + t.height / 2, lo: h[0], hi: h[1] }; });
    const stopX = (g, y) => g.l + g.w * ev2pos(y);
    const STOPS = await x('YEAR_STOPS');
    const ev2pos = (y) => STOPS.indexOf(y) / (STOPS.length - 1);
    // histogram against a recount
    const hs = await ev(() => { const S = YEAR_STOPS; const bins = new Array(S.length - 1).fill(0); for (const w of __cw.all) { if (typeof w.year !== 'number') continue; let i = 0; while (i < S.length - 2 && S[i + 1] <= w.year) i++; bins[i]++; } const peak = Math.max(1, ...bins); const want = bins.map(c => c ? Math.max(14, Math.round(c / peak * 100)) : 0); const got = [...document.querySelectorAll('.cv-yr-hist span')].map(s => parseInt(s.style.height, 10)); const bad = want.map((v, i) => v === got[i] ? null : S[i] + '–' + S[i + 1] + ' ' + got[i] + '%≠' + v + '%').filter(Boolean); const ticks = [...document.querySelectorAll('.cv-yr-ticks span')].map(e => ({ s: __cw.t(e), b: e.getBoundingClientRect() })); let over = 0; for (let i = 1; i < ticks.length; i++) if (ticks[i].b.left < ticks[i - 1].b.right - 1) over++; const undated = __cw.all.filter(w => typeof w.year !== 'number').length; return { n: got.length, bad, ticks: ticks.map(t => t.s).join(' '), over, undated, peakAt: S[bins.indexOf(peak)] }; });
    check(hs.bad.length === 0 && hs.n === STOPS.length - 1, 'the histogram behind the bar is the collection\'s own shape', hs.n + ' bins against a recount of the dated works, peak at ' + hs.peakAt + (hs.bad.length ? ' · wrong: ' + hs.bad.slice(0, 4).join(' · ') : ' · all agree') + ' · ' + hs.undated + ' undated works have no bin');
    check(hs.over === 0, 'the year labels under the bar do not run into each other', '"' + hs.ticks + '" · ' + hs.over + ' collisions');
    let g = await geo();
    say('info', 'the track is ' + Math.round(g.w) + 'px for ' + (STOPS.length - 1) + ' steps (' + (g.w / (STOPS.length - 1)).toFixed(1) + 'px a step)');
    const total = await x('__cw.all.length');
    // drag the low handle to 1850, looking before the release
    const mid = await drag(Math.round(g.lo.x), Math.round(g.lo.y), Math.round(stopX(g, 1850)), Math.round(g.lo.y), () => ev(() => ({ yr: __cw.yr(), c: __cw.count() })));
    await settle(1500);
    let r = await ev(() => ({ yr: __cw.yr(), c: __cw.count(), hash: decodeURIComponent(location.hash), lo: +document.querySelectorAll('.cv-yr-h')[0].getAttribute('aria-valuenow') }));
    const e1 = await x('__cw.expect({ span: [1850, 2030] }).length');
    check(mid && mid.yr.n === e1 && mid.c.of === total, 'while the handle is held the readout already counts, and the wall waits', 'mid-drag readout "' + (mid && mid.yr.text) + '" (recount ' + e1 + ') · wall still "' + (mid && mid.c.of) + '" (Fuad 2026-09-10 commit on release · 2026-09-14 live count)');
    check(r.lo === 1850 && r.c.of === e1 && r.yr.n === e1 && /er=1850-2030/.test(r.hash), (PHONE ? 'a finger' : 'the mouse') + ' drags the low handle to 1850 and the wall follows on release', 'readout "' + r.yr.text + '" · count line ' + r.c.of + ' · recount ' + e1 + ' (undated works out) · ' + r.hash);
    // the high handle down to 1900
    g = await geo();
    await drag(Math.round(g.hi.x), Math.round(g.hi.y), Math.round(stopX(g, 1900)), Math.round(g.hi.y)); await settle(1500);
    await agree({ span: [1850, 1900] }, 'dragging the high handle to 1900 gives 1850–1900');
    // the band slides as one
    g = await geo();
    const bx = Math.round(stopX(g, 1875)); const step = g.w / (STOPS.length - 1);
    await drag(bx, Math.round(g.y), Math.round(bx + 2 * step), Math.round(g.y)); await settle(1500);
    g = await geo(); check(g.lo.now === 1860 && g.hi.now === 1910, 'dragging between the handles moves the whole range', 'from 1850–1900, two steps right → ' + g.lo.txt + '–' + g.hi.txt + ' (Fuad 2026-09-14)');
    await agree({ span: [g.lo.now, g.hi.now] }, 'the moved range filters the wall');
    // the low handle dragged past the high one parks on it
    await drag(Math.round(g.lo.x), Math.round(g.lo.y), Math.round(stopX(g, 1950)), Math.round(g.lo.y)); await settle(1500);
    g = await geo(); check(g.lo.now <= g.hi.now && g.lo.now === 1910, 'the low handle cannot pass the high one', 'pushed to 1950 → ' + g.lo.txt + '–' + g.hi.txt + ' (they clamp, Fuad 2026-09-08 note)');
    await agree({ span: [g.lo.now, g.hi.now] }, 'a one-stop span still filters');
    // the high handle off the end of the rail clamps to "now"
    await drag(Math.round(g.hi.x), Math.round(g.hi.y), Math.round(g.l + g.w + 60), Math.round(g.hi.y)); await settle(1500);
    g = await geo(); check(g.hi.txt === 'now', 'dragging off the right end parks the handle on "now"', g.lo.txt + '–' + g.hi.txt);
    // keyboard
    await x("document.querySelectorAll('.cv-yr-h')[0].focus()"); await key('ArrowLeft', 'ArrowLeft', 37); await settle(1200);
    g = await geo(); r = await st();
    check(g.lo.now === 1905 && /er=1905-2030/.test(r.hash) && r.c.of === await x('__cw.expect({ span: [1905, 2030] }).length'), 'ArrowLeft on the focused low handle steps one stop and commits', g.lo.txt + '–' + g.hi.txt + ' · ' + r.hash + ' · "' + r.c.of + '"');
    await key('Home', 'Home', 36); await settle(1200); g = await geo(); r = await st();
    check(g.lo.txt === 'earliest' && !/er=/.test(r.hash) && r.c.of === total && r.yr.text.indexOf('all years') === 0, 'Home runs the low end to "earliest", which is all years again', g.lo.txt + '–' + g.hi.txt + ' · readout "' + r.yr.text + '" · ' + r.hash);
    await key('PageUp', 'PageUp', 33); await settle(1200); g = await geo();
    check(g.lo.now === STOPS[8], 'PageUp moves eight stops', 'earliest → ' + g.lo.txt);
    await key('Escape', 'Escape', 27); await settle(1200); r = await st();
    check(r.c.of === total && r.yr.text.indexOf('all years') === 0, 'Escape on a handle clears the span', 'readout "' + r.yr.text + '" · "' + r.c.of + '"');
    const fv = await ev(() => { const h = document.querySelectorAll('.cv-yr-h')[0]; return { fv: h.matches(':focus-visible'), ring: getComputedStyle(h, '::after').boxShadow }; });
    say('info', 'a keyboard-focused handle draws ' + (fv.ring !== 'none' ? 'a ring (' + fv.ring.slice(0, 50) + ')' : 'NO ring') + ' · :focus-visible ' + fv.fv);
    await x('document.activeElement.blur()');
    // a press on the bare rail moves the nearer end (no span: the side the press is on)
    g = await geo();
    if (PHONE) await tap(Math.round(stopX(g, 1900)), Math.round(g.y)); else await click(Math.round(stopX(g, 1900)), Math.round(g.y));
    await settle(1500); g = await geo(); r = await st();
    check(g.hi.now === 1900 && g.lo.txt === 'earliest' && r.c.of === await x('__cw.expect({ span: [-9999, 1900] }).length'), (PHONE ? 'a tap' : 'a click') + ' on the bare rail at 1900 sets that end', g.lo.txt + '–' + g.hi.txt + ' · "' + r.c.of + '" · ' + r.hash);
    // the year bar keeps the paging (Fuad 2026-09-14)
    await hit('__cw.more()', 'the pager', 1500);
    g = await geo(); await drag(Math.round(g.hi.x), Math.round(g.hi.y), Math.round(stopX(g, 1950)), Math.round(g.hi.y)); await settle(1500);
    const kept = await x('__cw.cards().length');
    check(kept === 96, 'moving the year bar keeps how far the wall was paged', kept + ' tiles after paging to 96 and widening to 1950');
    await shot('08-years');
  });

  // ── J. the URL ──
  await section('the URL: reload, Back, deep links', async () => {
    const movs = await ev(() => movIndex().slice(0, 3).map(m => ({ label: m.label, slug: m.slug })));
    await load('wall/' + movs[0].slug + '+' + movs[1].slug);
    let r = await ev((L) => ({ on: __cw.styleChips().filter(c => c.on).map(c => c.label), hang: __cw.hangBtn().dataset.on, c: __cw.count() }), null);
    check(r.on.length === 2 && r.on.includes(movs[0].label) && r.on.includes(movs[1].label) && r.hang === 'false', 'a cold #/wall/<a>+<b> opens with both styles lit and the hang off', 'lit: ' + r.on.join(', ') + ' · hang ' + r.hang);
    await agree({ sel: [movs[0].label, movs[1].label] }, 'and it shows the two styles');
    // design a wall with real presses, then reload it
    await hit("__cw.mark('floored')", 'peaked'); await hit("__cw.chip('media', 'paintings').b", 'paintings');
    await x("document.querySelectorAll('.cv-yr-h')[0].focus()"); for (let i = 0; i < 4; i++) await key('PageUp', 'PageUp', 33); await settle(1200); await x('document.activeElement.blur()');
    const before = await st();
    const span = await ev(() => [...document.querySelectorAll('.cv-yr-h')].map(e => +e.getAttribute('aria-valuenow')));
    const want = { sel: [movs[0].label, movs[1].label], marks: ['floored'], media: ['painting'], span };
    await agree(want, 'styles × peaked × paintings × years compose');
    await cdp.send('Page.reload', { ignoreCache: true }); await cdp.waitFor("document.querySelectorAll('.cv-wall .cv-card').length > 0", 90000); await settle(3000); await ev(boot);
    const after = await st();
    check(after.hash === before.hash && after.c.of === before.c.of && after.yr.text === before.yr.text, 'a reload brings the same wall back', before.hash + ' "' + before.c.of + '" → ' + after.hash + ' "' + after.c.of + '" · readout "' + after.yr.text + '"');
    // a tile, and the ways back
    await x('scrollTo(0,0)'); await settle(300);
    await ev(() => { const a = __cw.cards()[0]; a.setAttribute('data-aud', 'pick'); });
    const ways = [['Escape', async () => { await key('Escape', 'Escape', 27); }], ['the ✕', async () => { await hit("document.querySelector('.cv-r-close')", 'the reader ✕', 1200); }], ['Back', async () => { await x('history.back()'); }]];
    for (const [name, how] of ways) {
      await hit("document.querySelector('[data-aud=pick]') || __cw.cards()[0]", 'a tile', 1800);
      const open = await hash();
      await how(); await settle(1600);
      const b = await st();
      check(b.hash === before.hash && b.c.of === before.c.of, name + ' from a work opened off a designed wall returns to that wall', 'opened ' + open + ' · after ' + name + ': ' + b.hash + ' "' + (b.c && b.c.vis) + ' of ' + (b.c && b.c.of) + '" (left ' + before.hash + ' "' + before.c.of + '")');
      if (b.hash !== before.hash) { await load(before.hash.replace(/^#\//, '')); await ev(() => { const a = __cw.cards()[0]; a.setAttribute('data-aud', 'pick'); }); }
    }
    // the nav's own "The Wall" while a designed wall is up
    await load(before.hash.replace(/^#\//, ''));
    await hit("document.querySelector('.cv-nav a[href=\"#/\"]')", 'the nav\'s "The Wall"', 1500);
    const n = await ev(() => ({ hash: decodeURIComponent(location.hash), c: __cw.count(), on: [...document.querySelectorAll('.cv-filters > button[data-on=true], .cv-styles button[data-on=true], .cv-objrow button[data-on=true]')].map(b => __cw.t(b)), yr: __cw.yr().text, hang: __cw.hangBtn().dataset.on }));
    const total = await x('__cw.all.length');
    const hung = await x('homeHang(__cw.all).length');
    // 2026-12-17: "The Wall" means the plain wall — what a reload of #/ shows: today's hang, nothing
    // else lit, the readout at all years. (It used to leave the designed wall's filters up under #/.)
    const plain = (n) => n.hash === '#/' && n.hang === 'true' && n.on.length === 1 && n.c.of === hung && /^all years/.test(n.yr);
    check(plain(n), 'pressing "The Wall" in the nav on a designed wall gives the plain wall a reload of #/ gives', 'hash ' + n.hash + ' · wall "' + n.c.vis + ' of ' + n.c.of + '" (hang ' + hung + ', collection ' + total + ') · lit: ' + n.on.join(', ') + ' · readout "' + n.yr + '" · hang ' + n.hang);
    if (!plain(n)) await shot('09-nav-wall');
    const wallNow = () => ev(() => ({ hash: decodeURIComponent(location.hash), c: __cw.count(), on: [...document.querySelectorAll('.cv-filters > button[data-on=true], .cv-styles button[data-on=true], .cv-objrow button[data-on=true]')].map(b => __cw.t(b)), yr: __cw.yr().text, hang: __cw.hangBtn().dataset.on }));
    // Back onto #/ from a designed wall reached by pressing chips (2026-12-17)
    await load('');
    await hit('__cw.chip("style", ' + J(movs[0].label) + ').b', 'the ' + movs[0].label + ' chip');
    await hit("__cw.mark('floored')", 'peaked');
    const designed = await hash();
    await x('history.back()'); await settle(1800);
    const bk = await wallNow();
    check(plain(bk), 'Back from a designed wall onto #/ gives the plain wall too', 'left ' + designed + ' → ' + bk.hash + ' "' + bk.c.vis + ' of ' + bk.c.of + '" · lit: ' + bk.on.join(', ') + ' · hang ' + bk.hang);
    // a designed wall typed into the address while another one is up shows what it names
    await x('location.hash = ' + J('#/wall/' + movs[2].slug + '?mk=loved')); await settle(1800);
    await agree({ sel: [movs[2].label], marks: ['loved'] }, 'a wall address entered over another designed wall shows what it names');
    // the full wall survives opening and closing a work (the address sync must not undo the hang chip)
    await load(''); await hit('__cw.hangBtn()', 'the today\'s-wall chip');
    await ev(() => __cw.cards()[0].setAttribute('data-aud', 'fw'));
    await hit("document.querySelector('[data-aud=fw]')", 'a tile on the full wall', 1800);
    await key('Escape', 'Escape', 27); await settle(1500);
    const fw = await wallNow();
    check(fw.hang === 'false' && fw.c.of === total, 'closing a work opened off the full wall leaves the full wall', fw.hash + ' "' + fw.c.vis + ' of ' + fw.c.of + '" · hang ' + fw.hang);
    // legacy era link, junk style
    await load('wall?er=e1890');
    r = await ev(() => ({ yr: __cw.yr().text, h: [...document.querySelectorAll('.cv-yr-h')].map(e => e.getAttribute('aria-valuetext')) }));
    check(/1890 – 1899/.test(r.yr), 'an old era link (er=e1890) still opens on the 1890s', 'readout "' + r.yr + '" · handles ' + r.h.join('–'));
    await agree({ span: [1890, 1899] }, 'and filters to them');
    await load('wall/not-a-style');
    r = await ev(() => ({ c: __cw.count(), lit: __cw.styleChips().filter(c => c.on).length, hang: __cw.hangBtn().dataset.on, note: __cw.t(document.querySelector('.cv-styles-unknown')) }));
    check(/not-a-style/.test(r.note), 'a style link that names no style says so rather than pretending', '#/wall/not-a-style → "' + r.c.vis + ' of ' + r.c.of + '", ' + r.lit + ' style lit, hang ' + r.hang + ' · note "' + r.note + '" (2026-12-17)');
    await load('wall/' + movs[0].slug);
    const noNote = await x("!document.querySelector('.cv-styles-unknown')");
    check(noNote, 'a style link that names a real style shows no such note', '#/wall/' + movs[0].slug);
  });

  // ── K. the shell ──
  await section('header, nav, skip link, footer', async () => {
    await load('');
    const mus = await ev(() => { const m = (window.CANVAS_MUSEUMS || [])[0]; const w = __cw.all.find(w => w.artistId && w.imgGrid); return { mus: m && m.id, artist: w.artistId, work: w.id }; });
    const routes = [['', 'The Wall'], ['work/' + mus.work, 'The Wall'], ['wall/impressionism', 'The Wall'], ['portrait', 'Portrait'], ['museums', 'Museums'], ['museum/' + mus.mus, 'Museums'], ['artists', 'Artists'], ['artist/' + mus.artist, 'Artists'], ['map', 'Map'], ['work/' + mus.work, 'Map']];
    const res = [];
    for (const [h, want] of routes) {
      await x('location.hash = ' + J('#/' + h)); await settle(h === 'map' || h === 'portrait' ? 3500 : 1600);
      const on = await ev(() => [...document.querySelectorAll('.cv-nav a[data-on=true]')].map(a => __cw.t(a.querySelector('.cv-f-full') || a)));
      res.push({ h: '#/' + h, on, ok: on.length === 1 && on[0] === want });
    }
    const bad = res.filter(r => !r.ok);
    check(bad.length === 0, 'the nav lights exactly the page you are on, on every route', res.length + ' routes' + (bad.length ? ' · wrong: ' + bad.map(r => r.h + ' → ' + (r.on.join('+') || 'nothing')).join(' · ') : ' · all right (a work opened over the wall keeps "The Wall" lit, over the map keeps "Map" lit — Fuad 2026-08-19)'));
    // a work opened cold, closed: where does it land
    await load('work/' + mus.work, '!!document.querySelector(".cv-reader")');
    await key('Escape', 'Escape', 27); await settle(1500);
    say('info', 'a work opened cold from a link and closed lands on "' + await hash() + '"');
    // skip link
    await load('');
    await x('document.activeElement && document.activeElement.blur(); scrollTo(0,0)'); await settle(200);
    await tab();
    const sk = await ev(() => { const e = document.activeElement; const b = e.getBoundingClientRect(); return { cls: e.className, txt: __cw.t(e), vis: b.left >= 0 && b.top >= 0 && b.width > 0 && b.right <= innerWidth }; });
    await shot('10-skip');
    await enter(); await settle(500);
    const sk2 = await ev(() => ({ id: document.activeElement.id, hash: location.hash, nav: !!document.querySelector('.cv-wall .cv-card') }));
    check(sk.cls === 'cv-skip' && sk.vis && sk2.id === 'cv-main' && (sk2.hash === '#/' || sk2.hash === '') && sk2.nav, 'the first Tab shows the skip link and Enter moves into the gallery without leaving the page', 'first Tab → "' + sk.txt + '" (' + (sk.vis ? 'on screen' : 'NOT on screen') + ') · Enter → focus on #' + sk2.id + ', hash "' + sk2.hash + '"');
    await tab();
    const nxt = await ev(() => ({ t: __cw.t(document.activeElement).slice(0, 30), cls: document.activeElement.className, inFilters: !!document.activeElement.closest('.cv-filters, .cv-wall') }));
    say('info', 'the Tab after the skip lands on "' + nxt.t + '" (' + nxt.cls + ')' + (nxt.inFilters ? ', inside the wall' : ', NOT inside the wall'));
    // brand and footer
    const ft = await ev(() => [...document.querySelectorAll('.cv-foot a')].map(a => ({ t: __cw.t(a), href: a.getAttribute('href'), target: a.target, rel: a.rel })));
    const local = ft.filter(f => f.href.startsWith('/'));
    const codes = [];
    for (const f of local) { try { const resp = await fetch('http://127.0.0.1:8765' + f.href); codes.push(f.href + ' ' + resp.status); } catch (e) { codes.push(f.href + ' ERR'); } }
    const ext = ft.filter(f => /^https?:/.test(f.href));
    check(codes.every(c => / 200$/.test(c)) && ext.every(f => f.target === '_blank' && /noopener/.test(f.rel)), 'the footer links resolve, and outside links open safely', codes.join(' · ') + ' · outside: ' + ext.map(f => f.t + ' ' + f.target + ' ' + f.rel).join(', '));
    await hit("__cw.hangBtn()", 'the hang chip'); await hit("document.querySelector('.cv-brand')", 'the Canvas brand', 1500);
    const br = await ev(() => ({ hash: location.hash, hang: __cw.hangBtn().dataset.on, c: __cw.count() }));
    const hung = await x('homeHang(__cw.all).length');
    // 2026-12-17: the brand means the plain wall, even pressed while the address already reads #/
    check(br.hash === '#/' && br.hang === 'true' && br.c.of === hung, 'the brand link from the full wall returns to today\'s wall, as a reload of #/ would', '"' + br.hash + '" · hang ' + br.hang + ' · "' + br.c.vis + ' of ' + br.c.of + '" (hang ' + hung + ')');
    await hit("__cw.hangBtn()", 'the hang chip'); await hit("document.querySelector('.cv-nav a[href=\"#/\"]')", 'the nav\'s "The Wall"', 1500);
    const nw = await ev(() => ({ hash: location.hash, hang: __cw.hangBtn().dataset.on, c: __cw.count() }));
    check(nw.hash === '#/' && nw.hang === 'true' && nw.c.of === hung, '"The Wall" in the nav from the full wall returns to today\'s wall too', '"' + nw.hash + '" · hang ' + nw.hang + ' · "' + nw.c.vis + ' of ' + nw.c.of + '"');
  });

  // ── L. keyboard ──
  await section('keyboard on the wall', async () => {
    await load('');
    await x('document.activeElement && document.activeElement.blur(); scrollTo(0,0)');
    const seen = [];
    for (let i = 0; i < 90; i++) {
      await keyDown('Tab', 'Tab', 9);
      const f = await ev(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e), af = getComputedStyle(e, '::after'); const b = e.getBoundingClientRect(); const look = () => { const c = getComputedStyle(e), f = getComputedStyle(e, '::after'); return [c.outlineStyle + c.outlineWidth + c.outlineColor, c.boxShadow, c.borderColor, c.backgroundColor, c.color, f.boxShadow, f.borderColor].join('|'); }; const tr = e.style.transition; e.style.transition = 'none'; const on = look(); e.blur(); const off = look(); e.focus(); e.style.transition = tr; const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none' || af.boxShadow !== 'none' || on !== off; const card = e.classList.contains('cv-card'); return { k: e.tagName.toLowerCase() + '.' + (String(e.className).split(' ')[0] || ''), t: (__cw.t(e) || e.title || e.getAttribute('aria-label') || '').slice(0, 24), ring, vis: b.width > 0 && b.height > 0, card, fv: e.matches(':focus-visible') }; });
      if (!f) continue; seen.push(f); if (f.card) break;
    }
    const noRing = seen.filter(f => !f.ring && f.vis);
    const hidden = seen.filter(f => !f.vis);
    const reached = seen.some(f => f.card);
    check(reached, 'Tab reaches the first tile', seen.length + ' stops to get there' + (PHONE ? '' : ' (skip link, nav, search, filters, styles, medium, year handles …)'));
    check(noRing.length === 0, 'every stop on the way shows where focus is', noRing.length ? noRing.length + ' without a ring: ' + [...new Set(noRing.map(f => f.k + ' "' + f.t + '"'))].slice(0, 6).join(' · ') : 'all ' + seen.length);
    check(hidden.length === 0, 'Tab never lands on something invisible', hidden.length ? hidden.map(f => f.k + ' "' + f.t + '"').slice(0, 5).join(' · ') : 'none');
    // Enter on a chip and on a tile
    await x("__cw.mark('floored').focus()"); await enter(); await settle(1200);
    const m = await ev(() => ({ on: __cw.mark('floored').dataset.on, c: __cw.count() }));
    check(m.on === 'true' && m.c.of === await x("__cw.expect({ marks: ['floored'] }).length"), 'Enter on a focused chip presses it', 'peaked lit ' + m.on + ' · "' + m.c.of + '"');
    await x('__cw.cards()[0].focus()'); const id = await x('__cw.idOf(document.activeElement)'); await enter(); await settle(1600);
    const h = await hash(); check(h === '#/work/' + id, 'Enter on a focused tile opens it', h);
    await shot('11-keyboard');
  });

  // ── M. layout ──
  await section('layout at ' + W + 'px', async () => {
    await load('');
    const l = await ev((PHONE, W) => {
      // against the DEVICE width, not innerWidth (2026-12-17): on a mobile viewport the layout
      // viewport widens to fit overflowing content, so innerWidth read 346 at 344 and hid 2px
      const side = document.documentElement.scrollWidth - Math.min(innerWidth, W);
      const ctrls = [...document.querySelectorAll('.cv-head a, .cv-head button, .cv-filters button, .cv-filters select, .cv-filters label, .cv-styles button, .cv-objrow button, .cv-yr-h, .cv-more button, .cv-foot a')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(q => q.r.width > 0 && q.r.height > 0 && getComputedStyle(q.e).visibility !== 'hidden');
      const small = {}; ctrls.filter(q => q.r.height < 24 || q.r.width < 24).forEach(q => { const k = q.e.tagName.toLowerCase() + '.' + ((String(q.e.className).split(' ')[0]) || (q.e.parentElement.className || '').split(' ')[0]) + ' ~' + Math.round(q.r.width) + 'x' + Math.round(q.r.height); small[k] = (small[k] || 0) + 1; });
      const clipped = [...document.querySelectorAll('.cv-filters *, .cv-styles *, .cv-card *, .cv-head *')].filter(e => e.children.length === 0 && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map(e => __cw.t(e).slice(0, 30)).filter(Boolean);
      const offRight = ctrls.filter(q => q.r.right > innerWidth + 1 && !q.e.closest('.cv-styles, .cv-objgrp, .cv-nav')).map(q => __cw.t(q.e).slice(0, 20));
      const nav = document.querySelector('.cv-nav'); const navCut = [...nav.querySelectorAll('a')].filter(a => a.getBoundingClientRect().right > nav.getBoundingClientRect().right + 1).map(a => __cw.t(a.querySelector('.cv-f-tiny') && getComputedStyle(a.querySelector('.cv-f-tiny')).display !== 'none' ? a.querySelector('.cv-f-tiny') : a));
      const cols = document.querySelectorAll('.cv-wall .cv-wcol').length;
      const head = document.querySelector('.cv-head').getBoundingClientRect().height;
      const firstCard = Math.round(__cw.cards()[0].getBoundingClientRect().top);
      return { navCut, navSW: nav.scrollWidth, navCW: nav.clientWidth, side, small: Object.entries(small).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => v + '× ' + k), clipped: [...new Set(clipped)].slice(0, 6), offRight, cols, head: Math.round(head), firstCard };
    }, PHONE, W);
    say('info', l.cols + ' columns · header ' + l.head + 'px · the first tile starts ' + l.firstCard + 'px down (viewport ' + H + 'px)');
    check(l.side <= 0, 'no sideways scroll', l.side + 'px');
    check(l.navCut.length === 0, 'every page in the nav is on screen', l.navCut.length ? 'cut off at the right edge: ' + l.navCut.join(', ') + ' (the nav is a ' + l.navCW + 'px rail holding ' + l.navSW + 'px; no cue that it scrolls)' : 'all five');
    check(l.offRight.length === 0, 'no control sits past the right edge (outside the scrolling chip rails)', l.offRight.join(' · ') || 'none');
    if (PHONE) check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ') || 'all 24px or more');
    else say('info', 'controls under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    say('info', 'text cut short inside its box: ' + (l.clipped.join(' · ') || 'none'));
    await shot('12-layout');
    if (PHONE) { await x('scrollTo(0, 0)'); await settle(300); const rails = await ev(() => [...document.querySelectorAll('.cv-styles, .cv-objgrp')].map(e => ({ c: String(e.className).split(' ').slice(0, 2).join('.'), sw: e.scrollWidth, cw: e.clientWidth, ov: getComputedStyle(e).overflowX })).filter(q => q.sw > q.cw + 1)); say('info', 'chip rails that scroll sideways on a phone (Fuad 2026-08-21): ' + rails.map(r => r.c + ' ' + r.cw + '/' + r.sw + 'px ' + r.ov).join(' · ')); }
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
