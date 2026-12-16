// fetch-imgsize.js — TRUE pixel dimensions of every work's image, written to art_imgsize.js as
// { <work id>: [width, height] }. The app reads it as w.px (enrich() in canvas-app.jsx) for two jobs:
//   1. LAYOUT — StableWall / MusLanes deal each tile into a column ONCE, estimating its height from
//      w.px; Card reserves the tile with aspect-ratio. A work with no px grows when its image lands
//      and shoves every tile below it (measured on a phone: a tap opened the neighbouring work, and
//      a tile sat 565px off after Back). Only the RATIO matters for this job.
//   2. ZOOM HONESTY — art_data.js serves three derived urls off one Commons file —
//        imgGrid ?width=480      imgMain ?width=900      imgZoom ?width=2000
//      Commons DOES NOT UPSCALE. If the source file is 700px wide, "?width=2000" quietly returns the
//      700px original and the browser stretches it. The band report at the end uses this.
//
//   node fetch-imgsize.js                  measure what is missing, re-emit art_imgsize.js (resumable)
//   node fetch-imgsize.js --dry            census only: what is unsized, by host; asks nothing
//   node fetch-imgsize.js --retry-failed   also re-ask urls whose earlier answer was a failure
//   node fetch-imgsize.js --retry-refused  forget recorded 403/429 host refusals and try those hosts again
//
// WHAT IS MEASURED — the image the tile actually shows: enrich()'s imgGrid (hand imgGrid → art_data
// imgGrid → hires.img when art_data has no img → hand img). grid() below mirrors that; keep the two
// in step if enrich() changes.
//   PASS 1 — Commons (keyless API, 50 titles per call, no image downloads). Files come from
//     art_data's img (the original route) and from the grid url (Special:FilePath/… or an
//     upload.wikimedia.org path, thumb or original). Records the SOURCE FILE's size; a ?width=
//     rendition has the same ratio.
//   PASS 2 — every other host. IIIF image urls (…/{region}/{size}/{rot}/default.jpg): a pixel
//     region (x,y,w,h) IS the shown size, no request; region "full" asks {base}/info.json and
//     records the MASTER's size. Anything else (or an info.json that fails): an HTTP Range request
//     for the first 64 KB, decoded by a header parser (JPEG SOF + EXIF orientation, PNG IHDR, GIF,
//     WebP), one 1 MB retry only if the header lies deeper — records the SIZE OF THE FILE SERVED,
//     i.e. the rendition the tile shows (ratio-true; it is the source size only when the url is
//     the full file).
//
// POLITENESS: hosts are worked in parallel but each host strictly one request at a time, >= 300 ms
// apart; 20 s timeout; at most 2 tries. A 403 or 429 marks the host REFUSED (recorded in the cache):
// nothing more is asked of it, now or on later runs; its urls stay unasked and are reported. The
// User-Agent names the site only — never an email or any personal detail.
//
// CACHE: imgsize_cache.json (tracked in git). Commons file name -> [w, h] | null (missing file);
// "url:<url>" / "iiif:<base>" -> [w, h] | { fail: "<reason>" }. Every answer is cached, failures
// included, so a re-run asks nothing twice (--retry-failed re-asks the failures).
//
// OUTPUT: art_imgsize.js is re-emitted as EXISTING ENTRIES ∪ NEW ones — an existing entry always
// wins. Other tools (apply-plate-fixes, apply-hires-*) correct entries in that file in place; a
// re-emit from this cache alone would silently revert them.
//
// Bands (zoom report, Commons-sourced works only), chosen against how the app actually renders:
//   poor  < 900   — cannot even fill the main card honestly; zoom is fiction
//   thin  < 2000  — fine on the Wall, upscaled in Study/zoom
//   good  >= 2000 — every derived size is real
const fs = require("fs"), path = require("path"), tls = require("tls");
// media.britishmuseum.org serves its leaf certificate without the intermediate; browsers fetch the
// missing link themselves, Node does not (UNABLE_TO_VERIFY_LEAF_SIGNATURE). Trusting the OS store
// as well as Node's bundle fixes that WITHOUT weakening verification (Node >= 22.15 / 24).
try { tls.setDefaultCACertificates([...new Set([...tls.getCACertificates("default"), ...tls.getCACertificates("system")])]); } catch (e) {}
// a certificate-chain error is OUR fault, not the host's answer: never cached, re-asked next run
const CLIENT_SIDE = /CERT|LEAF_SIGNATURE|SELF_SIGNED|UNABLE_TO_GET_ISSUER/;
const HERE = __dirname;
const UA = { "User-Agent": "fuad.au-canvas/0.1 (https://fuad.au)" };
const CACHE = path.join(HERE, "imgsize_cache.json");
const OUTFILE = path.join(HERE, "art_imgsize.js");
const ARGS = new Set(process.argv.slice(2));
const DRY = ARGS.has("--dry"), RETRY_FAILED = ARGS.has("--retry-failed");
const load = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return fb; } };
const cache = load(CACHE, {});
const saveCache = () => fs.writeFileSync(CACHE, JSON.stringify(cache));

