// Minimal Chrome DevTools Protocol client (Node 22+ global WebSocket/fetch). No dependencies.
// const cdp = await require('./cdp.js')(9333);  cdp.send(method, params) · cdp.on(fn) · cdp.eval(expr)
module.exports = async function connect(port) {
  const list = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let id = 0; const pending = new Map(); const handlers = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    } else if (m.method) for (const h of handlers) h(m);
  });
  const rawSend = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  // navigating to the URL the tab is already on, hash and all, is a same-document navigation: nothing
  // reloads and every later run audits the first run's scripts. Go through about:blank first.
  const send = async (method, params = {}) => {
    if (method === 'Page.navigate' && params.url !== 'about:blank') { await rawSend('Page.navigate', { url: 'about:blank' }); await new Promise(r => setTimeout(r, 400)); }
    return rawSend(method, params);
  };
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  };
  // the site is a PWA: its service worker would hand back yesterday's scripts on every run after the
  // first. Each connection clears the origin's storage and bypasses both the worker and the HTTP cache.
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.setBypassServiceWorker', { bypass: true });
  try { await send('Storage.clearDataForOrigin', { origin: 'http://127.0.0.1:8765', storageTypes: 'all' }); } catch (e) {}
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const waitFor = async (expression, timeout = 60000, step = 400) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) { try { if (await ev(expression)) return true; } catch (e) {} await sleep(step); }
    return false;
  };
  return { send, on: (h) => handlers.push(h), eval: ev, sleep, waitFor, close: () => ws.close() };
};
