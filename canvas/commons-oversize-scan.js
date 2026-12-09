// commons-oversize-scan.js (usage: node commons-oversize-scan.js) — find Canvas works whose Commons source file exceeds Wikimedia's 512 MiB
// thumbnail ceiling (thumbs then 422). Sources: art_data img/imgGrid/imgZoom FilePath URLs,
// artworks.js hand-set img fields, art_hires commons orig/img.
const fs = require('fs');
const C = __dirname + '/';
const files = new Map(); // filename -> Set(ids)
const add = (fn, id) => { fn = decodeURIComponent(fn).replace(/ /g, '_'); if (!files.has(fn)) files.set(fn, new Set()); files.get(fn).add(id); };
global.window = {};
eval(fs.readFileSync(C + 'art_data.js', 'utf8'));
eval(fs.readFileSync(C + 'art_hires.js', 'utf8'));
const AD = window.CANVAS_DATA || window.ART_DATA || Object.values(window).find(v => v && v.artworks);
const HI = window.CANVAS_HIRES;
const fp = (u) => { const m = /Special:FilePath\/([^?]+)/.exec(u || ''); if (m) return m[1]; const n = /upload\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/.exec(u || ''); return n ? n[1] : null; };
for (const [id, d] of Object.entries(AD.artworks)) for (const k of ['img', 'imgGrid', 'imgZoom']) { const f = fp(d[k]); if (f) add(f, id); }
for (const [id, h] of Object.entries(HI)) for (const k of ['img', 'orig']) { const f = fp(h[k]); if (f) add(f, id); }
for (const m of fs.readFileSync(C + 'artworks.js', 'utf8').matchAll(/id: "([^"]+)"[^\n]*?img: "([^"]+)"/g)) { const f = fp(m[2]); if (f) add(f, m[1]); }
const names = [...files.keys()];
console.log('distinct commons files:', names.length);
(async () => {
  const big = [];
  for (let i = 0; i < names.length; i += 50) {
    const t = names.slice(i, i + 50).map(n => 'File:' + n).join('|');
    const body = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'size|mime', titles: t });
    const r = await fetch('https://commons.wikimedia.org/w/api.php', { method: 'POST', body, headers: { 'User-Agent': 'canvas-check (https://fuad.au)' } });
    const j = await r.json();
    for (const p of Object.values(j.query.pages)) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (ii && ii.size > 512 * 1048576) big.push([p.title, (ii.size / 1048576).toFixed(0) + 'MiB', ii.width + 'x' + ii.height]);
    }
  }
  for (const [t, s, d] of big) { const fn = t.replace(/^File:/, '').replace(/ /g, '_'); console.log(s, d, t, '->', [...(files.get(fn) || [])].join(',')); }
  console.log('oversize files:', big.length);
})();