const g = {};
const loadInto = (f) => { try { new Function("window", fs.readFileSync(path.join(HERE, f), "utf8") + "\nreturn window;")(g); } catch (e) { if (f === "artworks.js" || f === "art_data.js") throw e; } };
["artworks.js", "art_data.js", "art_hires.js", "art_imgsize.js"].forEach(loadInto);
const WORKS = g.CANVAS_ARTWORKS;
const AD = g.CANVAS_ART_DATA.artworks;
const HI = g.CANVAS_HIRES || {};
const EXISTING = g.CANVAS_IMGSIZE || {};

// enrich()'s imgGrid, verbatim in logic
const grid = (w) => {
  const d = AD[w.id] || {}, hires = HI[w.id] || null;
  const mImg = d.img || null, mGrid = d.imgGrid || null, hi = hires && hires.img ? hires.img : null;
  return w.imgGrid || mGrid || (mImg ? null : hi) || (w.img ? w.img.replace(/width=\d+/, "width=440") : null);
};
const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return "?"; } };
const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };

// Special:FilePath/<file>?width=N, or upload.wikimedia.org/wikipedia/commons/[thumb/]a/ab/<file>[/NNNpx-…]
const fileOf = (url) => {
  if (!url) return null;
  let m = String(url).match(/Special:FilePath\/([^?#]+)/);
  if (m) return dec(m[1]).replace(/_/g, " ");
  m = String(url).match(/^https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/);
  if (m) return dec(m[1]).replace(/_/g, " ");
  return null;
};
// IIIF Image API url -> { base, region, rot } | null
const iiifOf = (url) => {
  const m = String(url).match(/^(https?:\/\/.+?)\/(full|square|\d+,\d+,\d+,\d+|pct:[\d.,]+)\/(full|max|!?\d*,\d*|pct:[\d.]+|\d+)\/(!?\d+)\/(default|color|gray|grey|bitonal|native)\.(jpe?g|png|webp|gif|tif)(\?.*)?$/i);
  return m ? { base: m[1], region: m[2], rot: +m[4].replace("!", "") } : null;
};

// ——— census ———
const unsized = () => WORKS.filter(w => grid(w) && !EXISTING[w.id] && !OUT[w.id]);
const OUT = {};                          // new entries found this run
function census(label) {
  const by = {};
  for (const w of unsized()) { const h = hostOf(grid(w)); by[h] = (by[h] || 0) + 1; }
  const n = Object.values(by).reduce((a, b) => a + b, 0);
  console.log(`${label}: ${n} imaged works without a size`);
  Object.entries(by).sort((a, b) => b[1] - a[1]).forEach(([h, k]) => console.log(`  ${String(k).padStart(5)}  ${h}`));
  return by;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// host -> status that refused it. PERSISTED as "host:<h>" in the cache, so a refusal also holds
// for later runs; --retry-refused forgets them and asks again (once, then stops on a new refusal).
const REFUSED = {};
for (const k in cache) if (k.startsWith("host:") && cache[k] && cache[k].refused) {
  if (ARGS.has("--retry-refused")) delete cache[k]; else REFUSED[k.slice(5)] = cache[k].refused;
}
const lastAt = {};                       // host -> time of the last request
class Refused extends Error {}
// one polite request: >= 300 ms since the last one to this host, 20 s timeout, at most 2 tries.
// `take` (optional) = stop reading the body after that many bytes.
async function ask(url, headers = {}, take = 0) {
  const host = hostOf(url);
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (REFUSED[host]) throw new Refused(host);
    const wait = (lastAt[host] || 0) + 300 - Date.now();
    if (wait > 0) await sleep(wait);
    if (attempt) await sleep(2000);
    lastAt[host] = Date.now();
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 20000);
    try {
      const res = await fetch(url, { headers: { ...UA, ...headers }, signal: ac.signal, redirect: "follow" });
      if (res.status === 403 || res.status === 429) {
        REFUSED[host] = res.status; cache["host:" + host] = { refused: res.status }; saveCache();
        ac.abort(); clearTimeout(timer);
        console.log(`  ✋ ${host} answered ${res.status} — not asking it again this run`);
        throw new Refused(host);
      }
      let body;
      if (take && res.body) {
        const chunks = []; let n = 0; const rd = res.body.getReader();
        while (n < take) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; }
        try { await rd.cancel(); } catch (e) {}
        body = Buffer.concat(chunks.map(c => Buffer.from(c)));
      } else body = Buffer.from(await res.arrayBuffer());
      clearTimeout(timer); ac.abort();
      if (res.status >= 500) { lastErr = "HTTP " + res.status; continue; }
      return { status: res.status, type: res.headers.get("content-type") || "", body, finalUrl: res.url };
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof Refused) throw e;
      lastErr = e.name === "AbortError" ? "timeout" : (e.cause && e.cause.code) || e.message;
    }
  }
  return { error: lastErr };
}

