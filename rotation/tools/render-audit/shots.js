// Rendered audit, pass 2: one PNG per Stories section.
// Usage: node shots.js <width> <height> <outDir> [onlyIdsCsv]
//
// HOW A SECTION IS CAPTURED, AND WHY NOT THE OBVIOUS WAY (2026-12-16).
// The obvious way is one captureScreenshot per section with captureBeyondViewport. During such a
// capture Chrome shrinks the viewport to 1x1 for an instant and restores it. The app answers a
// viewport change the way it should — its media-query listeners remount the view for a tiny screen
// — so the frame Chrome photographs is the PHONE layout painted at desktop width, with every list
// folded and every card below it shifted. A desktop shot came back with the phone's four-row fold,
// framed on the wrong card. Blocking the resize event does not help; the remount comes through
// matchMedia.
// So instead, for each section: the viewport is set as tall as that section (width untouched, so
// nothing about the layout changes), the section is scrolled into it, measured there and then, and
// captured in place — no beyond-viewport capture, no 1x1 moment.
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4], only = process.argv[5] ? process.argv[5].split(',') : null;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const metrics = (h) => cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: h, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await metrics(H);
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  if (!await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25", 90000)) { console.log('no feed'); process.exit(1); }
  const walk = `(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } window.scrollTo(0, 0); })()`;
  await cdp.eval(walk); await cdp.sleep(6000); await cdp.eval(walk); await cdp.sleep(3000);
  // freeze animations at their end state so a capture is the settled card
  await cdp.eval(`(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important}'; document.head.appendChild(s); })()`);
  await cdp.sleep(400);
  const ids = await cdp.eval(`[...document.querySelectorAll('.st-feed section')].map(s => s.id)`);
  const pad = 6, LEAD = 96;            // LEAD keeps the card clear of the sticky header
  let n = 0;
  for (const id of ids) {
    if (!id || (only && !only.includes(id.replace(/^st-/, '')))) continue;
    const h0 = await cdp.eval(`document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().height`);
    await metrics(Math.min(9000, Math.ceil(h0) + LEAD + 60));
    await cdp.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - ${LEAD}); })()`);
    await cdp.sleep(260);
    const s = await cdp.eval(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })()`);
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png',
      clip: { x: Math.max(0, s.x - pad), y: Math.max(0, s.y - pad), width: s.w + pad * 2, height: s.h + pad * 2, scale: 1 } });
    fs.writeFileSync(path.join(dir, id.replace(/^st-/, '') + '.png'), Buffer.from(shot.data, 'base64'));
    n++;
  }
  await metrics(H);
  console.log('captured', n, 'sections at', W + 'px into', dir);
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
