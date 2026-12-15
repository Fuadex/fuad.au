// Rendered audit: the Explore page, control by control.
// Usage: node explore.js <width> <height> <outDir>
// survey.js says what is on the page and what is objectively broken. This presses each control and
// asks two things a survey cannot: did the page do what the control says, and does what it now shows
// agree with the data it was computed from? Every row a filter leaves is re-tested against that
// filter's own rule, read straight from window.ROTATION in the page.
//   ok       the control did what it says and the rows agree with the data
//   FINDING  it did not, or the page says something the data does not support
//   info     a measurement or a fact worth having in front of you (no judgement)
// It exits 0 either way: this is an audit that reports, not a gate. (Once the findings are fixed,
// the FINDING lines become the regression list.)
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/explore';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], findings = [], fetched = [];
  cdp.on(m => {
    if (m.method === 'Network.requestWillBeSent' && /(media-index|filter-index|track-audio)\.js/.test(m.params.request.url)) fetched.push(m.params.request.url.split('/').pop().split('?')[0]);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const t = m.params.args.map(a => a.value || a.description || '').join(' '); if (!/in-browser Babel transformer/.test(t)) errors.push(t); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 450) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  // The media and filter indexes load when the Sort / Era / Themes module nears the viewport. Bring
  // it there, wait for both, go back to the top.
  const idx = async () => {
    await x("(() => { const e = document.querySelector('.xp-td'); if (e) e.scrollIntoView({ block: 'center' }); })()");
    await cdp.waitFor('!!window.ROTATION_FILTER && !!window.ROTATION_MEDIA', 120000);
    await settle(900); await x('window.scrollTo(0, 0)'); await settle(400);
  };
  const load = async (hash, opt) => {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#' + hash });
    await cdp.waitFor("document.querySelectorAll('.xp-row').length >= 8 && !!(window.ROTATION.expById)", 120000);
    await settle(2500);
    await x(BOOT);
    if (opt !== 'lazy') await idx();
  };
  // helpers living in the page
  const BOOT = `(() => { const R = window.ROTATION; window.__xp = {
    rows: () => [...document.querySelectorAll('.xp-row, .xp-carditem')].map(r => ({ name: (r.querySelector('.xp-row-name, .xp-cardnm') || {}).textContent || '', sub: (r.querySelector('.xp-row-sub, .xp-cardsub') || {}).textContent || '', val: (r.querySelector('.xp-val') || {}).textContent || '' })),
    names: (n) => window.__xp.rows().slice(0, n || 99).map(r => r.name).join(' | '),
    chip: (label, sel) => { const e = [...document.querySelectorAll((sel || '.xp') + ' .xp-chip')].find(q => q.textContent.trim() === label); if (e) e.click(); return !!e; },
    // the list tabs and the chart grain toggle BOTH have a button labelled "artists": every press is scoped
    tab: (label) => { const e = [...document.querySelectorAll('.xp-right .r-seg button')].find(q => q.textContent.trim() === label); if (e) e.click(); return !!e; },
    lens: (label) => { const e = [...document.querySelectorAll('.xp-lens .r-seg button')].find(q => q.textContent.trim() === label); if (e) e.click(); return !!e; },
    active: () => [...document.querySelectorAll('.xp-chip-active')].map(e => e.textContent.replace('✕', '').replace(/\\s+/g, ' ').trim()),
    clear: () => { const e = document.querySelector('.xp-clearall'); if (e) e.click(); return !!e; },
    rec: (name) => { const id = (R.idForName && R.idForName(name)) || R.slug(name); return (R.expById && R.expById[id]) || R.byId[id] || null; },
    num: (s) => +String(s).replace(/[^0-9.-]/g, ''),
    notes: () => [...document.querySelectorAll('.xp .xp-note')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()),
  }; })()`;
  // run an action in the page and time it to the second frame after
  const timed = (js) => x(`(async () => { const t0 = performance.now(); ${js}; await new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))); return Math.round(performance.now() - t0); })()`);

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  const t0 = Date.now(); await load('explore', 'lazy'); const tLoad = Date.now() - t0;
  console.log('== Explore at ' + W + 'px');
  say('info', 'ready (rows and chart) ' + tLoad + ' ms after navigation');
  // the first screen must not have fetched the two big indexes; reaching the filter module must
  { const before = fetched.slice(), had = await x('({ m: !!window.ROTATION_MEDIA, f: !!window.ROTATION_FILTER })');
    check(!had.m && !had.f && !before.some(n => /media-index|filter-index/.test(n)), 'opening Explore does not fetch the media and filter indexes', 'fetched on open: ' + (before.join(', ') || 'neither') + ' · the chart\'s sound data (track-audio.js) is expected');
    await idx();
    const after = await x('({ m: !!window.ROTATION_MEDIA, f: !!window.ROTATION_FILTER, era: document.querySelectorAll(".xp-decseg").length, themes: document.querySelectorAll(".xp-td-themes .xp-chip").length })');
    check(after.m && after.f && after.era >= 4 && after.themes >= 20, 'they arrive when the Sort / Era / Themes module comes into reach', after.era + ' era blocks, ' + after.themes + ' theme and register chips'); }
  const base = await x('window.__xp.names(16)');
  const uni = await x(`(() => { const R = window.ROTATION; return { explore: R.EXPLORE.length, audio: R.EXPLORE.filter(a => R.AUDIO[a.id]).length, vx: R.EXPLORE.filter(a => a.vx !== undefined).length, rg: R.EXPLORE.filter(a => a.rg != null).length, scrobbles: R.TOTALS.scrobbles }; })()`);
  say('info', uni.explore + ' artists in the pool · ' + uni.audio + ' with sound features · ' + uni.vx + ' with vocals data (' + Math.round(uni.vx / uni.explore * 100) + '%) · ' + uni.rg + ' with a register (' + Math.round(uni.rg / uni.explore * 100) + '%)');

  console.log('== the list');
  check((await x('window.__xp.rows().length')) === 16, '16 rows at rest');
  const cnt0 = await x("(() => { const e = document.querySelector('.xp-count'); return e ? { text: e.textContent.trim(), n: window.__xp.num(e.textContent) } : null; })()");
  const uniq = await x('new Set(window.ROTATION.EXPLORE.map(a => a.id)).size');   // a few artists share an id; the list keeps one of each
  check(!!cnt0 && cnt0.n === uniq, 'the list says how many artists are in the slice', cnt0 ? '"' + cnt0.text + '" at rest (' + uniq + ' distinct artists in the pool)' : 'nothing on the page gives the size of the slice');
  await x("window.__xp.tab('32')"); await settle();
  const n32 = await x('window.__xp.rows().length');
  await x("document.querySelector('.xp-loadmore').click()"); await settle();
  const n56 = await x('window.__xp.rows().length');
  check(n32 === 32 && n56 === 56, 'the count buttons and load-more reveal what they say', n32 + ' rows at 32, ' + n56 + ' after load more');
  await x("window.__xp.tab('16')"); await settle();
  for (const k of ['albums', 'tracks']) {
    const ms = await timed(`window.__xp.tab('${k}')`); await settle(600);
    const r = await x('window.__xp.rows().slice(0, 3)');
    const dupe = await x(`(() => { const r = window.__xp.rows(); const s = new Set(r.map(q => q.name + '~' + q.sub)); return r.length - s.size; })()`);
    check(r.length === 3 && r[0].name && dupe === 0, k + ' tab lists ' + k, r.map(q => q.name + ' — ' + q.sub + ' (' + q.val + ')').join(' | ') + ' · ' + ms + ' ms' + (dupe ? ' · ' + dupe + ' duplicate rows' : ''));
    const chipsOn = await x("[...document.querySelectorAll('.xp-td-sort .xp-chip')].map(q => q.textContent.trim())");
    check(chipsOn.includes('energy') && chipsOn.includes('released') && !chipsOn.includes('most mine'), 'the ' + k + ' tab has its own sort row', chipsOn.join(' · '));
    for (const [lab, col] of [['energy', 4], ['tempo', 7], ['released', -1]]) {
      await x("window.__xp.chip('" + lab + "', '.xp-td-sort')"); await settle(900);
      const r = await x(`(() => { const R = window.ROTATION, M = window.ROTATION_MEDIA, TA = window.ROTATION_TRACKAUDIO, F = window.ROTATION_FILTER.t, rows = window.__xp.rows(), kind = ${JSON.stringify(k)}, col = ${col};
        const key = (q) => R.slug(q.sub) + '~' + R.slug(q.name);
        let alb = null; if (kind === 'albums') { alb = new Map(); M.albums.forEach((a, i) => alb.set(R.slug(M.artists[a[1]]) + '~' + R.slug(a[0]), i)); }
        const val = (q) => { if (col < 0) return kind === 'albums' ? ((M.albums[alb.get(key(q))] || [])[7] || [])[0] : (F[key(q)] || [])[1]; if (kind === 'tracks') { const td = TA[key(q)]; return td ? td[col] : null; } const ai = alb.get(key(q)); let s = 0, w = 0; for (const t of M.tracks) if (t[3] === ai) { const td = TA[R.slug(M.artists[t[1]]) + '~' + R.slug(t[0])]; if (td && td.length >= 10) { s += td[col] * (t[2] || 1); w += (t[2] || 1); } } return w ? s / w : null; };
        const vs = rows.map(val); let ok = vs.every(v => v != null && v === v); for (let i = 1; i < vs.length && ok; i++) if (vs[i] > vs[i - 1] + 1e-9) ok = false;
        const shown = rows.map(q => window.__xp.num(q.val)); const agree = vs.every((v, i) => v != null && Math.abs(Math.round(v) - shown[i]) <= 1);
        return { ok, agree, n: rows.length, top: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · '), note: window.__xp.notes().join(' · ').slice(0, 120) }; })()`);
      check(r.ok && r.agree && r.n === 16, k + ' sorted by ' + lab + ' are in order by the data, and show it', r.top + ' · "' + r.note + '"');
    }
    await x("window.__xp.chip('plays', '.xp-td-sort')"); await settle(500);
  }
  await x("window.__xp.tab('grid')"); await settle(700);
  check((await x("document.querySelectorAll('.xp-carditem').length")) === 16, 'grid view shows 16 cards');
  await shot('01-tracks-grid');
  await x("window.__xp.tab('list')"); await x("window.__xp.tab('artists')"); await settle();

  console.log('== time');
  await x("window.__xp.chip(\"'15\")"); await settle();
  let v = await x(`(() => { const R = window.ROTATION, rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); return !a || !a.yp || (a.yp[2015] || 0) !== window.__xp.num(r.val); }).map(r => r.name + ' shows ' + r.val + ', data ' + ((window.__xp.rec(r.name) || {}).yp || {})[2015]); return { n: rows.length, bad, top: rows[0], active: window.__xp.active(), hash: location.hash }; })()`);
  check(v.bad.length === 0 && v.n === 16, "'15 — every row's count is that artist's 2015 plays", v.bad.length ? v.bad.slice(0, 3).join(' | ') : 'top: ' + v.top.name + ' ' + v.top.val);
  check(/y=2015/.test(v.hash) && v.active.some(a => /time/.test(a)), 'the year shows as an active chip and in the URL', v.hash);
  { const c = await x("(() => { const R = window.ROTATION, ids = new Set(); for (const a of R.EXPLORE) if (a.yp && a.yp[2015]) ids.add(a.id); return { shown: window.__xp.num(document.querySelector('.xp-count').textContent), real: ids.size }; })()");
    check(c.shown === c.real, "the count follows the filter ('15)", c.shown + ' shown, ' + c.real + ' artists have plays in 2015'); }
  await x("window.__xp.chip(\"'16\")"); await settle();
  v = await x(`(() => { const rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); return !a || ((a.yp[2015] || 0) + (a.yp[2016] || 0)) !== window.__xp.num(r.val); }).length; return { bad, hash: location.hash }; })()`);
  check(v.bad === 0, "two years add up (each row = 2015 + 2016 plays)", v.hash);
  const fam0 = await x(`[...document.querySelectorAll('.xp-fam-head')].slice(0, 3).map(e => e.textContent.replace(/\\s+/g, ' ').trim())`);
  await x('window.__xp.clear()'); await settle();
  check((await x('window.__xp.names(16)')) === base && (await x('location.hash')) === '#explore', 'clear all returns the page and the URL to rest');

  console.log('== vocals');
  { // nothing in the filter bar may move when a vocals filter turns on: not the Vocals chips, not the bar's height
    const snap = () => x("(() => { const q = (e) => { const r = e.getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); }; return { chips: [...document.querySelectorAll('.xp-vocals .xp-chip')].map(q).join(' '), barH: Math.round(document.querySelector('.xp-filters').getBoundingClientRect().height), timeH: Math.round(document.querySelector('.xp-chiprow-time').getBoundingClientRect().height) }; })()");
    const p0 = await snap(); await x("window.__xp.chip('Female', '.xp-vocals')"); await settle(600);
    const p1 = await snap(), note = await x("(() => { const vis = [...document.querySelectorAll('.xp-nodata')].filter(e => e.getBoundingClientRect().width > 0); if (vis.length !== 1) return { n: vis.length }; const e = vis[0], a = document.querySelector('.xp-active .xp-flabel').getBoundingClientRect(), r = e.getBoundingClientRect(); return { n: 1, text: e.textContent, inActive: !!e.closest('.xp-active'), leftOfLabel: r.right <= a.left + 1 }; })()");
    check(p0.chips === p1.chips && (W <= 760 || p0.barH === p1.barH) && p1.timeH < 40, W <= 760 ? 'turning a vocals filter on leaves the Vocals chips under the finger (the Active line opens below them)' : 'turning a vocals filter on moves nothing in the filter bar', (p0.chips === p1.chips ? 'Vocals chips stayed put' : 'VOCALS CHIPS MOVED ' + p0.chips.slice(0, 40) + ' → ' + p1.chips.slice(0, 40)) + ' · bar ' + p0.barH + ' → ' + p1.barH + 'px · year chips ' + p1.timeH + 'px tall');
    check(note.n === 1 && (W > 1600 ? (note.inActive && note.leftOfLabel) : !note.inActive), 'the "without data" note shows once, ' + (W > 1600 ? 'at the left of Active' : 'at the end of the Vocals line'), note.n === 1 ? '"' + note.text + '" · ' + (note.inActive ? 'in the Active group' : 'on the Vocals line') : note.n + ' visible');
    { // and it sits on the same line of text as the chips beside it (the ink of the words, not the element box)
      const al = await x("(() => { const n = [...document.querySelectorAll('.xp-nodata')].find(e => e.getBoundingClientRect().width > 0); if (!n) return null; const g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect(), c = (n.closest('.xp-active') || n.closest('.xp-vocals')).querySelector('.xp-chip').getBoundingClientRect(); return { dy: +(((b.top + b.bottom) / 2) - ((c.top + c.bottom) / 2)).toFixed(1) }; })()");
      check(al && Math.abs(al.dy) <= 1.5, 'the "without data" note is level with the chips next to it', al ? al.dy + 'px off their centre line' : 'no note'); }
    await x("window.__xp.chip('Any', '.xp-vocals')"); await settle(); }
  for (const [lab, rule] of [['Female', "vx !== '' && new Set(vx).size === 1 && vx[0] === 'f'"], ['Instrumental', "vx === ''"], ['Mixed', 'new Set(vx).size >= 2']]) {
    await x(`window.__xp.chip('${lab}', '.xp-vocals')`); await settle();
    v = await x(`(() => { const rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); const vx = a && a.vx; return vx === undefined || vx === null || !(${rule}); }).map(r => r.name + ' [' + JSON.stringify((window.__xp.rec(r.name) || {}).vx) + ']'); return { n: rows.length, bad, note: window.__xp.notes().join(' · '), hash: location.hash, top: window.__xp.names(4) }; })()`);
    check(v.bad.length === 0 && v.n > 0, lab + ' — every row passes the rule', v.bad.length ? v.bad.slice(0, 4).join(' | ') : v.top + ' · ' + v.note);
  }
  check(/v=|voc/.test(v.hash), 'the vocals filter is in the URL (so a refresh or a shared link keeps it)', 'hash is "' + v.hash + '"');
  await x("window.__xp.chip('Any', '.xp-vocals')"); await settle();

  console.log('== genre');
  const famName = await x("document.querySelector('.xp-fam-head span:nth-child(2)').textContent");
  // every card: its number against the plays of the artists its own click keeps (the filter's rule:
  // the family is in the artist's membership list, or the list is empty and this is the catch-all)
  const famTotals = await x(`(() => { const R = window.ROTATION, grey = (R.FAMILIES.find(f => f.grey) || {}).i; const toN = (t) => parseFloat(t) * (/k/i.test(t) ? 1000 : /m/i.test(t) ? 1e6 : 1);
    const inFam = (a, fi) => (a.fm && a.fm.length ? a.fm.includes(fi) : fi === grey);
    const cards = [...document.querySelectorAll('.xp-fam-head')].map(e => { const name = e.children[1].textContent, shown = toN(e.children[2].textContent), F = R.FAMILIES.find(f => f.family === name); let plays = 0, n = 0; for (const a of R.EXPLORE) if (inFam(a, F.i)) { plays += a.plays; n++; } return { name, shown, plays, n, label: e.children[2].textContent }; });
    const off = cards.filter(c => Math.abs(c.shown - c.plays) > Math.max(60, c.plays * 0.06)).map(c => c.name + ' shows ' + c.label + ', its artists played ' + c.plays.toLocaleString('en-US'));
    return { off, n: cards.length, sum: Math.round(cards.reduce((t, c) => t + c.shown, 0)), pool: R.EXPLORE.reduce((t, a) => t + a.plays, 0), eg: cards.slice(0, 3).map(c => c.name + ' ' + c.label + ' (' + c.n + ' artists)').join(' · '), note: (document.querySelector('.xp-famgrid').previousElementSibling || {}).textContent || '' }; })()`);
  check(famTotals.off.length === 0, 'each family card\'s number is the plays of the artists it selects', famTotals.off.length ? famTotals.off.slice(0, 4).join(' | ') : famTotals.eg + ' · the ' + famTotals.n + ' cards sum to ' + famTotals.sum.toLocaleString('en-US') + ' over a pool of ' + famTotals.pool.toLocaleString('en-US') + ' (an artist in two families counts in both)');
  check(/plays of the artists/.test(famTotals.note), 'the page says what the numbers count', '"' + famTotals.note.replace(/\s+/g, ' ').trim().slice(0, 150) + '"');
  // the catch-all card has to select its artists too
  await x("(() => { const e = [...document.querySelectorAll('.xp-fam-head')].find(h => h.children[1].textContent === 'Other'); if (e) e.click(); })()"); await settle();
  const oth = await x("({ n: window.__xp.rows().length, top: window.__xp.names(3), empty: !!document.querySelector('.xp-empty') })");
  check(oth.n > 0 && !oth.empty, 'the "Other" card selects its artists', oth.n ? oth.top : 'clicking it leaves "Nothing in this slice"');
  await x('window.__xp.clear()'); await settle();
  await x("document.querySelector('.xp-fam-head').click()"); await settle();
  v = await x(`(() => { const R = window.ROTATION, fam = R.FAMILIES.find(f => f.family === ${JSON.stringify(famName)}); const rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); return !a || !(a.fm || []).includes(fam.i); }).map(r => r.name); return { bad, n: rows.length, names: window.__xp.names(16), active: window.__xp.active(), hash: location.hash }; })()`);
  check(v.bad.length === 0, 'family "' + famName + '" — every row is in the family', v.bad.length ? v.bad.join(', ') : v.active.join(' · ') + ' ' + v.hash);
  const famRows = v.names;
  const subName = await x("document.querySelectorAll('.xp-sub-row')[4].getAttribute('title')");
  await x("document.querySelectorAll('.xp-sub-row')[4].click()"); await settle();
  v = await x(`({ names: window.__xp.names(16), active: window.__xp.active() })`);
  check(v.names !== famRows, 'picking a subgenre INSIDE the selected family narrows the list', 'with "' + famName + '" on, adding its own subgenre "' + subName + '" leaves the list exactly as it was (family and subgenre selections union, so the subgenre is already included) — two active chips, no visible effect');
  await x('window.__xp.clear()'); await settle();
  await x("document.querySelectorAll('.xp-sub-row')[4].click()"); await settle();
  v = await x(`(() => { const R = window.ROTATION, si = R.SUBS.findIndex(s => s.name === ${JSON.stringify(subName)}); const rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); const fs = a && (a.sq || a.s) || []; return fs.indexOf(si) < 0; }).map(r => r.name); return { bad, n: rows.length, top: window.__xp.names(4) }; })()`);
  check(v.bad.length === 0 && v.n > 0, 'subgenre "' + subName + '" alone — every row carries it', v.bad.length ? v.bad.join(', ') : v.top);
  { const r = await x(`(() => { const R = window.ROTATION, toN = (t) => parseFloat(t) * (/k/i.test(t) ? 1000 : /m/i.test(t) ? 1e6 : 1); const bad = [], rows = [...document.querySelectorAll('.xp-sub-row')];
      const kept = new Array(R.SUBS.length).fill(0); for (const a of R.EXPLORE) for (const si of (a.sq || a.s || [])) kept[si] += a.plays;
      for (const e of rows) { const name = e.getAttribute('title'), si = R.SUBS.findIndex(q => q.name === name), shown = toN(e.lastElementChild.textContent); if (si < 0) continue; if (Math.abs(shown - kept[si]) > Math.max(60, kept[si] * 0.06)) bad.push(name + ' shows ' + e.lastElementChild.textContent + ', a click keeps ' + kept[si].toLocaleString('en-US')); }
      return { n: rows.length, bad, zero: rows.filter(e => toN(e.lastElementChild.textContent) === 0).length, count: window.__xp.num(document.querySelector('.xp-count').textContent), listed: R.EXPLORE.filter(a => (a.sq || a.s || []).includes(R.SUBS.findIndex(q => q.name === ${JSON.stringify(subName)}))).length }; })()`);
    check(r.bad.length === 0 && r.zero === 0, 'every subgenre row shows the plays its click keeps (' + r.n + ' rows, none empty)', r.bad.length ? r.bad.slice(0, 4).join(' | ') : (r.zero ? r.zero + ' rows show 0' : 'with "' + subName + '" picked the count reads ' + r.count + ' against ' + r.listed + ' artists that carry it')); }
  await x('window.__xp.clear()'); await settle();
  const dup = await x(`(() => { const R = window.ROTATION, norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, ''), m = new Map(); R.SUBS.forEach(s => { const k = norm(s.name); if (!m.has(k)) m.set(k, []); m.get(k).push(s.name); }); return [...m.values()].filter(a => a.length > 1).map(a => a.join(' = ')); })()`);
  check(dup.length === 0, 'no subgenre is listed twice under two spellings', dup.length + ' pairs: ' + dup.join(' · '));

  console.log('== mood');
  // The mood lens says "tap a quadrant to filter". Press a quadrant the way the page would receive it
  // (a click on the quadrant's own rect — no pointer, so the fisheye cannot slide a dot underneath
  // and turn the press into "open this artist") and see whether a mood filter appears.
  for (const grain of ['artists', 'subgenres']) {
    await x("window.__xp.lens('mood')"); await x("window.__xp.lens('" + grain + "')"); await settle(3000);
    const cap = await x("[...document.querySelectorAll('.xp-chartwrap .r-mono')].map(e => e.textContent).join(' ').replace(/\\s+/g, ' ').trim()");
    await x("(() => { const r = [...document.querySelectorAll('.xp-chartwrap svg rect')].find(e => e.querySelector('title')); if (r) r.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()"); await settle(600);
    const z = await x("(location.hash.match(/m=([a-z-]+)/) || [])[1] || ''");
    if (/quadrant/.test(cap)) check(!!z, 'mood × ' + grain + ' — the caption\'s "tap a quadrant" does something', 'caption: "' + cap.slice(0, 90) + '" · pressing a quadrant sets no filter: the quadrants have no click handler');
    else say('info', 'mood × ' + grain + ' caption: "' + cap.slice(0, 90) + '"');
    if (z) { await x('window.__xp.clear()'); await settle(); }
  }
  await shot('02-mood');
  // the filter still exists and can arrive through a link: does the list honour it?
  await load('explore/m=dark-calm');
  v = await x(`(() => { const R = window.ROTATION, z = 'dark-calm', rows = window.__xp.rows(); const zoneOf = (af) => (af[1] >= 0.5 ? 'bright' : 'dark') + '-' + (af[0] >= 0.5 ? 'intense' : 'calm');
    const out = rows.filter(r => { const a = window.__xp.rec(r.name), af = a && R.AUDIO[a.id]; return !af || zoneOf(af) !== z; }).map(r => r.name);
    const pool = R.EXPLORE.filter(a => R.AUDIO[a.id] && zoneOf(R.AUDIO[a.id]) === z).length;
    return { act: window.__xp.active(), out, n: rows.length, names: window.__xp.names(16), pool }; })()`);
  check(v.out.length === 0, 'a mood filter (#explore/m=dark-calm) — every listed artist is in that quadrant', v.out.length + ' of ' + v.n + ' listed artists are outside it (' + v.out.slice(0, 4).join(', ') + '…) while the active chip reads "' + v.act.join(' · ') + '"; the list is ' + (v.names === base ? 'IDENTICAL to the unfiltered one' : 'different from the unfiltered one') + ' — ' + v.pool + ' artists are actually in that quadrant');
  await x("window.__xp.tab('tracks')"); await settle(900);
  const tr = await x(`(() => { const R = window.ROTATION, rows = window.__xp.rows(); const out = rows.filter(r => { const a = window.__xp.rec(r.sub), af = a && R.AUDIO[a.id]; return !af || ((af[1] >= 0.5 ? 'bright' : 'dark') + '-' + (af[0] >= 0.5 ? 'intense' : 'calm')) !== 'dark-calm'; }).length; return { out, n: rows.length, top: window.__xp.rows().slice(0, 3).map(q => q.name + ' — ' + q.sub).join(' | ') }; })()`);
  check(tr.out === 0, 'the same mood filter on the tracks tab', tr.out + ' of ' + tr.n + ' rows outside the quadrant · ' + tr.top);
  await shot('02-mood-url');
  await load('explore');
  console.log('== lenses');
  for (const [lens, grain] of [['texture', 'subgenres'], ['texture', 'artists'], ['mood', 'subgenres'], ['mood', 'artists'], ['attributes', 'subgenres'], ['attributes', 'artists']]) {
    const ms1 = await timed(`window.__xp.lens('${lens}')`); const ms2 = await timed(`window.__xp.lens('${grain}')`);
    await settle(2600);
    // marks = svg <circle>s + the canvas dot layer's dots (the artist clouds and both attribute grains
    // paint their dots on a canvas since 2026-12-15; window.__xpDots({ all: true }) lists them with
    // viewport x/y/r). A canvas dot with a non-finite x/y/r counts as malformed, like a NaN attribute.
    const st = await x(`(() => { const cd = window.__xpDots ? window.__xpDots({ all: true }) : []; return { dots: document.querySelectorAll('.xp-chartwrap svg circle').length + cd.length, cap: (document.querySelector('.xp-chartwrap .r-mono, .xp-attr-info') || {}).textContent || '', bad: [...document.querySelectorAll('.xp-chartwrap svg *')].filter(e => [...e.attributes].some(a => /NaN|undefined/.test(a.value))).length + cd.filter(d => !isFinite(d.x) || !isFinite(d.y) || !isFinite(d.r)).length }; })()`);
    check(st.dots > 20 && st.bad === 0, lens + ' × ' + grain + ' draws', st.dots + ' marks · switch took ' + ms1 + ' + ' + ms2 + ' ms' + (st.bad ? ' · ' + st.bad + ' malformed SVG attributes or canvas dots' : ''));
    await shot('03-lens-' + lens + '-' + grain);
  }
  await x("window.__xp.lens('attributes')"); await x("window.__xp.lens('artists')"); await settle(2500);
  let chartSelHash = '';
  // a dot, with the real mouse: hover then click. The dots are on a canvas now, so their boxes come from
  // the chart's test hook (window.__xpDots(): the interactive dots inside the plot, viewport px, in draw
  // order) — plus any svg <circle>s, should a chart still draw them.
  const dot = await x(`(() => { const s = document.querySelector('.xp-chartwrap svg'), r = s.getBoundingClientRect(); const cd = (window.__xpDots ? window.__xpDots() : []).map(d => ({ left: d.x - d.r, right: d.x + d.r, top: d.y - d.r, bottom: d.y + d.r, width: 2 * d.r, height: 2 * d.r })); const ds = cd.concat([...document.querySelectorAll('.xp-chartwrap svg circle')].map(c => c.getBoundingClientRect())).filter(b => b.width > 4 && b.left > r.left + 60 && b.right < r.right - 60 && b.top > r.top + 40 && b.bottom < r.bottom - 60); const b = ds[Math.floor(ds.length / 3)]; return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2, n: ds.length } : null; })()`);
  if (dot) {
    // the readout is the line that at rest says "hover a dot for its values": remember that box, not a class
    const before = await x(`(() => { const e = [...document.querySelectorAll('.xp-chartwrap span')].find(q => /^(hover|tap) a dot/.test(q.textContent.trim())); window.__xpRO = e ? e.parentElement.parentElement : null; return e ? window.__xpRO.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120) : ''; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: dot.x, y: dot.y, pointerType: 'mouse' }); await settle(500);
    const hov = await x(`(() => { const e = window.__xpRO; if (!e || !e.isConnected) return null; const r = e.getBoundingClientRect(); return { text: e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120), dist: Math.round(Math.hypot((r.left + r.right) / 2 - ${dot.x}, (r.top + r.bottom) / 2 - ${dot.y})), onScreen: r.top >= 0 && r.bottom <= innerHeight, label: [...document.querySelectorAll('.xp-chartwrap svg text')].some(t => { const q = t.getBoundingClientRect(); return Math.hypot(q.left + q.width / 2 - ${dot.x}, q.top + q.height / 2 - ${dot.y}) < 40; }) }; })()`);
    check(hov && hov.text && hov.text !== before, 'hovering a dot reads it out', hov ? '"' + hov.text + '" · the readout line is ' + hov.dist + 'px from the pointer' + (hov.onScreen ? ', on screen' : ' and OFF SCREEN') + (hov.label ? ' · a name label also appears at the dot' : ' · nothing appears at the dot itself') : 'no readout found');
    await shot('04-dot-hover');
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dot.x, y: dot.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dot.x, y: dot.y, button: 'left', clickCount: 1 }); await settle(700);
    const pick = await x(`({ notes: window.__xp.notes(), rows: window.__xp.rows().length, names: window.__xp.names(3), active: window.__xp.active() })`);
    const note = pick.notes.find(n => /chart selection|brushed|picked/.test(n)) || '';
    chartSelHash = await x('location.hash');
    check(pick.rows >= 1 && pick.rows < 16, 'clicking a dot filters the list to it', pick.rows + ' rows: ' + pick.names + ' · note: "' + note.slice(0, 90) + '"');
    check(!/\b1 artists\b|\b1 subgenres\b/.test(note), 'the note counts one thing in the singular', '"' + note.slice(0, 70) + '"');
    check(pick.active.length > 0, 'a chart selection shows among the active filters (so "clear all" and the chip row know about it)', 'active chips: [' + pick.active.join(', ') + '] while the list is filtered to ' + pick.rows + ' row(s)');
    const hadClear = await x('window.__xp.clear()'); await settle(600);
    const still = await x('window.__xp.rows().length');
    check(hadClear && still === 16, '"clear all" releases a chart selection', hadClear ? still + ' rows after clear all' : 'no clear-all button while the chart selection is the only filter');
    if (still < 16) { say('info', '"clear all" is not on the page when only a chart selection is active; clicking the dot again to release it'); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: dot.x, y: dot.y, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dot.x, y: dot.y, button: 'left', clickCount: 1 }); await settle(600); }
  } else say('info', 'no dot found to hover');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, pointerType: 'mouse' });

  if (W >= 700) {
    console.log('== hover names the dot under the pointer');
    // fourteen dots spread across the plot: put the real mouse on each one's centre and compare the
    // name in the readout with the artist that dot is. Done at the working height and again with the
    // window squeezed until max-height letterboxes the chart — a mapping that ignores the letterbox
    // passes the first and fails the second.
    const hoverAcc = async (label) => {
      await x('window.scrollTo(0, 0)'); await settle(500);
      const set = await x(`(() => { const R = window.ROTATION, s = document.querySelector('.xp-chartwrap svg').getBoundingClientRect(); const ds = window.__xpDots().filter(d => d.x > s.left + 30 && d.x < s.right - 30 && d.y > s.top + 20 && d.y < Math.min(s.bottom, innerHeight) - 20); const out = []; for (let i = 0; i < 14 && ds.length; i++) { const d = ds[Math.floor(ds.length * (i + 0.5) / 14)]; const a = R.byId[d.id] || (R.expById && R.expById[d.id]) || {}; out.push({ x: d.x, y: d.y, name: a.name || d.id }); } const ar = 560 / 1000; return { out, box: Math.round(s.width) + 'x' + Math.round(s.height), letterboxed: s.height < s.width * ar - 2 }; })()`);
      let miss = 0; const eg = [];
      for (const p of set.out) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, pointerType: 'mouse' }); await settle(130);
        // the readout: the shortest element in the chart whose text reads "<name> · … N plays"
        const got = await x("(() => { const re = /\\s·\\s.*\\d plays/; const c = [...document.querySelectorAll('.xp-chartwrap span, .xp-chartwrap div')].filter(q => re.test(q.textContent)).sort((u, v) => u.textContent.length - v.textContent.length)[0]; return c ? c.textContent.split(/\\s+·\\s+/)[0].trim() : ''; })()");
        if (got !== p.name) { miss++; if (eg.length < 3) eg.push('at "' + p.name + '" the readout says "' + got + '"'); }
      }
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, pointerType: 'mouse' });
      check(set.out.length >= 10 && miss <= 1, label + ' (plot ' + set.box + (set.letterboxed ? ', letterboxed' : '') + ')', (set.out.length - miss) + ' of ' + set.out.length + ' dots named correctly' + (eg.length ? ' — ' + eg.join(' | ') : ''));
      return set.letterboxed;
    };
    await x("window.__xp.lens('attributes')"); await x("window.__xp.lens('artists')"); await settle(2000);
    await hoverAcc('at the working height');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 430, deviceScaleFactor: 1, mobile: false }); await settle(1200);
    const lb = await hoverAcc('with the window squeezed to 430px tall');
    if (!lb) say('info', 'the chart did not letterbox at 430px tall, so that pass only repeats the first');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await settle(1200);
  }

  if (W >= 700) {
    console.log('== zoom');
    // zoom in at a corner with the real wheel, then all the way back out: the view must be home
    for (const [lens, grain] of [['attributes', 'artists'], ['mood', 'artists'], ['texture', 'subgenres']]) {
      await x("window.__xp.lens('" + lens + "')"); await x("window.__xp.lens('" + grain + "')"); await settle(2200);
      const bx = await x("(() => { const r = document.querySelector('.xp-chartwrap svg').getBoundingClientRect(); return { x: r.left + r.width * 0.8, y: r.top + r.height * 0.25 }; })()");
      const vb = () => x("[...document.querySelectorAll('.xp-chartwrap svg')].map(q => q.getAttribute('viewBox')).filter(Boolean).map(v => v.split(' ').map(n => Math.round(+n * 10) / 10).join(' '))[0]");
      const home = await vb();
      for (let i = 0; i < 5; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: bx.x, y: bx.y, deltaX: 0, deltaY: -120 }); await settle(90); }
      const inV = await vb();
      // back out from the OPPOSITE corner, two steps more than it took to get in
      for (let i = 0; i < 7; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: bx.x - 300, y: bx.y + 120, deltaX: 0, deltaY: 120 }); await settle(90); }
      await settle(300);
      const out = await vb();
      check(inV !== home && out === home, lens + ' × ' + grain + ' — zooming all the way out returns to the home view', 'home ' + home + ' · zoomed in ' + inV + ' · back out ' + out);
    }
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, pointerType: 'mouse' });
    await x("window.__xp.lens('attributes')"); await x("window.__xp.lens('artists')"); await settle(1500);
  }

  console.log('== sort');
  await x('window.scrollTo(0, 0)');
  for (const [lab, key] of [['energy', 'energy'], ['mood', 'valence'], ['tempo', 'tempo'], ['loud', 'loud'], ['popularity', 'pop'], ['most mine', 'mine'], ['discovered', 'disc'], ['span', 'span'], ['vintage', 'vintage']]) {
    await x(`window.__xp.chip('${lab}', '.xp-td-sort')`); await settle();
    v = await x(`(() => { const R = window.ROTATION, rows = window.__xp.rows(); const idx = { energy: 0, valence: 1, tempo: 3, loud: 9, pop: 7 }[${JSON.stringify(key)}];
      const val = (r) => { const a = window.__xp.rec(r.name); if (!a) return null; if (idx !== undefined) { const af = R.AUDIO[a.id]; return af ? af[idx] : null; } return ${JSON.stringify(key)} === 'mine' ? (a.l > 0 ? a.plays / a.l : null) : ${JSON.stringify(key)} === 'disc' ? a.fd : ${JSON.stringify(key)} === 'span' ? a.sd : a.d; };
      const vs = rows.map(val); let mono = true, dirn = 0; for (let i = 1; i < vs.length; i++) { if (vs[i] == null || vs[i - 1] == null) { mono = false; break; } const d = Math.sign(vs[i - 1] - vs[i]); if (d && !dirn) dirn = d; if (d && d !== dirn) { mono = false; break; } }
      return { mono, dirn, first: rows[0], last: rows[rows.length - 1], plays: rows.slice(0, 5).map(r => (window.__xp.rec(r.name) || {}).plays), hint: window.__xp.notes().join(' · ').slice(0, 110), flip: [...document.querySelectorAll('.xp-td-sort .xp-chip')].map(e => e.textContent.trim()).filter(t => /^[▼▲]/.test(t)).join('') }; })()`);
    { const fl = +((v.hint.match(/artists with (?:≥\s*)?(\d+)\+? plays/) || [])[1] || NaN), low = Math.min(...v.plays);
      if (lab === 'energy') check(!(fl > low), 'the sort note states the floor the sort uses', 'note says ' + fl + '+ plays; the top five have ' + v.plays.join('/') + ' · "' + v.hint.slice(0, 90) + '"'); }
    check(v.mono, 'sort by ' + lab + ' is in order by the data', (v.first.name + ' ' + v.first.val + ' … ' + v.last.name + ' ' + v.last.val) + ' · top five have ' + v.plays.join('/') + ' plays · ' + (v.flip || 'no flip button') + ' · "' + v.hint + '"');
  }
  await shot('05-sort-vintage');
  await x("window.__xp.chip('plays', '.xp-td-sort')"); await settle();
  const sortHash = await x("(() => { window.__xp.chip('energy', '.xp-td-sort'); return new Promise(r => setTimeout(() => r(location.hash), 400)); })()");
  check(/so=|sort|snd/.test(sortHash), 'the sort is in the URL', 'hash is "' + sortHash + '" with the energy sort on');
  const sortChip = await x('window.__xp.active()');
  say('info', 'with a sort on, the active-filter row shows [' + sortChip.join(', ') + '] (a sort is not a filter, but it does drop artists without that data)');
  await x("window.__xp.chip('plays', '.xp-td-sort')"); await settle();

  console.log('== era');
  const era = await x(`(() => { const segs = [...document.querySelectorAll('.xp-decseg')]; return { n: segs.length, labelled: segs.filter(s => s.textContent.trim()).length, titles: segs.map(s => (s.getAttribute('title') || '').split(' — ')[0]), widths: segs.map(s => Math.round(s.getBoundingClientRect().width)) }; })()`);
  check(era.labelled === era.n, 'every era block says which decade it is', era.labelled + ' of ' + era.n + ' blocks carry a label; the rest are slivers ' + era.widths.filter((w, i) => i < era.n - era.labelled).join('/') + 'px wide readable only through a hover title: ' + era.titles.slice(0, era.n - era.labelled).join(' · '));
  const eraIdx = era.n - 2;
  await x(`document.querySelectorAll('.xp-decseg')[${eraIdx}].click()`); await settle(800);
  v = await x(`(() => { const R = window.ROTATION, F = window.ROTATION_FILTER, M = window.ROTATION_MEDIA; const rd = +(location.hash.match(/rd=(\\d+)/) || [])[1]; const rows = window.__xp.rows();
    // each listed artist: share of their matched-track plays released in the decade
    const tot = new Map(), hit = new Map(); for (const row of M.tracks) { const an = M.artists[row[1]] || '', id = (R.idForName && R.idForName(an)) || R.slug(an); tot.set(id, (tot.get(id) || 0) + row[2]); const f = F.t[R.slug(an) + '~' + R.slug(row[0])]; if (f && f[1] >= rd && f[1] <= rd + 9) hit.set(id, (hit.get(id) || 0) + row[2]); }
    const sh = rows.map(r => { const a = window.__xp.rec(r.name); const id = a && a.id; return { name: r.name, share: tot.get(id) ? Math.round((hit.get(id) || 0) / tot.get(id) * 100) : null }; });
    return { rd, n: rows.length, low: sh.filter(q => q.share != null && q.share < 20).map(q => q.name + ' ' + q.share + '%'), thin: sh.filter(q => q.share != null && q.share < 50).length, eg: sh.slice(0, 4).map(q => q.name + ' ' + q.share + '%').join(' · '), yearBar: document.querySelectorAll('.xp-decseg').length, note: window.__xp.notes().join(' · '), active: window.__xp.active() }; })()`);
  check(v.low.length === 0 && v.n > 0, 'era ' + v.rd + 's — every listed artist clears the 20% rule', v.low.length ? v.low.join(' | ') : v.eg);
  { const r = await x(`(() => { const R = window.ROTATION, F = window.ROTATION_FILTER, M = window.ROTATION_MEDIA, rd = +(location.hash.match(/rd=(\\d+)/) || [])[1]; const hit = new Map(); for (const row of M.tracks) { const an = M.artists[row[1]] || '', id = (R.idForName && R.idForName(an)) || R.slug(an); const f = F.t[R.slug(an) + '~' + R.slug(row[0])]; if (f && f[1] >= rd && f[1] <= rd + 9) hit.set(id, (hit.get(id) || 0) + row[2]); }
      const rows = window.__xp.rows(); const off = rows.filter(q => { const a = window.__xp.rec(q.name); return !a || window.__xp.num(q.val) !== (hit.get(a.id) || 0); }).map(q => q.name + ' shows ' + q.val + ', its ' + rd + 's tracks have ' + ((hit.get((window.__xp.rec(q.name) || {}).id)) || 0)); let desc = true; for (let i = 1; i < rows.length; i++) if (window.__xp.num(rows[i].val) > window.__xp.num(rows[i - 1].val)) desc = false; return { off, desc, top: rows.slice(0, 3).map(q => q.name + ' ' + q.val).join(' · ') }; })()`);
    check(r.off.length === 0 && r.desc, 'under an era filter each row counts the plays of that era\'s tracks, and the list ranks by them', r.off.length ? r.off.slice(0, 3).join(' | ') : r.top); }
  check(/20%|share|fit/.test(v.note), 'the page says what an era filter keeps', v.note ? '"' + v.note.slice(0, 120) + '"' : 'with only an era selected no note explains the rule (the themes note carries it; an era alone prints nothing)');
  await shot('06-era');
  await x('window.__xp.clear()'); await settle();

  console.log('== themes and register');
  const th = await x(`(() => { const c = [...document.querySelectorAll('.xp-td-themes')][0].querySelectorAll('.xp-chip'); return { n: c.length, first: c[0].textContent.trim(), title: c[0].getAttribute('title') }; })()`);
  await x(`window.__xp.chip(${JSON.stringify(th.first)}, '.xp-td-themes')`); await settle(900);
  v = await x(`({ names: window.__xp.names(5), n: window.__xp.rows().length, note: window.__xp.notes().join(' · '), chips: [...document.querySelectorAll('.xp-td-themes')][0].querySelectorAll('.xp-chip').length, hash: location.hash })`);
  check(v.n > 0 && v.names !== base.split(' | ').slice(0, 5).join(' | '), 'theme "' + th.first + '" changes the list', v.names + ' · "' + v.note.slice(0, 80) + '"');
  { const all = await x("(() => { const c = [...document.querySelectorAll('.xp-td-themes')][0].querySelectorAll('.xp-chip'); return { n: c.length, withCount: [...c].filter(q => q.querySelector('.xp-chip-n')).length, first: c[0].childNodes[0].textContent + ' ' + (c[0].querySelector('.xp-chip-n') || {}).textContent, title: c[0].getAttribute('title') }; })()");
    await x("document.querySelector('.xp-fam-head').click()"); await settle(800);
    const sl = await x("(() => { const c = [...document.querySelectorAll('.xp-td-themes')][0].querySelectorAll('.xp-chip'); return { n: c.length, title: (c[0] || {}).getAttribute ? c[0].getAttribute('title') : '' }; })()");
    check(all.withCount === all.n && all.n >= 20 && sl.title !== all.title, 'theme chips show a count, and it follows the slice', all.n + ' chips, each with a number ("' + all.first + '"); first chip: "' + all.title + '" at rest, "' + sl.title + '" with a family picked');
    await x('window.__xp.clear()'); await settle(); }
  await x('window.__xp.clear()'); await settle();
  const rg = await x(`(() => { const c = [...document.querySelectorAll('.xp-td-themes')][1].querySelectorAll('.xp-chip'); return c[0].textContent.trim(); })()`);
  await x(`window.__xp.chip(${JSON.stringify(rg)}, '.xp-td-themes')`); await settle(700);
  v = await x(`(() => { const REG = ['anguished', 'bittersweet', 'bleak', 'tender', 'angry', 'defiant', 'joyful', 'neutral', 'bitter']; const rows = window.__xp.rows(); const bad = rows.filter(r => { const a = window.__xp.rec(r.name); return !a || REG[a.rg] !== ${JSON.stringify(rg)}; }).map(r => r.name); return { bad, n: rows.length, top: window.__xp.names(4) }; })()`);
  check(v.bad.length === 0 && v.n > 0, 'register "' + rg + '" — every row has it as its dominant register', v.bad.length ? v.bad.join(', ') : v.top);
  await x('window.__xp.clear()'); await settle();

  console.log('== search');
  await x(`(() => { const e = document.querySelector('.xp-search input'); e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'melt'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`); await settle(600);
  const sr = await x(`[...document.querySelectorAll('.xp-search-item')].map(e => e.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40)).slice(0, 8)`);
  check(sr.length > 0, 'the search box finds things', sr.join(' | '));
  await shot('07-search');
  if (sr.length) {
    await x("document.querySelector('.xp-search-item').click()"); await settle(700);
    v = await x(`({ n: window.__xp.rows().length, names: window.__xp.names(3), active: window.__xp.active(), hash: location.hash })`);
    check(v.n >= 1 && v.n <= 3 && v.active.some(a => /artist/.test(a)), 'picking a result narrows the page to that artist', v.names + ' · ' + v.active.join(', '));
    check(/p=|pick|a=/.test(v.hash), 'a searched artist is in the URL', 'hash is "' + v.hash + '" with an artist picked');
    await x('window.__xp.clear()'); await settle();
  }

  console.log('== keyboard and small things');
  { const k = await x("({ rows: document.querySelectorAll('.xp-row[tabindex=\"0\"]').length, fams: document.querySelectorAll('.xp-fam-head[tabindex=\"0\"]').length, subs: document.querySelectorAll('.xp-sub-row[tabindex=\"0\"]').length, era: document.querySelectorAll('.xp-decseg[tabindex=\"0\"]').length, allSubs: document.querySelectorAll('.xp-sub-row').length, allEra: document.querySelectorAll('.xp-decseg').length })");
    check(k.rows === 16 && k.fams >= 10 && k.subs === k.allSubs && k.era === k.allEra, 'result rows, family headers, subgenre rows and era blocks can take keyboard focus', k.rows + ' rows · ' + k.fams + ' family headers · ' + k.subs + '/' + k.allSubs + ' subgenre rows · ' + k.era + '/' + k.allEra + ' era blocks');
    await x("(() => { const e = document.querySelectorAll('.xp-fam-head')[2]; e.focus(); e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()"); await settle();
    const act = await x('window.__xp.active()');
    check(act.some(a => /genre/.test(a)), 'Enter on a focused family header picks it', act.join(', ') || 'no chip appeared');
    await x('window.__xp.clear()'); await settle(); }
  await x("window.__xp.lens('mood')"); await x("window.__xp.lens('artists')"); await settle(1800);
  { const b = await x("(() => { const s = document.querySelector('.xp-chartwrap svg').getBoundingClientRect(); const t = [...document.querySelectorAll('.xp-chartwrap svg text')].find(q => q.textContent === 'bright'); if (!t) return null; const r = t.getBoundingClientRect(); return { over: Math.round(r.right - s.right), left: Math.round(r.left - s.left) }; })()");
    check(b && b.over <= 1, 'the mood chart\'s "bright" label is inside the chart', b ? (b.over > 1 ? 'it runs ' + b.over + 'px past the right edge' : 'ends ' + (-b.over) + 'px inside the right edge') : 'label not found'); }
  await x("window.__xp.lens('texture')"); await x("window.__xp.lens('subgenres')"); await settle(1800);
  { const o = await x("(() => { const ts = [...document.querySelectorAll('.xp-chartwrap svg g text')].map(q => q.getBoundingClientRect()).filter(r => r.width > 0); let hits = 0; for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i], b = ts[j]; const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ox > 3 && oy > 3) hits++; } return { n: ts.length, hits }; })()");
    check(o.hits === 0, 'the texture map\'s bubble labels do not sit on one another', o.n + ' labels, ' + o.hits + ' overlapping pairs');
    await shot('08-texture-labels'); }
  await x("window.__xp.lens('attributes')"); await x("window.__xp.lens('artists')"); await settle(1500);

  console.log('== the URL');
  await x("window.__xp.chip(\"'19\")"); await x("document.querySelectorAll('.xp-fam-head')[1].click()"); await x("window.__xp.tab('albums')"); await settle(900);
  const want = await x(`({ hash: location.hash, names: window.__xp.names(8), active: window.__xp.active().sort().join(' · ') })`);
  await load(want.hash.slice(1));
  const got = await x(`({ hash: location.hash, names: window.__xp.names(8), active: window.__xp.active().sort().join(' · ') })`);
  check(got.names === want.names && got.active === want.active, 'a slice survives a reload from its URL', want.hash + ' → ' + (got.names === want.names ? 'same rows' : 'DIFFERENT rows: ' + got.names.slice(0, 80)) + ' · ' + got.active);
  await x('window.__xp.clear()'); await x("window.__xp.tab('artists')"); await settle();

  await load('explore/v=female;so=energy;sd=-1');
  { const r = await x(`(() => { const R = window.ROTATION, rows = window.__xp.rows(); const on = (sel, t) => [...document.querySelectorAll(sel + ' .xp-chip')].some(q => q.textContent.trim() === t && q.getAttribute('data-on') === 'true');
      const vs = rows.map(q => { const a = window.__xp.rec(q.name); return a && R.AUDIO[a.id] ? R.AUDIO[a.id][0] : null; }); let asc = true; for (let i = 1; i < vs.length; i++) if (vs[i] == null || vs[i] < vs[i - 1]) asc = false;
      const fem = rows.every(q => { const a = window.__xp.rec(q.name); return a && a.vx && new Set(a.vx).size === 1 && a.vx[0] === 'f'; });
      return { voc: on('.xp-vocals', 'Female'), sort: on('.xp-td-sort', 'energy'), asc, fem, n: rows.length, top: window.__xp.names(3), hash: location.hash }; })()`);
    check(r.voc && r.sort && r.asc && r.fem && r.n > 0, 'vocals and a flipped sort survive a reload from the URL', r.hash + ' → Female ' + (r.voc ? 'on' : 'OFF') + ', energy sort ' + (r.sort ? 'on' : 'OFF') + ', ' + (r.asc ? 'lowest first' : 'NOT in flipped order') + ' · ' + r.top); }
  await load('explore/p=melt-banana');
  { const r = await x("({ n: window.__xp.rows().length, top: window.__xp.names(2), active: window.__xp.active(), hash: location.hash })");
    check(r.n === 1 && /Melt/.test(r.top) && r.active.some(a => /artist/.test(a)), 'a searched artist survives a reload from the URL', r.hash + ' → ' + r.top + ' · ' + r.active.join(', ')); }
  if (chartSelHash && /as=/.test(chartSelHash)) {
    await load(chartSelHash.slice(1));
    await cdp.waitFor("document.querySelectorAll('.xp-row').length < 8", 15000);
    const r = await x("({ n: window.__xp.rows().length, top: window.__xp.names(2), notes: window.__xp.notes().join(' · ').slice(0, 80) })");
    check(r.n >= 1 && r.n < 8, 'a chart selection survives a reload from the URL', chartSelHash + ' → ' + r.n + ' row(s): ' + r.top + ' · "' + r.notes + '"');
  } else check(false, 'a chart selection is in the URL', 'after clicking a dot the hash was "' + chartSelHash + '"');
  await load('explore');

  console.log('== play the decade');
  await x("document.querySelector('.xp-play').click()"); await settle(2200);
  const p1 = await x("location.hash"); await settle(1800); const p2 = await x("location.hash");
  await x("document.querySelector('.xp-play').click()"); await settle(300);
  check(p1 !== p2 && /y=\d{4}/.test(p1), 'play the decade steps through the years', p1 + ' → ' + p2);
  await x('window.__xp.clear()'); await settle();

  if (W < 700) {
    console.log('== phone');
    const ph = await x(`(() => { const sc = (sel) => { const e = document.querySelector(sel); return e ? (e.scrollWidth > e.clientWidth + 1 ? 'scrolls' : 'fits') : 'missing'; }; const fam = document.querySelector('.xp-famgrid'); const fr = fam.getBoundingClientRect(); const cards = [...fam.children]; const svg = document.querySelector('.xp-chartwrap svg').getBoundingClientRect();
      const small = [...document.querySelectorAll('.xp .xp-chip, .xp .r-seg button, .xp-sub-row, .xp-decseg')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 24; }).length;
      return { time: sc('.xp-chiprow-time'), sort: sc('.xp-td-sort .xp-chiprow'), fam: fam.scrollWidth > fam.clientWidth + 1 ? 'scrolls sideways (' + cards.length + ' cards, ' + Math.round(cards[0].getBoundingClientRect().width) + 'px each)' : 'stacks', chart: Math.round(svg.width) + 'x' + Math.round(svg.height), small, resize: !!document.querySelector('.xp-fam-resize') && getComputedStyle(document.querySelector('.xp-fam-resize')).display !== 'none', side: document.documentElement.scrollWidth - innerWidth }; })()`);
    say('info', 'time chips ' + ph.time + ' · sort chips ' + ph.sort + ' · family cards ' + ph.fam + ' · chart ' + ph.chart + 'px · ' + ph.small + ' tap targets under 24px tall');
    { const d = await x(`(async () => { const h = document.querySelector('.xp-fam-resize'); if (!h) return null; h.scrollIntoView({ block: 'center' }); await new Promise(q => setTimeout(q, 300)); const list = document.querySelector('.xp-famgrid .r-card > div:last-child'); const before = getComputedStyle(list).maxHeight; const r = h.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
        h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', button: 0, clientX: x0, clientY: y0 })); window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', clientX: x0, clientY: y0 + 90 })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', clientX: x0, clientY: y0 + 90 })); await new Promise(q => setTimeout(q, 300));
        return { before, after: getComputedStyle(list).maxHeight, touchAction: getComputedStyle(h).touchAction }; })()`);
      check(d && d.before !== d.after && d.touchAction === 'none', 'the "drag to expand" handle answers a finger', d ? 'card list ' + d.before + ' → ' + d.after + ' after a 90px touch drag · touch-action ' + d.touchAction : 'handle not found'); }
    check(ph.side <= 1, 'no sideways page scroll', ph.side + 'px');
  }

  console.log('\n' + findings.length + ' finding(s)' + (errors.length ? ' · ' + errors.length + ' page error(s):' : ' · no page errors'));
  for (const e of errors.slice(0, 6)) console.log('  ' + String(e).slice(0, 300));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