// ——— image header parser: Buffer -> [w, h] | { need: bytes } | null ———
function exifOrientation(buf, start, len) {
  // APP1 payload: "Exif\0\0" + TIFF
  if (buf.toString("latin1", start, start + 6) !== "Exif\0\0") return 1;
  const t = start + 6; if (t + 8 > buf.length) return 1;
  const le = buf.toString("latin1", t, t + 2) === "II";
  const u16 = (o) => le ? buf.readUInt16LE(o) : buf.readUInt16BE(o);
  const u32 = (o) => le ? buf.readUInt32LE(o) : buf.readUInt32BE(o);
  const ifd = t + u32(t + 4); if (ifd + 2 > Math.min(buf.length, start + len)) return 1;
  const n = u16(ifd);
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12; if (e + 12 > buf.length) break;
    if (u16(e) === 0x0112) return u16(e + 8);
  }
  return 1;
}
function dims(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47 && buf.toString("latin1", 12, 16) === "IHDR")
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf.length >= 10 && /^GIF8[79]a$/.test(buf.toString("latin1", 0, 6)))
    return [buf.readUInt16LE(6), buf.readUInt16LE(8)];
  if (buf.length >= 30 && buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") {
    const k = buf.toString("latin1", 12, 16);
    if (k === "VP8X") return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
    if (k === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (k === "VP8L") { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
    return null;
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2, orient = 1;
    while (true) {
      if (o + 4 > buf.length) return { need: o + 4 };
      if (buf[o] !== 0xff) { o++; continue; }               // tolerate fill / garbage bytes
      const mk = buf[o + 1];
      if (mk === 0xff) { o++; continue; }
      if (mk === 0xd8 || mk === 0x01 || (mk >= 0xd0 && mk <= 0xd7)) { o += 2; continue; }
      if (mk === 0xd9 || mk === 0xda) return null;          // EOI / SOS before any SOF
      const len = buf.readUInt16BE(o + 2);
      if (mk === 0xe1 && o + 4 + len <= buf.length) orient = exifOrientation(buf, o + 4, len - 2);
      if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
        if (o + 9 > buf.length) return { need: o + 9 };
        const h = buf.readUInt16BE(o + 5), w = buf.readUInt16BE(o + 7);
        return orient >= 5 && orient <= 8 ? [h, w] : [w, h];   // browsers honour EXIF rotation
      }
      o += 2 + len;
    }
  }
  return null;
}

