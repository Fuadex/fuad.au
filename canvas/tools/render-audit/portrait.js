// Rendered audit: Canvas's Portrait (route #/portrait), module by module.
// Usage: node portrait.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Needs: the repo root served on 127.0.0.1:8765 (node rotation/tools/render-audit/serve.js . 8765)
// and a headless Chrome with --remote-debugging-port=9333. Same contract as map.js: every number a
// module prints is recounted from the same globals the page reads, every control is pressed with
// real mouse / touch / key input, every kind of click-through is followed and Back is taken. Lines
// are ok / FINDING / info; it reports and exits 0. Sections run on their own; a slow load is retried.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/portrait';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('../../../rotation/tools/render-audit/cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [];
  let bytes = 0, reqs = 0; const urls = {}, sizes = {};
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer/.test(t)) errors.push(t); }
    if (m.method === 'Network.responseReceived') urls[m.params.requestId] = m.params.response.url;
    if (m.method === 'Network.loadingFinished') { bytes += m.params.encodedDataLength || 0; reqs++; const u = (urls[m.params.requestId] || '').replace(/^.*\//, '').replace(/[?#].*$/, ''); sizes[u] = (sizes[u] || 0) + (m.params.encodedDataLength || 0); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 500) => cdp.sleep(ms);
  const shot = async (name, full) => {
    const p = { format: 'png' };
    if (full) { const h = await x('document.documentElement.scrollHeight'); p.captureBeyondViewport = true; p.clip = { x: 0, y: 0, width: W, height: Math.min(h, 9000), scale: 1 }; }
    const r = await cdp.send('Page.captureScreenshot', p); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64'));
  };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const press = async (px, py) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); };
  const click = async (px, py) => { await mv(px - 80, py - 60); await settle(100); await mv(px - 20, py - 15); await settle(100); await mv(px, py); await settle(180); await press(px, py); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const hit = (p) => PHONE ? tap(p.x, p.y) : click(p.x, p.y);
  const key = async (k, code, vk, shift) => { const mod = shift ? 8 : 0; await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mod }); if (k === 'Enter') await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: '\r', modifiers: mod }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mod }); await cdp.sleep(140); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const J = (v) => JSON.stringify(v);
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

  // the in-page helper: an independent recount of everything Portrait states, from the same globals
  // (WORKS, enrich, isUnseen, isFloored, softMark, movsOf, homeOf, MUS_BY_ID, CANVAS_PALETTE/HUNT/
  // SUBJECTS/AFFINITY), plus DOM readers. The recount is written from the page's sentences, not
  // copied from the component, so where the two disagree it is the sentence that is tested.
  const BOOT = `(() => { const cp = window.__cp = {
    t: (e) => (e ? e.textContent : '').replace(/\\s+/g, ' ').trim(),
    P: () => document.querySelector('.cv-portrait'),
    box: (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: b.width, h: b.height, l: b.left, t: b.top, r: b.right, b: b.bottom }; },
    sec: (label) => [...document.querySelectorAll('.cv-p-sec')].find(s => { const l = s.querySelector('.cv-p-lbl'); return l && cp.t(l).toLowerCase().startsWith(label.toLowerCase()); }),
    to: (e) => { e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: Math.round(b.left + Math.min(b.width / 2, 40)), y: Math.round(b.top + b.height / 2) }; },
    num: (s) => +String(s).replace(/,/g, ''),
    data: () => {
      const works = WORKS.map(enrich), met = works.filter(w => !isUnseen(w)), chase = works.filter(isUnseen);
      const mark = (w) => isFloored(w) || softMark(w), pts = (w) => (isFloored(w) ? 3 : 0) + (softMark(w) ? 1 : 0);
      const loved = met.filter(mark), floored = met.filter(isFloored);
      const mus = new Set(), cc = new Set(); let metNoMus = 0;
      for (const w of met) { let any = false; for (const id of [].concat(w.seenAt || w.at || [])) { const m = MUS_BY_ID[id]; if (m) { any = true; mus.add(m.id); cc.add(m.country); } } if (!any) metNoMus++; }
      // the chase's cities as the MAP resolves them (2026-12-16: one source of truth, wishPlace — the
      // map's own fold of districts and near-duplicates); the raw P131 names are kept to report the gap
      const chaseCity = new Set(), chaseRaw = new Set(); let chaseNoHome = 0; const mc = mapVisitedCities();
      for (const w of chase) { const h = homeOf(w); if (h && h.city) chaseRaw.add(h.city); else chaseNoHome++; const k = wishPlace(w, mc).cKey; if (k) chaseCity.add(k); }
      const tally = (set) => { const o = {}; for (const w of set) { if (isAnonArtist(w.artistId)) continue; const r = o[w.artistId] = o[w.artistId] || { id: w.artistId, n: 0, pts: 0, fl: 0 }; r.n++; r.pts += pts(w); if (isFloored(w)) r.fl++; } return Object.values(o); };
      const metA = tally(met), chaseA = tally(chase);
      const movL = {}, movC = {}; for (const w of loved) for (const m of movsOf(w)) movL[m] = (movL[m] || 0) + 1; for (const w of chase) for (const m of movsOf(w)) movC[m] = (movC[m] || 0) + 1;
      const cent = {}; let noYear = 0; for (const w of works) { if (typeof w.year !== 'number' || !w.year) { noYear++; continue; } const c = Math.floor((w.year - 1) / 100) + 1; const e = cent[c] = cent[c] || { met: 0, chase: 0, lo: Infinity, hi: -Infinity }; e[isUnseen(w) ? 'chase' : 'met']++; e.lo = Math.min(e.lo, w.year); e.hi = Math.max(e.hi, w.year); }
      const PAL = window.CANVAS_PALETTE || {}; const sw = works.filter(w => (PAL[w.id] || [])[0]);
      const HUNT = window.CANVAS_HUNT || {}, SUBJ = window.CANVAS_SUBJECTS || {};
      return { works, met, chase, loved, floored, mus: mus.size, cc: cc.size, metNoMus, chaseCity: chaseCity.size, chaseRaw: chaseRaw.size, chaseNoHome, metA, chaseA, movL, movC, cent, noYear, sw, PAL, HUNT, SUBJ, pts, mark, aff: new Set(window.CANVAS_AFFINITY || []) };
    },
  }; })()`;
  const load = async (hash) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/' + (hash || 'portrait') });
      const ok = await cdp.waitFor("!!document.querySelector('.cv-portrait .cv-p-read')", attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(1800); await x(BOOT); await mv(5, 5); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };
  const back = async () => { await x('history.back()'); const ok = await cdp.waitFor("!!document.querySelector('.cv-portrait .cv-p-read')", 30000); await settle(900); await x(BOOT); return ok; };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  bytes = 0; reqs = 0; const t0 = Date.now(); await load(); const tLoad = Date.now() - t0;
  console.log('== Canvas Portrait at ' + W + 'px');
  { const o = await x("(() => ({ docH: document.documentElement.scrollHeight, nodes: __cp.P().querySelectorAll('*').length, imgs: __cp.P().querySelectorAll('img').length, parts: [...document.querySelectorAll('.cv-p-lbl')].map(e => __cp.t(e)).join(' · ') }))()");
    say('info', 'page up ' + tLoad + ' ms after navigation · ' + reqs + ' requests, ' + Math.round(bytes / 1024) + ' KB over the wire (cache off) · document ' + o.docH + 'px (' + Math.round(o.docH / H * 10) / 10 + ' screens) · ' + o.nodes + ' nodes, ' + o.imgs + ' images · modules: ' + o.parts);
    const big = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([u, n]) => u + ' ' + Math.round(n / 1024) + ' KB');
    // reported, not judged: the bytes are the whole app's (eager data + the three lazy overlays the
    // app fetches on an idle timer), served uncompressed here — production compresses them
    say('info', 'weight: ' + Math.round(bytes / 1024 / 1024 * 10) / 10 + ' MB as served here (uncompressed local server, cache off), none of it Portrait\'s own — Portrait reads only globals already loaded; biggest: ' + big.join(', ') + ' (art_inspect / art-about / museum_highlights are the app\'s idle-time lazy overlays)');
    await shot('01-open'); await shot('00-full', true); }

  // ── B. the opening paragraph ──
  await section('the opening read', async () => {
    const r = await x(`(() => { const d = __cp.data(); const p = document.querySelector('.cv-p-read'); const b = [...p.querySelectorAll('b')].map(e => __cp.t(e));
      const top = d.metA.slice().sort((a, b) => b.pts - a.pts || b.n - a.n); const byN = d.metA.slice().sort((a, b) => b.n - a.n); const byFl = d.metA.slice().sort((a, b) => b.fl - a.fl);
      const nm = (id) => { const w = WORKS.find(w => w.artistId === id); return w ? w.artist.replace(/\\s*\\(.*\\)$/, '') : id; };
      const mov = Object.entries(d.movL).sort((a, b) => b[1] - a[1]);
      return { text: __cp.t(p), b, met: d.met.length, mus: d.mus, cc: d.cc, loved: d.loved.length, fl: d.floored.length, chase: d.chase.length, chaseCity: d.chaseCity, chaseRaw: d.chaseRaw, chaseNoHome: d.chaseNoHome, metNoMus: d.metNoMus,
        top: top.slice(0, 3).map(a => nm(a.id) + ' ' + a.n + ' works/' + a.pts + ' pts'), byN: byN.slice(0, 3).map(a => nm(a.id) + ' ' + a.n), topN: nm(top[0].id), rankN: byN.findIndex(a => a.id === top[0].id) + 1, byFl: nm(byFl[0].id) + ' ' + byFl[0].fl,
        mov: mov.slice(0, 2), lovedNoMov: d.loved.filter(w => !movsOf(w).length).length }; })()`);
    say('info', '"' + r.text + '"');
    check(r.b[0] == r.met && r.b[1] == r.mus && r.b[2] == r.cc && r.b[3] == r.loved && r.b[4] == r.fl, 'the counts in the first sentence agree with the data', 'printed ' + r.b.slice(0, 5).join(' / ') + ' · recount: ' + r.met + ' works met, ' + r.mus + ' museums, ' + r.cc + ' countries, ' + r.loved + ' marked, ' + r.fl + ' floored' + (r.metNoMus ? ' (' + r.metNoMus + ' met works name no registered museum and add to no museum count)' : ''));
    check(r.b[5] == r.chase && r.b[6] == r.chaseCity, 'the chase sentence agrees with the data', 'printed ' + r.b[5] + ' in ' + r.b[6] + ' cities · recount ' + r.chase + ' in ' + r.chaseCity + ' cities as the map folds them (' + r.chaseRaw + ' raw home-city names) — ' + r.chaseNoHome + ' of the ' + r.chase + ' (' + pct(r.chaseNoHome, r.chase) + '%) have no known home city');
    // the favourite artist is ranked by love points over works met; the sentence must say that, not "return to"
    const favS = (r.text.match(/The artist [^.]*? is /) || [''])[0];
    check(r.b[7] === r.topN && /moved you most/.test(favS) && !/return/.test(favS), 'the favourite-artist sentence says what its ranking is', '"' + favS + r.b[7] + '" — ranked by love points over works met (floored 3, marked 1): ' + r.top.join(', ') + ' · by works met: ' + r.byN.join(', ') + ' (' + r.topN + ' is #' + r.rankN + '); most floored: ' + r.byFl);
    const ratio = r.mov[1] ? Math.round(r.mov[0][1] / r.mov[1][1] * 10) / 10 : 0;
    check(r.b[8] === r.mov[0][0], 'the movement the eye "lives in" is the top movement among loved works', '"' + r.b[8] + '" · recount ' + r.mov.map(m => m[0] + ' ' + m[1]).join(', '));
    say('info', '"by far" is printed whatever the margin (the sentence has no condition on it); today it is ' + ratio + '× the runner-up, so true now · ' + r.lovedNoMov + ' of the ' + r.loved + ' loved works (' + pct(r.lovedNoMov, r.loved) + '%) carry no movement at all and cannot count toward any');
  });

  // ── C. palette ──
  await section('the palette of your taste', async () => {
    // two strips since 2026-12-16: the works met on top (the taste), the works still chased beneath
    // under a green label; each hue-sorted with pure greys last, and the note gives both counts
    const p = await x(`(() => { const d = __cp.data(); const s = __cp.sec('The palette'); const strips = [...s.querySelectorAll('.cv-p-spectrum')]; const mainS = strips.find(e => !e.classList.contains('cv-p-spectrum-chase')), chaseS = strips.find(e => e.classList.contains('cv-p-spectrum-chase'));
      const i = mainS ? [...mainS.querySelectorAll('i')] : [], ic = chaseS ? [...chaseS.querySelectorAll('i')] : []; const note = __cp.t(s.querySelector('.cv-p-note'));
      const chaseLbl = chaseS && chaseS.previousElementSibling && chaseS.previousElementSibling.classList.contains('cv-p-lbl-chase') ? __cp.t(chaseS.previousElementSibling) : '';
      const hue = (c) => hexHue(c); const fams = [['umber', 0, 50], ['ochre', 50, 78], ['olive', 78, 150], ['verdigris', 150, 200], ['slate', 200, 262], ['violet', 262, 312], ['rose', 312, 360]];
      const metW = d.sw.filter(w => !isUnseen(w)), chaseW = d.sw.filter(w => isUnseen(w));
      const cnt = { grey: 0 }; for (const w of metW) { const h = hue(d.PAL[w.id][0]); if (h < 0) { cnt.grey++; continue; } const f = fams.find(f => h >= f[1] && h < f[2]); cnt[f[0]] = (cnt[f[0]] || 0) + 1; }
      const fam = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
      const rgb = (e) => (e.style.background.match(/[0-9]+/g) || []).map(Number); const isGrey = (c) => c.length >= 3 && c[0] === c[1] && c[1] === c[2];
      const greyIdx = (arr) => arr.map((e, k) => isGrey(rgb(e)) ? k : -1).filter(k => k >= 0);
      // greys "last": every grey stripe sits after every coloured one
      const greysLast = (arr) => { const g = greyIdx(arr); return { n: g.length, ok: g.every((k, j) => k === arr.length - g.length + j), first: g.length ? g[0] : -1 }; };
      const widths = i.map(e => e.getBoundingClientRect().width);
      const sat = (c) => { const m = Math.max(...c), n = Math.min(...c); return m ? (m - n) / m : 0; }; const lowSat = i.filter(e => { const c = rgb(e); return sat(c) < 0.25; }).length;
      return { n: i.length, nc: ic.length, chaseLbl, note, sw: d.sw.length, works: d.works.length, metSw: metW.length, chaseSw: chaseW.length, fam: fam.slice(0, 4), gm: greysLast(i), gc: greysLast(ic), w: [Math.round(Math.min(...widths) * 100) / 100, Math.round(Math.max(...widths) * 100) / 100], lowSat, hMain: mainS ? mainS.getBoundingClientRect().height : 0, hChase: chaseS ? chaseS.getBoundingClientRect().height : 0 }; })()`);
    const nums = (p.note.match(/\(([0-9 /]+) works\)/) || [])[1] || '';
    check(p.n === p.metSw && p.nc === p.chaseSw && p.note.indexOf(p.metSw + ' of them') >= 0 && p.note.indexOf('the ' + p.chaseSw + ' you') >= 0, 'the palette is split: works met on top, works still chased beneath, each counted in the note', p.n + ' met stripes + ' + p.nc + ' chase stripes (recount ' + p.metSw + ' + ' + p.chaseSw + ') under the label "' + p.chaseLbl + '" · strips ' + Math.round(p.hMain) + 'px / ' + Math.round(p.hChase) + 'px tall · ' + p.sw + ' of ' + p.works + ' works have a palette (' + (p.works - p.sw) + ' missing, ' + pct(p.works - p.sw, p.works) + '%) · note: "' + p.note + '"');
    check(/still chasing/i.test(p.chaseLbl), 'the chase strip wears a green-register label', '"' + p.chaseLbl + '"');
    check(nums === p.fam.slice(0, 3).map(f => f[1]).join(' / ') && p.note.indexOf(p.fam[0][0]) >= 0, 'the named colour families agree with the met swatches', '"' + p.note.slice(p.note.indexOf('mostly')) + '" · recount ' + p.fam.map(f => f[0] + ' ' + f[1]).join(', ') + ' — "umber" (hue 0–50°: every brown and red) alone is ' + pct(p.fam[0][1], p.metSw) + '% of the met stripes');
    check(p.gm.ok && p.gc.ok, 'grey swatches sort to the end of each strip (as the code says they do)', 'met strip: ' + p.gm.n + ' pure greys, the first at stripe ' + p.gm.first + ' of ' + p.n + ' · chase strip: ' + p.gc.n + ', the first at ' + p.gc.first + ' of ' + p.nc);
    say('info', 'each stripe is ' + p.w.join('–') + 'px wide; ' + p.lowSat + ' of ' + p.n + ' stripes (' + pct(p.lowSat, p.n) + '%) are under 25% saturation, so the band reads mostly as brown whatever the hue order');
    await x("__cp.sec('The palette').scrollIntoView({ block: 'start' })"); await settle(300); await shot('02-palette');
  });

  // ── D. movements ──
  await section('where your love lives — movements', async () => {
    const m = await x(`(() => { const d = __cp.data(); const s = __cp.sec('Where your love'); const rows = [...s.querySelectorAll('.cv-p-bar')].map(r => ({ lbl: __cp.t(r.querySelector('.cv-p-barlbl')), n: __cp.t(r.querySelector('.cv-p-barn')), chase: !!r.querySelector('.cv-p-barn-chase'), w: r.querySelector('.cv-p-bartrack i').getBoundingClientRect().width, tw: r.querySelector('.cv-p-bartrack').getBoundingClientRect().width, title: r.title, cursor: getComputedStyle(r).cursor, tab: r.tabIndex, role: r.getAttribute('role'), h: r.getBoundingClientRect().height }));
      const L = Object.entries(d.movL).sort((a, b) => b[1] - a[1]), shown = new Set(L.slice(0, 8).map(e => e[0]));
      const C = Object.entries(d.movC).filter(([k]) => !shown.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const legend = [...s.querySelectorAll('.cv-p-note, .cv-p-key')].map(e => __cp.t(e)).join(' ');
      return { rows, L: L.slice(0, 8), C, movL: d.movL, movC: d.movC, legend, sum: L.slice(0, 8).reduce((a, e) => a + e[1], 0), loved: d.loved.length }; })()`);
    const loved = m.rows.filter(r => !r.chase), chase = m.rows.filter(r => r.chase);
    check(J(loved.map(r => [r.lbl, +r.n])) === J(m.L), 'the loved-movement bars are the top eight, counted right', loved.map(r => r.lbl + ' ' + r.n).join(', ') + (J(loved.map(r => [r.lbl, +r.n])) === J(m.L) ? '' : ' · recount ' + m.L.map(e => e.join(' ')).join(', ')));
    const bad = loved.filter(r => Math.abs(r.w / r.tw - (+r.n) / (+loved[0].n)) > 0.02);
    check(bad.length === 0, 'bar lengths are proportional to their numbers', bad.length ? bad.map(r => r.lbl).join(', ') : 'all eight within 2%');
    const badT = loved.filter(r => !r.title.startsWith(r.n + ' loved') || r.title.indexOf((m.movC[r.lbl] || 0) + ' works you haven') < 0);
    check(badT.length === 0, 'each bar\'s hover text agrees with the data', loved.slice(0, 2).map(r => '"' + r.title + '"').join(' · ') + (badT.length ? ' · wrong: ' + badT.map(r => r.lbl).join(', ') : ''));
    say('info', 'the eight bars add to ' + m.sum + ' against ' + m.loved + ' loved works: a work counts once for each of its artist\'s movements, so bars are not shares of the whole');
    check(J(chase.map(r => [r.lbl, +r.n.replace('+', '')])) === J(m.C), 'the green rows are the three biggest chase-only movements', chase.map(r => r.lbl + ' ' + r.n).join(', '));
    // the green rows' claims
    const lovedOfGreen = chase.map(r => r.lbl + ' ' + (m.movL[r.lbl] || 0) + ' loved met');
    const biggerChase = loved.filter(r => (m.movC[r.lbl] || 0) > Math.max(...chase.map(c => +c.n.replace('+', '')))).map(r => r.lbl + ' ' + m.movC[r.lbl]);
    check(chase.every(r => !(m.movL[r.lbl] > 0)), 'the green rows are movements "invisible in loved-met" (their code comment)', lovedOfGreen.join(', ') + ' — they are not absent from the loved works, just below the top eight');
    const greenW = chase.map(r => r.lbl + ' ' + Math.round(100 * r.w / r.tw) + '% of the track for ' + r.n);
    check(biggerChase.length === 0, 'a green bar\'s length can be compared with the bars above it', 'green bars are drawn on the loved scale (' + loved[0].lbl + ' ' + loved[0].n + ' = full): ' + greenW.join(', ') + ' — while ' + biggerChase.join(', ') + ' have more works still to see than any green row and show no green at all');
    check(/still|unseen|to see|chas/i.test(m.legend), 'the green colour and the "+N" are explained on the page', 'legend text inside the module: "' + (m.legend || 'none') + '" · only the hover title says what +N is ("' + (chase[0] ? chase[0].title : '') + '")');
    say('info', 'row height ' + Math.round(loved[0].h) + 'px · cursor "' + loved[0].cursor + '" · tabIndex ' + loved[0].tab + ', role ' + (loved[0].role || 'none'));
    await x("__cp.sec('Where your love').scrollIntoView({ block: 'start' })"); await settle(300); await shot('03-movements');
  });

  // ── E. centuries ──
  await section('across the centuries', async () => {
    const c = await x(`(() => { const d = __cp.data(); const s = __cp.sec('Across the'); const box = s.querySelector('.cv-p-cent'); const cols = [...s.querySelectorAll('.cv-p-centcol')].map(e => { const bars = [...e.querySelectorAll('.cv-p-centbar')]; const l = e.querySelector('.cv-p-centlbl'); return { title: e.title, lbl: __cp.t(l), lb: l.getBoundingClientRect(), bh: bars.map(b => Math.round(b.getBoundingClientRect().height * 10) / 10), vis: l.getBoundingClientRect().right <= box.getBoundingClientRect().right + 1 && l.getBoundingClientRect().left >= box.getBoundingClientRect().left - 1 }; });
      let over = 0; const pairs = []; for (let i = 0; i + 1 < cols.length; i++) { const a = cols[i].lb, b = cols[i + 1].lb; if (a.right - b.left > 1 && a.width > 0) { over++; pairs.push(cols[i].lbl + '/' + cols[i + 1].lbl); } }
      const cents = Object.entries(d.cent).map(([k, v]) => ({ c: +k, ...v })).sort((a, b) => a.c - b.c);
      const wrong = cols.map((col, k) => ({ col, e: cents[k] })).filter(({ col, e }) => !e || col.title.indexOf(e.met + ' met, ' + e.chase + ' to see') < 0);
      const label = cents.map((e, k) => ({ lbl: cols[k] ? cols[k].lbl : '', lo: e.lo, hi: e.hi }));
      // 2026-12-16 ruling: a column is labelled by the years it holds, so the column of 1801–1900 reads
      // "1800s" (a label "N00s" holds N01…N00+100); a BCE column reads "N00s BCE" and holds
      // −(N+100)…−(N+1) — the (N/100+1)th century BCE, e.g. "800s BCE" holds 900–801 BCE
      // the first century of each era has no "N00s" and is labelled by its range ("1–100", "100–1 BCE")
      const range = (q) => { const r = q.lbl.match(/^([0-9]+)–([0-9]+)( ?BCE)?$/); if (!r) return null; const a = r[3] ? -r[1] : +r[1], b = r[3] ? -r[2] : +r[2]; return q.lo >= a && q.hi <= b; };
      const mis = label.filter(q => { const rg = range(q); if (rg !== null) return !rg; const m = q.lbl.match(/^([0-9]+)00s( ?BCE)?$/); if (!m) return true; const base = +m[1] * 100;
        if (m[2]) return !(q.lo >= -(base + 100) && q.hi <= -(base + 1)); return !(q.lo >= base + 1 && q.hi <= base + 100); });
      const misL = mis.map(q => '"' + q.lbl + '" holds ' + q.lo + '–' + q.hi);
      const ex = label.filter(q => /^1[89]00s$/.test(q.lbl));
      const bce = cols.filter(col => /BCE/.test(col.lbl)).map(col => col.lbl + ' "' + col.title + '"');
      const blank = cols.filter(col => /^ century/.test(col.title) || (/BCE/.test(col.lbl) && !/century BCE/.test(col.title))).map(col => col.lbl + ' "' + col.title + '"');
      const box0 = box.getBoundingClientRect(); const atEnd = box.scrollWidth <= box.clientWidth + 1 || box.scrollLeft >= box.scrollWidth - box.clientWidth - 2;
      const shown = cols.filter(col => col.lb.left >= box0.left - 1 && col.lb.right <= box0.right + 1).map(col => col.lbl);
      const n = d.works.length; const y1900 = d.works.filter(w => w.year === 1900).length; const y18 = d.works.filter(w => w.year >= 1800 && w.year <= 1899).length;
      const lblFont = cols.length ? getComputedStyle(s.querySelector('.cv-p-centlbl')).fontSize : '';
      const axis = s.querySelectorAll('.cv-p-cent [class*=axis], .cv-p-cent [class*=tick]').length;
      const tiny = cols.filter(col => col.bh.length && Math.max(...col.bh) <= 2.5).length;
      return { cols: cols.length, over, pairs: pairs.slice(0, 5), wrong: wrong.length, mis: mis.length, misL, misEx: ex.map(q => q.lbl + ' holds ' + q.lo + '–' + q.hi), blank, bce, atEnd, scrollL: Math.round(box.scrollLeft), shown, noYear: d.noYear, n, y1900, y18, lblFont, axis, tiny, hidden: cols.filter(col => !col.vis).length, scrollW: box.scrollWidth, clientW: box.clientWidth, colW: Math.round(Math.min(...[...s.querySelectorAll('.cv-p-centcol')].map(e => e.getBoundingClientRect().width)) * 10) / 10, colFlex: getComputedStyle(s.querySelector('.cv-p-centcol')).flex, maxN: Math.max(...cents.map(e => e.met + e.chase)) }; })()`);
    check(c.wrong === 0, 'each century column\'s hover text agrees with the data', c.cols + ' columns, ' + c.wrong + ' disagree · ' + c.noYear + ' works (' + pct(c.noYear, c.n) + '%) have no year and are on no column');
    check(c.mis === 0, 'each column\'s label names the years it holds', c.mis + ' of ' + c.cols + ' labels miss their own works' + (c.misL.length ? ': ' + c.misL.slice(0, 4).join(' · ') : '') + ' · ' + c.misEx.join(' · '));
    check(c.blank.length === 0, 'every column says which century it is', (c.blank.join(' · ') || 'all named') + (c.bce.length ? ' · BCE: ' + c.bce.join(' · ') : ''));
    check(c.axis > 0, 'the histogram has a scale', 'no axis or tick marks; the bars\' numbers exist only in hover titles (tallest column ' + c.maxN + ' works) · ' + c.tiny + ' columns are 1–3 works drawn at the 2px floor' + (PHONE ? ' — and a phone has no hover' : ''));
    check(c.over === 0, 'the century labels can be read', c.over + ' neighbouring labels printed over each other (' + c.pairs.join(', ') + ') at ' + c.lblFont);
    if (PHONE) {
      const sideNow = await x('document.documentElement.scrollWidth - innerWidth');
      check(c.colW >= 29 && c.scrollW > c.clientW && sideNow <= 0, 'the century row keeps 30px columns and scrolls, the page does not (owner, 2026-08-22)', 'columns are ' + c.colW + 'px wide (computed flex "' + c.colFlex + '"), the row is ' + c.scrollW + 'px inside ' + c.clientW + 'px — ' + c.hidden + ' of ' + c.cols + ' columns off-screen · page side-scroll ' + sideNow + 'px');
      check(c.atEnd, 'the century row opens scrolled to the recent centuries', 'scrollLeft ' + c.scrollL + ' of ' + (c.scrollW - c.clientW) + ' · in view: ' + c.shown.join(' '));
    }
    await x("__cp.sec('Across the').scrollIntoView({ block: 'start' })"); await settle(300); await shot('04-centuries');
  });

  // ── F. artists ──
  await section('who your eye chose / calling from afar', async () => {
    const a = await x(`(() => { const d = __cp.data(); const s = __cp.sec('Who your eye'); const chips = [...s.querySelectorAll('.cv-p-foundchip')].map(e => ({ name: __cp.t(e.querySelector('b')), meta: __cp.t(e.querySelector('span')), chase: e.classList.contains('cv-p-foundchip-chase'), img: e.querySelector('img') ? (e.querySelector('img').complete && e.querySelector('img').naturalWidth > 0) : null, tab: e.tabIndex, h: e.getBoundingClientRect().height }));
      const nm = (id) => { const w = WORKS.find(w => w.artistId === id); return w ? w.artist.replace(/\\s*\\(.*\\)$/, '') : id; };
      // 2026-12-16 ruling: "Calling from afar" is artists with NO work met; a met artist with more to
      // see stays in the first list, whose chip says how many more wait
      const metIds = new Map(d.metA.map(r => [r.id, r])), chaseBy = new Map(d.chaseA.map(r => [r.id, r]));
      const found = d.metA.filter(r => !d.aff.has(r.id) && r.pts >= 4).sort((a, b) => b.pts - a.pts || b.n - a.n).slice(0, 14);
      const calling = d.chaseA.filter(r => !d.aff.has(r.id) && !metIds.has(r.id) && r.pts >= 4).sort((a, b) => b.pts - a.pts || b.n - a.n).slice(0, 8);
      const f = (r) => nm(r.id) + ' ' + r.n + ' work' + (r.n > 1 ? 's' : '') + ' · ' + r.pts + ' pts';
      const fMore = (r) => f(r) + (chaseBy.has(r.id) ? ' · ' + chaseBy.get(r.id).n + ' more to see' : '');
      // a "calling" artist (as shown) who has been met already
      const byName = new Map(d.metA.map(r => [nm(r.id), r])); const callMet = chips.filter(c => c.chase && byName.has(c.name)).map(c => c.name + ' (' + byName.get(c.name).n + ' met, ' + byName.get(c.name).pts + ' pts met)');
      const affNames = [...d.aff].map(nm);
      return { chips, found: found.map(fMore), calling: calling.map(f), callMet, aff: affNames }; })()`);
    const got = a.chips.filter(c => !c.chase).map(c => c.name + ' ' + c.meta), gotC = a.chips.filter(c => c.chase).map(c => c.name + ' ' + c.meta);
    check(J(got) === J(a.found), '"Who your eye chose" is the top fourteen loved artists outside the named ones, each saying how many more wait', got.length + ' chips' + (J(got) === J(a.found) ? ', ranked and counted as the data says' : ' · shown ' + got.join(', ') + ' · recount ' + a.found.join(', ')) + ' · the named ones (affinity, excluded): ' + a.aff.join(', '));
    check(J(gotC) === J(a.calling), '"Calling from afar" is the top eight chase-list artists with no work met, ranked the same way', gotC.length + ' chips' + (J(gotC) === J(a.calling) ? ', as the data says' : ' · shown ' + gotC.join(', ') + ' · recount ' + a.calling.join(', ')));
    check(a.callMet.length === 0, 'an artist "waiting to be met" has not been met', a.callMet.length + ' of ' + gotC.length + ' have works already met: ' + a.callMet.join(', '));
    const noImg = a.chips.filter(c => c.img === null).map(c => c.name), broken = a.chips.filter(c => c.img === false).map(c => c.name);
    say('info', 'portraits: ' + (a.chips.length - noImg.length) + ' of ' + a.chips.length + ' chips carry one' + (noImg.length ? ' (none for ' + noImg.join(', ') + ')' : '') + (broken.length ? ' · not loaded after scroll: ' + broken.join(', ') : '') + ' · chip height ' + Math.round(a.chips[0].h) + 'px, tabIndex ' + a.chips[0].tab);
    await x("__cp.sec('Who your eye').scrollIntoView({ block: 'start' })"); await settle(900); await shot('05-artists');
  });

  // ── G. motifs ──
  await section('what you keep looking at', async () => {
    // 2026-12-16 ruling: the pills come from works MET only; a smaller green row beneath holds the
    // twelve motifs that lead among the works still chased, scored the same way
    const m = await x(`(() => { const d = __cp.data(); const s = __cp.sec('What you keep'); const rd = (e) => ({ t: __cp.t(e.firstChild), n: +__cp.t(e.querySelector('i')), cursor: getComputedStyle(e).cursor, fs: parseFloat(getComputedStyle(e).fontSize) });
      const chips = [...s.querySelectorAll('.cv-p-motif:not(.cv-p-motif-chase)')].map(rd), chaseChips = [...s.querySelectorAll('.cv-p-motif-chase')].map(rd);
      const chaseRow = s.querySelector('.cv-p-motifs-chase'); const chaseLbl = chaseRow && chaseRow.previousElementSibling && chaseRow.previousElementSibling.classList.contains('cv-p-lbl-chase') ? __cp.t(chaseRow.previousElementSibling) : ''; const note = __cp.t(s.querySelector('.cv-p-note'));
      const STOP = new Set(['sky', 'cloud', 'clouds', 'daylight', 'shadow', 'grass', 'standing', 'sitting', 'strolling', 'contre-jour', 'landscape']);
      const marked = d.works.filter(d.mark); const cntMet = {}, cntChase = {}; const src = { hunt: 0, subj: 0, none: 0 };
      for (const w of marked) { const k = isFloored(w) ? 3 : 1; const terms = []; const h = d.HUNT[w.id]; if (h) { src.hunt++; for (const ft of h) terms.push(ft.split(':')[1]); } else { const sj = d.SUBJ[w.id]; if (sj && (sj.d || []).length) { src.subj++; for (const q of sj.d) { const r = String(q); if (!/^[A-ZÀ-Ż]/.test(r)) terms.push(r.toLowerCase()); } } else src.none++; }
        const into = isUnseen(w) ? cntChase : cntMet; for (const t of terms) { if (STOP.has(t)) continue; into[t] = (into[t] || 0) + k; } }
      const top = Object.entries(cntMet).sort((a, b) => b[1] - a[1]).slice(0, 24), topChase = Object.entries(cntChase).sort((a, b) => b[1] - a[1]).slice(0, 12);
      const lovedMetNone = d.loved.filter(w => !d.HUNT[w.id] && !((d.SUBJ[w.id] || {}).d || []).length).length;
      const shared = topChase.filter(e => top.some(q => q[0] === e[0])).length;
      return { chips, chaseChips, chaseLbl, note, top, topChase, shared, marked: marked.length, markedMet: marked.filter(w => !isUnseen(w)).length, chaseMarked: marked.filter(isUnseen).length, src, lovedMetNone, loved: d.loved.length }; })()`);
    check(J(m.chips.map(c => [c.t, c.n])) === J(m.top), 'the motif pills are the top 24 among works met, scored right', m.chips.length + ' pills from the ' + m.markedMet + ' marked works met: ' + m.chips.slice(0, 6).map(c => c.t + ' ' + c.n).join(', ') + '…' + (J(m.chips.map(c => [c.t, c.n])) === J(m.top) ? '' : ' · recount ' + m.top.slice(0, 6).map(e => e.join(' ')).join(', ')));
    check(J(m.chaseChips.map(c => [c.t, c.n])) === J(m.topChase) && /still chasing/i.test(m.chaseLbl) && m.chaseChips.every(c => c.fs < m.chips[0].fs), 'the chase\'s motifs are a smaller green row of their own, the top 12 among works still chased', m.chaseChips.length + ' pills under "' + m.chaseLbl + '" from the ' + m.chaseMarked + ' marked works still to see (' + (m.chaseChips[0] ? m.chaseChips[0].fs : 0) + 'px vs ' + m.chips[0].fs + 'px): ' + m.chaseChips.slice(0, 6).map(c => c.t + ' ' + c.n).join(', ') + '… · ' + m.shared + ' of the 12 also lead among the met');
    check(/met/.test(m.note) && /chasing/.test(m.note), 'the module\'s sentence says the pills are works met and the row beneath the chase', '"' + m.note + '"');
    say('info', 'coverage: of the ' + m.marked + ' marked works, ' + m.src.hunt + ' have our own motif tags, ' + m.src.subj + ' fall back to Wikidata, ' + m.src.none + ' (' + pct(m.src.none, m.marked) + '%) have neither and add nothing · ' + m.lovedMetNone + ' of the ' + m.loved + ' loved works met (' + pct(m.lovedMetNone, m.loved) + '%) have no motif source');
    say('info', 'the chips are pills like the artist chips above them but do nothing (cursor "' + m.chips[0].cursor + '"); the number on each is "love-weighted points", explained only in its hover title');
  });

  // ── H. click-throughs and Back ──
  await section(PHONE ? 'tapping through and coming back' : 'clicking through and coming back', async () => {
    // 1) the green chase number → the map; does the map tell the same story?
    await load();
    let pt = await x("__cp.to([...document.querySelectorAll('.cv-p-read b')][5])"); const claim = await x("[...document.querySelectorAll('.cv-p-read b')].slice(5, 7).map(e => __cp.t(e))");
    await hit(pt); const okMap = await cdp.waitFor("document.querySelectorAll('.cv-pin').length > 20", 30000); await settle(2500);
    const mp = await x("({ hash: location.hash, total: ((document.querySelector('.cv-pil-total') || {}).textContent || '') })");
    const mN = (mp.total.match(/([0-9,]+) works/) || [])[1], mC = (mp.total.match(/across ([0-9,]+) cities/) || [])[1];
    check(okMap && mp.hash === '#/map', 'the green number opens the map', '"' + claim[0] + '" → ' + mp.hash);
    // second measurement: open every country of the map's list and read the city rows themselves
    const cityRows = await x("(async () => { for (const b of document.querySelectorAll('.cv-pil-cchead')) if (b.dataset.on !== 'true') b.click(); await new Promise(r => setTimeout(r, 1500)); return [...document.querySelectorAll('.cv-pil-country .cv-pil-city > .cv-pil-cityhead .cv-pil-cityname')].map(e => e.textContent.trim()); })()");
    const raw = await x("(() => { const s = new Set(); for (const w of WORKS.map(enrich).filter(isUnseen)) { const h = homeOf(w); if (h && h.city) s.add(h.city); } return [...s]; })()");
    const onMap = new Set(cityRows), notOnMap = raw.filter(c => !onMap.has(c));
    check(mN && +mN.replace(/,/g, '') === +claim[0] && +mC === +claim[1], 'Portrait and the map count the chase the same way', 'Portrait: ' + claim[0] + ' waiting in ' + claim[1] + ' cities · the map\'s to-see list: "' + mp.total.trim() + '" and ' + cityRows.length + ' city rows when every country is opened · ' + notOnMap.length + ' of Portrait\'s city names are no city row on the map (the map folds districts into their city): ' + notOnMap.slice(0, 8).join(', ') + (notOnMap.length > 8 ? '…' : ''));
    await back();
    // 2) the favourite artist
    pt = await x("__cp.to([...document.querySelectorAll('.cv-p-read b')][7])"); const fav = await x("__cp.t([...document.querySelectorAll('.cv-p-read b')][7])");
    await hit(pt); await cdp.waitFor("!!document.querySelector('.cv-a-name')", 20000); await settle(800);
    const ar = await x("({ hash: location.hash, name: __cp.t(document.querySelector('.cv-a-name')) })");
    check(ar.name.indexOf(fav) >= 0, 'the favourite artist opens that artist', '"' + fav + '" → ' + ar.hash + ' "' + ar.name + '"');
    await back();
    // 3) a movement bar → the wall, filtered as the bar says
    const wallOf = async (label) => { await cdp.waitFor("!!document.querySelector('.cv-count')", 20000); await settle(1500); return x("(() => { const all = movIndex(); const want = all.find(m => m.label === " + J(label) + "); const lit = [...document.querySelectorAll('[data-on=\"true\"]')].map(e => __cp.t(e)).filter(t => t.length < 40); return { hash: decodeURIComponent(location.hash), count: __cp.t(document.querySelector('.cv-count')), want: want ? want.n : null, lit: lit.slice(0, 6) }; })()"); };
    const bars = await x("[...document.querySelectorAll('.cv-p-bar')].map(r => ({ lbl: __cp.t(r.querySelector('.cv-p-barlbl')), n: __cp.t(r.querySelector('.cv-p-barn')) }))");
    const res = [];
    for (const k of [0, bars.length - 1]) {
      await load(); pt = await x("__cp.to([...document.querySelectorAll('.cv-p-bar')][" + k + "])"); await settle(300); const y0 = await x('Math.round(scrollY)');
      await hit(pt); const w = await wallOf(bars[k].lbl); const tot = +((w.count.match(/of ([0-9,]+)/) || [])[1] || '0').replace(/,/g, '');
      res.push(bars[k].lbl + ' (bar ' + bars[k].n + ') → ' + w.hash + ' "' + w.count + '" (movement holds ' + w.want + ')');
      check(tot === w.want, 'a movement bar opens the wall on that movement', res[res.length - 1]);
      await back(); const y1 = await x('Math.round(scrollY)');
      check(Math.abs(y1 - y0) < 120, 'Back from the wall returns to the same place on Portrait', 'left at ' + y0 + 'px → back at ' + y1 + 'px');
    }
    say('info', 'a bar is labelled with the loved works met; the wall it opens holds every work in that movement, met or not, loved or not — the click widens the set the bar counted');
    // 4) the top-movement word in the paragraph
    await load(); pt = await x("__cp.to([...document.querySelectorAll('.cv-p-read b')][8])"); const mv0 = await x("__cp.t([...document.querySelectorAll('.cv-p-read b')][8])");
    await hit(pt); const w8 = await wallOf(mv0);
    check(w8.hash.indexOf('/wall/') >= 0, 'the movement named in the paragraph opens its wall', '"' + mv0 + '" → ' + w8.hash + ' "' + w8.count + '"'); await back();
    // 5) an artist chip (the last calling chip, low on the page) → artist page → Back
    await load(); pt = await x("(() => { const a = [...document.querySelectorAll('.cv-p-foundchip')]; return __cp.to(a[a.length - 1]); })()"); await settle(400);
    const y0 = await x('Math.round(scrollY)'); const nm = await x("(() => { const a = [...document.querySelectorAll('.cv-p-foundchip')]; return __cp.t(a[a.length - 1].querySelector('b')); })()");
    await hit(pt); await cdp.waitFor("!!document.querySelector('.cv-a-name')", 20000); await settle(800);
    const an = await x("({ hash: location.hash, name: __cp.t(document.querySelector('.cv-a-name')) })");
    check(an.name.indexOf(nm.split(' ').pop()) >= 0, 'an artist chip opens that artist', nm + ' → ' + an.hash + ' "' + an.name + '"');
    await back(); const y1 = await x('Math.round(scrollY)');
    check(Math.abs(y1 - y0) < 120, 'Back from an artist returns to the same place on Portrait', 'left at ' + y0 + 'px (the chip row) → back at ' + y1 + 'px');
  });

  // ── I. hover / tap readouts ──
  await section(PHONE ? 'what a finger can read' : 'what the pointer can read', async () => {
    await load();
    const t = await x("(() => { const P = __cp.P(); const tt = [...P.querySelectorAll('[title]')]; const by = {}; for (const e of tt) { const k = String(e.className).split(' ')[0]; by[k] = (by[k] || 0) + 1; } return { n: tt.length, by }; })()");
    say('info', t.n + ' elements carry their number only in a native hover title (' + Object.entries(t.by).map(([k, v]) => v + '× ' + k).join(', ') + ') — no custom readout; nothing a ' + (PHONE ? 'finger can bring up' : 'pointer brings up can be styled or captured here'));
    if (PHONE) { const pt = await x("__cp.to(document.querySelector('.cv-p-centcol'))"); await tap(pt.x, pt.y); await settle(700);
      const h = await x("location.hash"); const tip = await x("document.querySelectorAll('.cv-p-tip, [role=tooltip]').length");
      check(tip > 0, 'tapping a century column tells a phone what it holds', 'tap → ' + h + ', ' + tip + ' readouts appear; the met/to-see split per century is unreachable on touch'); }
  });

  // ── J. keyboard ──
  await section('keyboard', async () => {
    await load();
    const k = await x(`(() => { const P = __cp.P(); const cands = [...P.querySelectorAll('*')].filter(e => getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer')); const kinds = {}; for (const e of cands) { const tag = e.tagName.toLowerCase() + '.' + (String(e.className).split(' ')[0] || ''); const o = kinds[tag] = kinds[tag] || { n: 0, focus: 0 }; o.n++; if (e.tabIndex >= 0 || e.tagName === 'A' || e.tagName === 'BUTTON') o.focus++; } return kinds; })()`);
    const all = Object.values(k).reduce((s, v) => s + v.n, 0), foc = Object.values(k).reduce((s, v) => s + v.focus, 0);
    // a real Tab walk from the top of <main>
    await x("document.getElementById('cv-main').focus()"); const seen = new Set(); let stops = 0;
    for (let i = 0; i < 25; i++) { await key('Tab', 'Tab', 9); const f = await x("(() => { const e = document.activeElement; return e && e.closest('.cv-portrait') ? String(e.className).split(' ')[0] || e.tagName : (e ? '(outside: ' + (e.tagName + '.' + String(e.className).split(' ')[0]) + ')' : ''); })()"); if (!/^\(outside/.test(f)) { stops++; seen.add(f); } else if (stops === 0 && i > 2) break; }
    check(foc === all, 'everything on Portrait that responds to a click can be reached by Tab', foc + ' of ' + all + ' clickable things take focus (' + Object.entries(k).map(([t, v]) => v.n + '× ' + t + (v.focus ? '' : ' none')).join(', ') + ') · a Tab walk from the top of the page made ' + stops + ' stops inside Portrait' + (seen.size ? ' (' + [...seen].join(', ') + ')' : ''));
  });

  // ── K. layout ──
  await section('layout at ' + W + 'px', async () => {
    await load();
    const l = await x(`(() => { const P = __cp.P(); const side = document.documentElement.scrollWidth - innerWidth;
      const clipped = [...P.querySelectorAll('*')].filter(e => e.children.length === 0 && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis').map(e => __cp.t(e).slice(0, 40));
      const clickable = [...P.querySelectorAll('*')].filter(e => getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer'));
      const small = {}; for (const e of clickable) { const r = e.getBoundingClientRect(); if (r.width > 0 && (r.height < 24 || r.width < 24)) { const k = e.tagName.toLowerCase() + '.' + (String(e.className).split(' ')[0] || '') + ' ~' + Math.round(r.width) + 'x' + Math.round(r.height); small[k] = (small[k] || 0) + 1; } }
      // text over text: leaf text boxes in the movements, centuries, chips and motifs
      const leaves = [...P.querySelectorAll('.cv-p-barlbl, .cv-p-barn, .cv-p-centlbl, .cv-p-foundchip b, .cv-p-foundchip span, .cv-p-motif, .cv-p-lbl, .cv-p-note')].map(e => ({ s: __cp.t(e).slice(0, 18), b: e.getBoundingClientRect() })).filter(q => q.b.width > 0);
      let over = 0; const names = []; for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) { const a = leaves[i].b, c = leaves[j].b; const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (ox > 1 && oy > 1 && !(a.left >= c.left && a.right <= c.right && a.top >= c.top && a.bottom <= c.bottom) && !(c.left >= a.left && c.right <= a.right && c.top >= a.top && c.bottom <= a.bottom)) { over++; names.push(leaves[i].s + ' / ' + leaves[j].s); } }
      const colsMov = __cp.sec('Where your love').getBoundingClientRect(), colsCent = __cp.sec('Across the').getBoundingClientRect();
      const lastT = [...__cp.sec('Where your love').querySelectorAll('.cv-p-bartrack')].pop().getBoundingClientRect(); const baseMov = lastT.bottom; const baseCent = Math.max(...[...__cp.sec('Across the').querySelectorAll('.cv-p-centbar')].map(b => b.getBoundingClientRect().bottom)); const baseLbl = Math.max(...[...__cp.sec('Across the').querySelectorAll('.cv-p-centlbl')].map(b => b.getBoundingClientRect().bottom)); const lastRow = [...__cp.sec('Where your love').querySelectorAll('.cv-p-bar')].pop().getBoundingClientRect().bottom;
      const wrapLbl = [...P.querySelectorAll('.cv-p-barlbl')].filter(e => e.getBoundingClientRect().height > 20).map(e => __cp.t(e));
      const fs = (sel) => { const e = P.querySelector(sel); return e ? getComputedStyle(e).fontSize : ''; };
      return { side, clipped, small: Object.entries(small).map(([k, v]) => v + '× ' + k), over, names: names.slice(0, 6), floor: Math.round(baseCent - baseMov), floorLbl: Math.round(baseLbl - lastRow), side2: Math.round(colsMov.top) === Math.round(colsCent.top), wrapLbl, fonts: 'read ' + fs('.cv-p-read') + ', notes ' + fs('.cv-p-note') + ', century labels ' + fs('.cv-p-centlbl') + ', chip counts ' + fs('.cv-p-foundchip span') + ', motif counts ' + fs('.cv-p-motif i') }; })()`);
    check(l.side <= 0, 'no sideways scroll', l.side + 'px');
    check(l.clipped.length === 0, 'no text is cut off with an ellipsis', l.clipped.join(' · ') || 'none');
    check(l.over === 0, 'no text is printed over other text', l.over + ' pairs' + (l.names.length ? ': ' + l.names.join(' · ') : ''));
    if (l.side2) check(Math.abs(l.floor) <= 4, 'the movement bars and the century bars share a floor (owner, 2026-08-22)', 'the century bars stand ' + l.floor + 'px ' + (l.floor > 0 ? 'below' : 'above') + ' the bottom of the last movement track; the century labels end ' + l.floorLbl + 'px from the last movement row');
    if (PHONE) { check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ') || 'all 24px or more'); if (l.wrapLbl.length) say('info', 'movement names that wrap to two lines on the phone: ' + l.wrapLbl.join(', ')); }
    else say('info', 'clickable things under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    say('info', 'type sizes: ' + l.fonts);
  });

  // ── L. reload, URL, at rest ──
  await section('reload and at rest', async () => {
    await load(); await x("window.scrollTo(0, document.documentElement.scrollHeight / 2)"); await settle(400); const y0 = await x('Math.round(scrollY)'); const h0 = await x('location.hash');
    await cdp.send('Page.reload'); await cdp.waitFor("!!document.querySelector('.cv-portrait .cv-p-read')", 60000); await settle(2000); await x(BOOT);
    const h1 = await x('location.hash'), y1 = await x('Math.round(scrollY)');
    say('info', 'Portrait has no controls with state to keep; a reload stays on ' + h1 + ' (was ' + h0 + '), scroll ' + y0 + 'px → ' + y1 + 'px');
    await x('window.scrollTo(0, 0)'); await settle(2000);
    let trace = []; cdp.on((m) => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
    const done = new Promise(res => cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await settle(2000); await cdp.send('Tracing.end'); await done;
    const by = {}; for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; const o = by[e.name] || (by[e.name] = { n: 0, ms: 0 }); o.n++; o.ms += e.dur / 1000; }
    const paint = by.Paint || { n: 0, ms: 0 }, fn = by.FunctionCall || { n: 0, ms: 0 };
    check(paint.n < 10, 'an idle Portrait leaves the main thread alone', '2 s idle: ' + paint.n + ' paints (' + Math.round(paint.ms) + ' ms) · script ' + Math.round(fn.ms) + ' ms in ' + fn.n + ' calls');
    const memo = await x("(() => { const t = performance.now(); const d = __cp.data(); return Math.round(performance.now() - t); })()");
    say('info', 'recounting the whole page from the canon takes ' + memo + ' ms here (the component does it once per mount)');
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
