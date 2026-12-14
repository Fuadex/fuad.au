// Rendered audit, pass 1: objective checks on the Stories page at a given viewport width.
// Usage: node audit1.js <width> <height> <outJson>
const fs = require('fs'), path = require('path');
(async () => {
  const W = +process.argv[2] || 1440, H = +process.argv[3] || 900, out = process.argv[4];
  const cdp = await require('./cdp.js')(9333);
  const errors = [], failed = [], bad = [];
  cdp.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXC ' + ((m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) || m.params.exceptionDetails.text).slice(0, 300));
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning'))
      errors.push(m.params.type.toUpperCase() + ' ' + m.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 300));
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) failed.push(m.params.errorText + ' ' + (reqs.get(m.params.requestId) || ''));
    if (m.method === 'Network.requestWillBeSent') reqs.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
  });
  const reqs = new Map();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#stories' });
  const ok = await cdp.waitFor("document.querySelectorAll('.st-feed section').length > 25", 90000);
  if (!ok) { console.log('feed never rendered', JSON.stringify(errors.slice(0, 10))); cdp.close(); process.exit(1); }
  // walk the page so lazy shards and lazy images fire, then settle
  await cdp.eval(`(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); })()`);
  await cdp.sleep(6000);
  await cdp.eval(`(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); } window.scrollTo(0, 0); })()`);
  await cdp.sleep(2500);
  const report = await cdp.eval(`(() => {
    const vw = document.documentElement.clientWidth;
    const feed = document.querySelector('.st-feed');
    const secs = [...feed.querySelectorAll('section')].map(s => { const r = s.getBoundingClientRect(); const l = s.querySelector('.st-label');
      return { id: s.id, label: l ? l.textContent.trim().slice(0, 50) : '(no label)', top: Math.round(r.top + scrollY), h: Math.round(r.height), w: Math.round(r.width) }; });
    const chapters = [...feed.querySelectorAll('.st-chapter')].map(c => c.textContent.trim());
    // broken images
    const imgs = [...feed.querySelectorAll('img')];
    const brokenImgs = imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => (i.closest('section') || {}).id + ' ' + i.src.slice(0, 90));
    const pendingImgs = imgs.filter(i => !i.complete).length;
    // generated-cover placeholders vs real images, per section
    const covers = {};
    for (const s of feed.querySelectorAll('section')) { const n = s.querySelectorAll('img').length; const all = s.querySelectorAll('.r-gencover, [class*="gencover"], [class*="GenCover"]').length; if (n || all) covers[s.id] = n + ' img'; }
    // SVG sanity: NaN / undefined / Infinity in any attribute, zero-size charts
    const badSvg = [];
    for (const svg of feed.querySelectorAll('svg')) {
      const html = svg.outerHTML;
      if (/NaN|undefined|Infinity/.test(html)) badSvg.push(((svg.closest('section') || {}).id) + ' :: ' + (html.match(/[a-z0-9-]+="[^"]*(?:NaN|undefined|Infinity)[^"]*"/i) || [''])[0].slice(0, 120));
      const r = svg.getBoundingClientRect(); if (r.width < 2 || r.height < 2) badSvg.push(((svg.closest('section') || {}).id) + ' :: zero-size svg ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
    // horizontal overflow: elements poking past the viewport or past their section
    const over = [];
    for (const s of feed.querySelectorAll('section')) {
      const sr = s.getBoundingClientRect();
      for (const el of s.querySelectorAll('*')) {
        const r = el.getBoundingClientRect(); if (r.width === 0) continue;
        if (r.right > vw + 1 || r.right > sr.right + 2) {
          // ignore things inside a scroll container
          let p = el.parentElement, scrolled = false; while (p && p !== s) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scrolled = true; break; } p = p.parentElement; }
          if (!scrolled) { over.push(s.id + ' :: <' + el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className).slice(0, 30) + '> right ' + Math.round(r.right) + ' vs section ' + Math.round(sr.right) + ' vw ' + vw); break; }
        }
      }
    }
    const docOverflow = document.documentElement.scrollWidth - vw;
    // text clipped by ellipsis (scrollWidth > clientWidth on nowrap rows), per section count
    const clipped = {};
    for (const el of feed.querySelectorAll('.st-row-name, .st-row-sub')) { if (el.scrollWidth > el.clientWidth + 1) { const id = (el.closest('section') || {}).id; clipped[id] = (clipped[id] || 0) + 1; } }
    // text nodes literally showing undefined / NaN / null
    const junk = [];
    const walker = document.createTreeWalker(feed, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) { const t = n.textContent; if (/\\b(undefined|NaN|null)\\b|\\[object Object\\]/.test(t)) junk.push(((n.parentElement.closest('section') || {}).id) + ' :: ' + t.trim().slice(0, 80)); }
    // interactive elements: buttons, inputs, data-link rows
    const inter = {};
    for (const s of feed.querySelectorAll('section')) inter[s.id] = { btn: s.querySelectorAll('button').length, link: s.querySelectorAll('[data-link="true"]').length, input: s.querySelectorAll('input, select').length, deadLink: s.querySelectorAll('[data-link="false"]').length };
    const rail = document.querySelector('.st-toc'); const rr = rail ? rail.getBoundingClientRect() : null;
    return { vw, docH: document.documentElement.scrollHeight, docOverflow, sections: secs, chapters, brokenImgs, pendingImgs, imgTotal: imgs.length, covers, badSvg, over, clipped, junk, inter,
      rail: rr ? { left: Math.round(rr.left), w: Math.round(rr.width), h: Math.round(rr.height), rows: rail.querySelectorAll('button').length } : null,
      feedPadL: getComputedStyle(feed).paddingLeft, squeeze: document.querySelector('.r-view').getAttribute('data-squeeze') };
  })()`);
  report.errors = [...new Set(errors)]; report.failed = [...new Set(failed)]; report.badStatus = [...new Set(bad)];
  fs.writeFileSync(out, JSON.stringify(report, null, 1));
  console.log('viewport', W + 'x' + H, '| sections', report.sections.length, '| chapters', report.chapters.length, '| docH', report.docH, '| docOverflow', report.docOverflow);
  console.log('errors', report.errors.length, '| failed', report.failed.length, '| bad status', report.badStatus.length, '| broken imgs', report.brokenImgs.length, '/', report.imgTotal, '(pending ' + report.pendingImgs + ')');
  console.log('bad svg', report.badSvg.length, '| overflow', report.over.length, '| junk text', report.junk.length);
  cdp.close();
})().catch(e => { console.error('AUDIT FAIL', e.message); process.exit(1); });
