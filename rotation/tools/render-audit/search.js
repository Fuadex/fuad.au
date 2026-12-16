// Rendered audit: the search overlay — Names, and above all Themes (search by what a song is about).
// Usage: node search.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Same contract as the other audits: ok / FINDING / info, sections on their own, exits 0.
// Themes is judged against the library's own yardsticks rather than by eye: the theme a read was
// filed under (ROTATION_ABOUT_INDEX.th), whether a read is a Fable read (.fv), and plays. A word
// that IS a theme ("grief") should mostly return songs filed under that theme, including the ones
// played most; the measurements say how far the ranking is from that, and `rankings` tries three
// re-rankings on the same vectors so a change can be weighed before it is written.
// Needs the network: the query model (~22 MB) comes from huggingface.co, the runtime from cdnjs.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/search';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [], reqs = new Map(), sizes = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Network.requestWillBeSent') reqs.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.loadingFinished') { const u = reqs.get(m.params.requestId); if (u) sizes.push([u.split('/').pop().split('?')[0].slice(0, 28), m.params.encodedDataLength]); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const xa = async (js) => { const r = await cdp.send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text); return r.result.value; };
  const settle = (ms = 400) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const J = (v) => JSON.stringify(v);
  const key = async (k, code, vk, text) => { await cdp.send('Input.dispatchKeyEvent', Object.assign({ type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }, text ? { text } : {})); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(140); };
  const type = async (q) => { await x("(() => { const i = document.querySelector('.se-bar input'); i.focus(); i.select(); })()"); await key('Backspace', 'Backspace', 8); if (q) await cdp.send('Input.insertText', { text: q }); };
  const mode = (m) => x("[...document.querySelectorAll('.se-modes button')].find(b => b.textContent.trim() === " + J(m) + ").click()");
  const themeRows = async (q) => { await type(q); await cdp.waitFor("(!!document.querySelector('.se-tier') || !!document.querySelector('.se-empty')) && !document.querySelector('.se-loading')", 9000); await settle(350);
    return x("(() => { const t = (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(); return [...document.querySelectorAll('.se-themerow')].map(r => ({ name: t(r.querySelector('.se-name')), plays: +t(r.querySelector('.se-plays')).replace(/[^0-9]/g, ''), themes: r.querySelectorAll('.se-theme').length })); })()"); };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/' });
  await cdp.waitFor("!!window.ROTATION && !!window.ROTATION._restLoaded && !!document.querySelector('.r-app')", 120000); await settle(3000);
  console.log('== Rotation search at ' + W + 'px');

  // ── A. Names ──
  await section('names', async () => {
    await key('/', 'Slash', 191, '/'); const open = await cdp.waitFor("!!document.querySelector('.se-bar input')", 8000);
    check(open, '"/" opens the search', open ? 'the overlay is up' : 'nothing opened');
    await cdp.waitFor("!!window.ROTATION_SEARCH", 30000);
    await type('nine inch'); await settle(900);
    const n = await x("document.querySelectorAll('.se-row').length"); const h0 = await x('location.hash');
    await key('ArrowDown', 'ArrowDown', 40); await key('Enter', 'Enter', 13, String.fromCharCode(13)); await settle(900);
    const h1 = await x('location.hash'), still = await x("!!document.querySelector('.se-bar input')");
    check(h1 !== h0, 'a result can be chosen from the keyboard', '"nine inch" → ' + n + ' rows; ↓ then Enter: ' + (h1 !== h0 ? 'opened ' + h1 : 'nothing — the overlay ' + (still ? 'is still open' : 'closed') + ', the rows answer only to a click'));
    if (!still) { await key('/', 'Slash', 191, '/'); await cdp.waitFor("!!document.querySelector('.se-bar input')", 8000); }
  });

  // ── B. entering Themes ──
  await section('entering themes', async () => {
    const n0 = sizes.length, t0 = Date.now(); await mode('Themes');
    await cdp.waitFor("typeof SEM !== 'undefined' && (SEM.status === 'ready' || SEM.status === 'off')", 180000);
    const st = await x('SEM.status'), ms = Date.now() - t0; await cdp.waitFor("!!window.ROTATION_ABOUT_INDEX && !!window.ROTATION_MEDIA", 60000); await settle(800);
    const got = sizes.slice(n0), mb = Math.round(got.reduce((a, s) => a + s[1], 0) / 104857.6) / 10;
    check(st === 'ready', 'the meaning layer loads', 'status "' + st + '" after ' + ms + ' ms · ' + mb + ' MB on first entry (' + got.sort((a, b) => b[1] - a[1]).slice(0, 4).map(s => s[0] + ' ' + Math.round(s[1] / 104857.6) / 10).join(' · ') + ' MB)');
    const c = await x("(() => { const I = window.ROTATION_ABOUT_INDEX; const th = Object.keys(I.th).map(k => semPostings(I.th[k]).length); return { n: I.keys.length, vec: SEM.keys.length, fable: semPostings(I.fv).length, themes: th.length, big: th.filter(v => v >= 20).length, opts: document.querySelector('.se-sel').options.length - 1 }; })()");
    say('info', c.n + ' reads are searchable (' + c.vec + ' vectors), ' + c.fable + ' of them Fable reads (' + Math.round(100 * c.fable / c.n) + '%) · the index files ' + c.themes + ' themes, ' + c.big + ' with twenty songs or more; the picker offers ' + c.opts);
  });

  // ── C. a word that is a theme ──
  const PAIRS = [['grief', 'death & grief'], ['escape', 'freedom & escape'], ['addiction', 'addiction & self-destruction'], ['war', 'war & battle'], ['heartbreak', 'heartbreak & loss'], ['faith', 'faith & the occult'], ['suicide', 'suicide'], ['anger', 'anger & defiance']];
  await x(`window.__rank = async (q, bucket) => { const R = window.ROTATION, IDX = window.ROTATION_ABOUT_INDEX, M = window.ROTATION_MEDIA; if (!window.__pl) { const map = {}; for (const t of M.tracks) { const k = R.slug(M.artists[t[1]]) + '~' + R.slug(t[0]); if (!(k in map) || t[2] > map[k].p) map[k] = { p: t[2], n: t[0] + ' — ' + M.artists[t[1]] }; } window.__pl = map; }
    const PL = window.__pl, n = SEM.keys.length, idOf = new Map(IDX.keys.map((k, i) => [k, i])), fv = new Set(semPostings(IDX.fv)), B = bucket && IDX.th[bucket] ? new Set(semPostings(IDX.th[bucket])) : new Set();
    const qv = await semEmbed(q); const rows = []; for (let r = 0; r < n; r++) { const k = SEM.keys[r], pl = PL[k]; if (!pl) continue; const id = idOf.get(k); rows.push({ k, c: semCos(r, qv), f: fv.has(id), b: B.has(id), p: pl.p, n: pl.n }); }
    const stat = (l) => { const m = l.reduce((s, r) => s + r.c, 0) / l.length; return [m, Math.sqrt(l.reduce((s, r) => s + (r.c - m) * (r.c - m), 0) / l.length)]; };
    const [mf, sf] = stat(rows.filter(r => r.f)), [mo, so] = stat(rows.filter(r => !r.f));
    for (const r of rows) { r.z = r.f ? (r.c - mf) / sf : (r.c - mo) / so; r.lp = Math.log10(1 + r.p); }
    const bSet = new Set(rows.filter(r => r.b).sort((a, b) => b.p - a.p).slice(0, 40).map(r => r.k));
    const V = { now: (r) => r.c, calibrated: (r) => r.z, plays: (r) => r.z + 0.6 * r.lp, theme: (r) => r.z + 0.6 * r.lp + (r.b ? 1 : 0) }; const out = { mf, mo, n: rows.length, fShare: rows.filter(r => r.f).length / rows.length, above: rows.filter(r => r.c >= 0.25).length, bSize: B.size, v: {} };
    for (const name in V) { const top = rows.slice().sort((a, b) => V[name](b) - V[name](a)).slice(0, 40); const pls = top.map(r => r.p).sort((a, b) => a - b); out.v[name] = { fable: top.filter(r => r.f).length, inTheme: top.filter(r => r.b).length, ofTop: top.filter(r => bSet.has(r.k)).length, med: pls[20], cos: top.reduce((s, r) => s + r.c, 0) / 40, lead: top.slice(0, 3).map(r => r.n.slice(0, 30) + ' (' + r.p + ')') }; }
    return out; }`);
  let sims = [];
  await section('a word that is a theme', async () => {
    for (const [q, b] of PAIRS) sims.push(Object.assign({ q, b }, await xa('__rank(' + J(q) + ', ' + J(b) + ')')));
    const avg = (f) => Math.round(sims.reduce((s, r) => s + f(r), 0) / sims.length * 10) / 10;
    const share = Math.round(100 * sims[0].fShare);
    check(avg(r => r.v.now.inTheme) >= 20, 'the word returns songs filed under that theme', 'of 40 rows, on average ' + avg(r => r.v.now.inTheme) + ' are in the theme · ' + sims.map(r => r.q + ' ' + r.v.now.inTheme + '/40 (theme holds ' + r.bSize + ')').join(' · '));
    check(avg(r => r.v.now.ofTop) >= 8, 'the theme\'s most-played songs come up under its word', 'of the 40 most-played songs in the theme, on average ' + avg(r => r.v.now.ofTop) + ' are in the word\'s 40 · ' + sims.map(r => r.q + ' ' + r.v.now.ofTop).join(' · ') + ' — the 2026-11-26 rework set out from "escape: 36 of the theme\'s top 40 never surfaced"');
    check(avg(r => r.v.now.fable) >= 0.6 * share * 0.4, 'Fable reads hold their share of the list', share + '% of the reads are Fable reads; of 40 rows on average ' + avg(r => r.v.now.fable) + ' are (' + sims.map(r => r.q + ' ' + r.v.now.fable).join(' · ') + ') · a Fable read scores lower against every word: mean cosine ' + (avg(r => r.mf * 100) / 100).toFixed(2) + ' against ' + (avg(r => r.mo * 100) / 100).toFixed(2) + ' for the short machine blurbs — the long read is one vector, and length dilutes it');
    check(avg(r => r.v.now.med) >= 15, 'the list leans toward songs that were played', 'median plays of the 40 rows: ' + sims.map(r => r.q + ' ' + r.v.now.med).join(' · ') + ' · plays only break exact ties, so the order is cosine alone · leads: ' + sims.slice(0, 2).map(r => r.q + ' → ' + r.v.now.lead.join(' | ')).join(' · '));
    check(avg(r => r.above / r.n) < 0.1, 'the floor separates a match from the rest', 'cosine ≥ 0.25 is passed by ' + sims.map(r => r.q + ' ' + r.above).join(' · ') + ' of ' + sims[0].n + ' reads — on average ' + Math.round(avg(r => 100 * r.above / r.n)) + '% of the library');
  });

  // ── D. what three re-rankings would do, on the same vectors ──
  await section('rankings tried on the same vectors', async () => {
    if (!sims.length) return say('info', 'no measurements to compare');
    const avg = (name, f) => Math.round(sims.reduce((s, r) => s + f(r.v[name]), 0) / sims.length * 10) / 10;
    const line = (name, label) => label + ': in the theme ' + avg(name, v => v.inTheme) + '/40 · of its 40 most played ' + avg(name, v => v.ofTop) + ' · Fable ' + avg(name, v => v.fable) + '/40 · median plays ' + avg(name, v => v.med) + ' · mean cosine ' + (avg(name, v => v.cos * 100) / 100).toFixed(2);
    say('info', line('now', 'as it ranks now'));
    say('info', line('calibrated', 'each source scored against its own mean and spread'));
    say('info', line('plays', 'that, plus 0.6 × log10(1 + plays)'));
    say('info', line('theme', 'that, plus one step for songs filed under a theme the word names'));
    const g = sims.find(r => r.q === 'grief'); if (g) say('info', '"grief" leads — now: ' + g.v.now.lead.join(' | ') + ' · with all three: ' + g.v.theme.lead.join(' | '));
  });

  // ── E. free text, other languages, typos, nonsense, variants ──
  await section('free text', async () => {
    const top = async (q) => (await themeRows(q)).map(r => r.name);
    const a = await top('loneliness'), ty = await top('lonliness'), plq = await top('samotność');
    const ov = (p, q) => p.filter(n => q.includes(n)).length;
    check(ov(a, ty) >= 15, 'a typo still finds the subject', '"lonliness" shares ' + ov(a, ty) + ' of 40 rows with "loneliness" · leads: ' + ty.slice(0, 3).join(' | '));
    check(ov(a, plq) >= 10, 'a word in Polish finds the subject', '"samotność" shares ' + ov(a, plq) + ' of 40 rows with "loneliness" · leads: ' + plq.slice(0, 3).join(' | ') + ' — the query model is English-only and the reads are in English');
    const junk = []; for (const q of ['xyzzy plugh', 'asdf', 'pizza recipe']) junk.push(q + ' → ' + (await themeRows(q)).length);
    check(junk.every(s => / 0$/.test(s)), 'a query nothing matches says so', junk.join(' · ') + ' rows, each headed "Songs about …"');
    const dup = []; for (const q of ['escape', 'revenge', 'vampires']) { const names = await top(q); const base = (n) => n.split(' — ')[0].toLowerCase().replace(/\(.*?\)|\[.*?\]| - .*$/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + '|' + (n.split(' — ')[1] || '').toLowerCase(); const seen = {}; names.forEach(n => { const k = base(n); (seen[k] = seen[k] || []).push(n); }); for (const k in seen) if (seen[k].length > 1) dup.push(seen[k].map(n => n.split(' — ')[0]).join(' / ').slice(0, 70)); }
    check(dup.length === 0, 'one song takes one row', dup.length + ' songs appear under two or three versions in the lists for escape, revenge and vampires (' + dup.slice(0, 3).join(' · ') + ')');
    const r = await themeRows('grief'); await shot('01-themes-grief');
    say('info', '"grief" as shown: ' + r.length + ' rows, ' + r.filter(q => q.themes).length + ' with theme chips, ' + r.filter(q => q.plays >= 50).length + ' with fifty plays or more · the Fable / All switch opens on All');
    await x("[...document.querySelectorAll('.se-seg button')].find(b => b.textContent.trim() === 'Fable').click()"); await settle(500);
    const f = await themeRows('grief'); say('info', 'with the switch on Fable: ' + f.filter(q => q.themes).length + ' of ' + f.length + ' rows carry theme chips, ' + f.filter(q => q.plays >= 50).length + ' have fifty plays or more · leads: ' + f.slice(0, 3).map(q => q.name.slice(0, 32) + ' (' + q.plays + ')').join(' | '));
    await shot('02-themes-grief-fable');
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