// measure one non-Commons url -> [w, h] | { fail }
async function rangeMeasure(url) {
  for (const size of [65536, 1048576]) {
    const r = await ask(url, { Range: `bytes=0-${size - 1}` }, size);
    if (r.error) return { fail: r.error };
    if (r.status >= 400) return { fail: "HTTP " + r.status };
    if (/text\/html|json|xml/i.test(r.type)) return { fail: "not an image (" + r.type.split(";")[0] + ")" };
    const d = dims(r.body);
    if (Array.isArray(d) && d[0] > 0 && d[1] > 0) return d;
    if (!(d && d.need) || r.body.length < size) return { fail: "unrecognised image header (" + (r.type.split(";")[0] || "no type") + ")" };
  }
  return { fail: "header not within the first 1 MB" };
}
async function iiifInfo(base) {
  const r = await ask(base + "/info.json", { Accept: "application/ld+json, application/json" });
  if (r.error) return { fail: r.error };
  if (r.status >= 400) return { fail: "info.json HTTP " + r.status };
  try { const j = JSON.parse(r.body.toString("utf8")); if (j.width > 0 && j.height > 0) return [j.width, j.height]; } catch (e) {}
  return { fail: "info.json without width/height" };
}
const isFail = (v) => v && !Array.isArray(v);

