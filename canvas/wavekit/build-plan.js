// build-plan.js — assemble plan_wave.json for check-newrefs.js from this workshop's own files (wave 58: the gate had kept reading a stale
// plan_wave13.json, so it crashed before checking anything). Shape: { tours: { id: { beside, refs, about/context…, deeper } }, reads: {} }.
// Only works whose beside_<id>.json exists are included; it says how many it found, and check-newrefs refuses to pass on zero.
const fs = require('fs');
const IDS = JSON.parse(fs.readFileSync('ids.json', 'utf8'));
const tours = {};
for (const id of IDS) {
  const bf = 'beside_' + id + '.json'; if (!fs.existsSync(bf)) continue;
  const b = JSON.parse(fs.readFileSync(bf, 'utf8'));
  const t = JSON.parse(fs.readFileSync('out_tour_' + id + '.json', 'utf8'));
  const tr = t.refs && !Array.isArray(t.refs) && Object.keys(t.refs).length ? t.refs : null;
  tours[id] = Object.assign({}, { see: t.see, about: t.about, craft: t.craft, context: t.context, beside: b.beside, deeper: t.deeper },
    { refs: tr ? Object.assign({}, tr, { beside: b.refs }) : b.refs });
}
fs.writeFileSync('plan_wave.json', JSON.stringify({ tours, reads: {} }, null, 1));
console.log('plan_wave.json: ' + Object.keys(tours).length + ' works with a beside');
