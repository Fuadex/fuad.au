// Rendered audit, first pass on ANY Rotation view: what is on the page, and what is objectively wrong with it.
// Usage: node survey.js <route> <width> <height> <outDir>      e.g.  node survey.js explore 1440 900 shots/explore
// It loads /rotation/#<route>, walks the page top to bottom twice (lazy content), and reports:
//   · console errors and exceptions, failed and 4xx/5xx requests, every lazy file fetched (with size)
//   · broken images · malformed SVG attributes · text nodes reading undefined / NaN / null
//   · elements wider than the viewport, and sideways page scroll
//   · text clipped by ellipsis (scrollWidth > clientWidth), grouped by class
//   · an inventory of the controls a reader can press, by class, with counts
//   · the page as viewport-tall PNG tiles, captured in place (no beyond-viewport capture — see README)
// checks.js is the Stories-specific version of this; survey.js makes no assumption about the view.
const fs = require('fs'), path = require('path');
(async () => {
  const route = process.argv[2] || 'explore', W = +process.argv[3] || 1440, H = +process.argv[4] || 900, dir = process.argv[5] || ('shots/' + route);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await require('./cdp.js')(9333);
  const errors = [], failed = [], bad = [], files = new Map(), reqUrl = new Map();
  cdp.on(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION ' + (m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    if (m.method === 'Network.requestWillBeSent') reqUrl.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.loadingFailed' && !m.params.canceled) failed.push((reqUrl.get(m.params.requestId) || '?') + ' — ' + m.params.errorText);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) bad.push(m.params.response.status + ' ' + m.params.response.url);
    if (m.method === 'Network.loadingFinished') { const u = reqUrl.get(m.params.requestId) || ''; if (/127\.0\.0\.1:8765\/rotation\/[^/]+\.js/.test(u)) files.set(u.split('/').pop().split('?')[0], m.params.encodedDataLength); }
  });
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 });
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8765/rotation/#' + route });
  await cdp.waitFor("!!document.querySelector('.r-view') && document.querySelector('.r-view').getBoundingClientRect().height > 300", 90000);
  const tView = Date.now() - t0;
  await cdp.sleep(3000);
  const walk = `(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } window.scrollTo(0, 0); })()`;
  await cdp.eval(walk); await cdp.sleep(4000); await cdp.eval(walk); await cdp.sleep(2000);

  const rep = await cdp.eval(`(() => {
    const vw = innerWidth, out = {};
    out.docH = document.documentElement.scrollHeight; out.sideScroll = document.documentElement.scrollWidth - vw;
    const cls = (e) => String((e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || '').trim().split(/\\s+/).slice(0, 2).join('.') || e.nodeName.toLowerCase();
    // images
    const imgs = [...document.images]; out.imgs = imgs.length;
    out.broken = imgs.filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => (i.getAttribute('src') || '').slice(0, 90)).slice(0, 12);
    // svg attributes
    const badSvg = [];
    for (const e of document.querySelectorAll('svg *')) for (const a of e.attributes) if (/NaN|undefined|Infinity/.test(a.value)) { badSvg.push(e.nodeName + '[' + a.name + '=' + a.value.slice(0, 40) + '] in .' + cls(e.closest('svg').parentElement || e)); break; }
    out.badSvg = badSvg.slice(0, 15); out.badSvgN = badSvg.length;
    // junk text
    const junk = []; const tw = document.createTreeWalker(document.querySelector('.r-view') || document.body, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) { const t = tw.currentNode.nodeValue; if (/\\bundefined\\b|\\bNaN\\b|\\bnull\\b|\\[object /.test(t)) junk.push(t.trim().slice(0, 70) + ' @.' + cls(tw.currentNode.parentElement)); }
    out.junk = junk.slice(0, 15);
    // overflow past the viewport, and ellipsis clipping
    const wide = new Map(), clip = new Map(), clipEx = new Map();
    for (const e of (document.querySelector('.r-view') || document.body).querySelectorAll('*')) {
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      if (r.right > vw + 1 || r.left < -1) { let p = e.parentElement, scroller = false; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { scroller = true; break; } p = p.parentElement; } if (!scroller) wide.set(cls(e), (wide.get(cls(e)) || 0) + 1); }
      const cs = getComputedStyle(e);
      if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1 && e.childElementCount === 0) { const k = cls(e); clip.set(k, (clip.get(k) || 0) + 1); if (!clipEx.has(k)) clipEx.set(k, e.textContent.trim().slice(0, 60)); }
    }
    out.wide = [...wide.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    out.clip = [...clip.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, n]) => [k, n, clipEx.get(k)]);
    // controls
    const ctl = new Map();
    for (const e of (document.querySelector('.r-view') || document.body).querySelectorAll('button, [role=button], input, select, a[href], [data-link="true"]')) { const k = e.nodeName.toLowerCase() + '.' + cls(e); const v = ctl.get(k) || { n: 0, ex: '' }; v.n++; if (!v.ex) v.ex = (e.textContent || e.getAttribute('placeholder') || e.getAttribute('aria-label') || '').trim().slice(0, 28); ctl.set(k, v); }
    out.controls = [...ctl.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 70).map(([k, v]) => k + ' ×' + v.n + (v.ex ? ' "' + v.ex + '"' : ''));
    out.svgs = document.querySelectorAll('.r-view svg').length; out.nodes = document.querySelectorAll('.r-view *').length;
    out.headings = [...document.querySelectorAll('.r-view h1, .r-view h2, .r-view h3, .r-view .r-kicker, .r-view [class*="-h"], .r-view [class*="title"]')].map(e => e.textContent.trim().slice(0, 50)).filter(Boolean).slice(0, 40);
    return out;
  })()`);
  // tiles
  const tiles = Math.min(12, Math.ceil(rep.docH / H));
  for (let i = 0; i < tiles; i++) { await cdp.eval('window.scrollTo(0, ' + (i * (H - 80)) + ')'); await cdp.sleep(450); const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(dir, 'tile-' + String(i).padStart(2, '0') + '.png'), Buffer.from(r.data, 'base64')); }
  await cdp.eval('window.scrollTo(0, 0)');
  const L = (k, v) => console.log(k.padEnd(18) + v);
  L('route', '#' + route + ' at ' + W + 'x' + H + ' · view up in ' + tView + ' ms · document ' + rep.docH + 'px tall · ' + rep.nodes + ' nodes, ' + rep.svgs + ' svgs');
  L('errors', errors.filter(e => !/in-browser Babel transformer/.test(e)).length ? errors.filter(e => !/in-browser Babel transformer/.test(e)).slice(0, 6).map(e => e.slice(0, 260)).join('\n' + ' '.repeat(18)) : 'none');
  L('failed requests', failed.length ? failed.slice(0, 8).join(' | ').slice(0, 500) : 'none');
  L('bad status', bad.length ? bad.slice(0, 8).join(' | ').slice(0, 500) : 'none');
  L('lazy files', [...files.entries()].filter(([n]) => !/^rotation-|^react|^babel/.test(n)).map(([n, b]) => n + ' ' + Math.round(b / 1024) + 'KB').join(' · '));
  L('images', rep.imgs + ' · broken ' + rep.broken.length + (rep.broken.length ? ': ' + rep.broken.join(' | ') : ''));
  L('bad svg attrs', rep.badSvgN + (rep.badSvgN ? ': ' + rep.badSvg.join(' | ') : ''));
  L('junk text', rep.junk.length ? rep.junk.join(' | ') : 'none');
  L('sideways scroll', rep.sideScroll + 'px');
  L('past viewport', rep.wide.length ? rep.wide.map(([k, n]) => k + ' ×' + n).join(' · ') : 'none');
  L('clipped text', rep.clip.length ? rep.clip.map(([k, n, ex]) => k + ' ×' + n + ' ("' + ex + '")').join('\n' + ' '.repeat(18)) : 'none');
  L('controls', rep.controls.join('\n' + ' '.repeat(18)));
  L('tiles', tiles + ' PNGs in ' + dir);
  cdp.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
