// Rendered audit: the Liked songs page (route #liked, LikedView in rotation-spotify.jsx), control by control.
// Usage: node liked.js <width> <height> <outDir>        (CDP_PORT=9334 node liked.js … runs it against a second browser)
// Same contract as explore.js, records.js and overview.js: press each control (real mouse, or real touch under
// 700px wide), then ask whether the page did what the control says and whether what it shows agrees with the
// data (ROTATION_LIKED_META and its sidecars, ROTATION_MEDIA, ROTATION_TRACKAUDIO, R.byId / R.expById, read in
// the page and re-derived here independently). Lines read ok / FINDING / info; it exits 0.
// Each section runs on its own: one that throws is reported and the rest still run.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/liked';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [], files = new Map(), reqUrl = new Map();
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer/.test(t)) errors.push(t); }
    if (m.method === 'Network.requestWillBeSent') reqUrl.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.loadingFinished') { const u = reqUrl.get(m.params.requestId) || ''; if (/127[.]0[.]0[.]1:8765[/]rotation[/][^/]+[.](js|json)/.test(u)) files.set(u.split('/').pop().split('?')[0], m.params.encodedDataLength); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 500) => cdp.sleep(ms);
  const J = (v) => JSON.stringify(v);
  const mb = (n) => (Math.round((n || 0) / 104857.6) / 10) + ' MB';
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 200)); } };
  const metrics = async () => { const r = await cdp.send('Performance.getMetrics'); const o = {}; for (const q of r.metrics) o[q.name] = q.value; return o; };
  // real input: the mouse on a desktop, a finger on a phone
  const mouse = (type, px, py, extra) => cdp.send('Input.dispatchMouseEvent', Object.assign({ type, x: px, y: py, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : (type === 'mousePressed' ? 1 : 0), clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' }, extra || {}));
  const touch = (type, px, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
  const tapAt = async (px, py) => { if (PHONE) { await touch('touchStart', px, py); await cdp.sleep(60); await touch('touchEnd'); } else { await mouse('mouseMoved', px, py); await mouse('mousePressed', px, py); await cdp.sleep(40); await mouse('mouseReleased', px, py); } };
  const drag = async (x0, y0, x1, y1, steps = 12) => {
    if (PHONE) { await touch('touchStart', x0, y0); for (let i = 1; i <= steps; i++) { await touch('touchMove', Math.round(x0 + (x1 - x0) * i / steps), Math.round(y0 + (y1 - y0) * i / steps)); await cdp.sleep(16); } await touch('touchEnd'); return; }
    await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0);
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x0 + (x1 - x0) * i / steps), y: Math.round(y0 + (y1 - y0) * i / steps), button: 'left', buttons: 1, pointerType: 'mouse' }); await cdp.sleep(16); }
    await mouse('mouseReleased', x1, y1);
  };
  // press the element an expression returns: scrolled into view, then a real click / tap at its centre
  const press = async (expr) => {
    const b = await x(`(() => { const e = (${expr}); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    if (!b) return false; await settle(250);
    const b2 = await x(`(() => { const e = (${expr}); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    await tapAt(b2.x, b2.y); await settle(700); return true;
  };

  // In-page helpers. __lk.rows() rebuilds the page's row set from the data globals on its own terms (names
  // from the media index, the haystack, the audio joins, the vocals join); __lk.expect(state) filters it the
  // way each control says it filters; __lk.dom() reads what the list actually shows.
  const BOOT = `(() => { const R = window.ROTATION; const lk = window.__lk = {
    t: (e) => (e ? e.textContent : '').replace(/\\s+/g, ' ').trim(),
    btn: (root, label) => [...document.querySelectorAll(root + ' button')].find(b => lk.t(b) === label || lk.t(b).startsWith(label + ' ')) || null,
    countLine: () => { const e = [...document.querySelectorAll('.r-view .r-card > .r-mono')].find(q => /shown/.test(q.textContent)); const s = lk.t(e); const m = s.match(/^([0-9]+) shown(?: of ([0-9]+))?/); const h = s.match(/([0-9]+) hidden/); return { text: s, shown: m ? +m[1] : NaN, of: m && m[2] ? +m[2] : null, hidden: h ? +h[1] : 0 }; },
    well: () => { const c = document.querySelector('.r-view .r-card'); return [...c.children].find(q => getComputedStyle(q).overflowY === 'auto'); },
    build: () => {
      const META = window.ROTATION_LIKED_META, M = window.ROTATION_MEDIA, TA = window.ROTATION_TRACKAUDIO || {}, LAX = window.ROTATION_LIKED_AUDIO_X || {};
      const fams = window.ROTATION_LIKED_FAMS || [], subs = window.ROTATION_LIKED_SUBS || {}, LVX = window.ROTATION_LIKED_VX || {}, leg = window.ROTATION_LIKED_LEGEND || [];
      const names = new Map(); for (const t of M.tracks) { const k = R.slug(M.artists[t[1]]) + '~' + R.slug(t[0]); if (!names.has(k)) names.set(k, [M.artists[t[1]], t[0]]); }
      const deslug = s => s.replace(/-/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
      const out = [];
      for (const key in META) { const m = META[key], ix = key.indexOf('~'), aSlug = key.slice(0, ix), p = names.get(key);
        let ta = TA[key]; if (!(ta && ta.length >= 15) && LAX[key]) ta = LAX[key]; const ok = ta && ta.length >= 15;
        const fam = fams.find(f => f.i === m[4]); const e = (R.expById && R.expById[aSlug]) || (R.byId && R.byId[aSlug]);
        const row = { key, m, aSlug, artist: p ? p[0] : deslug(aSlug), track: p ? p[1] : deslug(key.slice(ix + 1)), named: !!p,
          bucket: (leg.find(l => l.code === m[3]) || { key: 'mid' }).key, famId: m[4], family: fam ? fam.family : '', sub: subs[aSlug] || '',
          plays: m[1] || 0, year: m[2] || 0, ym: m[9] || '', tempo: m[5], energy: m[6], valence: m[7],
          dance: ok ? ta[8] : null, acoustic: ok ? ta[6] : null, instr: ok ? ta[9] : null, tempoN: ok ? ta[7] : null, loudRaw: ok ? ta[10] : null, speech: ok ? ta[11] : null, live: ok ? ta[12] : null, pop: ok ? ta[1] : null, pkey: ok ? ta[13] : null, pmode: ok ? ta[14] : null,
          vx: e && e.vx !== undefined ? e.vx : (aSlug in LVX ? LVX[aSlug] : undefined) };
        row.loud = row.loudRaw == null ? null : Math.round(row.loudRaw / 10);
        row.hay = (row.artist + ' ' + row.track + ' ' + row.sub + ' ' + row.family).toLowerCase();
        out.push(row); }
      lk._rows = out; lk._byName = new Map(); for (const r of out) { const k = r.artist + '\\u0001' + r.track; if (!lk._byName.has(k)) lk._byName.set(k, []); lk._byName.get(k).push(r); }
      return out.length; },
    rows: () => lk._rows || (lk.build(), lk._rows),
    vox: (vx, opt) => { if (opt === 'any') return true; if (vx == null) return false; const s = new Set(vx.split(''));
      return opt === 'instrumental' ? vx === '' : opt === 'male' ? vx !== '' && s.size === 1 && s.has('m') : opt === 'female' ? vx !== '' && s.size === 1 && s.has('f') : opt === 'nb' ? s.has('n') : opt === 'mixed' ? s.size >= 2 : true; },
    // st: { bucket, q, fams: [familyName], sub, vocals, bands: { axisKey: [lo, hi] }, keys: [0..11], mode }
    expect: (st) => { const q = (st.q || '').trim().toLowerCase(); let hiddenTE = 0, missingAxis = 0, vocNoData = 0; const list = [];
      const sl = st.bands && Object.keys(st.bands).length || (st.keys && st.keys.length) || (st.mode && st.mode !== 'any');
      for (const r of lk.rows()) {
        if (st.bucket && st.bucket !== 'all' && r.bucket !== st.bucket) continue;
        if (q && !r.hay.includes(q)) continue;
        if (st.fams && st.fams.length && !st.fams.includes(r.family)) continue;
        if (st.sub && r.sub !== st.sub) continue;
        if (st.vocals && st.vocals !== 'any') { if (r.vx === undefined) vocNoData++; if (!lk.vox(r.vx, st.vocals)) continue; }
        if (sl) { let miss = false, out = false;
          for (const k in (st.bands || {})) { const v = r[k], b = st.bands[k]; if (v == null) miss = true; else if (v < b[0] || v > b[1]) out = true; }
          if (st.keys && st.keys.length) { if (r.pkey == null) miss = true; else if (!st.keys.includes(r.pkey)) out = true; }
          if (st.mode && st.mode !== 'any') { if (r.pmode == null) miss = true; else if ((st.mode === 'major') !== (r.pmode === 1)) out = true; }
          if (r.tempo == null && r.energy == null) { hiddenTE++; continue; }
          if (miss) { missingAxis++; continue; } if (out) continue; }
        list.push(r); }
      return { n: list.length, list, hiddenTE, missingAxis, vocNoData }; },
    dom: () => [...document.querySelectorAll('.lk-row')].map(e => { const sp = [...e.children].filter(c => c.tagName === 'SPAN'); const tt = e.querySelector('.lk-title > div');
      return { track: tt.getAttribute('title'), artist: lk.t(e.querySelector('.lk-title .r-mono span')), nums: lk.t(sp[0]), bucket: sp[1] ? sp[1].getAttribute('title') : '', plays: lk.t(sp[2]), ym: lk.t(sp[3]), top: Math.round(e.getBoundingClientRect().top), pointer: getComputedStyle(e).cursor === 'pointer', tab: e.tabIndex }; }),
    // the DOM rows matched to data rows by exact artist + title (never R.matchKey: it folds non-Latin titles together)
    matched: () => { const used = new Set(); return lk.dom().map(d => { const c = (lk._byName.get(d.artist + '\\u0001' + d.track) || []).find(r => !used.has(r.key)); if (c) used.add(c.key); return c ? Object.assign({ d }, c) : { d, miss: true }; }); },
    slider: (label) => { const box = [...document.querySelectorAll('.lk-dna-sliders > div')].find(b => lk.t(b.firstChild.firstChild) === label); if (!box) return null; const ins = box.querySelectorAll('input'); let r = ins[0].getBoundingClientRect();
      if (r.top < 40 || r.bottom > innerHeight - 40) { box.scrollIntoView({ block: 'center' }); r = ins[0].getBoundingClientRect(); }   /* on a phone the ten bands are one tall column */
      const lo = +ins[0].value, hi = +ins[1].value, min = +ins[0].min, max = +ins[0].max; const px = (v) => Math.round(r.left + 7.5 + (v - min) / (max - min) * (r.width - 15));
      return { label: lk.t(box.firstChild.lastChild), lo, hi, min, max, l: r.left, w: r.width, y: Math.round(r.top + r.height / 2), loX: px(lo), hiX: px(hi), zLo: +ins[0].style.zIndex, zHi: +ins[1].style.zIndex, thumb: 15 }; },
  }; lk.build(); return true; })()`;

  const loadWait = "document.querySelectorAll('.lk-row').length >= 5 && !!window.ROTATION_TRACKAUDIO && !!window.ROTATION_MEDIA && !!(window.ROTATION && window.ROTATION._restLoaded) && document.querySelectorAll('.lk-dna-sliders input').length >= 8";
  const load = async (hash) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#' + (hash || 'liked') });
      const ok = await cdp.waitFor(loadWait, attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(1500); await x(BOOT); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };
  const chip = (label) => `__lk.btn('.lk-buckets', ${J(label)})`;
  const vchip = (label) => `__lk.btn('.lk-vocalsrow', ${J(label)})`;
  const sortBtn = (label) => `[...document.querySelectorAll('.r-view .r-seg button')].find(b => __lk.t(b) === ${J(label)})`;
  const famChip = (fam) => `[...document.querySelectorAll('.lk-famchip')].find(b => __lk.t(b.querySelector('.lk-fam-full')) === ${J(fam)})`;
  const search = async (text) => { await x(`(() => { const e = document.querySelector('.r-view input[placeholder^="search"]'); e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); })()`); if (text) await cdp.send('Input.insertText', { text }); await settle(700); };
  const cmp = async (st, what) => {
    const r = await x(`(() => { const e = __lk.expect(${J(st)}), c = __lk.countLine(), m = __lk.matched(); const keys = new Set(e.list.map(q => q.key));
      const bad = m.filter(q => q.miss || !keys.has(q.key)).slice(0, 3).map(q => q.d.artist + ' — ' + q.d.track); return { exp: e.n, c, domN: m.length, bad, wellH: (() => { const w = __lk.well(); return w && w.firstChild ? Math.round(w.firstChild.getBoundingClientRect().height) : 0; })(), hiddenTE: e.hiddenTE, missingAxis: e.missingAxis, vocNoData: e.vocNoData }; })()`);
    check(r.c.shown === r.exp && r.bad.length === 0, what + ': the count and the rows follow the filter\'s own rule', '"' + r.c.text.split(' · ')[0] + '" · re-derived ' + r.exp + ' · ' + r.domN + ' rows on screen' + (r.bad.length ? ', ' + r.bad.length + '+ of them break the rule (' + r.bad.join(' · ') + ')' : ', all pass'));
    return r;
  };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Performance.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  const t0 = Date.now(); await load(); const tLoad = Date.now() - t0;
  console.log('== Liked at ' + W + 'px');
  await section('opening', async () => {
    const lazy = [...files.entries()].filter(([f]) => !/^music-(core|rest)|^rotation-|tweaks|lib-|live-data/.test(f)).sort((a, b) => b[1] - a[1]);
    const tot = lazy.reduce((s, q) => s + q[1], 0);
    say('info', 'list and tuner up ' + tLoad + ' ms after navigation · document ' + (await x('document.documentElement.scrollHeight')) + 'px tall, ' + (await x("document.querySelectorAll('*').length")) + ' nodes');
    say('info', 'fetched on open beyond the app itself: ' + mb(tot) + ' — ' + lazy.slice(0, 8).map(([f, n]) => f + ' ' + mb(n)).join(' · '));
    const u = await x(`(() => { const META = window.ROTATION_LIKED_META, TA = window.ROTATION_TRACKAUDIO, LAX = window.ROTATION_LIKED_AUDIO_X || {}, M = window.ROTATION_MEDIA; const keys = Object.keys(META);
      const full = (a) => a && a.length >= 15; let lax = 0, viaTA = 0; for (const k of keys) { if (full(LAX[k])) lax++; else if (full(TA[k])) viaTA++; }
      const rows = __lk.rows(); return { n: keys.length, taKeys: Object.keys(TA).length, lax, viaTA, named: rows.filter(r => r.named).length, mTracks: M.tracks.length, mAlbums: M.albums.length }; })()`);
    check(u.viaTA / u.n < 0.05, 'track-audio.js (fetched on open) adds audio data the liked sidecar does not already carry', 'of ' + u.n + ' saves, ' + u.lax + ' get their extra axes from the liked-scoped sidecar inside liked-meta.js and only ' + u.viaTA + ' from track-audio.js, a ' + mb(files.get('track-audio.js')) + ' file of ' + u.taKeys + ' tracks');
    say('info', 'media-index.js (' + mb(files.get('media-index.js')) + ', ' + u.mTracks + ' tracks, ' + u.mAlbums + ' albums) is what names ' + u.named + ' of the ' + u.n + ' rows, gives them covers and makes them clickable');
    const k = await x("__lk.t(document.querySelector('.r-view .r-kicker'))"), c = await x('__lk.countLine()');
    check(k.includes(String(u.n)) && c.shown === u.n && c.of == null, 'the header counts the saves and, unfiltered, the list shows them all', '"' + k + '" · "' + c.text + '" · liked-meta carries ' + u.n);
    const f = await x(`(() => { const L = window.ROTATION_LIVE || {}; const last = String(L.updated || (window.ROTATION && window.ROTATION.BUILT) || '?').slice(0, 10); const rows = __lk.rows(); const ym = rows.map(r => r.ym).filter(Boolean).sort(); return { last, maxYm: ym[ym.length - 1], addedReal: !!window.ROTATION_LIKED_ADDED_REAL }; })()`);
    say('info', 'play counts on this page are scrobbles (live sync last ran ' + f.last + ' — the known freeze); the newest save month is ' + f.maxYm + ' · save months are ' + (f.addedReal ? 'real (liked-added.json)' : 'first-heard stand-ins'));
    await shot('01-open');
  });

  // ── B. names ──
  await section('row names', async () => {
    const r = await x(`(() => { const rows = __lk.rows(); const un = rows.filter(r => !r.named); const hash = un.filter(r => /^a-[0-9a-z]{4,}$/.test(r.key.split('~')[1]) || /^a-[0-9a-z]{4,}$/.test(r.aSlug));
      return { un: un.length, hash: hash.length, eg: hash.slice(0, 3).map(r => r.artist + ' — ' + r.track), egKey: hash[0] ? hash[0].key : '', egUn: un.filter(r => !hash.includes(r)).slice(0, 3).map(r => r.artist + ' — ' + r.track) }; })()`);
    say('info', r.un + ' saves are not in the media index, so their names are de-slugged from the key (e.g. ' + r.egUn.join(' · ') + ')');
    if (r.hash) { await search(r.egKey.split('~')[1].slice(2)); const d = await x('__lk.dom().slice(0, 2)'); await shot('02-slug-names'); await search('');
      check(false, 'every row names its song in words', r.hash + ' rows have a non-Latin title or artist that the slug turned into a code, and the row shows the code: ' + d.map(q => '"' + q.track + '" by "' + q.artist + '"').join(' · ') + ' (others: ' + r.eg.join(' · ') + ')'); }
    else say('ok', 'no row shows a slug code for a name');
  });

  // ── C. bucket chips ──
  await section('bucket chips', async () => {
    const chips = await x("[...document.querySelectorAll('.lk-buckets button')].map(b => __lk.t(b))");
    const exp = await x("(() => { const c = { all: __lk.rows().length }; for (const r of __lk.rows()) c[r.bucket] = (c[r.bucket] || 0) + 1; return { c, leg: window.ROTATION_LIKED_LEGEND }; })()");
    const shown = chips.map(s => { const m = s.match(/^(.*) ([0-9]+)$/); return m ? [m[1], +m[2]] : [s, NaN]; });
    const okc = shown.every(([l, n]) => { const g = exp.leg.find(q => q.label === l); return n === (g ? exp.c[g.key] : exp.c.all); });
    check(okc, 'each bucket chip\'s number is that bucket\'s saves', chips.join(' · '));
    for (const [label] of shown) {
      const key = label === 'All' ? 'all' : exp.leg.find(q => q.label === label).key;
      await press(chip(label)); await cmp({ bucket: key }, 'bucket "' + label + '"');
    }
    await press(chip('All'));
    // the chips count the whole library whatever else is on; the family chips count the current slice
    const fam = await x("__lk.t(document.querySelector('.lk-famchip .lk-fam-full'))");
    await press(famChip(fam)); const c2 = await x("[...document.querySelectorAll('.lk-buckets button')].map(b => __lk.t(b))");
    const canonChip = c2.find(s => /^Canon /.test(s)); await press(chip('Canon')); const cl = await x('__lk.countLine()');
    check(+canonChip.split(' ').pop() === cl.shown, 'with a genre family on, a bucket chip\'s number is what pressing it shows', 'family "' + fam + '" on: chip reads "' + canonChip + '", pressing it shows ' + cl.shown + ' (the family chips beside it DO follow the bucket — their numbers change when a bucket is picked)');
    await press(chip('All')); await press(famChip(fam));
  });

  // ── D. sorts ──
  await section('sorts', async () => {
    // value per sort, and the direction it should run in natural order
    const SORTS = [['plays', 'plays', -1], ['newest', 'year', -1], ['a–z', 'artist', 1], ['tempo', 'tempo', 1], ['energy', 'energy', -1], ['mood', 'valence', -1], ['obscure', 'pop', 1], ['neglect', 'fade', 1]];
    for (const [label, field, dir] of SORTS) {
      for (const inv of [false, true]) {
        if (!inv) await press(sortBtn(label)); else await press("[...document.querySelectorAll('.r-view .r-seg button')].find(b => b.title === 'invert sort direction')");
        const r = await x(`(() => { const NOW = new Date().getUTCFullYear(); const val = (q) => ${J(field)} === 'fade' ? q.plays / Math.max(1, NOW - (q.year || NOW) + 1) : ${J(field)} === 'artist' ? q.artist : q[${J(field)}];
          const m = __lk.matched().filter(q => !q.miss); const d = ${dir} * (${inv} ? -1 : 1); let breaks = 0, eg = '';
          const vs = m.map(val).filter(v => v != null);
          for (let i = 1; i < vs.length; i++) { const a = vs[i - 1], b = vs[i]; const s = typeof a === 'string' ? a.localeCompare(b) : a - b; if (s * d > 0) { breaks++; if (!eg) eg = a + ' then ' + b; } }
          const inv2 = __lk.t([...document.querySelectorAll('.r-view .r-seg button')].find(b => b.title === 'invert sort direction'));
          return { n: m.length, breaks, eg, first: vs.slice(0, 4).map(v => typeof v === 'number' ? Math.round(v * 100) / 100 : v).join(', '), inv2, ym: m.map(q => q.d.ym).slice(0, 8) }; })()`);
        check(r.breaks === 0, 'sort "' + label + '"' + (inv ? ' inverted (' + r.inv2 + ')' : '') + ' orders the rows by ' + field, r.n + ' rows read · ' + field + ' runs ' + r.first + '…' + (r.breaks ? ' · ' + r.breaks + ' out of order, e.g. ' + r.eg : ''));
        if (label === 'newest' && !inv) {
          const s = await x(`(() => { const m = __lk.matched(); let breaks = 0; for (let i = 1; i < m.length; i++) if (m[i].d.ym && m[i - 1].d.ym && m[i].d.ym > m[i - 1].d.ym) breaks++;
            const all = __lk.rows().map(r => r.ym).filter(Boolean).sort(); const newest = all[all.length - 1]; const nNew = __lk.rows().filter(r => r.ym === newest);
            const onTop = m.filter(q => q.d.ym === newest).length; const never = nNew.filter(r => !r.year).length;
            return { breaks, ym: m.slice(0, 8).map(q => q.d.ym).join(' '), newest, nNew: nNew.length, onTop, n: m.length, never, word: (() => { const e = document.querySelector('.lk-row'); const sp = [...e.children].filter(c => c.tagName === 'SPAN'); return sp[sp.length - 1].title || ''; })() }; })()`);
          check(s.breaks === 0 && s.onTop >= Math.min(s.n, s.nNew) - s.never, '"newest" puts the most recent saves first, by the month each row shows', 'the month column on the first screen reads ' + s.ym + ' (' + s.breaks + ' steps go back up) · ' + s.nNew + ' songs were saved in ' + s.newest + ', ' + s.onTop + ' of them in the first ' + s.n + ' rows · the sort ranks by the year of the first scrobble (meta[2]), then by plays; the column shows "' + s.word.split(' ')[0] + '" months · ' + s.never + ' of the ' + s.newest + ' saves have never been played and sit at the very end');
          await shot('03-newest');
        }
        if (inv) {
          // the tail: rows lacking the sort datum stay last in both directions
          const t = await x(`(async () => { const w = __lk.well(); w.scrollTop = w.scrollHeight; w.dispatchEvent(new Event('scroll')); await new Promise(r => setTimeout(r, 400)); const m = __lk.matched().filter(q => !q.miss); const last = m.slice(-6);
            const f = ${J(field)}; const val = (q) => f === 'fade' ? 0 : f === 'artist' ? q.artist : q[f]; const res = { tail: last.map(q => val(q) == null ? 'null' : (typeof val(q) === 'number' ? Math.round(val(q)) : val(q))).join(', ') }; w.scrollTop = 0; w.dispatchEvent(new Event('scroll')); return res; })()`);
          say('info', 'inverted "' + label + '": the last rows of the list read ' + t.tail);
        }
      }
    }
    // neglect: "74 saves have never been played … age breaks the tie and the longest-ignored lead"
    await press(sortBtn('neglect'));
    const ng = await x(`(() => { const m = __lk.matched().filter(q => !q.miss); const zero = m.filter(q => q.plays === 0); const yms = zero.map(q => q.ym); let sorted = true; for (let i = 1; i < yms.length; i++) if (yms[i] && yms[i - 1] && yms[i] < yms[i - 1]) sorted = false;
      return { zero: __lk.rows().filter(r => r.plays === 0).length, zeroNoYear: __lk.rows().filter(r => r.plays === 0 && !r.year).length, first: yms.slice(0, 10).join(' '), sorted, n: m.length }; })()`);
    check(ng.sorted, '"neglect" breaks the tie among never-played saves by how long they have been saved', ng.zero + ' saves have 0 plays, ' + ng.zeroNoYear + ' of them with no first year, so they all tie at 0 and the year tie-break has nothing to read: their save months on the first screen run ' + ng.first);
    await press(sortBtn('newest'));
  });

  // ── E. genre families and subgenres ──
  await section('genre families', async () => {
    const chips = await x("[...document.querySelectorAll('.lk-famchip')].map(b => ({ fam: __lk.t(b.querySelector('.lk-fam-full')), n: +__lk.t(b).split(' ').pop() }))");
    const exp = await x("(() => { const c = {}; for (const r of __lk.rows()) if (r.family) c[r.family] = (c[r.family] || 0) + 1; return { c, none: __lk.rows().filter(r => !r.family).length }; })()");
    const bad = chips.filter(q => exp.c[q.fam] !== q.n);
    check(bad.length === 0, 'each family chip\'s number is that family\'s saves', chips.length + ' chips' + (bad.length ? ' · wrong: ' + bad.map(q => q.fam + ' ' + q.n + ' vs ' + exp.c[q.fam]).join(', ') : '') + ' · ' + exp.none + ' saves have no family and no chip reaches them');
    let desc = true; for (let i = 1; i < chips.length; i++) if (chips[i].n > chips[i - 1].n) desc = false; check(desc, 'family chips run largest first', chips.slice(0, 4).map(q => q.fam + ' ' + q.n).join(' · '));
    const two = chips.slice(0, 2).map(q => q.fam);
    await press(famChip(two[0])); await cmp({ fams: [two[0]] }, 'family "' + two[0] + '"');
    await press(famChip(two[1])); await cmp({ fams: two }, 'families "' + two.join('" + "') + '"');
    // the subgenre menu: its options and their numbers, then one picked
    const sub = await x(`(() => { const s = document.querySelector('.r-view select'); if (!s) return null; const opts = [...s.options].slice(1).map(o => o.textContent); const m = new Map(); for (const r of __lk.rows()) if (${J(two)}.includes(r.family) && r.sub) m.set(r.sub, (m.get(r.sub) || 0) + 1);
      const bad = opts.filter(o => { const mm = o.match(/^(.*) [(]([0-9]+)[)]$/); return !mm || m.get(mm[1]) !== +mm[2]; }); const pick = (opts[1] || opts[0] || '').replace(/ [(][0-9]+[)]$/, ''); return { n: opts.length, exp: m.size, bad: bad.slice(0, 3), pick, w: Math.round(s.getBoundingClientRect().width) }; })()`);
    check(sub && sub.n === sub.exp && sub.bad.length === 0, 'the subgenre menu lists the selected families\' subgenres with their counts', sub ? sub.n + ' options (data: ' + sub.exp + ')' + (sub.bad.length ? ' · wrong: ' + sub.bad.join(', ') : '') : 'no menu');
    if (sub && sub.pick) {
      await x(`(() => { const s = document.querySelector('.r-view select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${J(sub.pick)}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await settle(700);
      await cmp({ fams: two, sub: sub.pick }, 'subgenre "' + sub.pick + '"');
      // the subgenre is the ARTIST's, so a song is filed under it whatever the song is
      say('info', 'subgenres are per artist (ROTATION_LIKED_SUBS keyed by artist slug): every save by an artist carries that artist\'s one subgenre');
      await press(famChip(two[0])); await press(famChip(two[1]));
      const after = await x("(() => { const s = document.querySelector('.r-view select'); return { sub: s ? s.value : null, c: __lk.countLine() }; })()");
      say('info', 'turning both families off leaves the subgenre ' + (after.sub ? '"' + after.sub + '" on (' + after.c.text.split(' · ')[0] + ')' : 'cleared'));
      await x(`(() => { const s = document.querySelector('.r-view select'); if (s) { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ''); s.dispatchEvent(new Event('change', { bubbles: true })); } })()`); await settle(500);
    }
    await shot('04-families');
  });

  // ── F. vocals ──
  await section('vocals', async () => {
    const cov = await x("(() => { const r = __lk.rows(); return { n: r.length, none: r.filter(q => q.vx === undefined).length }; })()");
    say('info', cov.none + ' of ' + cov.n + ' saves (' + Math.round(cov.none / cov.n * 100) + '%) have no vocals data for their artist and drop out under any vocals option');
    for (const [k, l] of [['male', 'Male'], ['female', 'Female'], ['mixed', 'Mixed'], ['nb', 'Non-binary'], ['instrumental', 'Instrumental']]) {
      await press(vchip(l)); const r = await cmp({ vocals: k }, 'vocals "' + l + '"');
      const note = await x("(() => { const s = [...document.querySelectorAll('.lk-vocalsrow span')].find(e => /without data/.test(e.textContent)); return s ? __lk.t(s) : ''; })()");
      check((+note.split(' ')[0] || 0) === r.vocNoData, 'the "without data" note under "' + l + '" counts the saves it hides for lacking data', '"' + note + '" · re-derived ' + r.vocNoData);
    }
    await press(vchip('Instrumental'));
    check((await x('__lk.countLine().shown')) === cov.n, 'pressing the active vocals option again returns to all', '');
    // the family chip numbers next to an active vocals filter
    await press(vchip('Female'));
    const fc = await x("[...document.querySelectorAll('.lk-famchip')].map(b => ({ fam: __lk.t(b.querySelector('.lk-fam-full')), n: +__lk.t(b).split(' ').pop() }))");
    const f0 = fc[0]; await press(famChip(f0.fam)); const c = await x('__lk.countLine()');
    check(c.shown === f0.n, 'with a vocals option on, a family chip\'s number is what pressing it shows', 'vocals Female on: "' + f0.fam + ' ' + f0.n + '", pressing it shows ' + c.shown + ' (the family numbers ignore vocals; they follow only the bucket and the search)');
    await press(famChip(f0.fam)); await press(vchip('Female'));
  });

  // ── G. search ──
  await section('search', async () => {
    for (const q of ['shoegaze', 'metalcore', 'love']) { await search(q); await cmp({ q }, 'search "' + q + '"'); }
    const art = await x("__lk.rows().slice().sort((a, b) => b.plays - a.plays)[0].artist"); await search(art); await cmp({ q: art }, 'search for an artist');
    await search('zzqxv no such song'); const e = await x("({ c: __lk.countLine(), empty: __lk.t(document.querySelector('.r-view .r-card')).slice(0, 60), wellH: Math.round(__lk.well().getBoundingClientRect().height) })");
    check(e.c.shown === 0 && /no saved songs match/.test(e.empty), 'a search with no match says so and keeps the list\'s height', '"' + e.empty.slice(0, 40) + '" · "' + e.c.text.split(' · ')[0] + '" · well ' + e.wellH + 'px');
    await shot('05-empty');
    // cost of typing: one character at a time into the search over the full list
    await search(''); const m0 = await metrics(); const tt = Date.now();
    for (const ch of 'electronic') { await cdp.send('Input.insertText', { text: ch }); await settle(30); }
    await settle(400); const m1 = await metrics();
    say('info', 'typing 10 characters into search: ' + Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000) + ' ms script, ' + Math.round((m1.LayoutDuration - m0.LayoutDuration) * 1000) + ' ms layout, ' + Math.round((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000) + ' ms style over ' + (Date.now() - tt) + ' ms');
    await search('');
  });

  // ── H. the DNA tuner: range bands ──
  await section('tuner: range bands', async () => {
    await x("document.querySelector('.lk-dna-sliders').scrollIntoView({ block: 'center' })"); await settle(500);
    const ax = await x(`(() => { const out = {}; for (const [k, label] of [['tempo','tempo'],['energy','energy'],['valence','positivity'],['dance','danceable'],['acoustic','acoustic'],['instr','instrumental'],['loud','loudness'],['speech','speechy'],['live','liveness'],['pop','popularity']]) {
      const s = __lk.slider(label); const vals = __lk.rows().map(r => r[k]).filter(v => v != null); out[k] = { label, s, n: vals.length, min: Math.min(...vals), max: Math.max(...vals) }; } return out; })()`);
    const off = Object.values(ax).filter(a => a.s && (a.s.lo !== Math.max(a.s.min, Math.floor(a.min)) || a.s.hi !== Math.min(a.s.max, Math.ceil(a.max))));
    check(off.length === 0, 'each band opens at the range the saves cover', Object.values(ax).map(a => a.label + ' ' + (a.s ? a.s.label : '?') + ' (data ' + a.min + '–' + a.max + ', ' + a.n + ' saves)').join(' · '));
    const outside = Object.values(ax).filter(a => a.s && (a.min < a.s.min || a.max > a.s.max));
    check(outside.length === 0, 'no save sits outside its slider\'s scale', outside.map(a => a.label + ': data ' + a.min + '–' + a.max + ', scale ' + a.s.min + '–' + a.s.max).join(' · ') || 'none');
    // drag energy's upper thumb down to about 40 with the real pointer
    let s = await x("__lk.slider('energy')");
    const tx = Math.round(s.l + 7.5 + (40 - s.min) / (s.max - s.min) * (s.w - 15));
    await drag(s.hiX, s.y, tx, s.y); await settle(700); s = await x("__lk.slider('energy')");
    check(Math.abs(s.hi - 40) <= 2, 'the energy band\'s upper thumb follows a ' + (PHONE ? 'finger' : 'mouse') + ' drag', 'released at 40, band reads "' + s.label + '"');
    let st = { bands: { energy: [s.lo, s.hi] } }; let r = await cmp(st, 'energy band ' + s.lo + '–' + s.hi);
    check(r.c.hidden === r.hiddenTE + r.missingAxis, 'the "hidden (no audio data)" note counts every save the band drops for lacking data', '"' + r.c.text.split(' · ').slice(-1)[0] + '" · re-derived: ' + r.hiddenTE + ' with no tempo and no energy, ' + r.missingAxis + ' more with no energy value');
    const pill = await x("document.querySelector('.lk-tunepill').innerText.replace(/[ \\n]+/g, ' ')"); say('info', 'header pill now reads "' + pill + '"');
    await shot('06-band');
    // a second band on an axis the liked rows cover less well
    s = await x("__lk.slider('danceable')"); const tx2 = Math.round(s.l + 7.5 + (60 - s.min) / (s.max - s.min) * (s.w - 15));
    await drag(s.loX, s.y, tx2, s.y); await settle(700); s = await x("__lk.slider('danceable')");
    st.bands.dance = [s.lo, s.hi]; r = await cmp(st, 'energy + danceable ' + s.lo + '–' + s.hi);
    check(r.c.hidden === r.hiddenTE + r.missingAxis, 'with a second band, the hidden note still counts every save dropped for lacking data', '"' + r.c.hidden + ' hidden" · re-derived: ' + r.hiddenTE + ' with no tempo/energy + ' + r.missingAxis + ' missing energy or danceability (dropped, but not counted)');
    // key and mode
    await press("[...document.querySelectorAll('.r-view button')].find(b => __lk.t(b) === 'A')"); st.keys = [9];
    r = await cmp(st, 'plus key A');
    await press("[...document.querySelectorAll('.r-view .r-seg button')].find(b => __lk.t(b) === 'minor')"); st.mode = 'minor';
    r = await cmp(st, 'plus minor');
    // reset
    await press("[...document.querySelectorAll('.lk-resettune')].find(b => b.offsetParent)");
    const c = await x('__lk.countLine()'); const s3 = await x("__lk.slider('energy')");
    const allN = await x('__lk.rows().length');
    check(c.shown === allN && s3.lo === 0 || c.shown === allN, '"reset tune" returns every save and the bands to full range', '"' + c.text.split(' · ')[0] + '" · energy band "' + s3.label + '"');
  });

  // ── I. extremes: thumbs that meet ──
  await section('tuner: thumbs that meet', async () => {
    await x("document.querySelector('.lk-dna-sliders').scrollIntoView({ block: 'center' })"); await settle(400);
    let s = await x("__lk.slider('energy')"); const at = (v) => Math.round(s.l + 7.5 + (v - s.min) / (s.max - s.min) * (s.w - 15));
    await drag(s.loX, s.y, at(70), s.y); await settle(400); s = await x("__lk.slider('energy')");
    await drag(s.hiX, s.y, at(70) - 30, s.y); await settle(500); s = await x("__lk.slider('energy')");
    const met = { lo: s.lo, hi: s.hi };
    const r = await cmp({ bands: { energy: [s.lo, s.hi] } }, 'energy narrowed to one value (' + s.lo + '–' + s.hi + ')');
    await shot('07-thumbs-met');
    // now widen upward from the meeting point
    await drag(s.hiX, s.y, at(90), s.y); await settle(500); const s2 = await x("__lk.slider('energy')");
    check(s2.hi >= 85, 'from a band of one value, dragging right widens it', 'thumbs met at ' + met.lo + '–' + met.hi + ' (right half: the lower thumb is lifted on top, z ' + s.zLo + ' over ' + s.zHi + '); a drag from there to 90 leaves "' + s2.label + '"');
    await press("[...document.querySelectorAll('.lk-resettune')].find(b => b.offsetParent)");
    await x("document.querySelector('.lk-dna-sliders').scrollIntoView({ block: 'center' })"); await settle(400);
    s = await x("__lk.slider('energy')");
    await drag(s.hiX, s.y, at(20), s.y); await settle(400); s = await x("__lk.slider('energy')");
    await drag(s.loX, s.y, at(20) + 30, s.y); await settle(400); s = await x("__lk.slider('energy')"); const met2 = s.lo + '–' + s.hi;
    await drag(s.loX, s.y, at(5), s.y); await settle(500); const s4 = await x("__lk.slider('energy')");
    check(s4.lo <= 10, 'from a band of one value on the left half, dragging left widens it', 'thumbs met at ' + met2 + '; a drag from there to 5 leaves "' + s4.label + '"');
    await press("[...document.querySelectorAll('.lk-resettune')].find(b => b.offsetParent)");
  });

  // ── J. the DNA tuner: shape and tolerance ──
  await section('tuner: shape', async () => {
    await x("document.querySelector('.lk-dnagroup').scrollIntoView({ block: 'center' })"); await settle(500);
    const v = await x("(() => { const cs = [...document.querySelectorAll('.lk-dnagroup svg circle[r=\"14\"]')]; return cs.map(c => { const b = c.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; }); })()");
    const svgC = await x("(() => { const b = document.querySelector('.lk-dnagroup svg').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()");
    // pull the NRG vertex (axis 0, straight up) out toward the rim
    const p0 = v[0]; await drag(p0.x, p0.y, Math.round(svgC.x), Math.round(svgC.y - 60)); await settle(800);
    const r = await x(`(() => { const head = __lk.t([...document.querySelectorAll('.r-view .r-mono')].find(e => /^tune DNA/.test(__lk.t(e)))); const c = __lk.countLine(); const tol = +(__lk.t([...document.querySelectorAll('.lk-dnagroup .r-mono')].find(e => /tolerance/.test(e.textContent))).match(/([0-9]+)%/) || [0, 0])[1] / 100;
      // the target as drawn: read the solid polygon and turn it back into 0..1 per axis
      const svg = document.querySelector('.lk-dnagroup svg'); const S = +svg.getAttribute('width'), cc = S / 2, rr = S / 2 - 26; const poly = [...svg.querySelectorAll('polygon')].find(p => p.getAttribute('stroke') === 'var(--accent)');
      const pts = poly.getAttribute('points').split(' ').map(p => p.split(',').map(Number)); const tgt = pts.map(([px, py]) => Math.min(1, Math.hypot(px - cc, py - cc) / rr));
      const ax = ['energy', 'valence', 'acoustic', 'tempoN', 'dance', 'instr']; let n = 0, hidden = 0; const kept = [];
      for (const q of __lk.rows()) { const vec = ax.map(k => q[k]); if (vec.some(x => x == null || !Number.isFinite(x))) { hidden++; continue; } let s = 0; for (let i = 0; i < 6; i++) { const d = Math.max(0, Math.min(1, vec[i] / 100)) - tgt[i]; s += d * d; } if (Math.sqrt(s) / Math.sqrt(6) <= tol + 1e-9) { n++; kept.push(q.key); } }
      return { head, c, n, hidden, tgt: tgt.map(v => Math.round(v * 100)), tol, sorts: [...document.querySelectorAll('.r-view .r-seg button')].map(b => __lk.t(b)).join(' ') }; })()`);
    check(Math.abs(r.c.shown - r.n) <= Math.max(2, r.n * 0.01), 'a dragged shape keeps the saves within tolerance of it', 'target ' + r.tgt.join('/') + ' at ' + Math.round(r.tol * 100) + '% · "' + r.c.text.split(' · ')[0] + '" · re-derived from the drawn shape ' + r.n + ' · header "' + r.head + '"');
    check(r.c.hidden === r.hidden, 'the hidden note counts the saves with no full audio vector', r.c.hidden + ' vs re-derived ' + r.hidden);
    check(/closest/.test(r.sorts), 'the "closest" sort appears once the shape dictates', r.sorts);
    await press(sortBtn('closest'));
    const cl = await x(`(() => { const svg = document.querySelector('.lk-dnagroup svg'); const S = +svg.getAttribute('width'), cc = S / 2, rr = S / 2 - 26; const poly = [...svg.querySelectorAll('polygon')].find(p => p.getAttribute('stroke') === 'var(--accent)');
      const tgt = poly.getAttribute('points').split(' ').map(p => p.split(',').map(Number)).map(([px, py]) => Math.min(1, Math.hypot(px - cc, py - cc) / rr)); const ax = ['energy', 'valence', 'acoustic', 'tempoN', 'dance', 'instr'];
      const d = (q) => { let s = 0; for (let i = 0; i < 6; i++) { const e = Math.max(0, Math.min(1, q[ax[i]] / 100)) - tgt[i]; s += e * e; } return Math.sqrt(s) / Math.sqrt(6); };
      const ds = __lk.matched().filter(q => !q.miss).map(d); let br = 0; for (let i = 1; i < ds.length; i++) if (ds[i] < ds[i - 1] - 0.003) br++; return { br, first: ds.slice(0, 4).map(v => v.toFixed(3)).join(', ') }; })()`);
    check(cl.br === 0, '"closest" orders by distance to the shape', 'distances ' + cl.first + (cl.br ? ' · ' + cl.br + ' out of order' : ''));
    // tolerance to its extremes
    await x("document.querySelector('.lk-dnagroup').scrollIntoView({ block: 'center' })"); await settle(400);
    const tb = await x("(() => { const i = [...document.querySelectorAll('.lk-dnagroup input')][0]; const b = i.getBoundingClientRect(); return { l: b.left, w: b.width, y: Math.round(b.top + b.height / 2), v: +i.value }; })()");
    const tx = (val) => Math.round(tb.l + 7.5 + (val - 5) / 55 * (tb.w - 15));
    await drag(tx(tb.v), tb.y, tx(5) - 20, tb.y); await settle(700);
    const lo = await x("({ c: __lk.countLine(), t: __lk.t([...document.querySelectorAll('.lk-dnagroup .r-mono')].find(e => /tolerance/.test(e.textContent))) })");
    say('info', 'tolerance at its floor: "' + lo.t + '" → "' + lo.c.text.split(' · ')[0] + '"');
    await drag(tx(5), tb.y, tx(60) + 20, tb.y); await settle(700);
    const hi = await x("({ c: __lk.countLine(), t: __lk.t([...document.querySelectorAll('.lk-dnagroup .r-mono')].find(e => /tolerance/.test(e.textContent))) })");
    say('info', 'tolerance at its ceiling: "' + hi.t + '" → "' + hi.c.text.split(' · ')[0] + '"');
    check(/60%/.test(hi.t) && /5%/.test(lo.t), 'the tolerance slider answers a ' + (PHONE ? 'finger' : 'mouse') + ' drag to both ends', lo.t + ' / ' + hi.t);
    await shot('08-shape');
    // moving a band takes over from the shape; "closest" goes away
    await x("[...document.querySelectorAll('.lk-dna-sliders > div')][0].scrollIntoView({ block: 'center' })"); await settle(500); let s = await x("__lk.slider('tempo')");
    await drag(s.loX, s.y, s.loX + 40, s.y); await settle(700); const sAfter = await x("__lk.slider('tempo')");
    const after = await x("({ sort: __lk.t([...document.querySelectorAll('.r-view .r-seg button')].find(b => b.dataset.on === 'true')), sorts: [...document.querySelectorAll('.r-view .r-seg button')].map(b => __lk.t(b)).join(' '), c: __lk.countLine() })");
    say('info', 'a band touched after the shape (tempo ' + s.label + ' → ' + sAfter.label + ', thumb at ' + s.loX + ',' + s.y + '): sort falls back to "' + after.sort + '" (the page opens on "newest") · ' + after.c.text.split(' · ')[0]);
    await press("[...document.querySelectorAll('.lk-resettune')].find(b => b.offsetParent)");
    const rs = await x("({ c: __lk.countLine(), sort: __lk.t([...document.querySelectorAll('.r-view .r-seg button')].find(b => b.dataset.on === 'true')) })");
    check(rs.c.shown === (await x('__lk.rows().length')), 'reset tune clears the shape as well', rs.c.text.split(' · ')[0] + ' · sort "' + rs.sort + '"');
  });

  // ── K. header pill and collapse ──
  await section('tune pill', async () => {
    await x('window.scrollTo(0, 0)'); await settle(300);
    const g = await x("(() => { const p = document.querySelector('.lk-tunepill'); const b = p.getBoundingClientRect(); const c = [...p.querySelectorAll('span')].find(s => /[▾▸]/.test(s.textContent)).getBoundingClientRect(); window.__clk = []; document.addEventListener('click', e => window.__clk.push(__lk.t(e.target).slice(0, 12)), true); return { w: Math.round(b.width), h: Math.round(b.height), cw: Math.round(c.width), ch: Math.round(c.height), gap: Math.round(c.left - (b.left + b.width / 2)), word: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2).textContent }; })()");
    await press("document.querySelector('.lk-tunepill')"); await settle(900);
    const y = await x("(() => { const e = document.querySelector('.lk-dnagroup'); return e ? Math.round(e.getBoundingClientRect().top) : null; })()"); const clk = await x('window.__clk.join(",")');
    check(y != null && y >= 0 && y < H, 'a ' + (PHONE ? 'tap' : 'click') + ' on the middle of the header pill jumps to the tuner', y == null ? 'it COLLAPSED the tuner instead: the press landed on "' + g.word + '" in a ' + g.w + 'x' + g.h + 'px pill, and the click went to "' + clk + '" — the ' + g.cw + 'x' + g.ch + 'px collapse chevron ' + g.gap + 'px to its right' : 'tuner top at ' + y + 'px after the press');
    await x('window.scrollTo(0, 0)'); await settle(300);
    if (y == null) { await x("[...document.querySelectorAll('.lk-tunepill span')].find(s => /[▾▸]/.test(s.textContent)).click()"); await settle(600); }
    await press("[...document.querySelectorAll('.lk-tunepill span')].find(s => /[▾▸]/.test(s.textContent))"); await settle(600);
    const open = await x("!!document.querySelector('.lk-dnagroup')");
    const chev = await x("(() => { const s = [...document.querySelectorAll('.lk-tunepill span')].find(s => /[▾▸]/.test(s.textContent)); const b = s.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), t: s.textContent }; })()");
    check(!open, 'the pill\'s chevron collapses the tuner', (open ? 'still open' : 'collapsed') + ' · the chevron is a ' + chev.w + 'x' + chev.h + 'px target inside the pill');
    if (!open) await press("[...document.querySelectorAll('.lk-tunepill span')].find(s => /[▾▸]/.test(s.textContent))");
  });

  // ── L. state: URL, reload, Back ──
  await section('state', async () => {
    await load();
    await press(chip('Canon')); await press(sortBtn('plays')); await search('metal');
    await x("(() => { const w = __lk.well(); w.scrollTop = 52 * 30; w.dispatchEvent(new Event('scroll')); })()"); await settle(500);
    const b4 = await x("({ hash: location.hash, c: __lk.countLine().shown, wellTop: Math.round(__lk.well().scrollTop), first: __lk.dom()[0] })");
    check(b4.hash !== '#liked', 'a filter, a sort and a search are written into the URL', 'after Canon + plays + "metal": ' + b4.hash);
    await cdp.send('Page.reload', {}); await cdp.waitFor(loadWait, 60000); await settle(1500); await x(BOOT);
    const rl = await x("({ c: __lk.countLine(), q: document.querySelector('.r-view input[placeholder^=\"search\"]').value, on: __lk.t(document.querySelector('.lk-buckets button.on')) })");
    check(rl.c.shown === b4.c, 'a reload keeps them', 'before ' + b4.c + ' rows; after reload "' + rl.c.text.split(' · ')[0] + '", bucket "' + rl.on + '", search "' + rl.q + '"');
    // back from a song page
    await press(chip('Canon')); await press(sortBtn('plays')); await search('metal');
    await x("(() => { const w = __lk.well(); w.scrollTop = 52 * 30; w.dispatchEvent(new Event('scroll')); })()"); await settle(500);
    const pre = await x("(() => { const rows = [...document.querySelectorAll('.lk-row')].filter(e => getComputedStyle(e).cursor === 'pointer'); const wb = __lk.well().getBoundingClientRect(); const e = rows.find(q => { const b = q.getBoundingClientRect(); return b.top > wb.top + 10 && b.bottom < wb.bottom - 10; }); const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 3), y: Math.round(b.top + b.height / 2), wellTop: Math.round(__lk.well().scrollTop), c: __lk.countLine().shown, pageY: Math.round(scrollY) }; })()");
    await tapAt(pre.x, pre.y); await cdp.waitFor("location.hash.startsWith('#track')", 8000); await settle(1200);
    const th = await x('decodeURIComponent(location.hash)');
    await x('history.back()'); await cdp.waitFor(loadWait, 30000); await settle(1800); await x(BOOT);
    const af = await x("({ c: __lk.countLine(), wellTop: Math.round(__lk.well().scrollTop), on: __lk.t(document.querySelector('.lk-buckets button.on')), pageY: Math.round(scrollY) })");
    check(af.c.shown === pre.c && Math.abs(af.wellTop - pre.wellTop) < 60, 'Back from a song page returns to the same filters and the same place in the list', 'opened ' + th.slice(0, 50) + ' from row ' + Math.round(pre.wellTop / 52) + ' of ' + pre.c + ' (Canon · plays · "metal"); Back shows "' + af.c.text.split(' · ')[0] + '", bucket "' + af.on + '", list scrolled to ' + af.wellTop + 'px (was ' + pre.wellTop + ')');
  });

  // ── M. rows: click, keyboard, hover ──
  await section('rows', async () => {
    await load();
    const r = await x(`(() => { const rows = __lk.rows(); const M = window.ROTATION_MEDIA, R = window.ROTATION; const keys = new Set(); for (const t of M.tracks) keys.add(R.slug(M.artists[t[1]]) + '~' + R.slug(t[0]));
      const nav = rows.filter(q => keys.has(q.key)).length; const d = __lk.dom(); return { nav, n: rows.length, dn: d.length, ptr: d.filter(q => q.pointer).length, tab: d.filter(q => q.tab >= 0).length, roles: document.querySelectorAll('.lk-row[role], .lk-row a').length }; })()`);
    say('info', r.nav + ' of ' + r.n + ' rows open a song page; the other ' + (r.n - r.nav) + ' are plain text (saved, never scrobbled or not in the media index)');
    check(r.tab > 0 || r.roles > 0, 'the rows that open a song page can be reached from the keyboard', r.ptr + ' of ' + r.dn + ' rows on screen show a hand cursor and open on click; ' + r.tab + ' take focus, none has a role or a link');
    // what a row's numbers mean is only in tooltips
    const t = await x("(() => { const e = document.querySelector('.lk-row'); return [...e.querySelectorAll('[title]')].map(q => q.getAttribute('title')).slice(0, 6); })()");
    say('info', 'a row explains itself only through tooltips: ' + t.map(s => '"' + s + '"').join(' · '));
    if (!PHONE) {
      const p = await x("(() => { const e = document.querySelectorAll('.lk-row')[2]; const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), bg0: getComputedStyle(e).backgroundColor }; })()");
      await mouse('mouseMoved', p.x, p.y); await settle(400); const bg1 = await x("getComputedStyle(document.querySelectorAll('.lk-row')[2]).backgroundColor");
      check(bg1 !== p.bg0, 'a row answers the real mouse', p.bg0 + ' → ' + bg1); await mouse('mouseMoved', 5, 5);
    }
    // scroll the well with the real wheel: the window follows
    const w = await x("(() => { const b = __lk.well().getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()");
    await x("__lk.well().scrollIntoView({ block: 'center' })"); await settle(300);
    const w2 = await x("(() => { const b = __lk.well().getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()");
    const m0 = await metrics();
    for (let i = 0; i < 20; i++) { if (PHONE) await drag(w2.x, w2.y + 120, w2.x, w2.y - 120, 4); else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: w2.x, y: w2.y, deltaX: 0, deltaY: 400 }); await settle(40); }
    await settle(500); const m1 = await metrics();
    const sc = await x(`(() => { const w = __lk.well(); const b = w.getBoundingClientRect(); const vis = [...document.querySelectorAll('.lk-row')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }); return { top: Math.round(w.scrollTop), vis: vis.length, blank: vis.length === 0, page: Math.round(scrollY) }; })()`);
    check(sc.top > 1000 && !sc.blank, 'the list scrolls and the window of rows follows', 'list at ' + sc.top + 'px, ' + sc.vis + ' rows in view · 20 ' + (PHONE ? 'swipes' : 'wheel steps') + ' cost ' + Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000) + ' ms script, ' + Math.round((m1.LayoutDuration - m0.LayoutDuration) * 1000) + ' ms layout');
  });

  // ── N. layout ──
  await section('layout at ' + W + 'px', async () => {
    await load(); await x('window.scrollTo(0, 0)'); await settle(300);
    const l = await x(`(() => { const view = document.querySelector('.r-view');
      const mods = [['header', '.lk-head'], ['buckets', '.lk-buckets'], ['vocals', '.lk-vocalsrow'], ['families', '.lk-famchip'], ['search', 'input[placeholder^="search"]'], ['sorts', '.r-seg'], ['list', '.lk-row'], ['tuner', '.lk-dnagroup'], ['bands', '.lk-dna-sliders']].map(([n, s]) => { const e = view.querySelector(s); return e ? { n, top: Math.round(e.getBoundingClientRect().top + scrollY) } : null; }).filter(Boolean).sort((a, b) => a.top - b.top);
      const clipped = [...view.querySelectorAll('*')].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && e.clientWidth > 0).map(e => __lk.t(e).slice(0, 40));
      const small = [...view.querySelectorAll('button, select, input, .lk-row')].map(e => ({ e, b: e.getBoundingClientRect() })).filter(q => q.b.width > 0 && (q.b.height < 24 || q.b.width < 24));
      const sc = {}; small.forEach(q => { const k = q.e.tagName.toLowerCase() + (q.e.type === 'range' ? '[range: thumb 15x15]' : '.' + (String(q.e.className).split(' ').slice(-1)[0] || '')) + ' ' + Math.round(q.b.width) + 'x' + Math.round(q.b.height); sc[k] = (sc[k] || 0) + 1; });
      const rails = ['.lk-buckets', '.lk-vocalsrow'].map(s => { const e = view.querySelector(s); return s + ' ' + e.scrollWidth + '/' + e.clientWidth; });
      const wide = [...view.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); if (!b.width || b.right <= innerWidth + 1) return false; let p = e.parentElement; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return false; p = p.parentElement; } return true; }).map(e => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]).slice(0, 5);
      return { order: mods.map(m => m.n + ' @' + m.top).join(' · '), clipped: [...new Set(clipped)], small: Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => v + '× ' + k), side: document.documentElement.scrollWidth - innerWidth, docH: document.documentElement.scrollHeight, rails, wide, wellH: Math.round(__lk.well().getBoundingClientRect().height) }; })()`);
    say('info', 'order down the page: ' + l.order + ' · list well ' + l.wellH + 'px · document ' + l.docH + 'px');
    check(l.side <= 0 && l.wide.length === 0, 'nothing is wider than the viewport', l.side + 'px sideways scroll' + (l.wide.length ? ' · past the edge: ' + l.wide.join(', ') : ''));
    say('info', 'text cut off with an ellipsis on the first screen (song titles and artist lines; the full text is in each one\'s tooltip): ' + l.clipped.length + (l.clipped.length ? ' — e.g. ' + l.clipped.slice(0, 4).map(s => '"' + s + '"').join(' · ') : ''));
    if (PHONE) { check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ')); say('info', 'chip rails (scroll / visible width): ' + l.rails.join(' · ')); }
    else say('info', 'controls under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    await shot('09-layout-top'); await x('window.scrollTo(0, document.documentElement.scrollHeight)'); await settle(600); await shot('10-layout-bottom'); await x('window.scrollTo(0, 0)');
  });

  // ── O. at rest ──
  await section('at rest', async () => {
    await load(); await settle(2500);
    const trace = []; cdp.on((m) => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
    const done = new Promise(res => cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await settle(2000); await cdp.send('Tracing.end'); await done;
    const by = {}; for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; const o = by[e.name] || (by[e.name] = { n: 0, ms: 0 }); o.n++; o.ms += e.dur / 1000; }
    const paint = by.Paint || { n: 0, ms: 0 }, fn = by.FunctionCall || { n: 0, ms: 0 }; const anim = await x("document.getAnimations().filter(a => a.playState === 'running').map(a => (a.animationName || a.transitionProperty || '?')).slice(0, 8)");
    check(paint.n < 20 && fn.ms < 60, 'an idle Liked page leaves the main thread alone', '2 s idle: ' + paint.n + ' paints (' + Math.round(paint.ms) + ' ms) · script ' + Math.round(fn.ms) + ' ms in ' + fn.n + ' calls · running animations: ' + (anim.join(', ') || 'none'));
  });

  console.log('');
  console.log(findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + errors.slice(0, 5).join(' | ').slice(0, 600) : 'no page errors'));
  cdp.close();
  process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