(async () => {
  const before = census("BEFORE");
  if (DRY) return;

  // ——— PASS 1: Commons ———
  const byFile = new Map();               // file name -> [work ids]
  const add = (f, id) => { if (!f) return; if (!byFile.has(f)) byFile.set(f, new Set()); byFile.get(f).add(id); };
  for (const w of WORKS) {
    add(fileOf(AD[w.id] && AD[w.id].img), w.id);                 // the original route (zoom report)
    if (!EXISTING[w.id]) add(fileOf(grid(w)), w.id);            // the file the tile shows
  }
  const todo = [...byFile.keys()].filter(f => !(f in cache));
  console.log(`\nPASS 1 · ${byFile.size} distinct Commons files · ${todo.length} to measure`);
  for (let i = 0; i < todo.length && !REFUSED["commons.wikimedia.org"]; i += 50) {
    const batch = todo.slice(i, i + 50);
    const titles = batch.map(f => "File:" + f).join("|");
    let r;
    try { r = await ask("https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=size&titles=" + encodeURIComponent(titles)); }
    catch (e) { break; }
    let j = null; try { j = JSON.parse(r.body.toString("utf8")); } catch (e) {}
    if (!j || !j.query) { console.log(`  batch at ${i}: no answer (${r.error || r.status}) — left unasked`); continue; }
    // the API normalises titles and follows redirects: map results back through both
    const alias = {};
    for (const n of (j.query.normalized || [])) alias[n.from] = n.to;
    for (const n of (j.query.redirects || [])) alias[n.from] = n.to;
    const got = {};
    for (const p of Object.values(j.query.pages || {})) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (ii && ii.width) got[p.title] = [ii.width, ii.height];
    }
    for (const f of batch) {
      let t = "File:" + f, hops = 0;
      while (alias[t] && hops++ < 3) t = alias[t];
      cache[f] = got[t] || null;
    }
    saveCache();
    console.log(`  ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
  for (const w of WORKS) {
    if (EXISTING[w.id]) continue;
    const f = fileOf(grid(w));
    if (f && Array.isArray(cache[f])) OUT[w.id] = cache[f];
  }
  // (a NEW entry always comes from the tile's own image; the art_data file is measured only for the
  // zoom report below — when a hand imgGrid shows a different picture, its ratio would be wrong)

  // ——— PASS 2: other hosts ———
  const jobs = new Map();                 // cache key -> { url, kind, ids }
  for (const w of unsized()) {
    let u = grid(w); if (fileOf(u)) continue;                // Commons, answered (or missing) above
    const ii = iiifOf(u);
    let key, kind;
    if (ii && /^\d+,\d+,\d+,\d+$/.test(ii.region)) {
      const [, , rw, rh] = ii.region.split(",").map(Number);
      OUT[w.id] = ii.rot % 180 === 90 ? [rh, rw] : [rw, rh];    // a pixel region is the shown size
      continue;
    }
    if (ii && ii.region === "full" && ii.rot % 180 === 0) { key = "iiif:" + ii.base; kind = "iiif"; }
    else {
      // the work page prints w.px as "Source image ↗ W×H" beside its zoom link (no hires row): when
      // that zoom is a bigger rendition of the same file on the same host (Tate _9 tile, _10 zoom),
      // measure the zoom — same picture, same ratio, and the printed size is then the linked one
      const d = AD[w.id] || {}, z = w.imgZoom || (HI[w.id] && HI[w.id].img) || d.imgZoom;
      if (!HI[w.id] && z && z !== u && hostOf(z) === hostOf(u) && !iiifOf(z)) u = z;
      key = "url:" + u; kind = "range";
    }
    if (!jobs.has(key)) jobs.set(key, { url: u, base: ii && ii.base, kind, ids: [] });
    jobs.get(key).ids.push(w.id);
  }
  const pending = [...jobs.entries()].filter(([k]) => !(k in cache) || (RETRY_FAILED && isFail(cache[k])) ||
    // an info.json that failed falls back to a Range read of the image itself
    (jobs.get(k).kind === "iiif" && isFail(cache[k]) && !(("url:" + jobs.get(k).url) in cache)));
  const perHost = {};
  for (const [k, j] of pending) { const h = hostOf(j.url); if (!REFUSED[h]) (perHost[h] = perHost[h] || []).push([k, j]); }
  console.log(`\nPASS 2 · ${jobs.size} distinct non-Commons images · ${pending.length} to ask across ${Object.keys(perHost).length} hosts`);
  let done = 0, sinceSave = 0;
  await Promise.all(Object.entries(perHost).map(async ([h, list]) => {
    for (const [k, j] of list) {
      try {
        if (j.kind === "iiif" && (!(k in cache) || (RETRY_FAILED && isFail(cache[k])))) cache[k] = await iiifInfo(j.base);
        if (j.kind === "iiif" && isFail(cache[k])) { const uk = "url:" + j.url; if (!(uk in cache) || (RETRY_FAILED && isFail(cache[uk]))) cache[uk] = await rangeMeasure(j.url); }
        if (j.kind === "range") cache[k] = await rangeMeasure(j.url);
      } catch (e) { if (e instanceof Refused) break; throw e; }
      for (const kk of [k, "url:" + j.url]) if (isFail(cache[kk]) && CLIENT_SIDE.test(cache[kk].fail)) delete cache[kk];
      done++;
      if (++sinceSave >= 10) { saveCache(); sinceSave = 0; }
      if (done % 25 === 0) console.log(`  ${done}/${pending.length}`);
    }
  }));
  saveCache();
  const fails = {};
  for (const [k, j] of jobs) {
    let v = cache[k];
    if (j.kind === "iiif" && isFail(v)) v = cache["url:" + j.url];
    if (Array.isArray(v)) for (const id of j.ids) OUT[id] = v;
    else if (v) { const h = hostOf(j.url); (fails[h] = fails[h] || []).push(`${j.ids[0]}: ${v.fail}`); }
  }

  // ——— emit: existing ∪ new, existing wins ———
  const merged = { ...EXISTING };
  let added = 0;
  for (const [id, d] of Object.entries(OUT)) if (!merged[id]) { merged[id] = d; added++; }
  fs.writeFileSync(OUTFILE,
    "// GENERATED by fetch-imgsize.js — TRUE pixel size of the image each work's tile shows.\n" +
    "// { <work id>: [width, height] }   Commons files: the source file (Commons never upscales: a\n" +
    "// ?width=2000 request against a 700px original returns 700px). IIIF: the master (info.json).\n" +
    "// Other hosts: the file as served. Layout only needs the ratio. Re-run the tool to update; it\n" +
    "// keeps every entry already here (other tools correct entries in place).\n" +
    "window.CANVAS_IMGSIZE = " + JSON.stringify(merged) + ";\n", "utf8");
  console.log(`\nart_imgsize.js: ${Object.keys(EXISTING).length} kept + ${added} new = ${Object.keys(merged).length}`);
  for (const k in merged) EXISTING[k] = merged[k];
  const after = census("AFTER");
  if (Object.keys(REFUSED).length) {
    console.log("\nREFUSED this run (asked nothing more of them):");
    for (const [h, s] of Object.entries(REFUSED)) console.log(`  ${h} — HTTP ${s} — ${after[h] || 0} works left unsized`);
  }
  if (Object.keys(fails).length) {
    console.log("\nfailures (cached; --retry-failed re-asks):");
    for (const [h, l] of Object.entries(fails)) { console.log(`  ${h}: ${l.length}`); l.slice(0, 5).forEach(x => console.log("    " + x)); }
  }

  // ——— zoom-honesty report (Commons-sourced works, as before) ———
  const out = {};
  for (const w of WORKS) { const f = fileOf(AD[w.id] && AD[w.id].img); if (f && merged[w.id]) out[w.id] = merged[w.id]; }
  const band = (w) => w < 900 ? "poor" : w < 2000 ? "thin" : "good";
  const tally = { poor: 0, thin: 0, good: 0 };
  const poor = [];
  for (const w of WORKS) {
    const d = out[w.id]; if (!d) continue;
    tally[band(d[0])]++;
    if (d[0] < 900) poor.push({ w, d });
  }
  console.log(`\nCommons-sourced works measured: ${Object.keys(out).length}`);
  console.log(`good (>=2000px): ${tally.good}   thin (<2000, zoom upscales): ${tally.thin}   poor (<900, card upscales): ${tally.poor}`);
  console.log(`works whose Study/zoom (?width=2000) is silently upscaled: ${tally.thin + tally.poor}`);
  const inspect = {};
  try { new Function("window", fs.readFileSync(path.join(HERE, "art_inspect.js"), "utf8") + "\nreturn window;")(inspect); } catch (e) {}
  const TOURS = inspect.CANVAS_INSPECT || {};
  // A work with a CANVAS_HIRES entry serves its zoom from the MUSEUM's IIIF tile source, not from
  // the Commons file measured here — so a thin Commons number says nothing about its tour. Szał
  // uniesień reads 600px here and tours off MNK's high-res scan quite happily.
  const touredThin = WORKS.filter(w => TOURS[w.id] && out[w.id] && out[w.id][0] < 2000 && !HI[w.id]);
  const shielded = WORKS.filter(w => TOURS[w.id] && out[w.id] && out[w.id][0] < 2000 && HI[w.id]);
  if (shielded.length) console.log(`(${shielded.length} more are thin on Commons but serve zoom from a museum hires source — not a problem)`);
  console.log(`of those, ${touredThin.length} carry a STUDY TOUR with no hires source — anchored crop boxes on an image that cannot support the zoom:`);
  touredThin.sort((a, b) => out[a.id][0] - out[b.id][0]).slice(0, 25)
    .forEach(w => console.log(`  ${String(out[w.id][0]).padStart(5)}px  ${w.title.slice(0, 52)} — ${w.artist}`));
  if (poor.length) {
    console.log(`\nworst offenders (<900px source):`);
    poor.sort((a, b) => a.d[0] - b.d[0]).slice(0, 20)
      .forEach(({ w, d }) => console.log(`  ${String(d[0]).padStart(5)}x${String(d[1]).padEnd(5)}  ${w.title.slice(0, 48)} — ${w.artist}`));
  }
})();
