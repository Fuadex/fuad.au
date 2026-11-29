#!/usr/bin/env node
// tools/fold-candidate-scan.js — UNLEDGERED fold candidates: track titles that look like a
// decorated variant of ANOTHER existing row under the same artist, with no folds.json entry.
//
// The inverse of fold-search-sweep.js (which checks that LEDGERED folds applied): this one hunts
// for what the ledger is missing — the class behind Ocean Grove's caption titles (2026-11-29).
//
// PRINTS ONLY — never writes the ledger. Candidates go to Fuad for a verdict (folds.json entries
// are hand-ruled; see rotation ARCHITECTURE.md resolution layer + LEDGER_DESIGN.md).
//
// Method: per artist (media-index.js rows), each title is stripped of trailing decoration —
// bracketed groups "(…)"/"[…]" and a dash tail " - …" — in both orders. If a strip lands on the
// slug of a DIFFERENT existing row under the same artist, the pair is a candidate, classed by
// its tail: `variant` (live/remix/acoustic/demo/…), `feat-credit`, `tag` ([Explicit], - Single…),
// else `caption?` (free-text tail — the YouTube-caption class, needs eyes). Tails that name a
// DIFFERENT song (Pt. 2, Reprise, Intro, roman numerals, bare numbers) are skipped. Pairs whose
// `from` is already in folds.json are skipped (fold-search-sweep.js owns those).
//
// Usage: node tools/fold-candidate-scan.js [--json out.json] [--min N]
//   --min N   only print candidates whose variant row has ≥ N plays (default 1; JSON gets all)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROT = path.join(__dirname, "..");
const { slug } = require(path.join(ROT, "lib-slug"));

const args = process.argv.slice(2);
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const minPlays = args.includes("--min") ? +args[args.indexOf("--min") + 1] || 1 : 1;

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROT, "media-index.js"), "utf8"), ctx);
const M = ctx.window.ROTATION_MEDIA;

// already-ledgered variant titles (any track fold `from`) — out of scope here
const folds = JSON.parse(fs.readFileSync(path.join(ROT, "folds.json"), "utf8"));
const ledgered = new Set();
const ledgeredPair = new Set();   // aS~fromSlug~toSlug — to skip proposing the REVERSE of a ruling
for (const [artist, block] of Object.entries(folds)) {
  if (!block || typeof block !== "object" || !Array.isArray(block.tracks)) continue;
  for (const f of block.tracks) if (f && f.from) {
    ledgered.add(slug(artist) + "~" + slug(f.from));
    if (f.to) ledgeredPair.add(slug(artist) + "~" + slug(f.from) + "~" + slug(f.to));
  }
}

// tail classification
const RX_VARIANT = /\b(live|remix|remixed|acoustic|demo|cover|version|session|sessions|unplugged|slowed|reverb|sped.?up|instrumental|edit|mix|remaster(ed)?|re.?recorded|mono|stereo|8d|nightcore|orchestral|piano|stripped|bonus|b.?side|rehearsal|soundcheck|radio)\b/i;
const RX_FEAT = /\b(feat\.?|ft\.?|featuring)\b|\bwith\s+\S|^w\//i;
const RX_TAG = /\b(explicit|clean|single|album version|deluxe|digital|lp version)\b/i;
// tails that are (almost always) a DIFFERENT SONG, not a decorated variant — skip
const RX_SONG = /^(pt|part|vol|no|reprise|intro|outro|interlude|prelude|overture|finale|theme|i{1,3}|iv|v|vi{0,3}|ix|x{1,3}|\d+|[ab])[.,:]?\s*(\d+)?$/i;
const classify = (tail) => {
  const t = tail.trim();
  if (RX_SONG.test(t)) return null;
  if (RX_FEAT.test(t)) return "feat-credit";
  if (RX_VARIANT.test(t)) return "variant";
  if (RX_TAG.test(t)) return "tag";
  return "caption?";
};

// strips: trailing bracket groups (repeatedly), then a dash tail; and dash tail first.
// Each strip records what was removed so the tail can be classified as a whole.
const stripBrackets = (s) => {
  let out = s, tail = [];
  for (;;) {
    const m = out.match(/^(.*\S)\s*[([]([^)\]]*)[)\]]\s*$/);
    if (!m) break;
    out = m[1]; tail.unshift(m[2]);
  }
  return tail.length ? [out, tail.join(" / ")] : null;
};
const stripDash = (s) => {
  const i = s.indexOf(" - ");
  if (i <= 0) return null;
  return [s.slice(0, i), s.slice(i + 3)];
};
const stripsOf = (title) => {
  const out = [];
  const b = stripBrackets(title);
  if (b) out.push(b);
  const d = stripDash(title);
  if (d) out.push(d);
  if (b) { const d2 = stripDash(b[0]); if (d2) out.push([d2[0], d2[1] + " / " + b[1]]); }
  if (d) { const b2 = stripBrackets(d[0]); if (b2) out.push([b2[0], b2[1] + " / " + d[1]]); }
  return out;
};

// per-artist slug → best row (highest plays) — mirrors the vof emit's first-row rule closely
// enough for a report (we only need "does a base row exist, what is it called, how big is it").
const byArtist = new Map();   // artistIdx → Map(titleSlug → {title, plays})
M.tracks.forEach((t) => {
  const ai = t[1];
  if (!byArtist.has(ai)) byArtist.set(ai, new Map());
  const m = byArtist.get(ai);
  const k = slug(t[0]);
  const prev = m.get(k);
  if (!prev || (t[2] || 0) > prev.plays) m.set(k, { title: t[0], plays: t[2] || 0 });
});

const cands = [];
for (const [ai, rows] of byArtist) {
  const artist = M.artists[ai], aS = slug(artist);
  for (const [k, rec] of rows) {
    if (ledgered.has(aS + "~" + k)) continue;
    let best = null;
    for (const [base, tail] of stripsOf(rec.title)) {
      const bk = slug(base);
      if (!bk || bk === k) continue;
      const baseRec = rows.get(bk);
      if (!baseRec) continue;                      // no canonical row → nothing to fold onto
      if (ledgeredPair.has(aS + "~" + bk + "~" + k)) continue;   // ledger ruled the REVERSE — no cycle (Thornhill XY)
      const cls = classify(tail);
      if (!cls) continue;                          // different-song tail (Pt. 2, Reprise, …)
      const cand = { artist, from: rec.title, to: baseRec.title, fromPlays: rec.plays, toPlays: baseRec.plays, tail, class: cls };
      // prefer the strip with the strongest class (variant/feat/tag over caption?)
      if (!best || (best.class === "caption?" && cls !== "caption?")) best = cand;
    }
    if (best) cands.push(best);
  }
}
cands.sort((a, b) => b.fromPlays - a.fromPlays);

const byClass = {};
for (const c of cands) (byClass[c.class] = byClass[c.class] || []).push(c);
console.log(`tracks scanned: ${M.tracks.length} · unledgered fold candidates: ${cands.length}`);
for (const cls of ["variant", "feat-credit", "tag", "caption?"]) {
  const list = byClass[cls] || [];
  const shown = list.filter(c => c.fromPlays >= minPlays);
  console.log(`\n${cls} (${list.length}${shown.length !== list.length ? `, ≥${minPlays} plays: ${shown.length}` : ""}):`);
  shown.forEach(c => console.log(`  ${c.artist} :: "${c.from}" (${c.fromPlays}) → "${c.to}" (${c.toPlays})  [${c.tail}]`));
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ scanned: M.tracks.length, candidates: cands }, null, 1));
