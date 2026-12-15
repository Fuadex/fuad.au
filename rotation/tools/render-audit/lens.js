// Rendered audit: the Time page lenses.
// Usage: node lens.js <width> <height> <outDir>
// Walks the lens bar the way a reader would and checks, at each step, what the page actually shows:
//   1. the default view fetches no lens data and its cell colours are recorded;
//   2. picking Genre fetches calendar-lens.js once, shows the family pills, recolours the grid;
//   3. picking a family unfolds its subgenres and dims every other day;
//   4. picking a subgenre narrows again;
//   5. a clicked day opens the popup with its genre strip, and the lists follow the isolated genre;
//   6. picking Themes fetches its own file once (and not the genre one again), shows the theme
//      pills, recolours the grid; isolating a theme leaves one hue, fetches theme-songs.js and
//      filters the popup's lists;
//   7. back on Plays the grid is colour-for-colour what it was in step 1;
//   8. hovering 150 cells costs about the same in a lens as in the default view;
//   9. on a phone the family, subgenre and theme rows scroll sideways and the page does not;
//  10. the Gigs overlay rings show nights without a fetch and without touching a cell colour; the
//      Culture overlay fetches its file once and dots the days; a kind can be switched off; the
//      hover line and the popup name what was seen; marks stay on top of a lens; off means gone;
//  11. hovering a year's mix column opens the breakdown box, inside the viewport, with a row per
//      block; the overlays state what they found (one sentence each), the popup rows carry the
//      soundtrack and what played after, and the soundtrack filter narrows the dots;
//  12. with the page scrolled well down, hovering a day with a mouse puts the day tip beside the
//      cell, inside the viewport, and it is still at the pointer after a real wheel scroll;
//  13. New, Sound and Age share one file fetched once; each recolours the grid, states a finding,
//      and turns the year column into a bar whose box shows twelve months; Sound's axes switch;
//      Artist fetches the active-day file, lights one artist's days, takes a typed query, and
//      filters the popup's lists to that artist;
//  14. the bottom scrubber takes the lens's colours in both of its views, is mark-for-mark its
//      old self back on Plays, and a switch to a loaded lens repaints grid and strip quickly.
// A PNG is written at each step. Exits non-zero on a failed expectation or a page error.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4] || 'shots/lens';
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], lensReqs = [], themeReqs = [], songReqs = [], cultReqs = [], dayReqs = [], adReqs = [], fails = [];
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    if (m.method === 'Network.requestWillBeSent' && /calendar-lens\.js/.test(m.params.request.url)) lensReqs.push(m.params.request.url);
    if (m.method === 'Network.requestWillBeSent' && /calendar-lens-theme\.js/.test(m.params.request.url)) themeReqs.push(m.params.request.url);
    if (m.method === 'Network.requestWillBeSent' && /theme-songs\.js/.test(m.params.request.url)) songReqs.push(m.params.request.url);
    if (m.method === 'Network.requestWillBeSent' && /calendar-culture\.js/.test(m.params.request.url)) cultReqs.push(m.params.request.url);
    if (m.method === 'Network.requestWillBeSent' && /calendar-lens-day\.js/.test(m.params.request.url)) dayReqs.push(m.params.request.url);
    if (m.method === 'Network.requestWillBeSent' && /artist-days\.js/.test(m.params.request.url)) adReqs.push(m.params.request.url);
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
  expect((await cdp.eval("document.querySelectorAll('.tl-lens .tl-pill:not(.tl-mark)').length")) === 7, 'seven lens pills at rest');
  expect((await cdp.eval("document.querySelector('.tl-lens .tl-pill[data-on=\"true\"]').textContent")) === 'Plays', 'Plays is the lens the page opens on');
  expect(lensReqs.length + themeReqs.length + songReqs.length === 0, 'no lens file fetched in the default view');
  // every mark of the bottom scrubber, as drawn
  const strip = () => cdp.eval(`[...document.querySelectorAll('.bc-svg line, .bc-svg rect')].map(e => (e.getAttribute('stroke') || '') + '/' + (e.getAttribute('fill') || '') + '/' + (e.getAttribute('height') || '')).join('|')`);
  const stripHues = (v) => new Set(v.split('|').map(c => (c.match(/oklch\([\d.]+ [\d.]+ ([\d.]+)\)/) || [])[1]).filter(Boolean)).size;
  const stripView = (name) => cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().toLowerCase() === ${JSON.stringify(name)}); if (b) b.click(); return !!b; })()`);
  await cdp.waitFor("document.querySelectorAll('.bc-svg line, .bc-svg rect').length > 3000", 30000);
  const stripBase = await strip();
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
  const stripG = await strip();
  expect(stripG !== stripBase && stripHues(stripG) >= 6, 'the scrubber takes the lens colours (' + stripHues(stripG) + ' hues along it)');
  if (await stripView('barcode')) {
    await cdp.sleep(400);
    const stripB = await strip();
    expect(stripB !== stripG && stripHues(stripB) >= 6, 'and in its barcode view (' + stripHues(stripB) + ' hues)');
    await shot('2b-genre-barcode');
    await stripView('horizon');
    await cdp.sleep(400);
  }
  expect((await cdp.eval("document.querySelectorAll('.tl-yr-seg').length")) > 20, 'year-mix column drawn');
  // hover a year's column: the breakdown box opens beside it, inside the viewport
  const yearBox = async (label) => {
    await cdp.sleep(350);   // let any scroll event from the step before land first: a scroll closes the box, by design
    await cdp.eval(`(() => { const g = document.querySelectorAll('.tl-yr')[3]; g.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); g.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, pointerType: 'mouse' })); })()`);
    await cdp.sleep(350);
    const b = await cdp.eval(`(() => { const e = document.querySelector('.tl-yrbox'); if (!e) return null; const r = e.getBoundingClientRect(); return { rows: e.querySelectorAll('.tl-yrbox-r, .tl-yrbox-m span').length, claim: e.querySelector('.tl-yrbox-c').textContent, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, w: Math.round(r.width), h: Math.round(r.height), side: e.getAttribute('data-side'), room: innerWidth - document.querySelectorAll('.tl-yr')[3].getBoundingClientRect().right >= r.width + 22, clear: r.left >= document.querySelectorAll('.tl-yr')[3].getBoundingClientRect().right || r.right <= document.querySelectorAll('.tl-yr')[3].getBoundingClientRect().left }; })()`);
    if (b) expect(b.clear && (b.side === 'right') === b.room, label + ' year box sits to the ' + b.side + ' of its column (room on the right: ' + b.room + ') and clear of it');
    expect(b && b.rows >= 5 && b.inside, label + ' year box: ' + (b ? b.rows + ' rows, ' + b.w + 'x' + b.h + (b.inside ? '' : ' OUTSIDE THE VIEWPORT') + ' — "' + b.claim.trim().slice(0, 110) + '"' : 'did not open'));
    await shot('box-' + label);
    await cdp.eval(`(() => { const g = document.querySelectorAll('.tl-yr')[3]; g.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body })); g.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false, pointerType: 'mouse' })); })()`);
    await cdp.sleep(250);
    expect((await cdp.eval("document.querySelectorAll('.tl-yrbox').length")) === 0, label + ' year box closes when the pointer leaves');
  };
  await yearBox('genre');
  // THE DAY TIP, WITH REAL INPUT. Synthetic pointer events passed a version that a real mouse broke:
  // a wheel scroll dropped the tip and nothing brought it back. So this drives the browser's own
  // mouse — move onto a cell, wheel the page, nudge a pixel — and asks each time whether a tip is
  // on screen within reach of the pointer.
  if (W >= 700) {
    await cdp.eval('window.scrollTo(0, 900)');
    await cdp.sleep(500);
    const pt = await cdp.eval(`(() => { const cs = [...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => { const q = r.getBoundingClientRect(); return /^oklch/.test(r.getAttribute('fill') || '') && q.top > 300 && q.bottom < innerHeight - 260 && q.left > 0 && q.right < innerWidth; });
      const q = cs[Math.floor(cs.length / 2)].getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })()`);
    const tipNear = () => cdp.eval(`(() => { const e = document.querySelector('.tl-tip'); if (!e || getComputedStyle(e).visibility !== 'visible') return null; const r = e.getBoundingClientRect();
      return { text: e.textContent.slice(0, 80), inside: r.left >= 0 && r.top >= 60 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, dx: Math.round(Math.abs((r.left + r.right) / 2 - ${pt.x})), dy: Math.round(Math.min(Math.abs(r.bottom - ${pt.y}), Math.abs(r.top - ${pt.y}))),
        lineOnScreen: document.querySelector('.cal-detail').getBoundingClientRect().bottom > 70 }; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, pointerType: 'mouse' });
    await cdp.sleep(400);
    let tip = await tipNear();
    expect(tip && tip.inside && tip.dx <= 165 && tip.dy <= 24, 'real mouse, page scrolled down: the day tip is at the pointer' + (tip ? ' (' + tip.dx + ',' + tip.dy + 'px off; readout line ' + (tip.lineOnScreen ? 'on' : 'off') + ' screen): "' + tip.text + '"' : ': no tip'));
    await shot('tip');
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: pt.x, y: pt.y, deltaX: 0, deltaY: 260 });
    await cdp.sleep(900);
    tip = await tipNear();
    expect(tip && tip.inside && tip.dx <= 165 && tip.dy <= 24, 'after a wheel scroll with the pointer left where it is, a tip is still at the pointer' + (tip ? ' (' + tip.dx + ',' + tip.dy + 'px off): "' + tip.text + '"' : ': no tip'));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x + 1, y: pt.y + 1, pointerType: 'mouse' });
    await cdp.sleep(300);
    tip = await tipNear();
    expect(tip && tip.inside && tip.dy <= 24, 'and after a one-pixel nudge');
    await shot('tip-after-wheel');
    // off the grid: gone
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 40, y: 400, pointerType: 'mouse' });
    await cdp.sleep(300);
    expect((await tipNear()) === null, 'the tip goes when the pointer leaves the grid');
  }
  await cdp.eval('window.scrollTo(0, 0)');
  await cdp.sleep(400);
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
  // a row scrolls sideways when it is wider than its box and takes a scroll offset
  const scrolls = (sel) => cdp.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return 'missing'; if (e.scrollWidth <= e.clientWidth + 1) return 'fits'; e.scrollLeft = 160; const ok = e.scrollLeft > 100; e.scrollLeft = 0; return ok ? 'scrolls' : 'stuck'; })()`);
  if (W < 700) {
    expect((await scrolls('.tl-cats')) === 'scrolls', 'phone: the family row scrolls sideways');
    const sub = await scrolls('.tl-subs');
    expect(sub === 'scrolls', 'phone: the subgenre row scrolls sideways (' + sub + ')');
  }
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

  console.log('== themes');
  await click('.tl-lens .tl-pill', 2);
  expect(await cdp.waitFor("document.querySelectorAll('.tl-cats .tl-pill').length > 20", 20000), 'theme pills appear');
  await cdp.sleep(600);
  expect(themeReqs.length === 1 && lensReqs.length === 1, 'calendar-lens-theme.js fetched once, the genre file not again');
  expect(songReqs.length === 0, 'theme-songs.js not fetched until a theme is isolated');
  expect((await cdp.eval("document.querySelectorAll('.tl-subwrap').length")) === 0, 'no subgenre row in the themes lens');
  const tHues = await hueCount(), tLit = await lit();
  expect(tHues >= 8 && tLit > 3000, tHues + ' theme hues on the grid, ' + tLit + ' days lit');
  await hoverCost();
  const tNote = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/leads|none of it read/.test(tNote || ''), 'hover readout names the theme: "' + (tNote || '').slice(0, 120) + '"');
  const tKey = await cdp.eval("(document.querySelector('.tl-mix-key') || {}).textContent");
  expect(/read plays/.test(tKey || ''), 'the popup strip is of read plays: "' + (tKey || '').slice(0, 130) + '"');
  if (W < 700) expect((await scrolls('.tl-cats')) === 'scrolls', 'phone: the theme row scrolls sideways');
  await yearBox('themes');
  await shot('7-themes');
  await click('.tl-cats .tl-pill', 0);
  await cdp.sleep(600);
  const thName = await cdp.eval("document.querySelector('.tl-cats .tl-pill[data-on=\"true\"]').childNodes[1].textContent");
  const thLit = await lit();
  expect(thLit < tLit && thLit > 0 && (await hueCount()) === 1, thName + ': ' + thLit + ' of ' + tLit + ' days lit, one hue');
  expect(await cdp.waitFor('window.ROTATION_THEME_SONGS && true', 20000) && songReqs.length === 1, 'theme-songs.js fetched once a theme is isolated');
  await cdp.sleep(600);
  const names = () => cdp.eval("[...document.querySelectorAll('.cal-float .cal-nm, .cal-float .cal-gtile-title')].map(e => e.textContent).slice(0, 6).join(' / ')");
  const tRows = await cdp.eval("document.querySelectorAll('.cal-float .cal-row, .cal-float .cal-gtile').length"), tNames = await names();
  await shot('8-theme-isolated');
  await click('.tl-clear');
  await cdp.sleep(500);
  const aNames = await names();
  expect(tRows > 0 && tNames !== aNames, 'popup lists follow the theme: "' + tNames.slice(0, 90) + '" vs all "' + aNames.slice(0, 90) + '"');

  console.log('== one-number lenses');
  const claim = () => cdp.eval("(document.querySelector('.tl-claim') || {}).textContent || ''");
  expect(dayReqs.length === 0, 'calendar-lens-day.js not fetched before its lenses are picked');
  await click('.tl-lens .tl-pill', 4);
  expect(await cdp.waitFor("/exploratory|first heard/.test((document.querySelector('.tl-claim') || {}).textContent || '')", 20000), 'New states a finding: "' + (await claim()).trim().slice(0, 190) + '"');
  await cdp.sleep(400);
  const nLit = await lit();
  expect(dayReqs.length === 1 && nLit > 3000 && (await hueCount()) === 1 && (await fills()) !== base, 'New: one fetch, ' + nLit + ' days lit, one hue');
  await hoverCost();
  const nNote = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/new in the last 90 days|all familiar|first year/.test(nNote || ''), 'New hover: "' + (nNote || '').slice(0, 150) + '"');
  const nKey = await cdp.eval("(document.querySelector('.tl-mix-one') || {}).textContent");
  expect(/% new/.test(nKey || ''), 'New popup line: "' + (nKey || '').slice(0, 130) + '"');
  await yearBox('new');
  await shot('12-new');
  await click('.tl-lens .tl-pill', 5);
  expect(await cdp.waitFor("/usual energy/.test((document.querySelector('.tl-claim') || {}).textContent || '')", 15000), 'Sound states a finding: "' + (await claim()).trim().slice(0, 190) + '"');
  await cdp.sleep(300);
  const eFills = await fills();
  expect((await cdp.eval("document.querySelectorAll('.tl-cats .tl-pill').length")) === 4 && (await hueCount()) === 2, 'Sound: four axes, a two-hue diverging grid');
  await shot('13-sound-energy');
  await click('.tl-cats .tl-pill', 1);
  await cdp.sleep(400);
  expect((await fills()) !== eFills && /usual mood/.test(await claim()), 'the mood axis recolours and restates: "' + (await claim()).trim().slice(0, 150) + '"');
  await yearBox('sound');
  await click('.tl-lens .tl-pill', 6);
  expect(await cdp.waitFor("/years? old/.test((document.querySelector('.tl-claim') || {}).textContent || '')", 15000), 'Age states a finding: "' + (await claim()).trim().slice(0, 190) + '"');
  await cdp.sleep(300);
  const aH = await hueCount();
  expect(aH >= 6 && dayReqs.length === 1, 'Age: ' + aH + ' hues along the ramp, still one fetch of the day file');
  await hoverCost();
  const aNote = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/typical release \d{4}/.test(aNote || ''), 'Age hover: "' + (aNote || '').slice(0, 140) + '"');
  await yearBox('age');
  await shot('14-age');
  await click('.tl-lens .tl-pill', 3);
  expect(await cdp.waitFor("/first played/.test((document.querySelector('.tl-claim') || {}).textContent || '')", 20000), 'Artist states a finding: "' + (await claim()).trim().slice(0, 210) + '"');
  await cdp.sleep(400);
  const arLit = await lit(), c1 = await claim();
  expect(adReqs.length <= 1 && arLit > 20 && arLit < nLit && (await cdp.eval("!!document.querySelector('.tl-in')")), 'Artist: ' + arLit + ' days lit for the most-played artist, a look-up field, ' + adReqs.length + ' fetch');
  const arKey = await cdp.eval("(document.querySelector('.tl-mix-one') || {}).textContent");
  expect(/lists filtered to/.test(arKey || ''), 'Artist popup line: "' + (arKey || '').slice(0, 130) + '"');
  await yearBox('artist');
  // type into the look-up the way a reader would (React reads the native value)
  await cdp.eval(`(() => { const e = document.querySelector('.tl-in'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'mel'); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await cdp.sleep(400);
  const sug = await cdp.eval("[...document.querySelectorAll('.tl-artist .tl-pill')].map(b => b.childNodes[1].textContent)");
  expect(sug.length >= 2 && sug.slice(1).every(n => /mel/i.test(n)), 'typing "mel" narrows the suggestions: ' + sug.slice(0, 6).join(' · '));
  await click('.tl-artist .tl-pill', 1);
  await cdp.sleep(500);
  const c2 = await claim();
  expect(c2 !== c1 && /first played/.test(c2) && (await lit()) !== arLit, 'picking one moves the lens: "' + c2.trim().slice(0, 170) + '"');
  if (W < 700) expect((await scrolls('.tl-artist')) !== 'stuck', 'phone: the artist row scrolls sideways');
  await shot('15-artist');

  console.log('== back to plays');
  await click('.tl-lens .tl-pill', 0);
  await cdp.sleep(500);
  const back = await fills();
  // the selected day keeps its outline but fills are what they were
  expect(back === base, 'the default grid is colour-for-colour what it was');
  expect((await strip()) === stripBase, 'the scrubber is mark-for-mark what it was');
  // a switch to a lens whose data is already loaded: grid and strip repaint together
  const sw = await cdp.eval(`(async () => { const b = document.querySelectorAll('.tl-lens .tl-pill'); const two = () => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q)));
    const out = []; for (const i of [1, 2, 6]) { const t0 = performance.now(); b[i].click(); await two(); out.push(Math.round(performance.now() - t0)); } b[0].click(); await two(); return out; })()`);
  expect(Math.max(...sw) < 600, 'switching lens repaints grid and scrubber in ' + sw.join(' / ') + ' ms (genre / themes / age)');
  await cdp.sleep(400);
  expect((await cdp.eval("document.querySelectorAll('.tl-cats').length")) === 0, 'family row gone');
  expect((await cdp.eval("document.querySelectorAll('.tl-mix').length")) === 0, 'no genre strip in the default popup');
  expect(lensReqs.length === 1 && themeReqs.length === 1 && songReqs.length === 1, 'each lens file was fetched exactly once');
  const over = await cdp.eval("document.documentElement.scrollWidth - innerWidth");
  expect(over <= 1, 'no sideways page scroll (' + over + 'px)');
  await shot('7-plays-again');

  console.log('== overlays');
  const n = (sel) => cdp.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  expect((await n('.tl-mark')) === 2 && (await n('.tl-m-gig, .tl-m-cult')) === 0, 'two overlay toggles, no marks at rest');
  await click('.tl-mark', 0);
  await cdp.sleep(500);
  const rings = await n('.tl-m-gig');
  expect(rings >= 20, rings + ' gig nights ringed');
  expect((await fills()) === base, 'the rings leave every cell colour alone');
  expect(cultReqs.length === 0, 'calendar-culture.js not fetched for the gigs overlay');
  // hover, then click, the cell under the last ring (the earliest year on screen)
  const cellUnderRing = `(() => { const r = [...document.querySelectorAll('.tl-m-gig')].pop(); const x = +r.getAttribute('x') + 0.6, y = +r.getAttribute('y') + 0.6;
    return [...document.querySelectorAll('.cal-heatleft svg > g > rect')].find(c => !c.firstElementChild && Math.abs(+c.getAttribute('x') - x) < 0.01 && Math.abs(+c.getAttribute('y') - y) < 0.01); })()`;
  await cdp.eval(`(() => { const c = ${cellUnderRing}; c.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); c.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false })); })()`);
  await cdp.sleep(300);
  const gNote = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/ saw /.test(gNote || ''), 'hover readout names the show: "' + (gNote || '').slice(0, 170) + '"');
  const gClaim = await cdp.eval("[...document.querySelectorAll('.tl-claim')].map(e => e.textContent).join(' | ')");
  expect(/shows where the plays/.test(gClaim), 'the gigs overlay states what it found: "' + gClaim.slice(0, 190) + '"');
  await cdp.eval(`(${cellUnderRing}).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
  expect(await cdp.waitFor("!!document.querySelector('.tl-also')", 15000), 'the popup lists what else happened in the period');
  const also = await cdp.eval("(document.querySelector('.tl-also') || {}).textContent");
  expect(/gig/.test(also || ''), 'popup: "' + (also || '').slice(0, 130) + '"');
  const gx = await cdp.eval("[...document.querySelectorAll('.tl-also-row[data-kind=gig] .tl-also-x')].map(e => e.textContent)[0] || ''");
  expect(/month before/.test(gx), 'popup gig row carries the show\'s effect: "' + gx.slice(0, 120) + '"');
  await shot('9-gigs');
  await click('.tl-mark', 1);
  expect(await cdp.waitFor("document.querySelectorAll('.tl-m-cult').length > 300", 20000), 'Culture days dotted');
  await cdp.sleep(400);
  const dots = await n('.tl-m-cult');
  expect(cultReqs.length === 1, 'calendar-culture.js fetched once');
  expect((await n('.tl-kinds .tl-pill')) === 5, 'four Culture kinds and the soundtrack filter');
  const cClaim = await cdp.eval("[...document.querySelectorAll('.tl-claim')].map(e => e.textContent).pop() || ''");
  expect(/soundtrack you have played/.test(cClaim), 'the Culture overlay states what it found: "' + cClaim.slice(0, 200) + '"');
  const sDots = await n('.tl-m-cult[data-s]');
  expect(sDots > 10 && sDots < dots, sDots + ' of ' + dots + ' dotted days carry a played soundtrack (accent dots)');
  const cx = await cdp.eval("[...document.querySelectorAll('.tl-also-row[data-kind=cult] .tl-also-x')].map(e => e.textContent).join(' | ')");
  expect(/that day and the two after/.test(cx), 'popup Culture rows carry what played after: "' + cx.slice(0, 170) + '"');
  await click('.tl-kinds .tl-pill', 4);
  await cdp.sleep(400);
  expect((await n('.tl-m-cult')) === sDots, 'the soundtrack filter leaves only those ' + sDots + ' days');
  // hover one of them: the readout says when the soundtrack was played against the watch date
  await cdp.eval(`(() => { const c = [...document.querySelectorAll('.tl-m-cult[data-s]')].pop(); const x = +c.getAttribute('cx') - 4.5, y = +c.getAttribute('cy') - 4.5;
    const cell = [...document.querySelectorAll('.cal-heatleft svg > g > rect')].find(r => Math.abs(+r.getAttribute('x') - x) < 0.01 && Math.abs(+r.getAttribute('y') - y) < 0.01);
    cell.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); cell.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false })); })()`);
  await cdp.sleep(300);
  const sNote = await cdp.eval("(document.querySelector('.cal-detail') || {}).textContent");
  expect(/its soundtrack/.test(sNote || ''), 'hover readout ties the entry to its soundtrack: "' + (sNote || '').slice(0, 220) + '"');
  await shot('10b-soundtrack-only');
  await click('.tl-kinds .tl-pill', 4);
  await cdp.sleep(400);
  await click('.tl-kinds .tl-pill', 0);
  await cdp.sleep(400);
  const dotsLess = await n('.tl-m-cult');
  await click('.tl-kinds .tl-pill', 0);
  await cdp.sleep(400);
  expect(dotsLess < dots && (await n('.tl-m-cult')) === dots, dots + ' days dotted; ' + dotsLess + ' with films off; back to ' + dots);
  if (W < 700) { const k = await scrolls('.tl-kinds'); expect(k !== 'stuck' && k !== 'missing', 'phone: the Culture kinds row ' + k); }
  await shot('10-gigs-culture');
  await click('.tl-lens .tl-pill', 1);
  await cdp.waitFor("document.querySelectorAll('.tl-cats .tl-pill').length > 5", 20000);
  await cdp.sleep(500);
  expect((await n('.tl-m-gig')) === rings && (await n('.tl-m-cult')) === dots, 'the marks stay on top of the genre lens');
  await shot('11-marks-on-genre');
  await click('.tl-lens .tl-pill', 0);
  await click('.tl-mark', 0); await click('.tl-mark', 1);
  await cdp.sleep(500);
  expect((await n('.tl-m-gig, .tl-m-cult, .tl-also, .tl-kinds, .tl-claim')) === 0 && (await fills()) === base, 'switched off, nothing of the overlays is left');
  expect((await cdp.eval('document.documentElement.scrollWidth - innerWidth')) <= 1, 'still no sideways page scroll');

  if (errors.length) { console.log('PAGE ERRORS:'); for (const e of errors.slice(0, 8)) console.log('  ' + String(e).slice(0, 300)); }
  console.log(fails.length || errors.length ? 'FAILED: ' + fails.length + ' expectation(s), ' + errors.length + ' page error(s)' : 'all lens checks passed at ' + W + 'px');
  cdp.close();
  process.exit(fails.length || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
