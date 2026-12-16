// build-hunt-vectors.js — THE HUNT'S VECTORS (the "by meaning" witness of the Subjects search,
// and "More like this" in the reader). One vector per passage of OUR OWN prose — each tour
// section (see / about / craft / context), each tour stop ("Title. body"), each paragraph of
// the read (about, deep) — plus one mean vector per work, so a query can match a single
// passage or the work as a whole. HUMAN PROSE ONLY, same ruling as build-hunt.js. The tour's
// "beside" is left out on purpose: it describes a DIFFERENT work.
//
// Encodes with the same hunt-encoder.js the browser uses for queries (parity-gated against
// the python model at cosine >= 0.999 on 2026-08-26), so no python is needed.
// Deterministic: re-run after any reads/tours apply, with build-hunt.js.
//   node build-hunt-vectors.js            writes hunt_works.bin / _scales.bin / _ids.json (the search)
//                                         and hunt_near.bin / hunt_near_ids.json (More like this:
//                                         the per-work vectors alone, a tenth of the size)
//   node build-hunt-vectors.js --check    writes nothing; says whether the files on disk were
//                                         built from the prose as it is now (the ids file
//                                         carries a signature of every passage)
const fs = require('fs');
const path = require('path');
const enc = require('./hunt-encoder.js');
const D = __dirname, DIMS = 256, NL = String.fromCharCode(10);
const CHECK = process.argv.includes('--check');

function parse(p, name) { const w = {}; new Function('window', fs.readFileSync(p, 'utf8'))(w); return w[name]; }
const IN = parse(path.join(D, 'art_inspect.js'), 'CANVAS_INSPECT');
const AB = parse(path.join(D, 'art-about.js'), 'CANVAS_ART_ABOUT');

const clean = (s) => String(s || '').split(NL).map(l => l.trim()).join(NL).trim();
// paragraphs: blank-line separated; a single line break stays inside its paragraph
const paras = (s) => {
  const out = []; let cur = [];
  for (const l of clean(s).split(NL)) { if (l) cur.push(l); else if (cur.length) { out.push(cur.join(' ')); cur = []; } }
  if (cur.length) out.push(cur.join(' '));
  return out;
};
function chunksOf(id) {
  const out = [], t = IN[id], a = AB[id];
  if (t) {
    for (const k of ['see', 'about', 'craft', 'context']) for (const p of paras(t[k])) out.push(p);
    for (const s of (t.deeper || [])) { const body = paras(s.body).join(' '); if (body) out.push((s.t ? s.t + '. ' : '') + body); }
  }
  if (a) {
    const about = typeof a === 'string' ? a : a.about;
    for (const p of paras(about)) out.push(p);
    if (typeof a === 'object') for (const p of paras(a.deep)) out.push(p);
  }
  return out;
}

const ids = [...new Set([...Object.keys(IN), ...Object.keys(AB)])].sort();
const rows = [];
for (const id of ids) for (const text of chunksOf(id)) rows.push({ id, text });
const works = [...new Set(rows.map(r => r.id))].sort();
if (require.main === module) console.log(works.length + ' works · ' + rows.length + ' passages · ' + Object.keys(IN).length + ' tours, ' + Object.keys(AB).length + ' reads');
const sig = require('crypto').createHash('md5').update(JSON.stringify(rows)).digest('hex');
let onDisk = null; try { onDisk = JSON.parse(fs.readFileSync(path.join(D, 'hunt_works_ids.json'), 'utf8')).sig || 'unsigned'; } catch (e) { onDisk = 'missing'; }
module.exports = { chunksOf, rows, works, sig, onDisk, fresh: sig === onDisk };
if (require.main !== module) return;
if (CHECK) { console.log(sig === onDisk ? 'vectors are up to date with the prose (' + sig.slice(0, 8) + ')' : 'STALE: the vectors on disk (' + String(onDisk).slice(0, 8) + ') were not built from the prose as it is now (' + sig.slice(0, 8) + ') — run node build-hunt-vectors.js'); return; }

