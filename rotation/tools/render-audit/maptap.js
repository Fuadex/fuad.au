// Rendered audit: a FINGER on the Overview map. Usage: node maptap.js [width] [height] [outDir]
// overview.js taps with a touchStart and a touchEnd at one point, which no finger does. This taps the
// way a thumb does: it lands, drifts a few pixels, and lifts after 120 ms. It taps each of the biggest
// countries on its own bubble, then a city inside the country it opened, and prints what the page did.
// Lines read ok / FINDING / info; it exits 0.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 344, H = +process.argv[3] || 780, dir = process.argv[4] || 'shots/maptap';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(+process.env.CDP_PORT || 9333);
  const findings = [];
  const say = (kind, what) => { console.log(('  ' + kind).padEnd(11) + what); if (kind === 'FINDING') findings.push(what); };
  const check = (ok, what, detail) => say(ok ? 'ok' : 'FINDING', what + (detail ? ' — ' + detail : ''));
  const x = (js) => cdp.eval(js);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  // a thumb: lands, drifts (dx, dy) in two steps, lifts
  const tap = async (px, py, dx = 0, dy = 0, hold = 120) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: px, y: py }] });
    await cdp.sleep(hold / 3);
    if (dx || dy) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: px + dx / 2, y: py + dy / 2 }] }); await cdp.sleep(hold / 3);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: px + dx, y: py + dy }] }); }
    await cdp.sleep(hold / 3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const load = async (hash) => {
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/' + (hash ? '#' + hash : '') });
    const ok = await cdp.waitFor("document.querySelectorAll('.mp-results .cal-row').length >= 5 && document.querySelectorAll('.mp-bub').length > 20", 90000);
    await cdp.sleep(3000);
    await x(`(() => { window.__ev = []; const svg = document.querySelector('.mp-map svg');
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave', 'click'])
        svg.addEventListener(t, (e) => window.__ev.push(t + (e.target.classList && e.target.classList.contains('mp-bub') ? '@' + e.target.getAttribute('data-key') : '')), true); })()`);
    await x("document.querySelector('.mp-map').scrollIntoView({ block: 'center' })"); await cdp.sleep(500);
    return ok;
  };
  const state = () => x(`(() => { const t = (e) => (e ? e.textContent : '').replace(/ +/g, ' ').trim();
    return { hint: t(document.querySelector('.mp-hint')).slice(0, 170), scope: t(document.querySelector('.mp-scope-parts')), hash: decodeURIComponent(location.hash), ev: window.__ev.splice(0).join(' ') }; })()`);
  const bub = (key) => x(`(() => { const e = document.querySelector('.mp-bub[data-key="${key}"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, d: r.width, name: e.getAttribute('data-key') }; })()`);
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });

  console.log('== a thumb on a country, world view');
  await load('');
  const keys = await x("[...document.querySelectorAll('.mp-bub')].map(e => ({ k: e.getAttribute('data-key'), d: e.getBoundingClientRect().width })).filter(b => b.d > 0).sort((a, b) => b.d - a.d).map(b => b.k)");
  say('info', keys.length + ' places drawn; the biggest: ' + keys.slice(0, 8).join(', '));
  await shot('world');
  const DRIFTS = [[0, 0], [2, 1], [3, -2], [-4, 3]];
  let n = 0;
  for (const key of (process.argv[5] === 'city' ? [] : keys.slice(0, 8))) {
    await load('');
    const b = await bub(key); const [dx, dy] = DRIFTS[n++ % DRIFTS.length];
    await tap(Math.round(b.x), Math.round(b.y), dx, dy); await cdp.sleep(700);
    const s1 = await state();
    await tap(Math.round(b.x), Math.round(b.y), dx, dy); await cdp.sleep(1500);
    const s2 = await state();
    const code = key.split(':').pop();
    say('info', key + ' (' + b.d.toFixed(1) + 'px, drift ' + dx + ',' + dy + ') tap 1 → "' + s1.hint + '" [' + s1.ev + ']');
    check(new RegExp('c=' + code).test(s2.hash), 'two taps on ' + key + ' open it', '"' + s2.scope + '" · ' + s2.hash + ' [' + s2.ev + ']');
  }

  console.log('== neighbours in a crowd');
  {
    await load('');
    const ie = await bub('country:IE'), gb = await bub('country:GB');
    await tap(Math.round(ie.x), Math.round(ie.y), 1, 1); await cdp.sleep(700);
    const s1 = await state();
    check(/Ireland/.test(s1.hint), 'a tap on the centre of Ireland (' + ie.d.toFixed(1) + 'px, ' + Math.hypot(ie.x - gb.x, ie.y - gb.y).toFixed(1) + 'px from the centre of the United Kingdom) reads Ireland', '"' + s1.hint + '"');
    await load('');
    const de = await bub('country:DE'), pl = await bub('country:PL');
    await tap(Math.round(de.x), Math.round(de.y), 1, 0); await cdp.sleep(700);
    const r1 = await state();
    await tap(Math.round(pl.x), Math.round(pl.y), 0, 1); await cdp.sleep(1200);
    const r2 = await state();
    check(/Germany/.test(r1.hint) && /Poland/.test(r2.hint) && !/c=/.test(r2.hash), 'after reading Germany, a tap on Poland (' + Math.hypot(de.x - pl.x, de.y - pl.y).toFixed(1) + 'px away) reads Poland and opens nothing', '"' + r2.hint + '" · ' + r2.hash);
    await tap(Math.round(pl.x) + 2, Math.round(pl.y) - 1, 1, 1); await cdp.sleep(1500);
    const r3 = await state();
    check(/c=PL/.test(r3.hash), 'and the next tap on Poland opens Poland', r3.hash);
  }

  console.log('== a thumb on a city, inside an opened country');
  for (const [dx, dy] of DRIFTS) {
    await load('overview/md=country;c=US'); await cdp.sleep(1500);
    const cities = await x("[...document.querySelectorAll('.mp-bub')].map(e => { const r = e.getBoundingClientRect(); return { k: e.getAttribute('data-key'), d: r.width, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).filter(b => b.d > 0).sort((a, b) => b.d - a.d)");
    if (!cities.length) { say('FINDING', 'no city bubbles after opening the United States'); break; }
    const c = cities[0];
    if (dx === 0) { say('info', cities.length + ' cities drawn; the biggest ' + c.k + ' at ' + c.d.toFixed(1) + 'px'); await shot('focus'); }
    await tap(Math.round(c.x), Math.round(c.y), dx, dy); await cdp.sleep(700);
    const s1 = await state();
    await tap(Math.round(c.x), Math.round(c.y), dx, dy); await cdp.sleep(1500);
    const s2 = await state();
    check(/tap again for its scene/.test(s1.hint), 'the first tap on a city (drift ' + dx + ',' + dy + ') names it', '"' + s1.hint + '" [' + s1.ev + ']');
    check(/ci=/.test(s2.hash), 'two taps on a city (drift ' + dx + ',' + dy + ') open it', '"' + s2.scope + '" · ' + s2.hash + ' [' + s2.ev + ']');
  }
  console.log(findings.length ? '\n' + findings.length + ' FINDING(S)' : '\nno findings');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(0); });
