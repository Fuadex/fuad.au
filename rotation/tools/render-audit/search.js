// Rendered audit: the search overlay — Names, and above all Themes (search by what a song is about).
// Usage: node search.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Same contract as the other audits: ok / FINDING / info, sections on their own, exits 0.
// Themes is judged against the library's own yardsticks rather than by eye: the theme a read was
// filed under (ROTATION_ABOUT_INDEX.th), whether a read is a Fable read (.fv), and plays. A word
// that IS a theme ("grief") should mostly return songs filed under that theme, including the ones
// played most. Since the 2026-12-16 rework the theme-word section measures the SHIPPED ranking —
// the rows the overlay shows (semThemeRank via the overlay, data-key on each row) — and
// `rankings` keeps the on-the-vectors simulation (__rank) only as the comparison it was weighed on.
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
  // rows as the overlay SHOWS them, once its semantic tier has answered this very query
  // (.se-results carries data-tier / data-q / data-best; rows carry the read's key in data-key)
  const themeRows = async (q) => { await type(q); await cdp.waitFor("(() => { const r = document.querySelector('.se-results'); return !!r && r.dataset.tier === 'semantic' && document.querySelector('.se-bar input').value === " + J(q) + " && !document.querySelector('.se-loading'); })()", 15000); await settle(350);
    return x("(() => { const t = (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(); const R = document.querySelector('.se-results'); const rows = [...document.querySelectorAll('.se-themerow')].map(r => ({ name: t(r.querySelector('.se-name')), plays: +t(r.querySelector('.se-plays')).replace(/[^0-9]/g, ''), themes: r.querySelectorAll('.se-theme').length, key: r.dataset.key })); rows.best = R ? R.dataset.best : ''; rows.head = t(document.querySelector('.se-group')); rows.tier = R ? R.dataset.tier : ''; return { rows, best: rows.best, head: rows.head, tier: rows.tier }; })()").then(o => Object.assign(o.rows, { best: o.best, head: o.head, tier: o.tier })); };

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
  // the yardsticks for rows the overlay SHOWED: filed under the theme? a Fable read? one of the
  // theme's 40 most-played songs? (keys are the reads' own keys, from the rows' data-key)
  await x(`window.__judge = (keys, bucket) => { const R = window.ROTATION, IDX = window.ROTATION_ABOUT_INDEX, M = window.ROTATION_MEDIA; if (!window.__pl) { const map = {}; for (const t of M.tracks) { const k = R.slug(M.artists[t[1]]) + '~' + R.slug(t[0]); if (!(k in map) || t[2] > map[k].p) map[k] = { p: t[2], n: t[0] + ' — ' + M.artists[t[1]] }; } window.__pl = map; }
    const PL = window.__pl, idOf = new Map(IDX.keys.map((k, i) => [k, i])), fv = new Set(semPostings(IDX.fv)), B = new Set(semPostings(IDX.th[bucket] || ''));
    const T = new Set([...B].map(i => IDX.keys[i]).filter(k => PL[k] && SEM.row.has(k)).sort((a, b) => PL[b].p - PL[a].p).slice(0, 40));
    return { bSize: B.size, rows: keys.map(k => { const id = idOf.get(k); return { f: fv.has(id), b: B.has(id), t: T.has(k) }; }) }; }`);
  let sims = [], shipped = [];
  const avgS = (f) => Math.round(shipped.reduce((s, r) => s + f(r), 0) / shipped.length * 10) / 10;
  await section('a word that is a theme (the shipped ranking, rows as the overlay shows them)', async () => {
    for (const [q, b] of PAIRS) {
      const rows = await themeRows(q), j = await x('__judge(' + J(rows.map(r => r.key)) + ', ' + J(b) + ')'), pls = rows.map(r => r.plays).sort((a, c) => a - c);
      shipped.push({ q, b, n: rows.length, bSize: j.bSize, inTheme: j.rows.filter(r => r.b).length, ofTop: j.rows.filter(r => r.t).length, fable: j.rows.filter(r => r.f).length, med: pls.length ? pls[Math.min(20, pls.length - 1)] : 0, head: rows.head, lead: rows.slice(0, 3).map(r => r.name.slice(0, 30) + ' (' + r.plays + ')') });
    }
    const S = shipped;
    check(avgS(r => r.inTheme) >= 30, 'the word returns songs filed under that theme', 'of 40 rows, on average ' + avgS(r => r.inTheme) + ' are in the theme · ' + S.map(r => r.q + ' ' + r.inTheme + '/' + r.n + ' (theme holds ' + r.bSize + ')').join(' · '));
    check(avgS(r => r.ofTop) >= 4, 'the theme\'s most-played songs come up under its word', 'of the 40 most-played songs in the theme, on average ' + avgS(r => r.ofTop) + ' are in the word\'s 40 · ' + S.map(r => r.q + ' ' + r.ofTop).join(' · '));
    check(avgS(r => r.fable) >= 28, 'Fable reads hold their share of the list', 'of 40 rows on average ' + avgS(r => r.fable) + ' are Fable reads (' + S.map(r => r.q + ' ' + r.fable).join(' · ') + ')');
    check(avgS(r => r.med) >= 15, 'the list leans toward songs that were played', 'median plays of the rows: ' + S.map(r => r.q + ' ' + r.med).join(' · ') + ' · average ' + avgS(r => r.med) + ' · leads: ' + S.slice(0, 2).map(r => r.q + ' → ' + r.lead.join(' | ')).join(' · '));
    const named = S.filter(r => (r.head || '').indexOf('filed under ' + r.b) >= 0);
    check(named.length === S.length, 'the header names the theme the word names', named.length + ' of ' + S.length + ' headers say "filed under <theme>" · e.g. "' + (S[0].head || '') + '"');
  });

  // ── D. what three re-rankings would do, on the same vectors ──
  // (__rank is a SIMULATION on the raw vectors — cosine only, no gate, no dedupe — kept as the
  // comparison the 2026-12-16 rework was weighed on; the shipped line is the overlay's own rows)
  await section('rankings tried on the same vectors (simulation, for comparison)', async () => {
    for (const [q, b] of PAIRS) sims.push(Object.assign({ q, b }, await xa('__rank(' + J(q) + ', ' + J(b) + ')')));
    if (!sims.length) return say('info', 'no measurements to compare');
    const avg = (name, f) => Math.round(sims.reduce((s, r) => s + f(r.v[name]), 0) / sims.length * 10) / 10;
    say('info', 'a Fable read scores lower against every word: mean cosine ' + (Math.round(sims.reduce((s, r) => s + r.mf, 0) / sims.length * 100) / 100).toFixed(2) + ' against ' + (Math.round(sims.reduce((s, r) => s + r.mo, 0) / sims.length * 100) / 100).toFixed(2) + ' for the other reads · cosine ≥ 0.25 is passed by ' + Math.round(100 * sims.reduce((s, r) => s + r.above / r.n, 0) / sims.length) + '% of the library');
    if (shipped.length) say('info', 'SHIPPED (the overlay\'s rows): in the theme ' + avgS(r => r.inTheme) + '/40 · of its 40 most played ' + avgS(r => r.ofTop) + ' · Fable ' + avgS(r => r.fable) + '/40 · median plays ' + avgS(r => r.med) + ' · rows ' + avgS(r => r.n));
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
    const a = await top('loneliness'), tyR = await themeRows('lonliness'), ty = tyR.map(r => r.name), plq = await top('samotność');
    const ov = (p, q) => p.filter(n => q.includes(n)).length;
    check(ov(a, ty) >= 25, 'a typo still finds the subject', '"lonliness" shares ' + ov(a, ty) + ' of 40 rows with "loneliness" · header "' + tyR.head + '" · leads: ' + ty.slice(0, 3).join(' | '));
    check(ov(a, plq) >= 10, 'a word in Polish finds the subject', '"samotność" shares ' + ov(a, plq) + ' of 40 rows with "loneliness" · leads: ' + plq.slice(0, 3).join(' | ') + ' — the query model is English-only and the reads are in English');
    const junk = []; for (const q of ['xyzzy plugh', 'asdf', 'pizza recipe']) { const r = await themeRows(q); const empty = await x("(() => { const e = document.querySelector('.se-empty'); return e ? e.textContent.trim() : ''; })()"); junk.push({ s: q + ' → ' + r.length + ' (best cosine ' + r.best + ')', n: r.length, empty }); }
    check(junk.every(j => j.n === 0 && j.empty), 'a query nothing matches says so', junk.map(j => j.s).join(' · ') + ' · it reads: "' + (junk[0].empty || '') + '"');
    const BATTERY = ['grief', 'escape', 'addiction', 'war', 'heartbreak', 'faith', 'suicide', 'anger', 'money', 'family', 'identity', 'vampires', 'being a father', 'driving at night', 'loneliness in a big city'];
    const bat = []; for (const q of BATTERY) { const r = await themeRows(q); bat.push({ q, n: r.length, best: r.best }); }
    check(bat.every(b => b.n >= 10), 'every real query in the battery still returns a list', bat.map(b => b.q + ' ' + b.n + ' (' + b.best + ')').join(' · '));
    for (const q of ['grief', 'losing a parent', 'driving at night', 'vampires']) { const r = await themeRows(q); say('info', '"' + q + '" (' + r.length + ' rows; ' + r.head.replace(/^Songs about “[^”]*” · \d+ ?/, '') + '): ' + r.slice(0, 8).map((w, i) => (i + 1) + '. ' + w.name.slice(0, 44) + ' (' + w.plays + ')').join(' · ')); }
    const dup = []; for (const q of ['escape', 'revenge', 'vampires']) { const names = await top(q); const base = (n) => n.split(' — ')[0].toLowerCase().replace(/\(.*?\)|\[.*?\]| - .*$/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + '|' + (n.split(' — ')[1] || '').toLowerCase(); const seen = {}; names.forEach(n => { const k = base(n); (seen[k] = seen[k] || []).push(n); }); for (const k in seen) if (seen[k].length > 1) dup.push(seen[k].map(n => n.split(' — ')[0]).join(' / ').slice(0, 70)); }
    check(dup.length === 0, 'one song takes one row', dup.length + ' songs appear under two or three versions in the lists for escape, revenge and vampires (' + dup.slice(0, 3).join(' · ') + ')');
    const r = await themeRows('grief'); await shot('01-themes-grief');
    say('info', '"grief" as shown: ' + r.length + ' rows, ' + r.filter(q => q.themes).length + ' with theme chips, ' + r.filter(q => q.plays >= 50).length + ' with fifty plays or more · the Fable / All switch opens on All');
    await x("[...document.querySelectorAll('.se-seg button')].find(b => b.textContent.trim() === 'Fable').click()"); await settle(500);
    const f = await themeRows('grief'); say('info', 'with the switch on Fable: ' + f.filter(q => q.themes).length + ' of ' + f.length + ' rows carry theme chips, ' + f.filter(q => q.plays >= 50).length + ' have fifty plays or more · leads: ' + f.slice(0, 3).map(q => q.name.slice(0, 32) + ' (' + q.plays + ')').join(' | '));
    await shot('02-themes-grief-fable');
  });

  // ── F. the keyboard in Themes (last: Enter leaves the overlay) ──
  await section('keyboard in themes', async () => {
    await themeRows('grief');
    const hint = await x("(() => { const b = document.querySelector('.se-named'); if (!b) return null; const t = b.textContent.trim(); b.click(); return t; })()"); await settle(600);
    const picked = await x("document.querySelector('.se-sel').value");
    check(hint && picked === 'death & grief', 'the "filed under" hint sets the theme picker', '"' + hint + '" → the picker reads "' + picked + '"');
    await x("(() => { const s = document.querySelector('.se-sel'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ''); s.dispatchEvent(new Event('change', { bubbles: true })); })()"); await settle(400);
    const rows = await themeRows('escape'), h0 = await x('location.hash');
    await key('ArrowDown', 'ArrowDown', 40); await key('ArrowDown', 'ArrowDown', 40); await settle(300);
    const curN = await x("(() => { const c = document.querySelector('.se-themerow[data-cur=\"true\"]'); return c ? +c.dataset.nav : -1; })()");
    await shot('03-themes-keyboard');
    const want = rows[1] ? rows[1].name : '';
    await key('Enter', 'Enter', 13, String.fromCharCode(13)); await settle(900);
    const h1 = await x('location.hash');
    check(curN === 1 && h1 !== h0, 'a result can be chosen from the keyboard in Themes', 'two ↓ select row ' + (curN + 1) + ' (' + want.slice(0, 40) + '); Enter: ' + (h1 !== h0 ? 'opened ' + h1 : 'nothing'));
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
