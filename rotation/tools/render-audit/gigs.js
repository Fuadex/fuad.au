// Rendered audit: the Gigs page (route #gigs), section by section.
// Usage: node gigs.js <width> <height> <outDir>        (CDP_PORT=9334 … for a second browser)
// Same contract as explore.js / records.js / overview.js: press each control, then ask whether the
// page did what the control says and whether what it shows agrees with the data — window.ROTATION.GIGS
// (attended shows) and window.ROTATION_TOUR (upcoming dates), read in the page. ok / FINDING / info;
// it reports and exits 0. Sections run on their own; a page load that does not arrive is retried.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/gigs';
  const PHONE = W < 700;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(+process.env.CDP_PORT || 9333);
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
  const key = async (k, code, vk) => { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await cdp.sleep(140); };
  const tap = async (px, py) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] }); await cdp.sleep(70); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const section = async (name, fn) => { console.log('== ' + name); try { await fn(); } catch (e) { say('FINDING', 'the audit could not finish this section: ' + String(e.message).slice(0, 220)); } };
  const mb = (n) => (Math.round((n || 0) / 104857.6) / 10) + ' MB';
  const J = (v) => JSON.stringify(v);

  const BOOT = `(() => { const R = window.ROTATION; const gv = window.__gv = {
    t: (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim(),
    num: (s) => { const m = String(s).replace(/,/g, '').match(/-?[0-9]+([.][0-9]+)?/); return m ? +m[0] : NaN; },
    sec: (label) => [...document.querySelectorAll('.gv-sec')].find(s => gv.t(s.querySelector('.gv-label')).toLowerCase().startsWith(label.toLowerCase())) || null,
    tour: () => gv.sec('On tour'),
    seg: (label, root) => { const e = [...(root || document).querySelectorAll('button')].find(q => gv.t(q).toLowerCase() === label.toLowerCase()); if (e) e.click(); return !!e; },
    // the tour list as drawn: one entry per artist row, with its visible dates
    rows: () => [...document.querySelectorAll('.gv-tour-row')].map(r => ({ name: gv.t(r.querySelector('.gv-tile-nametext') || r.querySelector('.gv-tile-name')), plays: gv.num(gv.t(r.querySelector('.gv-tile-sub'))), mic: !!r.querySelector('.gv-seen-mic'), dates: [...r.querySelectorAll('.gv-tour-ev a')].map(a => ({ d: gv.t(a.querySelector('.gv-tour-d')), until: gv.t(a.querySelector('.gv-tour-until')), w: gv.t(a.querySelector('.gv-tour-w')), href: a.getAttribute('href') || '', target: a.target, rel: a.rel })), more: gv.t(r.querySelector('.gv-tour-more, [class*=more]')) })),
    T: () => window.ROTATION_TOUR, G: () => R.GIGS,
    art: (name) => (window.ROTATION_TOUR.artists || []).find(a => a.name === name) || null,
    today: () => { const n = new Date(); return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); },
    seen: () => new Set(R.GIGS.gigs.map(g => g.artistId)),
    headline: () => gv.t(gv.tour().querySelector('.gv-title')),
    rect: (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), t: Math.round(b.top) }; },
    setInput: (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, String(v)); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); },
  }; })()`;
  const load = async (hash) => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#' + (hash || 'gigs') });
      const ok = await cdp.waitFor("document.querySelectorAll('.gv-gig').length > 20 && document.querySelectorAll('.gv-tour-row').length > 5 && !!window.ROTATION_TOUR", attempt === 1 ? 60000 : 90000);
      if (ok) { await settle(3000); await x(BOOT); if (attempt > 1) say('info', '(a page load had to be retried — attempt ' + attempt + ')'); return true; }
    }
    say('info', '(the page did not load after three attempts)'); return false;
  };

  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Performance.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: PHONE });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: PHONE });

  // ── A. opening ──
  const t0 = Date.now(); await load(); const tLoad = Date.now() - t0;
  console.log('== Gigs at ' + W + 'px');
  { const lazy = [...files.entries()].filter(([f]) => !/^music-(core|rest)|^rotation-|tweaks|lib-|live-data|react/.test(f)).sort((a, b) => b[1] - a[1]);
    say('info', 'page up ' + tLoad + ' ms after navigation · document ' + (await x('document.documentElement.scrollHeight')) + 'px tall, ' + (await x("document.querySelectorAll('*').length")) + ' nodes · lazy files on open: ' + lazy.slice(0, 6).map(([f, n]) => f + ' ' + mb(n)).join(' · '));
    await shot('01-open'); }

  // ── B. the head: what was attended ──
  await section('attended: the head', async () => {
    const h = await x(`(() => { const G = __gv.G(), g = G.gigs; const lead = __gv.t(document.querySelector('.gv-lead')).replace(/,/g, ''); const stats = [...document.querySelectorAll('.gv-hero .gv-stat')].map(s => __gv.t(s.querySelector('.gv-stat-n')).replace(/,/g, '') + ' ' + __gv.t(s.querySelector('.gv-stat-l')));
      const nights = new Set(g.map(q => q.date)).size, arts = new Set(g.map(q => q.artistId)).size, cities = new Set(g.map(q => q.city + '|' + q.countryCode)).size, countries = new Set(g.map(q => q.countryCode)).size;
      const songs = g.reduce((s, q) => s + (q.songCount || 0), 0), withSet = g.filter(q => q.songCount > 0).length, inLib = new Set(g.filter(q => q.inLibrary).map(q => q.artistId)).size;
      const multi = [...new Set(g.map(q => q.date))].filter(d => g.filter(q => q.date === d).length > 1).length;
      const byYear = {}; for (const q of g) byYear[q.year] = (byYear[q.year] || 0) + 1;
      return { lead, stats, n: g.length, total: G.total, nights, multi, arts, cities, countries, songs, withSet, inLib, first: g.map(q => q.date).sort()[0], last: g.map(q => q.date).sort().pop(), byYear, cap: __gv.t(document.querySelector('.gv-crowd-cap')), foot: __gv.t(document.querySelector('.gv-foot')), fetched: G.fetched }; })()`);
    check(h.lead.includes(h.nights + ' nights out') && h.lead.includes(h.n + ' sets') && h.lead.includes(h.arts + ' artists') && h.lead.includes(h.cities + ' cities') && h.lead.includes(h.countries + ' countries') && h.lead.includes(h.songs + ' songs') && h.lead.includes(String(h.inLib)), 'the opening sentence is the data, recounted', '"' + h.lead.slice(0, 170) + '" · recount: ' + h.nights + ' nights, ' + h.n + ' sets, ' + h.arts + ' artists, ' + h.cities + ' cities, ' + h.countries + ' countries, ' + h.songs + ' songs, ' + h.inLib + ' in the library');
    check(!/shows/.test(h.lead) && h.stats.some(s => s.startsWith(h.nights + ' night')) && h.stats.some(s => s.startsWith(h.n + ' set')), 'nights out and sets are counted apart', h.nights + ' nights, ' + h.n + ' sets by individual acts (' + h.multi + ' of the nights had more than one act) · tiles: ' + h.stats.join(' | '));
    say('info', 'sets by year: ' + Object.entries(h.byYear).map(([y, n]) => y + ' ' + n).join(' · ') + ' · ' + h.first + ' → ' + h.last);
    check(h.withSet === h.n || (/at least/i.test(h.lead) && h.cap.replace(/,/g, '').includes(h.withSet + ' sets with a setlist') && /floor/.test(h.cap)), 'the songs and hours figures say what they rest on', h.withSet + ' of ' + h.n + ' sets have a setlist · "' + h.cap + '"');
    const fd = (h.foot.match(/[0-9]{4}-[0-9]{2}-[0-9]{2}/) || [''])[0];
    { const tail = h.foot.split('newest night')[1] || ''; const named = tail.includes(h.last.slice(0, 4)) && (h.last.length < 10 || new RegExp('(^|[^0-9])' + (+h.last.slice(8, 10)) + '([^0-9]|$)').test(tail));
      check(!fd || fd >= h.last || named, 'the footer does not read older than the newest night', 'footer: "' + h.foot + '" · newest night ' + h.last); }
  });

  // ── C. on tour now ──
  await section('on tour now: head and list', async () => {
    const d = await x(`(() => { const T = __gv.T(), rows = __gv.rows(), today = __gv.today(), sec = __gv.tour(); const head = __gv.headline(), meta = __gv.t(sec.querySelector('.gv-tour-meta, [class*=checked], .gv-title + *')) ;
      const chips = [...sec.querySelectorAll('.gv-tour-mkt')].map(c => __gv.t(c));
      const live = (e) => (e.u || e.d) >= today; const per = {}; for (const m of T.markets) { const arts = T.artists.filter(a => a.events.some(e => e.mkt === m.id && live(e))); per[m.id] = { label: m.label, matched: m.matched, artists: arts.length, events: T.artists.reduce((s, a) => s + a.events.filter(e => e.mkt === m.id && live(e)).length, 0), radius: m.radiusKm }; }
      const allEv = T.artists.flatMap(a => a.events.map(e => ({ a: a.name, e }))); const past = allEv.filter(q => q.e.d < today), blank = allEv.filter(q => !q.e.v || !String(q.e.v).trim()), noLL = allEv.filter(q => !q.e.ll), noUrl = allEv.filter(q => !q.e.url), noMkt = allEv.filter(q => !q.e.mkt);
      const top = T.artists.filter(a => a.events.some(live)).sort((a, b) => b.plays - a.plays).slice(0, rows.length);
      const order = rows.every((r, i) => r.name === top[i].name);
      const shownPast = rows.flatMap(r => r.dates.map(q => ({ n: r.name, d: q.d, until: q.until }))).filter(q => /ago|yesterday/.test(q.until));
      const commas = rows.flatMap(r => r.dates.map(q => q.w)).filter(w => /^,/.test(w.trim()));
      const links = rows.flatMap(r => r.dates); const badLink = links.filter(l => !/^https:/.test(l.href) || l.target !== '_blank' || !/noopener/.test(l.rel));
      const text = sec.innerText;
      return { head, n: T.artists.filter(a => a.events.some(live)).length, file: T.artists.length, fetched: T.fetched, says: (text.match(/checked [0-9-]+[^\\n]*/) || [''])[0], chips, per, events: allEv.length, past: past.length, pastEx: past.slice(0, 3).map(q => q.a + ' ' + q.e.d), blank: blank.length, blankEx: blank.slice(0, 3).map(q => q.a + ' ' + q.e.d + ' ' + q.e.city), noLL: noLL.length, noUrl: noUrl.length, noMkt: noMkt.length, rows: rows.length, order, commas: commas.length, commaEx: commas.slice(0, 2), badLink: badLink.length, links: links.length, pager: __gv.t(sec.querySelector('.gv-tour-all')), today }; })()`);
    check(d.head.replace(/,/g, '').includes(String(d.n)), 'the headline counts the artists with a date still ahead', '"' + d.head + '" · ' + d.n + ' of the ' + d.file + ' artists in the file have one · ' + d.events + ' dates in the file');
    const chipTxt = d.chips.join(' · ');
    const ambiguous = Object.values(d.per).some(p => p.matched !== p.artists && p.matched !== p.events);
    check(Object.values(d.per).every(p => chipTxt.replace(/,/g, '').includes(p.label + ' ' + p.artists)), 'each market chip carries the number of artists it will list', 'chips: ' + chipTxt + ' · recount — ' + Object.values(d.per).map(p => p.label + ': ' + p.artists + ' artists, ' + p.events + ' dates').join(' · '));
    check(d.order, 'the list opens most-played first', d.rows + ' rows · pager "' + d.pager + '"');
    { const p = await x("(() => { const T = __gv.T(), today = __gv.today(); const only = T.artists.filter(a => a.events.every(e => e.d < today)); const drawn = [...document.querySelectorAll('.gv-tour-until')].filter(e => /ago|yesterday/.test(__gv.t(e))).length; return { only: only.length, ex: only.slice(0, 3).map(a => a.name), drawn }; })()");
      check(p.drawn === 0, 'no date already past is on screen', d.past + ' of the ' + d.events + ' dates in the file are before today (' + d.today + '); the list leaves them out');
      say('info', p.only + ' artists in the file have no date left (' + (p.ex.join(', ') || 'none') + '); the headline and the chips leave them out'); }
    check(d.commas === 0, 'a date without a venue starts at its city, not at a comma', d.blank + ' of ' + d.events + ' dates have no venue' + (d.commas ? '; on screen they read ' + d.commaEx.map(q => '"' + q.slice(0, 40) + '"').join(' · ') : '') + (d.blankEx.length ? ' (' + d.blankEx.join(' · ') + ')' : ''));
    check(d.badLink === 0, 'every date opens its ticket page in a new tab, safely', (d.links - d.badLink) + ' of ' + d.links + ' links on screen are https, target=_blank, rel=noopener');
    say('info', 'dates without map coordinates: ' + d.noLL + ' · without a link: ' + d.noUrl + ' · without a market: ' + d.noMkt);
  });

  await section('on tour now: filters', async () => {
    const sec = '__gv.tour()';
    // not seen
    await x(`__gv.seg('not seen', ${sec})`); await settle(900);
    const ns = await x(`(() => { const rows = __gv.rows(), seen = __gv.seen(), T = __gv.T(); const bad = rows.filter(r => { const a = __gv.art(r.name); return a && seen.has(a.id); }).map(r => r.name); const today = __gv.today(); const exp = T.artists.filter(a => !seen.has(a.id) && a.events.some(e => (e.u || e.d) >= today)).length; return { bad, head: __gv.headline(), pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')), exp, mics: rows.filter(r => r.mic).length }; })()`);
    check(ns.bad.length === 0 && ns.mics === 0 && ns.pager.replace(/,/g, '').includes('of ' + ns.exp), '"not seen" leaves only artists never seen live', ns.pager + ' (data: ' + ns.exp + ' unseen)' + (ns.bad.length ? ' · SEEN BUT LISTED: ' + ns.bad.slice(0, 4).join(', ') : ''));
    await x(`__gv.seg('all', ${sec})`); await settle(700);
    // soonest
    await x(`__gv.seg('soonest', ${sec})`); await settle(900);
    const so = await x(`(() => { const rows = __gv.rows(), today = __gv.today(); const next = rows.map(r => { const a = __gv.art(r.name); const d = a.events.map(e => e.d).filter(q => q >= today).sort()[0] || a.events.map(e => e.d).sort()[0]; return d; }); let ok = true; for (let i = 1; i < next.length; i++) if (next[i] < next[i - 1]) ok = false; return { ok, first: rows.slice(0, 3).map((r, i) => r.name + ' ' + next[i]).join(' · '), until: rows[0].dates[0].until }; })()`);
    check(so.ok, '"soonest" orders by each artist\'s next date', so.first + ' · first chip reads "' + so.until + '"');
    { const c = await x("(() => { const T = __gv.T(), w = __gv.rows().flatMap(r => r.dates.map(q => ({ n: r.name, w: q.w }))); const blank = w.filter(q => { const a = __gv.art(q.n); return a && a.events.some(e => !e.v && q.w.startsWith(e.city)); }); return { commas: w.filter(q => /^,/.test(q.w.trim())).length, blank: blank.slice(0, 2).map(q => q.n + ': \"' + q.w.slice(0, 34) + '\"') }; })()");
      check(c.commas === 0, 'no row on screen starts with a comma', c.blank.length ? 'venue-less dates on screen read ' + c.blank.join(' · ') : 'none of the first rows lacks a venue'); }
    // countdown off
    await x(`__gv.seg('countdown', ${sec})`); await settle(600);
    const cd = await x("document.querySelectorAll('.gv-tour-until').length"); check(cd === 0, 'the countdown toggle hides the "in N days" chips', cd + ' chips left'); await x(`__gv.seg('countdown', ${sec})`); await settle(400);
    await x(`__gv.seg('most played', ${sec})`); await settle(700);
    // a market
    const mk = await x(`(() => { const c = [...__gv.tour().querySelectorAll('.gv-tour-mkt')].find(q => /Tokyo/.test(__gv.t(q))); c.click(); return __gv.t(c); })()`); await settle(1400);
    const m = await x(`(() => { const T = __gv.T(), rows = __gv.rows(); const id = (T.markets.find(q => /Tokyo/.test(q.label)) || {}).id; const bad = rows.filter(r => { const a = __gv.art(r.name); return !a || !a.events.some(e => e.mkt === id); }).map(r => r.name); const off = rows.flatMap(r => { const a = __gv.art(r.name); return r.dates.filter(q => { const ev = a && a.events.find(e => q.w.includes(e.city)); return ev && ev.mkt !== id; }).map(q => r.name + ': ' + q.w.slice(0, 30)); });
      return { bad, off, exp: T.artists.filter(a => a.events.some(e => e.mkt === id && (e.u || e.d) >= __gv.today())).length, pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')), head: __gv.headline(), hash: decodeURIComponent(location.hash) }; })()`);
    check(m.bad.length === 0 && m.pager.replace(/,/g, '').includes('of ' + m.exp), 'a market chip keeps the artists with a date in that market', 'pressed "' + mk + '" → ' + m.pager + ' (data: ' + m.exp + ')' + (m.off.length ? ' · dates outside the market still listed under them: ' + m.off.length : ''));
    check(/mk=tokyo/.test(m.hash), 'a filter is written into the URL', 'URL is "' + m.hash + '" with the Tokyo market on');
    { // page the list, leave for an artist, come Back; then a hand-typed link; then a real reload
      await x("__gv.tour().querySelector('.gv-tour-all').click()"); await settle(800); const paged = await x("({ rows: __gv.rows().length, hash: decodeURIComponent(location.hash) })");
      await x("(() => { const a = [...document.querySelectorAll('.gv-tour-a[data-link=\"true\"]')][30]; a.scrollIntoView({ block: 'center' }); })()"); await settle(400); const y0 = await x('Math.round(scrollY)');
      await x("[...document.querySelectorAll('.gv-tour-a[data-link=\"true\"]')][30].click()"); await cdp.waitFor("location.hash.startsWith('#artist')", 6000); await settle(1200);
      await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.gv-tour-row').length > 5", 30000); await settle(3500); await x(BOOT);
      const bk = await x("({ rows: __gv.rows().length, pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')), hash: decodeURIComponent(location.hash), y: Math.round(scrollY), on: !!__gv.tour().querySelector('.gv-tour-mkt[data-on=\"true\"]') })");
      check(bk.on && bk.rows === paged.rows && Math.abs(bk.y - y0) < 120, 'Back from an artist returns to the same slice, page and place', 'left "' + paged.hash + '" with ' + paged.rows + ' rows at ' + y0 + 'px · back: ' + bk.rows + ' rows at ' + bk.y + 'px, "' + bk.pager + '"');
      await x("location.hash = '#gigs/u=1;o=next;gr=w'"); await settle(1800);
      const typed = await x("(() => { const segOn = [...__gv.tour().querySelectorAll('.r-seg button[data-on=\"true\"]')].map(b => __gv.t(b)); return { segOn, mkt: !!__gv.tour().querySelector('.gv-tour-mkt[data-on=\"true\"]'), head: __gv.headline().slice(0, 40) }; })()");
      check(typed.segOn.includes('not seen') && typed.segOn.includes('soonest') && typed.segOn.includes('w') && !typed.mkt, 'a link edited by hand is applied to the open page', '#gigs/u=1;o=next;gr=w → on: ' + typed.segOn.join(', ') + ' · "' + typed.head + '"');
      await cdp.send('Page.reload'); await cdp.waitFor("document.querySelectorAll('.gv-gig').length > 20 && document.querySelectorAll('.gv-tour-row').length > 5 && !!window.ROTATION_TOUR", 90000); await settle(3000); await x(BOOT);
      const rl = await x("(() => { const segOn = [...__gv.tour().querySelectorAll('.r-seg button[data-on=\"true\"]')].map(b => __gv.t(b)); return { segOn, hash: decodeURIComponent(location.hash), mics: __gv.rows().filter(r => r.mic).length }; })()");
      check(rl.segOn.includes('not seen') && rl.segOn.includes('soonest') && rl.segOn.includes('w') && rl.mics === 0, 'a reload keeps the filters', '"' + rl.hash + '" → on: ' + rl.segOn.join(', ') + ' · ' + rl.mics + ' seen acts listed');
      await load(); const bare = await x("decodeURIComponent(location.hash)"); check(bare === '#gigs', 'the page with nothing picked is the bare link', '"' + bare + '"');
      const c2 = await x("(() => { const c = [...__gv.tour().querySelectorAll('.gv-tour-mkt')].find(q => /Tokyo/.test(__gv.t(q))); c.click(); return 1; })()"); await settle(1200); }
    await shot('02-market');
    const cleared = await x(`(() => { const b = [...__gv.tour().querySelectorAll('button')].find(q => /clear|reset|all markets/i.test(__gv.t(q))); if (b) { b.click(); return __gv.t(b); } const c = [...__gv.tour().querySelectorAll('.gv-tour-mkt')].find(q => /Tokyo/.test(__gv.t(q))); c.click(); return '(pressed the chip again)'; })()`); await settle(900);
    const back = await x("__gv.t(__gv.tour().querySelector('.gv-tour-all'))"); say('info', 'leaving the market: ' + cleared + ' → ' + back);
    // a genre
    // on a phone the genre pills are folded under their caption: open it first
    if (!(await x("!!__gv.tour().querySelector('.gv-gpill')"))) { await x("(() => { const c = __gv.tour().querySelector('.gv-casc-cap'); if (c) c.click(); })()"); await settle(700); say('info', 'the genre pills are folded on this width; opened them through "' + (await x("__gv.t(__gv.tour().querySelector('.gv-casc-cap'))")) + '"'); }
    const g = await x(`(() => { const p = __gv.tour().querySelector('.gv-gpill'); const o = { name: __gv.t(p).replace(/[0-9,]+$/, ''), n: __gv.num(__gv.t(p.querySelector('.gv-gpill-n'))) }; p.click(); return o; })()`); await settle(1100);
    const gr = await x(`(() => { const R = window.ROTATION, rows = __gv.rows(); const fam = R.FAMILIES.find(f => f.family === ${J(g.name)}); const bad = rows.filter(r => { const a = __gv.art(r.name); const rec = a && (R.byId[a.id] || (R.expById && R.expById[a.id])); const prim = rec && rec.s && rec.s.length ? rec.s[0] : -1; const fi = rec && rec.fam != null ? rec.fam : (prim >= 0 && R.SUBS[prim] ? R.SUBS[prim].fam : -1); return !fam || fi !== fam.i; }).map(r => r.name); return { bad, pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')) || rows.length + ' rows', cap: __gv.t(__gv.tour().querySelector('.gv-casc-cap')) }; })()`);
    check(gr.pager.replace(/,/g, '').includes('of ' + g.n) || gr.pager === g.n + ' rows', 'a genre pill keeps as many artists as its number says', 'pressed "' + g.name + ' ' + g.n + '" → ' + gr.pager + ' · "' + gr.cap + '"' + (gr.bad.length ? ' · ' + gr.bad.length + ' of the rows shown are filed elsewhere by their record (e.g. ' + gr.bad.slice(0, 3).join(', ') + ')' : ''));
    await x(`(() => { const p = __gv.tour().querySelector('.gv-gpill[data-on="true"]'); if (p) p.click(); })()`); await settle(900);
    // a month on the calendar
    const cal = await x(`(() => { const strip = __gv.tour().querySelector('.gv-tcal-strip'); const bars = [...strip.children]; const T = __gv.T(); const today = __gv.today(); const by = {}; for (const a of T.artists) for (const e of a.events) { if ((e.u || e.d) < today) continue; const k = e.d.slice(0, 7); by[k] = (by[k] || 0) + 1; } const b = bars[2]; const o = { n: bars.length, title: b.getAttribute('title') || __gv.t(b), months: Object.keys(by).sort().slice(0, 4).map(k => k + ' ' + by[k]).join(' · '), months3: Object.keys(by).sort()[2], cnt3: by[Object.keys(by).sort()[2]] }; b.click(); return o; })()`); await settle(1200);
    const cm = await x(`(() => { const T = __gv.T(), rows = __gv.rows(); const mo = ${J(cal.months3)}; const exp = T.artists.filter(a => a.events.some(e => e.d.slice(0, 7) === mo && (e.u || e.d) >= __gv.today())).length; const offMonth = rows.flatMap(r => r.dates).filter(q => { const p = q.d.split(' '); return false; }).length; return { exp, pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')) || rows.length + ' rows', firstDates: rows.slice(0, 3).map(r => r.name + ': ' + r.dates.map(q => q.d).join(', ')).join(' · ') }; })()`);
    check(cm.pager.replace(/,/g, '').includes('of ' + cm.exp) || cm.pager === cm.exp + ' rows', 'clicking a month keeps the artists playing that month', 'pressed the third bar ("' + String(cal.title).slice(0, 40) + '", ' + cal.months3 + ': ' + cal.cnt3 + ' dates) → ' + cm.pager + ' (data: ' + cm.exp + ' artists) · ' + cm.firstDates.slice(0, 140));
    await shot('03-month');
    await x(`(() => { const strip = __gv.tour().querySelector('.gv-tcal-strip'); const b = [...strip.children][2]; b.click(); })()`); await settle(900);
    { // the same pick from the keyboard: the strip is one tab stop, the arrows walk it
      await x("__gv.tour().querySelector('.gv-tcal-strip').focus()"); await settle(300);
      await key('ArrowRight', 'ArrowRight', 39); await key('ArrowRight', 'ArrowRight', 39);
      const kh = await x("({ hint: __gv.t(__gv.tour().querySelector('.gv-tcal-hint')), cur: [...__gv.tour().querySelectorAll('.gv-tcal-strip > [data-cur]')].length, tab: __gv.tour().querySelector('.gv-tcal-strip').tabIndex })");
      await key('Enter', 'Enter', 13); await settle(900); const kp = await x("({ on: [...__gv.tour().querySelectorAll('.gv-tcal-strip > [data-on=\"true\"]')].map(e => e.getAttribute('title'))[0] || '', hash: decodeURIComponent(location.hash), pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')) })");
      await key('Escape', 'Escape', 27); await settle(700); const kc = await x("__gv.tour().querySelectorAll('.gv-tcal-strip > [data-on=\"true\"]').length");
      check(kh.tab === 0 && kh.cur === 1 && /k=/.test(kp.hash) && kc === 0, 'the calendar works from the keyboard', 'focus + → → reads "' + kh.hint.slice(0, 70) + '" · Enter picks "' + String(kp.on).slice(0, 26) + '" (' + kp.hash + ', ' + kp.pager + ') · Escape clears');
      await x("document.activeElement && document.activeElement.blur()"); await settle(300); }
    // pager
    const p0 = await x('__gv.rows().length'); await x("__gv.tour().querySelector('.gv-tour-all').click()"); await settle(900); const p1 = await x('__gv.rows().length');
    check(p1 === p0 + 40, 'the pager adds forty artists', p0 + ' → ' + p1);
  });

  await section('on tour now: the map', async () => {
    await load();
    const m = await x(`(() => { const sec = __gv.tour(), svg = sec.querySelector('.gv-tmap-svgwrap svg'), b = svg.getBoundingClientRect(); const dots = [...svg.querySelectorAll('.gv-tmap-dot')].map(d => ({ r: d.getBoundingClientRect(), title: (d.parentElement.querySelector('title') || {}).textContent || '' })); const inView = dots.filter(d => d.r.width > 0 && d.r.left >= b.left && d.r.right <= b.right && d.r.top >= b.top && d.r.bottom <= b.bottom);
      const T = __gv.T(); const cities = new Set(T.artists.flatMap(a => a.events.filter(e => e.ll).map(e => e.cc + '|' + e.city))); const cc = {}; for (const a of T.artists) for (const e of a.events) cc[e.cc] = (cc[e.cc] || 0) + 1;
      const big = inView.slice().sort((p, q) => q.r.width - p.r.width)[0];
      return { w: Math.round(b.width), h: Math.round(b.height), dots: dots.length, inView: inView.length, cities: cities.size, byCountry: Object.entries(cc).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, v]) => k + ' ' + v).join(' · '), sample: inView.slice(0, 3).map(d => d.title.slice(0, 40)), big: big ? { x: Math.round(big.r.left + big.r.width / 2), y: Math.round(big.r.top + big.r.height / 2), title: big.title } : null, hint: __gv.t(sec.querySelector('.gv-tmap-hint')) }; })()`);
    say('info', 'map ' + m.w + 'x' + m.h + 'px · ' + m.dots + ' city dots for ' + m.cities + ' cities with coordinates · ' + m.inView + ' inside the frame as it opens · dates by country: ' + m.byCountry);
    say('info', 'the map opens on ' + m.inView + ' of its ' + m.dots + ' dots (' + m.sample.map(s => s.split(' ·')[0]).join(', ') + '…); the rest are a zoom or a market chip away');
    { await x("__gv.tour().querySelector('.gv-tmap-svgwrap').scrollIntoView({ block: 'center' })"); await settle(400);
      const hit = await x("(() => { const svg = __gv.tour().querySelector('.gv-tmap-svgwrap svg'), b = svg.getBoundingClientRect(); const title = (e) => e && e.parentElement ? ((e.parentElement.querySelector('title') || {}).textContent || '') : ''; const dots = [...svg.querySelectorAll('.gv-tmap-dot')].map(d => ({ r: d.getBoundingClientRect(), title: title(d), under: d.dataset.under === 'true' })).filter(q => q.r.width > 0 && q.r.left >= b.left && q.r.right <= b.right && q.r.top >= b.top && q.r.bottom <= b.bottom).sort((p, q) => q.r.width - p.r.width); const big = dots[0]; const cx = big.r.left + big.r.width / 2, cy = big.r.top + big.r.height / 2, rad = big.r.width / 2; let other = 0, tot = 0; for (let dx = -rad; dx <= rad; dx += 2) for (let dy = -rad; dy <= rad; dy += 2) { if (Math.hypot(dx, dy) > rad) continue; tot++; if (title(document.elementFromPoint(cx + dx, cy + dy)) !== big.title) other++; } const on = dots.filter(q => q !== big && Math.hypot(q.r.left + q.r.width / 2 - cx, q.r.top + q.r.height / 2 - cy) < rad); return { big: big.title.split(' —')[0], w: Math.round(big.r.width), pct: Math.round(100 * other / tot), inside: on.length, inert: on.filter(q => q.under).length, under: dots.filter(q => q.under).length, live: dots.filter(q => !q.under).length, centre: title(document.elementFromPoint(cx, cy)).split(' —')[0], says: big.title.split(' — ')[1] || '' }; })()");
      check(hit.pct < 25, 'the biggest dot on the map answers for itself', '"' + hit.big + '" is ' + hit.w + 'px across; ' + hit.pct + '% of its area answers for another city · ' + hit.inside + ' smaller dots sit on it, ' + hit.inert + ' of them not targets at this zoom · its centre belongs to "' + hit.centre + '" · its tooltip adds "' + hit.says.slice(0, 90) + '"');
      say('info', 'in the frame: ' + hit.live + ' dots that take a click, ' + hit.under + ' drawn faint under a bigger one'); }
    if (PHONE) check(m.h >= 150, 'the map is tall enough to aim at on a phone', m.w + 'x' + m.h + 'px');
    if (m.big) {
      await x("__gv.tour().querySelector('.gv-tmap-svgwrap').scrollIntoView({ block: 'center' })"); await settle(400);
      const big = await x(`(() => { const svg = __gv.tour().querySelector('.gv-tmap-svgwrap svg'), b = svg.getBoundingClientRect(); const dots = [...svg.querySelectorAll('.gv-tmap-dot')].map(d => ({ d, r: d.getBoundingClientRect() })).filter(q => q.r.width > 0 && q.r.left >= b.left && q.r.right <= b.right && q.r.top >= b.top && q.r.bottom <= b.bottom).sort((p, q) => q.r.width - p.r.width)[0]; return { x: Math.round(dots.r.left + dots.r.width / 2), y: Math.round(dots.r.top + dots.r.height / 2), title: (dots.d.parentElement.querySelector('title') || {}).textContent || '', w: Math.round(dots.r.width) }; })()`);
      const before = await x("__gv.t(__gv.tour().querySelector('.gv-tour-all'))");
      if (PHONE) await tap(big.x, big.y);
      else { await mv(big.x - 20, big.y - 20); await settle(100); await mv(big.x, big.y); await settle(400); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: big.x, y: big.y, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: big.x, y: big.y, button: 'left', clickCount: 1 }); }
      await settle(1300);
      const after = await x(`(() => { const rows = __gv.rows(); return { pager: __gv.t(__gv.tour().querySelector('.gv-tour-all')) || rows.length + ' rows', first: rows.slice(0, 2).map(r => r.name + ': ' + r.dates.map(q => q.w.slice(0, 26)).join(' / ')).join(' · '), chip: __gv.t(__gv.tour().querySelector('[class*=tour-city], [class*=sel], .gv-tmap-foot')).slice(0, 120) }; })()`);
      check(after.pager !== before && after.chip.includes(big.title.split(' (')[0]), (PHONE ? 'tapping' : 'clicking') + ' the biggest dot selects that city', 'the ' + big.w + 'px dot "' + big.title.slice(0, 26) + '" → "' + after.chip.slice(0, 60) + '" · ' + after.pager + ' (was ' + before + ') · ' + after.first.slice(0, 90));
      { // a near miss: a dot with nothing else close, pressed just outside its edge
        await x("(() => { const e = __gv.tour().querySelector('.gv-tmap-foot em'); if (e) e.click(); })()"); await settle(700);
        const lone = await x("(() => { const OFF = " + (PHONE ? 14 : 5) + "; const svg = __gv.tour().querySelector('.gv-tmap-svgwrap svg'), b = svg.getBoundingClientRect(); const dots = [...svg.querySelectorAll('.gv-tmap-dot')].filter(d => d.dataset.under !== 'true' && d.dataset.empty !== 'true').map(d => ({ r: d.getBoundingClientRect(), key: d.dataset.key })).filter(q => q.r.width > 0).map(q => ({ key: q.key, x: q.r.left + q.r.width / 2, y: q.r.top + q.r.height / 2, rad: q.r.width / 2 })); const edge = (q, px, py) => Math.hypot(q.x - px, q.y - py) - q.rad; for (const p of dots.slice().sort((m, n) => m.rad - n.rad)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const px = p.x + dx * (p.rad + OFF), py = p.y + dy * (p.rad + OFF); if (px < b.left + 6 || px > b.right - 40 || py < b.top + 6 || py > b.bottom - 6) continue; if (dots.every(q => q === p || edge(q, px, py) > OFF + 4)) return { key: p.key, x: Math.round(p.x), y: Math.round(p.y), rad: Math.round(p.rad * 10) / 10, px: Math.round(px), py: Math.round(py) }; } return null; })()");
        if (!lone) say('info', 'no dot in the frame stands far enough from the others to test a near miss');
        else { const px = lone.px, py = lone.py;
          if (PHONE) await tap(px, py); else { await mv(px - 30, py - 30); await settle(100); await mv(px, py); await settle(400); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button: 'left', clickCount: 1 }); }
          await settle(1100); const got = await x("({ foot: __gv.t(__gv.tour().querySelector('.gv-tmap-foot')).slice(0, 60), hash: decodeURIComponent(location.hash) })");
          check(got.hash.includes('c=' + lone.key), (PHONE ? 'a tap' : 'a click') + ' just outside a small dot still finds it', 'the ' + Math.round(lone.rad * 2) + 'px dot ' + lone.key + ', pressed ' + (PHONE ? 14 : 5) + 'px off its edge → "' + got.foot + '"');
          const far = { x: px, y: py }; } }
      await shot('04-city');
    }
    await load();
    // a ticked artist draws a route
    const paths0 = await x("__gv.tour().querySelectorAll('.gv-tmap-svgwrap svg path, .gv-tmap-svgwrap svg polyline, .gv-tmap-svgwrap svg line').length");
    const who = await x(`(() => { const rows = [...document.querySelectorAll('.gv-tour-row')]; const r = rows.find(q => q.querySelectorAll('.gv-tour-ev a').length >= 3) || rows[0]; r.querySelector('.gv-check input').click(); return __gv.t(r.querySelector('.gv-tile-nametext') || r.querySelector('.gv-tile-name')); })()`); await settle(1200);
    const paths1 = await x("__gv.tour().querySelectorAll('.gv-tmap-svgwrap svg path, .gv-tmap-svgwrap svg polyline, .gv-tmap-svgwrap svg line').length");
    check(paths1 > paths0, 'ticking an artist draws their route on the map', who + ': ' + paths0 + ' → ' + paths1 + ' drawn lines'); await shot('05-route');
  });

  // ── D. still to catch ──
  await section('still to catch', async () => {
    await load();
    const b = await x(`(() => { const R = window.ROTATION, sec = __gv.sec('Still to catch'), seen = __gv.seen(); const rows = [...sec.querySelectorAll('.gv-bucket-row')].map(r => ({ n: __gv.num(__gv.t(r.querySelector('.gv-bucket-n'))), name: __gv.t(r.querySelector('.gv-tile-name')), sub: __gv.t(r.querySelector('.gv-tile-sub')) }));
      const exp = R.ARTISTS.map((a, i) => ({ a, rank: i + 1 })).filter(e => !seen.has(e.a.id) && !(e.a.life && e.a.life.ended)).slice(0, rows.length);
      const ok = rows.every((r, i) => r.name === exp[i].a.name && r.n === exp[i].rank && __gv.num(r.sub) === exp[i].a.plays);
      const T = __gv.T(); const touring = rows.filter(r => T.artists.some(a => a.name === r.name)).map(r => r.name);
      return { ok, rows: rows.slice(0, 4).map(r => r.n + ' ' + r.name + ' "' + r.sub + '"'), n: rows.length, touring, pager: __gv.t(sec.querySelector('.gv-tour-all')), pool: R.ARTISTS.filter(a => !seen.has(a.id) && !(a.life && a.life.ended)).length, poolAll: R.ARTISTS.filter(a => !seen.has(a.id)).length }; })()`);
    check(b.ok, 'the list is the most-played artists never seen, in rank order', b.rows.join(' · ') + ' · "' + b.pager + '" (data: ' + b.pool + ' active, ' + b.poolAll + ' with ended acts)');
    say('info', b.touring.length + ' of the ' + b.n + ' rows shown are artists with dates in "On tour now" above (' + b.touring.slice(0, 5).join(', ') + '); the row reads "never caught" and does not mention the dates');
    await x("__gv.seg('all', __gv.sec('Still to catch'))"); await settle(800);
    const all = await x("__gv.t(__gv.sec('Still to catch').querySelector('.gv-tour-all'))"); check(all.replace(/,/g, '').includes('of ' + b.poolAll), '"all" adds the acts that have ended', all);
    await x("__gv.seg('active', __gv.sec('Still to catch'))"); await settle(600);
    // the year slider
    await x("(() => { const s = __gv.sec('Still to catch').querySelector('.gv-slider'); __gv.setInput(s, 6); })()"); await settle(900);
    const y = await x(`(() => { const R = window.ROTATION, sec = __gv.sec('Still to catch'), seen = __gv.seen(); const label = __gv.t(sec.querySelector('.gv-yrlabel')); const yr = (label.match(/[0-9]{4}/) || [''])[0]; const rows = [...sec.querySelectorAll('.gv-bucket-row')].map(r => ({ n: __gv.num(__gv.t(r.querySelector('.gv-bucket-n'))), name: __gv.t(r.querySelector('.gv-tile-name')), sub: __gv.t(r.querySelector('.gv-tile-sub')) }));
      const ranked = R.ARTISTS.filter(a => (a.yp || {})[yr] > 0).sort((a, b) => b.yp[yr] - a.yp[yr]); const exp = ranked.map((a, i) => ({ a, rank: i + 1 })).filter(e => !seen.has(e.a.id) && !(e.a.life && e.a.life.ended)).slice(0, rows.length);
      return { label, ok: rows.length > 0 && rows.every((r, i) => exp[i] && r.name === exp[i].a.name && r.n === exp[i].rank && __gv.num(r.sub) === exp[i].a.yp[yr]), rows: rows.slice(0, 3).map(r => r.n + ' ' + r.name + ' "' + r.sub + '"') }; })()`);
    check(y.ok, 'the year slider ranks by that year\'s plays', '"' + y.label + '" · ' + y.rows.join(' · '));
    await x("__gv.sec('Still to catch').querySelector('.gv-play').click()"); await settle(2600); const l2 = await x("__gv.t(__gv.sec('Still to catch').querySelector('.gv-yrlabel'))"); await x("(() => { const b = __gv.sec('Still to catch').querySelector('.gv-play'); if (b.dataset.on === 'true') b.click(); })()");
    check(l2 !== y.label, 'the play button walks the years', y.label + ' → ' + l2);
  });

  // ── E. the ledger ──
  await section('the ledger', async () => {
    await load();
    const l = await x(`(() => { const G = __gv.G(), C = G.coverage, sec = __gv.sec('The ledger'); const stats = [...sec.querySelectorAll('.gv-stat')].map(s => __gv.num(__gv.t(s.querySelector('.gv-stat-n'))) + ' ' + __gv.t(s.querySelector('.gv-stat-l'))); const cols = [...sec.querySelectorAll('.gv-led-col')].map(c => ({ h: __gv.t(c.querySelector('.gv-led-h')), n: c.querySelectorAll('.gv-led-chip').length, first: [...c.querySelectorAll('.gv-led-chip')].slice(0, 3).map(q => __gv.t(q)) }));
      const R = window.ROTATION, seen = __gv.seen(); const T = __gv.T(); const seenCore = R.ARTISTS.filter(a => seen.has(a.id)).length;
      const goneTouring = (C.goneList || []).filter(q => T.artists.some(a => a.id === q[1])).map(q => q[0]);
      return { title: __gv.t(sec.querySelector('.gv-title')), stats, cols, C: { total: C.total, seen: C.seen, caught: C.caught, gone: C.gone, chance: C.chance, open: C.open, lists: Object.keys(C).filter(k => Array.isArray(C[k])).map(k => k + ' ' + C[k].length) }, core: R.ARTISTS.length, seenCore, goneTouring }; })()`);
    const sum = l.C.seen + l.C.gone + l.C.chance + l.C.open;
    check(l.title.replace(/,/g, '').includes(String(l.C.total)) && l.C.total === l.core && sum === l.C.total, 'the four ledger figures add up to the rotation', l.stats.join(' · ') + ' = ' + sum + ' of ' + l.C.total + ' · "' + l.title.slice(0, 60) + '"');
    check(l.C.seen === l.seenCore, '"seen live" is the rotation artists with a show on record', l.C.seen + ' in the ledger · ' + l.seenCore + ' rotation artists appear in the shows');
    check(l.goneTouring.length === 0, 'nobody "gone for good" has dates in the tour file', l.goneTouring.join(', ') || 'none do');
    say('info', 'ledger columns: ' + l.cols.map(c => c.h + ' (' + c.n + ' shown: ' + c.first.join(', ') + ')').join(' · ') + ' · lists in the data: ' + l.C.lists.join(', '));
  });

  // ── F. the tile sections and the cities ──
  await section('seen & loved · before you were a fan · passed through · where', async () => {
    const s = await x(`(() => { const R = window.ROTATION, G = __gv.G(); const tiles = (label) => { const sec = __gv.sec(label); return sec ? { title: __gv.t(sec.querySelector('.gv-title')), rows: [...sec.querySelectorAll('.gv-tile')].map(q => ({ name: __gv.t(q.querySelector('.gv-tile-name')), sub: __gv.t(q.querySelector('.gv-tile-sub')), link: q.dataset.link })), pager: __gv.t(sec.querySelector('.gv-tour-all')) } : null; };
      const seen = tiles('Seen'), pre = tiles('Before'), pass = tiles('Passed');
      const seenExp = G.seenTop.slice(0, seen.rows.length).map(q => q.artist); const seenSorted = G.seenTop.every((q, i, a) => i === 0 || a[i - 1].plays >= q.plays);
      const preBad = G.preFans.filter(q => { const a = R.byId[q.artistId] || (R.expById && R.expById[q.artistId]); const fy = a && (a.firstYear || (a.yp && Math.min(...Object.keys(a.yp).filter(y => a.yp[y] > 0).map(Number)))); return !(fy && fy >= q.year); }).map(q => q.artist + ' (show ' + q.year + ')');
      const passBad = G.strangers.filter(q => q.inLibrary && q.plays >= 3).map(q => q.artist + ' ' + q.plays);
      const where = __gv.sec('Where'); const cities = [...where.querySelectorAll('.gv-city')].map(c => ({ name: __gv.t(c.querySelector('.gv-city-name')), n: __gv.num(__gv.t(c.querySelector('.gv-city-n'))) })); const by = {}, sets = {}; for (const q of G.gigs) { (by[q.city] = by[q.city] || new Set()).add(q.date); sets[q.city] = (sets[q.city] || 0) + 1; }
      const cityOk = cities.every(c => Object.keys(by).some(k => c.name.startsWith(k) && by[k].size === c.n)); const csum = cities.reduce((a, c) => a + c.n, 0); const setsOk = [...where.querySelectorAll('.gv-city')].every(c => { const k = Object.keys(by).find(q => __gv.t(c.querySelector('.gv-city-name')).startsWith(q)); const tx = __gv.t(c.querySelector('.gv-city-n')).replace(/,/g, ''); return !k || sets[k] === by[k].size || tx.includes(sets[k] + ' set'); });
      return { seen, pre, pass, seenOk: seen.rows.every((r, i) => r.name === seenExp[i]), seenSorted, seenTop: G.seenTop.length, seenAll: new Set(G.gigs.filter(q => q.inLibrary).map(q => q.artistId)).size, preBad, preN: G.preFans.length, passBad, passN: G.strangers.length, cities: cities.slice(0, 4).map(c => c.name + ' ' + c.n), cityOk, setsOk, csum, total: G.gigs.length, nights: new Set(G.gigs.filter(q => q.city).map(q => q.date)).size, noPlace: G.gigs.filter(q => !q.city).length }; })()`);
    check(s.seenOk && s.seenSorted, '"Seen & loved" is the seen acts by plays', s.seen.rows.slice(0, 3).map(r => r.name + ' ' + r.sub).join(' · ') + ' · "' + s.seen.pager + '"');
    say('info', '"Seen & loved" is drawn from the ' + s.seenTop + ' most-played acts seen; ' + s.seenAll + ' acts in the library have been seen in all');
    check(s.preBad.length === 0, '"Before you were a fan" holds acts whose first play came after the show', s.pre.rows.slice(0, 3).map(r => r.name + ' ' + r.sub).join(' · ') + (s.preBad.length ? ' · NOT SO: ' + s.preBad.join(', ') : ' · all ' + s.preN + ' check out'));
    check(s.passBad.length === 0, '"Passed through" holds acts that never joined the rotation', s.pass.rows.slice(0, 3).map(r => r.name + ' ' + r.sub).join(' · ') + ' · "' + s.pass.pager + '"' + (s.passBad.length ? ' · IN THE LIBRARY: ' + s.passBad.slice(0, 4).join(', ') : ''));
    check(s.cityOk && s.setsOk && s.csum >= s.nights, 'the cities count the nights out in each, with the sets beside them', s.cities.join(' · ') + ' · the bars sum to ' + s.csum + ' nights (' + s.nights + ' distinct dates, ' + s.total + ' sets)' + (s.noPlace ? ' · ' + s.noPlace + ' sets have no city' : ''));
    // pagers
    const sp = await x("(() => { const sec = __gv.sec('Seen'); const a = sec.querySelectorAll('.gv-tile').length; const b = sec.querySelector('.gv-tour-all'); if (b) b.click(); return a; })()"); await settle(700);
    const sp2 = await x("__gv.sec('Seen').querySelectorAll('.gv-tile').length"); check(sp2 === sp + 12, 'its pager adds twelve', sp + ' → ' + sp2);
  });

  // ── G. the timeline ──
  await section('the timeline', async () => {
    await load();
    const t = await x(`(() => { const G = __gv.G(), sec = __gv.sec('The timeline'); const heads = [...sec.querySelectorAll('.gv-night-head')], rowsAll = [...sec.querySelectorAll('.gv-gig')].filter(e => !e.classList.contains('gv-night-head'));
      const vis = rowsAll.filter(e => e.getBoundingClientRect().height > 0);
      const nights = new Map(); for (const q of G.gigs) { if (!nights.has(q.date)) nights.set(q.date, []); nights.get(q.date).push(q); }
      const drawnNights = heads.length + rowsAll.filter(e => !e.closest('.gv-night')).length; const newest = [...nights.keys()].sort().reverse().slice(0, drawnNights).map(d => nights.get(d)); const multi = newest.filter(l => l.length > 1).length, single = newest.filter(l => l.length === 1).length; const nby = {}; for (const d of nights.keys()) nby[d.slice(0, 4)] = (nby[d.slice(0, 4)] || 0) + 1; const yearOk = [...sec.querySelectorAll('.gv-year')].every(e => { const tx = __gv.t(e); const y = tx.slice(0, 4); return tx.replace(/,/g, '').includes(nby[y] + ' night'); });
      const dates = [...sec.querySelectorAll('.gv-gig-date')].map(e => __gv.t(e)).filter(Boolean);
      const years = [...sec.querySelectorAll('[class*=year]')].map(e => __gv.t(e)).filter(q => /^[0-9]{4}/.test(q)).slice(0, 12);
      const ctl = [...sec.querySelectorAll('button')].map(b => __gv.t(b)).slice(0, 6);
      const h0 = heads[0]; const acts0 = nights.get([...nights.keys()].sort().pop());
      return { heads: heads.length, rows: rowsAll.length, vis: vis.length, multi, single, drawnNights, yearOk, pager: __gv.t(sec.querySelector('.gv-tour-all')), nights: nights.size, total: G.gigs.length, dates: dates.slice(0, 5), years, ctl, head0: __gv.t(h0).slice(0, 110), acts0: acts0.length, plays0: acts0.slice().sort((a, b) => b.plays - a.plays).map(q => q.artist + ' ' + q.plays).slice(0, 3) }; })()`);
    check(t.heads === t.multi, 'every night with more than one act is grouped under one head', t.heads + ' heads for ' + t.multi + ' multi-act nights · ' + t.single + ' single-act nights · ' + t.drawnNights + ' of ' + t.nights + ' nights drawn, ' + t.total + ' sets in all · controls: ' + t.ctl.join(' | '));
    check(t.yearOk, 'each year\'s header counts its nights', t.years.slice(0, 3).join(' · '));
    if (PHONE) { await x("__gv.sec('The timeline').querySelector('.gv-tour-all').click()"); await settle(700); const more = await x("(() => { const sec = __gv.sec('The timeline'); return sec.querySelectorAll('.gv-night-head').length + [...sec.querySelectorAll('.gv-gig')].filter(e => !e.classList.contains('gv-night-head') && !e.closest('.gv-night')).length; })()");
      check(t.drawnNights < t.nights && more === Math.min(t.nights, t.drawnNights + 10), 'on a phone the timeline pages in ten nights at a time', '"' + t.pager + '" · ' + t.drawnNights + ' → ' + more + ' of ' + t.nights); await load(); }
    say('info', 'newest night reads "' + t.head0 + '" (' + t.acts0 + ' acts; by plays: ' + t.plays0.join(', ') + ') · ' + t.vis + ' of ' + t.rows + ' set rows visible before any night is opened');
    // open the first night
    const before = await x("Math.round(__gv.sec('The timeline').querySelector('.gv-night-unravel').getBoundingClientRect().height)");
    await x("__gv.sec('The timeline').querySelector('.gv-night-head').click()"); await settle(900);
    const after = await x("({ n: Math.round(__gv.sec('The timeline').querySelector('.gv-night-unravel').getBoundingClientRect().height), acts: __gv.sec('The timeline').querySelector('.gv-night-unravel').querySelectorAll('.gv-gig').length, hash: location.hash })");
    check(after.n > before + 40, 'clicking a night\'s head opens its acts', 'panel ' + before + 'px → ' + after.n + 'px, ' + after.acts + ' acts');
    await x("__gv.seg('everything', __gv.sec('The timeline'))"); await settle(1200);
    const ev = await x("({ open: [...__gv.sec('The timeline').querySelectorAll('.gv-night-unravel')].filter(e => e.getBoundingClientRect().height > 40).length, all: __gv.sec('The timeline').querySelectorAll('.gv-night-unravel').length, docH: document.documentElement.scrollHeight })");
    check(ev.open === ev.all, '"everything" opens every night', ev.open + ' of ' + ev.all + ' open · page now ' + ev.docH + 'px'); await x("__gv.seg('compact', __gv.sec('The timeline'))"); await settle(600);
    await shot('06-night');
  });

  // ── H. where the clicks go ──
  await section('click-throughs', async () => {
    const targets = [
      ['tour artist name', "document.querySelector('.gv-tour-a')"], ['still-to-catch row', "__gv.sec('Still to catch').querySelector('.gv-bucket-row')"], ['ledger chip', "__gv.sec('The ledger').querySelector('.gv-led-chip')"],
      ['seen & loved tile', "__gv.sec('Seen').querySelector('.gv-tile')"], ['before-you-were-a-fan tile', "__gv.sec('Before').querySelector('.gv-tile')"], ['passed-through tile', "__gv.sec('Passed').querySelector('.gv-tile')"],
      ['city row', "__gv.sec('Where').querySelector('.gv-city')"], ['timeline act (single)', "[...__gv.sec('The timeline').querySelectorAll('.gv-gig')].find(e => !e.classList.contains('gv-night-head') && e.getBoundingClientRect().height > 0)"], ['hero stat', "document.querySelector('.gv-hero .gv-stat')"],
    ];
    const went = [], dead = [], inert = [];
    for (const [name, sel] of targets) {
      await load();
      const pre = await x(`(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); window.__mut = 0; if (window.__mo2) window.__mo2.disconnect(); window.__mo2 = new MutationObserver((ms) => { window.__mut += ms.length; }); window.__mo2.observe(document.querySelector('.gv'), { subtree: true, childList: true, attributes: true, characterData: true }); const o = { text: __gv.t(e).slice(0, 40), pointer: getComputedStyle(e).cursor === 'pointer', hash: location.hash, y: Math.round(scrollY) }; e.click(); return o; })()`);
      if (!pre) { say('info', name + ': not on the page'); continue; }
      await settle(1300);
      const post = await x("({ hash: decodeURIComponent(location.hash), mut: window.__mut || 0, y: Math.round(scrollY) })");
      if (post.hash !== decodeURIComponent(pre.hash)) went.push(name + ' → ' + post.hash.slice(0, 40)); else if (post.mut > 3 || Math.abs(post.y - pre.y) > 80) went.push(name + ' → changes the page in place'); else (pre.pointer ? dead : inert).push(name + ' ("' + pre.text + '")');
    }
    say('info', 'clicks that go somewhere: ' + went.join(' · '));
    check(dead.length === 0, 'nothing that shows a hand cursor is a dead click', dead.join(' · ') || 'none');
    say('info', 'not clickable: ' + (inert.join(' · ') || 'none'));
    // Back keeps the place
    await load(); await x("__gv.sec('Seen').scrollIntoView({ block: 'center' })"); await settle(500); const y0 = await x('Math.round(scrollY)');
    await x("__gv.sec('Seen').querySelector('.gv-tile').click()"); await cdp.waitFor("location.hash.startsWith('#artist')", 6000); await settle(1500);
    await x('history.back()'); await cdp.waitFor("document.querySelectorAll('.gv-gig').length > 20", 30000); await settle(3500);
    const y1 = await x('Math.round(scrollY)'); check(Math.abs(y1 - y0) < 100, 'Back from an artist page returns to the same place', 'left at ' + y0 + 'px, back at ' + y1 + 'px');
  });

  // ── I. layout ──
  await section('layout at ' + W + 'px', async () => {
    await load();
    const l = await x(`(() => { const view = document.querySelector('.gv'); const order = [...view.querySelectorAll('.gv-hero, .gv-sec')].map(s => ({ name: __gv.t(s.querySelector('.gv-label, .gv-kicker')).slice(0, 26), top: Math.round(s.getBoundingClientRect().top + scrollY), h: Math.round(s.getBoundingClientRect().height) }));
      const clipped = [...view.querySelectorAll('*')].filter(e => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' && e.clientWidth > 0); const cc = {}; clipped.forEach(e => { const k = String(e.className).split(' ')[0]; (cc[k] = cc[k] || []).push(__gv.t(e).slice(0, 44)); });
      const small = [...view.querySelectorAll('button, input, a, .gv-check, .gv-led-chip, .gv-gpill, .gv-tour-mkt, .gv-tour-chip, .gv-tcal-strip > *')].filter(e => !(e.tagName === 'INPUT' && e.closest('.gv-check'))).map(e => ({ e, b: e.getBoundingClientRect() })).filter(q => q.b.width > 0 && (q.b.height < 24 || q.b.width < 24)); const sc = {}; small.forEach(q => { const k = q.e.tagName.toLowerCase() + '.' + (String(q.e.className && q.e.className.baseVal === undefined ? q.e.className : q.e.getAttribute('class') || '').split(' ')[0] || q.e.parentElement.className.split(' ')[0]) + ' ~' + Math.round(q.b.width) + 'x' + Math.round(q.b.height); sc[k] = (sc[k] || 0) + 1; });
      const map = __gv.tour().querySelector('.gv-tmap-svgwrap svg').getBoundingClientRect();
      return { order: order.map(o => o.name + ' @' + o.top + ' (' + o.h + 'px)').join(' · '), clipped: Object.entries(cc).map(([k, v]) => v.length + '× ' + k + ' ("' + v[0] + '")'), small: Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => v + '× ' + k), side: document.documentElement.scrollWidth - innerWidth, docH: document.documentElement.scrollHeight, map: Math.round(map.width) + 'x' + Math.round(map.height) }; })()`);
    say('info', 'order down the page: ' + l.order);
    say('info', 'document ' + l.docH + 'px · tour map ' + l.map);
    check(l.side <= 0, 'no sideways scroll', l.side + 'px');
    check(l.clipped.length === 0, 'no text is cut off with an ellipsis', l.clipped.join(' · '));
    if (PHONE) check(l.small.length === 0, 'controls are big enough to tap', l.small.join(' · ')); else say('info', 'controls under 24px in one dimension: ' + (l.small.join(' · ') || 'none'));
    await shot('07-layout-top');
  });

  // ── J. keyboard ──
  await section('keyboard', async () => {
    const k = await x("(() => { const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('[aria-hidden=\"true\"]'); }; const c = (sel) => { const all = [...document.querySelectorAll(sel)].filter(vis); return { got: all.filter(e => e.tabIndex >= 0).length, of: all.length }; }; return { linkable: c('.gv [data-link=\"true\"]'), tiles: c('.gv-tile[data-link=\"true\"]'), bucket: c('.gv-bucket-row[data-link=\"true\"]'), led: c('.gv-led-chip[data-link=\"true\"]'), tour: c('.gv-tour-a[data-link=\"true\"]'), nights: c('.gv-night-head'), gigs: c('.gv-gig[data-link=\"true\"]:not(.gv-night-head)'), mkt: c('.gv-tour-mkt'), cal: document.querySelector('.gv-tcal-strip').tabIndex, shut: [...document.querySelectorAll('.gv-night-unravel[aria-hidden=\"true\"] [tabindex=\"0\"]')].length }; })()");
    const f = (o) => o.got + ' of ' + o.of;
    check(k.linkable.got === k.linkable.of && k.mkt.got === k.mkt.of && k.cal === 0 && k.shut === 0, 'everything that opens on a click takes focus', 'marked clickable and on screen: ' + f(k.linkable) + ' · tour artists ' + f(k.tour) + ' · still-to-catch rows ' + f(k.bucket) + ' · ledger chips ' + f(k.led) + ' · tiles ' + f(k.tiles) + ' · night heads ' + f(k.nights) + ' · set rows ' + f(k.gigs) + ' · market chips ' + f(k.mkt) + ' · the calendar is one stop · ' + k.shut + ' stops inside nights that are folded shut');
    await x("(() => { const h = __gv.sec('The timeline').querySelector('.gv-night-head'); h.scrollIntoView({ block: 'center' }); h.focus(); })()"); await settle(400);
    const n0 = await x("Math.round(__gv.sec('The timeline').querySelector('.gv-night-unravel').getBoundingClientRect().height)"); await key('Enter', 'Enter', 13); await settle(900);
    const n1 = await x("({ h: Math.round(__gv.sec('The timeline').querySelector('.gv-night-unravel').getBoundingClientRect().height), stops: __gv.sec('The timeline').querySelector('.gv-night-unravel').querySelectorAll('[tabindex=\"0\"]').length, hash: location.hash })");
    check(n1.h > n0 + 40 && n1.stops > 0 && n1.hash.startsWith('#gigs'), 'Enter on a night opens it, and its acts join the tab order', 'panel ' + n0 + 'px → ' + n1.h + 'px · ' + n1.stops + ' stops inside');
    await x("(() => { const r = __gv.sec('Still to catch').querySelector('.gv-bucket-row'); r.scrollIntoView({ block: 'center' }); r.focus(); })()"); await settle(300); await key('Enter', 'Enter', 13); await settle(1200);
    const went = await x('decodeURIComponent(location.hash)'); check(went.startsWith('#artist/'), 'Enter on a row opens its artist', 'still-to-catch row → ' + went);
  });

  // ── K. at rest ──
  await section('at rest', async () => {
    await load(); await settle(2500);
    let trace = []; cdp.on((m) => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
    const done = new Promise(res => cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } }); await settle(2000); await cdp.send('Tracing.end'); await done;
    const by = {}; for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; const o = by[e.name] || (by[e.name] = { n: 0, ms: 0 }); o.n++; o.ms += e.dur / 1000; }
    const paint = (by.Paint || { n: 0, ms: 0 }), fn = (by.FunctionCall || { n: 0, ms: 0 }), anim = await x("document.getAnimations().filter(a => a.playState === 'running').map(a => (a.animationName || a.transitionProperty || '?')).slice(0, 8)");
    check(paint.n < 20 && fn.ms < 60, 'an idle Gigs page leaves the main thread alone', '2 s idle: ' + paint.n + ' paints (' + Math.round(paint.ms) + ' ms) · script ' + Math.round(fn.ms) + ' ms in ' + fn.n + ' calls · running animations: ' + (anim.join(', ') || 'none'));
  });

  console.log('');
  console.log(findings.length + ' finding(s) · ' + (errors.length ? errors.length + ' page error(s): ' + errors.slice(0, 5).join(' | ').slice(0, 600) : 'no page errors'));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