const tokens = JSON.parse(fs.readFileSync(path.join(D, 'hunt_tokens.json'), 'utf8'));
const buf = (p) => { const b = fs.readFileSync(path.join(D, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const table = new Int8Array(buf('hunt_table.bin')), scales = new Float32Array(buf('hunt_scales.bin'));
const vocab = enc.buildVocab(tokens);

const widx = new Map(works.map((w, i) => [w, i]));
const N = rows.length + works.length;
const ALL = new Float32Array(N * DIMS), rowWork = new Array(N), cnt = new Float64Array(works.length);
const doc = new Float64Array(works.length * DIMS);
rows.forEach((r, ci) => {
  const v = enc.encode(r.text, vocab, table, scales, DIMS), wi = widx.get(r.id);
  ALL.set(v, ci * DIMS); rowWork[ci] = wi; cnt[wi]++;
  for (let d = 0; d < DIMS; d++) doc[wi * DIMS + d] += v[d];
});
works.forEach((w, wi) => {
  let n = 0; for (let d = 0; d < DIMS; d++) { const x = doc[wi * DIMS + d] / cnt[wi]; n += x * x; }
  n = Math.sqrt(n) + 1e-9;
  for (let d = 0; d < DIMS; d++) ALL[(rows.length + wi) * DIMS + d] = doc[wi * DIMS + d] / cnt[wi] / n;
  rowWork[rows.length + wi] = wi;
});
// int8 per row, with the row's scale kept beside it
const Q = new Int8Array(N * DIMS), S = new Float32Array(N);
for (let r = 0; r < N; r++) {
  let mx = 1e-8; for (let d = 0; d < DIMS; d++) mx = Math.max(mx, Math.abs(ALL[r * DIMS + d]));
  const s = mx / 127; S[r] = s;
  for (let d = 0; d < DIMS; d++) Q[r * DIMS + d] = Math.max(-127, Math.min(127, Math.round(ALL[r * DIMS + d] / s)));
}
fs.writeFileSync(path.join(D, 'hunt_works.bin'), Buffer.from(Q.buffer));
fs.writeFileSync(path.join(D, 'hunt_works_scales.bin'), Buffer.from(S.buffer));
fs.writeFileSync(path.join(D, 'hunt_works_ids.json'), JSON.stringify({ works, rowWork, sig }));
// MORE LIKE THIS — the per-work rows on their own, CENTRED: the mean of all works is taken out of
// each before it is brought back to unit length. Every tour is written in the same voice about
// the same kind of thing, so the raw vectors all point much the same way (a work's nearest
// neighbour scored 0.87 and its tenth 0.84 - no room to tell close from merely art-shaped).
// With the shared part removed the same pair of ranks reads 0.55 and 0.43, and the reader can
// stop the list where the likeness falls away. The search rows above are NOT centred: a query
// is compared with them as it is.
// File: N float32 scales, then N x DIMS int8 (N = the ids file's length).
const off = rows.length, NW = works.length, G = new Float64Array(DIMS);
for (let w = 0; w < NW; w++) for (let d = 0; d < DIMS; d++) G[d] += ALL[(off + w) * DIMS + d] / NW;
const NS = new Float32Array(NW), NQ = new Int8Array(NW * DIMS), row = new Float64Array(DIMS);
for (let w = 0; w < NW; w++) {
  let n = 0; for (let d = 0; d < DIMS; d++) { row[d] = ALL[(off + w) * DIMS + d] - G[d]; n += row[d] * row[d]; }
  n = Math.sqrt(n) + 1e-9; let mx = 1e-8; for (let d = 0; d < DIMS; d++) { row[d] /= n; mx = Math.max(mx, Math.abs(row[d])); }
  NS[w] = mx / 127; for (let d = 0; d < DIMS; d++) NQ[w * DIMS + d] = Math.max(-127, Math.min(127, Math.round(row[d] / NS[w])));
}
fs.writeFileSync(path.join(D, 'hunt_near.bin'), Buffer.concat([Buffer.from(NS.buffer), Buffer.from(NQ.buffer)]));
fs.writeFileSync(path.join(D, 'hunt_near_ids.json'), JSON.stringify(works));
console.log('hunt_near.bin written — ' + works.length + ' works, ' + ((works.length * (DIMS + 4)) / 1024).toFixed(0) + ' KB');
console.log('hunt_works.bin written — ' + N + ' rows (' + rows.length + ' passages + ' + works.length + ' works) x ' + DIMS + ' = ' + (Q.length / 1048576).toFixed(2) + ' MB');
