// Rendered audit, pass 4: every "show all" toggle in the Stories feed.
// Presses each .st-more once and reports how many rows its list had before and after, then presses
// it again and checks the list returns to its resting length. A toggle that changes nothing, or a
// list that does not come back, is reported.
// Usage: node toggles.js <width> <height>
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900;
  const cdp = await require('./cdp.js')(9333);
  const errors = [];
  cdp.on((m) => { if (m.method === 'Runtime.exceptionThrown') errors.push(((m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) || m.params.exceptionDetails.text).slice(0, 200)); });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  if (!await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25", 90000)) { console.log('no feed'); process.exit(1); }
  const walk = `(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } window.scrollTo(0, 0); })()`;
  await cdp.eval(walk); await cdp.sleep(5000);
  const res = await cdp.eval(`(async () => {
    const out = [];
    // most toggles sit right after the list they open; the theme grid's sits inside the grid it grows
    const count = (btn) => {
      if (btn.parentElement.classList.contains('st-ty')) return btn.parentElement.querySelectorAll('.st-ty-row').length;
      const list = btn.previousElementSibling; return list ? list.children.length : -1;
    };
    const btns = [...document.querySelectorAll('.st-feed .st-more')];
    for (const b of btns) {
      const sec = b.closest('section'); const before = count(b), label = b.textContent.trim();
      b.click(); await new Promise(r => setTimeout(r, 160));
      const after = count(b), label2 = b.textContent.trim();
      b.click(); await new Promise(r => setTimeout(r, 160));
      const back = count(b);
      out.push({ id: sec ? sec.id.replace('st-', '') : '?', label, before, after, back, label2 });
    }
    return out;
  })()`);
  let bad = 0;
  for (const r of res) {
    const ok = r.before < 0 || (r.after > r.before && r.back === r.before);
    if (!ok) bad++;
    console.log((ok ? '  ok  ' : '  BAD ') + r.id.padEnd(30) + String(r.before).padStart(3) + ' → ' + String(r.after).padStart(3) + ' → ' + String(r.back).padStart(3) + '   "' + r.label + '" / "' + r.label2 + '"');
  }
  console.log(res.length + ' toggles at ' + W + 'px · ' + bad + ' bad · errors: ' + JSON.stringify(errors));
  cdp.close();
  process.exit(bad || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
