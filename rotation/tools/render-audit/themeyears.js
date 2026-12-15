// Rendered audit: Stories' "Themes through the years" grid, and the rail beside the feed.
// Usage: node themeyears.js <width> <height> <outDir>
// Checks what a reader gets from touching the grid:
//   1. the rail draws no freshness dots;
//   2. theme-years.js is not fetched until the grid is touched;
//   3. hovering a cell fills the readout, and the readout is INSIDE the viewport while the grid is
//      (it is sticky — on a short screen its resting place is below the fold);
//   4. once the songs land, the readout names the song that carried the cell;
//   5. clicking a cell opens the pinned panel: a bar per year, the songs with their readings;
//   6. clicking another bar walks the year; the close button puts the panel away;
//   7. nothing scrolls sideways and the page raises no error.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/themeyears';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], reqs = [], fails = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    if (m.method === 'Network.requestWillBeSent' && /theme-years\.js/.test(m.params.request.url)) reqs.push(m.params.request.url);
  });
  const expect = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  if (!await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25 && !!document.querySelector('.st-ty')", 90000)) { console.log('no theme grid'); process.exit(1); }
  await cdp.sleep(2000);
  const shot = async (name) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); };
  const n = (sel) => cdp.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);

  console.log('== rail (' + W + 'px)');
  expect((await n('.st-toc button')) >= 8 && (await n('.st-toc .st-fresh')) === 0, 'the rail has its chapters and no freshness dots');

  console.log('== grid');
  // bring the top of the grid just under the header; on a short screen the readout's resting place is then below the fold
  await cdp.eval(`(() => { const e = document.querySelector('.st-ty'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 110); })()`);
  await cdp.sleep(700);
  expect(reqs.length === 0, 'theme-years.js not fetched before the grid is touched');
  const cellSel = `document.querySelectorAll('.st-ty-row:not(.st-ty-head):not(.st-ty-axis) .st-ty-cells')[1].children[5]`;
  await cdp.eval(`(() => { const c = ${cellSel}; c.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); })()`);
  await cdp.sleep(300);
  const rd = await cdp.eval(`(() => { const e = document.querySelector('.st-ty-read'); const r = e.getBoundingClientRect(); const g = document.querySelector('.st-ty').getBoundingClientRect();
    return { text: e.textContent, live: e.hasAttribute('data-live'), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, gridBottom: Math.round(g.bottom), pos: getComputedStyle(e).position }; })()`);
  expect(rd.live && /%/.test(rd.text), 'hover fills the readout: "' + rd.text.trim().slice(0, 120) + '"');
  expect(rd.bottom <= rd.vh && rd.top >= 0, 'the readout is on screen (' + rd.top + '–' + rd.bottom + ' of ' + rd.vh + '; grid ends at ' + rd.gridBottom + ', ' + rd.pos + ')');
  expect(await cdp.waitFor('!!window.ROTATION_THEME_YEARS', 20000) && reqs.length === 1, 'theme-years.js fetched once, on first touch');
  await cdp.sleep(400);
  const rd2 = await cdp.eval("document.querySelector('.st-ty-read').textContent");
  expect(/carried it, most of all/.test(rd2), 'the readout names the song behind the cell: "' + rd2.trim().slice(0, 170) + '"');
  expect((await n('.st-ty-axis .st-ty-cells span[data-on]')) === 1 && (await n('.st-ty-row[data-on="true"]')) === 1, 'the hovered row and year light up');
  await shot('1-hover');

  console.log('== pinned');
  await cdp.eval(`(${cellSel}).click()`);
  await cdp.sleep(500);
  const pin = await cdp.eval(`(() => { const e = document.querySelector('.st-ty-pin'); if (!e) return null; return { title: e.querySelector('.st-ty-pin-t').textContent, sub: e.querySelector('.st-ty-pin-s').textContent,
    bars: e.querySelectorAll('.st-ty-bars button').length, songs: e.querySelectorAll('.st-ty-song').length, readings: e.querySelectorAll('.st-ty-song .st-ty-song-m').length }; })()`);
  expect(pin && pin.songs >= 1 && pin.bars >= 8, pin ? 'pinned panel: "' + pin.title + '" · ' + pin.bars + ' year bars · ' + pin.songs + ' songs, ' + pin.readings + ' with a reading' : 'no pinned panel');
  await cdp.eval(`document.querySelector('.st-ty-pin').scrollIntoView({ block: 'center' })`);
  await cdp.sleep(500);
  await shot('2-pinned');
  await cdp.eval(`document.querySelectorAll('.st-ty-bars button')[2].click()`);
  await cdp.sleep(400);
  const t2 = await cdp.eval("document.querySelector('.st-ty-pin-t').textContent");
  expect(pin && t2 !== pin.title, 'a year bar walks the pin: "' + t2 + '"');
  expect((await n('.st-ty-cells > i[style*="var(--accent)"]')) === 1, 'exactly one cell wears the pin');
  await cdp.eval(`document.querySelector('.st-ty-pin-x').click()`);
  await cdp.sleep(300);
  expect((await n('.st-ty-pin')) === 0, 'the close button puts the panel away');
  const over = await cdp.eval('document.documentElement.scrollWidth - innerWidth');
  expect(over <= 1, 'no sideways page scroll (' + over + 'px)');

  if (errors.length) { console.log('PAGE ERRORS:'); for (const e of errors.slice(0, 8)) console.log('  ' + String(e).slice(0, 300)); }
  console.log(fails.length || errors.length ? 'FAILED: ' + fails.length + ' expectation(s), ' + errors.length + ' page error(s)' : 'all theme-grid checks passed at ' + W + 'px');
  cdp.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
