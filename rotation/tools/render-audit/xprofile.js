// Rendered audit, performance: the Explore charts.
// Usage: node xprofile.js [width height]
// For each of the six charts (texture / mood / attributes × subgenres / artists) it drives the
// browser's own mouse under a trace and prints where the time went:
//   switch   pressing the lens + grain buttons until the chart has settled
//   hover    40 moves across the plot
//   zoom     6 wheel steps in, 6 out, over the plot
//   drag     press, 24 moves, release (a pan in texture and mood; a brush in attributes)
//   scroll   20 wheel steps of the PAGE with the chart on screen
// Columns are milliseconds of script · style · layout · paint · raster · layerize, then the worst
// single main-thread task in that gesture and how many tasks ran over 50 ms (the ones a reader
// feels as a stutter). Compare rows: the column that stands out says what kind of cost it is.
// The pointer is kept inside the plot for every gesture, and each hover row prints how many of the
// 40 moves changed something on the page — a hover that never lands measures nothing (see profile.js).
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900;
  const cdp = await require('./cdp.js')(9333);
  let trace = [];
  cdp.on(m => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
  const traceDone = () => new Promise(res => { cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }); });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#explore' });
  await cdp.waitFor("document.querySelectorAll('.xp-row').length >= 8 && typeof window.__xpDots === 'function' && window.__xpDots({ all: true }).length > 1000", 120000);
  await cdp.sleep(3000);
  const press = (label) => cdp.eval(`(() => { const e = [...document.querySelectorAll('.xp-lens .r-seg button')].find(q => q.textContent.trim() === ${JSON.stringify(label)}); if (e) e.click(); return !!e; })()`);
  // dots = svg <circle>s plus the canvas dot layer's dots (texture/mood artists and both attribute
  // grains paint on a canvas since 2026-12-15; window.__xpDots({ all: true }) lists those). svg nodes
  // counts every svg in the chart (the attributes chart has a base svg and an overlay svg).
  const plot = () => cdp.eval(`(() => { const w = document.querySelector('.xp-chartwrap'), s = w.querySelector('svg'); const r = s.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, marks: w.querySelectorAll('svg circle').length + (window.__xpDots ? window.__xpDots({ all: true }).length : 0), canvas: !!w.querySelector('canvas'), nodes: w.querySelectorAll('svg *').length }; })()`);
  const traced = async (fn) => {
    trace = [];
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'] } });
    await fn();
    const done = traceDone(); await cdp.send('Tracing.end'); await done;
    const by = {}; let worst = 0, long = 0;
    for (const e of trace) {
      if (e.ph !== 'X' || !e.dur) continue;
      by[e.name] = (by[e.name] || 0) + e.dur / 1000;
      if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') { const d = e.dur / 1000; if (d > worst) worst = d; if (d > 50) long++; }
    }
    const pick = (...ks) => Math.round(ks.reduce((a, k) => a + (by[k] || 0), 0));
    return { script: pick('FunctionCall', 'EvaluateScript', 'EventDispatch', 'FireAnimationFrame', 'TimerFire'), style: pick('UpdateLayoutTree', 'RecalculateStyles'), layout: pick('Layout'), paint: pick('Paint', 'PrePaint'), raster: pick('RasterTask', 'Rasterize'), layerize: pick('Layerize'), worst: Math.round(worst), long };
  };
  const f = (o) => `script ${String(o.script).padStart(5)} · style ${String(o.style).padStart(5)} · layout ${String(o.layout).padStart(4)} · paint ${String(o.paint).padStart(5)} · raster ${String(o.raster).padStart(5)} · layerize ${String(o.layerize).padStart(5)} · worst task ${String(o.worst).padStart(4)} ms · ${o.long} over 50 ms`;
  const mv = (x, y) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
  const watch = "window.__chg = 0; if (window.__chgMo) window.__chgMo.disconnect(); window.__chgMo = new MutationObserver(() => { window.__chg++; }); window.__chgMo.observe(document.querySelector('.xp-left'), { subtree: true, childList: true, characterData: true, attributes: true });";

  for (const [lens, grain] of [['attributes', 'artists'], ['attributes', 'subgenres'], ['texture', 'artists'], ['texture', 'subgenres'], ['mood', 'artists'], ['mood', 'subgenres']]) {
    await cdp.eval('window.scrollTo(0, 0)');
    await mv(20, 300);
    const sw = await traced(async () => { await press(lens); await press(grain); await cdp.sleep(3500); });
    const p = await plot();
    console.log(`\n${lens} × ${grain}   (${p.marks} dots${p.canvas ? ' on canvas' : ''}, ${p.nodes} svg nodes, plot ${Math.round(p.w)}×${Math.round(p.h)}px)`);
    console.log('  switch : ' + f(sw));
    const cx = p.x + p.w * 0.5, cy = p.y + p.h * 0.45;
    await cdp.eval(watch);
    const hov = await traced(async () => { for (let i = 0; i < 40; i++) { await mv(p.x + p.w * (0.25 + 0.012 * i), p.y + p.h * (0.3 + 0.006 * i)); await cdp.sleep(34); } });
    const landed = await cdp.eval('window.__chg');
    console.log('  hover  : ' + f(hov) + `   [${landed} page changes over 40 moves]`);
    const zoom = await traced(async () => { for (const d of [-120, -120, -120, -120, -120, -120, 120, 120, 120, 120, 120, 120]) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: d }); await cdp.sleep(70); } await cdp.sleep(300); });
    console.log('  zoom   : ' + f(zoom));
    const drag = await traced(async () => {
      await mv(cx - 100, cy); await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx - 100, y: cy, button: 'left', clickCount: 1 });
      for (let i = 1; i <= 24; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx - 100 + i * 8, y: cy + i * 3, button: 'left', buttons: 1, pointerType: 'mouse' }); await cdp.sleep(34); }
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + 92, y: cy + 72, button: 'left', clickCount: 1 }); await cdp.sleep(400);
    });
    console.log('  drag   : ' + f(drag));
    // put the chart back the way it was (drop a brush, reset a pan/zoom)
    await cdp.eval(`(() => { const r = document.querySelector('.xp-zoomctl button[aria-label="Reset zoom"]'); if (r) r.click(); })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x + 6, y: p.y + p.h - 6, button: 'left', clickCount: 1 }); await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x + 6, y: p.y + p.h - 6, button: 'left', clickCount: 1 });
    await cdp.sleep(400); await mv(20, 300);
    const scr = await traced(async () => { for (let i = 0; i < 20; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W - 300, y: 500, deltaX: 0, deltaY: i < 10 ? 40 : -40 }); await cdp.sleep(34); } });
    console.log('  scroll : ' + f(scr));
    const still = await cdp.eval("location.hash");
    if (!/^#explore/.test(still)) { console.log('  (the page left Explore during this chart: ' + still + ' — going back)'); await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#explore' }); await cdp.waitFor("document.querySelectorAll('.xp-row').length >= 8", 60000); await cdp.sleep(2500); }
  }
  await press('attributes'); await press('artists');
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
