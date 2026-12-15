// Rendered audit, performance: where the Time page's time goes.
// Usage: node profile.js
// For the default lens and the Genre lens, in each of the scrubber's two views, it drives the browser's own
// mouse through 30 wheel scrolls, 40 hovers along the scrubber and 40 hovers across the grid under a
// trace, and prints the milliseconds spent in script, style, layout, pre-paint, paint, raster and
// layerize. Compare rows: a view or a lens that costs more shows up in one column, and the column
// says what kind of cost it is.
// First use (2026-12-16): the barcode view spent six times the horizon view's time in LAYERIZE —
// every one of its ~5,800 lines carried its own opacity, which makes each a transparency group.
// TRAP THIS SCRIPT ONCE FELL INTO: the grid hovers must stay ON the grid. A start cell picked from
// the middle of the DOM order can sit near the right edge, and twenty steps later the pointer is
// over the Rhythm card; the run then measures hovers that never landed and reads as fast. The start
// cell is taken from the left of the grid, and each row prints how many hovers the page registered.
(async () => {
  const cdp = await require('./cdp.js')(9333);
  let trace = [];
  cdp.on(m => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
  const traceDone = () => new Promise(res => { const h = (m) => { if (m.method === 'Tracing.tracingComplete') res(); }; cdp.on(h); });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#calendar' });
  await cdp.waitFor("document.querySelectorAll('.cal-heatleft svg rect').length > 3000 && document.querySelectorAll('.bc-svg line, .bc-svg rect').length > 3000", 90000);
  await cdp.sleep(2500);
  const setView = (name) => cdp.eval(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim().toLowerCase() === ${JSON.stringify(name)}); b.click(); })()`);
  const stripBox = () => cdp.eval(`(() => { const r = document.querySelector('.bc-svg').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const cell = () => cdp.eval(`(() => { const cs = [...document.querySelectorAll('.cal-heatleft svg > g > rect')].filter(r => { const b = r.getBoundingClientRect(); return b.width > 3 && b.width < 14 && b.top > 320 && b.bottom < innerHeight - 200 && b.left > 300 && b.left < 330; }); const b = cs[0].getBoundingClientRect(); return { x: b.left + 4, y: b.top + 4 }; })()`);
  // run fn under a trace; return ms by event name, plus the wall time
  const traced = async (fn) => {
    trace = [];
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'gpu'] } });
    const t0 = Date.now(); await fn(); const wall = Date.now() - t0;
    const done = traceDone(); await cdp.send('Tracing.end'); await done;
    const by = {};
    for (const e of trace) { if (e.ph !== 'X' || !e.dur) continue; by[e.name] = (by[e.name] || 0) + e.dur / 1000; }
    const pick = (...ks) => Math.round(ks.reduce((a, k) => a + (by[k] || 0), 0));
    return { wall, script: pick('FunctionCall', 'EvaluateScript', 'EventDispatch'), style: pick('UpdateLayoutTree', 'RecalculateStyles'), layout: pick('Layout'),
      prePaint: pick('PrePaint'), paint: pick('Paint'), raster: pick('RasterTask', 'Rasterize'), layerize: pick('Layerize'), commit: pick('Commit') };
  };
  const rows = [];
  for (const lens of ['plays', 'genre']) {
    await cdp.eval(`document.querySelectorAll('.tl-lens .tl-pill')[${lens === 'plays' ? 0 : 1}].click()`);
    await cdp.sleep(1500);
    for (const view of ['barcode', 'horizon']) {
      await setView(view); await cdp.sleep(700);
      await cdp.eval('window.scrollTo(0, 0)'); await cdp.sleep(300);
      const marks = await cdp.eval("document.querySelectorAll('.bc-svg line').length + ' lines, ' + document.querySelectorAll('.bc-svg rect').length + ' rects'");
      const sb = await stripBox(), c = await cell();
      const scroll = await traced(async () => { for (let i = 0; i < 30; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 400, deltaX: 0, deltaY: 40 }); await cdp.sleep(34); } });
      await cdp.eval('window.scrollTo(0, 0)'); await cdp.sleep(300);
      const strip = await traced(async () => { for (let i = 0; i < 40; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sb.x + sb.w * (0.1 + 0.02 * i), y: sb.y + sb.h / 2, pointerType: 'mouse' }); await cdp.sleep(34); } });
      await cdp.eval("window.__hov = 0; if (!window.__hovMo) { window.__hovMo = new MutationObserver(() => { window.__hov++; }); window.__hovMo.observe(document.querySelector('.cal-detail'), { childList: true, subtree: true, characterData: true }); }");
      const grid = await traced(async () => { for (let i = 0; i < 40; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x + 11 * (i % 20), y: c.y + 11 * Math.floor(i / 20), pointerType: 'mouse' }); await cdp.sleep(34); } });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 30, y: 300, pointerType: 'mouse' });
      const landed = await cdp.eval("window.__hov");
      rows.push({ lens, view, marks, scroll, strip, grid, landed });
    }
  }
  const f = (o) => `script ${o.script} · style ${o.style} · layout ${o.layout} · prepaint ${o.prePaint} · paint ${o.paint} · raster ${o.raster} · layerize ${o.layerize}`;
  for (const r of rows) {
    console.log(`\n${r.lens.toUpperCase()} / ${r.view}  (${r.marks})`);
    console.log('  30 wheel scrolls : ' + f(r.scroll));
    console.log('  40 strip hovers  : ' + f(r.strip));
    console.log('  40 grid hovers   : ' + f(r.grid) + '   [readout changed ' + r.landed + ' times' + (r.landed < 30 ? ' — TOO FEW: the pointer left the grid, this row is not a measurement' : '') + ']');
  }
  await setView('horizon');
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
