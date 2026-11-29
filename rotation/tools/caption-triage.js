#!/usr/bin/env node
// tools/caption-triage.js — spine triage for fold-candidate-scan's `caption?` class.
//
// For each caption candidate (a title whose free-text tail strips to another existing row),
// ask the MB spine (mb-releases.json disc tracklists) which FORM it knows:
//   FULL only  → the decorated title is official; the BARE row is the rogue (truncated scrobble)
//                → proposed fold is REVERSED: bare → full, type spelling (same recording).
//   BARE only  → the decoration is scrobble noise → scan direction: full → bare; type by eye
//                (live date / rip tag → variant; pure noise → spelling).
//   both/none  → NEEDS EYES (print with whatever evidence exists).
// PRINTS ONLY — verdicts are Fuad's; nothing writes the ledger.
//
// Usage: node tools/caption-triage.js --cands scan.json [--min N]
"use strict";
const fs = require("fs");
const path = require("path");
const ROT = path.join(__dirname, "..");
const { slug } = require(path.join(ROT, "lib-slug"));

const args = process.argv.slice(2);
const candsFile = args[args.indexOf("--cands") + 1];
const minPlays = args.includes("--min") ? +args[args.indexOf("--min") + 1] || 1 : 1;
const cands = JSON.parse(fs.readFileSync(candsFile, "utf8")).candidates
  .filter(c => c.class === "caption?" && c.fromPlays >= minPlays);

const mb = JSON.parse(fs.readFileSync(path.join(ROT, "mb-releases.json"), "utf8"));
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "");

// artist slug → Set(squash of every spine track title)
const spine = new Map();
for (const [aSlug, rec] of Object.entries(mb)) {
  if (!rec || !rec.discs) continue;
  const set = new Set();
  for (const discs of Object.values(rec.discs))
    for (const [, titles] of discs || [])
      for (const t of titles || []) { const q = squash(t); if (q) set.add(q); }
  if (set.size) spine.set(aSlug, set);
}

const rows = [];
for (const c of cands) {
  const set = spine.get(slug(c.artist));
  const qf = squash(c.from), qt = squash(c.to);
  const inF = !!(set && qf && set.has(qf)), inT = !!(set && qt && set.has(qt));
  const verdict = !set ? "NO SPINE"
    : inF && !inT ? "REVERSED: fold bare→full (spelling)"
    : !inF && inT ? "scan dir: full→bare"
    : inF && inT ? "BOTH in spine — likely distinct"
    : "neither in spine";
  rows.push({ ...c, spine: verdict });
}
const order = { "REVERSED: fold bare→full (spelling)": 0, "scan dir: full→bare": 1, "BOTH in spine — likely distinct": 2, "neither in spine": 3, "NO SPINE": 4 };
rows.sort((a, b) => order[a.spine] - order[b.spine] || b.fromPlays - a.fromPlays);
let cur = null;
for (const r of rows) {
  if (r.spine !== cur) { cur = r.spine; console.log(`\n== ${cur} (${rows.filter(x => x.spine === cur).length}) ==`); }
  console.log(`  ${r.artist} :: "${r.from}" (${r.fromPlays}) vs "${r.to}" (${r.toPlays})`);
}
console.log(`\ntotal: ${rows.length}`);
