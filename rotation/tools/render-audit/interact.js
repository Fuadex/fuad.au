// Rendered audit, pass 3: interaction. Layout shift on the two pair-navs, hover response of link rows.
// Usage: node audit3.js <width> <height>
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900;
  const cdp = await require('./cdp.js')(9333);
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  if (!await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25", 90000)) { console.log('no feed'); process.exit(1); }
  const walk = `(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } window.scrollTo(0, 0); })()`;
  await cdp.eval(walk); await cdp.sleep(5000);

  // 1. layout shift on the pair navs
  for (const id of ['st-a-year-in-review', 'st-who-rose-who-fell']) {
    const seq = await cdp.eval(`(async () => {
      const s = document.getElementById('${id}'); s.scrollIntoView({ block: 'start' });
      const out = [];
      const snap = () => { const svg = s.querySelector('svg'); const r = s.getBoundingClientRect(); const next = s.nextElementSibling;
        return { h: Math.round(r.height), svgTop: svg ? Math.round(svg.getBoundingClientRect().top - r.top) : null, nextTop: next ? Math.round(next.getBoundingClientRect().top - r.top) : null }; };
      out.push(snap());
      for (let i = 0; i < 9; i++) {
        const btn = s.querySelector('.st-yir-nav button:not([disabled])'); if (!btn) break;
        const prev = s.querySelector('.st-yir-nav button'); if (prev.disabled) break;
        prev.click(); await new Promise(r => setTimeout(r, 700)); out.push(snap());
      }
      return out;
    })()`);
    const hs = seq.map(x => x.h), st = seq.map(x => x.svgTop);
    console.log(id, '| heights:', hs.join(','), '| chart top:', st.join(','), '| height range', Math.max(...hs) - Math.min(...hs), 'px');
  }

  // 2. hover response of the first link row in every section
  const targets = await cdp.eval(`[...document.querySelectorAll('.st-feed section')].map(s => { const el = s.querySelector('[data-link="true"]'); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { id: s.id, cls: String(el.className).slice(0, 30), x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 + scrollY }; }).filter(Boolean)`);
  const dead = [];
  for (const t of targets) {
    await cdp.eval(`window.scrollTo(0, ${Math.max(0, t.y - 300)})`);
    await cdp.sleep(60);
    const probe = `(() => { const s = document.getElementById('${t.id}'); const el = s.querySelector('[data-link="true"]'); const c = getComputedStyle(el); const r = el.getBoundingClientRect();
      const nm = el.querySelector('.st-row-name, em, b'); const cn = nm ? getComputedStyle(nm) : null;
      return { sig: [c.backgroundColor, c.color, c.transform, c.boxShadow, c.borderColor, c.textDecorationLine, cn ? cn.color : '', cn ? cn.textDecorationLine : ''].join('|'), cursor: c.cursor, x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 }; })()`;
    const a = await cdp.eval(probe);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y });
    await cdp.sleep(260);
    const b = await cdp.eval(probe);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    if (a.sig === b.sig) dead.push(t.id.replace('st-', '') + ' <' + t.cls + '> cursor:' + b.cursor);
  }
  console.log('link rows with NO visible hover response (' + dead.length + '/' + targets.length + '):\n  ' + dead.join('\n  '));
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
