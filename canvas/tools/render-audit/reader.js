// Rendered audit: the work reader (#/work/<id>), the study tour (#/study/<id>) and the two zoom
// viewers (DeepZoom over OpenSeadragon, and the plain Zoom it falls back to), section by section.
// Usage: node reader.js <width> <height> <outDir>        (CDP_PORT=9335 … for another browser)
// Needs: the repo root served on 127.0.0.1:8765 (node rotation/tools/render-audit/serve.js . 8765)
// and a headless Chrome with --remote-debugging-port. Same contract as map.js: press each control
// with real mouse / touch / key input, then ask whether the page did what the control says and
// whether what it shows agrees with the data (recounted in the page from the app's own globals).
// Lines are ok / FINDING / info; it reports and exits 0. Sections run on their own.
// Tile servers are outside our control: a deep zoom whose tiles do not arrive is `info`, unless the
// page then strands the visitor (blank panel, no way out).
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/reader';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('../../../rotation/tools/render-audit/cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = []; let blocking = false, blockedErrs = 0;
  cdp.on(m => { if (blocking && (m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error'))) { blockedErrs++; return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer|deoptimised the styling/.test(t)) errors.push(t); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 500) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const press = async (px, py, n = 1) => { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: n }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: n }); };
  const click = async (px, py) => { await mv(px - 40, py - 30); await settle(60); await mv(px, py); await settle(120); await press(px, py); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const hit = (p) => PHONE ? tap(p.x, p.y) : click(p.x, p.y);
  const wheel = (px, py, dy) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: px, y: py, deltaX: 0, deltaY: dy });
  const drag = async (x0, y0, x1, y1) => { await mv(x0, y0); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1 }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8, button: 'left', buttons: 1 }); await cdp.sleep(30); } await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', clickCount: 1 }); };
  const swipe = async (x0, y0, x1, y1) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] }); await cdp.sleep(30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const pinch = async (cx, cy, d0, d1) => { const pts = (d) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + (d1 - d0) * i / 8) }); await cdp.sleep(30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const enter = async () => { await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: String.fromCharCode(13) }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await cdp.sleep(140); };
  const key = async (k, code, vk, mods) => { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods || 0 }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods || 0 }); await cdp.sleep(140); };
  const esc = () => key('Escape', 'Escape', 27);
  const tab = (shift) => key('Tab', 'Tab', 9, shift ? 8 : 0);
  const back = async () => { const h = await cdp.send('Page.getNavigationHistory'); const e = h.entries[h.currentIndex - 1]; if (e) await cdp.send('Page.navigateToHistoryEntry', { entryId: e.id }); await settle(1200); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const J = (v) => JSON.stringify(v);
  const hash = () => x('decodeURIComponent(location.hash)');
  const short = (s, n = 70) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  // ── page helpers, recounting from the app's own globals ──
  const BOOT = `(() => { const rd = window.__rd = {
    t: (e) => (e ? e.textContent : '').replace(/\\s+/g, ' ').trim(),
    n: (s) => String(s == null ? '' : s).replace(/\\s+/g, ' ').trim(),
    box: (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: Math.round(b.width), h: Math.round(b.height), l: b.left, t: b.top, r: b.right, b: b.bottom }; },
    vis: (e) => { if (!e) return false; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; },
    // raw markup that should never reach a visitor's eyes
    raw: (s) => { const m = String(s || '').match(/\\*\\*[^*\\s,.;:)]|(^|\\s)\\*[^*\\s][^*]{0,60}\\*(?=[\\s.,;:]|$)|(^|[\\s(])_[^_\\s][^_]{0,60}_(?=[\\s.,;:)]|$)|\\\\n|\\[\\[|\\]\\]|<\\/?[a-z]+[ >]|&[a-z]+;|\\[object |\\bNaN\\b/); return m ? m[0].trim() : ''; },
    // 2026-12-17: the page renders a *word* pair as emphasis and a blank line as a paragraph break
    // (cvProse) — this is the data text as a visitor should read it, to compare against the screen
    em: /(^|[\\s(\\[“"‘'—–-])\\*([^*\\s](?:[^*\\n]{0,120}?[^*\\s])?)\\*(?=$|[\\s.,;:!?)\\]”"’'—–-])/g,
    plain: (s) => rd.n(String(s == null ? '' : s).replace(rd.em, '$1$2')),
    ems: (s) => [...String(s == null ? '' : s).matchAll(rd.em)].map(m => m[2]),
    paras: (s) => String(s == null ? '' : s).split(/\\n[ \\t]*\\n/).filter(p => p.trim()).length,
    I: () => window.CANVAS_INSPECT || {}, A: () => window.CANVAS_ART_ABOUT || {},
    W: (id) => { const w = WORK_BY_ID[id]; return w ? enrich(w) : null; },
    stops: (id) => ((rd.I()[id] || {}).deeper || []).filter(c => typeof c.x === 'number' && typeof c.y === 'number' && typeof c.w === 'number' && typeof c.h === 'number'),
    // where an internal href leads, and whether that exists
    resolve: (href) => { const h = decodeURIComponent(href).replace(/^#\\/?/, ''); const [v, id] = h.split('?')[0].split('/');
      if (v === 'work' || v === 'study') return !!WORK_BY_ID[id]; if (v === 'museum') return !!MUS_BY_ID[id];
      if (v === 'artist') return WORKS.some(w => w.artistId === id); if (v === 'wall' || v === '' || v === 'map' || v === 'museums' || v === 'artists' || v === 'portrait') return true; return false; },
    workId: () => decodeURIComponent(location.hash).replace(/^#\\/(work|study)\\//, '').split('?')[0],
    reader: () => { const r = document.querySelector('.cv-reader'); if (!r) return null; const id = rd.workId(); const w = rd.W(id); if (!w) return { id, unknown: true };
      const read = rd.A()[id] || null, insp = rd.I()[id] || null, hero = r.querySelector('img.hero');
      const links = [...r.querySelectorAll('.cv-r-links > *')].map(e => ({ tag: e.tagName, t: rd.t(e), href: e.getAttribute('href') || '' }));
      const internal = [...r.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href'));
      const txt = r.querySelector('.cv-r-read-txt');
      return { id, title: rd.t(r.querySelector('.cv-r-title')), expTitle: rd.n(w.title.replace(/^TBC — /, '')), meta: rd.t(r.querySelector('.cv-r-meta')),
        artist: rd.n(w.artist.replace(/\\s*\\(.*\\)$/, '')), year: w.year ? String(w.year) : '', life: (w.artistData && w.artistData.born) ? String(w.artistData.born) : '',
        hasImg: !!w.img, hero: !!hero, heroOk: !!(hero && hero.complete && hero.naturalWidth > 0), heroDone: !!(hero && hero.complete), heroSrc: hero ? hero.currentSrc.slice(0, 90) : '',
        chips: [...r.querySelectorAll('.cv-chips > *')].map(rd.t), wish: !!w.wish, conf: w.seenConfidence || '', floored: !!w.floored,
        hasRead: !!read, hasDeep: !!(read && read.deep), readBox: !!r.querySelector('.cv-r-read'), readTxt: rd.t(txt), readBy: rd.t(r.querySelector('.cv-r-read-by')),
        about: read ? rd.plain(read.about) : '', deep: read ? rd.plain(read.deep) : '', noimg: rd.t(r.querySelector('.cv-r-noimg')),
        dialog: (r.getAttribute('role') || '') + '/' + (r.getAttribute('aria-modal') || ''), tiers: [...r.querySelectorAll('.cv-r-tiers button')].map(b => rd.t(b) + (b.dataset.on === 'true' ? '*' : '')),
        hasInsp: !!insp, studyChip: !!r.querySelector('.cv-chip-study'), osd: !!resolveOSDSource(w), deepBtn: links.some(l => /Deep zoom/.test(l.t)),
        qidLink: links.some(l => /^Wikidata/.test(l.t)), qidOk: !!(w.qid && /^Q\\d+$/.test(w.qid)), links: links.map(l => l.t),
        pal: r.querySelectorAll('.cv-pal i').length, palData: ((window.CANVAS_PALETTE || {})[id] || []).length,
        venues: [...r.querySelectorAll('a.cv-r-venue')].filter(a => !a.closest('.cv-r-home')).map(a => a.getAttribute('href')), venueData: w.venues.map(v => v.id),
        internal, bad: internal.filter(h => !rd.resolve(h)), raw: rd.raw(rd.t(r.querySelector('.cv-r-body'))),
        empty: [...r.querySelectorAll('.cv-r-sec, .cv-r-read-txt, .cv-r-title')].filter(e => !rd.t(e)).length,
        refs: [...r.querySelectorAll('a.cv-ref')].map(a => a.getAttribute('href')),
        scrollTop: Math.round(r.scrollTop), sel: getComputedStyle(txt || r).userSelect };
    },
    study: () => { const s = document.querySelector('.cv-study'); if (!s) return null; const id = rd.workId(); const w = rd.W(id); const insp = rd.I()[id] || null;
      const secs = [...s.querySelectorAll('.cv-study-sec')].map(e => ({ h: rd.t(e.querySelector('.cv-study-sec-h span')), txt: rd.t(e.querySelector('.cv-study-sec-txt')), look: !!e.querySelector('.cv-study-look') }));
      const chips = [...s.querySelectorAll('.cv-study-tour .cv-osd-chip')].map(rd.t);
      const LBL = { see: 'What you see', about: "What it's about", craft: 'Why it sings', context: 'The moment' };
      const expLens = insp ? ['see', 'about', 'craft', 'context'].filter(k => insp[k]).map(k => LBL[k]) : [];
      const deeper = insp ? (insp.deeper || []) : [];
      const internal = [...s.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href'));
      const rules = [...s.querySelectorAll('.cv-study-chaprule')].map(rd.t);
      const besideP = rules.includes('beside') ? [...s.querySelectorAll('.cv-study-chaprule')].find(e => rd.t(e) === 'beside').nextElementSibling : null;
      return { id, title: rd.t(s.querySelector('.cv-study-title')), expTitle: w ? rd.n(w.title.replace(/^TBC — /, '')) : '', meta: rd.t(s.querySelector('.cv-study-meta')), artist: w ? rd.n(w.artist.replace(/\\s*\\(.*\\)$/, '')) : '', year: w && w.year ? String(w.year) : '',
        hasInsp: !!insp, empty: rd.t(s.querySelector('.cv-study-empty')), secs, expLens, nDeeper: deeper.length, nStops: rd.stops(id).length, chips,
        lbl: rd.t(s.querySelector('.cv-study-arrow-lbl')), on: rd.t(s.querySelector('.cv-study-sec-on .cv-study-sec-h span')),
        beside: besideP ? rd.t(besideP) : '', besideData: insp ? rd.plain(insp.beside) : '', besideRefs: besideP ? [...besideP.querySelectorAll('a.cv-ref')].map(a => a.getAttribute('href')) : [],
        internal, bad: internal.filter(h => !rd.resolve(h)), raw: rd.raw(rd.t(s.querySelector('.cv-study-body'))),
        err: rd.t(s.querySelector('.cv-osd-err')), emptySecs: secs.filter(q => !q.txt).map(q => q.h) };
    },
    viewer: (sel) => { const el = document.querySelector(sel); if (!el || !window.OpenSeadragon) return null; try { return OpenSeadragon.getViewer(el) || null; } catch (e) { return null; } },
    vstate: (sel) => { const v = rd.viewer(sel); if (!v) return { v: false }; const it = v.world.getItemAt(0); const b = v.viewport.getBounds(true);
      return { v: true, items: v.world.getItemCount(), loaded: !!(it && it.getFullyLoaded && it.getFullyLoaded()), zoom: v.viewport.getZoom(true), b: { x: b.x, y: b.y, w: b.width, h: b.height }, size: it ? [Math.round(it.getContentSize().x), Math.round(it.getContentSize().y)] : null }; },
    // does the viewer frame the stop's region? (fitBounds may stop short at the max zoom ratio)
    frames: (sel, a) => { const v = rd.viewer(sel); if (!v) return null; const it = v.world.getItemAt(0); if (!it) return null; const s = it.getContentSize(); const r = v.viewport.imageToViewportRectangle(a.x * s.x, a.y * s.y, a.w * s.x, a.h * s.y); const b = v.viewport.getBounds(true);
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2, tol = 0.02 * Math.max(b.width, b.height);
      const contains = r.x >= b.x - tol && r.y >= b.y - tol && r.x + r.width <= b.x + b.width + tol && r.y + r.height <= b.y + b.height + tol;
      const centred = Math.abs(cx - (b.x + b.width / 2)) < 0.12 * b.width && Math.abs(cy - (b.y + b.height / 2)) < 0.12 * b.height;
      const tight = Math.max(r.width / b.width, r.height / b.height);
      return { contains, centred, tight: Math.round(tight * 100) / 100, atMax: v.viewport.getZoom(true) >= v.viewport.getMaxZoom() * 0.97 }; },
    // an input inside a label is hit through the whole label (2026-12-17), so the label's box is the target
    small: (root) => [...root.querySelectorAll('button, a[href], [role=button], input, label')].filter(rd.vis).map(e => ({ e, b: (e.tagName === 'INPUT' && e.closest('label')) ? e.closest('label').getBoundingClientRect() : e.getBoundingClientRect() })).filter(q => q.b.width < 24 || q.b.height < 24).map(q => (rd.t(q.e) || q.e.getAttribute('aria-label') || q.e.tagName).slice(0, 24) + ' ' + Math.round(q.b.width) + 'x' + Math.round(q.b.height)),
    // the panel's own width only: a page beneath that is a few px too wide is the page's matter (reported as info)
    pageWide: () => { const d = document.documentElement; return d.scrollWidth > d.clientWidth + 1 ? d.scrollWidth + ' > ' + d.clientWidth + ' (' + [...document.querySelectorAll('#cv-main *, .cv-head *')].filter(e => e.getBoundingClientRect().right > d.clientWidth + 1 && !e.closest('[style*="overflow"], .cv-reel, .cv-osd-tour') && getComputedStyle(e.parentElement).overflowX === 'visible').slice(0, 3).map(e => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]).join(', ') + ')' : ''; },
    overflow: () => { const out = []; for (const sel of ['.cv-reader', '.cv-study-pane', '.cv-study']) { const e = document.querySelector(sel); if (e) { out.push({ who: sel, sw: e.scrollWidth, cw: e.clientWidth }); const r = e.getBoundingClientRect(); const vw = document.documentElement.clientWidth; if (r.right > vw + 1 || r.left < -1) out.push({ who: sel + ' box', sw: Math.round(r.right), cw: vw }); } } return out.filter(o => o.sw > o.cw + 1); },
    focusDesc: () => { const a = document.activeElement; if (!a || a === document.body) return 'body'; return (a.tagName.toLowerCase() + (a.className && typeof a.className === 'string' ? '.' + a.className.split(' ')[0] : '') + ' "' + (rd.t(a) || a.getAttribute('aria-label') || '').slice(0, 30) + '"' + (a.closest('.cv-reader') ? ' (in reader)' : a.closest('.cv-study') ? ' (in study)' : '')); },
  }; })()`;

  const pageUp = async (h, cond) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/' + h });
      const ok = await cdp.waitFor(cond || "document.querySelectorAll('.cv-card').length > 10", attempt === 1 ? 60000 : 90000);
      if (ok) { await cdp.waitFor('!!(window.CANVAS_INSPECT && window.CANVAS_ART_ABOUT)', 30000); await settle(1500); await x(BOOT); await mv(3, 3); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts: #/' + h + ')'); return false;
  };
  // open a work as a link would (a hash change), wait for the reader to show that work
  const openWork = async (id) => { await x('location.hash = ' + J('#/work/' + id)); return cdp.waitFor("(() => { const s = __rd.reader(); return s && s.title === s.expTitle; })()", 8000); };
  const heroWait = () => cdp.waitFor("(() => { const h = document.querySelector('.cv-reader img.hero'); return !h || h.complete; })()", 10000);
  const at = (sel, root) => x(`(() => { const e = ${root ? `document.querySelector(${J(root)}).querySelector(${J(sel)})` : `document.querySelector(${J(sel)})`}; if (!e || !__rd.vis(e)) return null; return __rd.box(e); })()`);
  const atVis = async (sel) => { await x(`(() => { const e = document.querySelector(${J(sel)}); if (e) e.scrollIntoView({ block: 'center' }); })()`); await settle(350); return at(sel); };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE, maxTouchPoints: PHONE ? 5 : 1 });
  await cdp.send('Network.setBlockedURLs', { urls: [] });

  const t0 = Date.now(); await pageUp('');
  console.log('== Canvas reader, study and zoom at ' + W + 'px (wall up ' + (Date.now() - t0) + ' ms after navigation)');

  // ── the works picked on purpose ──
  const C = await x(`(() => { const I = __rd.I(), A = __rd.A(); const all = WORKS.map(w => enrich(w));
    const by = (f, s) => { const l = all.filter(f); if (s) l.sort(s); return l.length ? l[0].id : null; };
    const st = (w) => __rd.stops(w.id).length;
    return {
      full: by(w => I[w.id] && A[w.id] && A[w.id].deep && w.hires && w.hires.iiif && w.img && st(w) >= 3) || by(w => I[w.id] && A[w.id] && resolveOSDSource(w) && w.img),
      readOnly: by(w => A[w.id] && A[w.id].deep && !I[w.id] && w.img && !w.wish),
      readNoDeep: by(w => A[w.id] && !A[w.id].deep && !I[w.id] && w.img),
      neither: by(w => !A[w.id] && !I[w.id] && w.img && !w.wish),
      wish: by(w => w.wish && w.img && !I[w.id]),
      noImg: by(w => !w.img && !w.wish) || by(w => !w.img),
      noImgTour: by(w => !w.img && I[w.id]),
      long: by(() => true, (a, b) => b.title.length - a.title.length),
      most: by(w => I[w.id] && w.img, (a, b) => st(b) - st(a)),
      fewest: by(w => I[w.id] && w.img, (a, b) => st(a) - st(b)),
      withRef: by(w => A[w.id] && A[w.id].refs && !I[w.id]) || by(w => A[w.id] && A[w.id].refs),
      besideRef: by(w => I[w.id] && Array.isArray(I[w.id].refs) && I[w.id].refs.length && w.img && I[w.id].beside && I[w.id].refs.some(r => WORK_BY_ID[r.id] && I[w.id].beside.indexOf(r.text) >= 0)),
      stats: { works: all.length, img: all.filter(w => w.img).length, reads: Object.keys(A).length, readNoDeep: Object.values(A).filter(r => !r.deep).length, tours: Object.keys(I).length,
        wish: all.filter(w => w.wish).length, wishConf: all.filter(w => w.wish && w.seenConfidence).length, wishNoConf: all.filter(w => w.wish && !w.seenConfidence).length, seenNoConf: all.filter(w => !w.wish && !w.seenConfidence).length,
        noImg: all.filter(w => !w.img).length, noImgTour: all.filter(w => !w.img && I[w.id]).length, noImgRead: all.filter(w => !w.img && A[w.id]).length,
        orphanTours: Object.keys(I).filter(k => !WORK_BY_ID[k]).length, orphanReads: Object.keys(A).filter(k => !WORK_BY_ID[k]).length, mostN: 0 } }; })()`);
  const nStops = async (id) => id ? x('__rd.stops(' + J(id) + ').length') : 0;
  const PROSE = { em: [], breaks: [] };   // filled by the data section, proved on screen after it
  const titleOf = async (id) => id ? x('(WORK_BY_ID[' + J(id) + '] || {}).title || ""') : '';
  say('info', C.stats.works + ' works · ' + C.stats.img + ' with an image · ' + C.stats.reads + ' reads (' + C.stats.readNoDeep + ' with no Interpretation) · ' + C.stats.tours + ' tours · ' + C.stats.wish + ' not yet seen (' + C.stats.wishNoConf + ' of them with no seenConfidence, which carry no seen chip)');
  for (const k of ['full', 'readOnly', 'readNoDeep', 'neither', 'wish', 'noImg', 'noImgTour', 'long', 'most', 'fewest', 'withRef', 'besideRef'])
    say('info', 'case ' + k.padEnd(10) + (C[k] ? C[k] + ' — "' + short(await titleOf(C[k]), 60) + '"' + (/most|fewest/.test(k) ? ' · ' + await nStops(C[k]) + ' stops' : '') : 'none in the data'));

  // ── data-wide: what the reader and the tour will be handed ──
  await section('the data the pages are handed', async () => {
    // 2026-12-17: a *word* pair and a blank line are formatted by the page (cvProse); the data check
    // lists them (info) and the section "prose the page formats" proves them on screen. Any OTHER
    // raw markup, or a lone line break, is still a finding.
    const d = await x(`(() => { const I = __rd.I(), A = __rd.A(); const out = { regionsOut: [], regionsZero: [], noAnchor: [], refBadId: [], refNoText: [], refTwice: [], raw: [], emptyField: [], breaks: [], em: [], lone: [] };
      const nl = (where, t) => { if (typeof t !== 'string') return; if (/\\n[ \\t]*\\n/.test(t)) out.breaks.push(where); if (/\\n/.test(t.replace(/\\n[ \\t]*\\n\\s*/g, ' '))) out.lone.push(where); };
      const rw = (where, t) => { if (typeof t !== 'string') return ''; if (__rd.ems(t).length) out.em.push(where); return __rd.raw(t.replace(__rd.em, '$1$2')); };
      const ref = (where, text, refs) => { for (const r of refs || []) { if (!r || !r.id) continue; if (!WORK_BY_ID[r.id]) out.refBadId.push(where + ' → ' + r.id); else if (typeof text !== 'string' || text.indexOf(r.text) < 0) out.refNoText.push(where + ' "' + String(r.text).slice(0, 30) + '"'); else if (text.indexOf(r.text, text.indexOf(r.text) + r.text.length) >= 0) out.refTwice.push(where + ' "' + r.text.slice(0, 30) + '"'); } };
      const rf = (o, f, d) => refsFor(o, f, d);
      for (const [id, e] of Object.entries(I)) {
        for (const k of ['see', 'about', 'craft', 'context', 'beside']) { if (typeof e[k] === 'string' && !e[k].trim()) out.emptyField.push(id + '.' + k); nl(id + '.' + k, e[k]); const m = rw(id + '.' + k, e[k]); if (m) out.raw.push(id + '.' + k + ' ' + JSON.stringify(m)); ref(id + '.' + k, e[k], rf(e, k, 'beside')); }
        (e.deeper || []).forEach((c, i) => { const m = rw(id + ' stop ' + (i + 1), c.body) || __rd.raw(c.t); if (m) out.raw.push(id + ' stop ' + (i + 1) + ' ' + JSON.stringify(m)); if (!String(c.body || '').trim()) out.emptyField.push(id + ' stop ' + (i + 1)); nl(id + ' stop ' + (i + 1), c.body);
          if (typeof c.x !== 'number' || typeof c.y !== 'number' || typeof c.w !== 'number' || typeof c.h !== 'number') { out.noAnchor.push(id + ' stop ' + (i + 1)); return; }
          if (c.w <= 0 || c.h <= 0) out.regionsZero.push(id + ' stop ' + (i + 1));
          if (c.x < -0.001 || c.y < -0.001 || c.x + c.w > 1.001 || c.y + c.h > 1.001) out.regionsOut.push(id + ' stop ' + (i + 1) + ' [' + [c.x, c.y, c.w, c.h].map(v => Math.round(v * 1000) / 1000).join(',') + ']');
          ref(id + ' stop ' + (i + 1), c.body, rf(c, 'body', 'body')); });
      }
      for (const [id, r] of Object.entries(A)) for (const k of ['about', 'deep']) { nl(id + ' read.' + k, r[k]); const m = rw(id + ' read.' + k, r[k]); if (m) out.raw.push(id + ' read.' + k + ' ' + JSON.stringify(m)); ref(id + ' read.' + k, r[k], rf(r, k, 'about')); }
      return out; })()`);
    check(d.regionsOut.length === 0 && d.regionsZero.length === 0, 'every tour stop\'s region lies inside its image', d.regionsOut.length + ' stops reach outside 0–1 (' + d.regionsOut.slice(0, 5).join(' · ') + ') · ' + d.regionsZero.length + ' have no size');
    say('info', d.noAnchor.length + ' stops have no region at all, so they get no chip and no ⌖ look (' + d.noAnchor.slice(0, 6).join(' · ') + ')');
    check(d.refBadId.length === 0, 'every cross-reference names a work in the collection', d.refBadId.length + ' do not (' + d.refBadId.slice(0, 5).join(' · ') + ')');
    check(d.refNoText.length + d.refTwice.length === 0, 'every cross-reference finds its words once in its paragraph (otherwise linkRefs drops the link silently)', d.refNoText.length + ' words not in the paragraph (' + d.refNoText.slice(0, 4).join(' · ') + ') · ' + d.refTwice.length + ' found twice (' + d.refTwice.slice(0, 4).join(' · ') + ')');
    check(d.raw.length === 0, 'no tour or read text carries raw markup the page does not format', d.raw.length + ' do (' + d.raw.slice(0, 6).join(' · ') + ')');
    say('info', d.em.length + ' texts carry a *word* pair the page renders as emphasis (' + d.em.slice(0, 6).join(' · ') + ') — proved on screen below');
    say('info', d.breaks.length + ' texts hold a blank-line paragraph break the page renders as paragraphs (' + d.breaks.slice(0, 8).join(' · ') + ') — proved on screen below');
    check(d.lone.length === 0, 'no text holds a lone line break (which the page would run together)', d.lone.length + ' do (' + d.lone.slice(0, 6).join(' · ') + ')');
    PROSE.em = d.em; PROSE.breaks = d.breaks;
    check(d.emptyField.length === 0, 'no tour section is an empty string', d.emptyField.length + ' are (' + d.emptyField.slice(0, 6).join(' · ') + ')');
    check(C.stats.orphanTours + C.stats.orphanReads === 0, 'every tour and read belongs to a work that exists', C.stats.orphanTours + ' tours and ' + C.stats.orphanReads + ' reads have no work');
  });

  // ── 2026-12-17: the texts whose *word* pairs and blank lines the page formats, opened where they show ──
  await section('prose the page formats (emphasis, paragraphs)', async () => {
    const all = [...new Set([...PROSE.em, ...PROSE.breaks])];
    if (!all.length) { say('info', 'no text carries a *word* pair or a blank line'); return; }
    const res = []; let shotN = 0;
    for (const where of all) {
      let m, id, kind, key;
      if ((m = where.match(/^(.+) read\.(about|deep)$/))) { id = m[1]; kind = 'read'; key = m[2]; }
      else if ((m = where.match(/^(.+) stop (\d+)$/))) { id = m[1]; kind = 'tour'; key = 'deep-' + (+m[2] - 1); }
      else if ((m = where.match(/^(.+)\.(see|about|craft|context|beside)$/))) { id = m[1]; kind = 'tour'; key = m[2] === 'beside' ? 'beside' : 'lens-' + m[2]; }
      else { res.push(where + ': could not place'); continue; }
      let el;
      if (kind === 'read') {
        await openWork(id); await settle(400);
        if (key === 'deep') { const b = await x("(() => { const b = document.querySelectorAll('.cv-reader .cv-r-tiers button')[1]; if (b) b.click(); return !!b; })()"); await settle(300); if (!b) { res.push(where + ': no Interpretation tab'); continue; } }
        el = ".cv-reader .cv-r-read-txt";
      } else {
        await x('location.hash = ' + J('#/study/' + id)); await cdp.waitFor("(() => { const s = __rd.study(); return s && s.title === s.expTitle; })()", 8000); await settle(500);
        el = key === 'beside' ? null : key;
      }
      const data = await x(`(() => { const I = __rd.I()[${J(id)}] || {}, A = __rd.A()[${J(id)}] || {}; const k = ${J(key)};
        return ${kind === 'read' ? 'A[k]' : "k === 'beside' ? I.beside : k.startsWith('lens-') ? I[k.slice(5)] : ((I.deeper || [])[+k.slice(5)] || {}).body"}; })()`);
      const got = await x(`(() => { let e;
        ${kind === 'read' ? `e = document.querySelector(${J(el)});` : key === 'beside' ? "const r = [...document.querySelectorAll('.cv-study-chaprule')].find(q => __rd.t(q) === 'beside'); e = r && r.nextElementSibling;" : `const h = document.querySelector('[data-skey="${key}"]'); e = h && h.closest('.cv-study-sec').querySelector('.cv-study-sec-txt');`}
        if (!e) return null; if (e.scrollIntoView) e.scrollIntoView({ block: 'center' });
        return { txt: __rd.t(e), stars: (e.textContent.match(/\\*/g) || []).length, ems: [...e.querySelectorAll('em')].map(__rd.t), paras: e.querySelectorAll(':scope > .cv-para').length, gap: (() => { const p = e.querySelectorAll(':scope > .cv-para'); return p.length > 1 ? Math.round(p[1].getBoundingClientRect().top - p[0].getBoundingClientRect().bottom) : 0; })() }; })()`);
      if (!got) { res.push(where + ': text not found on screen'); continue; }
      const want = await x(`({ plain: __rd.plain(${J(data)}), ems: __rd.ems(${J(data)}), paras: __rd.paras(${J(data)}), stars: (${J(data)}.match(/\\*/g) || []).length })`);
      const probs = [];
      if (got.txt !== want.plain) probs.push('text differs from the data');
      if (J(got.ems) !== J(want.ems.map(s => s.replace(/\s+/g, ' ').trim()))) probs.push('emphasis ' + J(got.ems) + ' vs ' + J(want.ems));
      if (got.stars !== want.stars - 2 * want.ems.length) probs.push(got.stars + ' asterisks left on screen');
      if (want.paras > 1 && (got.paras !== want.paras || got.gap < 4)) probs.push(got.paras + ' paragraphs drawn (gap ' + got.gap + 'px) vs ' + want.paras + ' in the data');
      if (probs.length) res.push(where + ': ' + probs.join(', '));
      if (shotN < 2 && (want.ems.length || want.paras > 1)) { await shot('15-prose-' + (++shotN)); }
    }
    check(res.length === 0, 'each *word* pair shows as emphasis and each blank line as a paragraph break, wherever the text is drawn', all.length + ' texts opened' + (res.length ? ' · ' + res.slice(0, 6).join(' · ') : ''));
    // the rule must not over-reach: a lone asterisk and "Madame ***" stay as typed
    const neg = await x(`(() => { const t = 'Madame *** and a lone * star, 5 * 3, *two words* here.'; const out = cvProse(t, null, 'audit'); const s = [].concat(out).map(n => typeof n === 'string' ? n : (n && n.type === 'em' ? '<em>' + n.props.children + '</em>' : '?')).join(''); return s; })()`);
    check(neg === 'Madame *** and a lone * star, 5 * 3, <em>two words</em> here.', 'a lone asterisk and "Madame ***" are left as typed', 'cvProse → ' + neg);
  });

  // ── each picked work, opened in the reader ──
  const readerCase = async (k, id) => {
    if (!id) return null;
    const e0 = errors.length;
    const ok = await openWork(id); await heroWait(); await settle(400);
    const s = await x('__rd.reader()');
    if (!ok || !s) { say('FINDING', k + ' (' + id + '): the reader did not show the work within 8 s — on screen "' + (s ? s.title : 'no reader') + '"'); return s; }
    const metaOk = s.meta.indexOf(s.artist) >= 0 && (!s.year || s.meta.indexOf(s.year) >= 0);
    check(s.title === s.expTitle && metaOk, k + ': title, artist and year agree with the data', '"' + short(s.title, 60) + '" · "' + short(s.meta, 90) + '"');
    if (s.hasImg) check(s.heroOk, k + ': the image arrives', s.heroOk ? s.heroSrc.slice(0, 60) : s.heroDone ? 'the hero finished loading with no pixels (' + s.heroSrc + ')' : 'still loading after 10 s');
    else check(!s.hero && !!s.noimg, k + ': no image in the data — the reader draws no hero and says why in one line', s.hero ? 'yet a hero is drawn' : 'says "' + s.noimg + '"');
    // 2026-12-17 (Fuad: "met" = seen in person, sure or probably): sure/probably say "seen"; a real
    // "unsure" may carry a chip that claims no sighting; an empty seenConfidence carries none
    const seenChip = s.chips.some(c => /^seen/.test(c));
    if (s.wish || s.conf === 'unsure' || !s.conf) check(!seenChip && (s.conf ? true : !s.chips.some(c => /unsure/.test(c))), k + ': a work not met carries no "seen" chip', 'chips: ' + s.chips.join(' | ') + ' · seenConfidence "' + s.conf + '"');
    else check(seenChip, k + ': a seen work shows how sure the memory is', 'chips: ' + s.chips.join(' | '));
    check(s.readBox === s.hasRead, k + ': "The read" box is there exactly when a read exists', 'read ' + s.hasRead + ' · box ' + s.readBox);
    if (s.hasRead) check(s.readTxt === s.about, k + ': the read opens on Info and shows the Info text', 'tabs ' + s.tiers.join(' ') + ' · ' + (s.readTxt === s.about ? 'text matches' : 'on screen "' + short(s.readTxt, 60) + '" vs data "' + short(s.about, 60) + '"'));
    check(s.studyChip === s.hasInsp, k + ': "Open the full study" is offered exactly when there is a tour', 'tour ' + s.hasInsp + ' · chip ' + s.studyChip);
    check(s.deepBtn === s.osd, k + ': "Deep zoom" is offered exactly when a zoom source exists', 'source ' + s.osd + ' · button ' + s.deepBtn);
    check(s.qidLink === s.qidOk, k + ': the Wikidata link is there exactly when the qid is real', 'links: ' + s.links.join(' | '));
    check(s.pal === s.palData, k + ': the palette shows the data\'s swatches', s.pal + ' drawn · ' + s.palData + ' in the data');
    check(J(s.venues.map(h => h.replace('#/museum/', ''))) === J(s.venueData), k + ': the museum links are the data\'s venues', s.venues.length + ' links · ' + s.venueData.length + ' venues');
    check(s.bad.length === 0, k + ': every internal link resolves', s.internal.length + ' links' + (s.bad.length ? ', dead: ' + s.bad.join(' ') : ''));
    check(!s.raw && !s.empty, k + ': nothing on the page is empty or raw markup', (s.raw ? 'raw "' + s.raw + '"' : '') + (s.empty ? ' · ' + s.empty + ' empty blocks' : '') || 'clean');
    check(s.sel !== 'none', k + ': the read text can be selected', 'user-select ' + s.sel);
    if (errors.length > e0) say('FINDING', k + ': opening it raised ' + (errors.length - e0) + ' page error(s): ' + short(errors.slice(e0).join(' | '), 200));
    return s;
  };
  await section('the picked works in the reader', async () => {
    for (const k of ['full', 'readOnly', 'readNoDeep', 'neither', 'wish', 'noImg', 'noImgTour', 'long', 'most', 'fewest']) {
      const s = await readerCase(k, C[k]); if (s) await shot('10-reader-' + k);
      if (k === 'long' && s) { const l = await x("(() => { const t = document.querySelector('.cv-r-title'); const b = t.getBoundingClientRect(); return { h: Math.round(b.height), sw: t.scrollWidth, cw: t.clientWidth, lines: Math.round(b.height / parseFloat(getComputedStyle(t).lineHeight || 30)) }; })()");
        check(l.sw <= l.cw + 1, 'the longest title wraps instead of running out of the panel', s.title.length + ' characters · ' + l.h + 'px tall, about ' + l.lines + ' lines · scrollWidth ' + l.sw + ' vs ' + l.cw); }
    }
  });

  // ── the read's two tabs ──
  await section('Info / Interpretation tabs', async () => {
    for (const k of ['full', 'readNoDeep']) {
      if (!C[k]) continue; await openWork(C[k]); await settle(500);
      // 2026-12-17: a read with no Interpretation offers no tabs at all — the box shows its Info text
      if (k === 'readNoDeep') { const s0 = await x('__rd.reader()'); check(!s0.hasDeep && s0.tiers.length === 0 && s0.readTxt === s0.about && !!s0.readTxt, k + ': a read with no Interpretation offers no tab that leads to nothing', 'tabs [' + s0.tiers.join(' ') + '] · text ' + (s0.readTxt === s0.about ? 'is the Info' : '"' + short(s0.readTxt, 50) + '"') + ' · byline "' + s0.readBy + '"'); continue; }
      const b = await atVis('.cv-r-tiers button:nth-child(2)'); if (!b) { say('FINDING', k + ': no Interpretation tab to press'); continue; }
      await hit(b); await settle(500);
      const s = await x('__rd.reader()');
      if (s.hasDeep) check(s.readTxt === s.deep && s.tiers[1].endsWith('*'), k + ': Interpretation shows the Interpretation text and lights its tab', 'tabs ' + s.tiers.join(' ') + ' · ' + (s.readTxt === s.deep ? 'text matches' : 'on screen "' + short(s.readTxt, 60) + '"') + ' · byline "' + s.readBy + '"');
      else { check(!!s.readTxt, k + ': a read with no Interpretation does not show an empty tab', 'the work has an Info text but no Interpretation; pressing the tab shows "' + short(s.readTxt, 60) + '" (' + s.readTxt.length + ' characters) and the byline "' + s.readBy + '"'); await shot('11-tab-empty-' + k); }
      const a = await at('.cv-r-tiers button:nth-child(1)'); await hit(a); await settle(400);
      const s2 = await x('__rd.reader()'); check(s2.readTxt === s2.about, k + ': Info brings the Info text back', 'tabs ' + s2.tiers.join(' '));
      if (!PHONE && k === 'full') { // keyboard: Tab to the Interpretation tab, Enter
        await x("document.querySelector('.cv-r-tiers button').focus()"); await tab(); const f = await x('__rd.focusDesc()'); await enter(); await settle(300);
        const s3 = await x('__rd.reader()'); check(s3.tiers[1].endsWith('*'), 'the tabs work from the keyboard', 'Tab from Info lands on ' + f + ', Enter → ' + s3.tiers.join(' '));
      }
    }
  });

  // ── the reader's ways in and out ──
  await section('opening and closing the reader', async () => {
    const id = C.full; if (!id) return;
    // focus on open, Tab reach
    await pageUp(''); await x('window.scrollTo(0, 0)');
    const card = await x(`(() => { const c = [...document.querySelectorAll('a.cv-card')].find(a => { const b = a.getBoundingClientRect(); return b.top > 120 && b.bottom < innerHeight - 20 && b.width > 40; }); if (!c) return null; c.setAttribute('data-audit', '1'); return { ...__rd.box(c), href: c.getAttribute('href') }; })()`);
    if (!card) { say('info', 'no card on screen to open'); return; }
    await x("document.querySelector('[data-audit]').focus()"); await enter(); await cdp.waitFor("!!document.querySelector('.cv-reader')", 6000); await settle(800);
    const fOpen = await x('__rd.focusDesc()'); const dlg = await x("(() => { const r = document.querySelector('.cv-reader'); return { role: r.getAttribute('role') || '', modal: r.getAttribute('aria-modal') || '', label: r.getAttribute('aria-label') || r.getAttribute('aria-labelledby') || '' }; })()");
    check(/in reader/.test(fOpen), 'focus moves into the reader when it opens', 'Enter on a wall card (' + card.href + ') → focus on ' + fOpen + ' · the panel has role "' + dlg.role + '", aria-modal "' + dlg.modal + '"');
    const walk = []; for (let i = 0; i < 14; i++) { await tab(); walk.push(await x('__rd.focusDesc()')); }
    const inside = walk.filter(w => /in reader/.test(w)).length;
    say(inside === walk.length ? 'ok' : 'FINDING', 'Tab from there walks the reader\'s controls before the page beneath — ' + inside + ' of 14 Tab stops inside the reader: ' + walk.slice(0, 8).map(w => w.replace(' (in reader)', '')).join(' → '));
    await esc(); await settle(900);
    const afterEsc = await x("({ hash: decodeURIComponent(location.hash), open: !!document.querySelector('.cv-reader'), focus: __rd.focusDesc() })");
    check(!afterEsc.open, 'Escape closes the reader', '→ ' + afterEsc.hash);
    if (/in reader/.test(fOpen)) check(afterEsc.focus.indexOf('a.cv-card') === 0, 'focus goes back to the card it opened from', 'focus now on ' + afterEsc.focus);
    else say('info', 'focus never entered the reader, so where it lands on close says nothing (now on ' + afterEsc.focus + ', after 14 Tabs through the wall)');
  });

  // where it is opened from: the close ✕, Escape, a click outside, Back, and the page's scroll beneath
  await section('where it is opened from, and the way back', async () => {
    const origins = [
      { name: 'the Wall', h: '', cond: "document.querySelectorAll('.cv-card').length > 10", sel: 'a.cv-card' },
      { name: 'the Wall with a style filter', h: 'wall/impressionism', cond: "document.querySelectorAll('.cv-card').length > 3", sel: 'a.cv-card' },
      { name: 'a museum', h: null, cond: "document.querySelectorAll('.cv-card').length > 3", sel: 'a.cv-card' },
      { name: 'an artist page', h: 'artist/' + (await x("(() => { const c = {}; for (const w of WORKS) c[w.artistId] = (c[w.artistId] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; })()")), cond: "document.querySelectorAll('.cv-card').length > 3", sel: 'a.cv-card' },
      { name: 'the Map\'s to-see list', h: 'map', cond: "document.querySelectorAll('.cv-pin').length > 20", sel: '.cv-reel-item' },
    ];
    origins[2].h = 'museum/' + await x("(() => { const c = {}; for (const w of WORKS) for (const v of [].concat(w.seenAt || [])) c[v] = (c[v] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; })()");
    const ways = ['✕', 'Escape', 'outside', 'Back'];
    for (const o of origins) {
      const res = [];
      for (const way of ways) {
        if (!(await pageUp(o.h, o.cond))) break;
        if (o.sel === '.cv-reel-item') { // the to-see list folds: open a country row first if no reel is showing
          if (!(await x("[...document.querySelectorAll('.cv-reel-item')].some(__rd.vis)"))) { const cc = await atVis('.cv-pil-cchead'); if (cc) { await hit(cc); await settle(900); } const ci = await atVis('.cv-pil-country .cv-pil-city .cv-pil-cityhead'); if (ci) { await hit(ci); await settle(1200); } }
        }
        // scroll the page beneath somewhere, then press a tile that is on screen
        await x(`(() => { const t = [...document.querySelectorAll(${J(o.sel)})].filter(__rd.vis); const e = t[Math.min(t.length - 1, 14)]; if (e) e.scrollIntoView({ block: 'center' }); })()`); await settle(900);
        const before = await x(`(() => { const t = [...document.querySelectorAll(${J(o.sel)})].filter(e => { const b = e.getBoundingClientRect(); return __rd.vis(e) && b.top > 80 && b.bottom < innerHeight - 10 && b.left >= 0 && b.right <= document.documentElement.clientWidth; }); const e = t[0]; if (!e) return null; document.querySelectorAll('[data-audit-o]').forEach(q => q.removeAttribute('data-audit-o')); e.setAttribute('data-audit-o', '1'); return { ...__rd.box(e), y0: Math.round(scrollY), hash: decodeURIComponent(location.hash), main: (document.querySelector('#cv-main > *') || {}).className || '' }; })()`);
        if (!before) { res.push(way + ': nothing to press'); continue; }
        await hit(before); const opened = await cdp.waitFor("!!document.querySelector('.cv-reader')", 6000); await settle(900);
        if (!opened) { res.push(way + ': the press opened no reader (' + (await hash()) + ')'); continue; }
        const under = await x("({ main: (document.querySelector('#cv-main > *') || {}).className || '', y: Math.round(scrollY) })");
        if (way === '✕') { const b = await at('.cv-reader .cv-r-close'); await hit(b); }
        else if (way === 'Escape') await esc();
        else if (way === 'outside') { const p = await x("(() => { const r = document.querySelector('.cv-reader').getBoundingClientRect(); return r.left > 30 ? { x: Math.round(r.left / 2), y: Math.round(innerHeight / 2) } : { x: Math.round(innerWidth / 2), y: Math.max(2, Math.round(r.top / 2)) }; })()"); await hit(p); }
        else await back();
        await settle(1200);
        const after = await x("({ open: !!document.querySelector('.cv-reader'), hash: decodeURIComponent(location.hash), y: Math.round(scrollY), cardTop: (() => { const e = document.querySelector('[data-audit-o]'); return e ? Math.round(e.getBoundingClientRect().top) : null; })(), main: (document.querySelector('#cv-main > *') || {}).className || '' })");
        const sameHash = after.hash === before.hash || (before.hash === '' && after.hash === '#/');
        res.push({ way, closed: !after.open, sameHash, from: before.hash || '#/', to: after.hash, y0: before.y0, yUnder: under.y, y1: after.y, top0: Math.round(before.t), top1: after.cardTop, kept: under.main === before.main });
        if (way === '✕' && o.name === 'the Wall with a style filter') await shot('20-after-close-filtered-wall');
      }
      const bad = res.filter(r => typeof r === 'string' || !r.closed || !r.sameHash || (Math.abs(r.y1 - r.y0) > 40 && !(r.top1 != null && Math.abs(r.top1 - r.top0) <= 40)));
      const txt = res.map(r => typeof r === 'string' ? r : r.way + ' → ' + (r.closed ? r.to : 'STILL OPEN') + ' · scroll ' + r.y0 + '→' + (r.yUnder !== r.y0 ? '(' + r.yUnder + ' while open)→' : '') + r.y1 + (r.y1 !== r.y0 ? ' (the pressed card ' + (r.top1 == null ? 'gone' : 'at ' + r.top0 + '→' + r.top1 + 'px on screen') + ')' : '')).join(' · ');
      // 2026-12-17: content loading above the pressed card while the reader is open moves scrollY
      // (scroll anchoring keeps the card in place); the card still standing where it was is the same view
      check(bad.length === 0, 'from ' + o.name + ': every way out closes the reader back onto the same page and scroll', (res[0] && res[0].from ? 'opened on ' + res[0].from + ' · ' : '') + txt + (res.some(r => r.kept === false) ? ' · the page beneath changed while the reader was open' : ''));
      // history after a close: one Back should not reopen the reader
      if (o.name === 'the Wall with a style filter' || o.name === 'the Wall') {
        if (!(await pageUp(o.h, o.cond))) continue;
        const c = await x(`(() => { const e = [...document.querySelectorAll('a.cv-card')].find(e => { const b = e.getBoundingClientRect(); return b.top > 80 && b.bottom < innerHeight - 10; }); return e ? __rd.box(e) : null; })()`);
        if (!c) continue; const h0 = await hash();
        await hit(c); await cdp.waitFor("!!document.querySelector('.cv-reader')", 6000); await settle(700);
        const b = await at('.cv-reader .cv-r-close'); await hit(b); await settle(1000); const h1 = await hash();
        await back(); const h2 = await x("({ hash: decodeURIComponent(location.hash), open: !!document.querySelector('.cv-reader') })");
        check(!h2.open, 'from ' + o.name + ': after closing with ✕, the browser\'s Back does not reopen the work', 'page ' + (h0 || '#/') + ' → open → ✕ lands on ' + h1 + ' → Back lands on ' + h2.hash + (h2.open ? ' with the reader open again' : ''));
      }
    }
    // 2026-12-17: a work opened cold from its own URL (nothing of the app's beneath it in history)
    // closes to the Wall by REPLACING its entry, so the work is not left in history ahead of you
    for (const way of ['✕', 'Escape']) {
      await cdp.send('Page.navigate', { url: 'about:blank' }); await settle(600);
      if (!(await pageUp('work/' + C.full, "!!document.querySelector('.cv-reader')"))) break;
      const n0 = (await cdp.send('Page.getNavigationHistory')).entries.length;
      if (way === '✕') await hit(await at('.cv-reader .cv-r-close')); else await esc();
      await settle(1500);
      const nh = await cdp.send('Page.getNavigationHistory');
      const cur = nh.entries[nh.currentIndex].url, ahead = nh.entries.slice(nh.currentIndex + 1).map(e => e.url);
      const g = await x("({ hash: decodeURIComponent(location.hash), open: !!document.querySelector('.cv-reader'), cards: document.querySelectorAll('.cv-card').length })");
      check(!g.open && g.hash === '#/' && g.cards > 10 && nh.entries.length === n0 && /#\/$/.test(cur) && !ahead.some(u => /#\/work\//.test(u)),
        'a work opened cold from its own URL closes with ' + way + ' to the Wall, leaving no work in history', '→ ' + g.hash + ' · ' + g.cards + ' cards · history ' + n0 + ' → ' + nh.entries.length + ' entries, current ' + cur.replace(/^.*\/canvas\//, '') + (ahead.length ? ' · ahead: ' + ahead.join(' ') : ''));
    }
  });

  // a journey made only of links, as a first-time visitor makes it: the nav, a museum card, a work card
  await section('a visitor\'s journey: Wall → Museums → a museum → a work → ✕', async () => {
    for (const way of ['✕', 'Escape']) {
      await pageUp('');
      const nav = await x("(() => { const a = [...document.querySelectorAll('.cv-nav a')].find(a => /Museums/.test(a.textContent)); return a && __rd.vis(a) ? __rd.box(a) : null; })()");
      if (!nav) { say('info', 'no Museums link in the nav at this width'); return; }
      await hit(nav); await cdp.waitFor("document.querySelectorAll('a.cv-muscard, .cv-museums a[href^=\"#/museum/\"]').length > 3", 15000); await settle(800);
      const m = await x("(() => { const a = [...document.querySelectorAll('a[href^=\"#/museum/\"]')].find(a => { const b = a.getBoundingClientRect(); return __rd.vis(a) && b.top > 60 && b.bottom < innerHeight - 10; }); return a ? { ...__rd.box(a), href: a.getAttribute('href') } : null; })()");
      if (!m) { say('info', 'no museum card on screen'); return; }
      await hit(m); await cdp.waitFor("document.querySelectorAll('a.cv-card').length > 0", 15000); await settle(1200);
      const c = await atVis('a.cv-card'); const h0 = await hash();
      await hit(c); await cdp.waitFor("!!document.querySelector('.cv-reader')", 6000); await settle(800);
      if (way === '✕') await hit(await at('.cv-reader .cv-r-close')); else await esc();
      await settle(1200);
      const g = await x("({ hash: decodeURIComponent(location.hash), open: !!document.querySelector('.cv-reader'), page: (document.querySelector('#cv-main > *') || {}).className || '', h1: __rd.t(document.querySelector('#cv-main h1')) })");
      check(g.hash === h0 && !g.open, 'closing with ' + way + ' returns to the museum the work was opened from', 'museum ' + h0 + ' → work → ' + way + ' → ' + g.hash + ' (page "' + short(g.h1 || g.page, 40) + '")');
      if (way === '✕') await shot('21-journey-after-close');
    }
  });

  // ── a second work from inside the first ──
  await section('a second work opened from inside the first', async () => {
    const id = C.withRef; if (!id) { say('info', 'no read carries a cross-reference'); return; }
    await pageUp(''); const c = await x(`(() => { const e = [...document.querySelectorAll('a.cv-card')].find(e => { const b = e.getBoundingClientRect(); return b.top > 80 && b.bottom < innerHeight - 10; }); return e ? __rd.box(e) : null; })()`);
    await hit(c); await cdp.waitFor("!!document.querySelector('.cv-reader')", 6000); await settle(500);
    const first = await x('__rd.workId()');
    // from the first work, a link (as a cross-reference is) to the work that carries a ref: same path a cv-ref takes
    await x('location.hash = ' + J('#/work/' + id)); await cdp.waitFor("(() => { const s = __rd.reader(); return s && s.title === s.expTitle && s.refs.length > 0; })()", 8000); await settle(500);
    const r = await atVis('.cv-reader a.cv-ref');
    if (!r) { say('FINDING', id + ': the read carries refs but no link is drawn'); return; }
    const sc0 = await x("Math.round(document.querySelector('.cv-reader').scrollTop)");
    const target = await x("document.querySelector('.cv-reader a.cv-ref').getAttribute('href')");
    await hit(r); await settle(1500);
    const s = await x('__rd.reader()');
    check(s && '#/work/' + s.id === decodeURIComponent(target) && s.title === s.expTitle, 'a cross-reference in the read opens that work in the reader', id + ' → ' + target + ' · on screen "' + (s ? short(s.title, 50) : 'nothing') + '"');
    check(s && s.scrollTop < 40, 'the second work opens at its top, not at the first one\'s scroll', 'the panel was scrolled to ' + sc0 + 'px at the link; the new work opens at ' + (s ? s.scrollTop : '?') + 'px');
    await shot('30-second-work');
    const b = await at('.cv-reader .cv-r-close'); await hit(b); await settle(1000);
    // three works deep (a wall card → a link to the ref-carrying work → its cross-reference): each ✕
    // steps back one work, the last one off the reader onto the wall it all started from
    const h1 = await hash(); const b2 = await at('.cv-reader .cv-r-close'); if (b2) { await hit(b2); await settle(1000); }
    const h2 = await hash(); const b3 = await at('.cv-reader .cv-r-close'); if (b3) { await hit(b3); await settle(1000); }
    const h3 = await x("({ hash: decodeURIComponent(location.hash), open: !!document.querySelector('.cv-reader') })");
    check(h1 === '#/work/' + id && h2 === '#/work/' + first && !h3.open && h3.hash === '#/', '✕ steps back one work at a time, then off the reader', 'third → ✕ → ' + h1 + ' → ✕ → ' + h2 + ' → ✕ → ' + h3.hash + (h3.open ? ' (still open)' : '') + ' · first work was ' + first);    // More like this: button there, opens a list, a pick opens a work
    await openWork(C.full); await heroWait(); await settle(600);
    const m = await atVis('.cv-reader .cv-r-links button.cv-r-deep');
    const mt = await x("(() => { const b = document.querySelector('.cv-reader .cv-r-links button.cv-r-deep'); return b ? __rd.t(b) : ''; })()");
    if (!m || !/More like this/.test(mt)) { say('FINDING', 'no "More like this" button on ' + C.full + ' (first link reads "' + mt + '")'); return; }
    const under = await x(`(() => { const e = document.elementFromPoint(${m.x}, ${m.y}); return e ? e.tagName + '.' + e.className + ' "' + __rd.t(e).slice(0, 20) + '"' : 'nothing'; })()`);
    await hit(m); const got = await cdp.waitFor("!!document.querySelector('.cv-reader .cv-r-near')", 20000); await settle(800);
    if (!got) say('info', '(More like this: the press at ' + m.x + ',' + m.y + ' landed on ' + under + '; now ' + await hash() + ', button reads "' + await x("(() => { const b = document.querySelector('.cv-reader .cv-r-links button.cv-r-deep'); return b ? __rd.t(b) : 'gone'; })()") + '")');
    const n = await x("(() => { const e = document.querySelector('.cv-reader .cv-r-near'); return e ? { items: e.querySelectorAll('.cv-reel-item').length, none: e.classList.contains('cv-r-near-none'), ids: [...e.querySelectorAll('.cv-reel-item')].map(b => b.title) } : null; })()");
    check(got && n && n.items > 0, '"More like this" opens a list of works', n ? n.items + ' works' + (n.none ? ' (the "nothing to compare" note)' : '') : 'nothing within 20 s');
    if (n && n.items) { const it = await atVis('.cv-reader .cv-r-near .cv-reel-item'); await hit(it); await settle(1200); const s3 = await x('__rd.reader()'); check(s3 && s3.title === s3.expTitle && s3.id !== C.full, 'a work picked from it opens', (s3 ? s3.id : '?')); }
  });

  // ── the deep zoom ──
  const VIEW = '.cv-osd .cv-osd-view';
  await section('deep zoom', async () => {
    const id = C.full; if (!id) return;
    await pageUp('work/' + id, "!!document.querySelector('.cv-reader')"); await settle(600);
    const b = await x("(() => { const e = [...document.querySelectorAll('.cv-reader .cv-r-links button')].find(b => /Deep zoom/.test(b.textContent)); if (!e) return null; e.scrollIntoView({ block: 'center' }); return true; })()");
    if (!b) { say('FINDING', 'no Deep zoom button on ' + id); return; }
    await settle(300); const bp = await x("__rd.box([...document.querySelectorAll('.cv-reader .cv-r-links button')].find(b => /Deep zoom/.test(b.textContent)))");
    await hit(bp);
    const up = await cdp.waitFor(`(() => { const s = __rd.vstate(${J(VIEW)}); return s.v && s.items > 0; })()`, 25000); await settle(2500);
    const s0 = await x(`__rd.vstate(${J(VIEW)})`);
    const errTxt = await x("__rd.t(document.querySelector('.cv-osd-err'))");
    if (!up) { say('info', 'the tiles did not open within 25 s (network?) — the panel says "' + (errTxt || 'nothing') + '"'); await shot('40-deep-noload'); }
    else say('info', 'deep zoom up: image ' + (s0.size || []).join('×') + ', fully loaded ' + s0.loaded + ', zoom ' + s0.zoom.toFixed(2));
    await shot('40-deep-open');
    const ctl = await x("[...document.querySelectorAll('.cv-osd .cv-osd-ctl button')].map(b => ({ ...__rd.box(b), label: b.textContent }))");
    check(ctl.length === 3, 'the viewer has its +, − and ⌂ controls', ctl.map(c => c.label + ' ' + c.w + 'x' + c.h).join(' · '));
    if (up && ctl.length === 3) {
      await hit(ctl[0]); await settle(1600); const z1 = (await x(`__rd.vstate(${J(VIEW)})`)).zoom;
      await hit(ctl[1]); await settle(1600); const z2 = (await x(`__rd.vstate(${J(VIEW)})`)).zoom;
      await hit(ctl[0]); await hit(ctl[0]); await settle(1600); await hit(ctl[2]); await settle(1600); const z3 = (await x(`__rd.vstate(${J(VIEW)})`)).zoom;
      check(z1 > s0.zoom * 1.3 && z2 < z1 * 0.8 && Math.abs(z3 - s0.zoom) / s0.zoom < 0.05, '+ zooms in, − zooms out, ⌂ returns to the full view', 'zoom ' + [s0.zoom, z1, z2, z3].map(z => z.toFixed(2)).join(' → '));
      const c = await x(`__rd.box(document.querySelector(${J(VIEW)}))`);
      if (!PHONE) { await mv(c.x, c.y); await wheel(c.x, c.y, -300); await settle(1400); const zw = (await x(`__rd.vstate(${J(VIEW)})`)).zoom; check(zw > s0.zoom * 1.1, 'the wheel zooms the image', 'zoom ' + s0.zoom.toFixed(2) + ' → ' + zw.toFixed(2));
        const b0 = (await x(`__rd.vstate(${J(VIEW)})`)).b; await drag(c.x, c.y, c.x - 200, c.y - 120); await settle(1200); const b1 = (await x(`__rd.vstate(${J(VIEW)})`)).b; check(Math.abs(b1.x - b0.x) > 0.01, 'a drag pans the image', 'view x ' + b0.x.toFixed(3) + ' → ' + b1.x.toFixed(3)); }
      else { await pinch(c.x, c.y, 60, 220); await settle(1400); const zp = (await x(`__rd.vstate(${J(VIEW)})`)).zoom; check(zp > s0.zoom * 1.2, 'a pinch zooms the image', 'zoom ' + s0.zoom.toFixed(2) + ' → ' + zp.toFixed(2));
        const b0 = (await x(`__rd.vstate(${J(VIEW)})`)).b; await swipe(c.x, c.y, c.x - 120, c.y - 80); await settle(1200); const b1 = (await x(`__rd.vstate(${J(VIEW)})`)).b; check(Math.abs(b1.x - b0.x) > 0.005, 'a one-finger drag pans the image', 'view x ' + b0.x.toFixed(3) + ' → ' + b1.x.toFixed(3)); }
      // the detail chips
      const chips = await x("[...document.querySelectorAll('.cv-osd .cv-osd-tour .cv-osd-chip')].map(b => __rd.t(b))");
      const stops = await x('__rd.stops(' + J(id) + ')');
      const exp = (await x('(WORK_BY_ID[' + J(id) + '].hires || {}).details')) || null;
      const nExp = exp && exp.length ? exp.length : stops.length;
      check(chips.length === nExp + 1, 'the detail strip has one chip per stop, plus full view', (chips.length - 1) + ' chips · ' + nExp + ' stops in the data' + (exp && exp.length ? ' (hires.details)' : ' (tour)'));
      if (chips.length > 2 && !(exp && exp.length)) {
        const res = [];
        for (const i of [1, Math.min(3, chips.length - 1), chips.length - 1]) {
          await x(`document.querySelectorAll('.cv-osd .cv-osd-tour .cv-osd-chip')[${i}].scrollIntoView({ inline: 'center', block: 'nearest' })`); await settle(200);
          const p = await x(`__rd.box(document.querySelectorAll('.cv-osd .cv-osd-tour .cv-osd-chip')[${i}])`); await hit(p); await settle(2200);
          const f = await x(`__rd.frames(${J(VIEW)}, ${J(stops[i - 1])})`); const cap = await x("__rd.t(document.querySelector('.cv-osd-det-cap .cv-osd-det-n'))");
          res.push({ i, f, cap });
        }
        check(res.every(r => r.f && r.f.centred && (r.f.contains || r.f.atMax) && r.cap === r.i + '/' + nExp), 'a detail chip flies the viewer onto that stop\'s region and names it', res.map(r => 'chip ' + r.i + ': ' + (r.f ? (r.f.centred ? 'centred' : 'OFF-CENTRE') + ', region ' + (r.f.contains ? 'in view' : 'CUT') + ', fills ' + Math.round(r.f.tight * 100) + '%' + (r.f.atMax ? ' (at max zoom)' : '') : 'no viewer') + ', caption "' + r.cap + '"').join(' · '));
        await key('ArrowLeft', 'ArrowLeft', 37); await settle(1500); const capL = await x("__rd.t(document.querySelector('.cv-osd-det-cap .cv-osd-det-n'))");
        check(capL === (nExp - 1) + '/' + nExp, '← steps back one detail', 'caption after ← "' + capL + '"');
      }
    }
    await esc(); await settle(800);
    const after = await x("({ osd: !!document.querySelector('.cv-osd'), reader: !!document.querySelector('.cv-reader'), hash: decodeURIComponent(location.hash) })");
    check(!after.osd && after.reader, 'Escape closes the deep zoom and leaves the reader open', 'zoom ' + (after.osd ? 'still open' : 'closed') + ' · reader ' + (after.reader ? 'open' : 'GONE') + ' · ' + after.hash);
    // ✕ and Back while it is open
    await hit(bp); await cdp.waitFor("!!document.querySelector('.cv-osd')", 5000); await settle(800);
    const xb = await at('.cv-osd .cv-osd-close'); check(!!xb && xb.w >= 24, 'the deep zoom\'s ✕ is on screen', xb ? xb.w + 'x' + xb.h + ' at ' + xb.x + ',' + xb.y : 'not visible');
    if (xb) { await hit(xb); await settle(800); check(!(await x("!!document.querySelector('.cv-osd')")), '✕ closes the deep zoom', ''); }
    await hit(bp); await cdp.waitFor("!!document.querySelector('.cv-osd')", 5000); await settle(800);
    await back(); const ab = await x("({ osd: !!document.querySelector('.cv-osd'), reader: !!document.querySelector('.cv-reader'), hash: decodeURIComponent(location.hash) })");
    say(ab.osd ? 'FINDING' : 'info', 'the browser\'s Back with the deep zoom open → ' + ab.hash + ' · zoom ' + (ab.osd ? 'STILL OPEN over a page that has moved on' : 'closed') + ' · reader ' + (ab.reader ? 'open' : 'closed') + ' (the zoom keeps no history entry of its own)');
    if (ab.osd) await shot('41-deep-after-back');
  });

  await section('deep zoom when the tiles fail', async () => {
    const id = C.full; if (!id) return;
    await pageUp('work/' + id, "!!document.querySelector('.cv-reader')"); await settle(400);
    blocking = true; await cdp.send('Network.setBlockedURLs', { urls: ['https://*', 'http://*.org/*', 'http://*.com/*', 'http://*.au/*', 'http://*.edu/*'] });
    await x("[...document.querySelectorAll('.cv-reader .cv-r-links button')].find(b => /Deep zoom/.test(b.textContent)).scrollIntoView({ block: 'center' })"); await settle(300);
    const bp = await x("__rd.box([...document.querySelectorAll('.cv-reader .cv-r-links button')].find(b => /Deep zoom/.test(b.textContent)))");
    await hit(bp); await cdp.waitFor("!!document.querySelector('.cv-osd-err')", 25000); await settle(1500);
    const s = await x("({ err: __rd.t(document.querySelector('.cv-osd-err')), errVis: __rd.vis(document.querySelector('.cv-osd-err')), close: __rd.vis(document.querySelector('.cv-osd-close')), cap: __rd.t(document.querySelector('.cv-osd-cap')), osdMsg: __rd.t(document.querySelector('.cv-osd .cv-osd-view')), chips: document.querySelectorAll('.cv-osd .cv-osd-tour .cv-osd-chip').length, overlap: (() => { const a = document.querySelector('.cv-osd-err'), v = document.querySelector('.cv-osd .cv-osd-view'); const m = v && [...v.querySelectorAll('*')].find(e => e.children.length === 0 && __rd.t(e) && __rd.vis(e)); if (!a || !m) return false; const p = a.getBoundingClientRect(), q = m.getBoundingClientRect(); return Math.min(p.right, q.right) > Math.max(p.left, q.left) && Math.min(p.bottom, q.bottom) > Math.max(p.top, q.top); })() })");
    await shot('42-deep-failed');
    check(s.errVis && s.close, 'with every tile host unreachable the panel says so and keeps a way out', 'message "' + s.err + '" · ✕ ' + (s.close ? 'visible' : 'MISSING') + ' · caption "' + short(s.cap, 60) + '"');
    check(!s.osdMsg, 'only the app\'s own message shows when the tiles fail', s.osdMsg ? 'the viewer also prints its own: "' + short(s.osdMsg, 140) + '"' + (s.overlap ? ', on top of the app\'s message' : '') : 'clean');
    // 2026-12-17: nothing that offers what cannot work — no chips, controls, navigator or "click a detail" hint
    const left = await x("({ ctl: [...document.querySelectorAll('.cv-osd .cv-osd-ctl button')].filter(__rd.vis).length, nav: [...document.querySelectorAll('.cv-osd .navigator, .cv-osd .openseadragon-container')].filter(__rd.vis).length, hint: /click a detail/.test(__rd.t(document.querySelector('.cv-osd-cap'))) })");
    check(s.chips === 0 && !left.ctl && !left.nav && !left.hint, 'with nothing loaded, nothing on the panel offers what cannot work', s.chips + ' detail chips · ' + left.ctl + ' zoom controls · ' + left.nav + ' viewer/navigator boxes · hint ' + (left.hint ? '"click a detail below to explore"' : 'none'));
    await esc(); await settle(600);
    check(!(await x("!!document.querySelector('.cv-osd')")), 'Escape still closes it', '');
    await cdp.send('Network.setBlockedURLs', { urls: [] }); await settle(500); blocking = false; say('info', blockedErrs + ' console errors while the hosts were blocked, left out of the count');
  });

  // ── the plain zoom (only reached when the OpenSeadragon script itself fails) ──
  await section('plain zoom (the fallback)', async () => {
    const id = C.readOnly || C.neither; if (!id) return;
    await cdp.send('Network.setBlockedURLs', { urls: ['*openseadragon.min.js*'] });
    await pageUp('work/' + id, "!!document.querySelector('.cv-reader img.hero')"); await heroWait(); await settle(500);
    const h = await atVis('.cv-reader img.hero'); await hit(h);
    const up = await cdp.waitFor("!!document.querySelector('.cv-zoom img')", 8000); await cdp.waitFor("(() => { const i = document.querySelector('.cv-zoom img'); return !i || i.complete; })()", 15000); await settle(800);
    const st = () => x("(() => { const i = document.querySelector('.cv-zoom img'); if (!i) return null; const m = new DOMMatrix(getComputedStyle(i).transform); return { s: Math.round(m.a * 100) / 100, x: Math.round(m.e), y: Math.round(m.f), ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth }; })()");
    const s0 = await st();
    check(up && s0, 'pressing the image with the deep-zoom script unavailable opens the plain zoom', up ? 'scale ' + s0.s + ', image ' + (s0.ok ? s0.w + 'px wide' : 'not loaded') : 'no zoom after 8 s (osd blocked)');
    await shot('50-plain-zoom');
    if (up) {
      const c = await at('.cv-zoom');
      if (!PHONE) { await mv(c.x, c.y); await wheel(c.x, c.y, -400); await settle(600); const s1 = await st(); check(s1.s > s0.s, 'the wheel zooms', 'scale ' + s0.s + ' → ' + s1.s);
        await drag(c.x, c.y, c.x + 150, c.y + 90); await settle(500); const s2 = await st(); check(Math.abs(s2.x - s1.x) > 100, 'a drag pans', 'x ' + s1.x + ' → ' + s2.x);
        await mv(c.x, c.y); await press(c.x, c.y, 1); await press(c.x, c.y, 2); await settle(500); const s3 = await st(); check(s3.s === 1.6 && s3.x === 0, 'a double-click resets', 'scale ' + s3.s + ', x ' + s3.x); }
      else { await pinch(c.x, c.y, 60, 220); await settle(600); const s1 = await st(); check(s1.s > s0.s, 'a pinch zooms the plain zoom', 'scale ' + s0.s + ' → ' + s1.s);
        await swipe(c.x, c.y, c.x + 120, c.y + 80); await settle(500); const s2 = await st(); check(Math.abs(s2.x - s1.x) > 60, 'a one-finger drag pans the plain zoom', 'x ' + s1.x + ' → ' + s2.x + ' · .cv-zoom touch-action "' + await x("getComputedStyle(document.querySelector('.cv-zoom')).touchAction") + '"'); }
      const hint = await x("__rd.t(document.querySelector('.cv-zoom-hint'))");
      // 2026-12-17: on a phone the page itself never zooms under the plain zoom, the ✕ stays on screen, and the hint names touch
      if (PHONE) { const pz = await x("({ ta: getComputedStyle(document.querySelector('.cv-zoom')).touchAction, scale: window.visualViewport ? Math.round(visualViewport.scale * 100) / 100 : 1, close: (() => { const b = document.querySelector('.cv-zoom .cv-zoom-close'); if (!b) return false; const r = b.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && __rd.vis(b); })() })");
        check(pz.ta === 'none' && pz.scale === 1 && pz.close, 'on a phone a pinch zooms the image, never the page, and the ✕ stays on screen', 'touch-action "' + pz.ta + '" · page scale ' + pz.scale + ' after the pinch · ✕ ' + (pz.close ? 'on screen' : 'OFF SCREEN'));
        check(/pinch/.test(hint) && !/scroll|double-click|Esc/.test(hint), 'the hint on a phone names the touch gestures', '"' + hint + '"'); }
      else check(/scroll/.test(hint), 'the hint on a desktop names the mouse gestures', '"' + hint + '"');
      await esc(); await settle(500);
      const a = await x("({ zoom: !!document.querySelector('.cv-zoom'), reader: !!document.querySelector('.cv-reader') })");
      check(!a.zoom && a.reader, 'Escape closes the plain zoom and keeps the reader', J(a));
      await hit(await atVis('.cv-reader img.hero')); await cdp.waitFor("!!document.querySelector('.cv-zoom')", 5000); await settle(1500);
      const xb = await at('.cv-zoom .cv-zoom-close'); if (xb) { await hit(xb); await settle(1000); }
      check(!!xb && !(await x("!!document.querySelector('.cv-zoom')")), '✕ closes the plain zoom', xb ? xb.w + 'x' + xb.h : 'no ✕');
    }
    await cdp.send('Network.setBlockedURLs', { urls: [] });
  });

  // 2026-12-17: a hero whose image fails to load says so, instead of an empty box
  await section('a hero image that fails to load', async () => {
    await pageUp('');
    const pick = await x(`(() => { const used = new Set(${J(Object.values(C).filter(v => typeof v === 'string'))}); const l = WORKS.filter(w => w.img && !used.has(w.id)); const w = l[Math.floor(l.length / 2)]; return w ? { id: w.id, src: enrich(w).img } : null; })()`);
    if (!pick) return;
    blocking = true; await cdp.send('Network.setBlockedURLs', { urls: [pick.src, pick.src.replace(/\?.*$/, '') + '*'] });
    await openWork(pick.id); await heroWait(); await settle(1500);
    const s = await x('__rd.reader()');
    await shot('55-hero-failed');
    check(!s.hero && /didn't load/.test(s.noimg), 'a hero whose image fails to load says so in one line, not an empty box', pick.id + ' with its image blocked → ' + (s.hero ? 'a hero is still drawn' + (s.heroOk ? ' (and loaded — the block missed)' : '') : 'no hero') + ' · "' + s.noimg + '"');
    await cdp.send('Network.setBlockedURLs', { urls: [] }); blocking = false;
  });

  // ── the study ──
  const SVIEW = '.cv-study-viewer .cv-osd-view';
  const studyCase = async (k, id, deepCheck) => {
    const e0 = errors.length;
    await x('location.hash = ' + J('#/study/' + id)); const ok = await cdp.waitFor("(() => { const s = __rd.study(); return s && s.title === s.expTitle; })()", 8000); await settle(600);
    const s = await x('__rd.study()');
    if (!ok || !s) { say('FINDING', k + ' (' + id + '): the study did not open'); return null; }
    const metaOk = s.meta.indexOf(s.artist) >= 0 && (!s.year || s.meta.indexOf(s.year) >= 0);
    const lens = s.secs.filter(q => s.expLens.includes(q.h)).map(q => q.h);
    const chapters = s.secs.length - lens.length;
    const probs = [];
    if (s.title !== s.expTitle || !metaOk) probs.push('title/meta "' + short(s.title, 40) + '" / "' + short(s.meta, 60) + '"');
    if (J(lens) !== J(s.expLens)) probs.push('lenses ' + lens.join(',') + ' vs data ' + s.expLens.join(','));
    if (chapters !== s.nDeeper) probs.push(chapters + ' chapters drawn vs ' + s.nDeeper + ' stops');
    // 2026-12-17: when the viewer's image failed (the app's "zoom unavailable" line), the strip is withheld by design
    if (s.err) say('info', k + ' (' + id + '): the viewer\'s image did not load — "' + short(s.err, 60) + '" — so no chips are offered');
    if (s.chips.length !== (s.err ? 0 : s.nStops ? s.nStops + 1 : 0)) probs.push(s.chips.length + ' chips vs ' + s.nStops + ' located stops' + (s.err ? ' (viewer failed)' : ''));
    if (s.besideData && s.beside !== s.besideData) probs.push('beside on screen differs from the data');
    if (s.bad.length) probs.push('dead links ' + s.bad.join(' '));
    if (s.raw) probs.push('raw "' + s.raw + '"');
    if (s.emptySecs.length) probs.push('empty sections ' + s.emptySecs.join(','));
    if (errors.length > e0) probs.push((errors.length - e0) + ' page errors: ' + short(errors.slice(e0).join(' | '), 120));
    check(probs.length === 0, k + ': the study shows what the tour holds', id + ' · ' + s.expLens.length + ' lenses, ' + s.nDeeper + ' stops (' + s.nStops + ' located), beside ' + (s.besideData ? 'yes with ' + s.besideRefs.length + ' links' : 'none') + (probs.length ? ' · ' + probs.join(' · ') : ''));
    return s;
  };
  await section('the study tour', async () => {
    const id = C.full; if (!id) return;
    await pageUp('work/' + id, "!!document.querySelector('.cv-reader .cv-chip-study')"); await settle(500);
    const ch = await atVis('.cv-reader .cv-chip-study'); await hit(ch);
    await cdp.waitFor("!!document.querySelector('.cv-study')", 6000); await settle(800);
    check(await hash() === '#/study/' + id, '"Open the full study" opens the study of this work', await hash());
    const s = await studyCase('full', id);
    const up = await cdp.waitFor(`(() => { const s = __rd.vstate(${J(SVIEW)}); return s.v && s.items > 0; })()`, 25000); await settle(2500);
    if (!up) say('info', 'the study viewer\'s image did not open within 25 s (network?) — "' + await x("__rd.t(document.querySelector('.cv-study .cv-osd-err'))") + '"');
    await shot('60-study-open');
    // where the tour starts, and its controls
    const exits = await x("({ exit: __rd.vis(document.querySelector('.cv-study-exit')), back: __rd.vis(document.querySelector('.cv-study-back')), backIn: (() => { const b = document.querySelector('.cv-study-back'); if (!b) return false; const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })() })");
    check(exits.exit || exits.backIn, 'a ✕ out of the study is on screen when it opens', 'viewer ✕ ' + (exits.exit ? 'visible' : 'hidden') + ' · pane "✕ close" ' + (exits.back ? (exits.backIn ? 'visible' : 'below the fold') : 'hidden'));
    if (up && s && s.nStops >= 2) {
      const stops = await x('__rd.stops(' + J(id) + ')');
      const res = [];
      for (const i of [1, Math.min(3, s.nStops), s.nStops]) {
        await x(`document.querySelectorAll('.cv-study-tour .cv-osd-chip')[${i}].scrollIntoView({ inline: 'center', block: 'nearest' })`); await settle(200);
        const p = await x(`__rd.box(document.querySelectorAll('.cv-study-tour .cv-osd-chip')[${i}])`); await hit(p); await settle(2300);
        const f = await x(`__rd.frames(${J(SVIEW)}, ${J(stops[i - 1])})`); const st = await x('__rd.study()');
        res.push({ i, f, lbl: st.lbl, on: st.on, want: stops[i - 1].t });
      }
      check(res.every(r => r.f && r.f.centred && (r.f.contains || r.f.atMax) && r.lbl === r.i + ' / ' + s.nStops && r.on === r.want), 'a numbered chip flies the viewer onto its region, numbers it and lights its chapter', res.map(r => 'chip ' + r.i + ': ' + (r.f ? (r.f.centred ? 'centred' : 'OFF-CENTRE') + ', region ' + (r.f.contains ? 'in view' : 'CUT') + ', fills ' + Math.round(r.f.tight * 100) + '%' + (r.f.atMax ? ' (max zoom)' : '') : 'no viewer') + ' · "' + r.lbl + '" · lit "' + short(r.on, 30) + '"' + (r.on !== r.want ? ' (want "' + short(r.want, 30) + '")' : '')).join(' · '));
      await shot('61-study-stop');
      // the arrows and the keys
      const prev = await at('.cv-study-tourarrows button:first-child'); await hit(prev); await settle(1500);
      const l1 = (await x('__rd.study()')).lbl;
      await key('ArrowLeft', 'ArrowLeft', 37); await settle(1500); const l2 = (await x('__rd.study()')).lbl;
      check(l1 === (s.nStops - 1) + ' / ' + s.nStops && l2 === (s.nStops - 2) + ' / ' + s.nStops, '‹ and ← step back one stop each', 'from ' + s.nStops + ' / ' + s.nStops + ': ‹ → "' + l1 + '", ← → "' + l2 + '"');
      // ⌖ look on a chapter
      const look = await atVis('.cv-study-pane .cv-study-look');
      if (look) { const lb0 = (await x(`__rd.vstate(${J(SVIEW)})`)).b; await hit(look); await settle(2200); const f = await x(`__rd.frames(${J(SVIEW)}, ${J(stops[0])})`); check(f && f.centred, '⌖ look flies the viewer to its chapter\'s region', f ? (f.centred ? 'centred' : 'off-centre') + ', fills ' + Math.round(f.tight * 100) + '%' : 'no viewer'); }
      // reading the pane moves the tour (scroll-spy): scroll so chapter 2's heading passes the 40% line
      const SKI = await x(`(() => { const d = __rd.I()[${J(id)}].deeper; let n = 0; for (let i = 0; i < d.length; i++) if (typeof d[i].x === "number") { if (++n === 2) return i; } return 1; })()`);
      const spy = await x(`(() => { const p = document.querySelector('.cv-study-pane'); const h = p.querySelector('[data-skey="deep-${SKI}"]'); if (!h) return null; const pb = p.getBoundingClientRect(); return { dy: Math.round(h.getBoundingClientRect().top - (pb.top + pb.height * 0.3)), x: Math.round(pb.left + pb.width / 2), y: Math.round(pb.top + pb.height / 2) }; })()`);
      if (spy) { if (PHONE) { await swipe(spy.x, spy.y + 150, spy.x, spy.y - 150); await settle(300); await x(`(() => { const p = document.querySelector('.cv-study-pane'); const h = p.querySelector('[data-skey="deep-${SKI}"]'); const pb = p.getBoundingClientRect(); p.scrollTop += h.getBoundingClientRect().top - (pb.top + pb.height * 0.3); })()`); }
        else { let left = spy.dy; await mv(spy.x, spy.y); while (Math.abs(left) > 60) { const d = Math.max(-400, Math.min(400, left)); await wheel(spy.x, spy.y, d); left -= d; await settle(90); } }
        await settle(1600); const st = await x('__rd.study()'); const want = await x(`(__rd.I()[${J(id)}].deeper[${SKI}] || {}).t`);
        check(st.on === want, 'reading down the pane lights the chapter being read', 'heading of chapter 2 brought to 30% of the pane → lit "' + short(st.on, 40) + '", strip "' + st.lbl + '"'); }
      // hide pane / restore
      if (!PHONE) { const hp = await atVis('.cv-study-collapse'); if (hp) { await hit(hp); await settle(700); const r = await at('.cv-study-restore'); const vw = await x("Math.round(document.querySelector('.cv-study-viewer').getBoundingClientRect().width)"); if (r) { await hit(r); await settle(700); } const back2 = await x("!!document.querySelector('.cv-study-pane')"); check(!!r && vw >= W - 2 && back2, '"hide pane" gives the viewer the width and "☰ study" brings the pane back', 'viewer ' + vw + 'px wide while hidden · restore ' + (r ? 'pressed' : 'missing') + ' · pane ' + (back2 ? 'back' : 'gone')); } }
    }
    // the beside and its links
    if (C.besideRef) {
      await x('location.hash = ' + J('#/study/' + C.besideRef)); await cdp.waitFor("(() => { const s = __rd.study(); return s && s.title === s.expTitle; })()", 8000); await settle(800);
      const sb = await x('__rd.study()');
      const bad = [];
      for (const h of sb.besideRefs) if (!(await x('__rd.resolve(' + J(h) + ')'))) bad.push(h);
      const refData = await x(`(() => { const e = __rd.I()[${J(C.besideRef)}]; const r = refsFor(e, 'beside', 'beside') || []; return r.filter(q => WORK_BY_ID[q.id] && e.beside.indexOf(q.text) >= 0 && e.beside.indexOf(q.text, e.beside.indexOf(q.text) + q.text.length) < 0).length; })()`);
      check(sb.besideRefs.length === refData && bad.length === 0, 'the beside paragraph links the works it names, and they exist', C.besideRef + ': ' + sb.besideRefs.length + ' links drawn · ' + refData + ' usable refs in the data' + (bad.length ? ' · dead ' + bad.join(' ') : ''));
      const a = await x(`(() => { const r = [...document.querySelectorAll('.cv-study-chaprule')].find(e => __rd.t(e) === 'beside'); const l = r && r.nextElementSibling.querySelector('a.cv-ref'); if (!l) return null; l.scrollIntoView({ block: 'center' }); return l.getAttribute('href'); })()`); await settle(500);
      if (a) { const p = await x(`(() => { const r = [...document.querySelectorAll('.cv-study-chaprule')].find(e => __rd.t(e) === 'beside'); const q = r.nextElementSibling.querySelector('a.cv-ref').getClientRects()[0]; return { x: Math.round(q.left + Math.min(20, q.width / 2)), y: Math.round(q.top + q.height / 2) }; })()`); await hit(p); await settle(1500);
        const g = await x("({ hash: decodeURIComponent(location.hash), reader: !!document.querySelector('.cv-reader'), study: !!document.querySelector('.cv-study'), title: __rd.t(document.querySelector('.cv-r-title')) })");
        check(g.hash === decodeURIComponent(a) && g.reader && !g.study, 'a work named in the beside opens in the reader', a + ' → ' + g.hash + ' · reader ' + g.reader + ' "' + short(g.title, 40) + '"');
        await back(); const g2 = await x("({ hash: decodeURIComponent(location.hash), study: !!document.querySelector('.cv-study') })");
        check(g2.study && g2.hash === '#/study/' + C.besideRef, 'Back from it returns to the study', '→ ' + g2.hash); }
    }
    // the ways out: Escape returns to the reader it was opened from
    await pageUp('work/' + id, "!!document.querySelector('.cv-reader .cv-chip-study')"); await settle(400);
    for (const way of ['Escape', '✕', 'Back']) {
      const c2 = await atVis('.cv-reader .cv-chip-study'); if (!c2) break; await hit(c2); await cdp.waitFor("!!document.querySelector('.cv-study')", 6000); await settle(900);
      if (way === 'Escape') await esc(); else if (way === 'Back') await back();
      else { const xb = (await at('.cv-study-exit')) || (await atVis('.cv-study-back')); await hit(xb); }
      await settle(1200);
      const g = await x("({ hash: decodeURIComponent(location.hash), reader: !!document.querySelector('.cv-reader'), study: !!document.querySelector('.cv-study') })");
      check(!g.study && g.reader && g.hash === '#/work/' + id, way + ' leaves the study back onto the reader it came from', '→ ' + g.hash + (g.reader ? ' (reader open)' : ''));
    }
    // cold link to a study, then ✕: where does it go
    await pageUp('study/' + id, "!!document.querySelector('.cv-study')"); await settle(800);
    const xb = (await at('.cv-study-exit')) || (await atVis('.cv-study-back')); await hit(xb); await settle(1200);
    say('info', 'a study opened from a shared link closes to ' + await hash());
  });

  await section('studies with the most and the fewest stops, and a work with no tour', async () => {
    await pageUp('');
    for (const k of ['most', 'fewest']) { if (!C[k]) continue; const s = await studyCase(k, C[k]); await settle(800); await shot('62-study-' + k);
      if (s && k === 'most') { const strip = await x("(() => { const e = document.querySelector('.cv-study-tour'); return e ? { sw: e.scrollWidth, cw: e.clientWidth } : null; })()"); say('info', 'the ' + s.nStops + '-stop strip is ' + (strip ? strip.sw + 'px of chips in a ' + strip.cw + 'px window (scrolls sideways)' : 'absent')); } }
    if (C.neither) { await x('location.hash = ' + J('#/study/' + C.neither)); await settle(2000); const s = await x("({ study: !!document.querySelector('.cv-study'), empty: __rd.t(document.querySelector('.cv-study-empty')), err: __rd.t(document.querySelector('.cv-study .cv-osd-err')) })");
      say('info', 'a study link for a work with no tour (' + C.neither + ') shows "' + s.empty + '"' + (s.err ? ' and "' + s.err + '"' : '') + ' — nothing in the app links there'); }
    await x("location.hash = '#/study/no-such-work-xyz'"); await settle(2000);
    const g = await x("({ hash: decodeURIComponent(location.hash), study: !!document.querySelector('.cv-study') })");
    check(!g.study, 'a study link to a work that does not exist leaves for the wall', '→ ' + g.hash);
    await x("location.hash = '#/work/no-such-work-xyz'"); await settle(2000);
    const g2 = await x("({ hash: decodeURIComponent(location.hash), reader: !!document.querySelector('.cv-reader'), main: __rd.t(document.querySelector('#cv-main')).length })");
    say(g2.reader ? 'FINDING' : 'info', 'a work link to an id that does not exist: reader ' + (g2.reader ? 'drawn' : 'not drawn') + ', the URL stays ' + g2.hash + ' over the wall, with nothing said');
    if (C.noImgTour) { await x('location.hash = ' + J('#/study/' + C.noImgTour)); await settle(4000); const s = await x("({ err: __rd.t(document.querySelector('.cv-study .cv-osd-err')), study: !!document.querySelector('.cv-study') })");
      say('info', 'study of a toured work with no image (' + C.noImgTour + '): viewer says "' + (s.err || 'nothing') + '"'); await shot('63-study-noimg'); }
  });

  // ── a wider sample, checked mechanically ──
  await section('every 40th work, opened', async () => {
    await pageUp('');
    const ids = await x('WORKS.filter((w, i) => i % 40 === 0).map(w => w.id)');
    const prob = { open: [], meta: [], img: [], noImg: [], links: [], raw: [], chips: [], tabs: [], err: [], wishSeen: [] };
    for (const id of ids) {
      const e0 = errors.length; const ok = await openWork(id); await heroWait();
      const s = await x('__rd.reader()');
      if (!ok || !s) { prob.open.push(id); continue; }
      if (s.meta.indexOf(s.artist) < 0 || (s.year && s.meta.indexOf(s.year) < 0)) prob.meta.push(id + ' "' + short(s.meta, 50) + '"');
      if (s.hasImg && !s.heroOk) prob.img.push(id + (s.heroDone ? ' (broken)' : ' (slow)'));
      if (!s.hasImg) prob.noImg.push(id + (s.noimg ? '' : ' (SILENT)'));
      if (s.bad.length) prob.links.push(id + ' ' + s.bad.join(' '));
      if (s.raw || s.empty) prob.raw.push(id + ' ' + (s.raw || s.empty + ' empty'));
      if (s.studyChip !== s.hasInsp || s.deepBtn !== s.osd || s.readBox !== s.hasRead) prob.chips.push(id);
      if (s.hasRead && (s.readTxt !== s.about || (!s.hasDeep && s.tiers.length))) prob.tabs.push(id);
      if ((s.wish || s.conf === 'unsure' || !s.conf) && s.chips.some(c => /^seen/.test(c))) prob.wishSeen.push(id);
      if (errors.length > e0) prob.err.push(id + ': ' + short(errors.slice(e0)[0], 80));
    }
    say('info', ids.length + ' works opened, one in forty');
    check(prob.open.length === 0, 'each opens in the reader', prob.open.length + ' did not (' + prob.open.slice(0, 6).join(', ') + ')');
    check(prob.meta.length === 0, 'title line agrees with the data', prob.meta.length + ' disagree (' + prob.meta.slice(0, 4).join(' · ') + ')');
    check(prob.img.length === 0, 'every work with an image shows it', prob.img.length + ' of ' + (ids.length - prob.noImg.length) + ' did not within 10 s (' + prob.img.slice(0, 8).join(', ') + ')');
    check(!prob.noImg.some(q => /SILENT/.test(q)), 'a work with no image says why in the reader', prob.noImg.length + ' of ' + ids.length + ' have no image in the data (' + prob.noImg.slice(0, 6).join(', ') + ')');
    check(prob.links.length === 0, 'every internal link resolves', prob.links.length + ' with dead links (' + prob.links.slice(0, 4).join(' · ') + ')');
    check(prob.raw.length === 0, 'nothing empty or raw on screen', prob.raw.length + ' (' + prob.raw.slice(0, 4).join(' · ') + ')');
    check(prob.chips.length === 0, 'study chip, deep zoom and read box agree with the data', prob.chips.length + ' disagree (' + prob.chips.slice(0, 6).join(', ') + ')');
    check(prob.tabs.length === 0, 'the read opens on its Info text, with tabs only when an Interpretation exists', prob.tabs.length + ' do not (' + prob.tabs.slice(0, 6).join(', ') + ')');
    check(prob.wishSeen.length === 0, 'no work not met (wish, unsure, or no seenConfidence) is labelled "seen"', prob.wishSeen.length + ' of the sample are (' + prob.wishSeen.slice(0, 6).join(', ') + ')');
    check(prob.err.length === 0, 'no page errors while opening them', prob.err.length + ' (' + prob.err.slice(0, 3).join(' · ') + ')');
    // the toured ones in the sample, and every 40th tour, in the study
    const tids = await x('Object.keys(__rd.I()).filter((k, i) => i % 40 === 0 && WORK_BY_ID[k])');
    const bad = [];
    for (const id of tids) { const s = await studyCase('tour', id); if (!s) bad.push(id); }
    say('info', tids.length + ' tours opened in the study, one in forty (lines above)');
  });

  // ── layout ──
  await section('layout, tap targets, selection', async () => {
    await pageUp('work/' + C.full, "!!document.querySelector('.cv-reader')"); await heroWait(); await settle(600);
    const pw = await x('__rd.pageWide()'); if (pw) say('info', 'the page beneath is wider than the screen: ' + pw);
    const o = await x('__rd.overflow()'); check(o.length === 0, 'the reader has no sideways scroll', o.map(q => q.who + ' ' + q.sw + '>' + q.cw).join(' · ') || W + 'px clean');
    const sm = await x("__rd.small(document.querySelector('.cv-reader'))");
    if (PHONE) check(sm.length === 0, 'the reader\'s controls are big enough to tap', sm.length + ' under 24px: ' + sm.slice(0, 12).join(' · ')); else say('info', 'reader controls under 24px in one dimension: ' + (sm.slice(0, 12).join(' · ') || 'none'));
    const geo = await x("(() => { const r = document.querySelector('.cv-reader').getBoundingClientRect(); const c = document.querySelector('.cv-reader .cv-r-close').getBoundingClientRect(); return { r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], c: [Math.round(c.left), Math.round(c.top), Math.round(c.width)] }; })()");
    say('info', 'reader panel ' + geo.r.join(',') + ' · ✕ at ' + geo.c.join(','));
    await x("document.querySelector('.cv-reader').scrollTop = 99999"); await settle(400);
    const cl = await at('.cv-reader .cv-r-close'); check(!!cl && cl.t >= 0 && cl.b <= H, 'the ✕ stays on screen when the panel is scrolled to its end', cl ? 'at ' + cl.x + ',' + cl.y : 'off screen');
    await shot('70-reader-bottom');
    if (!PHONE) { await x("document.querySelector('.cv-reader').scrollTop = 0"); const t = await atVis('.cv-reader .cv-r-read-txt');
      if (t) { await drag(t.l + 8, t.t + 6, t.l + Math.min(300, t.w - 10), t.t + 30); await settle(300); const sel = await x('String(getSelection()).length'); check(sel > 10, 'the read text can be selected with the mouse', sel + ' characters selected by a drag'); await x('getSelection().removeAllRanges()'); } }
    await pageUp('study/' + C.full, "!!document.querySelector('.cv-study')"); await settle(2500);
    const o2 = await x('__rd.overflow()'); check(o2.length === 0, 'the study has no sideways scroll', o2.map(q => q.who + ' ' + q.sw + '>' + q.cw).join(' · ') || 'clean');
    const sm2 = await x("__rd.small(document.querySelector('.cv-study'))");
    if (PHONE) check(sm2.length === 0, 'the study\'s controls are big enough to tap', sm2.length + ' under 24px: ' + sm2.slice(0, 12).join(' · ')); else say('info', 'study controls under 24px: ' + (sm2.slice(0, 10).join(' · ') || 'none'));
    const geo2 = await x("(() => { const v = document.querySelector('.cv-study-viewer').getBoundingClientRect(), p = document.querySelector('.cv-study-pane'); const pb = p ? p.getBoundingClientRect() : null; return { v: Math.round(v.width) + 'x' + Math.round(v.height), p: pb ? Math.round(pb.width) + 'x' + Math.round(pb.height) + ' at y ' + Math.round(pb.top) : 'none' }; })()");
    say('info', 'study viewer ' + geo2.v + ' · pane ' + geo2.p);
    if (!PHONE) { await x("document.querySelector('.cv-study-back').focus()"); const walk = []; for (let i = 0; i < 8; i++) { await tab(); walk.push(await x('__rd.focusDesc()')); }
      say(walk.every(w => /in study/.test(w)) ? 'ok' : 'FINDING', 'Tab walks the study\'s own controls — ' + walk.map(w => w.replace(' (in study)', '')).join(' → ')); }
    await shot('71-study-layout');
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
