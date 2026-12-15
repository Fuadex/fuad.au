// Rendered audit: the Overview page (the landing route), module by module.
// Usage: node overview.js <width> <height> <outDir>
// Same contract as explore.js and records.js: press each control, then ask whether the page did what
// the control says and whether what it shows agrees with the data (window.ROTATION, ROTATION_DAYS,
// ROTATION_LIVE, ROTATION_MEDIA, read in the page). Lines read ok / FINDING / info; it exits 0.
// Each section runs on its own: one that throws is reported and the rest still run.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/overview';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(+process.env.CDP_PORT || 9333);   // CDP_PORT: a second browser, so two audits can run side by side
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
  const settle = (ms = 500) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const mv = (px, py) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, pointerType: 'mouse' });
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 200)); } };
  const mb = (n) => (Math.round((n || 0) / 104857.6) / 10) + ' MB';
  const J = (v) => JSON.stringify(v);

  const BOOT = `(() => { const R = window.ROTATION; const ov = window.__ov = {
    t: (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(),
    num: (s) => { const m = String(s).replace(/,/g, '').match(/-?[0-9]+([.][0-9]+)?/); return m ? +m[0] * (/[0-9]k/.test(String(s)) ? 1000 : 1) : NaN; },
    strip: () => [...document.querySelectorAll('.ov-strip > div')].map(e => ({ v: ov.t(e.querySelector('.r-stat-n')), cap: ov.t(e.querySelector('.ov-stat-sub')), title: e.getAttribute('title') || '', link: e.classList.contains('ov-stat-link') })),
    stat: (cap) => (ov.strip().find(s => s.cap.startsWith(cap)) || { v: '' }).v,
    scope: () => ({ parts: ov.t(document.querySelector('.mp-scope-parts')), plays: ov.num(ov.t(document.querySelector('.mp-scope-plays'))) }),
    rows: () => [...document.querySelectorAll('.mp-results .cal-row')].map(r => ({ name: ov.t(r.querySelector('.cal-nm')), val: ov.num(ov.t(r.querySelector('.cal-pl'))), text: ov.t(r) })),
    seg: (label, root) => { const e = [...document.querySelectorAll((root || '.r-view') + ' button')].find(q => ov.t(q) === label); if (e) e.click(); return !!e; },
    // the smallest clickable element whose text contains this
    byText: (text, root) => { const all = [...document.querySelectorAll((root || '.r-view') + ' *')].filter(e => ov.t(e).includes(text) && getComputedStyle(e).cursor === 'pointer'); all.sort((a, b) => ov.t(a).length - ov.t(b).length); return all[0] || null; },
    rec: (name) => { const id = (R.idForName && R.idForName(name)) || R.slug(name); return (R.expById && R.expById[id]) || R.byId[id] || null; },
    card: (label) => [...document.querySelectorAll('.r-view .r-card')].find(c => { const l = c.querySelector('.lbl, .ov-pd-lbl'); return l && ov.t(l).toLowerCase().startsWith(label.toLowerCase()); }) || null,
    cardText: (label) => { const c = ov.card(label); if (!c) return null; const k = c.cloneNode(true); k.querySelectorAll('style').forEach(s => s.remove()); return ov.t(k); },
    rect: (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), t: Math.round(b.top) }; },
    setInput: (e, v) => { const proto = e.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); },
    iso: (ms) => new Date(ms).toISOString().slice(0, 10),
  }; })()`;
  // The run reloads this page about thirty times, and once in a while a load does not finish (seen
  // once in four runs, mid-run). A section that then reads a half-loaded page fails for reasons that
  // have nothing to do with the page, so a load that does not arrive in 45 s is tried again.
  const load = async (hash) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/' + (hash ? '#' + hash : '') });
      const ok = await cdp.waitFor("document.querySelectorAll('.mp-results .cal-row').length >= 5 && !!window.ROTATION_DAYS && document.querySelectorAll('.ov-strip > div').length >= 8", attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(3500); await x(BOOT); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };
  const clearAll = async () => { const had = await x("(() => { const b = [...document.querySelectorAll('.r-view button, .r-view .mp-clear, .r-view [class*=clear]')].find(q => /clear/i.test(__ov.t(q))); if (b) b.click(); return !!b; })()"); await settle(900); return had; };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Performance.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  const t0 = Date.now(); await load(''); const tLoad = Date.now() - t0;
  console.log('== Overview at ' + W + 'px');
  { const lazy = [...files.entries()].filter(([f]) => !/^music-(core|rest)|^rotation-|tweaks|lib-|live-data/.test(f)).sort((a, b) => b[1] - a[1]);
    const tot = lazy.reduce((s, q) => s + q[1], 0);
    say('info', 'modules on screen ' + tLoad + ' ms after navigation · document ' + (await x('document.documentElement.scrollHeight')) + 'px tall, ' + (await x("document.querySelectorAll('*').length")) + ' nodes');
    check(tot < 6 * 1048576, 'the landing page does not pull heavy index files before anyone asks for them', 'fetched on open, beyond the app itself: ' + mb(tot) + ' uncompressed — ' + lazy.slice(0, 6).map(([f, n]) => f + ' ' + mb(n)).join(' · '));
    await shot('01-open'); }

  // ── B. how current is "now" ──
  await section('how current the page is', async () => {
    const f = await x(`(() => { const R = window.ROTATION, T = R.TOTALS, D = window.ROTATION_DAYS, L = window.ROTATION_LIVE || {};
      const startMs = new Date(D.start + 'T00:00:00Z').getTime(), lastMs = startMs + (D.counts.length - 1) * 86400e3; const now = Date.now();
      const body = document.querySelector('.r-view').innerText; const liveTxt = __ov.t(document.querySelector('.r-live'));
      const y = new Date().getUTCFullYear(), jan1 = Date.UTC(y, 0, 1); let ytd = 0; for (let i = Math.max(0, Math.round((jan1 - startMs) / 86400e3)); i < D.counts.length; i++) ytd += D.counts[i];
      const doyNow = Math.floor((now - jan1) / 86400e3) + 1, doyData = Math.floor((lastMs - jan1) / 86400e3) + 1;
      return { lastDay: __ov.iso(lastMs), today: __ov.iso(now), gap: Math.round((now - lastMs) / 86400e3), liveUpdated: L.updated || '', liveAge: L.updated ? Math.round((now - new Date(L.updated).getTime()) / 86400e3) : null, built: R.BUILT,
        c72to: L.clock72 ? __ov.iso(L.clock72.to * 1000) : '', says: /as of|updated|last sync|synced|frozen|paused/i.test(body), streak: T.streak.current,
        dotAnimated: (() => { const d = document.querySelector('.r-live .dot'); return d ? (getComputedStyle(d, '::after').animationName !== 'none' || getComputedStyle(d).animationName !== 'none') : false; })(), liveTxt, nowplaying: !!(L.now && L.now.nowplaying),
        paceShown: __ov.cardText('Scrobbles'), paceNow: Math.round(ytd / Math.max(7, doyNow) * 365), paceData: Math.round(ytd / Math.max(7, doyData) * 365), ytd,
        labels: ['Last 72 hours', 'This week', 'On repeat', 'Streak'].map(l => __ov.cardText(l)).filter(Boolean).map(s => s.slice(0, 70)) }; })()`);
    say('info', 'today ' + f.today + ' · the play data ends ' + f.lastDay + ' (' + f.gap + ' days ago) · live sync last ran ' + String(f.liveUpdated).slice(0, 10) + ' · the site was built ' + String(f.built).slice(0, 8));
    check(f.gap <= 2 || f.says, 'when the data is days behind, the page says so', f.gap + ' days behind and no date or "as of" anywhere on the page. Modules worded as the present: ' + f.labels.map(s => '"' + s + '"').join(' · '));
    check(f.gap <= 2 || !f.dotAnimated, 'the live dot pulses only while something is live', 'pulsing beside "' + f.liveTxt + '" · nothing is playing (nowplaying ' + f.nowplaying + ') and the last play on record is ' + f.c72to);
    check(Math.abs(f.paceNow - f.paceData) / f.paceData < 0.02, 'the year\'s pace divides by the days the data covers', f.paceShown + ' · ' + f.ytd + ' plays this year over ' + 'the days up to TODAY gives ' + f.paceNow + ' a year; over the days the data actually covers, ' + f.paceData);
  });

  // ── C. the stat strip, unfiltered ──
  await section('stat strip', async () => {
    const s = await x(`(() => { const R = window.ROTATION, T = R.TOTALS, D = window.ROTATION_DAYS, L = window.ROTATION_LIVE || {}; const strip = __ov.strip();
      const live = L.total || T.scrobbles; const hrs = Math.round(T.listeningHours + Math.max(0, live - T.scrobbles) * (T.listeningHours * 3600 / T.scrobbles) / 3600);
      let seen = 0; for (const a of R.ARTISTS) if (a.seenLive) seen += a.plays || 0;
      let peak = null; for (const y of R.YEARS) if (!peak || y.plays > peak.plays) peak = y;
      const sc = __ov.scope();
      return { strip, hrs, artists: T.artists, lp: T.albumsLP, eps: T.epsSingles, since: T.since, fd: T.fdAnchor, undated: T.undated, songs: T.tracks, seenPct: Math.round(seen / T.scrobbles * 100), seenArtists: R.ARTISTS.filter(a => a.seenLive).length, coreArtists: R.ARTISTS.length,
        perDay: T.perDay, scrob: T.scrobbles, live, dayN: D.counts.length, dayTotal: D.total, ppa: Math.round(T.scrobbles / T.artists * 10) / 10, peakYear: peak.year, peakPlays: peak.plays, scope: sc, scrobCard: __ov.num(__ov.cardText('Scrobbles').replace('Scrobbles26-wk', '')) }; })()`);
    const g = (cap) => (s.strip.find(q => q.cap.startsWith(cap)) || { v: '' });
    const n = (v) => +String(v).replace(/[^0-9.]/g, '');
    check(n(g('hours').v) === s.hrs && n(g('artists').v) === s.artists && n(g('albums').v) === s.lp && n(g('songs').v) === s.songs, 'hours, artists, albums and songs are the library totals', g('hours').v + ' h · ' + g('artists').v + ' artists · ' + g('albums').v + ' ' + g('albums').cap + ' · ' + g('songs').v + ' songs');
    check(n(g('plays / artist').v) === s.ppa && String(g('peak year').v) === String(s.peakYear), 'plays per artist and the peak year follow from the totals', g('plays / artist').v + ' = ' + s.scrob + ' ÷ ' + s.artists + ' · peak ' + g('peak year').v + ' ("' + g('peak year').title + '"; the year itself had ' + s.peakPlays + ' — the tooltip counts the artists in Results only)');
    check(n(g('seen live').v) === s.seenPct, '"seen live" is the share of plays that went to artists seen live', g('seen live').v + ' · ' + s.seenArtists + ' artists marked seen, out of the ' + s.coreArtists + ' the core file carries');
    check(String(g('since').v) === String(s.fd).slice(0, 4), '"since" is the year of the first play on record', '"' + g('since').v + ' since" · the first dated play is ' + s.fd + ' (' + s.since + ' is only where ' + s.undated + ' plays with lost timestamps are assumed to begin)');
    say('info', 'avg / day ' + g('avg / day').v + ' = ' + s.scrob + ' plays ÷ ' + s.dayN + ' days since ' + s.fd);
    const ofp = n(g('of plays').v);
    check(ofp === 100 || !g('of plays').v, 'with no filter on, the share tile reads the whole', '"' + g('of plays').v + ' of plays" with nothing filtered: the Results list holds ' + s.scope.plays + ' plays (artists with 3 or more) and the tile divides by ' + s.dayTotal + ' dated plays');
    { const tip = (g('of plays').title || '').replace(/,/g, ''); check(tip.includes(String(s.scope.plays)) && tip.includes(String(s.live)), 'where two totals differ, the page says why', 'Scrobbles card ' + s.live + ' · Results header ' + s.scope.plays + ' · the share tile explains: "' + (g('of plays').title || 'nothing') + '"'); }
  });

  // ── D. the Results list ──
  await section('results list', async () => {
    const r = await x(`(() => { const R = window.ROTATION, rows = __ov.rows(); const top = R.EXPLORE.slice().sort((a, b) => b.plays - a.plays).slice(0, rows.length);
      const ok = rows.every((q, i) => q.name === top[i].name && q.val === top[i].plays); return { ok, n: rows.length, more: __ov.t(document.querySelector('.mp-more')), first: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · '), sum: R.EXPLORE.reduce((s, q) => s + q.plays, 0), scope: __ov.scope() }; })()`);
    check(r.ok && r.scope.plays === r.sum, 'unfiltered, Results lists artists by plays and its header is their total', r.n + ' rows · ' + r.first + ' · "' + r.more + '" · header ' + r.scope.plays);
    const tabs = [];
    for (const tab of ['albums', 'songs', 'dna']) {
      await x("__ov.seg(" + J(tab) + ", '.mp-results')"); const okM = await cdp.waitFor("document.querySelectorAll('.mp-results .cal-row, .mp-results svg, .mp-results canvas').length > 0", 20000); await settle(1200);
      const v = await x(`(() => { const M = window.ROTATION_MEDIA, rows = __ov.rows(); const tab = ${J(tab)}; let ok = null, exp = '';
        if (M && tab === 'albums') { const top = M.albums.filter(a => a[0]).slice().sort((a, b) => b[2] - a[2]).slice(0, 5); exp = top.map(a => a[0] + ' ' + a[2]).join(' · '); ok = rows.slice(0, 5).every((q, i) => q.text.includes(top[i][0]) && q.val === top[i][2]); }
        // songs fold their variants (album cut + single + live) into one row, so a row may read MORE than
        // the largest index row with its title — never less — and the order is by the folded figure
        if (M && tab === 'songs') { const best = new Map(); for (const a of M.tracks) { const k = a[0]; if (!best.has(k) || a[2] > best.get(k)) best.set(k, a[2]); } const top = M.tracks.slice().sort((a, b) => b[2] - a[2]).slice(0, 5); exp = top.map(a => a[0] + ' ' + a[2]).join(' · ');
          let desc = true; for (let i = 1; i < rows.length; i++) if (rows[i].val > rows[i - 1].val) desc = false; ok = desc && rows.slice(0, 8).every(q => { const hit = [...best.entries()].find(([k]) => q.text.includes(k) && best.get(k) <= q.val && best.get(k) >= q.val * 0.7); return !!hit; }); }
        return { ok, exp, n: rows.length, text: __ov.t(document.querySelector('.mp-resbody')).slice(0, 150) }; })()`);
      if (tab === 'dna') say('info', 'the "dna" tab shows: ' + v.text);
      else check(v.ok === true, 'the ' + tab + ' tab lists the most-played ' + tab, v.n + ' rows · ' + v.text.slice(0, 90) + (v.ok ? '' : ' · data says ' + v.exp));
    }
    await x("__ov.seg('artists', '.mp-results')"); await settle(700);
    await x("(() => { const b = document.querySelector('.mp-results [title=\"grid view\"]'); if (b) b.click(); })()"); await settle(900);
    const gridN = await x("document.querySelectorAll('.mp-results img').length"); check(gridN >= 6, 'the grid toggle shows covers', gridN + ' images'); await shot('02-grid');
    await x("(() => { const b = document.querySelector('.mp-results [title=\"list view\"]'); if (b) b.click(); })()"); await settle(600);
  });

  // ── E. filters ──
  await section('filter: a country', async () => {
    const before = await x('({ scope: __ov.scope(), strip: __ov.strip() })');
    const hit = await x("(() => { const e = __ov.byText('United States', '.ov-mapslot'); if (e) e.click(); return e ? __ov.t(e).slice(0, 60) : null; })()"); await settle(1500);
    const a = await x(`(() => { const R = window.ROTATION, rows = __ov.rows(), sc = __ov.scope(); const us = R.EXPLORE.filter(q => q.co === 'US');
      const bad = rows.filter(q => { const r = __ov.rec(q.name); return !r || r.co !== 'US'; }).map(q => q.name);
      return { sc, n: rows.length, bad, usPlays: us.reduce((s, q) => s + q.plays, 0), usN: us.length, strip: __ov.strip(), hash: location.hash, first: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · ') }; })()`);
    const g = (cap) => (a.strip.find(q => q.cap.startsWith(cap)) || { v: '' }).v;
    check(!!hit && /United States/.test(a.sc.parts) && a.bad.length === 0 && a.sc.plays === a.usPlays, 'clicking a country keeps that country\'s artists, and the header is their plays', 'pressed "' + hit + '" → "' + a.sc.parts + '" ' + a.sc.plays + ' plays (data: ' + a.usPlays + ' across ' + a.usN + ' artists)' + (a.bad.length ? ' · NOT from there: ' + a.bad.slice(0, 4).join(', ') : '') + ' · ' + a.first);
    check(+String(g('artists')).replace(/,/g, '') === a.usN, 'the stat strip follows the country', 'artists ' + g('artists') + ' (data ' + a.usN + ') · hours ' + g('hours') + ' · since ' + g('since') + ' · peak ' + g('peak year') + ' · ' + g('of plays') + ' of plays');
    { const inUrl = /[/;]c=US(;|$)/.test(decodeURIComponent(a.hash));
      check(inUrl, 'the country is in the URL', 'URL is "' + a.hash + '"' + (inUrl ? '' : ' — a reload or a shared link drops the place'));
      if (inUrl) { await load(decodeURIComponent(a.hash).replace(/^#/, '')); const sc2 = await x('__ov.scope()'); check(/United States/.test(sc2.parts) && sc2.plays === a.usPlays, 'a reload keeps the country', '"' + sc2.parts + '" ' + sc2.plays + ' plays'); } }
    await shot('03-country');
    const cleared = await clearAll(); const sc = await x('__ov.scope()');
    check(cleared && sc.plays === before.scope.plays, '"clear" puts everything back', '"' + sc.parts + '" ' + sc.plays + ' plays');
  });

  await section('filter: a genre', async () => {
    const leg = await x(`(() => { const R = window.ROTATION; const fam = R.FAMILIES.find(f => /Thrash/.test(f.family)); const items = [...document.querySelectorAll('.mp-flow *')].filter(e => getComputedStyle(e).cursor === 'pointer' && __ov.t(e) === 'Thrash'); if (items[0]) items[0].click(); return { fam: fam.i, name: fam.family, hit: !!items[0] }; })()`); await settle(1500);
    const a = await x(`(() => { const R = window.ROTATION, rows = __ov.rows(), sc = __ov.scope(); const fam = ${leg.fam}; const inFam = R.EXPLORE.filter(q => (q.fm || []).includes(fam));
      const bad = rows.filter(q => { const r = __ov.rec(q.name); return !r || !(r.fm || []).includes(fam); }).map(q => q.name);
      return { sc, bad, n: rows.length, famPlays: inFam.reduce((s, q) => s + q.plays, 0), famN: inFam.length, hash: decodeURIComponent(location.hash), first: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · ') }; })()`);
    check(leg.hit && a.bad.length === 0 && a.sc.parts.includes('Thrash'), 'clicking a genre in the legend keeps that genre\'s artists', '"' + a.sc.parts + '" ' + a.sc.plays + ' plays · ' + a.first + (a.bad.length ? ' · NOT in it: ' + a.bad.slice(0, 4).join(', ') : ''));
    check(a.sc.plays === a.famPlays, 'the header counts that genre\'s plays', a.sc.plays + ' shown · ' + a.famPlays + ' is the plays of the ' + a.famN + ' artists filed under it');
    check(/f=/.test(a.hash), 'the genre is in the URL', a.hash);
    const h = a.hash; await load(h.replace(/^#/, '')); const sc2 = await x('__ov.scope()');
    check(sc2.parts.includes('Thrash') && sc2.plays === a.sc.plays, 'a reload keeps the genre', '"' + sc2.parts + '" ' + sc2.plays);
    await clearAll();
  });

  await section('filter: a year', async () => {
    const sl = await x("(() => { const e = document.querySelector('.map-slider'); return e ? { min: +e.min, max: +e.max, v: +e.value, step: e.step } : null; })()");
    say('info', 'the year slider runs ' + sl.min + '…' + sl.max + ' (at ' + sl.v + ' = all years)');
    const Y = 2015;
    await x(`(() => { const e = document.querySelector('.map-slider'); const R = window.ROTATION; const years = R.YEARS.map(y => y.year); const idx = years.indexOf(${Y}); const v = (+e.max - +e.min + 1) >= years.length && +e.min <= 1 ? idx + (+e.min === 0 ? 1 : 1) : ${Y}; __ov.setInput(e, (+e.max > 1900) ? ${Y} : v); })()`); await settle(1600);
    const a = await x(`(() => { const R = window.ROTATION, rows = __ov.rows(), sc = __ov.scope(), D = window.ROTATION_DAYS; const Y = ${Y}; const yr = R.YEARS.find(y => y.year === Y);
      const top = R.EXPLORE.filter(q => q.yp && q.yp[Y]).sort((a, b) => b.yp[Y] - a.yp[Y]).slice(0, rows.length); const ok = rows.length > 0 && rows.every((q, i) => top[i] && q.val === top[i].yp[Y]);
      return { sc, ok, yrPlays: yr ? yr.plays : null, sumYp: R.EXPLORE.reduce((s, q) => s + ((q.yp && q.yp[Y]) || 0), 0), strip: __ov.strip(), hash: decodeURIComponent(location.hash), first: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · '), exp: top.slice(0, 3).map(q => q.name + ' ' + q.yp[Y]).join(' · '), label: __ov.t(document.querySelector('.map-slider').parentElement).slice(-20) }; })()`);
    const g = (cap) => (a.strip.find(q => q.cap.startsWith(cap)) || { v: '' }).v;
    check(a.sc.parts.includes(String(Y)) && a.ok, 'the slider on ' + Y + ' ranks artists by that year\'s plays', '"' + a.sc.parts + '" ' + a.sc.plays + ' plays · ' + a.first + (a.ok ? '' : ' · data says ' + a.exp));
    check(g('since') === String(Y) && g('peak year') === String(Y), 'the strip\'s years follow the year picked', 'since ' + g('since') + ' · peak ' + g('peak year') + ' · avg/day ' + g('avg / day') + ' · ' + g('of plays') + ' of plays · that year had ' + a.yrPlays + ' plays, the artists listed account for ' + a.sumYp);
    check(/y=2015/.test(a.hash), 'the year is in the URL', a.hash);
    await shot('04-year');
    // play: the year advances by itself
    await clearAll();
    const p0 = await x('__ov.scope().parts'); await x("document.querySelector('.map-play').click()"); await settle(2600); const p1 = await x('__ov.scope().parts'); await settle(1800); const p2 = await x('__ov.scope().parts');
    await x("(() => { const b = document.querySelector('.map-play'); if (b && /❚|‖|pause|■/i.test(b.textContent + (b.title || ''))) b.click(); })()"); await settle(500);
    check(p1 !== p0 && p2 !== p1, 'the play button walks through the years', p0.slice(-12) + ' → ' + p1.slice(-12) + ' → ' + p2.slice(-12));
    await clearAll(); await load('');
  });

  await section('filter: the calendar rail', async () => {
    const st = await x(`(() => { const rail = document.querySelector('.ov-calrail'); const sels = rail.querySelectorAll('select'); const cells = [...rail.querySelectorAll('.ov-daystrip i')]; return { year: sels[0].value, month: sels[1].options[sels[1].selectedIndex].textContent, cells: cells.length, withPlays: cells.filter(c => !/· 0 plays/.test(c.title || '')).length, first: (cells[0] || {}).title, hint: __ov.t(rail.querySelector('.ov-eb')) }; })()`);
    check(st.withPlays >= 5, 'the calendar rail opens on a month that has plays to click', 'opens on ' + st.month + ' ' + st.year + ': ' + st.withPlays + ' of its ' + st.cells + ' days have plays ("' + st.first + '")');
    // go to a full month and press a week
    await x("(() => { const sels = document.querySelectorAll('.ov-calrail select'); const nov = [...sels[1].options].find(o => /Nov/.test(o.textContent)); __ov.setInput(sels[1], nov.value); })()"); await settle(900);
    const cell = await x("(() => { const c = [...document.querySelectorAll('.ov-daystrip i')].find(q => /-1[0-4] ·/.test(q.title || '')); if (!c) return null; c.click(); return c.title; })()"); await settle(1800);
    const a = await x(`(() => { const D = window.ROTATION_DAYS, sc = __ov.scope(), rows = __ov.rows(); return { sc, n: rows.length, sum: rows.reduce((s, q) => s + (q.val || 0), 0), first: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · '), hash: decodeURIComponent(location.hash), strip: __ov.strip() }; })()`);
    const wk = await x(`(() => { const D = window.ROTATION_DAYS; const m = ${J(String(a.hash))}.match(/p=week~([0-9-]+)/); if (!m) return null; const startMs = new Date(D.start + 'T00:00:00Z').getTime(); const i0 = Math.round((new Date(m[1] + 'T00:00:00Z').getTime() - startMs) / 86400e3); let s = 0; for (let i = i0; i < i0 + 7; i++) s += D.counts[i] || 0; return { key: m[1], plays: s }; })()`);
    check(!!cell && !!wk && /wk|week|Nov/i.test(a.sc.parts), 'clicking a day in week mode filters Results to that week', 'pressed "' + cell + '" → "' + a.sc.parts + '" · ' + a.first + ' · ' + a.hash);
    if (wk) check(Math.abs(a.sc.plays - wk.plays) <= wk.plays * 0.03, 'the header counts that week\'s plays', a.sc.plays + ' plays in the header · the week of ' + wk.key + ' had ' + wk.plays + ' (day series). Results lists ' + a.n + ' artists adding to ' + a.sum);
    await shot('05-week');
    // month mode: "m" switches the strip to months-at-a-click; the click is what filters
    await x("__ov.seg('m', '.ov-calrail')"); await settle(1200); await x("(() => { const c = document.querySelector('.ov-daystrip > *'); if (c) c.click(); })()"); await settle(1800);
    const m = await x(`(() => { const D = window.ROTATION_DAYS, sc = __ov.scope(), hash = decodeURIComponent(location.hash); const mm = hash.match(/p=month~([0-9]{4})-([0-9]{2})/); let plays = null, nd = 0; if (mm) { const startMs = new Date(D.start + 'T00:00:00Z').getTime(); const i0 = Math.round((Date.UTC(+mm[1], +mm[2] - 1, 1) - startMs) / 86400e3); nd = new Date(Date.UTC(+mm[1], +mm[2], 0)).getUTCDate(); plays = 0; for (let i = i0; i < i0 + nd; i++) plays += D.counts[i] || 0; } return { sc, hash, plays, nd, strip: __ov.strip() }; })()`);
    const g = (cap) => (m.strip.find(q => q.cap.startsWith(cap)) || { v: '' }).v;
    check(/p=month/.test(m.hash), 'in month mode a click filters by the month', '"' + m.sc.parts + '" · ' + m.hash);
    if (m.plays != null) { check(Math.abs(m.sc.plays - m.plays) <= m.plays * 0.03, 'the header counts that month\'s plays', m.sc.plays + ' plays in the header · the month had ' + m.plays);
      const avg = +g('avg / day'), ppa = +g('plays / artist'), arts = +String(g('artists')).replace(/[^0-9]/g, '');
      check(Math.abs(avg * m.nd - ppa * arts) <= m.plays * 0.05 || /[+]$/.test(String(g('artists'))), 'the strip\'s tiles describe one set of plays, or say which part they know', 'avg/day ' + avg + ' × ' + m.nd + ' days = ' + Math.round(avg * m.nd) + ' plays, while plays/artist ' + ppa + ' × ' + arts + ' artists = ' + Math.round(ppa * arts) + ' · ' + g('of plays') + ' of plays'); }
    await clearAll(); await load('');
  });

  // ── F. the cards against their data ──
  await section('cards', async () => {
    const c = await x(`(() => { const R = window.ROTATION, T = R.TOTALS, I = R.INSIGHTS, L = window.ROTATION_LIVE || {}, D = window.ROTATION_DAYS; const out = {};
      out.scrob = { text: __ov.cardText('Scrobbles'), live: L.total };
      out.streak = { text: __ov.cardText('Streak'), cur: T.streak.current, best: T.streak.best };
      // the streak, recounted from the day series: consecutive days with plays ending at the last day on record
      let run = 0; for (let i = D.counts.length - 1; i >= 0 && D.counts[i] > 0; i--) run++; out.streak.recount = run;
      out.c72 = { text: __ov.cardText('Last 72 hours'), sum: L.clock72 ? L.clock72.bins.reduce((a, b) => a + b, 0) : null };
      out.week = { text: __ov.cardText('This week'), top: (L.week && L.week.topArtists || []).slice(0, 3).map(a => a.name + ' ' + a.plays) };
      out.rep = { text: __ov.cardText('On repeat'), top: (L.week && L.week.topTracks || []).slice(0, 2).map(a => (a.name || a.track || a.title) + ' ' + a.plays) };
      const now = new Date(), key = String(now.getUTCMonth() + 1).padStart(2, '0') + '-' + String(now.getUTCDate()).padStart(2, '0'), lkey = String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      const e = I.ON_THIS_DAY && I.ON_THIS_DAY[key]; const meta = (() => { const c = __ov.card('On this day') || __ov.card('On '); const m = c && c.querySelector('.meta'); return m ? { text: __ov.t(m), clipped: m.scrollWidth > m.clientWidth + 1, w: m.clientWidth, need: m.scrollWidth } : null; })();
      const el = I.ON_THIS_DAY && I.ON_THIS_DAY[lkey]; out.otd = { text: __ov.cardText('On this day') || __ov.cardText('On '), key, lkey, total: e ? e.total : null, ltotal: el ? el.total : null, rows: e ? (e.byYear || []).slice(0, 2).map(r => JSON.stringify(r).slice(0, 80)) : [], meta };
      out.season = { text: __ov.cardText('In season'), month: window.MON[now.getUTCMonth()] };
      out.anniv = { text: __ov.cardText('Anniversary'), since: T.since, fd: T.fdAnchor, undated: T.undated, daysUTC: Math.round((Date.UTC(now.getUTCFullYear() + 1, 0, 1) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86400e3), daysLocal: Math.round((new Date(now.getFullYear() + 1, 0, 1) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400e3) };
      out.weather = { text: __ov.cardText('Emotional weather'), mood: I.MOOD ? { aud: I.MOOD.avgAud, lyr: I.MOOD.avgLyr } : null, live: L.mood || null };
      const dust = (I.REVISIT && I.REVISIT.artists || []).slice(0, 4); const startMs = new Date(D.start + 'T00:00:00Z').getTime(), lastMs = startMs + (D.counts.length - 1) * 86400e3;
      out.dust = { text: __ov.cardText('Gathering dust'), rows: dust.map(a => ({ name: a.name, plays: a.plays, months: a.monthsSince, last: a.lastHeard, monthsToday: Math.floor((Date.now() - new Date(a.lastHeard).getTime()) / (30.44 * 86400e3)), rec: (__ov.rec(a.name) || {}).plays })) };
      const blind = (I.RECOMMENDATIONS && I.RECOMMENDATIONS.artists || []).slice(0, 4);
      const allBlind = (I.RECOMMENDATIONS && I.RECOMMENDATIONS.artists || []);
      out.blind = { text: __ov.cardText('Blind spots'), n: allBlind.length, playedN: allBlind.filter(a => a.plays > 0).length, maxPlays: Math.max(0, ...allBlind.map(a => a.plays || 0)), rows: blind.map(a => ({ name: a.name, played: (a.plays || 0) > 0, plays: a.plays, listeners: a.listeners })) };
      return out; })()`);
    const n = (s) => +String(s).replace(/[^0-9.]/g, '');
    check(c.scrob.text.replace(/,/g, '').includes(String(c.scrob.live)), 'Scrobbles is the live total', c.scrob.text);
    check(c.streak.text.includes(String(c.streak.cur)) && c.streak.recount === c.streak.cur, 'the streak is the run of days with plays up to the last day on record', c.streak.text.slice(0, 60) + ' · recounted from the day series: ' + c.streak.recount);
    check(c.c72.sum != null && c.c72.text.replace(/,/g, '').includes(c.c72.sum + ' plays'), '"Last 72 hours" adds up to its bars', c.c72.text + ' (bars sum to ' + c.c72.sum + ')');
    check(c.week.top.length && c.week.text.includes(c.week.top[0].split(' ').slice(0, -1).join(' ')) && c.week.text.includes(c.week.top[0].split(' ').pop()), '"This week" leads with the week\'s top artist', c.week.text.slice(0, 80) + ' · week data: ' + c.week.top.join(' · '));
    check(c.rep.top.length && c.rep.text.includes(c.rep.top[0].split(' ').pop() + '×'), '"On repeat" lists the week\'s most-played tracks', c.rep.text.slice(0, 80) + ' · week data: ' + c.rep.top.join(' · '));
    check(c.otd.ltotal != null && c.otd.text.replace(/,/g, '').includes(String(c.otd.ltotal)), '"On this day" reads today\'s date from the data', (c.otd.text || '').slice(0, 90) + ' · the reader\'s date is ' + c.otd.lkey + ' (' + c.otd.ltotal + ' plays on it)');
    if (c.otd.meta) check(!c.otd.meta.clipped, 'its "plays all-time" figure is readable', '"' + c.otd.meta.text + '" is cut off: ' + c.otd.meta.need + 'px of text in ' + c.otd.meta.w + 'px');
    if (c.otd.key === c.otd.lkey) say('info', 'UTC and the reader\'s date are the same day right now (' + c.otd.key + '), so this run cannot tell which one the cards use'); else check(c.otd.text.replace(/,/g, '').includes(String(c.otd.ltotal)) && (c.otd.total === c.otd.ltotal || !c.otd.text.replace(/,/g, '').includes(String(c.otd.total) + ' plays')), 'day-based cards use the reader\'s date, not UTC\'s', 'reader\'s date ' + c.otd.lkey + ' (' + c.otd.ltotal + ' plays) · UTC date ' + c.otd.key + ' (' + c.otd.total + ' plays) · card: ' + (c.otd.text || '').slice(0, 40));
    check(!c.anniv.text || c.anniv.text.includes(String(c.anniv.fd).slice(0, 4)), 'the anniversary counts from the first play on record', (c.anniv.text ? c.anniv.text.slice(0, 110) : 'no card today (it shows within 50 days of the date)') + ' · the first dated play is ' + c.anniv.fd);
    say('info', 'In season: ' + (c.season.text || '').slice(0, 90) + ' · Emotional weather: ' + (c.weather.text || '').slice(0, 80) + ' · lifetime means: sounds ' + (c.weather.mood ? c.weather.mood.aud : '?') + ', reads ' + (c.weather.mood ? c.weather.mood.lyr : '?'));
    check(c.dust.rows.every(r => c.dust.text.includes(r.name) && c.dust.text.includes('quiet ' + r.months + ' months')), '"Gathering dust" shows what the data lists', c.dust.rows.map(r => r.name + ' quiet ' + r.months + ' mo (last ' + r.last + ')').join(' · '));
    check(c.dust.rows.every(r => Math.abs(r.months - r.monthsToday) <= 1), 'its "quiet N months" is counted to today', c.dust.rows.map(r => r.name + ': shown ' + r.months + ', to today ' + r.monthsToday).join(' · '));
    check(c.blind.rows.every(r => !r.played || new RegExp('[^0-9]' + r.plays + ' plays?').test(c.blind.text.replace(/,/g, ''))) && (c.blind.rows.every(r => r.played) || /never played/.test(c.blind.text)), 'each "blind spot" says how much of it has been played', 'shown: ' + c.blind.rows.map(r => r.name + ' ' + (r.plays || 0) + ' plays' + (r.listeners ? ', ' + r.listeners + ' listeners' : '')).join(' · ') + ' · of the ' + c.blind.n + ' in the data ' + c.blind.playedN + ' have plays (up to ' + c.blind.maxPlays + ') · a listener count shows on ' + c.blind.rows.filter(r => r.listeners).length + ' of the ' + c.blind.rows.length + ' rows');
  });

  await section('decades card', async () => {
    const okM = await cdp.waitFor('!!window.ROTATION_MEDIA', 30000);
    const d = await x(`(() => { const R = window.ROTATION, M = window.ROTATION_MEDIA; const segs = [...document.querySelectorAll('.ov-decseg')].map(e => { const m = (e.getAttribute('title') || '').replace(/,/g, '').match(/([0-9]{4})s · ([0-9]+) plays · ([0-9]+)%/); const b = e.getBoundingClientRect(); return m ? { dec: +m[1], plays: +m[2], pct: +m[3], w: Math.round(b.width), label: __ov.t(e) } : null; }).filter(Boolean);
      // (1) by the release year of the album each play belongs to  (2) by the artist's debut year
      const byRel = {}, byDebut = {}; if (M) for (const a of M.albums) { const y = a[7] && a[7][0]; if (y) { const k = Math.floor(y / 10) * 10; byRel[k] = (byRel[k] || 0) + a[2]; } }
      for (const q of R.EXPLORE) if (q.d) { const k = Math.floor(q.d / 10) * 10; byDebut[k] = (byDebut[k] || 0) + q.plays; }
      const cap = [...document.querySelectorAll('.ov-decades .ov-eb')].map(e => __ov.t(e)).filter(q => q.length > 20).pop() || __ov.cardText('Decades').slice(-80);
      return { segs, byRel, byDebut, cap, total: segs.reduce((s, q) => s + q.plays, 0) }; })()`);
    // how far the card is from each reading, as a share of the plays it shows
    const off = (m) => d.segs.reduce((s, q) => s + Math.abs((m[q.dec] || 0) - q.plays), 0) / d.total;
    const pct = (m) => { const tot = Object.values(m).reduce((a, b) => a + b, 0); return d.segs.filter(s => s.dec >= 1980).map(s => s.dec + 's ' + Math.round(100 * (m[s.dec] || 0) / tot) + '%').join(' · '); };
    const rel = off(d.byRel) < 0.05, deb = off(d.byDebut) < 0.05;
    check(/debut/.test(d.cap) ? off(d.byDebut) < 0.1 : rel, 'the Decades card counts what its caption says it counts', '"' + d.cap.slice(0, 44) + '" · card: ' + d.segs.filter(s => s.dec >= 1980).map(s => s.dec + 's ' + s.pct + '%').join(' · ') + ' · by album release year the index gives ' + pct(d.byRel) + (deb ? ' · the card is plays by the decade the ARTIST debuted (' + pct(d.byDebut) + ')' : ' · and by artist debut ' + pct(d.byDebut)));
    const unl = d.segs.filter(s => !s.label && s.pct >= 3);
    check(unl.length === 0, 'every decade with a real share is labelled', unl.map(s => s.dec + 's — ' + s.pct + '% of plays in a ' + s.w + 'px block with no label').join(' · '));
    const seg = await x("(() => { const e = [...document.querySelectorAll('.ov-decseg')].find(q => /1990s/.test(q.title)); e.click(); return true; })()"); await settle(1500);
    const after = await x("({ hash: decodeURIComponent(location.hash), text: (__ov.cardText('Decades') || __ov.t(document.querySelector('.ov-decades'))).slice(0, 160), scope: document.querySelector('.mp-scope-parts') ? __ov.scope().parts : '' })");
    say('info', 'clicking the 90s block: ' + (after.hash || '(no URL change)') + ' · the card now reads "' + after.text + '"');
    await shot('06-decade'); await load('');
  });

  // ── G. where the clicks go ──
  await section('click-throughs', async () => {
    const targets = [
      ['stat: hours', "document.querySelectorAll('.ov-strip > div')[0]"], ['stat: artists', "document.querySelectorAll('.ov-strip > div')[1]"], ['stat: albums', "document.querySelectorAll('.ov-strip > div')[2]"], ['stat: since', "document.querySelectorAll('.ov-strip > div')[3]"],
      ['stat: songs', "document.querySelectorAll('.ov-strip > div')[4]"], ['stat: seen live', "document.querySelectorAll('.ov-strip > div')[5]"], ['stat: peak year', "document.querySelectorAll('.ov-strip > div')[8]"], ['stat: of plays', "document.querySelectorAll('.ov-strip > div')[9]"],
      ['result row', "document.querySelector('.mp-results .cal-row')"], ['This week row', "__ov.card('This week').querySelector('.ov-hovrow')"], ['On repeat row', "__ov.card('On repeat').querySelector('.ov-hovrow')"], ['On this day row', "(__ov.card('On this day') || __ov.card('On ')).querySelector('.ov-hovrow')"],
      ['In season row', "__ov.card('In season').querySelector('.ov-hovrow')"], ['Gathering dust row', "__ov.card('Gathering dust').querySelector('.ov-pd-row')"], ['Gathering dust "read the story"', "__ov.card('Gathering dust').querySelector('.ov-pd-foot')"], ['Blind spots row', "__ov.card('Blind spots').querySelector('.ov-pd-row')"],
      ['Blind spots "via" name', "__ov.card('Blind spots').querySelector('.ov-pd-via')"], ['Calendar ↗', "document.querySelector('.ov-caltitle')"], ['now playing track', "document.querySelector('.r-live [title]')"], ['Scrobbles card', "__ov.card('Scrobbles')"], ['Streak card', "__ov.card('Streak')"], ['Last 72 hours card', "__ov.card('Last 72 hours')"], ['Emotional weather card', "__ov.card('Emotional weather')"], ['Anniversary card', "__ov.card('Anniversary')"],
    ];
    const went = [], dead = [];
    for (const [name, sel] of targets) {
      const pre = await x(`(() => { const e = ${sel}; if (!e) return null; window.__mut = 0; if (window.__mo2) window.__mo2.disconnect(); window.__mo2 = new MutationObserver((ms) => { window.__mut += ms.length; }); window.__mo2.observe(document.querySelector('.r-view'), { subtree: true, childList: true, attributes: true, characterData: true }); const o = { text: __ov.t(e).slice(0, 40), pointer: getComputedStyle(e).cursor === 'pointer', hash: location.hash, newTab: e.tagName === 'A' && e.target === '_blank' }; e.click(); return o; })()`);
      if (!pre) { say('info', name + ': not on the page'); continue; }
      await settle(1300);
      const post = await x("({ hash: decodeURIComponent(location.hash), mut: window.__mut || 0, title: (document.querySelector('.r-title, .r-kicker, h1') || {}).textContent || '' })");
      const moved = post.hash !== decodeURIComponent(pre.hash);
      if (moved) went.push(name + ' → ' + post.hash.slice(0, 46)); else if (post.mut > 3) went.push(name + ' → changes the page in place'); else dead.push(name + (pre.pointer ? ' (shows a hand cursor)' : ''));
      if (moved) { await load(''); }
    }
    say('info', 'clicks that go somewhere: ' + went.join(' · '));
    const deadHand = dead.filter(d => /hand cursor/.test(d));
    check(deadHand.length === 0, 'nothing that shows a hand cursor is a dead click', deadHand.join(' · ') || 'none');
    say('info', 'cards that are not clickable: ' + (dead.filter(d => !/hand cursor/.test(d)).join(' · ') || 'none'));
    // does a round trip keep the reader's place and filter?
    await load(''); await x("(() => { const e = [...document.querySelectorAll('.mp-flow *')].filter(q => getComputedStyle(q).cursor === 'pointer' && __ov.t(q) === 'Thrash')[0]; if (e) e.click(); })()"); await settle(1200);
    await x('window.scrollTo(0, 500)'); await settle(400); const b4 = await x('({ y: Math.round(scrollY), scope: __ov.scope().parts })');
    await x("document.querySelector('.mp-results .cal-row').click()"); await cdp.waitFor("location.hash.startsWith('#artist')", 6000); await settle(1500);
    await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.mp-results .cal-row').length >= 5", 30000); await settle(2500); await x(BOOT);
    const af = await x('({ y: Math.round(scrollY), scope: __ov.scope().parts })');
    check(af.scope === b4.scope && Math.abs(af.y - b4.y) < 120, 'Back from an artist page returns to the same filter and the same place', 'filter "' + af.scope + '" (was "' + b4.scope + '") · page at ' + af.y + 'px (was ' + b4.y + ')');
    await load('');
  });

  // ── H. hover ──
  if (!PHONE) await section('hover', async () => {
    await x('window.scrollTo(0, 0)'); await settle(300);
    const bub = await x("(() => { const bs = [...document.querySelectorAll('.mp-bub')].map(e => ({ e, b: e.getBoundingClientRect() })).filter(q => q.b.width > 14 && q.b.top > 80).sort((a, b) => b.b.width - a.b.width); const q = bs[0]; return q ? { x: Math.round(q.b.left + q.b.width / 2), y: Math.round(q.b.top + q.b.height / 2), w: Math.round(q.b.width) } : null; })()");
    await x("window.__added = []; if (window.__mo3) window.__mo3.disconnect(); window.__mo3 = new MutationObserver((ms) => { for (const m of ms) for (const nd of m.addedNodes) if (nd.nodeType === 1) { const b = nd.getBoundingClientRect(); window.__added.push({ cls: nd.className && nd.className.baseVal === undefined ? String(nd.className) : 'svg', text: (nd.textContent || '').slice(0, 60), x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width) }); } }); window.__mo3.observe(document.body, { subtree: true, childList: true });");
    await mv(bub.x - 30, bub.y - 30); await settle(120); await mv(bub.x, bub.y); await settle(700);
    const tip = await x("window.__added.filter(a => a.w > 0 && a.text)"); const best = tip.sort((a, b) => Math.hypot(a.x - bub.x, a.y - bub.y) - Math.hypot(b.x - bub.x, b.y - bub.y))[0];
    check(!!best && Math.hypot(best.x - bub.x, best.y - bub.y) < 260, 'hovering a place on the map answers at the pointer', best ? '"' + best.text + '" appears ' + Math.round(Math.hypot(best.x - bub.x, best.y - bub.y)) + 'px from the pointer (' + best.cls.slice(0, 30) + ')' : 'nothing appears on hovering a ' + bub.w + 'px bubble');
    await shot('07-hover-map');
    const fl = await x("(() => { const s = document.querySelector('.mp-flow svg'); const b = s.getBoundingClientRect(); return { x: Math.round(b.left + b.width * 0.5), y: Math.round(b.top + b.height * 0.5) }; })()");
    const title0 = await x("__ov.t(document.querySelector('.mp-flow .r-card > div'))");
    await x('window.__added = []'); await mv(fl.x - 20, fl.y); await settle(120); await mv(fl.x, fl.y); await settle(700);
    const t2 = await x("window.__added.filter(a => a.w > 0 && a.text && !/click a country/.test(a.text))"); const title1 = await x("__ov.t(document.querySelector('.mp-flow .r-card > div'))");
    // the chart answers a hover by lighting the band and its legend entry: does it also give a year or a figure?
    const lit = await x("(() => { const items = [...document.querySelectorAll('.mp-flow .r-card > div:last-child > *')]; const op = items.map(e => +getComputedStyle(e).opacity); const full = items.filter((e, i) => op[i] > 0.9); return { n: items.length, lit: full.length, name: full.length === 1 ? __ov.t(full[0]) : '' }; })()");
    // Fuad 2026-12-16: "we can disable the hover popup on the genres, that's not the point". The hover
    // lights the band and its legend entry and that is all of it: a popup here is now the defect.
    check(lit.lit === 1 && t2.length === 0, 'hovering the taste-flow chart lights the band and its legend entry, with no popup', (lit.lit === 1 ? '"' + lit.name + '" lit' : lit.lit + ' legend entries lit') + (t2.length ? ' · A POPUP APPEARED: "' + t2[0].text.slice(0, 50) + '"' : ' · nothing pops up'));
    const fs = await x("(() => { const out = {}; for (const [k, sel] of [['taste-flow', '.mp-flow svg text']]) { const hs = [...document.querySelectorAll(sel)].filter(e => e.textContent.trim()).map(e => e.getBoundingClientRect().height).filter(h => h > 0).sort((a, b) => a - b); out[k] = hs.length ? { n: hs.length, min: +hs[0].toFixed(1), med: +hs[Math.floor(hs.length / 2)].toFixed(1), eg: ([...document.querySelectorAll(sel)].find(e => e.textContent.trim()) || {}).textContent } : null; } return out; })()");
    // "a bit larger than before on laptop-size but not as large as it is now" (same message): the text was
    // 5px tall, then 12-13px; it is drawn at a 7px font, which measures about 8-9px tall.
    for (const k of Object.keys(fs)) if (fs[k]) check(fs[k].med >= 7 && fs[k].med <= 10.5, 'labels inside the ' + k + ' are readable without being large', fs[k].n + ' labels, typical height ' + fs[k].med + 'px, smallest ' + fs[k].min + 'px (e.g. "' + String(fs[k].eg).slice(0, 20) + '")');
    await shot('08-hover-flow'); await mv(5, 5);
  });

  // ── H2. a finger on the map ──
  if (PHONE) await section('tapping the map', async () => {
    const tapAt = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    await load(''); await x("document.querySelector('.mp-map').scrollIntoView({ block: 'center' })"); await settle(500);
    const sizes = await x("[...document.querySelectorAll('.mp-bub')].map(e => e.getBoundingClientRect().width).filter(w => w > 0).sort((a, b) => a - b)");
    say('info', sizes.length + ' places drawn, ' + sizes.filter(w => w < 12).length + ' under 12px across (median ' + sizes[Math.floor(sizes.length / 2)].toFixed(1) + 'px): a tap is taken to the nearest one within reach');
    const b = await x("(() => { const e = document.querySelector('.mp-bub[data-key=\"country:AU\"]'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width }; })()");
    await tapAt(Math.round(b.x + 14), Math.round(b.y + 10)); await settle(900);
    const r1 = await x("(() => { const el = [...document.querySelectorAll('.ov-mapslot *')].find(e => e.children.length <= 4 && /tap again to zoom in/.test(__ov.t(e)) && __ov.t(e).length < 160); return { readout: el ? __ov.t(el) : '', scope: __ov.scope().parts }; })()");
    check(/Australia/.test(r1.readout) && !/Australia/.test(r1.scope), 'a tap beside a country reads it, without picking it yet', 'tapped 17px from the centre of a ' + b.d.toFixed(1) + 'px bubble → "' + r1.readout.slice(0, 70) + '"');
    await tapAt(Math.round(b.x - 12), Math.round(b.y + 8)); await settle(1600);
    const r2 = await x('({ scope: __ov.scope().parts, hash: decodeURIComponent(location.hash) })');
    check(/Australia/.test(r2.scope) && /c=AU/.test(r2.hash), 'a second tap near it picks the country', '"' + r2.scope + '" · ' + r2.hash);
    await load(''); await x("document.querySelector('.mp-map').scrollIntoView({ block: 'center' })"); await settle(500);
    const m = await x("(() => { const q = document.querySelector('.mp-map svg').getBoundingClientRect(); return { l: q.left, t: q.top, w: q.width, h: q.height }; })()");
    await tapAt(Math.round(m.l + m.w * 0.03), Math.round(m.t + m.h * 0.92)); await settle(800);
    const w = await x('__ov.scope().parts'); check(/everywhere/.test(w), 'a tap on open water picks nothing', '"' + w + '"');
    await load('');
  });

  // ── I. layout ──
  await section('layout at ' + W + 'px', async () => {
    const l = await x(`(() => { const view = document.querySelector('.r-view'); const mods = [...view.querySelectorAll('.r-card, .ov-mapslot svg')].map(e => ({ e, b: e.getBoundingClientRect() })).filter(q => q.b.width > 0);
      const order = [...view.querySelectorAll('.r-card')].map(c => { const l = c.querySelector('.lbl, .ov-pd-lbl'); return { name: l ? __ov.t(l) : (c.className.replace('r-card', '').trim() || 'map'), top: Math.round(c.getBoundingClientRect().top + scrollY) }; }).sort((a, b) => a.top - b.top);
      const clipped = [...view.querySelectorAll('*')].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && e.clientWidth > 0 && !(e.classList.contains('ov-tx') && e.closest('[title]')))   /* a name shortened in a row whose tooltip carries it whole is a choice, not a cut */.map(e => __ov.t(e).slice(0, 40));
      const small = [...view.querySelectorAll('button, select, input, .cal-row, .ov-hovrow, .ov-decseg, .ov-daystrip i')].map(e => ({ e, b: e.getBoundingClientRect() })).filter(q => q.b.width > 0 && (q.b.height < 24 || q.b.width < 24));
      const sc = {}; small.forEach(q => { const k = q.e.tagName.toLowerCase() + '.' + (String(q.e.className).split(' ')[0] || q.e.parentElement.className.split(' ')[0]) + ' ' + Math.round(q.b.width) + 'x' + Math.round(q.b.height); sc[k] = (sc[k] || 0) + 1; });
      const map = document.querySelector('.ov-mapslot svg'); const mb = map ? map.getBoundingClientRect() : null;
      return { order: order.map(o => o.name + ' @' + o.top).join(' · '), clipped: [...new Set(clipped)].slice(0, 12), small: Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => v + '× ' + k), side: document.documentElement.scrollWidth - innerWidth, docH: document.documentElement.scrollHeight, map: mb ? Math.round(mb.width) + 'x' + Math.round(mb.height) : 'none', firstScreen: order.filter(o => o.top < innerHeight).map(o => o.name).join(', ') }; })()`);
    say('info', 'order down the page: ' + l.order);
    say('info', 'on the first screen: ' + l.firstScreen + ' · map ' + l.map + ' · document ' + l.docH + 'px');
    check(l.side <= 0, 'no sideways scroll', l.side + 'px');
    check(l.clipped.length === 0, 'no text is cut off with an ellipsis', l.clipped.map(s => '"' + s + '"').join(' · '));
    if (PHONE) check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ')); else say('info', 'controls under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    await shot('09-layout-top'); await x('window.scrollTo(0, document.documentElement.scrollHeight)'); await settle(600); await shot('10-layout-bottom'); await x('window.scrollTo(0, 0)');
  });

  // ── J. keyboard ──
  await section('keyboard', async () => {
    const k = await x(`(() => { const foc = (e) => e.tabIndex >= 0; const c = (sel) => { const all = [...document.querySelectorAll(sel)]; return all.filter(foc).length + ' of ' + all.length; }; return { rows: c('.mp-results .cal-row'), hov: c('.ov-hovrow'), dec: c('.ov-decseg'), stat: c('.ov-stat-link'), bub: c('.mp-bub'), day: c('.ov-daystrip i'), pd: c('.ov-pd-row'), none: [...document.querySelectorAll('.mp-results .cal-row, .ov-hovrow, .ov-decseg, .ov-stat-link, .ov-pd-row')].filter(e => e.tabIndex >= 0).length }; })()`);
    check(k.none > 0, 'the page\'s rows and tiles can be reached from the keyboard', 'take focus — result rows ' + k.rows + ' · card rows ' + k.hov + ' · decade blocks ' + k.dec + ' · stat tiles ' + k.stat + ' · dust/blind rows ' + k.pd + ' · calendar days ' + k.day + ' · map bubbles ' + k.bub);
  });

  // ── K. at rest ──
  await section('at rest', async () => {
    await load(''); await settle(2500);
    let trace = []; const h = (m) => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); }; cdp.on(h);
    const done = new Promise(res => cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await settle(2000); await cdp.send('Tracing.end'); await done;
    const by = {}; for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; const o = by[e.name] || (by[e.name] = { n: 0, ms: 0 }); o.n++; o.ms += e.dur / 1000; }
    const paint = (by.Paint || { n: 0, ms: 0 }), fn = (by.FunctionCall || { n: 0, ms: 0 }), anim = await x("document.getAnimations().filter(a => a.playState === 'running').map(a => (a.animationName || a.transitionProperty || '?')).slice(0, 8)");
    check(paint.n < 20 && fn.ms < 60, 'an idle Overview leaves the main thread alone', '2 s idle: ' + paint.n + ' paints (' + Math.round(paint.ms) + ' ms) · script ' + Math.round(fn.ms) + ' ms in ' + fn.n + ' calls · running animations: ' + (anim.join(', ') || 'none'));
  });

  console.log('');
  console.log(findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + errors.slice(0, 5).join(' | ').slice(0, 600) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
