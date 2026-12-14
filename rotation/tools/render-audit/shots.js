// Rendered audit, pass 2: one PNG per Stories section. Usage: node audit2.js <width> <height> <outDir> [onlyIdsCsv]
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, dir = process.argv[4], only = process.argv[5] ? process.argv[5].split(',') : null;
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  if (!await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25", 90000)) { console.log('no feed'); process.exit(1); }
  const walk = `(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } window.scrollTo(0, 0); })()`;
  await cdp.eval(walk); await cdp.sleep(6000); await cdp.eval(walk); await cdp.sleep(3000);
  // freeze entrance animations at their end state so a capture is the settled card
  await cdp.eval(`(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important}'; document.head.appendChild(s); })()`);
  await cdp.sleep(400);
  const secs = await cdp.eval(`[...document.querySelectorAll('.st-feed section')].map(s => { const r = s.getBoundingClientRect(); return { id: s.id, x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })`);
  let n = 0;
  for (const s of secs) {
    if (only && !only.includes(s.id.replace(/^st-/, ''))) continue;
    const pad = 6;
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: Math.max(0, s.x - pad), y: Math.max(0, s.y - pad), width: s.w + pad * 2, height: s.h + pad * 2, scale: 1 } });
    fs.writeFileSync(path.join(dir, s.id.replace(/^st-/, '') + '.png'), Buffer.from(shot.data, 'base64'));
    n++;
  }
  console.log('captured', n, 'sections at', W + 'px into', dir);
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
