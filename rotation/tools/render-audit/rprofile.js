// Records (route #shelves): where the time goes when a shelf is brushed, scrolled and re-shelved.
// Usage: node rprofile.js [width] [height] [css]
// A third argument is CSS injected into the page before measuring: try a change against the trace
// before writing it into the view (e.g. node rprofile.js 1440 900 ".sh-spine{transition:none}").
// Each gesture runs under a trace and prints milliseconds of script · style · layout · paint · raster ·
// layerize, the worst single task and how many ran over 50 ms — the same columns as xprofile.js.
// "brush" is 60 real pointer moves along the first shelf, 14px apart, so each lands on a new spine
// and fans it open (the count of spines that actually opened is printed: a brush that opens nothing
// measures nothing).
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900;
  const cdp = await require('./cdp.js')(9333);
  let trace = [];
  cdp.on(m => { if (m.method === 'Tracing.dataCollected') trace.push(...m.params.value); });
  const traceDone = () => new Promise(res => { cdp.on((m) => { if (m.method === 'Tracing.tracingComplete') res(); }); });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#shelves' });
  await cdp.waitFor("document.querySelectorAll('.sh-shelf').length >= 3", 120000);
  await cdp.sleep(3000);
  const CSS = process.argv[4] || "";
  if (CSS) { await cdp.eval("(() => { const st = document.createElement('style'); st.textContent = " + JSON.stringify(CSS) + "; document.head.appendChild(st); })()"); await cdp.sleep(600); console.log("with injected CSS: " + CSS); }
  const traced = async (fn) => {
    trace = [];
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'] } });
    const t0 = Date.now(); await fn(); const wall = Date.now() - t0;
    const done = traceDone(); await cdp.send('Tracing.end'); await done;
    const by = {}; let worst = 0, long = 0;
    for (const e of trace) {
      if (e.ph !== 'X' || !e.dur) continue;
      by[e.name] = (by[e.name] || 0) + e.dur / 1000;
      if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') { const d = e.dur / 1000; if (d > worst) worst = d; if (d > 50) long++; }
    }
    const pick = (...ks) => Math.round(ks.reduce((a, k) => a + (by[k] || 0), 0));
    return { wall, script: pick('FunctionCall', 'EvaluateScript', 'EventDispatch', 'FireAnimationFrame', 'TimerFire'), style: pick('UpdateLayoutTree', 'RecalculateStyles'), layout: pick('Layout'), paint: pick('Paint', 'PrePaint'), raster: pick('RasterTask', 'Rasterize'), layerize: pick('Layerize'), worst: Math.round(worst), long };
  };
  const f = (o) => `script ${String(o.script).padStart(5)} · style ${String(o.style).padStart(5)} · layout ${String(o.layout).padStart(5)} · paint ${String(o.paint).padStart(5)} · raster ${String(o.raster).padStart(5)} · layerize ${String(o.layerize).padStart(5)} · worst task ${String(o.worst).padStart(4)} ms · ${o.long} over 50 ms · ${o.wall} ms of wall clock`;
  const mv = (x, y) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
  const info = await cdp.eval("({ nodes: document.querySelectorAll('*').length, spines: document.querySelectorAll('.sh-spine').length, shelves: document.querySelectorAll('.sh-shelf').length })");
  console.log(`Records at ${W}x${H} · ${info.shelves} shelves, ${info.spines} spines, ${info.nodes} nodes`);

  await cdp.eval("(() => { const s = document.querySelector('.sh-shelf'); s.scrollIntoView({ block: 'center' }); s.querySelector('.sh-row').scrollLeft = 0; })()"); await cdp.sleep(500);
  const r = await cdp.eval("(() => { const b = document.querySelector('.sh-shelf .sh-row').getBoundingClientRect(); return { l: b.left, y: b.top + b.height / 2 }; })()");
  await cdp.eval("window.__opened = new Set(); if (window.__mo) window.__mo.disconnect(); window.__mo = new MutationObserver((ms) => { for (const m of ms) if (m.target.classList && m.target.classList.contains('on')) window.__opened.add(m.target.getAttribute('title')); }); window.__mo.observe(document.querySelector('.sh-shelf .sh-row'), { subtree: true, attributes: true, attributeFilter: ['class'] });");
  const brush = await traced(async () => { for (let i = 0; i < 60; i++) { await mv(r.l + 40 + i * 14, r.y); await cdp.sleep(16); } await cdp.sleep(300); });
  const opened = await cdp.eval('window.__opened.size');
  console.log('  brush 60 moves : ' + f(brush) + `   [${opened} spines fanned open]`);
  await mv(5, 5); await cdp.sleep(400);

  const scroll = await traced(async () => { for (let i = 0; i < 30; i++) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY: 120 }); await cdp.sleep(30); } await cdp.sleep(300); });
  console.log('  page scroll    : ' + f(scroll));
  await cdp.eval('window.scrollTo(0, 0)'); await cdp.sleep(300);

  const pan = await traced(async () => { await cdp.eval("document.querySelector('.sh-shelf .sh-row').scrollBy({ left: 3000, behavior: 'smooth' })"); await cdp.sleep(1500); });
  console.log('  shelf pan      : ' + f(pan));

  for (const lens of ['decade', 'mood', 'genre']) {
    const sw = await traced(async () => { await cdp.eval(`[...document.querySelectorAll('.sh-lens')].find(q => q.textContent.trim() === ${JSON.stringify(lens)}).click()`); await cdp.sleep(900); });
    console.log(`  lens → ${lens.padEnd(7)}: ` + f(sw));
  }
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
