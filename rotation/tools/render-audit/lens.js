// Rendered audit: the Time page lenses.
// Usage: node lens.js <width> <height> <outDir>
// Walks the lens bar the way a reader would and checks, at each step, what the page actually shows:
//   1. the default view fetches no lens data and its cell colours are recorded;
//   2. picking Genre fetches calendar-lens.js once, shows the family pills, recolours the grid;
//   3. picking a family unfolds its subgenres and dims every other day;
//   4. picking a subgenre narrows again;
//   5. a clicked day opens the popup with its genre strip, and the lists follow the isolated genre;
//   6. back on Plays the grid is colour-for-colour what it was in step 1;
//   7. hovering 150 cells costs about the same in a lens as in the default view.
// A PNG is written at each step. Exits non-zero on a failed expectation or a page error.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/lens';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], lensReqs = [], fails = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    if (m.method === 'Network.requestWillBeSent' && /calendar-lens\.js/.test(m.params.request.url)) lensReqs.push(m.params.request.url);
  });
  const expect = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#calendar' });
  if (!await cdp.waitFor("document.querySelectorAll('.cal-heatleft svg rect').length > 3000", 90000)) { console.log('no heatmap'); process.exit(1); }
  await cdp.sleep(2500);
  const shot = async (name) => {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64'));
  };
  // day cells only: the year-mix column is made of rects too, told apart by their <title> child
  const fills = () => cdp.eval(`[...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => !r.firstElementChild).map(r => r.getAttribute('fill')).join('|')`);
  const hueCount = () => cdp.eval(`new Set([...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => !r.firstElementChild).map(r => (r.getAttribute('fill') || '').split(' ')[2]).filter(Boolean)).size`);
  const lit = () => cdp.eval(`[...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => !r.firstElementChild).filter(r => /^oklch/.test(r.getAttribute('fill') || '')).length`);
  const click = (sel, nth = 0) => cdp.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${nth}]; if (!e) return false; e.click(); return true; })()`);
  const hoverCost = () => cdp.eval(`(async () => {
    const rs = [...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => !r.firstElementChild).filter(r => r.getAttribute('width') === '9').slice(2000, 2150);
    const t0 = performance.now();
    for (const r of rs) { r.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); r.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false })); await new Promise(q => requestAnimationFrame(q)); }
    return Math.round((performance.now() - t0) / rs.length * 10) / 10;
  })()`);

  console.log('== default (' + W + 'px)');
  const base = await fills();
  expect((await cdp.eval("document.querySelectorAll('.tl-lens .tl-pill').length")) === 2, 'two lens pills at rest');
  expect((await cdp.eval("document.querySelector('.tl-lens .tl-pill[data-on=\"true\"]').textContent")) === 'Plays', 'Plays is the lens the page opens on');
  expect(lensReqs.length === 0, 'calendar-lens.js not fetched in the default view');
  const costBase = await hoverCost();
  await shot('1-default');

  console.log('== genre');
  await click('.tl-lens .tl-pill', 1);
  expect(await cdp.waitFor("document.querySelectorAll('.tl-cats .tl-pill').length > 5", 20000), 'family pills appear');
  await cdp.sleep(500);
  expect(lensReqs.length === 1, 'calendar-lens.js fetched once (' + lensReqs.length + ')');
  const nFam = await cdp.eval("document.querySelectorAll('.tl-cats .tl-pill').length");
  const hues = await hueCount(), litAll = await lit();
  expect(hues >= 6, hues + ' distinct hues on the grid, ' + nFam + ' families, ' + litAll + ' days lit');
  expect((await fills()) !== base, 'the grid recoloured');
  expect((await cdp.eval("document.querySelectorAll('.cal-heatleft svg > g > rect > title').length")) > 20, 'year-mix column drawn');
  const costLens = await hoverCost();
  expect(costLens < costBase * 1.6 + 4, 'hover cost per cell: default ' + costBase + 'ms, genre ' + costLens + 'ms');
  const note = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/%/.test(note || ''), 'hover readout names the genre: "' + (note || '').slice(0, 110) + '"');
  await shot('2-genre');

  console.log('== one family');
  await click('.tl-cats .tl-pill', 0);
  await cdp.sleep(700);
  const famName = await cdp.eval("document.querySelector('.tl-cats .tl-pill[data-on=\"true\"]').childNodes[1].textContent");
  const nSub = await cdp.eval("document.querySelectorAll('.tl-subs .tl-pill').length");
  expect(nSub > 0, famName + ' unfolds ' + nSub + ' subgenres');
  expect((await cdp.eval("document.querySelector('.tl-subwrap').getBoundingClientRect().height")) > 10, 'the subgenre row has height');
  const litFam = await lit();
  expect(litFam < litAll && litFam > 0, 'isolating dims the rest: ' + litFam + ' of ' + litAll + ' days lit');
  expect((await hueCount()) === 1, 'one hue on the grid');
  await shot('3-family');

  console.log('== one subgenre');
  await click('.tl-subs .tl-pill', 0);
  await cdp.sleep(400);
  const subName = await cdp.eval("document.querySelector('.tl-subs .tl-pill[data-on=\"true\"]').childNodes[1].textContent");
  const litSub = await lit();
  expect(litSub <= litFam && litSub > 0, subName + ': ' + litSub + ' days lit');
  await shot('4-subgenre');

  console.log('== popup');
  // back to the family, then open the busiest lit day's popup
  await click('.tl-subs .tl-pill', 0);
  await cdp.sleep(300);
  await cdp.eval(`(() => { const rs = [...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => !r.firstElementChild).filter(r => /^oklch/.test(r.getAttribute('fill') || '') && r.getAttribute('width') === '9'); rs[Math.floor(rs.length * 0.6)].dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
  expect(await cdp.waitFor("!!document.querySelector('.tl-mix')", 20000), 'the popup carries a genre strip');
  await cdp.sleep(1500);
  const key = await cdp.eval("(document.querySelector('.tl-mix-key') || {}).textContent");
  expect(/lists filtered to/.test(key || ''), 'the popup says its lists are filtered: "' + (key || '').slice(0, 120) + '"');
  const rowsFiltered = await cdp.eval("document.querySelectorAll('.cal-float .cal-row, .cal-float .cal-gtile, .cal-ov .cal-row, .cal-ov .cal-gtile').length");
  await shot('5-popup-family');
  await click('.tl-clear');
  await cdp.sleep(500);
  const rowsAll = await cdp.eval("document.querySelectorAll('.cal-float .cal-row, .cal-float .cal-gtile, .cal-ov .cal-row, .cal-ov .cal-gtile').length");
  expect(rowsAll >= rowsFiltered, 'lists: ' + rowsFiltered + ' rows filtered, ' + rowsAll + ' with all genres');
  await shot('6-popup-all');

  console.log('== back to plays');
  await click('.tl-lens .tl-pill', 0);
  await cdp.sleep(500);
  const back = await fills();
  // the selected day keeps its outline but fills are what they were
  expect(back === base, 'the default grid is colour-for-colour what it was');
  expect((await cdp.eval("document.querySelectorAll('.tl-cats').length")) === 0, 'family row gone');
  expect((await cdp.eval("document.querySelectorAll('.tl-mix').length")) === 0, 'no genre strip in the default popup');
  expect(lensReqs.length === 1, 'still one lens fetch');
  const over = await cdp.eval("document.documentElement.scrollWidth - innerWidth");
  expect(over <= 1, 'no sideways page scroll (' + over + 'px)');
  await shot('7-plays-again');

  if (errors.length) { console.log('PAGE ERRORS:'); for (const e of errors.slice(0, 8)) console.log('  ' + String(e).slice(0, 300)); }
  console.log(fails.length || errors.length ? 'FAILED: ' + fails.length + ' expectation(s), ' + errors.length + ' page error(s)' : 'all lens checks passed at ' + W + 'px');
  cdp.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
