// Rendered audit: the Canvas Map (route #/map), section by section.
// Usage: node map.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Needs: the repo root served on 127.0.0.1:8765 (node rotation/tools/render-audit/serve.js . 8765)
// and a headless Chrome with --remote-debugging-port=9333. Same contract as Rotation's audits:
// press each control with real mouse / touch / key input, then ask whether the page did what the
// control says and whether what it shows agrees with the data. Lines are ok / FINDING / info; it
// reports and exits 0. Sections run on their own; a page load that does not arrive is retried.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/map';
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
  const settle = (ms = 500) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const press = async (px, py) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); };
  // a click the way a hand makes one: the pointer travels to the target first
  const click = async (px, py) => { await mv(px - 80, py - 60); await settle(100); await mv(px - 20, py - 15); await settle(100); await mv(px, py); await settle(180); await press(px, py); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const wheel = (px, py, dy) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: px, y: py, deltaX: 0, deltaY: dy });
  const enter = async () => { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await cdp.sleep(140); };
  const key = async (k, code, vk) => { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(140); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const J = (v) => JSON.stringify(v);

  const BOOT = `(() => { const cm = window.__cm = {
    t: (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(),
    svg: () => document.querySelector('.cv-map-wrap svg'),
    vb: () => cm.svg().getAttribute('viewBox').split(' ').map(Number),
    box: (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, l: b.left, t: b.top, r: b.right, b: b.bottom }; },
    title: (g) => ((g.querySelector('title') || {}).textContent || ''),
    meta: (row) => { const m = row.querySelector('.cv-pil-citymeta'); if (!m) return ''; const c = m.cloneNode(true); c.querySelectorAll('b').forEach(b => b.remove()); return cm.t(c).replace(/,/g, ''); },
    // city bubbles as drawn: visited ("N works seen") or far ("not yet walked")
    pins: () => [...document.querySelectorAll('.cv-pin')].map(g => { const tt = cm.title(g); return { g, title: tt, city: tt.split(' —')[0], kind: /not yet walked/.test(tt) ? 'far' : 'visited', seen: +((tt.match(/— ([0-9,]+) works? seen/) || [])[1] || '0').replace(/,/g, ''), museums: +((tt.match(/· ([0-9]+) museums?/) || [])[1] || 0), toSee: +((tt.match(/· ([0-9,]+) still to see/) || tt.match(/— ([0-9,]+) works? to see/) || [])[1] || '0').replace(/,/g, ''), opens: /click to open/.test(tt), c: g.querySelector('circle') }; }),
    pin: (city) => cm.pins().find(p => p.city === city) || null,
    at: (city) => { const p = cm.pin(city); if (!p) return null; const b = cm.box(p.c); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w * 10) / 10 }; },
    open: (city) => { const p = cm.pin(city); if (!p) return false; const a = p.g.getAttribute('data-act') || ''; if (!a) return false; location.hash = '#/map/' + encodeURIComponent(a.indexOf('far:') === 0 ? a : a.slice(a.indexOf(':') + 1)); return true; },
    focused: () => !!document.querySelector('.cv-branch'),
    color: (s) => { const n = (String(s || '').match(/[0-9.]+/g) || []).slice(0, 3).map(Number); return (/oklch/.test(s) ? 'oklch ' : 'rgb ') + n.join(' '); },
    home: [60, 40, 880, 380],
  }; })()`;
  const load = async (hash) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/' + (hash || 'map') });
      const ok = await cdp.waitFor("document.querySelectorAll('.cv-pin').length > 20", attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(3000); await x(BOOT); await mv(5, 5); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  const t0 = Date.now(); await load(); const tLoad = Date.now() - t0;
  console.log('== Canvas Map at ' + W + 'px');
  { const o = await x("(() => { const b = __cm.box(__cm.svg()); return { docH: document.documentElement.scrollHeight, map: Math.round(b.w) + 'x' + Math.round(b.h), nodes: __cm.svg().querySelectorAll('*').length, parts: [...document.querySelectorAll('.cv-map > *')].map(e => String(e.className).split(' ')[0].replace('cv-', '') + ' ' + Math.round(e.getBoundingClientRect().height) + 'px').join(' · ') }; })()");
    say('info', 'page up ' + tLoad + ' ms after navigation · document ' + o.docH + 'px · map ' + o.map + ' with ' + o.nodes + ' SVG nodes · down the page: ' + o.parts);
    await shot('01-open'); }

  // ── B. what is drawn, against the data and the legend ──
  await section('what is drawn', async () => {
    const d = await x(`(() => { const W = window.CANVAS_ARTWORKS || []; const unseen = typeof isUnseen === 'function' ? W.filter(isUnseen).length : null; const pins = __cm.pins(); const vis = pins.filter(p => p.kind === 'visited'), far = pins.filter(p => p.kind === 'far');
      const fills = {}; const add = (k, what) => { fills[k] = fills[k] || { n: 0, what }; fills[k].n++; };
      for (const p of pins) add(__cm.color(p.c.getAttribute('fill')), p.kind === 'far' ? 'city not yet walked' : p.seen ? 'city walked' : 'city walked, no work logged');
      for (const g of document.querySelectorAll('.cv-wishpin')) { const c = g.querySelector('circle'); if (c) add(__cm.color(c.getAttribute('fill')), 'work dot'); }
      const legend = [...document.querySelectorAll('.cv-map-legend span')].flatMap(s => [...s.querySelectorAll('i')].map(i => ({ label: __cm.t(s), color: __cm.color(getComputedStyle(i).backgroundColor) })));
      const total = __cm.t(document.querySelector('.cv-pil-total'));
      return { works: W.length, unseen, visited: vis.length, far: far.length, empty: vis.filter(p => !p.seen).map(p => p.city), emptyOpens: vis.filter(p => !p.seen && p.opens).length, emptyCursor: [...new Set(vis.filter(p => !p.seen).map(p => getComputedStyle(p.g).cursor))].join(','), dots: document.querySelectorAll('.cv-wishpin').length, fills, legend, total, toSeeSum: pins.reduce((s, p) => s + p.toSee, 0), labels: [...__cm.svg().querySelectorAll('text')].filter(e => __cm.t(e)).length }; })()`);
    say('info', d.works + ' works in the collection, ' + d.unseen + ' not yet seen · drawn: ' + d.visited + ' cities walked, ' + d.far + ' cities not yet walked, ' + d.dots + ' work dots, ' + d.labels + ' labels at rest');
    check(String(d.total).replace(/,/g, '').includes(String(d.unseen)), 'the list\'s total is the works not yet seen', '"' + d.total + '" · data: ' + d.unseen);
    const lg = new Set(d.legend.map(l => l.color));
    const orphan = Object.entries(d.fills).filter(([k]) => !lg.has(k));
    check(orphan.length === 0, 'every colour on the map is in the legend', 'legend: ' + [...new Set(d.legend.map(l => l.label))].join(' | ') + ' · drawn without an entry: ' + (orphan.map(([k, v]) => v.n + '× ' + v.what + ' (' + k + ')').join(' · ') || 'none'));
    if (d.empty.length) check(d.emptyCursor !== 'pointer' || d.emptyOpens === d.empty.length, 'a city that shows a hand cursor opens', d.empty.length + ' walked cities have no work logged (' + d.empty.slice(0, 6).join(', ') + '…): grey, cursor "' + d.emptyCursor + '", ' + d.emptyOpens + ' of them open on a click');
    if (d.empty.length) { const name = d.empty[0]; const p = await x('__cm.at(' + J(name) + ')');
      if (PHONE) await tap(p.x, p.y); else await click(p.x, p.y); await settle(2000);
      const g = await x("({ hash: decodeURIComponent(location.hash), focused: __cm.focused(), mus: document.querySelectorAll('.cv-mus').length, dots: document.querySelectorAll('.cv-branch .cv-wishpin').length, face: (document.querySelector('.cv-map-legend') || {}).dataset ? document.querySelector('.cv-map-legend').dataset.of : '' })");
      check(g.focused && g.mus > 0, 'a city with no work logged opens to its museums', name + ' → ' + g.hash + ' · ' + g.mus + ' museums, ' + g.dots + ' works, showing "' + g.face + '"'); await load(); }
  });

  // ── C. hover ──
  if (!PHONE) await section('hover', async () => {
    await load(); const p = await x("__cm.at('Paris')");
    await mv(p.x - 90, p.y - 70); await settle(150); await mv(p.x - 14, p.y - 10); await settle(900);
    const h = await x(`(() => { const svg = __cm.svg(); const tx = [...svg.querySelectorAll('text')].filter(e => __cm.t(e) && +getComputedStyle(e).opacity > 0.25 && getComputedStyle(e).visibility !== 'hidden').map(e => ({ s: __cm.t(e), b: e.getBoundingClientRect() })).filter(q => q.b.width > 0); let over = 0; const hit = new Set(); for (let i = 0; i < tx.length; i++) for (let j = i + 1; j < tx.length; j++) { const a = tx[i].b, c = tx[j].b; const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top); if (ox > 2 && oy > 2) { over++; hit.add(tx[i].s); hit.add(tx[j].s); } } return { labels: tx.length, over, names: [...hit].slice(0, 8), size: tx.length ? Math.round(tx[0].b.height * 10) / 10 : 0 }; })()`);
    check(h.over === 0, 'the labels the pointer brings up can be read', 'pointer near Paris: ' + h.labels + ' labels up, ' + h.over + ' pairs printed over each other (' + h.names.join(', ') + ')');
    await shot('02-hover-europe');
    // the card that follows the pointer onto a work dot
    const dot = await x("(() => { const g = [...document.querySelectorAll('.cv-wishpin')].map(g => ({ g, b: __cm.box(g.querySelector('circle')) })).filter(q => q.b.w > 0).sort((a, b) => b.b.w - a.b.w)[0]; return { x: Math.round(g.b.x), y: Math.round(g.b.y) }; })()");
    await mv(dot.x - 30, dot.y - 30); await settle(100); await mv(dot.x, dot.y); await settle(1600);
    const pv = await x("(() => { const c = document.querySelector('.cv-map-preview'); if (!c) return null; const im = c.querySelector('img'); return { text: __cm.t(c).slice(0, 90), img: im ? (im.complete && im.naturalWidth > 0 ? 'loaded' : 'not loaded after 1.6 s') : 'no image element' }; })()");
    if (!pv) say('FINDING', 'hovering a work dot shows no card'); else check(pv.img === 'loaded', 'the hover card shows the work', '"' + pv.text + '" · image ' + pv.img);
    await shot('03-hover-card');
  });

  // ── D. clicking / tapping a city ──
  await section(PHONE ? 'tapping a city' : 'clicking a city', async () => {
    const names = JSON.parse(await x("JSON.stringify(__cm.pins().filter(p => p.kind === 'visited' && p.opens).map(p => ({ c: p.city, w: p.c.getBoundingClientRect().width })).sort((a, b) => b.w - a.w).slice(0, 10).map(p => p.c))"));
    const res = [];
    for (const n of names) {
      await load(); const p = await x('__cm.at(' + J(n) + ')');
      if (PHONE) await tap(p.x, p.y); else await click(p.x, p.y);
      await settle(1700);
      const st = await x("({ hash: location.hash, focused: __cm.focused(), vbw: Math.round(__cm.vb()[2]) })");
      res.push({ n, w: p.w, r: st.focused ? 'city' : st.hash.startsWith('#/work') ? 'work' : st.vbw < 880 ? 'zoom' : 'nothing' });
    }
    const good = res.filter(r => r.r === 'city').length;
    check(good === res.length, (PHONE ? 'a tap' : 'a click') + ' on the middle of a city opens that city', good + ' of the ' + res.length + ' biggest · ' + res.map(r => r.n + ' (' + r.w + 'px) → ' + ({ city: 'opens', work: 'OPENS A WORK PAGE', zoom: 'zooms a step', nothing: 'nothing' })[r.r]).join(' · '));
    { // just outside a city that stands alone: still that city
      await load();
      const lone = await x("(() => { const OFF = " + (PHONE ? 14 : 4) + "; const b = __cm.svg().getBoundingClientRect(); const ps = __cm.pins().filter(p => p.g.getAttribute('data-act')).map(p => ({ c: p.city, q: __cm.box(p.c) })).filter(p => p.q.w > 0); for (const p of ps.slice().sort((m, n) => n.q.w - m.q.w)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const px = p.q.x + dx * (p.q.w / 2 + OFF), py = p.q.y + dy * (p.q.w / 2 + OFF); if (px < b.left + 8 || px > b.right - 60 || py < b.top + 8 || py > b.bottom - 8) continue; if (ps.every(o => o === p || Math.hypot(o.q.x - px, o.q.y - py) - o.q.w / 2 > OFF + 6)) return { c: p.c, px: Math.round(px), py: Math.round(py), w: Math.round(p.q.w * 10) / 10 }; } return null; })()");
      if (!lone) say('info', 'no city stands far enough from the others to test a near miss');
      else { if (PHONE) await tap(lone.px, lone.py); else await click(lone.px, lone.py); await settle(1700); const h = await x('decodeURIComponent(location.hash)');
        check(h.indexOf(lone.c) >= 0, (PHONE ? 'a tap' : 'a click') + ' just outside a city still opens it', 'the ' + lone.w + 'px bubble of ' + lone.c + ', pressed ' + (PHONE ? 14 : 4) + 'px off its edge → ' + h); }
    }
    await load();
    // who owns the area of each bubble with no pointer on the map
    await load();
    const cov = await x(`(() => { const out = []; for (const p of __cm.pins().filter(p => p.kind === 'visited' && p.opens)) { const b = __cm.box(p.c), r = b.w / 2; let own = 0, tot = 0; for (let dx = -r; dx <= r; dx += 0.5) for (let dy = -r; dy <= r; dy += 0.5) { if (Math.hypot(dx, dy) > r) continue; tot++; const e = document.elementFromPoint(b.x + dx, b.y + dy); if (e && e.closest('.cv-pin') === p.g) own++; } out.push({ c: p.city, own: Math.round(100 * own / tot) }); } return out.sort((a, b) => a.own - b.own); })()`);
    const low = cov.filter(c => c.own < 60);
    say('info', 'work dots and neighbours still sit on the big bubbles (' + (low.map(c => c.c + ' shows ' + c.own + '% of its own disc').join(', ') || 'none under 60%') + '); the click rule above gives the city regardless');
  });

  // ── E. an opened city ──
  await section('an opened city', async () => {
    const view = `(() => { const svg = __cm.svg(), b = svg.getBoundingClientRect(); const br = document.querySelector('.cv-branch'); if (!br) return null; const bb = br.getBoundingClientRect();
      const mus = [...br.querySelectorAll('.cv-mus')].map(g => ({ name: __cm.t(g.querySelector('text')), page: g.style.cursor === 'pointer', tb: g.querySelector('text').getBoundingClientRect(), cb: g.querySelector('circle').getBoundingClientRect() }));
      const hits = new Set(); const ov = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 2 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 2;
      for (let i = 0; i < mus.length; i++) for (let j = 0; j < mus.length; j++) { if (i === j) continue; if (i < j && ov(mus[i].tb, mus[j].tb)) { hits.add(mus[i].name); hits.add(mus[j].name); } if (ov(mus[i].tb, mus[j].cb)) hits.add(mus[i].name); }
      const cityLabel = [...br.children].filter(e => e.tagName === 'text').pop(); const cl = cityLabel ? cityLabel.getBoundingClientRect() : null; const cityHidden = cl ? mus.filter(m => ov(m.tb, cl)).map(m => m.name) : [];
      return { vbw: Math.round(__cm.vb()[2] * 10) / 10, museums: mus.map(m => m.name), noPage: mus.filter(m => !m.page).length, collide: [...hits], cityLabel: cityLabel ? __cm.t(cityLabel) : '', cityHidden, dots: br.querySelectorAll('.cv-wishpin').length, share: Math.round(100 * (Math.min(bb.right, b.right) - Math.max(bb.left, b.left)) * (Math.min(bb.bottom, b.bottom) - Math.max(bb.top, b.top)) / (b.width * b.height)), size: Math.round(bb.width) + 'x' + Math.round(bb.height), frame: Math.round(b.width) + 'x' + Math.round(b.height), rest: document.querySelectorAll('.cv-pin').length, hash: location.hash, legend: [...document.querySelectorAll('.cv-map-legend span')].map(s => __cm.t(s)).join(' | '), btns: [...document.querySelectorAll('.cv-map-zoom button')].map(e => __cm.t(e) + ' "' + e.title + '"') }; })()`;
    for (const city of ['Paris', 'Tokyo']) {
      await load(); const before = await x("(() => { const p = __cm.pin(" + J(city) + "); return p ? { museums: p.museums, seen: p.seen, toSee: p.toSee } : null; })()");
      if (!before) { say('info', city + ' is not on the map'); continue; }
      await x('__cm.open(' + J(city) + ')'); await settle(2300);
      const v = await x(view); if (!v) { say('FINDING', city + ' did not open'); continue; }
      check(v.museums.length === before.museums, city + ': the opened city shows the museums its tooltip counts', 'tooltip "' + before.museums + ' museums" · drawn ' + v.museums.length + ' (' + v.museums.join(', ') + ')');
      say('info', city + ': ' + v.collide.length + ' of ' + v.museums.length + ' museum names run into another name or a museum dot' + (v.cityHidden.length ? ', and the name of the city is under ' + v.cityHidden.length + ' of them' : '') + ' · the fan takes ' + v.size + 'px of the ' + v.frame + 'px map (' + v.share + '%) — the fan is kept as it is, on the owner word of 2026-12-16');
      // what the dots are, here
      const dot = await x("(() => { const g = [...document.querySelectorAll('.cv-branch .cv-wishpin')].find(q => { const r = __cm.box(q.querySelector('circle')); const e = document.elementFromPoint(r.x, r.y); return e && e.closest('.cv-wishpin') === q; }); if (!g) return null; const b = __cm.box(g.querySelector('circle')); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w * 10) / 10 }; })()");
      if (dot && !PHONE) { await mv(dot.x - 20, dot.y - 20); await settle(100); await mv(dot.x, dot.y); await settle(900);
        const card = await x("__cm.t(document.querySelector('.cv-map-preview'))");
        check(/seen at/.test(card) && /seen here/.test(v.legend) && !/not yet met/.test(v.legend), city + ': the legend describes the dots of the opened city', v.dots + ' dots, works already seen (the card ends "' + card.slice(-42) + '") · legend: "' + v.legend + '"'); await mv(5, 5); }
      await shot('04-open-' + city.toLowerCase());
      { // the other face: what still waits in this city
        const sw = await x("(() => { const b = [...document.querySelectorAll('.cv-map-mode button')]; if (b.length < 2) return null; const r = b[1].getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), labels: b.map(e => __cm.t(e)), h: Math.round(r.height) }; })()");
        if (!sw) say('FINDING', city + ': an opened city has no switch to the works still to see there (' + before.toSee + ' of them)');
        else { const vb0 = await x("__cm.vb().map(n => Math.round(n * 100) / 100).join(' ')");
          if (PHONE) await tap(sw.x, sw.y); else await click(sw.x, sw.y); await settle(2300);
          const vb1 = await x("__cm.vb().map(n => Math.round(n * 100) / 100).join(' ')");
          const t = await x(view); const hash = await x('decodeURIComponent(location.hash)');
          // hover a dot nothing is drawn over; the lens can still slide a name under the pointer, so try a few
          let card = ''; const cands = PHONE ? [] : await x("[...document.querySelectorAll('.cv-branch .cv-wishpin')].map(q => __cm.box(q.querySelector('circle'))).filter(r => { const e = document.elementFromPoint(r.x, r.y); return e && e.closest('.cv-wishpin'); }).slice(0, 40).filter((r, n) => n % 5 === 0).map(r => ({ x: Math.round(r.x), y: Math.round(r.y) }))");
          for (const d2 of cands) { await mv(d2.x - 20, d2.y - 20); await settle(100); await mv(d2.x, d2.y); await settle(800); card = await x("__cm.t(document.querySelector('.cv-map-preview'))"); await mv(5, 5); await settle(150); if (card) break; }
          const shown = +((sw.labels[1].match(/([0-9,]+)$/) || [])[1] || '0').replace(/,/g, '');
          check(shown === before.toSee && t && t.dots > 0 && /not yet met/.test(t.legend) && (PHONE || /to see at/.test(card)) && /[/]2$/.test(hash), city + ': the switch shows the works still to see there', sw.labels.join(' | ') + ' (the bubble said ' + before.toSee + ' still to see) → ' + hash + ' · ' + (t ? t.dots + ' dots at ' + t.museums.length + ' venues' : 'nothing') + (card ? ' · the card ends "' + card.slice(-40) + '"' : '') + ' · legend: "' + (t ? t.legend : '') + '"');
          await shot('04b-tosee-' + city.toLowerCase());
          { // back again, then once more after a zoom made by hand: the frame is the reader's, not the switch's
            const flick = async (i) => { const b = await x("(() => { const r = [...document.querySelectorAll('.cv-map-mode button')][" + i + "].getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()"); if (PHONE) await tap(b.x, b.y); else await click(b.x, b.y); await settle(1500); return x("__cm.vb().map(n => Math.round(n * 100) / 100).join(' ')"); };
            const vb2 = await flick(0);
            await x("[...document.querySelectorAll('.cv-map-zoom button')].find(e => e.title === 'Zoom in').click()"); await settle(900); const z0 = await x("__cm.vb().map(n => Math.round(n * 100) / 100).join(' ')");
            const z1 = await flick(1);
            check(vb1 === vb0 && vb2 === vb0 && z1 === z0, city + ': flicking the switch leaves the map where it is', 'view "' + vb0 + '" → still to see "' + vb1 + '" → seen "' + vb2 + '" · after zooming in by hand "' + z0 + '" → still to see "' + z1 + '"'); }
          await cdp.send('Page.reload'); await cdp.waitFor("document.querySelectorAll('.cv-branch .cv-mus').length > 0", 60000); await settle(2500); await x(BOOT);
          const rl = await x("({ hash: decodeURIComponent(location.hash), face: document.querySelector('.cv-map-legend').dataset.of, focused: __cm.focused() })");
          check(rl.focused && rl.face === 'tosee', city + ': a reload keeps the city and the face', rl.hash + ' → open, showing "' + rl.face + '"');
          await load(); await x('__cm.open(' + J(city) + ')'); await settle(2300); }
      }
      if (city !== 'Paris') continue;
      say('info', 'controls while a city is open: ' + v.btns.join(' · '));
      // ways out
      await key('Escape', 'Escape', 27); await settle(900); const esc = !(await x('__cm.focused()'));
      if (esc) { await x("__cm.open('Paris')"); await settle(2000); }
      const sea = await x("(() => { const b = __cm.svg().getBoundingClientRect(); return { x: Math.round(b.left + 30), y: Math.round(b.bottom - 24) }; })()");
      if (PHONE) await tap(sea.x, sea.y); else await click(sea.x, sea.y); await settle(1100); const out = !(await x('__cm.focused()'));
      check(esc && out, 'an opened city closes the ways a reader tries first', 'Escape: ' + (esc ? 'closes' : 'does nothing') + ' · a ' + (PHONE ? 'tap' : 'click') + ' on the empty map: ' + (out ? 'closes' : 'does nothing') + ' · the ← button is the way out');
      if (!(await x('__cm.focused()'))) { await x("__cm.open('Paris')"); await settle(2200); }
      check(/paris/i.test(v.hash) || /paris/i.test(await x('decodeURIComponent(location.hash)')), 'the opened city is in the URL', '"' + (await x('location.hash')) + '" while Paris is open');
      const m = await x("(() => { const g = [...document.querySelectorAll('.cv-mus')].find(g => g.style.cursor === 'pointer'); const b = __cm.box(g.querySelector('circle')); return { x: Math.round(b.x), y: Math.round(b.y), name: __cm.t(g.querySelector('text')) }; })()");
      if (PHONE) await tap(m.x, m.y); else await click(m.x, m.y); await settle(1900);
      const went = await x('location.hash');
      if (!went.startsWith('#/museum')) { say('FINDING', (PHONE ? 'tapping' : 'clicking') + ' the museum "' + m.name + '" in an opened city went to "' + went + '"'); }
      else { await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.cv-pin, .cv-branch').length > 0", 30000); await settle(3200); await x(BOOT);
        check(await x('__cm.focused()'), 'Back from a museum returns to the city it was opened from', m.name + ' → ' + went + ' → Back lands on ' + ((await x('__cm.focused()')) ? 'Paris, open' : 'the whole world, nothing open')); }
    }
    await load(); const farName = await x("(__cm.pins().filter(p => p.kind === 'far').sort((a, b) => b.toSee - a.toSee)[0] || {}).city");
    await x('__cm.open(' + J(farName) + ')'); await settle(2300); const f = await x(view);
    if (f) say('info', 'a city not yet walked (' + farName + ') opens too: ' + f.museums.length + ' venues, ' + f.dots + ' works to see, ' + f.noPage + ' of the venues have no page to click through to · ' + f.size + 'px of the frame (' + f.share + '%)');
    await shot('05-open-far');
  });

  // ── F. zoom and pan ──
  await section('zoom and pan', async () => {
    await load();
    const b = await x("(() => { const r = __cm.svg().getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()");
    if (!PHONE) {
      const y0 = await x('Math.round(scrollY)'); await wheel(b.l + b.w / 2, b.t + b.h / 2, 480); await settle(700);
      const y1 = await x('Math.round(scrollY)'), vb1 = await x('__cm.vb().map(Math.round).join(" ")');
      check(y1 > y0, 'the wheel scrolls the page when the map cannot zoom out any further', 'fully zoomed out, wheel down over the map: page ' + y0 + 'px → ' + y1 + 'px, view ' + vb1 + ' — the map takes ' + Math.round(100 * b.h / H) + '% of the first screen');
      await load(); const p = await x("__cm.at('Paris')");
      let gaps = []; await x("(() => { window.__gaps = []; let last = performance.now(); const tick = (n) => { window.__gaps.push(n - last); last = n; if (window.__gaps.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()");
      for (let i = 0; i < 6; i++) { await wheel(p.x, p.y, -240); await cdp.sleep(90); } await settle(1100);
      gaps = await x('window.__gaps.slice()'); const worst = Math.round(Math.max(...gaps)), slow = gaps.filter(g => g > 50).length;
      const p2 = await x("__cm.at('Paris')"), z = await x('__cm.vb()');
      check(Math.hypot(p2.x - p.x, p2.y - p.y) < 6, 'the wheel zooms toward the pointer', 'six notches over Paris: it stays at (' + p2.x + ',' + p2.y + '), was (' + p.x + ',' + p.y + ') · view now ' + Math.round(z[2]) + ' wide (880 = the world)');
      check(worst < 120, 'zooming keeps up with the wheel', 'longest frame in the burst ' + worst + ' ms · ' + slow + ' frames over 50 ms');
      { // one notch at a time, deep in: between a notch's preview and the commit that follows it nothing may move
        const city = await x("(__cm.pins().filter(q => q.kind === 'visited' && q.opens).map(q => ({ c: q.city, n: document.querySelectorAll('.cv-wishpin[data-own=\"city:' + q.city + '\"]').length, b: __cm.box(q.c) })).filter(q => q.n >= 6 && q.b.x > 300 && q.b.x < innerWidth - 300 && q.b.y > 180 && q.b.y < 460).sort((a, b) => b.n - a.n)[0] || {}).c");
        if (!city) say('info', 'no city with a halo sits clear of the frame edge to test the commit');
        else { const snap = () => x("(() => { const q = __cm.pin(" + J(city) + "); if (!q) return null; const c = __cm.box(q.c); const dots = [...document.querySelectorAll('.cv-wishpin[data-own=\"city:" + city + "\"] circle')].map(d => { const r = __cm.box(d); return [r.x - c.x, r.y - c.y, r.w]; }); const t = q.g.querySelector('text'); const tb = t && getComputedStyle(t).visibility !== 'hidden' && +getComputedStyle(t).opacity > 0.3 ? __cm.box(t) : null; return { dots, lab: tb ? [tb.x - c.x, tb.y - c.y] : null, at: { x: Math.round(c.x), y: Math.round(c.y) } }; })()");
          let wd = 0, wl = 0, ws = 0, far = 0;
          for (let n = 0; n < 4; n++) { const s0 = await snap(); if (!s0) break; await wheel(s0.at.x, s0.at.y, -240); await cdp.sleep(70); const a = await snap(); await settle(900); const b = await snap(); if (!a || !b) break;
            for (let j = 0; j < Math.min(a.dots.length, b.dots.length); j++) { wd = Math.max(wd, Math.hypot(a.dots[j][0] - b.dots[j][0], a.dots[j][1] - b.dots[j][1])); ws = Math.max(ws, Math.abs(a.dots[j][2] - b.dots[j][2])); far = Math.max(far, Math.hypot(b.dots[j][0], b.dots[j][1])); }
            if (a.lab && b.lab) wl = Math.max(wl, Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1])); }
          check(wd < 1.5 && wl < 1.5 && ws < 0.8, 'nothing moves when a zoom locks in', city + ', four single notches: between the previewed notch and its commit a dot moved at most ' + wd.toFixed(1) + 'px (they stand up to ' + Math.round(far) + 'px out), changed size by ' + ws.toFixed(1) + 'px, the label moved ' + wl.toFixed(1) + 'px'); }
      }
      await shot('06-zoomed');
      const btn = await x("[...document.querySelectorAll('.cv-map-zoom button')].map(e => __cm.t(e) + ' \"' + e.title + '\"')");
      const resets = btn.filter(s => /Reset view/.test(s)).length;
      check(resets <= 1, 'each control on the map does one thing', btn.join(' · ') + ' — ' + resets + ' buttons are titled "Reset view"');
      for (let i = 0; i < 40; i++) { await wheel(p2.x, p2.y, -240); await cdp.sleep(40); } await settle(900);
      const zin = await x('__cm.vb()'); say('info', 'deepest zoom: view ' + Math.round(zin[2] * 10) / 10 + ' wide (' + Math.round(880 / zin[2]) + '×)');
      for (let i = 0; i < 70; i++) { await wheel(b.l + b.w * 0.75, b.t + b.h * 0.7, 240); await cdp.sleep(35); } await settle(1100);
      const zo = await x('__cm.vb().map(n => Math.round(n * 10) / 10)');
      check(Math.abs(zo[0] - 60) < 3 && Math.abs(zo[1] - 40) < 3, 'zooming all the way out returns to the whole world', 'zoomed in over Paris, out again elsewhere: view "' + zo.join(' ') + '" — home is "60 40 880 380"' + ((await x("document.querySelectorAll('.cv-map-zoom button').length")) < 4 ? ', and the ↺ button is gone because the width is back to 880' : ''));
      await shot('07-zoomed-out');
      // can the map be dragged off the frame?
      await load(); await wheel(b.l + b.w / 2, b.t + b.h / 2, -480); await settle(700);
      const sx = b.l + b.w * 0.5, sy = b.t + b.h * 0.5;
      for (let rep = 0; rep < 4; rep++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sx, y: sy, button: 'left', clickCount: 1 }); for (let i = 1; i <= 10; i++) { await mv(sx - i * 50, sy); await cdp.sleep(16); } await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sx - 500, y: sy, button: 'left', clickCount: 1 }); await settle(250); }
      const dv = await x('__cm.vb().map(Math.round)'); const landLeft = Math.max(0, Math.min(1000, dv[0] + dv[2]) - Math.max(0, dv[0]));
      check(landLeft / dv[2] > 0.3, 'dragging cannot lose the map', 'four long drags to the left: view "' + dv.join(' ') + '" — ' + Math.round(100 * landLeft / dv[2]) + '% of the frame still shows the world (it spans 0–1000)');
      await shot('08-dragged');
    } else {
      // a finger: does a vertical swipe that starts on the map move the page?
      const y0 = await x('Math.round(scrollY)'); const sx = Math.round(b.l + b.w / 2), sy = Math.round(b.t + b.h * 0.7);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx, y: sy - i * 22 }] }); await cdp.sleep(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(800);
      const y1 = await x('Math.round(scrollY)'), vb = await x('__cm.vb().map(Math.round).join(" ")');
      check(y1 > y0 + 40, 'a swipe up that starts on the map scrolls the page', 'page ' + y0 + 'px → ' + y1 + 'px · the map\'s view is now "' + vb + '" (home "60 40 880 380") · the map is ' + Math.round(b.w) + 'x' + Math.round(b.h) + 'px, ' + Math.round(100 * b.h / H) + '% of the screen');
    }
  });

  // ── G. under the map ──
  await section('under the map', async () => {
    await load();
    const u = await x(`(() => { const trips = [...document.querySelectorAll('.cv-trip-row')].map(r => ({ y: __cm.t(r.querySelector('.cv-trip-year')), c: __cm.t(r.querySelector('.cv-trip-cities')).split(' · ') }));
      const MD = ((window.CANVAS_ART_DATA || {}).museums) || {}; const byCity = {}; for (const m of (window.CANVAS_MUSEUMS || [])) { const d = MD[m.id]; if (!d || d.lat == null || !m.city) continue; (byCity[m.city] = byCity[m.city] || []).push([d.lat, d.lng]); } const cen = Object.entries(byCity).map(([c, l]) => ({ c, lat: l.reduce((s, q) => s + q[0], 0) / l.length, lng: l.reduce((s, q) => s + q[1], 0) / l.length })); const km = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371; }; const near = []; for (let i = 0; i < cen.length; i++) for (let j = i + 1; j < cen.length; j++) { const d = km(cen[i], cen[j]); if (d < 3) near.push(cen[i].c + ' / ' + cen[j].c + ' (' + Math.round(d * 10) / 10 + ' km apart)'); }
      const shows = [...document.querySelectorAll('.cv-show-row')]; const sh = document.querySelector('.cv-shows');
      const countries = [...document.querySelectorAll('.cv-pil-cchead')].map(b => ({ name: __cm.t(b.querySelector('.cv-pil-cityname')), meta: __cm.meta(b) }));
      const sum = countries.reduce((s, c) => s + +((c.meta.replace(/,/g, '').match(/([0-9]+) works?/) || [])[1] || 0), 0);
      const unplaced = [...document.querySelectorAll('.cv-pil-cityhead')].filter(b => /Home not known/.test(__cm.t(b))).map(b => +(__cm.t(b).match(/([0-9]+) works/) || [])[1])[0] || 0;
      return { trips, tripClick: [...document.querySelectorAll('.cv-trip-row, .cv-trip-row *')].filter(e => getComputedStyle(e).cursor === 'pointer').length, near, shows: shows.length, showLinks: shows.filter(r => r.tagName === 'A').length, showsH: sh ? Math.round(sh.getBoundingClientRect().height) : 0, docH: document.documentElement.scrollHeight, countries: countries.length, sum, unplaced, total: __cm.t(document.querySelector('.cv-pil-total')), first: countries[0] }; })()`);
    say('info', 'the trip strip: ' + u.trips.length + ' years, ' + u.trips.reduce((s, r) => s + r.c.length, 0) + ' city mentions, ' + (await x("document.querySelectorAll('.cv-trip-city').length")) + ' of them buttons that open the city on the map');
    const tripCities = new Set(u.trips.flatMap(r => r.c));
    const dup = u.near.filter(pair => pair.replace(/ \(.*$/, '').split(' / ').every(c => tripCities.has(c)));
    check(u.near.length === 0, 'each walked city is one place', 'cities under two names, going by the coordinates of their museums: ' + (u.near.join(' · ') || 'none') + (dup.length ? ' — both names are in the trip strip' : ''));
    say('info', 'exhibitions: ' + u.shows + ' rows, ' + u.showLinks + ' of them link to the wall (the rest have no work logged) · ' + u.showsH + 'px, ' + Math.round(100 * u.showsH / u.docH) + '% of the page, between the map and the to-see list');
    check(String(u.total).replace(/,/g, '').includes(String(u.sum + u.unplaced)), 'the to-see list adds up', u.countries + ' countries sum to ' + u.sum + ' + ' + u.unplaced + ' with no known home = ' + (u.sum + u.unplaced) + ' · "' + u.total + '"');
    // open the first country, its first city, then a work, and come Back
    await x("document.querySelector('.cv-pil-cchead').click()"); await settle(900);
    const c1 = await x("(() => { const co = document.querySelector('.cv-pil-country'); const heads = [...co.querySelectorAll('.cv-pil-city > .cv-pil-cityhead')]; const meta = __cm.meta(co.querySelector('.cv-pil-cchead')); const s = heads.reduce((n, b) => n + +((__cm.meta(b).match(/([0-9]+) works?/) || [])[1] || 0), 0); return { cities: heads.length, says: +(meta.match(/([0-9]+) cit/) || [])[1], works: +(meta.match(/([0-9]+) works?/) || [])[1], sum: s, name: __cm.t(co.querySelector('.cv-pil-cityname')) }; })()");
    check(c1.cities === c1.says && c1.sum === c1.works, 'a country opens to the cities and works its row counts', c1.name + ': row says ' + c1.works + ' works in ' + c1.says + ' cities · opened: ' + c1.cities + ' cities holding ' + c1.sum);
    await x("document.querySelector('.cv-pil-country .cv-pil-city > .cv-pil-cityhead').click()"); await settle(1200);
    const reel = await x("(() => { const c = document.querySelector('.cv-pil-country .cv-pil-city'); const tiles = c.querySelectorAll('.cv-reel-wrap a, .cv-reel-wrap [role=button], .cv-reel-wrap button, .cv-reel-wrap img'); const says = +((__cm.meta(c.querySelector('.cv-pil-cityhead')).match(/([0-9]+) works?/) || [])[1] || 0); const venues = [...c.querySelectorAll('.cv-pil-venuename')].map(v => +((__cm.t(v).match(/· ([0-9]+)$/) || [])[1] || 0)); const first = c.querySelector('.cv-reel-wrap img, .cv-reel-wrap a'); if (first) first.scrollIntoView({ block: 'center' }); return { says, venueSum: venues.reduce((a, b) => a + b, 0), venues: venues.length, tiles: tiles.length, y: Math.round(scrollY) }; })()");
    check(reel.says === reel.venueSum, 'a city opens to the venues and works its row counts', 'row says ' + reel.says + ' · ' + reel.venues + ' venues holding ' + reel.venueSum);
    await settle(600); const y0 = await x('Math.round(scrollY)');
    const tile = await x("(() => { const e = document.querySelector('.cv-pil-country .cv-pil-city .cv-reel-wrap img') || document.querySelector('.cv-pil-country .cv-pil-city .cv-reel-wrap a'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()");
    if (tile) { if (PHONE) await tap(tile.x, tile.y); else await click(tile.x, tile.y); await settle(1800); const went = await x('location.hash');
      if (!went.startsWith('#/work')) say('FINDING', 'a work in the to-see list did not open its page (went to "' + went + '")');
      else { await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.cv-pin').length > 20", 30000); await settle(3500); await x(BOOT);
        const bk = await x("({ y: Math.round(scrollY), open: document.querySelectorAll('.cv-pil-cityhead[data-on=\"true\"]').length })");
        check(bk.open > 0 && Math.abs(bk.y - y0) < 150, 'Back from a work returns to the open list and the same place', 'left at ' + y0 + 'px with a country and a city open · back at ' + bk.y + 'px with ' + bk.open + ' rows open'); } }
  });

  // ── H. layout ──
  await section('layout at ' + W + 'px', async () => {
    await load();
    const l = await x(`(() => { const view = document.querySelector('.cv-map'); const b = __cm.svg().getBoundingClientRect(); const dots = [...document.querySelectorAll('.cv-wishpin circle')].map(c => c.getBoundingClientRect().width).filter(w => w > 0).sort((a, b) => a - b); const bub = __cm.pins().map(p => p.c.getBoundingClientRect().width).sort((a, b) => a - b);
      const small = [...view.querySelectorAll('button, a')].map(e => ({ e, r: e.getBoundingClientRect() })).filter(q => q.r.width > 0 && (q.r.height < 24 || q.r.width < 24)); const sc = {}; small.forEach(q => { const k = q.e.tagName.toLowerCase() + '.' + (String(q.e.className).split(' ')[0] || q.e.parentElement.className.split(' ')[0]) + ' ~' + Math.round(q.r.width) + 'x' + Math.round(q.r.height); sc[k] = (sc[k] || 0) + 1; });
      const clipped = [...view.querySelectorAll('*')].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && e.clientWidth > 0).map(e => __cm.t(e).slice(0, 40));
      const lg = document.querySelector('.cv-map-legend'); return { map: Math.round(b.width) + 'x' + Math.round(b.height), dot: dots.length ? [Math.round(dots[0] * 10) / 10, Math.round(dots[Math.floor(dots.length / 2)] * 10) / 10, Math.round(dots[dots.length - 1] * 10) / 10] : [], bub: [Math.round(bub[0] * 10) / 10, Math.round(bub[Math.floor(bub.length / 2)] * 10) / 10, Math.round(bub[bub.length - 1] * 10) / 10], under6: bub.filter(w => w < 6).length, bubs: bub.length, small: Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => v + '× ' + k), clipped: clipped.slice(0, 4), side: document.documentElement.scrollWidth - innerWidth, legendFont: lg ? getComputedStyle(lg).fontSize : '', zoomBtn: [...document.querySelectorAll('.cv-map-zoom button')].map(e => Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)).join(' ') }; })()`);
    say('info', 'map ' + l.map + ' · city bubbles ' + l.bub.join(' / ') + 'px across (smallest / median / biggest), ' + l.under6 + ' of ' + l.bubs + ' under 6px · work dots ' + l.dot.join(' / ') + 'px · zoom buttons ' + l.zoomBtn + ' · legend type ' + l.legendFont);
    check(l.side <= 0, 'no sideways scroll', l.side + 'px');
    check(l.clipped.length === 0, 'no text is cut off with an ellipsis', l.clipped.join(' · '));
    if (PHONE) { const chips = await x("[...document.querySelectorAll('.cv-map-regions button')].map(b => __cm.t(b))");
      if (chips.length < 2) say('FINDING', 'a phone has no region chips under its map'); else { await x("[...document.querySelectorAll('.cv-map-regions button')][1].click()"); await settle(900); const v = await x('__cm.vb().map(Math.round)'); const big = await x("Math.round(Math.max(...__cm.pins().map(p => p.c.getBoundingClientRect().width)) * 10) / 10");
        check(v[2] < 400, 'a region chip flies the map there', chips.join(' · ') + ' — "' + chips[1] + '" → view ' + v.join(' ') + ', biggest city bubble now ' + big + 'px'); await x("document.querySelector('.cv-map-regions button').click()"); await settle(700); }
      const mb = l.map.split('x'); check(+mb[1] >= 180, 'the map is tall enough to aim at on a phone', l.map + 'px'); }
    if (PHONE) check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ') || 'all 24px or more'); else say('info', 'controls under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    await shot('09-layout');
  });

  // ── I. keyboard ──
  await section('keyboard', async () => {
    const k = await x("(() => { const f = (sel) => { const a = [...document.querySelectorAll(sel)]; return a.filter(e => e.tabIndex >= 0).length + ' of ' + a.length; }; return { pins: f('.cv-pin'), dots: f('.cv-wishpin'), zoom: f('.cv-map-zoom button'), rows: f('.cv-pil-cityhead'), shows: f('a.cv-show-row'), strip: document.querySelectorAll('.cv-trip-city').length }; })()");
    await x("(() => { const b = document.querySelector('.cv-trip-city'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus(); } })()"); await settle(400);
    const name = await x("document.activeElement && document.activeElement.classList.contains('cv-trip-city') ? __cm.t(document.activeElement) : ''");
    await enter(); await settle(2200);
    const opened = await x("({ hash: decodeURIComponent(location.hash), focused: __cm.focused() })");
    await key('Escape', 'Escape', 27); await settle(1100); const closed = !(await x('__cm.focused()'));
    check(!!name && opened.focused && closed, 'a city can be opened and closed from the keyboard', 'the trip strip holds ' + k.strip + ' city buttons: Enter on "' + name + '" → ' + opened.hash + (opened.focused ? ', open' : ', NOT open') + ' · Escape ' + (closed ? 'closes it' : 'does nothing') + ' · (bubbles ' + k.pins + ' and work dots ' + k.dots + ' take no focus, by design; list rows ' + k.rows + ', exhibition links ' + k.shows + ')');
  });

  // ── J. at rest ──
  await section('at rest', async () => {
    await load(); await settle(2000);
    let trace = []; cdp.on((m) => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
    const done = new Promise(res => cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await settle(2000); await cdp.send('Tracing.end'); await done;
    const by = {}; for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; const o = by[e.name] || (by[e.name] = { n: 0, ms: 0 }); o.n++; o.ms += e.dur / 1000; }
    const paint = by.Paint || { n: 0, ms: 0 }, fn = by.FunctionCall || { n: 0, ms: 0 };
    check(paint.n < 10, 'an idle map leaves the main thread alone', '2 s idle: ' + paint.n + ' paints (' + Math.round(paint.ms) + ' ms) · script ' + Math.round(fn.ms) + ' ms in ' + fn.n + ' calls');
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
