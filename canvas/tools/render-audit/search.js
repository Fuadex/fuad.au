// Rendered audit: the Canvas search bar — Names and Subjects.
// Usage: node search.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Same contract as map.js: ok / FINDING / info, sections on their own, exits 0. The bar is typed
// into with real input; what a mode SHOULD return is recounted in the page from the same data
// (CANVAS_SUBJECTS for what Wikidata says a picture shows, the hunt vectors for the meaning tier).
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/search';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('../../../rotation/tools/render-audit/cdp.js')(+process.env.CDP_PORT || 9333);
  const errors = [], findings = [], reqs = new Map(), sizes = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Network.requestWillBeSent') reqs.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.loadingFinished') { const u = reqs.get(m.params.requestId); if (u) sizes.push([u.split('/').pop().split('?')[0], m.params.encodedDataLength]); }
  });
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const settle = (ms = 400) => cdp.sleep(ms);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const J = (v) => JSON.stringify(v);
  const press = async (px, py) => { if (PHONE) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); } };
  const key = async (k, code, vk, text) => { await cdp.send('Input.dispatchKeyEvent', Object.assign({ type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }, text ? { text } : {})); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(140); };
  const boxOf = (sel) => x("(() => { const e = " + sel + "; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; })()");
  const focusBar = async () => { const b = await boxOf("document.querySelector('.cv-search-input')"); await press(b.x, b.y); await settle(250); };
  const type = async (q) => { await x("(() => { const i = document.querySelector('.cv-search-input'); i.focus(); i.select(); })()"); await key('Backspace', 'Backspace', 8); if (q) await cdp.send('Input.insertText', { text: q }); await settle(450); };
  const setMode = async (m) => { const b = await boxOf("[...document.querySelectorAll('.cv-search-modes button')].find(e => e.textContent.trim() === " + J(m) + ")"); if (b) { await press(b.x, b.y); await settle(450); } return b; };
  const rows = () => x("(() => { const t = (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(); return [...document.querySelectorAll('.cv-search-hit')].map(h => ({ title: t(h.querySelector('.cv-search-hit-title')), sub: t(h.querySelector('.cv-search-hit-sub')), why: !!h.querySelector('.cv-search-why') })); })()");
  const load = async () => { await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/canvas/#/portrait' }); await cdp.waitFor("!!document.querySelector('.cv-search-input')", 90000); await settle(3500); };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });
  await load();
  console.log('== Canvas search at ' + W + 'px');

  // ── A. what the bar can see ──
  await section('what the bar can see', async () => {
    const n0 = sizes.length, t0 = Date.now();
    await focusBar(); const ok = await cdp.waitFor("typeof HUNT_STATE !== 'undefined' && !!HUNT_STATE", 60000); const ms = Date.now() - t0; await settle(400);
    const got = sizes.slice(n0), mb = Math.round(got.reduce((a, s) => a + s[1], 0) / 104857.6) / 10;
    say('info', 'the first focus on the bar fetches ' + mb + ' MB in ' + got.length + ' files (' + got.sort((a, b) => b[1] - a[1]).slice(0, 2).map(s => s[0] + ' ' + Math.round(s[1] / 104857.6) / 10 + ' MB').join(', ') + '…), ready in ' + ms + ' ms on this machine' + (ok ? '' : ' — THE MEANING TIER DID NOT LOAD'));
    const c = await x(`(() => { const Wk = window.CANVAS_ARTWORKS || [], S = window.CANVAS_SUBJECTS || {}; const prose = new Set(HUNT_STATE.workIds); const subj = new Set(Object.keys(S).filter(k => ((S[k].d || []).length + (S[k].g || []).length) > 0)); let both = 0, p = 0, s = 0, none = 0; for (const w of Wk) { const a = prose.has(w.id), b = subj.has(w.id); if (a && b) both++; else if (a) p++; else if (b) s++; else none++; } return { works: Wk.length, both, p, s, none }; })()`);
    check(c.none / c.works < 0.3, 'Subjects mode can reach most of the collection', c.works + ' works: ' + (c.both + c.p) + ' have prose the meaning tier reads, ' + (c.both + c.s) + ' have Wikidata subjects — ' + c.none + ' (' + Math.round(100 * c.none / c.works) + '%) have neither, and Subjects never looks at a title, so no subject query can return them');
  });

  // ── B. Names ──
  await section('names', async () => {
    await type('monet'); await setMode('Names');
    const d = await x(`(() => { const n = (q) => SEARCH_INDEX.filter(it => fold(it.title).includes(q) || fold(it.artist).includes(q) || fold(it.musNames).includes(q)).length; const M = window.CANVAS_MUSEUMS || []; const reach = new Set(SEARCH_INDEX.flatMap(it => it.musIds)); const odd = SEARCH_INDEX.filter(it => /[łøæßđðþœ]/.test(fold(it.title + ' ' + it.artist))).length; const by = {}; for (const it of SEARCH_INDEX) { const k = it.title + ' — ' + it.artist; by[k] = (by[k] || 0) + 1; } const tw = Object.entries(by).filter(([, v]) => v > 1); return { monet: n('monet'), museums: M.length, reach: M.filter(m => reach.has(m.id)).length, tokyo: M.filter(m => m.city === 'Tokyo').length, odd, twins: tw.length, twinWorks: tw.reduce((s, [, v]) => s + v, 0), twinEx: tw.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k.slice(0, 34) + ' ×' + v) }; })()`);
    const r1 = await rows();
    const dropTxt = await x("((document.querySelector('.cv-search-drop') || {}).textContent || '')");
    check(r1.length >= d.monet || dropTxt.replace(/,/g, '').includes(String(d.monet)), 'a long list says how long it is', '"monet" matches ' + d.monet + ' works; the list shows ' + r1.length + ' rows with no count and no way to the rest');
    const probe = async (q) => { await type(q); return rows(); };
    const sz = await probe('szal'), ch = await probe('chelmonski'), fj = await probe('fjaestad');
    check(sz.length > 0 && ch.length > 0, 'a name can be typed without its special letters', '"szal" → ' + sz.length + ' rows, "chelmonski" → ' + ch.length + ', "fjaestad" → ' + fj.length + ' · ' + d.odd + ' works have ł ø æ ß or œ in a title or artist, which the fold leaves as they are (it only strips accents)');
    const vg = await probe('van gogh starry'), ml = await probe('monet water lilies');
    check(vg.length > 0 && ml.length > 0, 'two words can come from two fields', '"van gogh starry" → ' + vg.length + ' rows, "monet water lilies" → ' + ml.length + ' (the whole query has to sit inside one title, one artist or one museum name)');
    const nga = await probe('nga'); const inWord = nga.filter(r => !new RegExp('(^|[^a-z])nga', 'i').test(r.title + ' ' + r.sub)).length;
    say('info', 'matching is by substring anywhere: "nga" → ' + nga.length + ' rows, ' + inWord + ' of them only because the letters fall inside a word (' + nga.slice(0, 3).map(r => r.title.slice(0, 26)).join(' · ') + ')');
    const tk = await probe('tokyo'); const mus = tk.filter(r => /^Museum/.test(r.sub)).length;
    check(mus >= Math.min(d.tokyo, 6), 'a city finds its museums', '"tokyo" → ' + mus + ' museum rows; the data has ' + d.tokyo + ' museums in Tokyo · a museum is only offered when one of its works is among the first 20 work matches and its NAME holds the query (city is not searched) · ' + d.reach + ' of the ' + d.museums + ' museums have a work at all');
    const wl = await probe('water lilies'); const seen = {}; wl.forEach(r => { const k = r.title + '|' + r.sub; seen[k] = (seen[k] || 0) + 1; }); const same = Object.values(seen).filter(v => v > 1).reduce((a, b) => a + b, 0);
    check(same === 0, 'rows that are different works look different', '"water lilies": ' + same + ' of ' + wl.length + ' rows read exactly the same (no year, no museum) · across the collection ' + d.twinWorks + ' works share a title and artist with another (' + d.twinEx.join(' · ') + ')');
    await shot('01-names');
  });

  // ── C. Subjects ──
  await section('subjects', async () => {
    await type('sea'); await setMode('Subjects');
    // the Subjects pipeline as the bar runs it, callable for any query
    await x(`window.__subj = (q) => { const needle = fold(q); const terms = expandQuery(needle).map(fold); const out = []; if (HUNT_STATE && needle.length >= 3) { const hits = huntSearch(q, 40); if (hits && hits.length) { const byId = new Map(SEARCH_INDEX.map(it => [it.id, it])); for (const h of hits) { const it = byId.get(h.id); if (it) out.push({ id: it.id, title: it.title, via: 'hunt' }); } if (out.length) { const idSet = new Set(HUNT_STATE.workIds); let extra = 0; for (const it of SEARCH_INDEX) { if (extra >= 40) break; if (idSet.has(it.id) || !it.stok || !terms.some(t => it.stok.has(t))) continue; out.push({ id: it.id, title: it.title, via: 'subject' }); extra++; } return out; } } } for (const it of SEARCH_INDEX) { if (!it.stok || !terms.some(t => it.stok.has(t))) continue; out.push({ id: it.id, title: it.title, via: 'subject' }); if (out.length >= 60) break; } return out; }`);
    const ui = await rows(); const model = await x("__subj('sea').length");
    check(ui.length === model, 'the audit\'s copy of the pipeline returns what the bar shows', '"sea": bar ' + ui.length + ' rows, copy ' + model);
    const TERMS = ['dog', 'cat', 'horse', 'boat', 'bridge', 'snow', 'tree', 'flower', 'child', 'mountain', 'cloud', 'nude', 'portrait', 'still life', 'river', 'garden', 'bird', 'window', 'hat', 'moon'];
    const r = await x(`(() => { const prose = new Set(HUNT_STATE.workIds); let truth = 0, shown = 0, dropped = 0, capped = 0, top = 0, tN = 0, title = 0, titleMiss = 0; const worst = []; for (const t of ${J(TERMS)}) { const terms = expandQuery(fold(t)).map(fold); const T = SEARCH_INDEX.filter(it => it.stok && terms.some(q => it.stok.has(q))); const ts = new Set(T.map(i => i.id)); const R = __subj(t); const rs = new Set(R.map(q => q.id)); const f = T.filter(i => rs.has(i.id)).length; const d = T.filter(i => !rs.has(i.id) && prose.has(i.id)).length; truth += T.length; shown += f; dropped += d; capped += T.length - f - d; const p = R.slice(0, 10).filter(q => ts.has(q.id)).length; top += p; tN += Math.min(10, R.length); const inT = SEARCH_INDEX.filter(it => new RegExp('(^|[^a-z])' + t + '(s|es)?([^a-z]|$)').test(fold(it.title))); title += inT.length; const miss = inT.filter(i => !rs.has(i.id)); titleMiss += miss.length; worst.push({ t, T: T.length, f, d, p, ex: miss[0] ? miss[0].title.slice(0, 30) : '' }); } return { truth, shown, dropped, capped, top, tN, title, titleMiss, worst }; })()`);
    const w = (f) => r.worst.slice().sort(f).slice(0, 4);
    check(r.shown / r.truth > 0.9, 'a work Wikidata says shows the thing is in the list', 'over ' + TERMS.length + ' plain nouns: ' + r.truth + ' labelled works, ' + r.shown + ' listed (' + Math.round(100 * r.shown / r.truth) + '%) · ' + r.dropped + ' dropped although labelled, because they also have prose and the meaning tier ranked them out of its 40 · ' + r.capped + ' past the list\'s cap · e.g. ' + w((a, b) => b.d - a.d).map(q => q.t + ' ' + q.f + '/' + q.T).join(', '));
    check(r.top / r.tN > 0.6, 'the top of a noun\'s list is works known to show it', Math.round(100 * r.top / r.tN) + '% of the first ten rows carry the label (' + w((a, b) => a.p - b.p).map(q => q.t + ' ' + q.p + '/10').join(', ') + ') — Wikidata is incomplete, so this is a floor on precision, but the labelled works are not put first');
    check(r.titleMiss / r.title < 0.3, 'a work with the word in its title is in the list', r.titleMiss + ' of ' + r.title + ' works whose title holds the word are not listed (' + w((a, b) => (b.ex ? 1 : 0) - (a.ex ? 1 : 0)).filter(q => q.ex).map(q => q.t + ': "' + q.ex + '"').join(' · ') + ')');
    const pl = await x(`(() => { const pairs = [['dog','dogs'],['cat','cats'],['ship','ships'],['angel','angels'],['dancer','dancers'],['bridge','bridges'],['flower','flowers']]; return pairs.map(([a, b]) => { const A = __subj(a), B = __subj(b); const at = A.slice(0, 10).map(q => q.id); return { a, b, na: A.length, nb: B.length, same: B.slice(0, 10).filter(q => at.includes(q.id)).length }; }); })()`);
    const off = pl.filter(p => p.na !== p.nb || p.same < 9);
    check(off.length === 0, 'singular and plural are one question', off.map(p => p.a + ' ' + p.na + ' rows / ' + p.b + ' ' + p.nb + ' (' + p.same + ' of the first ten shared)').join(' · '));
    const junk = await x("['xyzzy plugh', 'asdf', 'pizza', 'quantum computing'].map(q => ({ q, n: (huntSearch(q, 40) || []).length, s: ((huntSearch(q, 1) || [])[0] || {}).score }))");
    check(junk.every(q => q.n === 0), 'a query nothing matches says so', junk.map(q => '"' + q.q + '" → ' + q.n + ' works (best score ' + (q.s ? q.s.toFixed(2) : '-') + ')').join(' · ') + ' — the floor is 0.18; a real match ("quiet snow at dusk") tops out at ' + (await x("huntSearch('quiet snow at dusk', 1)[0].score.toFixed(2)")));
    const cat = await x("(() => { const h = huntSearch('cat', 8) || []; return h.map(r => { const it = SEARCH_INDEX.find(i => i.id === r.id); return { t: it ? it.title.slice(0, 28) : r.id, s: r.score.toFixed(2), cat: !!(it && it.stok && it.stok.has('cat')) }; }); })()");
    check(cat.slice(0, 5).every(c => c.cat), 'a short noun is not matched by sound', '"cat": ' + cat.slice(0, 6).map(c => c.t + ' ' + c.s + (c.cat ? '' : ' (no cat on record)')).join(' · '));
    await type('sea'); const sea = await rows();
    check(sea.length > 0 && sea.slice(0, 10).every(q => q.why), 'a row says why it is there', 'for "sea" ' + sea.slice(0, 40).filter(q => q.why).length + ' of the first 40 rows (the meaning tier) carry a reason, ' + sea.slice(40).filter(q => q.why).length + ' of the ' + Math.max(0, sea.length - 40) + ' after them (the Wikidata tier) do');
    await type('se'); const emp = await x("((document.querySelector('.cv-search-empty') || {}).textContent || '').replace(/ +/g, ' ').trim()");
    check(!/not times of day, weather or mood/.test(emp), 'the empty message describes the search as it is', '"' + emp.slice(0, 150) + '" — since 2026-08-26 the meaning tier does answer times of day, weather and mood ("morning" returns ' + (await x("__subj('morning').length")) + ' works)');
    await type('quiet snow at dusk'); await shot('02-subjects');
  });

  // ── D. using it ──
  await section('using the bar', async () => {
    await load(); await focusBar(); await type('water lilies'); await setMode('Names'); await type('water lilies');
    const n0 = (await rows()).length;
    if (!PHONE) { await key('ArrowDown', 'ArrowDown', 40); await key('Enter', 'Enter', 13, String.fromCharCode(13)); } else { const b = await boxOf("document.querySelectorAll('.cv-search-hit')[1]"); await press(b.x, b.y); }
    await settle(1500); const went = await x('location.hash');
    check(n0 > 0 && went.startsWith('#/work/'), 'a row opens its work', n0 + ' rows → ' + went);
    await x('history.back()'); await settle(1500);
    const back = await x("({ q: document.querySelector('.cv-search-input').value, rows: document.querySelectorAll('.cv-search-hit').length })");
    check(back.q === 'water lilies' && back.rows > 0, 'Back from a work returns to the list it was picked from', 'the bar reads "' + back.q + '" with ' + back.rows + ' rows — the query is cleared on every pick, so the next of the ' + n0 + ' needs typing again');
    await cdp.send('Input.insertText', { text: 'sea' }); await settle(600);
    const again = await x("({ q: document.querySelector('.cv-search-input').value, focused: document.activeElement === document.querySelector('.cv-search-input'), rows: document.querySelectorAll('.cv-search-hit').length, drop: !!document.querySelector('.cv-search-drop') })");
    check(again.drop && again.rows > 0, 'typing again after a pick shows results', 'the bar still has focus (' + again.focused + ') and reads "' + again.q + '", and the list is ' + (again.drop ? 'open with ' + again.rows + ' rows' : 'not shown — it reopens only on a new focus, and the bar never lost it'));
    await focusBar(); await type('monet');
    const sizesB = await x("[...document.querySelectorAll('.cv-search-modes button')].map(b => Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height))");
    if (PHONE) check(sizesB.every(s => +s.split('x')[1] >= 24), 'the mode buttons are big enough to tap', sizesB.join(' · ')); else say('info', 'mode buttons ' + sizesB.join(' · ') + ' · the mode is remembered while the page lives and is named only by the placeholder');
  });

  console.log('\n' + findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + [...new Set(errors)].slice(0, 3).join(' | ').slice(0, 300) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(0); });
