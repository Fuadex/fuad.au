// canvas-app.jsx — Canvas Phase 1: the wall (collage + salon toggle), Reader, Museums.
// Data: museums.js + artworks.js (hand canon) ⊕ art_data.js (Wikidata/Commons overlay, by id).
// Routes: #/ (wall) · #/museums · #/work/<id>. Confidence renders honestly: "?" = probably,
// "??" = unsure, faded card. No-image works (copyright/TBC) are text-forward cards by design.
const { useState, useEffect, useMemo, useRef, useCallback } = React;

const MUSEUMS = window.CANVAS_MUSEUMS || [];
// Anonymous / institutional works (artifact decks — British Museum, NMK Seoul) carry a null
// artist; coerce to "" once here so the many downstream `.artist.replace/.split/.localeCompare`
// sites don't throw. Falsy-guards elsewhere (`w.artist || "—"`, `p.artist ? …`) still hold.
const WORKS = (window.CANVAS_ARTWORKS || []).map(w => (w.artist == null ? { ...w, artist: "" } : w));
const AD = window.CANVAS_ART_DATA || { museums: {}, artworks: {}, artists: {} };

const MUS_BY_ID = {}; for (const m of MUSEUMS) MUS_BY_ID[m.id] = m;
// Temporary exhibitions Fuad went to (museums.js, CANVAS_EXHIBITIONS). `name` is the exact string the
// canon rows carry in `exhibition`, so the registry adds dates + a stable id without touching rows.
const EXHIBITIONS = window.CANVAS_EXHIBITIONS || [];
const EXH_BY_ID = {}; for (const x of EXHIBITIONS) EXH_BY_ID[x.id] = x;

// ——— lazy data tier (2026-08-26): the three heaviest overlays no longer ride index.html.
// art_inspect.js (Study tours), art-about.js (Reader reads) and museum_highlights.js (decks)
// are injected here — on an idle timer after boot, or immediately when a route needs them.
// Every consumer already reads `window.X || {}` at RENDER time (never cached at module scope
// — keep it that way), so the only wiring needed is a re-render when a file lands: each
// onload calls App's `__cvLazyTick`. The injected requests are unversioned; the service
// worker's stale-while-revalidate tier + the per-deploy cache epoch keep them fresh (the
// same contract Rotation's lazy shards use).
const LAZY_DATA = [
  ["art_inspect.js", "CANVAS_INSPECT"],
  ["art-about.js", "CANVAS_ART_ABOUT"],
  ["museum_highlights.js", "CANVAS_HIGHLIGHTS"],
];
function ensureLazyData() {
  for (const [src, glob] of LAZY_DATA) {
    if (window[glob] || document.getElementById("cv-lazy-" + glob)) continue;
    const s = document.createElement("script");
    s.id = "cv-lazy-" + glob;
    s.src = src;
    s.async = true;
    s.onload = () => {
      window.__cvLazyGen = (window.__cvLazyGen || 0) + 1;
      window.dispatchEvent(new Event("cv-lazy"));
    };
    // no onerror handler on purpose: a failed fetch just means the affected surfaces render
    // without that layer (same graceful degradation as before the split); SW retries next visit
    document.head.appendChild(s);
  }
}
// Subscribe a component to lazy-data arrivals. Returns a generation counter that bumps when a
// lazy file lands — ⚠ any useMemo whose filter/build chain reads one of the lazy globals MUST
// list this in its deps (the same stale-memo bug class as the wall's media/qual/tourOnly deps:
// the chip lights up but the list doesn't change). Render-scope reads need nothing extra.
function useLazyGen() {
  const [gen, setGen] = useState(() => window.__cvLazyGen || 0);
  useEffect(() => {
    const on = () => setGen(window.__cvLazyGen || 0);
    window.addEventListener("cv-lazy", on);
    return () => window.removeEventListener("cv-lazy", on);
  }, []);
  return gen;
}

// ── THE SEMANTIC HUNT (Fuad 2026-08-26: "free lexicon… let people freely search with
// whatever words they use"). Query encoder = hunt-encoder.js (Model2Vec potion-base-8M
// WordPiece port, parity-proven vs python at cosine ≥0.99996); assets = int8 token table
// (6.75 MB) + per-work prose vectors (human text only — tours/reads, never machine text).
// ⛔ Loads ONLY on search-bar focus (Fuad: "warm the prefetch only after hitting the
// searchbar") — never idle. SW caches every asset after first use. Fail-open: if anything
// here breaks, Subjects mode keeps its Wikidata tier exactly as before.
let HUNT_STATE = null, HUNT_LOADING = false;
function ensureHuntModel() {
  if (HUNT_STATE || HUNT_LOADING) return;
  HUNT_LOADING = true;
  const load = async () => {
    if (!window.HUNT_ENCODER) await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "hunt-encoder.js"; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
    const [tokens, table, scales, works, wScales, ids] = await Promise.all([
      fetch("hunt_tokens.json").then(r => r.json()),
      fetch("hunt_table.bin").then(r => r.arrayBuffer()),
      fetch("hunt_scales.bin").then(r => r.arrayBuffer()),
      fetch("hunt_works.bin").then(r => r.arrayBuffer()),
      fetch("hunt_works_scales.bin").then(r => r.arrayBuffer()),
      fetch("hunt_works_ids.json").then(r => r.json()),
    ]);
    const DIMS = 256;
    // pre-dequantize all rows once (~14k×256 floats ≈ 15 MB RAM — queries stay fast)
    const wq = new Int8Array(works), ws = new Float32Array(wScales);
    const W = new Float32Array(wq.length);
    const nRows = wq.length / DIMS;
    for (let i = 0; i < nRows; i++) {
      const sc = ws[i], off = i * DIMS;
      for (let d = 0; d < DIMS; d++) W[off + d] = wq[off + d] * sc;
    }
    // ids file = { works: [workId], rowWork: [rowIndex → work index] } — rows are paragraph
    // chunks PLUS one doc-mean row per work; scoring takes the max per work (2026-08-26
    // tightening: chunk grain catches in-paragraph conjunctions, doc grain cross-paragraph).
    HUNT_STATE = {
      vocab: window.HUNT_ENCODER.buildVocab(tokens),
      table: new Int8Array(table), scales: new Float32Array(scales),
      works: W, workIds: ids.works, rowWork: ids.rowWork, dims: DIMS,
    };
    window.__cvLazyGen = (window.__cvLazyGen || 0) + 1;
    window.dispatchEvent(new Event("cv-lazy"));
  };
  load().catch(() => { HUNT_LOADING = false; });
}
// cosine over the prose vectors, best row (paragraph OR whole text) per work, best first. The
// plain cosine: what else is known about a work - a hunt term mined from its tour, a word of its
// title, a Wikidata label - is weighed by the caller (cvSubjectSearch), which also decides where
// "close" stops. (It used to add a small hunt-term boost here and stop at 40.)
function huntSearch(query, k) {
  if (!HUNT_STATE) return null;
  const E = window.HUNT_ENCODER, H = HUNT_STATE;
  const qv = E.encode(query, H.vocab, H.table, H.scales, H.dims);
  const best = new Map();
  for (const [s, i] of E.cosineTop(qv, H.works, H.dims, Math.min(600, H.rowWork.length))) {
    if (s < 0.18) break;
    const w = H.rowWork[i];
    if (s > (best.get(w) || -1)) best.set(w, s);
  }
  const out = [];
  for (const [w, s] of best) out.push({ id: H.workIds[w], cos: s, score: s });
  out.sort((a, b) => b.cos - a.cos);
  return out.slice(0, k);
}

// ── MORE LIKE THIS (Fuad 2026-12-17) — the works whose tours and reads read most like this one's.
// HOW IT WORKS. build-hunt-vectors.js turns every passage of a work's tour and read into a vector
// (the same word model the Subjects search uses), averages them into ONE vector per work, takes
// out what all works share, and writes those on their own (hunt_near.bin, ~0.3 MB: N float32
// scales, then N x 256 int8). Two works are alike when their vectors point the same way - that
// is, when their tours are written with the same words about the same things: cypress, night
// sky, impasto, Saint-Rémy. Nothing is encoded in the browser and the 6.75 MB query table is not
// needed.
// WHERE THE LIST STOPS (Fuad the same day: "the results seem quite wide"). Ten were shown every
// time, and measured against an outside witness (Wikidata's subjects) the first three or four
// were about twice as related as ranks five to ten. So the list is not a fixed length: it holds
// the works within NEAR_MARGIN of the best match, never fewer than 3 nor more than 8 (4.8 on
// average). Mixing in the tours' mined terms was tried and did not beat this at the same length.
// ⛔ Same rule as the hunt: nothing loads until it is asked for - the button on a work's page.
const NEAR_MARGIN = 0.07, NEAR_MIN = 3, NEAR_MAX = 8;
let HUNT_NEAR = null, HUNT_NEAR_LOADING = null;
function ensureHuntNear() {
  if (HUNT_NEAR) return Promise.resolve(HUNT_NEAR);
  if (HUNT_NEAR_LOADING) return HUNT_NEAR_LOADING;
  const DIMS = 256;
  HUNT_NEAR_LOADING = Promise.all([
    fetch("hunt_near.bin").then(r => { if (!r.ok) throw new Error("hunt_near.bin " + r.status); return r.arrayBuffer(); }),
    fetch("hunt_near_ids.json").then(r => r.json()),
  ]).then(([buf, works]) => {
    const n = works.length, sc = new Float32Array(buf, 0, n), q = new Int8Array(buf, n * 4, n * DIMS), M = new Float32Array(n * DIMS);
    for (let i = 0; i < n; i++) {   // back to floats, unit length whatever the rounding to int8 left
      const s = sc[i], o = i * DIMS; let ss = 0;
      for (let d = 0; d < DIMS; d++) { const v = q[o + d] * s; M[o + d] = v; ss += v * v; }
      const inv = ss > 0 ? 1 / Math.sqrt(ss) : 0; for (let d = 0; d < DIMS; d++) M[o + d] *= inv;
    }
    HUNT_NEAR = { M, works, at: new Map(works.map((id, i) => [id, i])), dims: DIMS };
    return HUNT_NEAR;
  });
  HUNT_NEAR_LOADING.catch(() => { HUNT_NEAR_LOADING = null; });
  return HUNT_NEAR_LOADING;
}
// the works near `id`, nearest first, cut where the likeness falls away (`all` = every work,
// uncut - the audit's view); null when the work has no tour or read to compare by
function huntNear(id, all) {
  const H = HUNT_NEAR; if (!H) return null;
  const i = H.at.get(id); if (i == null) return null;
  const D = H.dims, a = i * D, out = [];
  for (let j = 0; j < H.works.length; j++) {
    if (j === i) continue;
    let dot = 0; const b = j * D; for (let d = 0; d < D; d++) dot += H.M[a + d] * H.M[b + d];
    out.push({ id: H.works[j], cos: dot });
  }
  out.sort((x, y) => y.cos - x.cos);
  if (all || !out.length) return out;
  const close = out.filter(r => r.cos >= out[0].cos - NEAR_MARGIN).length;
  return out.slice(0, Math.max(NEAR_MIN, Math.min(NEAR_MAX, close)));
}

// ——— deck queue: unmet majors added from artist pages, held in localStorage until graded.
// Shape: array of { qid, title, artist, year, img } (dedup by qid). The by-artists deck reads
// this FIRST, then the shipped CANVAS_BY_ARTISTS list (dedup by qid across both).
const DECK_QUEUE_KEY = "canvas-deck-queue";
const readDeckQueue = () => {
  try { const a = JSON.parse(localStorage.getItem(DECK_QUEUE_KEY)); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
};
const writeDeckQueue = (arr) => { try { localStorage.setItem(DECK_QUEUE_KEY, JSON.stringify(arr)); } catch (e) {} };
const isQueued = (qid) => readDeckQueue().some(w => w.qid === qid);
const addToDeckQueue = (w) => {
  const arr = readDeckQueue();
  if (arr.some(x => x.qid === w.qid)) return arr;
  const next = [...arr, { qid: w.qid, title: w.title, artist: w.artist, year: w.year || null, img: w.img || null }];
  writeDeckQueue(next);
  return next;
};
const COUNTRY = { jp: "Japan", us: "United States", fr: "France", ie: "Ireland", gb: "United Kingdom", at: "Austria", pl: "Poland", se: "Sweden", au: "Australia", nl: "Netherlands", ch: "Switzerland", de: "Germany", ca: "Canada", it: "Italy", gr: "Greece", kr: "South Korea" };

// merged view of one work: hand canon ⊕ overlay
const HIRES = window.CANVAS_HIRES || {};
// art_medium.js — [bucket, kindLabel, p31Qid] per work id. The Wall filters on the BUCKET; the
// raw Wikidata kind ("pastel artwork", "woodblock print", "group of casts") rides along for
// later use and is shown as the tooltip so the coarse chip never hides what the thing actually is.
const MEDIUM = window.CANVAS_MEDIUM || {};
const IMGSIZE = window.CANVAS_IMGSIZE || {};
// qid → canon work, for places that hold a Wikidata id and need to know whether the gallery
// already has the thing (museum highlights, deck picks).
const WORK_BY_QID = (() => { const m = {}; for (const w of WORKS) if (w.qid) m[w.qid] = w; return m; })();
// id → canon work. Used by the cross-reference resolver below to refuse a ref that names an id
// nobody minted (a plausible id typed from a title is the classic failure here — e.g.
// "teodor-axentowicz-kolomyjka" when the real slug is "teodor-axentowicz-ko-omyjka").
const WORK_BY_ID = (() => { const m = {}; for (const w of WORKS) m[w.id] = w; return m; })();

// ——— CORPUS CROSS-REFERENCES (Fuad 2026-08-25) ———————————————————————————————————————————
// Prose across the corpus names OTHER works that are also in this collection, and those names
// should be clickable. THE PROSE STRING IS NEVER MODIFIED: a sibling `refs` field carries the
// target id and the exact words to link. Inline [[id|text]] markup was rejected deliberately —
// the 13-step tour QC greps these paragraphs, word counts are enforced against them, and the
// reads cascade distils Interpretations out of them; markup inside the string corrupts all three.
//
//   beside: "The version he made outdoors is in this collection too. Wheat Field with Cypresses…",
//   refs:   [{ id: "vincent-van-gogh-wheat-field-with-cypresses", text: "Wheat Field with Cypresses" }]
//
// An entry holds more than one paragraph, so `refs` may ALSO be keyed by the field the paragraph
// lives in — refs: { context: [...], beside: [...] }. The bare-array form belongs to the object's
// DEFAULT paragraph, named explicitly at each call site (tour entry → `beside`, a `deeper` stop →
// `body`, an art-about read → `about`), so a beside-ref can never leak into the context paragraph.
const REF_DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:";
const refWarn = (msg) => { if (REF_DEV) console.warn("[refs] " + msg); };

// Pick the ref list for `obj[field]`; `dflt` names the paragraph the bare-array form belongs to.
function refsFor(obj, field, dflt) {
  const r = obj && obj.refs;
  if (!r) return null;
  if (Array.isArray(r)) return field === dflt ? r : null;
  return Array.isArray(r[field]) ? r[field] : null;
}

// linkRefs(text, refs, where) → React nodes. Concatenating the output reproduces `text` EXACTLY:
// every run is sliced out of the string itself, so nothing is reformatted or re-typed. With no
// refs the string is handed back untouched and renders byte-for-byte as it did before — zero
// visual change for the entries that carry none.
// A ref is SKIPPED, loudly in dev and harmlessly in production, when its id is outside the canon,
// when its text is absent from this paragraph, or when it occurs more than once (there is no
// honest way to choose an occurrence, so it does not guess). `where` is a label for the warning.
function linkRefs(text, refs, where) {
  if (typeof text !== "string" || !refs || !refs.length) return text;
  const spans = [];
  for (const r of refs) {
    if (!r || !r.id || !r.text) { refWarn("malformed ref in " + where); continue; }
    if (!WORK_BY_ID[r.id]) { refWarn("id not in canon: \"" + r.id + "\" — " + where); continue; }
    // indexOf, never a built regex: these paragraphs are full of straight apostrophes, em-dashes,
    // parentheses and diacritics that a pattern would reinterpret. Matching stays literal.
    const at = text.indexOf(r.text);
    if (at < 0) { refWarn("text not found: \"" + r.text + "\" — " + where); continue; }
    if (text.indexOf(r.text, at + r.text.length) >= 0) {
      refWarn("text occurs more than once, refusing to guess: \"" + r.text + "\" — " + where); continue;
    }
    spans.push({ start: at, end: at + r.text.length, id: r.id, text: r.text });
  }
  if (!spans.length) return text;
  // Longest match first, then drop anything that overlaps something already kept: a title that
  // contains a shorter title links as the fuller phrase, and links never nest.
  spans.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const kept = [];
  for (const s of spans) {
    if (kept.some(k => s.start < k.end && k.start < s.end)) { refWarn("overlapping ref dropped: \"" + s.text + "\" — " + where); continue; }
    kept.push(s);
  }
  kept.sort((a, b) => a.start - b.start);
  const out = [];
  let cur = 0;
  for (let i = 0; i < kept.length; i++) {
    const s = kept[i];
    if (s.start > cur) out.push(text.slice(cur, s.start));
    // a plain hash anchor, exactly like the museum/artist "open ours in the Reader" links: the
    // hashchange listener in useRoute re-renders in place (no page load) and it leaves a real
    // history entry, so Back returns the reader to the paragraph they left.
    out.push(<a key={"r" + i} className="cv-ref" href={"#/work/" + s.id}
      title={WORK_BY_ID[s.id].title + " — also in this collection"}>{text.slice(s.start, s.end)}</a>);
    cur = s.end;
  }
  if (cur < text.length) out.push(text.slice(cur));
  return out;
}

// PROSE AT RENDER TIME (2026-12-17). Five approved texts carry a markdown `*word*` (it showed as raw
// asterisks) and eight a blank-line paragraph break (run together under white-space: normal). The
// texts are editorially approved and append-only, so the page renders them instead: a `*word or
// phrase*` pair becomes <em>, a blank line becomes a paragraph break. A lone asterisk, "Madame ***"
// or an asterisk touching a letter on its outer side is left alone. Works on linkRefs' output (a
// string or strings + <a>), so cross-reference links survive; paragraphs are block <span>s because
// the study's container is a <p>.
const CV_EM = /(^|[\s(\[“"‘'—–-])\*([^*\s](?:[^*\n]{0,120}?[^*\s])?)\*(?=$|[\s.,;:!?)\]”"’'—–-])/g;
function cvEmph(s, kp) {
  if (typeof s !== "string" || s.indexOf("*") < 0) return [s];
  const out = []; let cur = 0, m, i = 0; CV_EM.lastIndex = 0;
  while ((m = CV_EM.exec(s))) {
    const at = m.index + m[1].length;
    if (at > cur) out.push(s.slice(cur, at));
    out.push(<em key={kp + "e" + (i++)}>{m[2]}</em>);
    cur = at + m[2].length + 2;
  }
  if (cur < s.length) out.push(s.slice(cur));
  return out;
}
function cvProse(text, refs, where) {
  const nodes = linkRefs(text, refs, where);
  const list = Array.isArray(nodes) ? nodes : [nodes];
  const paras = [[]];
  list.forEach((n, ni) => {
    if (typeof n !== "string") { paras[paras.length - 1].push(n); return; }
    n.split(/\n[ \t]*\n\s*/).forEach((piece, pi) => {
      if (pi > 0) paras.push([]);
      if (piece) paras[paras.length - 1].push(...cvEmph(piece, ni + "-" + pi));
    });
  });
  const kept = paras.filter(p => p.length);
  if (kept.length <= 1) return kept[0] || nodes;
  // a space between the blocks keeps the text (copy, textContent) worded as the source is
  const out = [];
  kept.forEach((p, i) => { if (i) out.push(" "); out.push(<span key={"p" + i} className="cv-para">{p}</span>); });
  return out;
}
// art_artists.js — short reads on the artist page. Absent for most artists BY DESIGN: the
// coverage gate in READS_SPEC §10 is >=3 works, a floored work, or an existing read, and an
// artist with nothing to say keeps the bare Wikidata descriptor rather than being padded.
const ARTIST_READ = window.CANVAS_ARTISTS || {};
// art_holders.js — for a work Fuad has NOT seen, where it lives. Wikidata's collection (P195),
// which is the work's home institution rather than a promise about what is on the wall this week.
// Kept apart from seenAt, which records where he stood.
const HOLD = window.CANVAS_HOLDERS || { works: {}, places: {} };
const homeOf = (w) => HOLD.places[HOLD.works[w.id]] || null;
// NOT AN ARTIST — THE ABSENCE OF ONE (Fuad 2026-09-14: "we should not be displaying Unknown
// artist"). 26 works carry artistId "unknown" (spelled "Unknown" once and "(unknown)" 16 times in
// the canon, one id behind both). It scores like anyone else, and on the chase side that is love 19
// across 20 works — enough to render FIFTH in Portrait's "Calling from afar", a section about
// artists waiting to be met. You cannot be called from afar by nobody. Anywhere Portrait counts or
// names artists as PEOPLE this is excluded; the works themselves are untouched and still hang,
// still filter, and still carry their marks.
const isAnonArtist = (id) => !id || String(id).toLowerCase() === "unknown";
// ── WALL TOKEN PLACE-SCOPING (Fuad 2026-08-27, "design your own wall"). A work belongs to a museum
// two ways: he SAW it there (seenAt), or it LIVES there (art_holders P195 collection). Both count as
// "in this museum" for a museum token. A city token widens that to every museum in the city — again
// both senses (walked museums via the registry city, and the holder's own city string).
const seenAtIds = (w) => (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt || w.at]).filter(Boolean);
const workInMuseum = (w, mid) => {
  if (seenAtIds(w).includes(mid)) return true;
  const h = homeOf(w);
  return !!(h && h.museumId === mid);
};
const workInCity = (w, city) => {
  for (const id of seenAtIds(w)) { const m = MUS_BY_ID[id]; if (m && m.city === city) return true; }
  const h = homeOf(w);
  if (h) { if (h.city === city) return true; const hm = h.museumId && MUS_BY_ID[h.museumId]; if (hm && hm.city === city) return true; }
  return false;
};
// The filter for one token by type (WORK tokens are handled as PINS, not here).
const tokenScopePass = (w, t) =>
  t.type === "artist" ? w.artistId === t.id
  : t.type === "museum" ? workInMuseum(w, t.id)
  : t.type === "city" ? workInCity(w, t.id)
  : t.type === "exhibition" ? !!EXH_BY_ID[t.id] && w.exhibition === EXH_BY_ID[t.id].name
  : true;
// OR within a type, AND across types — but museum+city+exhibition are ONE "place" axis, ORed together
// (all scope WHERE). So: (artistA OR artistB) AND (museumX OR cityY OR showZ). WORK tokens skipped (pins).
function tokensPass(w, tokens) {
  const byType = { artist: [], museum: [], city: [], exhibition: [] };
  for (const t of tokens) if (byType[t.type]) byType[t.type].push(t);
  if (byType.artist.length && !byType.artist.some(t => tokenScopePass(w, t))) return false;
  const place = [...byType.museum, ...byType.city, ...byType.exhibition];
  if (place.length && !place.some(t => tokenScopePass(w, t))) return false;
  return true;
}
// The pilgrimage is everything still to be met: an explicit wish, or a sighting he is unsure of.
// Loved and liked are kept distinguishable — they are different appetites, not one list.
const isUnseen = (w) => !!w.wish || w.seenConfidence === "unsure";
const unseenRank = (w) => isFloored(w) ? 2 : softMark(w) ? 1 : 0;   // 2 = floored, 1 = any softer mark
// THE THREE TIERS, defined once (the vocabulary is set out in the long note above MARK_FILTERS).
// Every surface that NAMES a tier — the three filter rows, the card badge, the work page's chips,
// the museum and artist tallies — goes through these, because a glyph meaning one thing on the Wall
// and another on a museum page is exactly the drift that note already records for "loved".
// ONE FLAG PER WORK (Fuad 2026-09-14: "One artwork should only carry one badge, floored, loved or
// liked, never 2 or 3 at the same time!"). `loved` used to be written as a strict SUBSET of `liked`
// so that raw `w.liked` could stand in for "some appetite below floored"; 263 rows carried two or
// three flags. The store is now normalised to exactly one, so that stand-in no longer works and
// every ranking that wants "below floored but marked" asks softMark() instead. The predicates below
// stay defensive about precedence anyway — they are the only thing that may NAME a tier.
const isFloored = (w) => !!(w.floored || w.favorite);
const isLoved = (w) => !!(w.loved && !isFloored(w));
const isLiked = (w) => !!(w.liked && !w.loved && !isFloored(w));
// "marked, but not floored" — what weight, hangSort, the artist clusters and the world map mean.
// Loved and liked score the SAME here, exactly as they did when loved implied liked: this change
// normalises storage, it deliberately does not re-weight anything.
const softMark = (w) => !!(w.loved || w.liked);
const mediumOf = (w) => MEDIUM[w.id] || null;
const MEDIA = [["painting", "paintings"], ["sculpture", "sculpture"], ["paper", "works on paper"], ["object", "objects"], ["photo", "photography"]];
// QUALITY buckets (Fuad 2026-08-23) — how much real pixel the best-known source holds, from
// art_hires w/h (the 1,019-entry emit) falling back to art_imgsize. Cut-offs: 100MP = the
// Google-Art-class giga scans (~10k px+); 20MP = ~5k px, deep-zoom really rewards; 4MP = the
// ~2400px stage-A floor, solid full-screen; below that is a plate. Unknown size = no bucket,
// excluded when the filter is on (same no-guess rule as medium).
// Six MP tiers on a ~×4 ladder (Fuad 2026-08-23, second cut: "change the names to MP
// equivalents" — the gargantuan/yuge/meh/shoe draft renamed; band edges rebalanced from the
// first cut so no chip is near-empty). 150MP+ ≈ beyond the in-browser render cap (12.8k
// long side): those works always view through a pyramid/IIIF, with the full file behind
// the Ultra HQ link.
// 500MP+ split off the top bucket (Fuad 2026-08-27) — after the NGA arc the old open-ended
// "150MP+" chip held 435 works and no longer separated the merely-large from the gigapixel
// scans. Splitting leaves 315 in 150MP+ and 120 in 500MP+; both clear the no-near-empty bar.
const QUALITY = [["q500", "500MP+"], ["q150", "150MP+"], ["q50", "50MP+"], ["q12", "12MP+"], ["q3", "3MP+"], ["q1", "1MP+"], ["q0", "<1MP"], ["iiif", "tiled · IIIF"]];
const qualityOf = (w) => {
  const h = HIRES[w.id];
  // `flat` caps the bucket: where the holder clamps flat renders (nationalmuseum-se ~1000px),
  // the master exists only tile by tile — advertising its MP here promised a download the
  // server refuses. Deep zoom stays discoverable through the "iiif" tag; the footer already
  // tells the same truth.
  // …but only where there is NO tile pyramid. With `iiif` present the deep zoom really does
  // deliver the master's pixels, so a 5511×7402 Zorn whose host clamps single files at 1000px
  // was landing in "<1MP" beside genuine thumbnails (Fuad 2026-09-10: "the artwork we have is at a
  // much larger resolution"). The clamp still governs the download link, not the quality.
  let px = h && h.w && h.h ? ((h.flat && !h.iiif) ? h.flat[0] * h.flat[1] : h.w * h.h) : null;
  if (!px) { const p = IMGSIZE[w.id]; if (p && p[0] && p[1]) px = p[0] * p[1]; }
  if (!px) return null;
  return px >= 500e6 ? "q500" : px >= 150e6 ? "q150" : px >= 50e6 ? "q50" : px >= 12e6 ? "q12" : px >= 3e6 ? "q3" : px >= 1e6 ? "q1" : "q0";
};
// "iiif" is a cross-cutting TAG, not a size bucket (Fuad 2026-08-23) — works whose holder serves
// a real tile pyramid (NGA/AIC/CMA/V&A…), i.e. progressive zoom with no texture ceiling. It ORs
// with the size chips like everything else in the group.
const qualMatch = (w, ks) => ks.some(k => k === "iiif" ? !!(HIRES[w.id] && HIRES[w.id].iiif) : qualityOf(w) === k);
// MP FLOOR (2026-08-27) — three states on ONE chip: any → 150MP+ → 500MP+ → any. Deliberately NOT
// the QUALITY bands above: those are exclusive buckets off the best-known source (`flat`-capped,
// art_imgsize fallback), this is a plain floor on the raw art_hires master — w*h and nothing else.
// 437 of the 1,909 hires rows clear 150MP, 121 clear 500MP. A cycle rather than two more chips
// because the floors NEST (everything over 500MP is over 150MP), so both-on could never mean
// anything, which is exactly what the OR'd bucket chips are for.
const MPFLOORS = [["", "any quality"], ["mp150", "150MP+"], ["mp500", "500MP+"]];
const MP_MIN = { mp150: 150, mp500: 500 };
// read through `window` rather than the module-scope HIRES alias so the answer stays right if the
// layer ever lands late; a work with no row, or a row missing w/h, is 0 MP — below every floor
const mpOf = (w) => { const h = (window.CANVAS_HIRES || {})[w.id]; return h && h.w && h.h ? h.w * h.h / 1e6 : 0; };
const mpPass = (w, k) => mpOf(w) >= (MP_MIN[k] || 0);
// art_hires ships EAGER (index.html, above this file) so this is belt-and-braces: with the layer
// missing or empty the floor filters NOTHING. "Below every floor" is the honest answer for one
// unknown work and the wrong one for all of them — that would blank the wall over a failed fetch.
const mpReady = () => { for (const k in window.CANVAS_HIRES) return true; return false; };
function enrich(w) {
  const d = AD.artworks[w.id] || {};
  const artist = AD.artists[w.artistId] || {};
  const venues = (Array.isArray(w.seenAt) ? w.seenAt : w.seenAt ? [w.seenAt] : []).map(id => MUS_BY_ID[id]).filter(Boolean);
  // hand-set images on the canon row (in-copyright works Wikidata can't supply) beat the overlay.
  // Machine img resolves first (thumbnails: grid stays lightweight); a hi-res overlay (Met/AIC/CMA
  // full-res, keyed by id) is layered BETWEEN hand and machine: it only upgrades the zoom/large
  // context, never the grid thumbnail — unless the machine has no image at all, then it fills in.
  const hires = HIRES[w.id] || null;
  const mImg = d.img || null, mGrid = d.imgGrid || null, mZoom = d.imgZoom || null;
  const hi = hires && hires.img ? hires.img : null;
  return { ...w, ...d, artistData: artist, venues, year: w.year || d.year || null, hires,
    img: w.img || mImg || hi || null,
    // hand-set canon img doubles as the grid thumb when the machine has none (at a lighter
    // width for FilePath URLs) — a hand-fixed image should never leave a blank wall tile
    imgGrid: w.imgGrid || mGrid || (mImg ? null : hi) || (w.img ? w.img.replace(/width=\d+/, "width=440") : null),
    imgZoom: w.imgZoom || hi || mZoom || null,
    // TRUE pixel size of the Commons source (art_imgsize.js). Commons never upscales, so a
    // ?width=2000 url is only worth 2000px if the original is at least that wide — 844 works
    // are not, and used to advertise "Full resolution" for an image a few hundred pixels across.
    px: IMGSIZE[w.id] || null };
}

// ——— LazyImg — real off-screen deferral (mirrors culture's, audit 2026-07-18). Native loading="lazy"
// does NOT defer images that share the viewport's vertical band — a horizontal floored strip or a
// tall masonry wall fetches its whole row/column on first paint. A viewport-rooted IntersectionObserver
// only reveals src once a tile is actually near view, in ANY scroll direction. The container must carry
// its own dimensions (fixed height or aspect) so withholding src never collapses layout. (Fuad 2026-07-25)
// Admission queue in front of Commons (Fuad 2026-08-20: "Failed to load resource: 429" in bursts).
// Deferral alone is not enough — scrolling a wall into view reveals a whole band at once and every
// tile hits upload.wikimedia.org in the same tick. This caps how many are in flight and hands the
// slot on as each settles, so the same images still load, in a queue rather than a stampede.
//
// An <img> exposes no status code, so a 429 and a 404 both arrive as the same bare onError. That is
// why the retry is unconditional and capped at one: it recovers a rate-limited image transparently
// and costs a genuinely missing one a single extra request.
const IMG_MAX_INFLIGHT = 6;
const _imgWaiting = [];
let _imgActive = 0;
const _imgPump = () => {
  while (_imgActive < IMG_MAX_INFLIGHT && _imgWaiting.length) { _imgActive++; _imgWaiting.shift()(); }
};
const imgAcquire = (run) => { _imgWaiting.push(run); _imgPump(); };
const imgRelease = () => { _imgActive = Math.max(0, _imgActive - 1); _imgPump(); };

// ——— img.fuad.au: Cloudflare edge proxy over the hotlinked image hosts (source of truth:
// /img-proxy.worker.js + HUB.md, live 2026-08-22). proxied() rewrites a known host; every user
// pairs it with a fallback to the ORIGINAL url, so the worker failing — or its free-tier quota
// running dry on a big day — degrades to exactly the pre-proxy behaviour. Unknown hosts pass
// through untouched.
// The last two entries (added 2026-08-25) are CORS aliases, not cache aliases: the National
// Gallery London IIIF server and the Centre Pompidou DeepZoom host send NO Access-Control-Allow-
// Origin, so OSD's XHR for info.json / .dzi is blocked outright unless it goes through the worker.
// The worker does not know those aliases until Fuad pastes the change in his Cloudflare dashboard
// (.dtmp/tourqc-pass/WORKER_CHANGES.local.md); until then the alias 404s, OSD fires open-failed
// and the viewer falls back to the canon plate — i.e. exactly today's behaviour, never worse.
const IMG_PROXY = {
  "https://upload.wikimedia.org/": "https://img.fuad.au/upload/",
  "https://commons.wikimedia.org/": "https://img.fuad.au/commons/",
  "https://images.metmuseum.org/": "https://img.fuad.au/met/",
  "https://www.artic.edu/": "https://img.fuad.au/aic/",
  // Aliases MUST match the deployed worker's UPSTREAM map exactly (img-proxy.worker.js is the
  // canonical copy of what is pasted into the Cloudflare dashboard). An alias the worker does
  // not know 404s, which here degrades silently to the 900px canon plate — so a typo costs a
  // 679-megapixel scan and looks like nothing happened. Deployed 2026-08-25 as ngl / cpom.
  "https://www.nationalgallery.org.uk/": "https://img.fuad.au/ngl/",
  "https://www.centrepompidou.fr/": "https://img.fuad.au/cpom/",
  // Added after MEASURING the headers (2026-08-25) rather than trusting the sourcing sheet,
  // which said only NG and Pompidou lacked CORS. They don't: NGV answers with
  // acao=https://content.ngv.vic.gov.au (its own origin, useless to us) and AGSA + Whitney
  // send none at all. All three are fetched with crossOriginPolicy Anonymous, so all three
  // need the proxy. NGV is the urgent one — Zoomify fetches no descriptor, so a CORS failure
  // there shows as broken tiles with NO open-failed event and therefore no fallback.
  "https://content.ngv.vic.gov.au/": "https://img.fuad.au/ngv/",
  "https://agsa-prod.s3.amazonaws.com/": "https://img.fuad.au/agsa/",
  "https://whitneymedia.org/": "https://img.fuad.au/whitney/",
  // Art UK (2026-08-25 round 3, 9 floor-raiser plates). d3d00swyhr67nd.cloudfront.net sends NO
  // Access-Control-Allow-Origin — measured on both a 200 and a 404 — and resolveOSDSource hands
  // hires.img to OSD with cors:"Anonymous", so the un-proxied url fails the crossorigin load.
  // NOT YET IN THE WORKER: alias "artuk" must be pasted in the Cloudflare dashboard
  // (.dtmp/tourqc-pass/WORKER_ARTUK.local.md). Until then the alias 404s → open-failed → the
  // viewer rebuilds on the DIRECT url with cors:false, which loads fine, so the degradation is
  // benign and never worse than the pre-adoption plate.
  "https://d3d00swyhr67nd.cloudfront.net/": "https://img.fuad.au/artuk/",
  // Guggenheim (2026-08-25 w17, 20 adopted plates). www.guggenheim.org sends NO
  // Access-Control-Allow-Origin and no `vary` at all — measured with Origin: https://fuad.au on
  // 30 assets by the sourcing pass and re-measured here on a live row (direct: 200 image/jpeg,
  // ACAO absent). These are `type:"image"` sources opened with cors:"Anonymous", so without the
  // proxy the first open ALWAYS fails and open-failed rebuilds on the direct url with cors:false
  // — never a worse image, just a wasted round-trip. The alias earns its place by removing it.
  // DEPLOYED: verified 2026-08-25 against the live worker — /gugg/ returns 200 image/jpeg with
  // access-control-allow-origin: *, where an unknown alias returns the worker's "unknown
  // upstream" 404. (`artuk` above is still unpasted: it 404s on that same probe.)
  "https://www.guggenheim.org/": "https://img.fuad.au/gugg/",
};
const proxied = (u) => {
  if (!u) return u;
  for (const k in IMG_PROXY) if (u.startsWith(k)) return IMG_PROXY[k] + u.slice(k.length);
  return u;
};
// shared onError for PLAIN <img> tags rendered with a proxied src: one hop back to the direct
// url, then (if data-slug is present) one final hop to the Commons fallback for single-host
// museum plates (cyfrowe-cdn.mnw.art.pl / api.nga.gov). Chain: proxied → direct → Commons.
// Matches LazyImg's single-retry discipline — each distinct src is its own attempt.
const unproxy = (e) => {
  const el = e.currentTarget, orig = el.dataset && el.dataset.orig;
  if (orig && el.src !== orig) { el.src = orig; return; }
  // final hop: Commons fallback for single-host museum plates
  const slug = el.dataset && el.dataset.slug;
  const fb = slug && (window.CANVAS_FALLBACKS || {})[slug];
  if (fb && el.src !== fb[0]) el.src = fb[0];
};

// ——— Fold — disclosure wrapper animated BOTH ways (Fuad 2026-08-22: closing "fewer" and the
// pilgrimage countries/cities must ease shut, not vanish). Content mounts on open (grid-rows
// 0fr→1fr), plays the reverse animation on close, and unmounts only when that finishes — so
// the heavy reels/chips still stay out of the DOM whenever the fold is shut at rest.
// onAnimationEnd is name-guarded: child mount animations (cvChipIn) bubble through here too.
function Fold({ open, children }) {
  const [render, setRender] = useState(open);
  // `.cv-foldin` must clip while the grid-rows animation runs — that clipping IS the fold. But
  // leaving it clipped at rest ate the pilgrimage reel's hover pop, which deliberately overflows
  // upward out of its row (Fuad 2026-08-24: "hovered versions of the artworks need to have the
  // highest z-index, at the moment they're covered by the row's container"). So the fold marks
  // itself at rest once the animation ends and CSS releases the overflow only then.
  const [atRest, setAtRest] = useState(false);
  useEffect(() => { if (open) setRender(true); setAtRest(false); }, [open]);
  if (!render) return null;
  return (
    <div className="cv-fold" data-closing={!open || undefined} data-rest={atRest || undefined}
      onAnimationEnd={(e) => {
        if (!open && /cvFoldClose/.test(e.animationName)) setRender(false);
        else if (open && /cvPilOpen/.test(e.animationName)) setAtRest(true);
      }}>
      <div className="cv-foldin">{children}</div>
    </div>
  );
}

function LazyImg({ src, alt, className, title, loading, style }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);
  const [bust, setBust] = useState(0);     // retry counter; also forces a fresh request
  const held = useRef(false);              // do we hold a slot right now? (guards a double release)
  const release = () => { if (held.current) { held.current = false; imgRelease(); } };
  useEffect(() => {
    if (show || !src) return;
    const el = ref.current; if (!el) return;
    let queued = false;
    const admit = () => { queued = true; imgAcquire(() => { held.current = true; setShow(true); }); };
    if (typeof IntersectionObserver === "undefined") { admit(); return () => { if (queued) release(); }; }
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) { admit(); io.disconnect(); return; }
    }, { rootMargin: "500px" });
    io.observe(el);
    return () => { io.disconnect(); if (queued) release(); };
  }, [show, src]);
  // release on unmount too — a slot held by a tile that scrolls out of the tree would otherwise
  // shrink the pool permanently, and enough of those deadlock loading altogether.
  useEffect(() => release, []);
  const onFail = () => {
    release();
    if (bust === 0) setTimeout(() => setBust(1), 400 + Math.random() * 600);   // jittered single retry
  };
  // proxy-first: attempt 0 goes through img.fuad.au; the existing retry slot doubles as the
  // fallback and goes DIRECT (a different url is its own cache-bust). Hosts the proxy doesn't
  // know keep the original bust-retry semantics.
  const prox = proxied(src);
  const url = show
    ? (bust ? (prox !== src ? src : src + (src.includes("?") ? "&" : "?") + "_r=" + bust) : prox)
    : undefined;
  return <img ref={ref} className={className} alt={alt || ""} title={title} style={style}
    src={url} loading={loading || "lazy"} decoding="async" onLoad={release} onError={onFail} />
}

// ——— HighlightPeek — a look at a museum highlight the canon does NOT hold.
// Those thumbnails were links straight out to Wikidata, which is a fine place to READ about a work
// and a poor one to LOOK at it — leaving the site to see a picture already on screen is a strange
// trade (Fuad 2026-08-19: "I still can't click to see them"). Highlights the canon DOES hold open
// the real Reader; this is only for the rest, so it stays small: the image at a usable size, what
// little we know, and the Wikidata link still offered rather than forced.
function HighlightPeek({ item, onClose }) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";     // the page behind must not scroll under the overlay
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [item, onClose]);
  if (!item) return null;
  const big = (item.img || "").replace(/width=\d+/, "width=1400");
  return (
    <div className="cv-peek" onClick={onClose} role="dialog" aria-modal="true" aria-label={hlTitle(item)}>
      <div className="cv-peek-inner" onClick={e => e.stopPropagation()}>
        <button className="cv-peek-x" onClick={onClose} aria-label="Close">✕</button>
        {item.img && <img src={proxied(big)} data-orig={big} data-slug={item.id} onError={unproxy} alt={hlTitle(item)} />}
        <div className="cv-peek-cap">
          {/* hlTitle / hlArtist (2026-12-17): a Wikidata placeholder address is no artist, a Q-number no title */}
          <div className="cv-peek-title">{hlTitle(item)}</div>
          <div className="cv-peek-sub">
            {[hlArtist(item), item.year].filter(Boolean).join(" · ")}
            {item.qid && <>{(hlArtist(item) || item.year) ? " · " : ""}<a href={`https://www.wikidata.org/wiki/${item.qid}`} target="_blank" rel="noopener noreferrer">Wikidata ↗</a></>}
          </div>
          <div className="cv-peek-note">A highlight of the collection you haven't met.</div>
        </div>
      </div>
    </div>
  );
}

// ——— PilReel — a horizontal reel of miniatures; hovering one lifts a larger version above the strip
// with its title and artist (Fuad 2026-08-20). A stack of full-width rows was the wrong shape for
// 1,465 works you browse rather than read: the thumbnail is what you recognise a painting by, and a
// reel puts twenty of them where one row used to sit.
//
// The enlarged view is a SIBLING of the scroller, not a child, absolutely positioned above it. A
// child would be clipped by the reel's own overflow-x — that is the trap with this pattern, since
// you cannot scale a tile up inside a horizontal scroller and expect it to escape. It overlays what
// is above rather than reserving a slot, so nothing shifts as the pointer runs along the strip.
function PilReel({ works, go }) {
  const [hov, setHov] = useState(null);          // { w, x } — x anchors the pop over its tile
  const wrapRef = useRef(null);
  const onEnter = (w) => (e) => {
    const wrap = wrapRef.current; if (!wrap) return;
    const r = e.currentTarget.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    // centre the pop on the tile, then clamp so it never hangs off either end of the strip
    setHov({ w, x: Math.max(0, Math.min(r.left - wr.left + r.width / 2 - 110, Math.max(0, wr.width - 220))) });
  };
  return (
    <div className="cv-reel-wrap" ref={wrapRef} onMouseLeave={() => setHov(null)}>
      {hov && (
        <div className="cv-reel-pop" style={{ left: hov.x }}>
          {hov.w.imgGrid && <img src={proxied(hov.w.imgGrid)} data-orig={hov.w.imgGrid} data-slug={hov.w.id} onError={unproxy} alt="" />}
          <div className="cv-reel-cap">
            <b>{hov.w.title}</b>
            <span>{hov.w.artist.replace(/\s*\(.*\)$/, "")}{hov.w.year ? " · " + hov.w.year : ""}</span>
          </div>
        </div>
      )}
      <div className="cv-reel">
        {works.map(w => (
          <button key={w.id} className="cv-reel-item" data-loved={unseenRank(w) === 2 ? "true" : undefined}
            title={w.title} onMouseEnter={onEnter(w)} onFocus={onEnter(w)} onClick={() => go("work", w.id)}>
            {w.imgGrid ? <LazyImg src={w.imgGrid} alt={w.title} /> : <span className="cv-reel-none">{w.title.slice(0, 2)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ——— RevealChunks — reveal-based lazy RENDERING for long lists (Fuad 2026-07-25). Renders the first
// `initial` items immediately, then reveals `step` more each time a sentinel near the list's end scrolls
// into view. Keeps the initial DOM small on museum/artist/index pages (long walls used to mount every
// card up-front). `render(items)` receives the currently-revealed slice and returns the wall/grid markup.
function RevealChunks({ items, initial = 24, step = 24, render }) {
  const [n, setN] = useState(Math.min(initial, items.length));
  const sentinel = useRef(null);
  // reset the reveal window when the source list changes (filter/sort/route change).
  // Keyed on the items' ids, not the array's identity (2026-12-17): the museum page rebuilds its
  // lists on every render (a lazy file landing, the peek opening), and each new array folded the
  // wall back to its first 30 works under the reader's eyes. Same members = same window now.
  const sig = items.map(it => (it && (it.id || it.qid || it.title)) || "").join("|");
  useEffect(() => { setN(Math.min(initial, items.length)); }, [sig, initial]);
  useEffect(() => {
    if (n >= items.length) return;
    const el = sentinel.current; if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setN(items.length); return; }
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) { setN(v => Math.min(v + step, items.length)); return; }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [n, items, step]);
  return (
    <React.Fragment>
      {render(items.slice(0, n))}
      {n < items.length && <div ref={sentinel} className="cv-reveal-sentinel" aria-hidden="true" />}
    </React.Fragment>
  );
}

// true once an in-app navigation has pushed a history entry
let cvDidNavigate = false;

// CLOSING AN OVERLAY (2026-12-17). The reader and the study used to close with history.back() only
// when `cvDidNavigate` was set — but wall cards, museum cards, artist cards and the nav are plain
// <a href> links that never set it, so ✕ / Esc / a click outside fell to `location.hash = "#/"`:
// the visitor landed on the Wall (its filter and scroll lost), and since that PUSHED an entry,
// Back reopened the work. Now every history entry this app session makes is numbered in
// history.state (`cvIdx`, kept on Back/Forward, assigned on each new hash entry), so the question
// "is the entry beneath this one ours?" no longer depends on every link remembering a flag:
// cvIdx > 0 → history.back() (the exact page, filter and scroll it was opened from, as Back does);
// cvIdx 0 (opened cold from its own URL) → the Wall REPLACES this entry, so the work is not left
// in history ahead of the visitor. Other code that replaceStates must carry history.state over
// (the wall's ?query rewrite already does).
let cvHistIdx = 0;
(function cvTrackHistory() {
  const st = () => (history.state && typeof history.state === "object") ? history.state : null;
  const s0 = st();
  if (s0 && typeof s0.cvIdx === "number") cvHistIdx = s0.cvIdx;
  else { try { history.replaceState({ ...(s0 || {}), cvIdx: 0 }, ""); } catch (e) {} }
  window.addEventListener("hashchange", () => {
    const s = st();
    if (s && typeof s.cvIdx === "number") { cvHistIdx = s.cvIdx; return; }   // Back / Forward onto a known entry
    cvHistIdx += 1;                                                            // a new entry: a link or a hash set
    try { history.replaceState({ ...(s || {}), cvIdx: cvHistIdx }, ""); } catch (e) {}
  });
})();
function cvCloseOverlay() {
  if (cvHistIdx > 0) { history.back(); return; }
  cvReplaceWithWall();
}
// swap the current entry for the Wall (keeping its cvIdx): a cold overlay's close, and a dead link
function cvReplaceWithWall() {
  try { history.replaceState({ ...(history.state || {}), cvIdx: cvHistIdx }, "", "#/"); }
  catch (e) { location.replace("#/"); return; }
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
// the element that opened the reader (a card, a link), so closing can hand focus back to it
let cvReaderOpener = null;

function useRoute() {
  const parse = () => {
    // A wall permalink hangs its filter state off the route as a `?query` (see wallStateFromHash):
    // #/wall/impressionism?a:monet&sort=year. The router splits the PATH on "/", so the query has
    // to come off FIRST — otherwise "impressionism?a:monet" lands in `id` and corrupts the style
    // slug. `query` is handed back raw for the Wall to read; every other surface ignores it.
    const raw = (location.hash || "#/").replace(/^#\/?/, "");
    const qi = raw.indexOf("?");
    const h = qi === -1 ? raw : raw.slice(0, qi);
    const query = qi === -1 ? "" : raw.slice(qi + 1);
    const segs = h.split("/");
    return { view: segs[0] || "wall", id: segs[1] || null, part: segs[2] ? (parseInt(segs[2], 10) || 1) : 1, query };
  };
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

// 2026-12-17: an EMPTY seenConfidence fell through to "seen — unsure", so 1,749 of 1,844 wish-list
// works said "seen — unsure" beside "pilgrimage — not yet seen". Fuad 2026-12-17: "met" = seen in
// person at a museum, sure or probably. So: sure / probably say "seen"; a real "unsure" gets an
// honest chip that claims no sighting (the app counts it unseen: isUnseen); empty → no chip at all.
function ConfChip({ conf }) {
  if (conf !== "sure" && conf !== "probably" && conf !== "unsure") return null;
  const label = conf === "sure" ? "seen — sure" : conf === "probably" ? "seen — probably" : "memory unsure";
  return <span className="cv-chip" data-k={"conf-" + conf}>{label}</span>;
}

// ——— STABLE MASONRY (Fuad 2026-09-28: "when loading new objects, these tend to kind of rearrange the rows,
// some paintings end up going to the top … ideally we'd just populate artworks at the bottom and not shuffle
// anything that was first chosen"). CSS multi-column (the old .cv-wall) re-BALANCES every column whenever
// content is added, so each "hang 48 more" re-dealt the tiles already on screen. Here every work is dealt
// ONCE to the shortest column and keeps that slot: a batch appended to the same list only extends the
// columns downward. The layout restarts only when the list stops being a prefix-extension of the last one
// (a filter/sort/hang change) or the column count changes (a breakpoint). Heights are ESTIMATED from the
// measured plate size (w.px — every imaged work but ~24) plus a rough label height; an estimate can only
// make columns a little uneven, never move a tile. Breakpoints mirror the old column-count rules.
const wallCols = (vw) => vw <= 620 ? 2 : vw <= 900 ? 3 : vw <= 1200 ? 4 : vw <= 1500 ? 5 : 6;
function useWallCols() {
  const [n, setN] = useState(() => wallCols(window.innerWidth));
  useEffect(() => {
    const on = () => setN(wallCols(window.innerWidth));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return n;
}
function estCardH(w, colW) {
  const hasImg = !!w.imgGrid;
  const imgH = hasImg ? colW * (w.px ? w.px[1] / w.px[0] : 1.25) : 0;
  const chars = Math.max(1, Math.floor((colW - 24) / 7.4));            // ~serif title glyphs per line
  const lines = Math.min(3, Math.ceil((w.title || "").length / chars));
  const label = 40 + 17 * lines + (hasImg ? 0 : 60);                    // byline + padding (+ text-card note)
  return imgH + label + 8;                                              // + the 8px card margin
}
function StableWall({ works, className, go }) {
  const cols = useWallCols();
  const mem = useRef({ cols: 0, ids: [], at: [], h: [] });
  const m = mem.current;
  const prefixOK = m.cols === cols && m.ids.length <= works.length && m.ids.every((id, i) => works[i].id === id);
  if (!prefixOK) { m.cols = cols; m.ids = []; m.at = []; m.h = new Array(cols).fill(0); }
  const colW = Math.max(120, (Math.min(window.innerWidth, 2400) - 48 - 8 * (cols - 1)) / cols);
  for (let i = m.ids.length; i < works.length; i++) {
    let c = 0;
    for (let k = 1; k < cols; k++) if (m.h[k] < m.h[c] - 1) c = k;   // shortest column, leftmost on ties
    m.ids.push(works[i].id); m.at.push(c); m.h[c] += estCardH(works[i], colW);
  }
  // a SHRUNK list with the same prefix (pager reset) keeps its deal; just render what is present
  const lanes = Array.from({ length: cols }, () => []);
  for (let i = 0; i < works.length; i++) lanes[m.at[i]].push(works[i]);
  return (
    <div className={className + " cv-wall-mason"}>
      {lanes.map((lane, c) => <div key={c} className="cv-wcol">{lane.map(w => <Card key={w.id} w={w} go={go} />)}</div>)}
    </div>
  );
}
// ——— MusWall — every wall on a museum page (2026-12-17). The museum walls were the last CSS
// multi-column walls: each chunk of 30 that mounted on scroll re-balanced every column, so the work
// at the centre of the screen moved 870px and 1,408px on rijksmuseum and up to 2,514px on met-nyc,
// and real clicks landed on the wrong work. The owner's ruling for the Wall (2026-09-28: "ideally
// we'd just populate artworks at the bottom and not shuffle anything that was first chosen") now
// holds here too: the chunks still reveal 30 at a time, and each work is dealt ONCE to the shortest
// lane (StableWall's rule and estimates) and keeps that slot. The lead island (heading + filters)
// sits above the lanes, full width, as it did as the column-span:all first child.
function MusWall({ works, lead, go }) {
  return <RevealChunks items={works} initial={30} step={30} render={(slice) => <MusLanes works={slice} lead={lead} go={go} />} />;
}
function MusLanes({ works, lead, go }) {
  const cols = useWallCols();
  const mem = useRef({ cols: 0, ids: [], at: [], h: [] });
  const m = mem.current;
  const prefixOK = m.cols === cols && m.ids.length <= works.length && m.ids.every((id, i) => works[i].id === id);
  if (!prefixOK) { m.cols = cols; m.ids = []; m.at = []; m.h = new Array(cols).fill(0); }
  const colW = Math.max(120, (Math.min(window.innerWidth, 2400) - 48 - 8 * (cols - 1)) / cols);
  for (let i = m.ids.length; i < works.length; i++) {
    let c = 0;
    for (let k = 1; k < cols; k++) if (m.h[k] < m.h[c] - 1) c = k;
    m.ids.push(works[i].id); m.at.push(c); m.h[c] += estCardH(works[i], colW);
  }
  const lanes = Array.from({ length: cols }, () => []);
  for (let i = 0; i < works.length; i++) lanes[m.at[i]].push(works[i]);
  return (
    <div className="cv-wall cv-mus-wall cv-mus-stable">
      {lead && <div className="cv-mus-lead">{lead}</div>}
      <div className="cv-mus-lanes">
        {lanes.map((lane, c) => (
          <div key={c} className="cv-wcol">
            {lane.map(w => (
              <div className="cv-mus-cardwrap" key={w.id}>
                {hasReadPass(w) && <span className="cv-mus-read" title="has a read / study">✦</span>}
                <Card w={w} go={go} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Card({ w, go }) {
  const img = w.imgGrid;
  const title = w.label && !/^TBC/.test(w.title) ? w.title : w.title.replace(/^TBC — /, "");
  const byline = w.artist.replace(/\s*\(.*\)$/, "") + (w.year ? " · " + w.year : "");
  return (
    <a className={"cv-card" + (img ? "" : " cv-text")} data-conf={w.seenConfidence}
      href={"#/work/" + w.id}
      // hover shows the RAW Wikidata kind next to the title — the medium chips are deliberately
      // coarse, and this is where "woodblock print", "cage cup", "diorama" or "group of casts"
      // stays visible instead of being flattened into "works on paper" / "objects".
      title={w.title + ((mediumOf(w) && mediumOf(w)[1]) ? " · " + mediumOf(w)[1] : "")}>
      {/* THE CORNER BADGE IS A HOVER AFFORDANCE (Fuad 2026-09-13, in two steps: "not correct, hide
          them", then "we can have those appear on hover, though, for floored, loved, liked").
          Standing on every card it was noise — ★ on 203, ♥ on 260 and the thumb on 1,449 of 2,745
          tiles, so most of the wall wore a mark and the mark therefore said nothing. On hover the
          logic inverts: you are already asking about THIS tile, so one glyph in its corner is an
          answer rather than a texture. All three tiers show, because at that point there is nothing
          left for them to compete with. */}
      {isFloored(w) ? <span className="cv-fav">★</span>
        : isLoved(w) ? <span className="cv-fav">♥</span>
        : isLiked(w) ? <span className="cv-fav cv-fav-thumb"><ThumbIcon /></span> : null}
      {/* The wall is a CSS-column masonry, so an image with no src collapses to zero height and
          the whole column reflows. art_imgsize gives real dimensions, so reserve the space with
          aspect-ratio and the tile holds its shape while the src is still withheld — which also
          kills the layout shift that used to happen as each image landed. Works with no measured
          size (24 of them) keep the plain img, where the natural aspect is doing that job. */}
      {img && (w.px
        ? <LazyImg src={img} alt={w.title + " — " + byline} style={{ aspectRatio: `${w.px[0]} / ${w.px[1]}` }} />
        : <LazyImg src={img} alt={w.title + " — " + byline} />)}
      <div className="cv-label">
        <div className="cv-title">{title}</div>
        {/* the year sits in its own span so phones can drop it (Fuad 2026-09-28) — alt text keeps it */}
        <div className="cv-byline">{w.artist.replace(/\s*\(.*\)$/, "")}{w.year ? <span className="cv-byline-yr">{" · " + w.year}</span> : null}</div>
        {/* no cataloguing note on the tile any more (2026-12-17): w.note is the working record
            (sources, Q-numbers, deck provenance) and printed raw here; the reader is its place.
            The line below now says the actual reason there is no picture — see noImageWhy. */}
        {!img && <div className="cv-why">{noImageWhy(w)}</div>}
      </div>
      {/* hover-peek Info was tried and DISABLED the same day (Fuad 2026-08-15: "this
          doesn't look right") — don't re-add without asking. The fused Info lives on the
          work page; the byline fix (.cv-byline rename) stays. */}
    </a>
  );
}

// ——— the Wall: filter chips × museum select × sort, capped at 48 with reversible load-more.
// Sorts: "hang" (salon rhythm, the default) · "affinity" (affinity gravity) · "tierhue" (tier +
// hue drift). year/artist/museum were retired 2026-08-28 (Fuad: "year/artist/museum do not earn
// their slots currently"). A hidden "colour" sort still exists — chip/pick-driven, displays as
// "hang" in the box. Trio approved by Fuad 2026-08-27/28.
const CAP = 48;
// TWO independent axes (Fuad 2026-08-20), each multi-select and OR'd within itself, AND'd across.
//
// MARKS are the feeling, in THREE tiers since 2026-09-13. The ♥ row was 62% of the wall and so
// filtered almost nothing: the mark shown as "loved" was really the bulk `liked` import wearing a
// heart, which is the counter-intuitive translation this note used to describe and defend. They are
// separate tiers, not nested — "loved" once resolved to floored ∪ liked, 1,833 of 1,894 works.
//   ★ floored    203 — the in-the-moment knockout
//   ♥ loved      260 — marked, on a work he KNOWS he stood in front of
//   👍 liked   1,449 — marked, but not (yet) properly met
// The loved/liked cut was SEEDED from the encounter (liked + seenConfidence "sure"), NOT derived
// live from it: `loved` is a real flag in artworks.js, so marks and status remain the two
// independent axes they have always been, and a never-seen work can still be promoted to ♥ by hand.
// "unsure" deliberately does not qualify as met — the pilgrimage already treats an unsure sighting
// as not-yet-properly-seen, so calling it loved would contradict the site's own rule. That leaves
// exactly one work passing "loved" AND "not seen" today; the intersection is thin, not sealed.
//
// STATUS is the encounter: did you stand in front of it, are you unsure, is it still to come. All
// six chips used to share one radio group, so "floored things I still haven't seen" — the question
// the pilgrimage exists to answer — could not be asked.
// Each filter carries a full label and a phone label. The glyph alone is enough on a phone for
// the two marks — a star and a heart are already the vocabulary the cards use — while the status
// filters keep their words, because "seen" and "not seen" have no agreed symbol and guessing one
// would be worse than the space it saves (Fuad 2026-08-22).
// "seen — sure" became "Seen" and "pilgrimage" became "Not seen" on BOTH sizes: the old pair named
// the data model (a confidence value, an aspiration) rather than the thing you are asking for.
// UNMARKED is the fourth chip (Fuad 2026-09-14), and it is the only one that names an ABSENCE: the
// 872 works no tier has claimed. It is deliberately WORDS-ONLY — asked for an icon, Fuad's answer was
// "OK, no icon", and he is right that there is no honest glyph for "nothing was said". A hollow ring
// would read as a fourth grade rather than as the lack of one.
// It earns its place because the absence is not uniform: 724 of those works are `wish` rows already
// reachable through the "not seen" status chip, but 140 were SEEN for certain and never rated — The
// Kiss, Whistler's Mother, The Thinker, the Winged Victory, long runs of Rembrandt and Turner from
// bulk museum days where only the standouts got marked. Crossing this chip with "seen" is what
// isolates those, which is why it belongs on the MARK axis and not in the status row: marks and
// status already AND against each other, so the interesting question composes out of the two rows
// rather than needing a concept of its own.
// [key, word, glyph (null = the drawn thumb, false = no icon at all), title, phoneGlyph]
// The 5th slot exists only for `unmarked`: it shows the WORD on desktop, where a glyph next to ★ ♥
// 👍 would read as a fourth grade rather than the lack of one — but on a phone the row compacts to
// glyphs, and the word there is both long and the odd one out. ○ is the negative space of the other
// three, which is exactly what it means at that size (Fuad 2026-09-14).
const MARK_FILTERS = [
  ["floored", "peaked", "★", "peaked — the in-the-moment knockout"],
  ["loved", "loved", "♥", "loved — marked, and you know you stood in front of it"],
  ["liked", "liked", null, "liked — marked, but not yet properly met"],
  ["unmarked", "OK", false, "OK — no stronger verdict recorded. Cross it with “seen” for the ones you stood in front of and never rated.", "○"],
];
const STATUS_FILTERS = [["sure", "seen", "seen"], ["unsure", "unsure", "unsure"], ["wish", "not seen", "not seen"]];
// EYE ICONS for the seen axis on phones (Fuad 2026-08-30). The three states are one idea at three
// degrees, so they get one glyph at three degrees rather than three unrelated marks: open eye,
// half-lidded eye, closed lid. Drawn rather than typed — the unicode eyes render as colour emoji on
// most phones and would not sit in a mono filter row. Each keeps its word in the button title.
const EyeIcon = ({ state }) => (
  <svg className="cv-eye" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    {state === "closed" ? (
      <React.Fragment>
        <path d="M2.5 11.5c3 3.6 6.2 5.4 9.5 5.4s6.5-1.8 9.5-5.4" />
        <path d="M4.6 15.1 3.1 17.2M12 16.9v2.4M19.4 15.1l1.5 2.1" />
      </React.Fragment>
    ) : (
      <React.Fragment>
        <path d="M2 12s4-6.4 10-6.4S22 12 22 12s-4 6.4-10 6.4S2 12 2 12z" />
        <circle cx="12" cy="12" r="2.6" />
        {/* half-lidded: a lid drawn down over the top of the same eye */}
        {state === "half" && <path d="M2.6 10.4c3.4-1.5 6.5-2.2 9.4-2.2s6 .7 9.4 2.2" strokeWidth="2.4" />}
      </React.Fragment>
    )}
  </svg>
);
// THUMBS UP for the liked tier (Fuad 2026-09-13), drawn rather than typed for the same reason the
// eyes are: 👍 has emoji presentation on every phone and would land as a colour sticker in a row of
// mono glyphs. ★ and ♥ stay typed — they have text presentation and are already how the cards mark.
// IT HAS TO PASS FOR A TYPED GLYPH (Fuad 2026-09-13, second cut: "too thick and overpowering").
// The first cut was the eyes' idiom — a 14px outline on a 1.9 stroke — which is the right call for
// the status axis, where the eye is the only mark in its group and carries a shape no character
// offers. It is the wrong call next to ★ and ♥: those are SOLID glyphs set at the row's own 10.5px,
// so an outline a third larger read as a different class of thing shouting over its neighbours.
// Solid fill, no stroke, and sized in em rather than px so it tracks the font wherever it lands —
// the 10.5px filter rows, the work page's chips, the museum tallies — exactly as the two characters
// beside it do.
const ThumbIcon = () => (
  <svg className="cv-thumb" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" />
  </svg>
);
// ONE renderer for a mark chip's face, shared by the Wall, the museum page and the artist page. All
// three inlined the same pair of spans, and a third tier is exactly the moment that stops being
// harmless. `glyph` null means "draw the thumb"; cv-f-icon gives the svg a real gap from its word.
// glyph === false means WORDS ONLY (the unmarked chip). It is distinct from null, which asks for the
// drawn thumb — so the phone variant has to fall back to the word rather than to an icon, or the
// button would render empty at that size.
const MarkFace = ({ word, glyph, phoneGlyph }) => {
  const bare = glyph === false;          // words-only at full size
  const icon = bare ? null : (glyph || <ThumbIcon />);
  return (
    <React.Fragment>
      <span className={"cv-f-full" + (glyph || bare ? "" : " cv-f-icon")}>{icon}{glyph ? " " : null}{word}</span>
      {/* a words-only chip still needs SOMETHING at phone size, where the row compacts to glyphs:
          its phoneGlyph if it has one, else the word, so the button can never render empty. */}
      <span className="cv-f-tiny">{bare ? (phoneGlyph || word) : icon}</span>
    </React.Fragment>
  );
};
const STATUS_ICON = { sure: "open", unsure: "half", wish: "closed" };
// the four tiers are mutually exclusive and exhaustive — every work answers exactly one of them,
// which is what lets the chip counts add up to the wall.
const isUnmarked = (w) => !isFloored(w) && !w.loved && !w.liked;
const markPass = (w, k) => k === "floored" ? isFloored(w) : k === "loved" ? isLoved(w)
  : k === "liked" ? isLiked(w) : isUnmarked(w);
const statusPass = (w, k) =>
  k === "sure" ? w.seenConfidence === "sure"
  : k === "unsure" ? (w.seenConfidence != null && w.seenConfidence !== "sure")
  // pilgrimage: an explicit wish, or an unsure sighting you marked — you want to see it properly
  : !!(w.wish || (w.seenConfidence === "unsure" && (softMark(w) || isFloored(w))));
// ✦ HAS A READ and ⤢ HAS A TOUR — ONE definition for every page (Fuad 2026-09-10, filtering on the
// artist page: "Has a Read needs to be optional and possible to choose with the other types"). The
// museum page carried its own copy of this rule and the artist page was about to grow a third;
// "loved" already drifted between the Wall and the museum page exactly that way (see the note above
// the museum page's filter model in MuseumView), and a chip meaning one thing here and another there is
// worse than no chip. A "read" is a written reading (art-about.js) OR a walked study tour
// (art_inspect.js) — a tour IS a read of the surface, so ⤢ is a subset of ✦, not a rival to it.
// ⚠ both globals are LAZY (see LAZY_DATA): read them at CALL time, never cache them at module
// scope, and any useMemo that filters on them must list useLazyGen()'s counter in its deps.
const hasReadPass = (w) => !!((window.CANVAS_ART_ABOUT || {})[w.id] || (window.CANVAS_INSPECT || {})[w.id]);
const hasTourPass = (w) => !!((window.CANVAS_INSPECT || {})[w.id]);
// toggle a value in and out of a filter Set without mutating the one React is holding — the same
// add/remove the Wall's toggleMark/toggleStatus do, shared by the museum and artist chip rows.
const toggleInSet = (set, v) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n; };
const weight = (w) => isFloored(w) ? 0 : (softMark(w) ? 1 : 2);
// arrangement helpers — dominant-hue of a work (grey/no-palette sort last), primary movement,
// and century band. All from data already loaded (CANVAS_PALETTE, AD.artists movementQids, year).
const palHueOf = (w) => { const p = (window.CANVAS_PALETTE || {})[w.id]; if (!p || !p[0]) return 999; const h = hexHue(p[0]); return h < 0 ? 998 : h; };
// PICK-A-COLOUR SORT (Fuad 2026-08-20: "it'd be nice if we could select our own palette and sort
// this way"). Distance is measured against EVERY swatch a work carries, not just the dominant one —
// a painting that is mostly sky but holds the red you asked for should still surface, and keying on
// swatch [0] alone would bury it. Works with no palette sort LAST rather than first, so the wall
// never opens on a block of unknowns.
const SPECTRUM_PICKS = [
  ["", "hue ramp"], ["#b23b2e", "red"], ["#c8762a", "amber"], ["#c2a53c", "gold"],
  ["#4a7a45", "green"], ["#2f6285", "blue"], ["#6b4b86", "violet"], ["#6f6257", "earth"],
  ["#20222a", "near-black"], ["#e6e0d4", "near-white"],
];
const rgbOf = (hex) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ""); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; };
const palDistTo = (w, target) => {
  const p = (window.CANVAS_PALETTE || {})[w.id]; if (!p || !p.length || !target) return 1e9;
  let best = 1e9;
  for (const hex of p) {
    const c = rgbOf(hex); if (!c) continue;
    const d = (c[0] - target[0]) ** 2 + (c[1] - target[1]) ** 2 + (c[2] - target[2]) ** 2;
    if (d < best) best = d;
  }
  return best;
};
// ERA BANDS — the retired chip row (Fuad 2026-08-20, replacing Timeline mode; retired 2026-09-08
// for the YEAR RANGE slider below). KEPT because the permalink parser still reads them: an old
// shared link carrying `er=e1890+e1900` maps its keys through this table onto a [lo, hi] span, so
// every wall URL ever copied still opens on the years it meant (see parseYearSpan). Sized off the
// real distribution rather
// than round numbers: the median work is from 1888 and the middle half sits 1865-1906, so a
// century split would have produced one enormous 1800s bucket doing no work. These seven keep
// every band between roughly 150 and 380 works, with the thin pre-1800 tail merged into one.
const ERAS = [
  ["pre1800", "before 1800", -9999, 1799],
  ["e1800", "1800–49", 1800, 1849],
  ["e1850", "1850–74", 1850, 1874],
  ["e1875", "1875–89", 1875, 1889],
  ["e1890", "1890s", 1890, 1899],
  ["e1900", "1900–19", 1900, 1919],
  ["e1920", "1920 on", 1920, 9999],
  ["undated", "undated", null, null],
];
// ── YEAR RANGE (Fuad 2026-09-08: "a draggable time period handles over a line … which should give
// more power and take less space than the current Era buttons"). Eight OR'd chips become one
// [lo, hi] span, and the row of buttons becomes one line.
//
// THE AXIS IS NOT LINEAR, BECAUSE THE COLLECTION IS NOT. Measured over the 2,592 dated works
// (2026-09-08): median 1884, middle half 1865–1906, 83% inside 1800–1949, a 405-work tail spread
// across the 2,600 years before 1800 (earliest -825), and 28 works after 1950. A linear
// 825 BCE–2030 axis would spend well over half its width on 0.4% of the canon and crush the
// Impressionist decades — where every real question on this wall lives — into a few pixels.
//
// So the handles run over STOPS: evenly spaced in PIXELS, unevenly spaced in YEARS.
//   · centuries before 1800, halved from 1550 on and quartered through the 18th (1750–99 alone
//     holds 146 works, so a bare 1700→1800 step would have hidden the late-Georgian block)
//   · one stop per HALF-DECADE 1800–1950 — the dense middle, 31 stops, ~2,150 works
//   · coarse again after (1960 · 1970 · 1980 · 1990 · 2000 · 2010 · now), where 28 works are left
// 49 stops / 48 intervals.
//
// RESOLUTION DOUBLED (Fuad 2026-09-10) — "let's try to make it even more incremental, right now the
// bar is about 20 steps, we'll need more precision." It was 26 stops / 25 intervals, one per decade
// through the middle; every interval is now half that, so 1865–1906 (the middle half of the whole
// collection) is 9 bites instead of 4 and a five-year question can actually be asked. Nothing else
// had to change for it: yearToPos, posToStop, stopIndexOf and the histogram all read the array's
// length rather than a baked-in count, and the ends are the same two sentinels they always were.
const YEAR_STOPS = [-9999, 1300, 1400, 1500, 1550, 1600, 1650, 1700, 1725, 1750, 1775,
  1800, 1805, 1810, 1815, 1820, 1825, 1830, 1835, 1840, 1845, 1850, 1855, 1860, 1865, 1870,
  1875, 1880, 1885, 1890, 1895, 1900, 1905, 1910, 1915, 1920, 1925, 1930, 1935, 1940, 1945, 1950,
  1960, 1970, 1980, 1990, 2000, 2010, 2030];
const YEAR_MIN = YEAR_STOPS[0], YEAR_MAX = YEAR_STOPS[YEAR_STOPS.length - 1];
// The ends are SENTINELS, not dates: -9999 has to clear the 825 BCE bronze and 2030 has to stay
// ahead of the calendar. They print as words so nobody reads a fake year off the control.
const yearLabel = (y) => y <= YEAR_MIN ? "earliest" : y >= YEAR_MAX ? "now" : String(y);
// Only these get a printed label. Every stop is still visible — the 1 px gaps between the histogram
// bars ARE the stops — but labelling all 49 would be an unreadable wall of numbers at any width.
// 1600 LOST ITS LABEL 2026-09-10, measured rather than guessed. Two things happened to it at once:
// the axis doubled its resolution, which slid 1600 from 12% of the rail to 10.4%, and the readout
// moved in beside the bar, which took the track from 539px to 438px. "earliest" is pinned at the
// left edge and is eight monospace characters — 40.8px at 8.5px/0.6em — while 1600's label now
// starts 35.6px in, so the two collided outright ("earliesf600" in the 4× screenshot). Clearing it
// would need a 518px track; a 390px phone has about 340px, so no width this control ever gets would
// have fixed it. 1700 and 1750 were both tried on paper: 1700 still clips "earliest" on a phone and
// 1750 collides with 1800. So the pre-1800 third goes unlabelled, which the histogram's own shape
// already argues for — 405 of 2,745 works spread over 2,600 years, versus six labels across the
// stretch where the questions actually are.
const YEAR_TICKS = new Set([-9999, 1800, 1850, 1900, 1950, 2030]);
// year → 0..1 along the piecewise axis. INTERPOLATES inside the containing interval, so a span
// restored from a legacy era link (1875–1889 — neither is a stop) draws its handles where it
// actually is instead of being rounded before it is ever shown.
function yearToPos(y) {
  const N = YEAR_STOPS.length;
  if (!(y > YEAR_MIN)) return 0;
  if (y >= YEAR_MAX) return 1;
  let i = 0; while (i < N - 2 && YEAR_STOPS[i + 1] <= y) i++;
  const a = YEAR_STOPS[i], b = YEAR_STOPS[i + 1];
  return (i + (y - a) / (b - a)) / (N - 1);
}
// 0..1 → the nearest stop's index. Dragging and the arrow keys always land ON a stop; there is no
// in-between year to reach by hand, which is what keeps the two directions agreeing.
const posToStop = (t) => Math.max(0, Math.min(YEAR_STOPS.length - 1, Math.round(t * (YEAR_STOPS.length - 1))));
// index of the stop nearest a year — where the keyboard starts when the value came off a legacy
// link and is not a stop itself.
function stopIndexOf(y) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < YEAR_STOPS.length; i++) { const d = Math.abs(YEAR_STOPS[i] - y); if (d < bd) { bd = d; best = i; } }
  return best;
}
// A span covering the whole axis is not a filter, it is "all years" — the wall stores it as NO span
// (nothing in the URL, undated works back in) so the two can never disagree.
const spanIsAll = (sp) => !sp || (sp[0] <= YEAR_MIN && sp[1] >= YEAR_MAX);
// THE FILTER: a work passes when lo <= year <= hi, both endpoints inclusive.
// UNDATED WORKS (153 of 2,745 — `year` null or absent) are IN while no span is set and OUT the
// moment one is. Same rule the medium and quality chips already apply to an unknown bucket: "made
// between 1880 and 1925" is a question about a date, and a work with no date cannot answer it.
// Sweeping them in would drop a work of unknown century into every span the user ever drags, and
// silently guessing a date for them is the guess this pipeline refuses to make.
const yearPass = (w, sp) => typeof w.year === "number" && w.year >= sp[0] && w.year <= sp[1];
const centuryOf = (w) => w.year ? Math.floor(w.year / 100) * 100 : null;

// ——— MOVEMENTS ———————————————————————————————————————————————————————————————
// Wikidata files movement on the ARTIST (P135), never on the canvas — so a style here always
// means "by an artist Wikidata calls an Impressionist", not "this picture is Impressionist".
// The copy says so; don't let the UI imply otherwise.
//
// Raw labels need a pass before they're fit to show: case is inconsistent ("Expressionism" and
// "expressionism" are separate labels, likewise Naturalism), "Baroque painting" is just Baroque,
// and Jules Bastien-Lepage's movement is literally "potato" (Wikidata junk, 2026-08-07).
const MOV_DROP = new Set(["potato"]);
const MOV_ALIAS = { "Baroque painting": "Baroque" };
// Title-case the first word and each space-separated word after it. Hyphen continuations are left
// alone on purpose, so "Post-impressionism" and "Ukiyo-e" keep the form the literature uses.
const movLabel = (s) => (MOV_ALIAS[s] || s).replace(/^[a-zà-ÿ]/, c => c.toUpperCase()).replace(/ ([a-zà-ÿ])/g, (m, c) => " " + c.toUpperCase());
const movSlug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
// ALL of an artist's movements, cleaned and deduped. Filtering matches ANY of them: reading only
// movementQids[0] hides most of the collection — Neo-impressionism is 1 work by primary and 23 by
// any, Bauhaus 0 vs 14, Fauvism 1 vs 11.
const movsOf = (w) => {
  const a = AD.artists[w.artistId];
  if (!a || !a.movementQids) return [];
  const out = [];
  for (const q of a.movementQids) {
    const raw = (AD.movements || {})[q];
    if (!raw || MOV_DROP.has(raw)) continue;
    const l = movLabel(raw);
    if (!out.includes(l)) out.push(l);
  }
  return out;
};
// grouped Movements mode needs ONE bucket per work, so it still keys off the primary movement.
const movOf = (w) => movsOf(w)[0] || null;
// every movement present in the canon, by work count — the chip row's source of truth
const movIndex = () => {
  const counts = {};
  for (const w of WORKS) for (const m of movsOf(w)) counts[m] = (counts[m] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, n]) => ({ label, n, slug: movSlug(label) }));
};

// how many style chips sit on the row before the rest fold into "+N more"
const STYLE_CHIPS = 12;

// ——— SALON RHYTHM — the "hang order" sort (Fuad approved: salon rhythm w/ hue smoothing, 2026-08-27)
// The old hang was a flat tier sort: every floored/favorite up front, then the rest — a wall that
// opened on a wall of trophies and dribbled out. This arranges the SAME set the way a salon is hung:
// anchors are spread evenly down the wall, and the stretch after each anchor is chosen to belong with
// it — same movement first, then nearest colour — so the eye travels in little runs rather than one
// front-loaded clump. Plain-language rhythm: anchor, then a short passage of kin (by style, warmed to
// its hue), then the next anchor, and so on. Liked works fill a passage before unmarked ones; works
// with no swatch sit at the tail of their passage; image-less works sink to the very end (images-first
// instinct preserved). Fully deterministic — same list in, same wall out, no randomness, no Date.
//
// Complexity: O(n log n) for the initial hue sort of each movement bucket + O(n·anchors) greedy fill.
// We bucket non-anchors by movement ONCE and keep each bucket hue-sorted, so segment assignment is a
// pointer-walk over buckets, never an O(n²) scan of the full ~2.7k list.
// PRNG: reuses the file's existing `mulberry32` (declared with the Today's-Hang helpers further
// down — same seed → same wall; module-scope const, evaluated before any render runs). Seed 0
// never reshuffles (every call site guards on seed), so the default hang is byte-identical.

function salonOrder(list, seed = 0) {
  // RESHUFFLE (Fuad approved seeded shuffle, 2026-08-27). `seed` deterministically varies the hang
  // WITHOUT touching the salon logic: seed 0 takes every default-preserving branch below, so the
  // out-of-the-box wall is unchanged. A non-zero seed (a) rotates each movement bucket's starting
  // point and (b) shifts which segments get the leftover slack — two knobs that reshuffle the
  // *arrangement* while keeping the same anchors, spacing target and kin logic. Anchors stay
  // hue-sorted (a stable spine); only the passages between them re-cast.
  const rng = seed ? mulberry32(seed >>> 0) : null;
  // image-less works never compete for anchor/affinity slots — they append at the very end, in their
  // own flat weight/hue order, so the wall opens and stays on pictures for as long as it can.
  const imgd = list.filter(w => w.imgGrid);
  const noImg = list.filter(w => !w.imgGrid)
    .sort((a, b) => weight(a) - weight(b) || palHueOf(a) - palHueOf(b));

  // ANCHORS = floored/favorite (weight 0). If there are none, or effectively all works are anchors,
  // there is no rhythm to build — fall back to the old flat instinct (weight then hue), still stable.
  const anchors = imgd.filter(w => weight(w) === 0);
  const rest    = imgd.filter(w => weight(w) !== 0);
  if (!anchors.length || !rest.length) {
    return [...imgd.sort((a, b) => weight(a) - weight(b) || palHueOf(a) - palHueOf(b)), ...noImg];
  }

  // Deterministic anchor order: hue-sorted so the spread itself has a colour progression, id as the
  // final tiebreak so equal-hue anchors never depend on the input list's incoming order.
  anchors.sort((a, b) => palHueOf(a) - palHueOf(b) || String(a.id).localeCompare(String(b.id)));

  // Non-anchors bucketed by PRIMARY movement once, each bucket hue-sorted and liked-before-unmarked so
  // pulling "the next kin of movement M nearest this hue" is a cheap pointer walk. "" = no movement.
  const buckets = new Map();            // movement label -> [works], hue+weight sorted
  for (const w of rest) {
    const k = movOf(w) || "";
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(w);
  }
  for (const arr of buckets.values())
    arr.sort((a, b) => weight(a) - weight(b) || palHueOf(a) - palHueOf(b) || String(a.id).localeCompare(String(b.id)));
  // SEEDED ROTATION: a non-zero seed cyclically rotates each bucket's already-sorted contents by a
  // per-bucket amount, so the greedy pull still walks a coherent hue-ordered ring but STARTS at a
  // different work. Seed 0 skips this entirely — the buckets keep their canonical order.
  if (rng) {
    for (const arr of buckets.values()) {
      if (arr.length < 2) continue;
      const off = Math.floor(rng() * arr.length);
      if (off) { const head = arr.splice(0, off); for (const w of head) arr.push(w); }
    }
  }
  const ptr = new Map();                // bucket -> next-unused index (greedy, no splice churn)
  for (const k of buckets.keys()) ptr.set(k, 0);
  const takenLeft = new Set(buckets.keys());   // buckets that still have works to give

  // N = even spacing target: an anchor roughly every Nth slot, clamped 4..10 so tiny walls don't put
  // every work between anchors and huge walls don't scatter them to invisibility.
  const total = imgd.length;
  const N = Math.min(10, Math.max(4, Math.ceil(total / anchors.length)));
  // Base passage length between anchors is N-1; the leftover after anchors·N is dealt to the earliest
  // segments so counts stay deterministic and nothing is dropped.
  const segLen = new Array(anchors.length).fill(N - 1);
  let leftover = rest.length - anchors.length * (N - 1);
  // The leftover slack is dealt from segment 0 by default; a non-zero seed starts the deal at a
  // seeded segment instead, so the longer passages sit under different anchors. Wrap-around keeps
  // the total identical, so no work is dropped or duplicated. Seed 0 starts at 0 as before.
  const dealStart = rng ? Math.floor(rng() * anchors.length) : 0;
  for (let n = 0, i = dealStart; leftover > 0; i = (i + 1) % anchors.length, n++, leftover--) segLen[i]++;

  // Pull the `need` works most akin to `anchor`: same movement first (nearest hue within it), then any
  // movement by nearest hue. Greedy over the pre-sorted buckets — each pull is a pointer advance.
  const pullKin = (anchor, need) => {
    const out = [];
    const aHue = palHueOf(anchor);
    const aMov = movOf(anchor) || "";
    const nextFrom = (k) => {                     // peek/advance a bucket, skipping exhausted ones
      let i = ptr.get(k);
      const arr = buckets.get(k);
      while (i < arr.length && arr[i] == null) i++;
      return i < arr.length ? { i, w: arr[i] } : null;
    };
    const take = (k, i) => { const arr = buckets.get(k); const w = arr[i]; arr[i] = null; ptr.set(k, i + 1); if (nextFrom(k) == null) takenLeft.delete(k); return w; };
    // 1) same-movement kin, in the bucket's own hue order (already sorted), up to `need`.
    if (aMov && buckets.has(aMov)) {
      let hit = nextFrom(aMov);
      while (hit && out.length < need) { out.push(take(aMov, hit.i)); hit = nextFrom(aMov); }
    }
    // 2) fill the remainder with the globally nearest-hue available work across all live buckets.
    while (out.length < need && takenLeft.size) {
      let best = null, bestD = Infinity;
      for (const k of takenLeft) {
        const hit = nextFrom(k); if (!hit) continue;
        const wh = palHueOf(hit.w);
        // hue distance on the colour wheel; no-swatch works (998/999) fall out to a large constant so
        // they land at a segment's tail rather than being chased.
        const d = wh >= 360 ? 1e6 + wh : Math.min(Math.abs(wh - aHue), 360 - Math.abs(wh - aHue));
        if (d < bestD || (d === bestD && String(hit.w.id).localeCompare(String(best.w.id)) < 0)) { best = { k, ...hit }; bestD = d; }
      }
      if (!best) break;
      out.push(take(best.k, best.i));
    }
    return out;
  };

  const woven = [];
  for (let a = 0; a < anchors.length; a++) {
    woven.push(anchors[a]);
    for (const w of pullKin(anchors[a], segLen[a])) woven.push(w);
  }
  // Any non-anchor the greedy fill didn't reach (rounding slack) appends in hue order, then no-image.
  const placed = new Set(woven.map(w => w.id));
  const tail = rest.filter(w => !placed.has(w.id))
    .sort((a, b) => weight(a) - weight(b) || palHueOf(a) - palHueOf(b));
  return [...woven, ...tail, ...noImg];
}

// ——— AFFINITY GRAVITY — the "by affinity" sort (Fuad approved the concept as "affinity gravity";
// this replaces year/artist/museum, 2026-08-28: "year/artist/museum do not earn their slots
// currently"). Where the salon hang arranges by RHYTHM and colour, this arranges by ATTACHMENT: the
// wall reads as a self-portrait. It groups the whole set by artist and orders those clusters in three
// acts, so scrolling the wall walks from the artists Fuad has declared kinship with, through the ones
// his own marks reveal he loves, out to the ones still calling from afar.
//
// THREE ACTS of clusters:
//   (a) DECLARED AFFINITIES first, in `window.CANVAS_AFFINITY` array order. The AFFINITY Set has no
//       order, so we read the raw array for the intended sequence (a Set only answers membership).
//   (b) then the MET artists — anyone with at least one seen work — by love score descending
//       (floored/favorite +3, liked +1, summed over the artist's works), ties broken by work count
//       then name. This is the biography: who the standing-in-front-of record says he loves.
//   (c) then the DISCOVERY TAIL — artists whose works are all (or mostly) unseen, the "calling from
//       afar" register, again by love score descending. These close the wall, so it ends looking
//       outward at what is still to come rather than on the familiar.
// Artist-less works (no artistId and no artist string) form a trailing pool just before the image-less
// coda, since they can't belong to a cluster.
//
// WITHIN a cluster: floored/favorite works lead (the anchor of that artist's presence), then liked,
// then the rest, with year ascending as the final tiebreak — the same weight vocabulary the rest of
// the wall uses. IMAGE-LESS works never compete for this arrangement (same policy as salonOrder, see
// its note ~line 811): they append at the very end in cluster order, so the wall stays on pictures.
//
// Fully deterministic — no seed, no randomness, no Date. Same list in, same wall out (the ↻ reshuffle
// is hang-only and never shows here). Complexity: O(n) to bucket + O(n log n) to sort within clusters.
function affinityOrder(list) {
  // Split image-less out up front — they never compete for cluster placement, they only trail.
  const imgd  = list.filter(w => w.imgGrid);
  const noImg = list.filter(w => !w.imgGrid);

  // A cluster key per work: prefer the stable artistId; fall back to a cleaned artist string (drop a
  // trailing "(…)" the way the Portrait's artist rollup does); artist-less works share one sentinel
  // key so they pool together at the tail rather than each forming a lonely one-work cluster.
  const NONE = "\u0000none";   // sorts distinctly; never collides with a real id or name
  const keyOf = (w) => w.artistId || (w.artist ? w.artist.replace(/\s*\(.*\)$/, "").trim() : "") || NONE;

  // Bucket works by cluster key, and while we pass, accumulate the love score and met/unseen tallies
  // that decide cluster ORDER. Love scoring matches the Portrait exactly: floored/favorite +3, liked +1.
  const clusters = new Map();   // key -> { key, works:[], love, met, name }
  for (const w of imgd) {
    const k = keyOf(w);
    let c = clusters.get(k);
    if (!c) { c = { key: k, works: [], love: 0, met: 0, name: (w.artist ? w.artist.replace(/\s*\(.*\)$/, "").trim() : "") }; clusters.set(k, c); }
    c.works.push(w);
    if (isFloored(w)) c.love += 3; else if (softMark(w)) c.love += 1;
    if (!isUnseen(w)) c.met++;   // isUnseen is module-scope (~line 284); reachable here, no local copy
  }

  // Within-cluster order: floored/favorite (weight 0) → liked (1) → rest (2), then year ascending, then
  // id so equal works never depend on incoming list order. `weight` is the same module-scope helper the
  // wall uses everywhere, so a work's rank here matches its rank in the hang.
  const orderWithin = (c) => c.works.sort((a, b) =>
    weight(a) - weight(b) || (a.year || 9999) - (b.year || 9999) || String(a.id).localeCompare(String(b.id)));

  // ACT (a): declared affinities, in the raw CANVAS_AFFINITY ARRAY order (the Set has no order). We walk
  // the declared list and pull each matching cluster out once; a declared artist with no imaged works on
  // the current (filtered) wall simply contributes nothing.
  const affinityArr = window.CANVAS_AFFINITY || [];
  const used = new Set();
  const declared = [];
  for (const id of affinityArr) {
    const c = clusters.get(id);
    if (c && !used.has(c.key)) { used.add(c.key); declared.push(c); }
  }

  // The remaining clusters split into MET (act b) and DISCOVERY-TAIL (act c). "Mostly unseen" = a
  // cluster with no met works at all is the discovery register; any met work at all keeps it in the
  // biography. Artist-less pool (NONE) is neither — it trails just before the image-less coda.
  const met = [], tail = [];
  let orphanCluster = null;
  for (const c of clusters.values()) {
    if (used.has(c.key)) continue;
    if (c.key === NONE) { orphanCluster = c; continue; }
    (c.met > 0 ? met : tail).push(c);
  }
  // Both non-declared acts rank by love descending, ties by work count then name — the same key the
  // Portrait's artist bars use, so the wall and the self-portrait agree on who ranks where.
  const byLove = (a, b) => b.love - a.love || b.works.length - a.works.length || String(a.name || a.key).localeCompare(String(b.name || b.key));
  met.sort(byLove);
  tail.sort(byLove);

  // Assemble: declared → met → discovery tail → artist-less pool, each cluster internally ordered, then
  // the image-less works append in that same cluster sequence so the coda mirrors the wall's own order.
  const orderedClusters = [...declared, ...met, ...tail, ...(orphanCluster ? [orphanCluster] : [])];
  // ARTISTS TAKE TURNS (Fuad 2026-09-28). Emitting each cluster whole opened the wall on 48 Monets in a
  // row. Now a WINDOW of the 12 highest-ranked clusters rotates, each giving TURN works per pass; when
  // a cluster runs dry the next one in rank order takes its seat. Rank order (declared → met → tail →
  // artist-less) and the within-cluster order are unchanged, so a loved artist still arrives first and
  // stays present until their works run out — they just share the wall while they do.
  const WINDOW = 12, TURN = 2;
  const queue = orderedClusters.map(c => ({ c, list: orderWithin(c), i: 0 }));
  const seats = queue.splice(0, WINDOW);
  const out = [];
  while (seats.length) {
    for (let k = 0; k < seats.length; k++) {
      const st = seats[k];
      for (let t = 0; t < TURN && st.i < st.list.length; t++) out.push(st.list[st.i++]);
      if (st.i >= st.list.length) { const nx = queue.shift(); if (nx) seats[k] = nx; else { seats.splice(k, 1); k--; } }
    }
  }

  // Image-less coda: bucket the no-image works by the SAME cluster key and emit them in the cluster
  // order we just used, so an artist's picture-less works follow their pictured ones at the wall's end.
  if (noImg.length) {
    const noImgByKey = new Map();
    for (const w of noImg) { const k = keyOf(w); if (!noImgByKey.has(k)) noImgByKey.set(k, []); noImgByKey.get(k).push(w); }
    const seenKey = new Set();
    for (const c of orderedClusters) {
      seenKey.add(c.key);
      const g = noImgByKey.get(c.key);
      if (g) for (const w of g.sort((a, b) => weight(a) - weight(b) || (a.year || 9999) - (b.year || 9999))) out.push(w);
    }
    // any image-less work whose cluster had no imaged works (so it never appeared above) trails last.
    for (const [k, g] of noImgByKey) if (!seenKey.has(k)) for (const w of g.sort((a, b) => weight(a) - weight(b) || (a.year || 9999) - (b.year || 9999))) out.push(w);
  }
  return out;
}

// ——— TIER + HUE DRIFT — the "tier + hue" sort (Fuad approved the trio 2026-08-27/28). This is the
// pre-salon "generic hang" resurrected with deliberate colour flow: it resurrects the simple weight-
// then-hue instinct that salonOrder's fallback already uses (and that the noImg tail uses in every
// sort), but promotes it to a first-class curated arrangement where every weight band flows through
// the full colour spectrum. The result reads as three distinct movements — floored works bleeding
// through the rainbow, then liked, then the rest — without the salon's kin-and-rhythm machinery.
//
// ALGORITHM (fully deterministic, no seed, no randomness, no Date):
//   1. Split image-less out up front — they never compete for placement; they append at the very end,
//      in their own weight/hue order, so the wall stays on pictures for as long as it can. This is
//      the same image-less policy salonOrder and affinityOrder use (see ~line 811).
//   2. For the imaged works: sort by weight() ascending (0 = floored/favorite, 1 = liked, 2 = rest),
//      then within each weight tier by palHueOf() ascending (0→359 → palette-less works at 998/999
//      → Infinity-free, so palette-unknown works close their tier rather than jumping to the top).
//   3. id as the final tiebreak so equal-hue works never depend on incoming list order.
//   4. Image-less works append sorted by weight then hue, matching salonOrder's noImg tail.
//
// Reads only: arr contents, module-scope weight(), palHueOf() (~line 701/703), w.id. No component
// state, no window-globals beyond what palHueOf already reads (CANVAS_PALETTE). The wall memo
// therefore needs no new dependency entry — same note as the affinityOrder branch above (~line 1347).
// Returns a fresh array (same contract as salonOrder/affinityOrder). Complexity O(n log n).
//
// 2026-08-28
// tierHueOrder was removed with the "tier + hue" sort (Fuad 2026-09-28) — see git history.

// ── WALL PERMALINKS (Fuad approved 2026-08-27, "should extend to other buttons currently on the
// wall"). The whole designed wall — marks, status, the year range, media, quality, MP floor, tour, sort,
// colour pick, the omnisearch tokens and the reshuffle seed — serialises into the hash so the URL
// IS the wall. STYLES are NOT here: they already live in the route PATH (#/wall/impressionism+fauvism)
// and stay there, so a permalink composes onto the path as a `?query`. useRoute splits the query off
// before it parses the path, so the two never collide.
//
// GRAMMAR (all `&`-joined, order below; empty facets omitted so a plain wall has no query):
//   tok=<a|m|c|w|x>:<id>+… tokens (x = exhibition, CANVAS_EXHIBITIONS id); each id encodeURIComponent'd
//   mk=floored+loved+liked marks     st=sure+unsure+wish   status
//   er=1880-1925           year span (one [lo, hi]; -9999 = earliest, 2030 = now; the legacy
//                          chip form er=e1890+e1900 still parses — see parseYearSpan)
//   md=painting+paper      media buckets                    ql=q500+iiif    quality
//   mp=mp150|mp500         MP floor  tour=1                tour-only
//   sort=affinity|tierhue|colour   (hang is the default and is omitted; year/artist/museum were
//                                 retired 2026-08-28 — an incoming legacy value falls back to
//                                 hang silently)
//   col=b23b2e             colour pick hex, no '#', only when sort=colour
//   sh=<n>                 reshuffle seed, only when non-zero
// Labels are NEVER serialised — token labels are re-resolved from the id at parse against the live
// index, so URLs stay short and a renamed museum shows its current name. An id that no longer
// resolves is dropped silently.
const WALL_MARK_KEYS = new Set(MARK_FILTERS.map(f => f[0]));
const WALL_STATUS_KEYS = new Set(STATUS_FILTERS.map(f => f[0]));
const WALL_ERA_KEYS = new Set(ERAS.map(e => e[0]));
const WALL_MEDIA_KEYS = new Set(MEDIA.map(m => m[0]));
const WALL_QUAL_KEYS = new Set(QUALITY.map(q => q[0]));
// Valid non-hang sorts for permalinks. year/artist/museum retired 2026-08-28 and are deliberately
// absent, so a legacy shared link carrying one of them fails this membership test in the parser and
// silently falls back to hang (the default) rather than restoring a sort that no longer exists.
const WALL_SORTS = new Set(["affinity", "colour"]);   // "tierhue" retired 2026-09-28 — old links fall back to the hang
const WALL_TOK_PREFIX = { artist: "a", museum: "m", city: "c", work: "w", exhibition: "x" };
const WALL_TOK_TYPE = { a: "artist", m: "museum", c: "city", w: "work", x: "exhibition" };
// how a token type reads on its chip / suggestion row ("exhibition" is too long for a chip)
const TOK_TYPE_LABEL = { work: "pin", exhibition: "show" };
// `er=` PARSER — reads BOTH the current form and the retired one, so no shared wall URL ever rots.
//   CURRENT: er=1880-1925   one [lo, hi] span. The sentinels serialise as their numbers, so an
//            open-ended low bound reads er=-9999-1750; the regex is anchored and \d+ is greedy, so
//            the leading minus binds to the first number and the separator is never mistaken for it.
//   LEGACY:  er=e1890+e1900 the OR'd era chips (retired 2026-09-08). Each key maps through ERAS to
//            its band and the span becomes [min low, max high] — WIDENED to a contiguous range,
//            because a single span cannot express the hole that non-adjacent chips left. That is
//            the honest fallback: the link's works are all still on the wall, plus the gap.
//            `undated` carried no years at all, so it is skipped; a link that was ONLY er=undated
//            lands on no span (all years) rather than on an empty wall.
// Anything unparseable returns null and the facet is simply not restored — nothing here throws.
function parseYearSpan(raw) {
  if (!raw) return null;
  const m = /^(-?\d+)-(-?\d+)$/.exec(raw);
  let lo, hi;
  if (m) { lo = parseInt(m[1], 10); hi = parseInt(m[2], 10); }
  else {
    const bands = raw.split("+").filter(k => WALL_ERA_KEYS.has(k))
      .map(k => ERAS.find(e => e[0] === k)).filter(e => e && e[2] != null);
    if (!bands.length) return null;
    lo = Math.min(...bands.map(e => e[2]));
    hi = Math.max(...bands.map(e => e[3]));
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) return null;
  lo = Math.max(YEAR_MIN, Math.min(YEAR_MAX, lo));
  hi = Math.max(YEAR_MIN, Math.min(YEAR_MAX, hi));
  return spanIsAll([lo, hi]) ? null : [lo, hi];
}

// Build the query string (no leading '?') from the current wall state. Returns "" when everything is
// at its default — a plain wall carries no query, so #/wall/ stays clean.
function wallStateToQuery(s) {
  const parts = [];
  if (s.tokens && s.tokens.length) {
    const enc = s.tokens
      .filter(t => WALL_TOK_PREFIX[t.type])
      .map(t => WALL_TOK_PREFIX[t.type] + ":" + encodeURIComponent(t.id));
    if (enc.length) parts.push("tok=" + enc.join("+"));
  }
  if (s.marks && s.marks.size) parts.push("mk=" + [...s.marks].join("+"));
  if (s.status && s.status.size) parts.push("st=" + [...s.status].join("+"));
  // a span is only ever stored when it is narrower than the whole axis (see spanIsAll), so this
  // never writes a no-op er= onto a wall nobody has filtered by year
  if (s.span) parts.push("er=" + s.span[0] + "-" + s.span[1]);
  if (s.media && s.media.length) parts.push("md=" + s.media.join("+"));
  if (s.qual && s.qual.length) parts.push("ql=" + s.qual.join("+"));
  if (s.mp) parts.push("mp=" + s.mp);
  if (s.tourOnly) parts.push("tour=1");
  if (s.sort && s.sort !== "hang") parts.push("sort=" + s.sort);
  if (s.sort === "colour" && s.pick) parts.push("col=" + s.pick.replace(/^#/, ""));
  if (s.shuffleSeed) parts.push("sh=" + s.shuffleSeed);
  return parts.join("&");
}

// Parse a query string back into a partial wall state. `resolveToken(type, id)` returns the token's
// current label (or null to drop it) — passed in so this stays a pure string parser and the caller
// owns the live index. Junk keys/ids are dropped silently; nothing here throws.
function wallStateFromQuery(query, resolveToken) {
  const out = {};
  if (!query) return out;
  const kv = {};
  for (const pair of query.split("&")) {
    if (!pair) continue;
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    kv[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  if (kv.tok) {
    const toks = [];
    for (const seg of kv.tok.split("+")) {
      const c = seg.indexOf(":");
      if (c === -1) continue;
      const type = WALL_TOK_TYPE[seg.slice(0, c)];
      if (!type) continue;
      let id; try { id = decodeURIComponent(seg.slice(c + 1)); } catch { continue; }
      if (!id) continue;
      const label = resolveToken(type, id);      // null => id no longer resolves, drop it
      if (label == null) continue;
      toks.push({ type, id, label });
    }
    out.tokens = toks;
  }
  const setFrom = (raw, valid) => new Set((raw || "").split("+").filter(k => valid.has(k)));
  if (kv.mk) out.marks = setFrom(kv.mk, WALL_MARK_KEYS);
  if (kv.st) out.status = setFrom(kv.st, WALL_STATUS_KEYS);
  if (kv.er) { const sp = parseYearSpan(kv.er); if (sp) out.span = sp; }   // new form AND legacy chips
  if (kv.md) out.media = (kv.md).split("+").filter(k => WALL_MEDIA_KEYS.has(k));
  if (kv.ql) out.qual = (kv.ql).split("+").filter(k => WALL_QUAL_KEYS.has(k));
  if (kv.mp === "mp150" || kv.mp === "mp500") out.mp = kv.mp;
  if (kv.tour === "1") out.tourOnly = true;
  if (kv.sort && WALL_SORTS.has(kv.sort)) out.sort = kv.sort;
  if (/^[0-9a-fA-F]{6}$/.test(kv.col || "")) out.pick = "#" + kv.col.toLowerCase();
  if (kv.sh != null) { const n = parseInt(kv.sh, 10); if (Number.isFinite(n) && n > 0) out.shuffleSeed = n; }
  // any query at all means a designed wall was linked to — the hang steps aside so the filters show.
  out.hadQuery = parts_nonEmpty(kv);
  return out;
}
function parts_nonEmpty(kv) {
  for (const k in kv) if (["tok", "mk", "st", "er", "md", "ql", "mp", "tour", "sort", "col", "sh"].includes(k)) return true;
  return false;
}

// ── YEAR RANGE SLIDER (Fuad 2026-09-08) — two handles over one line, in place of the era chip row.
// COMMITS ON RELEASE, not on every move (Fuad 2026-09-10) — see the live/committed span note below.
// POINTER EVENTS ONLY: mouse, pen and touch are one code path, and the capture lives on the TRACK
// rather than on either handle, so a drag that runs off the end of the rail (or off the window)
// still reports back to the same element instead of dying mid-gesture.
// KEYBOARD: both handles are role="slider" and sit in the tab order — arrows step one stop, PageUp/
// PageDown eight, Home/End run to the ends, Escape clears back to all years. Every key is
// stopPropagation'd so the wall's global hotkeys never see it.
// The histogram behind the rail is the collection's own shape under every OTHER active filter (the
// same facet rule the chip counts follow), so the line shows where anything is left to find BEFORE
// you drag. Its 1 px gaps are the stops, which is why no separate tick marks are drawn.
function YearRange({ span, onSpan, hist, count, countOf }) {
  const trackRef = useRef(null);
  const dragRef = useRef(null);              // which end the pointer owns while down: "lo" | "hi"
  const N = YEAR_STOPS.length;
  // LIVE SPAN vs COMMITTED SPAN (Fuad 2026-09-10) — "make sure it only fired an update once the
  // handle is no longer being dragged - otherwise all the new paintings end up clogging the requests
  // to drawing the pictures and it ends up getting really busy". `live` is this component's private
  // copy and follows the finger frame by frame; `span` is what the wall has actually been told. Only
  // the release pushes one up through onSpan, so a drag across the rail re-sorts 2,745 works and
  // re-requests their images ONCE instead of on every pointermove. liveRef shadows the state because
  // pointer handlers need the value THIS gesture just wrote, not the one their render closed over.
  const [live, setLive] = useState(span);
  const liveRef = useRef(span);
  // the prop stays the authority: a permalink restore, an Escape, or a clear from anywhere else
  // re-seeds the live copy — but never mid-drag, which would yank the handle out from under the hand.
  useEffect(() => { if (!dragRef.current) { liveRef.current = span; setLive(span); } }, [span]);
  const lo = live ? live[0] : YEAR_MIN, hi = live ? live[1] : YEAR_MAX;
  // the readout's number now follows the LIVE span, so it answers "how many would this give me?"
  // while the handle is still moving. Memoised on the span identity: `draw` only writes a new array
  // when a stop actually changed, so a drag across several pixels inside one stop recounts nothing.
  const liveCount = useMemo(() => (countOf ? countOf(live) : null), [countOf, live]);
  const pLo = yearToPos(lo) * 100, pHi = yearToPos(hi) * 100;
  const same = (a, b) => (!a && !b) || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);
  // Move one end of a span to a stop. The ends CLAMP rather than swap — dragging lo past hi parks
  // them on the same stop (a one-stop span, which is a legitimate thing to ask for) instead of
  // silently turning the handle you are holding into the other one under your finger.
  // Returns the SAME object when nothing actually moved, so callers can skip the work by identity.
  const nudge = (cur, end, idx) => {
    const l = cur ? cur[0] : YEAR_MIN, h = cur ? cur[1] : YEAR_MAX;
    const y = YEAR_STOPS[Math.max(0, Math.min(N - 1, idx))];
    const next = end === "lo" ? [Math.min(y, h), h] : [l, Math.max(y, l)];
    return (next[0] === l && next[1] === h) ? cur : next;
  };
  // paint only — moves the knob, the fill and the histogram tint, and touches nothing outside here
  const draw = (next) => { if (next !== liveRef.current) { liveRef.current = next; setLive(next); } };
  // Identical values short-circuit: a span is an array, so re-setting it would hand every memo on
  // the wall a fresh identity and re-sort 2,745 works for a gesture that changed nothing.
  const commit = (next) => {
    const norm = spanIsAll(next) ? null : next;
    if (!same(norm, span)) onSpan(norm);
  };
  const posOf = (clientX) => {
    const r = trackRef.current.getBoundingClientRect();
    return r.width ? Math.max(0, Math.min(1, (clientX - r.left) / r.width)) : 0;
  };
  // GRAB THE BAND ITSELF (Fuad 2026-09-14: "I want to be able to click in between the dots and move
  // the currently spread bar"). Pressing inside a set span now TRANSLATES it — both ends move
  // together and the width is preserved — instead of dragging whichever bound happened to be
  // nearer. It only applies when a real span is set and it is narrower than the axis: with no span
  // every press is "between" the ends, and translating the whole axis would be a no-op gesture that
  // silently ate the tap-to-set-a-year behaviour below.
  const bandRef = useRef(null);              // { loI, hiI, grab } — stop indices captured at press
  const onDown = (e) => {
    // STOP THE BROWSER TAKING THE GESTURE (Fuad 2026-09-14: dragging the band "I get an error icon,
    // it only moves one bar and then doesn't scroll"). That ⊘ is the native drag/selection cursor:
    // without preventDefault a press on the rail starts a text selection or a drag, the browser
    // fires pointercancel to claim the gesture, endDrag commits, and every later pointermove is
    // ignored because dragRef is already null — which is exactly one step of movement and then
    // nothing. The handles never showed it because they are small and focusable; the band is a wide
    // target sitting over the histogram, so a sideways drag across it reads as selecting.
    // Focus is not lost by this: the handle branch below calls hit.focus() itself.
    e.preventDefault();
    const hit = e.target && e.target.closest && e.target.closest("[data-end]");
    const t = posOf(e.clientX);
    const idx = posToStop(t);
    if (!hit && live && !spanIsAll(live)) {
      const loI = stopIndexOf(lo), hiI = stopIndexOf(hi);
      if (idx > loI && idx < hiI) {          // strictly inside: the ends keep their own hit zones
        dragRef.current = "band";
        bandRef.current = { loI, hiI, grab: idx };
        try { trackRef.current.setPointerCapture(e.pointerId); } catch (err) { /* drag still tracks over the rail */ }
        return;                              // nothing to draw yet — a press alone must not move it
      }
    }
    // OUTSIDE the pair, the handle on that side takes the press; BETWEEN them, the nearer one. A
    // plain "nearest wins" would sometimes pick the handle that has to be dragged THROUGH the other
    // to reach the tap, and the two sit on the same spot whenever the span is one stop wide.
    const end = hit ? hit.dataset.end
      : t <= yearToPos(lo) ? "lo"
      : t >= yearToPos(hi) ? "hi"
      : (t - yearToPos(lo) <= yearToPos(hi) - t ? "lo" : "hi");
    dragRef.current = end;
    try { trackRef.current.setPointerCapture(e.pointerId); } catch (err) { /* no capture: drag still tracks while over the rail */ }
    // a press on the bare rail JUMPS that bound and keeps dragging it, so a phone tap sets a year
    // without first hunting for a knob. It only DRAWS here — the release commits it, exactly as a
    // drag does, which is why a bare tap with no movement still reaches the wall (Fuad 2026-09-10).
    if (hit) hit.focus(); else draw(nudge(liveRef.current, end, posToStop(t)));
  };
  // translating clamps as a UNIT — the span slides until one end reaches the axis and then stops,
  // keeping its width, rather than compressing against the edge the way two independent ends would.
  const slide = (idx) => {
    const b = bandRef.current; if (!b) return;
    const w = b.hiI - b.loI;
    const loI = Math.max(0, Math.min(N - 1 - w, b.loI + (idx - b.grab)));
    const a = YEAR_STOPS[loI], z = YEAR_STOPS[loI + w];
    // return the SAME array when nothing moved, matching nudge's contract. A drag of a few pixels
    // inside one stop must not hand out a fresh identity: draw() compares by reference, and the
    // readout's live count memoises on it — a new array every frame would recount 2,745 works for a
    // gesture that changed no stop at all.
    const cur = liveRef.current;
    draw(cur && cur[0] === a && cur[1] === z ? cur : [a, z]);
  };
  const onMove = (e) => {
    if (!dragRef.current) return;
    const idx = posToStop(posOf(e.clientX));
    if (dragRef.current === "band") slide(idx);
    else draw(nudge(liveRef.current, dragRef.current, idx));
  };
  // THE ONE PLACE A DRAG REACHES THE WALL (Fuad 2026-09-10). pointerup, pointercancel AND
  // lostpointercapture all land here, so a finger lifted outside the window — or a capture the OS
  // takes back mid-gesture — still commits what the handle was showing instead of dropping the
  // gesture and leaving the knob parked at a year the wall never heard about. Releasing the capture
  // on pointerup fires lostpointercapture straight after; the dragRef guard makes that pass a no-op.
  const endDrag = (e) => {
    const was = dragRef.current;
    dragRef.current = null;
    bandRef.current = null;
    try { trackRef.current.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
    if (was) commit(liveRef.current);
  };
  const onKey = (end) => (e) => {
    const cur = stopIndexOf(end === "lo" ? lo : hi);
    let idx = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") idx = cur + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") idx = cur - 1;
    // eight, not four, since 2026-09-10: the axis doubled its resolution, and PageUp is meant to be
    // the coarse gesture — four stops is now half a decade a press, which is what the arrows do.
    else if (e.key === "PageUp") idx = cur + 8;
    else if (e.key === "PageDown") idx = cur - 8;
    else if (e.key === "Home") idx = 0;
    else if (e.key === "End") idx = N - 1;
    else if (e.key === "Escape" && (span || live)) { e.preventDefault(); e.stopPropagation(); draw(null); commit(null); return; }
    else return;
    e.preventDefault(); e.stopPropagation();
    // the keyboard still commits as it goes: one keypress is one deliberate change, and the
    // release-only rule exists for the hundreds of steps a single drag throws off (Fuad 2026-09-10)
    const next = nudge(liveRef.current, end, idx);
    draw(next); commit(next);
  };
  // aria-valuemin/max carry the LIVE constraint (lo cannot pass hi), so a screen reader announces
  // the range each handle can actually reach; valuetext says "earliest"/"now" where the number is
  // a sentinel rather than a date. The `title` is new (Fuad 2026-09-10): with the head row's
  // "1830 – 1870" readout gone, hovering a knob is how a mouse asks which year it is sitting on.
  const handle = (end) => {
    const y = end === "lo" ? lo : hi;
    return (
      <div className="cv-yr-h" data-end={end} role="slider" tabIndex={0}
        aria-label={end === "lo" ? "earliest year" : "latest year"} title={yearLabel(y)}
        aria-valuemin={end === "lo" ? YEAR_MIN : lo}
        aria-valuemax={end === "lo" ? hi : YEAR_MAX}
        aria-valuenow={y} aria-valuetext={yearLabel(y)}
        style={{ left: (end === "lo" ? pLo : pHi) + "%" }}
        onKeyDown={onKey(end)} />
    );
  };
  const bins = hist || [];
  const peak = Math.max(1, ...bins);
  return (
    // ONE ROW: BAR THEN READOUT (Fuad 2026-09-10). The old stacked head row is still gone — "the
    // draggable bar is at the height of the buttons, currently it overblows it" — but the words it
    // carried came back beside the bar instead of above it: "bring back the years information
    // update somehow, perhaps to be next to the bar, to the right (with the filtered amount of
    // artworks)". .cv-yr is the flex row, the track takes the slack, the readout is a fixed column
    // on the right, and the whole thing still measures 23px, the filter chip's own height. The
    // "✕ all years" button did NOT come back: clearing is Escape, or both handles dragged to the
    // ends, which spanIsAll normalises straight to null.
    <div className="cv-yr" data-set={!!live || undefined}>
      <div className="cv-yr-track" ref={trackRef}
        title="when the work was made — drag either handle, drag the band between them to move the whole range, or focus a handle and use the arrow keys"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag}
        onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        {/* the 14% floor keeps a bin with anything in it drawing at least a hairline now the
            histogram is 9px rather than 11px — 9% of 9px rounds away to nothing */}
        <div className="cv-yr-hist" aria-hidden="true">
          {bins.map((c, i) => (
            <span key={i} data-in={!!live && YEAR_STOPS[i + 1] > lo && YEAR_STOPS[i] <= hi}
              style={{ height: (c ? Math.max(14, Math.round((c / peak) * 100)) : 0) + "%" }} />
          ))}
        </div>
        <div className="cv-yr-rail" aria-hidden="true" />
        <div className="cv-yr-fill" aria-hidden="true" style={{ left: pLo + "%", width: Math.max(0, pHi - pLo) + "%" }} />
        {handle("lo")}{handle("hi")}
        {/* the century labels moved INSIDE the track (Fuad 2026-09-10) so histogram, rail and ticks
            share one 23px band instead of stacking three rows. pointer-events:none in the CSS keeps
            them from swallowing a press meant for the rail they are sitting on top of. */}
        <div className="cv-yr-ticks" aria-hidden="true">
          {YEAR_STOPS.filter(y => YEAR_TICKS.has(y)).map(y => {
            const p = yearToPos(y);
            return (
              <span key={y} data-edge={p === 0 ? "lo" : p === 1 ? "hi" : undefined}
                style={{ left: p * 100 + "%" }}>{yearLabel(y)}</span>
            );
          })}
        </div>
      </div>
      {/* THE READOUT. Years AND the count both come off the LIVE span now, so the whole line answers
          "what would this give me?" while the handle is still moving (Fuad 2026-09-14: "I'd like it
          to automatically update even before launching results").
          This REVERSES the 2026-09-10 rule that the number should hold at the last committed span
          until release. That rule was reasoned as honesty — the number describing the wall you are
          actually looking at — but in use it reads as the control being broken, because the thing a
          range filter is asked while you drag it is precisely how much it will leave.
          The release-only COMMIT is untouched and still does the real work: re-sorting 2,745 works
          and re-requesting their images stays on release, which is the cost that made the rule in
          the first place. Only the count went live, and that is one numeric pass over a list that is
          already built. `output` rather than a span because that is what it is — a live result — and
          aria-live="off" so a screen reader hears the handles' own valuetext instead of this being
          announced twice on every arrow key. */}
      <output className="cv-yr-out" aria-live="off">
        {live ? yearLabel(lo) + " – " + yearLabel(hi) : "all years"}
        <b> · </b>{(liveCount == null ? (count || 0) : liveCount).toLocaleString("en-AU")}
      </output>
    </div>
  );
}

function Wall({ go, styleIds }) {
  const all = useMemo(() => WORKS.map(enrich), []);
  const lazyGen = useLazyGen();   // the ✦/⤢ read chips filter on lazy CANVAS_INSPECT
  // PERMALINK RESTORE (Fuad 2026-08-27) — parse the hash's ?query ONCE at mount so a shared/bookmarked
  // wall comes up designed. Scalar and set facets seed their useState initialisers straight from here;
  // TOKENS restore in a separate mount effect below, because re-resolving their labels needs the live
  // `tokenIndex`, which is built further down. The permissive resolver here keeps token ids alive so
  // `hadQuery` is correct; the effect does the real label lookup. Parsed once via a ref so a later
  // hash rewrite (our own replaceState) never re-runs this and clobbers user edits.
  const initQ = useRef(null);
  if (initQ.current === null) {
    const raw = location.hash || "";
    const qi = raw.indexOf("?");
    initQ.current = wallStateFromQuery(qi === -1 ? "" : raw.slice(qi + 1), () => "");
  }
  const IQ = initQ.current;
  // TODAY'S HANG (Fuad 2026-08-20): the Wall serves what Home used to serve, and Home is gone. Not
  // a filter and not a sort — homeHang picks a set AND orders it, including works pinned to always
  // appear, so it is applied as a whole rather than expressed in chips.
  // ON BY DEFAULT: this is the landing page now, and landing on 1,894 tiles is not a greeting.
  // Exception: a style deep-link (#/wall/impressionism) asked for a specific slice of the FULL
  // wall, so honouring the hang there would silently drop most of what was linked to.
  // DECLARED FIRST, above every filter: `unhang` below is CALLED during render rather than merely
  // closed over, so setHang has to exist by then. Move this back down and the toggles throw.
  // any permalink query means a designed wall was linked — the hang steps aside so its filters show
  // (same rule as touching any chip). No query ⇒ default hang unless a style deep-link says otherwise.
  const [hang, setHang] = useState(() => IQ.hadQuery ? false : !styleIds);
  // ANY FILTER TURNS THE HANG OFF (Fuad 2026-08-21). The chips used to narrow the hang instead, so
  // "today's hang, 1890s only" was expressible — but it made the chip counts lie. Those are counted
  // against the whole wall, so a chip reading 240 could leave nine tiles on screen with nothing on
  // the page explaining the gap. Reaching for a filter is a statement about wanting the collection
  // rather than today's selection from it, so the hang steps aside instead of intersecting. The
  // chip stays lit-able to put it back.
  const unhang = (fn) => (...a) => { setHang(false); return fn(...a); };
  const [marks, setMarks] = useState(() => IQ.marks || new Set());     // ★ floored / ♥ loved — OR within
  const [status, setStatus] = useState(() => IQ.status || new Set());    // seen / unsure / pilgrimage — OR within
  const toggleIn = (set, setter) => (k) => setter(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const toggleMark = unhang(toggleIn(marks, setMarks));
  const toggleStatus = unhang(toggleIn(status, setStatus));
  // ── DESIGN YOUR OWN WALL (Fuad 2026-08-27) — the Museum and Artist <select>s are gone; one
  // search owns them. Tokens are the filter now: {type, id, label}, type ∈ artist|museum|city|work.
  // Semantics: OR within a type, AND across types — with museum+city collapsed to ONE "place" axis
  // (both scope WHERE, so they OR together). WORK tokens are PINS, not filters: a pinned work always
  // renders (union with the filtered set) and jumps to the front of hang order — the actual "design
  // your own wall" move. `tokens` threads into EVERY memo/effect that used to carry mus/artistSel;
  // if you add a memo that reads a token, add `tokens` to its deps or the wall goes stale (this file
  // shipped that exact bug three times for media/qual/tourOnly — see the top-of-file note & `shown`).
  const [tokens, setTokens] = useState(() => []);
  const addToken = unhang((t) => setTokens(prev => prev.some(x => x.type === t.type && x.id === t.id) ? prev : [...prev, { type: t.type, id: t.id, label: t.label }]));
  const removeToken = unhang((type, id) => setTokens(prev => prev.filter(x => !(x.type === type && x.id === id))));
  const clearTokens = unhang(() => setTokens([]));
  const [searchQ, setSearchQ] = useState("");        // the omnisearch input text
  const [searchSel, setSearchSel] = useState(0);     // keyboard-highlighted suggestion
  const searchWrapRef = useRef(null);                // click-outside + focus target
  const [sort, setSort] = useState(IQ.sort || "hang");
  const [extra, setExtra] = useState(0);
  const [allStyles, setAllStyles] = useState(false);   // "+N more" disclosure
  const [media, setMedia] = useState(IQ.media || []);  // selected medium buckets, OR'd like styles
  const [pick, setPick] = useState(IQ.pick || "");     // colour-sort target ("" = hue ramp)
  // YEAR RANGE — one [lo, hi] span where eight OR'd era chips used to be (Fuad 2026-09-08).
  // null means ALL YEARS: no filter, no er= in the URL, undated works included. See YEAR_STOPS for
  // the axis and yearPass for what a span does to a work with no date. Wrapped in `unhang` like
  // every other filter: reaching for the handles is a statement about wanting the collection.
  const [span, setSpan] = useState(() => IQ.span || null);
  const setYearSpan = unhang((sp) => setSpan(sp));
  // ⤢ HAS A TOUR (Fuad 2026-08-24) — a cross-cutting filter on the first row, since "which of
  // these has something written about it" is a different question from grade or status.
  // It was briefly a PAIR of chips, INFO and TOUR (Fuad 2026-08-24: "introduce a button HAS A
  // TOUR next to HAS A READ, abbreviate the names to INFO and TOUR"). The INFO half was removed
  // on 2026-08-25 at Fuad's request — a read exists for nearly the whole imaged canon now, so
  // asking for "has an Info" barely narrowed anything, while a study tour is still scarce enough
  // to be worth a chip. Only TOUR remains; the `readOnly` state that backed INFO is gone with it.
  const [tourOnly, setTourOnly] = useState(!!IQ.tourOnly);
  const [qual, setQual] = useState(IQ.qual || []);     // quality buckets, OR'd like media
  const toggleQual = unhang((k) => setQual(q => q.includes(k) ? q.filter(x => x !== k) : [...q, k]));
  const [mp, setMp] = useState(IQ.mp || "");           // ▦ MP floor — "" | "mp150" | "mp500"; see MPFLOORS
  const cycleMp = unhang(() => setMp(v => v === "mp150" ? "mp500" : v === "mp500" ? "" : "mp150"));
  const mpLabel = (MPFLOORS.find(f => f[0] === mp) || MPFLOORS[0])[1];
  // RESHUFFLE SEED (Fuad approved seeded shuffle, 2026-08-27) — 0 is the canonical hang; the ↻ next to
  // the sort select bumps it. Restored from the permalink (?sh=<n>) and threaded into `shown`'s deps.
  const [shuffleSeed, setShuffleSeed] = useState(IQ.shuffleSeed || 0);
  // The full style list — order and slugs are stable so a URL like #/wall/impressionism keeps
  // working whatever is filtered. Only the NUMBERS react; see `movCounts` below.
  const movs = useMemo(movIndex, []);
  const toggleMedium = unhang((k) => setMedia(m => m.includes(k) ? m.filter(x => x !== k) : [...m, k]));
  // Selected styles live in the URL (#/wall/impressionism+fauvism), not in state — that makes a
  // filtered wall shareable and back-button-able, and gives Portrait somewhere to link to.
  const sel = useMemo(() => {
    const bySlug = new Map(movs.map(m => [m.slug, m.label]));
    return (styleIds || "").split("+").map(s => bySlug.get(s)).filter(Boolean);
  }, [styleIds, movs]);
  // UNKNOWN STYLES IN THE ADDRESS (2026-12-17). #/wall/not-a-style used to open the full wall in
  // silence, as if the link had worked. The slugs that name no style are kept here so the wall can
  // say so in one quiet line under the chips (see .cv-styles-unknown below).
  const unknownStyles = useMemo(() => {
    const known = new Set(movs.map(m => m.slug));
    return (styleIds || "").split("+").filter(s => s && !known.has(s))
      .map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  }, [styleIds, movs]);
  // set by setSel just before it writes the hash, so the address-sync listener below knows that
  // hashchange is the wall's own style toggle and not a navigation to reconcile (2026-12-17)
  const selfNav = useRef(false);
  // setSel changes the hash but does NOT remount Wall — so `hang` state survives the navigation and
  // has to be cleared explicitly like every other filter. It writes the hash directly rather than via
  // go() so it can PRESERVE the permalink ?query: styles live in the path, the rest of the wall lives
  // in the query, and a style toggle must not wipe the query the other filters wrote (Fuad 2026-08-27).
  const setSel = unhang((labels) => {
    const id = labels.length ? labels.map(movSlug).join("+") : null;
    const path = id ? "/wall/" + id : "/";
    const raw = location.hash || "";
    const qi = raw.indexOf("?");
    const query = qi === -1 ? "" : raw.slice(qi + 1);
    const next = path + (query ? "?" + query : "");
    if ("#" + next !== raw) selfNav.current = true;   // only when a hashchange will actually follow
    location.hash = next;
  });
  const toggle = (label) => setSel(sel.includes(label) ? sel.filter(x => x !== label) : [...sel, label]);
  // Reset the "hang N more" count when the RESULT SET changes, never when only its ORDER does
  // (Fuad 2026-09-14: "changing the dropdown ... only rearranges all the artworks on the current
  // page, rather than reset everything ... when I end up pulling more artworks and I pick one of
  // the options in the dropdown, it collapses back to where it started").
  // `sort`, `shuffleSeed` and `pick` are ARRANGEMENT: every branch in the `shown` memo reorders the
  // same array (salonOrder / affinityOrder / tierHueOrder all return a fresh array of the same
  // members, and `pick` only feeds the colour comparator). None of them filters, so none may reset
  // the page. Everything left here genuinely narrows or widens the set, where returning to the first
  // page is right — otherwise `extra` would keep a stale count against a shorter list.
  // `span` is OUT as of 2026-09-14 (Fuad: the year bar should filter "results currently shown (and
  // if extended past extra 48 artworks) ... but also filter any other results that can be loaded up
  // afterwards"). It already filtered globally — `shown` applies yearPass to the whole collection,
  // not to the loaded page — so the only thing the reset did was throw away how far you had loaded.
  // Dragging the bar after hanging 200 works collapsed you to 48 and made you click back.
  // Keeping `extra` is safe in both directions: `vis` is shown.slice(0, visN), so a narrower span
  // just returns fewer rows, and widening it again restores the depth you had rather than starting
  // over. Same reasoning that took sort/shuffleSeed/pick out above — nothing here needs the page
  // reset except a change that could strand you past the end of a much shorter list, and slicing
  // already handles that.
  useEffect(() => { setExtra(0); }, [marks, status, tokens, styleIds, media, qual, mp, hang, tourOnly]);

  // Everything EXCEPT the style and medium selections. Both chip rows count against this, so their
  // numbers follow floored / liked / sure / wish / museum without either row filtering itself —
  // a facet that narrows by its own selection just reads 0 everywhere except what you picked
  // (Fuad 2026-08-20). Styles and media still AND against each other in `shown` below.
  const base = useMemo(() => {
    let list = all;
    if (marks.size) list = list.filter(w => [...marks].some(k => markPass(w, k)));
    if (status.size) list = list.filter(w => [...status].some(k => statusPass(w, k)));
    if (span) list = list.filter(w => yearPass(w, span));
    // artist + place tokens (OR within type, AND across; museum+city collapse to one place axis).
    // WORK tokens are pins, not filters — they union in at the `shown` stage, not here.
    if (tokens.some(t => t.type !== "work")) list = list.filter(w => tokensPass(w, tokens));
    // ⤢ TOUR NARROWS THE COUNTS TOO (2026-12-17). It filtered `shown` but no count, so with the tour
    // chip on the style / medium / quality numbers and the year readout still counted the whole
    // collection (Impressionism 633 on a wall of 244). The tour chip carries no number of its own,
    // so it belongs in this shared base; `lazyGen` because it reads the lazy CANVAS_INSPECT.
    if (tourOnly) list = list.filter(w => !!(window.CANVAS_INSPECT || {})[w.id]);
    return list;
  }, [all, marks, status, span, tokens, tourOnly, lazyGen]);

  // Live facet counts. Both rows count against `base` — every filter EXCEPT their own — and each
  // also honours the other, so with Sculpture on, the style numbers are sculpture-only. A chip that
  // would return nothing shows 0 rather than lying with the all-time total.
  const qualPass = (w) => qualMatch(w, qual);
  const movCounts = useMemo(() => {
    const c = {};
    let list = media.length ? base.filter(w => { const m = mediumOf(w); return m && m[0] && media.includes(m[0]); }) : base;
    if (qual.length) list = list.filter(qualPass);
    if (mp && mpReady()) list = list.filter(w => mpPass(w, mp));
    for (const w of list) for (const m of movsOf(w)) c[m] = (c[m] || 0) + 1;
    return c;
  }, [base, media, qual, mp]);
  const mediaCounts = useMemo(() => {
    const c = {};
    let list = sel.length ? base.filter(w => movsOf(w).some(m => sel.includes(m))) : base;
    if (qual.length) list = list.filter(qualPass);
    if (mp && mpReady()) list = list.filter(w => mpPass(w, mp));
    for (const w of list) { const m = mediumOf(w); if (m && m[0]) c[m[0]] = (c[m[0]] || 0) + 1; }
    return c;
  }, [base, sel, qual, mp]);
  // quality counts follow every filter but not the quality selection itself — the shared facet rule
  const qualCounts = useMemo(() => {
    let list = base;
    if (sel.length) list = list.filter(w => movsOf(w).some(m => sel.includes(m)));
    if (media.length) list = list.filter(w => { const m = mediumOf(w); return m && m[0] && media.includes(m[0]); });
    // the MP floor (a permalink-only filter) narrows these too, as it already did styles and media (2026-12-17)
    if (mp && mpReady()) list = list.filter(w => mpPass(w, mp));
    const c = {};
    for (const w of list) {
      const q = qualityOf(w); if (q) c[q] = (c[q] || 0) + 1;
      if (qualMatch(w, ["iiif"])) c.iiif = (c.iiif || 0) + 1;
    }
    return c;
  }, [base, sel, media, mp]);
  // YEAR HISTOGRAM — the shape drawn behind the slider rail. Follows every other filter but NOT the
  // span itself: the shared facet rule (a facet counted against its own selection reads 0 everywhere
  // except where you already are). One bin per YEAR_STOPS interval; undated works stay in `list`
  // but land in no bin, which is right — they have nowhere on a time axis to stand.
  const yearFacet = useMemo(() => {
    let list = all;
    if (marks.size) list = list.filter(w => [...marks].some(k => markPass(w, k)));
    if (status.size) list = list.filter(w => [...status].some(k => statusPass(w, k)));
    if (tokens.some(t => t.type !== "work")) list = list.filter(w => tokensPass(w, tokens));
    if (sel.length) list = list.filter(w => movsOf(w).some(m => sel.includes(m)));
    if (media.length) list = list.filter(w => { const m = mediumOf(w); return m && m[0] && media.includes(m[0]); });
    if (qual.length) list = list.filter(w => qualMatch(w, qual));
    // …and the MP floor and ⤢ tour (2026-12-17): without them the readout said "all years · 74"
    // under a wall of 69, and 3,715 with the tour alone on a wall of 984
    if (mp && mpReady()) list = list.filter(w => mpPass(w, mp));
    if (tourOnly) list = list.filter(w => !!(window.CANVAS_INSPECT || {})[w.id]);
    const bins = new Array(YEAR_STOPS.length - 1).fill(0);
    for (const w of list) {
      if (typeof w.year !== "number") continue;
      // yearToPos is linear INSIDE each interval, so flooring its 0..1 by the interval count lands
      // a year in its own bin exactly; the clamp only catches the year sitting on YEAR_MAX.
      bins[Math.min(bins.length - 1, Math.floor(yearToPos(w.year) * bins.length))]++;
    }
    return { bins, list };
  }, [all, marks, status, tokens, sel, media, qual, mp, tourOnly, lazyGen]);
  // THE NUMBER BESIDE THE BAR (Fuad 2026-09-10: "bring back the years information update somehow,
  // perhaps to be next to the bar, to the right (with the filtered amount of artworks)"). It briefly
  // went with the slider's head row earlier the same day; it comes back on the ONE line the control
  // now occupies rather than in a row of its own. yearFacet.list is everything passing every OTHER
  // filter, so this is the count the span itself is responsible for — the same facet rule the chip
  // counts follow — and at rest it is simply how many dated-or-not works the rest of the wall left.
  const yearCount = useMemo(
    () => span ? yearFacet.list.filter(w => yearPass(w, span)).length : yearFacet.list.length,
    [yearFacet, span]);
  // THE SAME COUNT, FOR AN UNCOMMITTED SPAN (Fuad 2026-09-14: "there's a number that shows the
  // results, I'd like it to automatically update even before launching results"). The slider can now
  // ask what a span WOULD yield while the finger is still down, which supersedes the 2026-09-10
  // decision to hold the number at the last committed span.
  // The release-only commit itself stays — it exists because re-sorting 2,745 works and re-requesting
  // their images on every frame is what clogged the wall. This does neither: it is one numeric pass
  // over a list that is already built, so the expensive half stays on release and only the cheap
  // half goes live.
  const yearCountOf = useCallback(
    (sp) => sp ? yearFacet.list.filter(w => yearPass(w, sp)).length : yearFacet.list.length,
    [yearFacet]);
  // all-time counts, used only to decide which medium chips exist at all
  const mediaAll = useMemo(() => {
    const c = {};
    for (const w of all) { const m = mediumOf(w); if (m && m[0]) c[m[0]] = (c[m[0]] || 0) + 1; }
    return c;
  }, [all]);


  const shown = useMemo(() => {
    // marks and status are OR'd within themselves and AND'd against each other; see MARK_FILTERS.
    let list = all;
    if (marks.size) list = list.filter(w => [...marks].some(k => markPass(w, k)));
    if (status.size) list = list.filter(w => [...status].some(k => statusPass(w, k)));
    if (span) list = list.filter(w => yearPass(w, span));   // undated works drop out here — see yearPass
    // artist + place tokens filter here (OR within type, AND across; museum+city are one place axis).
    // WORK tokens do NOT filter — they PIN below: unioned in and floated to the front.
    if (tokens.some(t => t.type !== "work")) list = list.filter(w => tokensPass(w, tokens));
    // styles are OR'd — picking Impressionism + Fauvism widens, it doesn't narrow to the overlap
    if (sel.length) list = list.filter(w => movsOf(w).some(m => sel.includes(m)));
    // medium buckets OR the same way, and AND against everything else. A work with no decided
    // bucket (vague or missing P31) is excluded once any chip is on — it is genuinely unknown,
    // and quietly sweeping it into "paintings" is the guess this pipeline refuses to make.
    if (media.length) list = list.filter(w => { const m = mediumOf(w); return m && m[0] && media.includes(m[0]); });
    // quality buckets OR like media; a work with no known pixel size is excluded once a chip is
    // on — unknown is unknown, not "plate". "iiif" ORs in as a cross-cutting tag.
    if (qual.length) list = list.filter(w => qualMatch(w, qual));
    // MP floor ANDs against everything else. The mpReady() guard is the graceful-degradation case,
    // not a nicety: without it a missing art_hires would put every work below the floor and hand
    // back an empty wall with a lit chip and nothing to explain it.
    if (mp && mpReady()) list = list.filter(w => mpPass(w, mp));
    if (tourOnly) list = list.filter(w => !!(window.CANVAS_INSPECT || {})[w.id]);
    // WORK PINS (Fuad 2026-08-27, "design your own wall"). A pinned work ALWAYS renders — even if the
    // active filters would drop it — and leads the hang. Pins are a UNION with the filtered set, not
    // an intersection, so pinning a work you love and then narrowing to another artist keeps it on
    // the wall. `pinIds` is the front-of-order set; `pinWorks` supplies any pin the filters excluded.
    const pinIds = new Set(tokens.filter(t => t.type === "work").map(t => t.id));
    const inList = new Set(list.map(w => w.id));
    const pinWorks = pinIds.size ? all.filter(w => pinIds.has(w.id) && !inList.has(w.id)) : [];
    let arr = [...pinWorks, ...list];
    // TODAY'S HANG short-circuits the sort: its order IS the content — pinned leads first, then the
    // day-seeded spread. The chips still narrow it, so "today's hang, 1890s only" works, but nothing
    // reorders it, because any reorder would throw away the thing that makes it a hang. Token pins
    // still float to the very front — they are the "my wall" gesture and outrank even the hang lead.
    if (hang) {
      const keep = new Set(arr.map(w => w.id));
      const hung = homeHang(all).filter(w => keep.has(w.id));
      if (!pinIds.size) return hung;
      const pins = hung.filter(w => pinIds.has(w.id));
      return [...pins, ...hung.filter(w => !pinIds.has(w.id))];
    }
    // ONE WALL, sorted (Fuad 2026-08-20). Spectrum, Timeline and Movements were three separate
    // "modes" that only ever differed by sort order, so they are sort options and chips now: colour
    // joins the dropdown, time became the era chips, and movement was always better served by the
    // style chips, which filter rather than merely reorder.
    // "hang order" is now the salon-rhythm arrangement (see salonOrder). It returns a fresh array
    // rather than sorting in place, so reassign `arr`; the pin-float partition below still runs on it.
    if (sort === "hang") arr = salonOrder(arr, shuffleSeed);
    // "by affinity" (Fuad 2026-08-28) is the wall-as-self-portrait arrangement — see affinityOrder.
    // Like salonOrder it returns a fresh array, so reassign `arr`; the pin-float partition below still
    // runs on it. It reads only `arr`'s contents and module globals (AFFINITY/CANVAS_AFFINITY, weight,
    // isUnseen), so it needs no new memo dep. year/artist/museum branches removed the same day.
    else if (sort === "affinity") arr = affinityOrder(arr);
    // ("tier + hue" lived here until 2026-09-28, when Fuad retired it as too close to affinity.)
    else if (sort === "colour") {
      const target = pick ? rgbOf(pick) : null;
      if (target) arr.sort((a, b) => palDistTo(a, target) - palDistTo(b, target) || weight(a) - weight(b));
      else arr.sort((a, b) => palHueOf(a) - palHueOf(b) || weight(a) - weight(b));
    }
    // pins jump to the front of the sorted order too — a stable partition, so within the pins and
    // within the rest the chosen sort still holds.
    if (pinIds.size) { const p = arr.filter(w => pinIds.has(w.id)); const r = arr.filter(w => !pinIds.has(w.id)); return [...p, ...r]; }
    return arr;
    // `media` belongs in here: the filter above reads it, and without it the wall kept showing the
    // previous medium's results until some other filter happened to change (found 2026-08-20).
  // `qual` MUST be in these deps (2026-08-23 bug: it filtered inside but wasn't a dep, so only
  // the first quality click — which also cleared the hang — recomputed; later toggles froze)
  // …and `tourOnly` (the ✦/⤢ chip — 2026-08-24 was the THIRD time this exact bug shipped: media,
  // then qual, then the read chips). EVERY value the filter chain above reads has to appear here.
  // If you add a filter, add its state to this array in the same edit; the chip will light up
  // either way and the wall will simply not change, which looks like a broken button rather than
  // a stale memo.
  // …and `lazyGen` (2026-08-26): tourOnly reads the LAZY CANVAS_INSPECT — without the gen dep,
  // toggling the chip before the file lands cached an empty wall forever.
  // …and `tokens` (2026-08-27): the artist/place filters AND the work pins all read it. Same bug
  // class as media/qual/tourOnly — the token chip would appear but the wall would not move.
  // …and `shuffleSeed` (2026-08-27): the hang sort reads it via salonOrder(arr, shuffleSeed) — same
  // bug class as the rest of this list, the ↻ would light and the wall would not re-cast without it.
  }, [all, marks, status, span, tokens, sort, sel, media, qual, mp, pick, hang, tourOnly, lazyGen, shuffleSeed]);
  const visN = CAP + extra;
  // ── TOKEN SUGGESTION INDEX (Fuad 2026-08-27) — the four suggestible types the omnisearch draws
  // from, built once against the wall. This is the SAME source data the header SearchBar's
  // SEARCH_INDEX/ARTIST_SEARCH_INDEX/musOpts drew on (registry label chain, venues, holder), just
  // reshaped into filterable tokens rather than navigation destinations.
  const tokenIndex = useMemo(() => {
    // ARTISTS — registry label -> work's cleaned artist string -> artistId; SKIP blank labels.
    // (The old Artist <select> rendered blank rows for the 13 registry-less artists; not reproduced.)
    const artistById = {};
    for (const w of all) {
      if (!w.artistId || artistById[w.artistId]) continue;
      const reg = AD.artists[w.artistId];
      const label = ((reg && reg.label) || (w.artist || "").replace(/\s*\(.*\)$/, "") || "").trim();
      if (!label) continue;
      artistById[w.artistId] = { type: "artist", id: w.artistId, label, hay: fold(label) };
    }
    // MUSEUMS — every registry museum that actually holds works on the wall, in EITHER sense (seen
    // there or the P195 holder resolves to it). Label = registry name, count-suffix stripped.
    const musHas = {};
    for (const w of all) {
      for (const id of seenAtIds(w)) if (MUS_BY_ID[id]) musHas[id] = true;
      const h = homeOf(w);
      if (h && h.museumId && MUS_BY_ID[h.museumId]) musHas[h.museumId] = true;
    }
    const museums = Object.keys(musHas).map(id => {
      const m = MUS_BY_ID[id]; const label = m.name.replace(/\s*\(.*\)$/, "");
      return { type: "museum", id, label, sub: m.city || "", hay: fold(label + " " + (m.city || "")) };
    });
    // CITIES — registry cities of those museums, plus holder cities (both senses of "where"). Keyed
    // by the city string itself; that IS the token id, since a city token scopes by string match.
    const citySet = new Map();
    for (const id of Object.keys(musHas)) { const m = MUS_BY_ID[id]; if (m && m.city) citySet.set(m.city, true); }
    for (const w of all) { const h = homeOf(w); if (h && h.city) citySet.set(h.city, true); }
    const cities = [...citySet.keys()].map(city => ({ type: "city", id: city, label: city, hay: fold(city) }));
    // EXHIBITIONS — registry shows with at least one work on the wall; sub = the venue.
    const exhNames = new Set(all.map(w => w.exhibition).filter(Boolean));
    const exhibitions = EXHIBITIONS.filter(x => exhNames.has(x.name)).map(x => {
      const m = MUS_BY_ID[x.venue]; const venue = m ? m.name.replace(/\s*\(.*\)$/, "") : "";
      return { type: "exhibition", id: x.id, label: x.name, sub: venue, hay: fold(x.name + " " + venue) };
    });
    // WORKS — title match against the whole wall (pins). Cleaned like the header index does.
    const works = all.map(w => ({
      type: "work", id: w.id, label: w.title.replace(/^TBC — /, ""),
      sub: (w.artist || "").replace(/\s*\(.*\)$/, ""), hay: fold(w.title + " " + (w.artist || "")),
    }));
    return {
      artists: Object.values(artistById).sort((a, b) => a.label.localeCompare(b.label)),
      museums: museums.sort((a, b) => a.label.localeCompare(b.label)),
      cities: cities.sort((a, b) => a.label.localeCompare(b.label)),
      exhibitions,
      works,
    };
  }, [all]);
  // TOKEN RESTORE (permalink) — re-resolve each id in the hash's ?tok= list against the LIVE index so
  // labels stay current and any id that no longer resolves is dropped silently. Runs once at mount
  // (empty deps + a ref guard): tokenIndex is stable for the wall's life, and re-running would fight
  // the user's own edits. Nothing to do when the URL carried no tokens.
  const tokensRestored = useRef(false);
  useEffect(() => {
    if (tokensRestored.current) return;
    tokensRestored.current = true;
    if (!IQ.tokens || !IQ.tokens.length) return;
    const byId = {
      artist: new Map(tokenIndex.artists.map(o => [o.id, o.label])),
      museum: new Map(tokenIndex.museums.map(o => [o.id, o.label])),
      city: new Map(tokenIndex.cities.map(o => [o.id, o.label])),
      exhibition: new Map(tokenIndex.exhibitions.map(o => [o.id, o.label])),
      work: new Map(tokenIndex.works.map(o => [o.id, o.label])),
    };
    const restored = [];
    for (const t of IQ.tokens) {
      const label = byId[t.type] && byId[t.type].get(t.id);
      if (label == null) continue;                       // junk id — drop it, no error
      restored.push({ type: t.type, id: t.id, label });
    }
    if (restored.length) setTokens(restored);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // WRITE THE PERMALINK (Fuad 2026-08-27). On any filter-state change, re-serialise the wall into the
  // hash's ?query and replaceState it — NO new history entry, so the back button still leaves the
  // wall rather than stepping through every chip. Styles stay in the PATH (they are the route id);
  // this only rewrites the query after the '?'. Guarded until tokens have restored so the first paint
  // of a shared URL doesn't immediately overwrite its own (not-yet-restored) tokens with an empty set.
  // The FIRST pass is skipped outright: on load the hash already equals the state (it came FROM the
  // hash), and a pending token restore would otherwise make this pass write an empty tok= for one
  // frame before the restored tokens re-run it. Skipping means we only write once the user changes
  // something — exactly when the URL needs updating.
  const wroteOnce = useRef(false);
  useEffect(() => {
    if (!wroteOnce.current) { wroteOnce.current = true; return; }
    const q = wallStateToQuery({ tokens, marks, status, span, media, qual, mp, tourOnly, sort, pick, shuffleSeed });
    const raw = location.hash || "#/";
    const hi = raw.indexOf("#");
    const afterHash = hi === -1 ? raw : raw.slice(hi + 1);      // e.g. "/wall/impressionism?old"
    const qi = afterHash.indexOf("?");
    const path = qi === -1 ? afterHash : afterHash.slice(0, qi);
    const nextHash = "#" + path + (q ? "?" + q : "");
    if (nextHash !== raw) {
      const url = location.pathname + location.search + nextHash;
      history.replaceState(history.state, "", url);
    }
  }, [tokens, marks, status, span, media, qual, mp, tourOnly, sort, pick, shuffleSeed]);
  // THE ADDRESS AND THE WALL ALWAYS AGREE (2026-12-17). The Wall is not remounted when the hash moves
  // between wall routes, and the writer above only runs when a FILTER changes — so pressing "The
  // Wall" in the nav on a designed wall set the hash to #/ and left peaked / paintings / 1905–now
  // lit ("36 of 36"), while a reload of #/ gave today's hang. Back to #/ from a designed wall did
  // the same. Now every hashchange onto a wall route is reconciled here:
  //   · a navigation (nav link, brand, Back/Forward, a typed or pasted link) re-reads the WHOLE wall
  //     from the address, hang included — exactly what a reload of that address shows;
  //   · the wall's own style toggle (setSel, flagged by selfNav) is left alone — it already agrees;
  //   · closing a work or study back onto the wall only re-reads when the filters in the address
  //     differ from the wall's, so the full wall (hang off, "#/") survives opening and closing a work.
  // "The Wall" / the brand pressed while the address already is #/ fires no hashchange, so App sends
  // "cv-wall-home" from those two links and the plain wall is put back directly. Today's hang is
  // still not in the URL (the chip turned off leaves "#/"), as before.
  const syncFromHash = useRef(null);
  syncFromHash.current = (raw, force) => {
    const h = (raw || "#/").replace(/^#\/?/, "");
    const qi = h.indexOf("?");
    const segs = (qi === -1 ? h : h.slice(0, qi)).split("/");
    if (segs[0] !== "" && segs[0] !== "wall") return;            // a work, a study or another page
    const q = wallStateFromQuery(qi === -1 ? "" : h.slice(qi + 1), () => "");
    const live = wallStateToQuery({ tokens, marks, status, span, media, qual, mp, tourOnly, sort, pick, shuffleSeed });
    if (!force && wallStateToQuery(q) === live) return;
    const byId = {
      artist: new Map(tokenIndex.artists.map(o => [o.id, o.label])),
      museum: new Map(tokenIndex.museums.map(o => [o.id, o.label])),
      city: new Map(tokenIndex.cities.map(o => [o.id, o.label])),
      exhibition: new Map(tokenIndex.exhibitions.map(o => [o.id, o.label])),
      work: new Map(tokenIndex.works.map(o => [o.id, o.label])),
    };
    setTokens((q.tokens || []).map(t => ({ ...t, label: byId[t.type] && byId[t.type].get(t.id) })).filter(t => t.label != null));
    setMarks(q.marks || new Set()); setStatus(q.status || new Set());
    setSpan(q.span || null); setMedia(q.media || []); setQual(q.qual || []); setMp(q.mp || "");
    setTourOnly(!!q.tourOnly); setSort(q.sort || "hang"); setPick(q.pick || ""); setShuffleSeed(q.shuffleSeed || 0);
    setHang(q.hadQuery ? false : !(segs[0] === "wall" && segs[1]));
    setSearchQ(""); setSearchSel(0); setExtra(0);
  };
  const homeNext = useRef(false);
  useEffect(() => {
    let prev = location.hash || "#/";
    const overlay = (hh) => /^#\/?(work|study)(\/|$)/.test(hh);
    const onHash = () => {
      const cur = location.hash || "#/";
      const self = selfNav.current, home = homeNext.current;
      selfNav.current = false; homeNext.current = false;
      if (!self) syncFromHash.current(cur, home || !overlay(prev));
      prev = cur;
    };
    const onHome = () => {
      if (/^#?\/?$/.test(location.hash || "")) syncFromHash.current("#/", true);   // no hashchange coming
      else homeNext.current = true;                                                // the hashchange forces
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("cv-wall-home", onHome);
    return () => { window.removeEventListener("hashchange", onHash); window.removeEventListener("cv-wall-home", onHome); };
  }, []);
  // The suggestion list for the typed query — max ~8, spread across the four types so no single type
  // (works, the largest pool) crowds the others out. Already-added tokens are filtered out.
  const suggest = useMemo(() => {
    const needle = fold(searchQ.trim());
    if (needle.length < 1) return [];
    const taken = new Set(tokens.map(t => t.type + "\u0000" + t.id));
    const free = (arr) => arr.filter(o => !taken.has(o.type + "\u0000" + o.id));
    const pick = (arr, n) => free(arr).filter(o => o.hay.includes(needle)).slice(0, n);
    // artists · museums · cities lead (broad scopes), works fill the remainder up to 8
    const lead = [...pick(tokenIndex.artists, 3), ...pick(tokenIndex.museums, 3), ...pick(tokenIndex.exhibitions, 2), ...pick(tokenIndex.cities, 2)];
    const out = lead.slice(0, 6);
    const worksN = pick(tokenIndex.works, 8 - out.length);
    return [...out, ...worksN].slice(0, 8);
  }, [searchQ, tokenIndex, tokens]);
  // clicking away drops the in-progress query (the tokens stay — they are the committed filter).
  // Same click-outside idiom the header SearchBar uses.
  useEffect(() => {
    if (!searchQ) return;
    const h = (e) => { if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) { setSearchQ(""); setSearchSel(0); } };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [searchQ]);

  const vis = shown.slice(0, visN);

  return (
    <React.Fragment>
      <div className="cv-filters">
        {/* TODAY'S HANG — what Home shows, on the Wall: the day's rotating floored works with the
            ones Fuad pins always present. It leads the row because it replaces the whole selection
            rather than narrowing it, and it reads as a place to start rather than another filter. */}
        {/* "⌂ today's wall" on desktop; glyph-only on phones via the cv-f-full / cv-f-tiny split
            (Fuad 2026-09-01, brought the label back on PC). */}
        <button className="cv-hang-chip" data-on={hang} onClick={() => setHang(v => !v)}
          aria-label="today's hang"
          title="today's hang — a curated rotation of the works where I peaked">
          {/* NO INLINE display HERE (Fuad 2026-09-10) — an inline `display:inline-flex` on the full
              label beat the 620px `.cv-f-full { display: none }` rule, so a phone drew BOTH spans:
              a stray second ⌂ next to the words. The inline-flex/gap lives in .cv-hang-chip
              .cv-f-full now, where the media query can out-specify it. */}
          <span className="cv-f-tiny">⌂</span><span className="cv-f-full"><span>⌂</span><span>today's wall</span></span>
        </button>
        <span className="cv-filt-div" aria-hidden="true" />
        {/* "all" clears both axes — a reset, not a third state you can be in.
            NOT lit while today's hang is on (Fuad 2026-09-13). Its old test was only "no marks and
            no status", which is true on a fresh load — so landing on today's wall drew `all` as
            active even though the wall is showing the day's rotation, not everything. The hang
            REPLACES the selection rather than narrowing it, so the two can never both be true. */}
        <button data-on={!hang && !marks.size && !status.size}
          onClick={unhang(() => { setMarks(new Set()); setStatus(new Set()); })}>all</button>
        {MARK_FILTERS.map(([v, word, glyph, tip, phoneGlyph]) => (
          <button key={v} className={glyph === false ? "cv-f-bare" : undefined}
            data-on={marks.has(v)} onClick={() => toggleMark(v)} title={tip}>
            <MarkFace word={word} glyph={glyph} phoneGlyph={phoneGlyph} />
          </button>
        ))}
        <span className="cv-filt-div" aria-hidden="true" />
        {STATUS_FILTERS.map(([v, label]) => (
          <button key={v} data-on={status.has(v)} onClick={() => toggleStatus(v)} title={label}>
            <span className="cv-f-full">{label}</span>
            <span className="cv-f-tiny"><EyeIcon state={STATUS_ICON[v]} /></span>
          </button>
        ))}
        <span className="cv-filt-div" aria-hidden="true" />
        <button data-on={tourOnly} onClick={unhang(() => setTourOnly(v => !v))}
          title="only works with a study tour — a walked close reading of the surface">
          <span className="cv-f-full">⤢ tour</span><span className="cv-f-tiny">⤢</span>
        </button>
        {/* THE BOX NAMES THE ARRANGEMENT THAT IS ACTUALLY LIVE (Fuad 2026-09-14: "at times it
            doesn't fire"). It used to render value={sort === "colour" ? "hang" : sort}, so while a
            colour swatch was lit the box read "salon rhythm" with sort secretly "colour" — and
            choosing "salon rhythm" then changed NO dom value, fired no change event, and did
            nothing at all. The only way out of colour mode was clicking the lit swatch again.
            Colour stays swatch-driven and out of the list when it is not running; it only appears
            as an option while it IS running, which makes every pick a real change. */}
        <select value={sort} onChange={unhang(e => setSort(e.target.value))}>
          {/* value="hang" stays unchanged — the default is omitted from permalinks and old links must
              keep working; only the display label was updated to name what the arrangement actually is
              (Fuad approved the trio 2026-08-27/28). */}
          {/* labels shortened (Fuad 2026-09-28: "abbreviate to RHYTHM, AFFINITY, TIER + HUE"); each
              option carries a one-line hover gloss since the names alone stay a little opaque */}
          <option value="hang" title="hung like a salon: a standout piece, then a short run of related works, repeated">rhythm</option>
          <option value="affinity" title="grouped by artist, the artists you love most first">affinity</option>
          {/* "tier + hue" RETIRED (Fuad 2026-09-28): it read too much like affinity — both open on your
              favourites, and its hue drift was invisible because most paintings sit in the same warm browns. */}
          {sort === "colour" && <option value="colour" title="sorted toward the picked colour">colour</option>}
        </select>
        {/* RESHUFFLE (Fuad approved seeded shuffle, 2026-08-27). Only meaningful for the salon hang —
            the affinity, tierhue, and (hidden) colour sorts are fully determined, so the ↻ appears
            solely when the hang order is live (and NOT when sort is secretly "colour", which shows
            "hang" in the box). affinity and tierhue are deterministic and seedless — neither shows ↻.
            Each click bumps the seed, re-casting the passages between anchors deterministically; the
            seed rides along in the permalink. There is no reset button — the ↻ cycles forward and a
            fresh wall / cleared permalink starts back at 0. */}
        {/* ALWAYS RENDERED, hidden when it does not apply (Fuad 2026-09-14: the sort control "looks
            almost like clicking it fires it repeatedly ... sometimes it doesn't fire the dropdown
            and ... it does flicker a bit"). Mounting and unmounting this button changed the width of
            a WRAPPING flex row, so every sort change moved the wrap points and the row's height
            underneath the cursor — which is what reads as flicker, and what can close or swallow a
            native select popup mid-click. Reserving the space costs one hidden button and makes the
            row geometry constant across all four sorts. */}
        <button className="cv-reshuffle" data-idle={sort !== "hang"} aria-hidden={sort !== "hang"}
          tabIndex={sort === "hang" ? 0 : -1}
          onClick={unhang(() => { if (sort === "hang") setShuffleSeed(s => s + 1); })}
          title="reshuffle the hang — a fresh salon arrangement of the same works">↻</button>
        {/* COLOUR SWATCHES, always present (Fuad 2026-08-20). First it was a mode, then a dropdown
            option, then a toggle that revealed them — each step still asked you to turn colour ON
            before you could use it. Now the swatches simply sit in the row: click one and the wall
            sorts toward it, click the lit one again and you are back to hang order. No enabling
            step, which is what "integrated" meant. Circles only, names on hover — ten labelled
            chips would have doubled the width of this row. */}
        <span className="cv-filt-div" aria-hidden="true" />
        {/* the "colour" label was dropped (Fuad 2026-09-28: "just takes space") — the swatches speak for themselves */}
        <span className="cv-picks" role="group" aria-label="sort by colour">
          {SPECTRUM_PICKS.map(([hex, label]) => {
            const on = sort === "colour" && pick === hex;
            return (
              <button key={label} className="cv-pick-dot" data-on={on} title={hex ? "sort toward " + label : "sort along the hue ramp"}
                onClick={unhang(() => { if (on) { setSort("hang"); return; } setPick(hex); setSort("colour"); })}>
                <i className={hex ? "" : "cv-pick-ramp"} style={hex ? { background: hex } : null} />
              </button>
            );
          })}
          {/* the custom swatch shows its own lit state (Fuad 2026-08-20: "it doesn't show that this
              is currently active"). It is lit when a colour sort is running on a value that is not
              one of the presets — i.e. one you chose yourself. */}
          <label className="cv-pick-custom" data-on={sort === "colour" && !!pick && !SPECTRUM_PICKS.some(([hex]) => hex === pick)}
            title="sort toward any colour">
            <input type="color" value={pick || "#b23b2e"}
              onChange={unhang(e => { setPick(e.target.value); setSort("colour"); })} />
          </label>
          {/* an explicit off. Clicking a lit preset toggles it, but a colour input cannot: clicking
              it just reopens the picker, so a custom colour had no way out except choosing a
              different one. Same ✕ idiom the style and era rows use. */}
          {sort === "colour" && (
            <button className="cv-pick-off" onClick={unhang(() => setSort("hang"))} title="stop sorting by colour">✕</button>
          )}
        </span>
        {/* DESIGN YOUR OWN WALL (Fuad 2026-08-27) — one search replaces the two superlong Museum
            and Artist dropdowns. Type to get suggestions across four types (artist · museum · city ·
            work); each pick becomes a token chip. Filters compose as you add them, "clear all" resets
            the tokens only. Work tokens PIN — the picture always shows and leads the wall. */}
        <span className="cv-omni" ref={searchWrapRef}>
          <input className="cv-omni-input" type="search" value={searchQ}
            placeholder={tokens.length ? "add another…" : "design your wall — artist, museum, show, city, work…"}
            onChange={e => { setSearchQ(e.target.value); setSearchSel(0); }}
            onKeyDown={e => {
              if (e.key === "Escape") { setSearchQ(""); return; }
              if (e.key === "Backspace" && !searchQ && tokens.length) { const last = tokens[tokens.length - 1]; removeToken(last.type, last.id); return; }
              if (!suggest.length) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setSearchSel(s => Math.min(s + 1, suggest.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSearchSel(s => Math.max(s - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); const o = suggest[searchSel]; if (o) { addToken(o); setSearchQ(""); setSearchSel(0); } }
            }}
            autoComplete="off" autoCorrect="off" spellCheck="false" />
          {tokens.map(t => (
            <button key={t.type + t.id} className="cv-omni-tok" data-type={t.type}
              onClick={() => removeToken(t.type, t.id)}
              title={"remove this " + (TOK_TYPE_LABEL[t.type] || t.type)}>
              <span className="cv-omni-tok-type">{TOK_TYPE_LABEL[t.type] || t.type}</span>
              <span className="cv-omni-tok-label">{t.label}</span>
              <span className="cv-omni-tok-x" aria-hidden="true">×</span>
            </button>
          ))}
          {tokens.length > 0 && (
            <button className="cv-omni-clear" onClick={clearTokens} title="clear every search token">clear all</button>
          )}
          {searchQ.trim() && suggest.length > 0 && (
            <div className="cv-omni-drop">
              {suggest.map((o, i) => (
                <div key={o.type + o.id} className={"cv-omni-sugg" + (i === searchSel ? " cv-omni-sugg-sel" : "")}
                  onMouseEnter={() => setSearchSel(i)}
                  onMouseDown={e => { e.preventDefault(); addToken(o); setSearchQ(""); setSearchSel(0); }}>
                  <span className="cv-omni-sugg-type" data-type={o.type}>{o.type === "exhibition" ? "show" : o.type}</span>
                  <span className="cv-omni-sugg-label">{o.label}</span>
                  {o.sub && <span className="cv-omni-sugg-sub">{o.sub}</span>}
                </div>
              ))}
            </div>
          )}
        </span>
        <span className="cv-count">{Math.min(visN, shown.length)} of {shown.length}</span>
      </div>
      {/* STYLES — multi-select, OR'd. Movement is the artist's (Wikidata P135), so the note says
          so rather than pretending each canvas carries the tag. */}
      {(() => {
        const chip = (m) => {
          const n = movCounts[m.label] || 0;
          return (
            <button key={m.slug} data-on={sel.includes(m.label)} data-empty={n === 0 && !sel.includes(m.label)}
              onClick={() => toggle(m.label)}>
              {m.label}<i>{n}</i>
            </button>
          );
        };
        return (
          <React.Fragment>
            <div className="cv-styles">
              {/* QUALITY leads the shared line, styles after it (Fuad 2026-08-23 — moved three
                  times: medium+era row → own row → after styles → before styles). Buckets:
                  see QUALITY (seven MP bands + the IIIF tag); unknown size excluded when active.
                  TOOLTIP REWRITTEN (2026-12-17): it still named the first cut's gigapixel / ultra /
                  high / plate buckets beside chips reading 500MP+ … <1MP; it now names the bands
                  the chips actually are. */}
              <span className="cv-styles-lbl"
                title="pixel size of the best source image, in megapixels — each chip is one band: 500MP+ · 150–500 · 50–150 · 12–50 · 3–12 · 1–3 · under 1MP. “tiled · IIIF” marks works served as a deep-zoom tile pyramid, whatever their size. Works of unknown size drop out while a chip is on.">quality</span>
              {QUALITY.map(([k, label]) => {
                const n = qualCounts[k] || 0;
                return (
                  <button key={k} data-on={qual.includes(k)} data-empty={n === 0 && !qual.includes(k)}
                    onClick={() => toggleQual(k)}>{label}<i>{n}</i></button>
                );
              })}
              {qual.length > 0 && <button className="cv-styles-clear" onClick={unhang(() => setQual([]))}>✕ clear</button>}
              <span className="cv-styles-lbl" style={{ marginLeft: 14 }}
                title="Wikidata files movement on the artist, not the artwork">styles</span>
              {/* the count is the LIVE one; a chip that would return nothing is dimmed rather than hidden,
                  so the row does not reshuffle under the cursor every time a filter changes */}
              {movs.slice(0, STYLE_CHIPS).map(chip)}
              {movs.length > STYLE_CHIPS && (
                <button className="cv-styles-more" onClick={() => setAllStyles(v => !v)}>
                  {allStyles ? "fewer" : `+ ${movs.length - STYLE_CHIPS} more`}
                </button>
              )}
              {sel.length > 0 && <button className="cv-styles-clear" onClick={() => setSel([])}>✕ clear</button>}
            </div>
            {/* "+N more" EASES OPEN — and "fewer" eases SHUT (Fuad 2026-08-22 ×2). The overflow
                chips used to splice into the same wrap row, landing all ~109 in one frame; now
                the Fold animates both directions and keeps them unmounted at rest. */}
            <Fold open={allStyles && movs.length > STYLE_CHIPS}>
              <div className="cv-styles cv-styles-ext">{movs.slice(STYLE_CHIPS).map(chip)}</div>
            </Fold>
          </React.Fragment>
        );
      })()}
      {/* MEDIUM + YEARS share one row, medium leading (Fuad 2026-08-20). They are the two axes that
          describe the OBJECT (what it is, when it was made), which is why they pair. They now sit
          BELOW quality+styles (Fuad 2026-09-14); styles is about the ARTIST and grows to twenty-odd
          chips when expanded, so it leads and the object axes settle under it.
          MEDIUM — five coarse buckets folded from Wikidata P31, multi-select and OR'd. Unlike
          movement (which Wikidata files on the ARTIST) this is a property of the object itself, so
          no disclaimer is needed.
          YEARS — the era chip row, retired 2026-09-08 for a two-handled range over one line (Fuad:
          "more power and take less space than the current Era buttons"). Eight bands could only be
          switched on and off; the handles land on any of 26 stops, so 1830–1870 or "before 1600" is
          now one gesture rather than an impossible one, in the height the label alone used to need.
          See YEAR_STOPS for why the axis is piecewise. */}
      <div className="cv-styles cv-objrow">
        <span className="cv-objgrp">
          <span className="cv-styles-lbl" title="what kind of object it is — Wikidata P31">medium</span>
          {/* which chips EXIST is decided against the whole collection, so the row keeps a stable
              shape; the number on each is live, and a bucket with none left under the current
              filters dims instead of disappearing. Before the counts moved they were static, so
              dropping the empties was free — now it would make the row jump on every filter. */}
          {MEDIA.filter(([k]) => mediaAll[k]).map(([k, label]) => {
            const n = mediaCounts[k] || 0;
            return (
              <button key={k} data-on={media.includes(k)} data-empty={n === 0 && !media.includes(k)}
                onClick={() => toggleMedium(k)}>
                {label}<i>{n}</i>
              </button>
            );
          })}
          {media.length > 0 && <button className="cv-styles-clear" onClick={unhang(() => setMedia([]))}>✕ clear</button>}
        </span>
        {/* a DIV, not a span like the medium group beside it: the slider is block content
            (track, rail, tick row) and a span may not legally contain it. As a flex item of
            .cv-objrow it lays out identically. */}
        {/* NO "years" LABEL (Fuad 2026-09-10) — the six century numbers under the rail already say
            what axis this is, and the word was buying a second line of chrome for a control that has
            to stand exactly as tall as the chips beside it. Its hover hint moved onto the track. */}
        <div className="cv-objgrp cv-yrgrp">
          <YearRange span={span} onSpan={setYearSpan} hist={yearFacet.bins} count={yearCount} countOf={yearCountOf} />
        </div>
      </div>
      {sel.length > 0 && (
        <div className="cv-styles-note">
          {shown.length} {shown.length === 1 ? "work" : "works"} by artists working in {sel.join(" or ")}
        </div>
      )}
      {/* an address naming a style that does not exist says so instead of pretending (2026-12-17) */}
      {unknownStyles.length > 0 && (
        <div className="cv-styles-note cv-styles-unknown">
          no style called {unknownStyles.map(s => "“" + s + "”").join(" or ")} — {sel.length ? "showing " + sel.join(" or ") + " alone" : "showing the whole collection"}
        </div>
      )}
      <StableWall works={vis} className="cv-wall" go={go} />
      {shown.length > visN && (
        <div className="cv-more"><button onClick={() => setExtra(e => e + CAP)}>hang {Math.min(CAP, shown.length - visN)} more</button></div>
      )}
    </React.Fragment>
  );
}

// ——— Pilgrimage: deck-derived wishes (artworks.js wish:true) grouped by holding museum,
// plus hand-authored places (pilgrimage.js) the decks can't know — the trip planner seed.
// (The standalone Pilgrimage view was folded into the Map — the "to see" works now pin to
//  their holding city on the map, with the grouped list beneath it. See MapView.)

// full-screen pan/zoom (Phase 5 "stand close to the brushwork" mode) — dependency-free:
// scroll to zoom (1–8×), drag to pan, double-click resets, Esc closes. Uses a 3200px thumb.
//
// CRASH FIX (was: onMouseMove → setT → React re-render on every mousemove pixel → jank/crash):
//   • Transform is written directly to img.style.transform via a ref on every pointermove event
//     (no React re-render mid-drag).
//   • State (scale+pan) is committed to React only on pointerup so React is only involved twice
//     (mount + release). This eliminates the re-render storm that caused the jank/crash.
//   • Pointer capture (setPointerCapture) keeps events coming even when the pointer leaves the
//     div — previously drag would silently stall on a fast swipe out-of-bounds.
//   • All listeners are on the overlay div (not window), cleaned up on unmount via the ref guard.
//   • Pan is clamped to avoid runaway offsets at low zoom.
function Zoom({ src, alt, onClose }) {
  const imgRef = useRef(null);
  const overlayRef = useRef(null);
  // committed state: only updated on release so React never re-renders mid-drag
  const [committed, setCommitted] = useState({ s: 1.6, x: 0, y: 0 });
  // live state kept in a ref so pointermove reads it without stale closures
  const live = useRef({ s: 1.6, x: 0, y: 0 });
  const drag = useRef(null); // { pointerId, startX, startY, baseX, baseY }
  const raf = useRef(0);

  const applyTransform = useCallback((s, x, y) => {
    if (!imgRef.current) return;
    imgRef.current.style.transform = `translate(${x}px,${y}px) scale(${s})`;
  }, []);

  // keep live ref in sync with committed (e.g. on double-click reset)
  useEffect(() => {
    live.current = { ...committed };
    applyTransform(committed.s, committed.x, committed.y);
  }, [committed]);

  useEffect(() => {
    const on = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", on, true);
    return () => {
      window.removeEventListener("keydown", on, true);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [onClose]);

  // wheel handler — bound non-passively so we can preventDefault
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const { s, x, y } = live.current;
      const ns = Math.min(8, Math.max(1, s * (e.deltaY < 0 ? 1.15 : 0.87)));
      // scale around cursor position
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      const nx = cx + (x - cx) * (ns / s);
      const ny = cy + (y - cy) * (ns / s);
      live.current = { s: ns, x: nx, y: ny };
      if (!raf.current) raf.current = requestAnimationFrame(() => {
        raf.current = 0;
        applyTransform(live.current.s, live.current.x, live.current.y);
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyTransform]);

  // TOUCH (2026-12-17). On a phone a pinch zoomed the whole PAGE (touch-action auto — it could leave
  // the ✕ off screen), a one-finger drag panned ~15px before the browser took the gesture, and the
  // hint was the desktop's. Now .cv-zoom is touch-action: none (the page never zooms under it), every
  // active pointer is tracked: two pointers pinch-zoom about their midpoint, one pans, a double tap
  // resets; the hint names the touch gestures on a coarse pointer.
  const ptrs = useRef(new Map());          // pointerId → { x, y }
  const pinchRef = useRef(null);            // { d0, s0, x0, y0, mx0, my0 } while two fingers are down
  const lastTap = useRef(0);
  const paint = () => {
    if (!raf.current) raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      if (!imgRef.current) return;
      imgRef.current.style.transform = `translate(${live.current.x}px,${live.current.y}px) scale(${live.current.s})`;
    });
  };
  const centreOf = (px, py) => { const r = overlayRef.current.getBoundingClientRect(); return { x: px - r.left - r.width / 2, y: py - r.top - r.height / 2 }; };
  const startPinch = () => {
    const [a, b] = [...ptrs.current.values()];
    const m = centreOf((a.x + b.x) / 2, (a.y + b.y) / 2);
    pinchRef.current = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), s0: live.current.s, x0: live.current.x, y0: live.current.y, mx0: m.x, my0: m.y };
    drag.current = null;
  };
  const startDrag = (id, px, py) => { drag.current = { pointerId: id, startX: px, startY: py, baseX: live.current.x, baseY: live.current.y }; };

  const onPointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Don't capture/start pan when pressing the close button or hint — let their click fire normally.
    if (e.target.closest(".cv-zoom-close") || e.target.closest(".cv-zoom-hint")) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) { startPinch(); return; }
    if (ptrs.current.size === 1) {
      if (e.pointerType !== "mouse") {
        const now = Date.now();
        if (now - lastTap.current < 320) { lastTap.current = 0; ptrs.current.clear(); onDoubleClick(); return; }
        lastTap.current = now;
      }
      startDrag(e.pointerId, e.clientX, e.clientY);
    }
  };

  const onPointerMove = (e) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinchRef.current;
    if (p && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()];
      const ns = Math.min(8, Math.max(1, p.s0 * Math.hypot(a.x - b.x, a.y - b.y) / p.d0));
      const m = centreOf((a.x + b.x) / 2, (a.y + b.y) / 2);
      // keep the image point under the first midpoint under the moving midpoint
      live.current = { s: ns, x: m.x - (p.mx0 - p.x0) * (ns / p.s0), y: m.y - (p.my0 - p.y0) * (ns / p.s0) };
      paint(); return;
    }
    if (!drag.current || drag.current.pointerId !== e.pointerId) return;
    const nx = drag.current.baseX + (e.clientX - drag.current.startX);
    const ny = drag.current.baseY + (e.clientY - drag.current.startY);
    live.current = { ...live.current, x: nx, y: ny };
    paint();
  };

  const onPointerUp = (e) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.delete(e.pointerId);
    if (pinchRef.current && ptrs.current.size < 2) {
      pinchRef.current = null;
      // one finger still down: carry on panning from where the pinch left the image
      if (ptrs.current.size === 1) { const [[id, q]] = [...ptrs.current.entries()]; startDrag(id, q.x, q.y); return; }
    }
    if (drag.current && drag.current.pointerId === e.pointerId) drag.current = null;
    // commit to React state so a future double-click reset sees the right base
    if (ptrs.current.size === 0) setCommitted({ ...live.current });
  };
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

  const onDoubleClick = () => {
    drag.current = null;
    setCommitted({ s: 1.6, x: 0, y: 0 });
  };

  return (
    <div className="cv-zoom" ref={overlayRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}>
      <img ref={imgRef} src={src.replace(/width=\d+/, "width=3200")} alt={alt || ""}
        style={{ transform: `translate(${committed.x}px,${committed.y}px) scale(${committed.s})` }}
        draggable="false" />
      <button className="cv-r-close cv-zoom-close" onClick={onClose} aria-label="Close">✕</button>
      <div className="cv-zoom-hint">{coarse ? "pinch to zoom · drag to pan · double-tap resets · ✕ closes" : "scroll to zoom · drag to pan · double-click resets · Esc closes"}</div>
    </div>
  );
}

// ——— Deep zoom: full-screen OpenSeadragon — source tiers, best first:
//   1. IIIF behind a CORS-less host: work.hires.iiifId — inline descriptor, proxied service base
//   2. IIIF (AIC/Met/CMA/NGA/V&A/Nationalmuseum tiled): work.hires.iiif — full tile pyramid
//   3. Zoomify pyramid (NGV): work.hires.zoomify — OSD's built-in zoomifytileservice
//   4. DeepZoom descriptor (Centre Pompidou): work.hires.dzi — OSD reads .dzi natively
//   5. commons legacy pyramid: work.hires.pyr — measured Commons server renders
//   6. hires simple image: work.hires.img — OSD simple-image source, whole file fetched
//   7. fallback simple image: work.imgZoom || work.img — same simple-image path, no hires entry
// The OSD script is vendored (never CDN) and lazy-loaded ONCE via a shared #osd-js tag; the
// viewer mounts into its own dark layer above the Reader and is destroyed on close.
// osdFailed: module-level flag set when the OSD script itself fails to load, so we can skip
// the OSD path entirely and tell the Reader to fall back to the plain Zoom overlay.
let osdLoad = null; // shared promise so the script is fetched a single time across opens
let osdFailed = false; // true after a hard script-load error
function loadOSD() {
  if (window.OpenSeadragon) return Promise.resolve();
  if (osdFailed) return Promise.reject(new Error("osd previously failed"));
  if (osdLoad) return osdLoad;
  osdLoad = new Promise((resolve, reject) => {
    let s = document.getElementById("osd-js");
    if (!s) {
      s = document.createElement("script");
      s.id = "osd-js";
      s.src = "vendor/openseadragon/openseadragon.min.js";
      document.body.appendChild(s);
    }
    s.addEventListener("load", () => resolve());
    s.addEventListener("error", () => { osdLoad = null; osdFailed = true; reject(new Error("osd load failed")); });
  });
  return osdLoad;
}

// Derive the OSD tileSource and caption label for any work.
// Returns { tileSource, label } or null if no usable image exists.
function resolveOSDSource(work) {
  if (!work) return null;
  // cors: only claim Anonymous where the host actually sends ACAO (museum APIs, wikimedia);
  // for arbitrary hosts (reddit etc.) crossOriginPolicy must be FALSE or the tile load errors.

  // IIIF ON A HOST THAT SENDS NO CORS HEADER (National Gallery London, 2026-08-25). Proxying the
  // info.json url alone is NOT enough: OSD's IIIFTileSource takes its tile base from the value of
  // `@id`/`id` INSIDE the response body (`this._id = this["@id"] || this.id || this.identifier`),
  // so the tiles would still be requested from the direct host and blocked. Hand OSD an inline
  // descriptor instead, with the service base already proxied — dims come from art_hires, and no
  // info.json round-trip happens at all. `protocol` is required: IIIFTileSource.supports() does
  // not recognise a bare IIIF 3 @context. No `tiles`/`sizes` declared on purpose — OSD then picks
  // a 1024 tile and asks for arbitrary regions, which any level2 server (IIPImage here) serves,
  // rather than us guessing the pyramid's own tile grid.
  // Exception, paid for on NG London: read `maxWidth`/`maxHeight` first. Where the descriptor
  // declares a clamp, omitting `tiles` silently caps the zoom at the clamp — declare `hires.tile`
  // at or under it instead.
  if (work.hires && work.hires.iiifId && work.hires.w && work.hires.h) {
    const src = (work.hires.src || "").toUpperCase();
    const ts = {
      protocol: "http://iiif.io/api/image",
      "@context": "http://iiif.io/api/image/3/context.json",
      "@id": proxied(work.hires.iiifId),
      profile: "level2",
      width: work.hires.w, height: work.hires.h,
    };
    // A CLAMPED SERVER IS THE EXCEPTION TO "OMIT tiles" (measured on ng-london, 2026-08-25).
    // Omitting `tiles` makes OSD pick a 1024 tile and ask for arbitrary regions — correct on an
    // unclamped level2 server, WRONG here: NG London's info.json declares maxWidth/maxHeight 800
    // and enforces it with a 200, so every 1024 tile came back at 800 and was upscaled, running
    // the deep zoom at ~78% of available detail on two toured works. A region whose OUTPUT size
    // is at or under the clamp is served at NATIVE pixels off the full master, so declaring a
    // tile at or under the clamp recovers all of it. `hires.tile` carries that number; the
    // scaleFactors below reproduce the server's own published list exactly.
    if (work.hires.tile) {
      const sf = [];
      for (let f = 1; Math.max(work.hires.w, work.hires.h) / f > work.hires.tile; f *= 2) sf.push(f);
      sf.push(sf.length ? sf[sf.length - 1] * 2 : 1);
      ts.tiles = [{ width: work.hires.tile, height: work.hires.tile, scaleFactors: sf }];
    }
    return { tileSource: ts, cors: "Anonymous", label: src ? `deep zoom via ${src}` : "deep zoom" };
  }
  if (work.hires && work.hires.iiif) {
    const src = (work.hires.src || "").toUpperCase();
    return { tileSource: work.hires.iiif, cors: "Anonymous", label: src ? `deep zoom via ${src}` : "deep zoom" };
  }
  // ZOOMIFY (NGV, 2026-08-25) — the NGV object page inlines an OpenLayers ol.source.Zoomify over
  // content.ngv.vic.gov.au/col-images/zooms/<imgid>/, with the true dims declared beside it (and
  // in that directory's ImageProperties.xml). OSD ships a ZoomifyTileSource: it needs nothing but
  // type + tilesUrl + width/height (tileSize defaults to 256, format to jpg, which is what NGV
  // serves), and it computes the grid itself — there is no metadata fetch, so no CORS on open.
  if (work.hires && work.hires.zoomify && work.hires.w && work.hires.h) {
    const src = (work.hires.src || "").toUpperCase();
    // 2026-08-25: tilesUrl was UNPROXIED while the dzi branch below uses proxied(). NGV tiles carry
    // ACAO for their own origin only, so fuad.au got blank tiles — and because Zoomify fetches no
    // descriptor, `open-failed` never fired and no fallback was ever set. Silent, on a toured
    // Rembrandt with six chapters. Through the ngv alias the same tile returns ACAO * and
    // byte-identical bytes (27,930 B, measured).
    return { tileSource: { type: "zoomifytileservice", tilesUrl: proxied(work.hires.zoomify),
      width: work.hires.w, height: work.hires.h },
      cors: "Anonymous", label: src ? `deep zoom via ${src}` : "deep zoom" };
  }
  // DEEPZOOM / DZI (Centre Pompidou, 2026-08-25) — OSD reads a .dzi descriptor natively and, unlike
  // IIIF, derives the tile directory from the URL IT FETCHED (`<name>_files/<level>/<x>_<y>.<fmt>`).
  // So proxying the descriptor proxies the tiles for free, which is what centrepompidou.fr needs:
  // it sends no ACAO and the descriptor is read by XHR. Pompidou caps these at 4000px long side
  // ("uhd" render tier, not the archival master) — still ×4 linear on the Matisses.
  if (work.hires && work.hires.dzi) {
    const src = (work.hires.src || "").toUpperCase();
    return { tileSource: proxied(work.hires.dzi), cors: "Anonymous", label: src ? `deep zoom via ${src}` : "deep zoom" };
  }
  // COMMONS PYRAMID (Fuad 2026-08-23, "the middle path"): museums without IIIF (MoMA, Orsay…)
  // only exist as flat Commons giga-files, and those can NEVER load whole (WebGL ~16k texture
  // ceiling; the Starry Night original is 696MB — never plugged in as-is). A legacy image
  // pyramid of Commons SERVER-RENDERED sizes gets progressive zoom with zero hosting.
  // EXACT DIMS ONLY (same day, second pass): the first cut computed level heights with our own
  // rounding, but Commons' thumbnailer rounds differently, and OSD's legacy pyramid visibly
  // wobbles when declared dims miss the file by even a pixel. `pyr` holds the MEASURED [w,h] of
  // each ladder thumb (emit-pyramids.py, JPEG-header-parsed); no pyr = plain 6000px plate, never
  // a guessed pyramid.
  if (work.hires && work.hires.src === "commons" && work.hires.orig && Array.isArray(work.hires.pyr)) {
    const file = decodeURIComponent(work.hires.orig.split("/").pop());
    const levels = work.hires.pyr.map(([lw, lh]) => ({
      url: proxied("https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(file) + "?width=" + lw),
      width: lw, height: lh,
    }));
    const top = levels[levels.length - 1];
    const mp = Math.round(top.width * top.height / 1e6);
    return { tileSource: { type: "legacy-image-pyramid", levels }, cors: "Anonymous",
      label: `progressive zoom · ${mp} MP` };
  }
  if (work.hires && work.hires.img) {
    const src = (work.hires.src || "").toUpperCase();
    // proxied: the worker adds ACAO and follows redirects; open-failed still falls back to the
    // DIRECT canon image, so the chain is proxy → direct, never worse than before
    return { tileSource: { type: "image", url: proxied(work.hires.img) }, cors: "Anonymous", label: src ? `deep zoom via ${src}` : "deep zoom" };
  }
  const simpleUrl = work.imgZoom || work.img;
  if (simpleUrl) {
    // Proxied first: img.fuad.au follows the Special:FilePath redirect ITSELF and serves the
    // bytes with ACAO:* — which retires the Murillo gotcha (2026-07-12: the redirect hop sends
    // no ACAO, so crossorigin loads failed and this path was pinned to cors:false). Through the
    // proxy, cors stays false anyway — we still never need pixel access for plain viewing —
    // and the open-failed fallback rebuilds with the DIRECT url, unproxied, as before.
    return { tileSource: { type: "image", url: proxied(simpleUrl) }, cors: false, label: work.title.replace(/^TBC — /, "") };
  }
  return null;
}

// ULTRA-HQ policy (settled with Fuad 2026-08-22 after two failed attempts — do not rebuild):
// giga-scan art_hires entries cap their in-app `img` at a 6000px thumb and keep the untouched
// original in `orig`. (1) An in-viewer source-SWAP button was tried and killed: OSD renders a
// type:"image" source as one WebGL texture (max ~16384px → "INVALID_VALUE: texImage2D" on the
// 23k/44k scans), and even the capped swap didn't substitute reliably. (2) A plain new-tab link
// alone under-sold it. The settled shape: the READER FOOTER carries an explicit "Ultra HQ ↗"
// link to the untouched original (see cv-r-links), and the viewers stay on the 6000px plate.

// Who serves the deep-zoom tiles, for the reader's citation link (art_hires `src` → label).
// Only sources that publish a per-object page are listed; anything else falls back to a
// generic label rather than claiming an institution we can't name.
const HIRES_SOURCE_LABEL = {
  nga: "National Gallery of Art",
  met: "The Met",
  cma: "Cleveland Museum of Art",
  vam: "V&A",
  harvard: "Harvard Art Museums",
  parismusees: "Paris Musées",
  // 2026-08-25 holder-anchored batch — two IIIF, one Zoomify, one DeepZoom, two plain-JPEG
  "ng-london": "The National Gallery, London",
  "nationalmuseum-se": "Nationalmuseum, Stockholm",
  ngv: "National Gallery of Victoria",
  "centre-pompidou": "Centre Pompidou",
  agsa: "Art Gallery of South Australia",
  whitney: "Whitney Museum of American Art",
  // 2026-08-25 w17 — two flat-JPEG holders, both anchored on the holder's own accession
  gugg: "Solomon R. Guggenheim Museum",
  mnw: "National Museum in Warsaw",
  // 2026-10-01 — KODE (DigitaltMuseum downloads) and the British Museum's own images, both flat JPEGs
  kode: "KODE",
  bm: "British Museum",
  tate: "Tate",
  // 2026-10-18 — Minneapolis Institute of Art full images (0.api.artsmia.org), another impression for Sumida prints
  mia: "Minneapolis Institute of Art",
};

// Fly an OSD viewer to a normalized-image region {x,y,w,h} (all 0..1 fractions of the image).
// immediately=false gives the gentle animated spring flight; true snaps. Shared by DeepZoom's
// detail tour and Study mode's anchored zoom so the imageToViewportRectangle math lives once.
function flyToAnchor(viewer, a, immediately) {
  if (!viewer || !a) return;
  try {
    const item = viewer.world.getItemAt(0);
    if (!item) return;
    const size = item.getContentSize();
    const rect = viewer.viewport.imageToViewportRectangle(
      a.x * size.x, a.y * size.y, a.w * size.x, a.h * size.y
    );
    viewer.viewport.fitBounds(rect, !!immediately);
  } catch (e) {}
}

// Mount an OpenSeadragon viewer for `work` into elRef, reusing loadOSD + resolveOSDSource.
// Returns { viewerRef, err, ready }. onOsdFail (optional) fires if the OSD *script* won't load
// (so callers can fall back to the plain Zoom overlay); otherwise a source/open failure sets err.
// The viewer is created once and destroyed on unmount. `ready` flips true once world is loaded,
// which is when imageToViewportRectangle math becomes valid (anchors can fly).
function useOSDViewer(work, onOsdFail) {
  const elRef = useRef(null);
  const viewerRef = useRef(null);
  const [err, setErr] = useState(false);
  const [ready, setReady] = useState(false);
  // When a HIRES tile source dies (dead IIIF id, CORS, museum API down — the Great Wave's AIC
  // iiif, found 2026-07-24), fall back to the plain canon image instead of stranding the view
  // with the err strip. The viewer is rebuilt with cors:false (Commons FilePath redirects send
  // no ACAO — the Murillo gotcha). One retry only; a failed fallback errs as before.
  const [fallbackUrl, setFallbackUrl] = useState(null);
  useEffect(() => { setFallbackUrl(null); setErr(false); setReady(false); }, [work]);
  // 2026-12-17: on a failed open OpenSeadragon prints its own raw text ("Unable to open [object
  // Object]: Error loading image at …") over the app's message, and leaves an empty navigator.
  // Once err is set the viewer has nothing to show: destroy it and empty its element, so only the
  // app's "zoom unavailable" line remains.
  useEffect(() => {
    if (!err) return;
    if (viewerRef.current) { try { viewerRef.current.destroy(); } catch (e) {} viewerRef.current = null; }
    if (elRef.current) elRef.current.innerHTML = "";
  }, [err]);
  const osdSrc = useMemo(() => {
    if (fallbackUrl) return { tileSource: { type: "image", url: fallbackUrl }, cors: false, label: work ? work.title.replace(/^TBC — /, "") : "" };
    return resolveOSDSource(work);
  }, [work, fallbackUrl]);
  useEffect(() => {
    let cancelled = false;
    if (!osdSrc) { setErr(true); return; }
    loadOSD().then(() => {
      if (cancelled || !elRef.current || !window.OpenSeadragon) return;
      try {
        const viewer = window.OpenSeadragon({
          element: elRef.current,
          prefixUrl: "vendor/openseadragon/images/",
          tileSources: osdSrc.tileSource,
          showNavigator: true,
          navigatorPosition: "BOTTOM_RIGHT",
          showNavigationControl: false,
          maxZoomPixelRatio: 2,
          gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
          crossOriginPolicy: osdSrc.cors,
          ajaxWithCredentials: false,
        });
        viewer.addHandler("open-failed", () => {
          if (cancelled) return;
          const simple = work && (work.imgZoom || work.img);
          // fall back when a retry would actually differ: a hires source dying drops to the
          // canon image, and a PROXIED canon image dying drops to the direct url (the simple
          // path goes through img.fuad.au now too, so it needs the same escape hatch)
          if (!fallbackUrl && simple && (work.hires || proxied(simple) !== simple)) { setFallbackUrl(simple); return; }
          // last resort: Commons fallback plate for works with no canon img (single-host museum
          // CDNs — MNW Warsaw / NGA Washington). A low-res card beats a blank viewer.
          const fb = !fallbackUrl && work && (window.CANVAS_FALLBACKS || {})[work.id];
          if (fb) { setFallbackUrl(fb[0]); return; }
          setErr(true);
        });
        viewer.addHandler("open", () => { if (!cancelled) setReady(true); });
        viewerRef.current = viewer;
      } catch (e) { if (!cancelled) setErr(true); }
    }).catch(() => {
      if (!cancelled) { if (onOsdFail) onOsdFail(); else setErr(true); }
    });
    return () => {
      cancelled = true;
      if (viewerRef.current) { try { viewerRef.current.destroy(); } catch (e) {} viewerRef.current = null; }
    };
  }, [osdSrc]);
  return { elRef, viewerRef, err, ready, osdSrc };
}

// Site-styled zoom controls — the default OSD chrome (image-sprite + − home fullscreen
// buttons) is disabled in useOSDViewer; these are the only viewer buttons.
function OSDControls({ viewerRef }) {
  const zoom = (f) => { const v = viewerRef.current; if (v) { v.viewport.zoomBy(f); v.viewport.applyConstraints(); } };
  const home = () => { const v = viewerRef.current; if (v) v.viewport.goHome(false); };
  return (
    <div className="cv-osd-ctl">
      <button type="button" onClick={() => zoom(1.5)} title="Zoom in">+</button>
      <button type="button" onClick={() => zoom(1 / 1.5)} title="Zoom out">−</button>
      <button type="button" onClick={home} title="Full view">⌂</button>
    </div>
  );
}

function DeepZoom({ work, onClose, onOsdFail }) {
  const { elRef, viewerRef, err, osdSrc } = useOSDViewer(work, onOsdFail);
  const lazyGen = useLazyGen();   // CANVAS_INSPECT is lazy now — rebuild details when it lands
  // FIX 6b (2026-07-17): prefer the work's own hires detail tour; but when it has none, fall back to
  // the anchored chapters of its study (CANVAS_INSPECT[id].deeper) — {t,x,y,w,h,body} → {t,x,y,w,h,n}
  // so every studied work gets a "walk the details" tour here too (title = chapter t, note = body).
  const details = useMemo(() => {
    const hd = (work.hires && work.hires.details) || [];
    if (hd.length) return hd;
    const insp = (window.CANVAS_INSPECT || {})[work.id];
    const deeper = (insp && insp.deeper) || [];
    return deeper
      .filter(c => typeof c.x === "number" && typeof c.y === "number" && typeof c.w === "number" && typeof c.h === "number")
      .map(c => ({ t: c.t, x: c.x, y: c.y, w: c.w, h: c.h, n: c.body }));
  }, [work, lazyGen]);
  // activeDetail: null = full view; number = index into details
  const [activeDetail, setActiveDetail] = useState(null);

  // Navigate to a detail via OSD viewport, or go home
  const goToDetail = useCallback((idx) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (idx === null) {
      setActiveDetail(null);
      viewer.viewport.goHome(false);
      return;
    }
    const d = details[idx];
    if (!d) return;
    setActiveDetail(idx);
    flyToAnchor(viewer, d, false);
  }, [details]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
      if (!details.length) return;
      if (e.key === "ArrowRight") {
        e.stopPropagation();
        setActiveDetail(prev => {
          const next = prev === null ? 0 : Math.min(prev + 1, details.length - 1);
          // defer so goToDetail sees the viewer
          setTimeout(() => goToDetail(next), 0);
          return next;
        });
      }
      if (e.key === "ArrowLeft") {
        e.stopPropagation();
        setActiveDetail(prev => {
          if (prev === null || prev === 0) { setTimeout(() => goToDetail(null), 0); return null; }
          const next = prev - 1;
          setTimeout(() => goToDetail(next), 0);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [goToDetail, onClose]);

  const activeDet = activeDetail !== null ? details[activeDetail] : null;
  const capLabel = osdSrc && !err ? osdSrc.label : work.title.replace(/^TBC — /, "");

  return (
    <div className="cv-osd">
      <div className="cv-osd-view" ref={elRef} />
      {/* 2026-12-17: with the tiles failed (err) only the app's message and the ✕ stay — no
          controls, no detail chips, no "click a detail below" hint offering what cannot work */}
      {!err && <OSDControls viewerRef={viewerRef} />}
      {err && <div className="cv-osd-err">zoom unavailable — the tile source didn't load</div>}
      <button className="cv-r-close cv-osd-close" onClick={onClose} aria-label="Close">✕</button>

      {/* Annotation tour strip — only when details exist */}
      {details.length > 0 && !err && (
        <div className="cv-osd-tour">
          <button
            className={"cv-osd-chip" + (activeDetail === null ? " cv-osd-chip-home" : "")}
            onClick={() => goToDetail(null)}
            title="Return to full view">
            ⌂ full view
          </button>
          {details.map((d, i) => (
            <button
              key={i}
              className={"cv-osd-chip" + (activeDetail === i ? " cv-osd-chip-on" : "")}
              onClick={() => goToDetail(i)}
              title={d.t}>
              <span className="cv-osd-chip-n">{i + 1}</span>
              <span className="cv-osd-chip-t">{d.t}</span>
            </button>
          ))}
          {details.length > 1 && <span className="cv-osd-tour-hint">← → to step</span>}
        </div>
      )}

      {/* Active detail caption card — bottom-left, replaces plain cap while a detail is active */}
      {activeDet && !err ? (
        <div className="cv-osd-det-cap">
          <span className="cv-osd-det-n">{activeDetail + 1}/{details.length}</span>
          <span className="cv-osd-det-title">{activeDet.t}</span>
          <span className="cv-osd-det-note">{cvProse(activeDet.n, null, work.id + " detail")}</span>
        </div>
      ) : (
        <div className="cv-osd-cap">{capLabel}{details.length && !err ? " · click a detail below to explore" : ""}</div>
      )}
    </div>
  );
}

// ——— Study mode (#/study/<id>): the flagship "tour guide who can talk for minutes, plus prose
// bound to pixels". Full-screen two-pane: LEFT a persistent OSD viewer (reusing useOSDViewer +
// the detail-tour chip strip), RIGHT a scrollable reading pane — the four lenses as sections,
// then the long-form `deeper` study chapters. Any lens/chapter with an {x,y,w,h} anchor gets a
// "⌖ look" button that flies the viewer there; when an anchored section scrolls into view (and
// auto-follow is on) the viewer GENTLY flies there on its own — reading IS the tour.
const SHOW_READER_NOTE = false;   // reader note quote hidden 2026-09-27 (see Reader)
const STUDY_LENS_LABELS = { see: "What you see", about: "What it's about", craft: "Why it sings", context: "The moment" };
const STUDY_LENS_ORDER = ["see", "about", "craft", "context"];

function StudyView({ id, go }) {
  const work = useMemo(() => { const x = WORKS.find(x => x.id === id); return x ? enrich(x) : null; }, [id]);
  const inspect = (window.CANVAS_INSPECT || {})[id] || null;
  const { elRef, viewerRef, err, ready } = useOSDViewer(work, null);
  const [activeDetail, setActiveDetail] = useState(null);
  const [autoFollow, setAutoFollow] = useState(true);
  const autoRef = useRef(true); autoRef.current = autoFollow;
  const paneRef = useRef(null);
  const tourRef = useRef(null);                          // the horizontal chip strip, for scrollLeft math

  // Build the ordered list of reading sections. Each: {key, label, body, anchor?}. Lenses first,
  // then the `deeper` chapters. Only sections with an anchor participate in scroll-follow / look.
  const sections = useMemo(() => {
    if (!inspect) return [];
    const out = [];
    // each section carries its own cross-reference list (see linkRefs at the top of the file);
    // a lens reads from the ENTRY keyed by lens name, a chapter from the stop object itself.
    for (const k of STUDY_LENS_ORDER) {
      if (inspect[k]) out.push({ key: "lens-" + k, label: STUDY_LENS_LABELS[k], body: inspect[k], refs: refsFor(inspect, k, "beside"), anchor: null });
    }
    (inspect.deeper || []).forEach((c, i) => {
      const anchor = (typeof c.x === "number" && typeof c.y === "number" && typeof c.w === "number" && typeof c.h === "number")
        ? { x: c.x, y: c.y, w: c.w, h: c.h } : null;
      out.push({ key: "deep-" + i, label: c.t, body: c.body, refs: refsFor(c, "body", "body"), anchor, chapter: true });
    });
    return out;
  }, [inspect]);
  const firstDeep = sections.findIndex(s => s.chapter);
  // FIX 6a (2026-07-17): the detail TOUR is sourced from the anchored deep chapters (inspect.deeper),
  // NOT from work.hires.details — so every studied work with anchored chapters gets a "walk the
  // details" tour, whether or not it also has a hires detail tour. Each tour stop carries the section
  // key so stepping can highlight + scroll the matching chapter in the pane.
  const tour = useMemo(() => sections.filter(s => s.chapter && s.anchor)
    .map(s => ({ key: s.key, t: s.label, anchor: s.anchor })), [sections]);

  // FIX 4 (2026-07-17): adjustable split (draggable divider) + collapse toggle. `split` is the
  // viewer's flex-basis as a 0..1 fraction of the row width, persisted in localStorage; `collapsed`
  // hides the prose pane entirely (viewer full-bleed, a floating restore button appears). The divider
  // is inert on the stacked mobile layout (a media query hides it; drag handlers no-op there).
  const SPLIT_MIN = 0.4, SPLIT_MAX = 0.72;              // viewer never below ~40%
  const [split, setSplit] = useState(() => {
    const v = parseFloat(localStorage.getItem("canvas-study-split"));
    return (isFinite(v) && v >= SPLIT_MIN && v <= SPLIT_MAX) ? v : 0.57;
  });
  const [collapsed, setCollapsed] = useState(false);
  const splitRef = useRef(null);                        // the flex row element, for width math
  const dragSplit = useRef(false);
  const onSplitDown = useCallback((e) => {
    if (!splitRef.current) return;
    dragSplit.current = true;
    e.preventDefault();
    // on the stacked mobile layout the row is a COLUMN, so the divider resizes the viewer's
    // HEIGHT (drag up/down) instead of its width (Fuad 2026-07-19).
    const move = (cx, cy) => {
      const el = splitRef.current, r = el.getBoundingClientRect();
      const vertical = getComputedStyle(el).flexDirection === "column";
      const f = vertical ? (r.height > 0 ? (cy - r.top) / r.height : null) : (r.width > 0 ? (cx - r.left) / r.width : null);
      if (f == null) return;
      setSplit(Math.max(SPLIT_MIN, Math.min(SPLIT_MAX, f)));
    };
    const mm = (ev) => { if (dragSplit.current) move(ev.clientX, ev.clientY); };
    const tm = (ev) => { if (dragSplit.current && ev.touches[0]) { move(ev.touches[0].clientX, ev.touches[0].clientY); ev.preventDefault(); } };
    const up = () => {
      dragSplit.current = false;
      // (persist happens in the [split] effect below — writing here captured the STALE
      // start-of-drag value in this closure, audit 2026-07-18)
      window.removeEventListener("pointermove", mm); window.removeEventListener("pointerup", up);
      window.removeEventListener("touchmove", tm); window.removeEventListener("touchend", up);
    };
    window.addEventListener("pointermove", mm); window.addEventListener("pointerup", up);
    window.addEventListener("touchmove", tm, { passive: false }); window.addEventListener("touchend", up);
  }, [split]);
  // persist whenever split settles (covers keyboard/programmatic changes too)
  useEffect(() => { try { localStorage.setItem("canvas-study-split", String(split)); } catch (e) {} }, [split]);

  const flyTo = useCallback((anchor, immediately) => {
    const viewer = viewerRef.current;
    if (!viewer || !anchor) return;
    flyToAnchor(viewer, anchor, immediately);
  }, []);
  const goHome = useCallback(() => {
    setActiveDetail(null);
    const viewer = viewerRef.current;
    if (viewer) { try { viewer.viewport.goHome(false); } catch (e) {} }
  }, []);
  // Step the tour to stop `idx` (into `tour`): fly the viewer to its anchor AND highlight + scroll
  // the matching chapter in the prose pane. The IntersectionObserver auto-follow is temporarily
  // ignored during a programmatic scroll so it doesn't fight the fly we just issued.
  const suppressFollow = useRef(false);
  const goToDetail = useCallback((idx) => {
    if (idx === null) { goHome(); return; }
    const stop = tour[idx]; if (!stop) return;
    setActiveDetail(idx);
    flyTo(stop.anchor, false);
    if (paneRef.current) {
      const el = paneRef.current.querySelector(`[data-skey="${stop.key}"]`);
      if (el) { suppressFollow.current = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => { suppressFollow.current = false; }, 650); }
    }
  }, [tour, flyTo, goHome]);
  const stepTour = useCallback((dir) => {
    setActiveDetail(prev => {
      let next;
      if (dir > 0) next = prev === null ? 0 : Math.min(prev + 1, tour.length - 1);
      else { if (prev === null || prev === 0) { setTimeout(() => goToDetail(null), 0); return null; } next = prev - 1; }
      setTimeout(() => goToDetail(next), 0);
      return next;
    });
  }, [tour, goToDetail]);

  // ESC leaves study; ← → step the detail tour (when there is one).
  useEffect(() => {
    const onKey = (e) => {
      // 2026-12-17: cvCloseOverlay (see cvTrackHistory) instead of the cvDidNavigate flag
      if (e.key === "Escape") { e.stopPropagation(); cvCloseOverlay(); return; }
      if (!tour.length) return;
      if (e.key === "ArrowRight") { e.stopPropagation(); stepTour(1); }
      else if (e.key === "ArrowLeft") { e.stopPropagation(); stepTour(-1); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [tour, stepTour]);

  // Bad/unknown artwork id: leave study (done in an effect so render stays side-effect-free).
  // (2026-12-17: a dead study link is replaced by the Wall — not Back, which could land anywhere)
  useEffect(() => { if (!work) cvReplaceWithWall(); }, [work]);

  // Scroll-follow: observe EVERY section's heading (lenses too). The most-visible heading drives
  // the tour UI — the chip strip, the "1 / N" arrows label and the chapter highlight all track the
  // reading position (Fuad 2026-07-24: "the ui elements would respond… scroll through 1 2 3
  // dynamically as well, not just zoom") — and, when auto-follow is on, also flies the viewer.
  // Scrolling back up into the lens sections clears the chip without touching the zoom.
  // Only (re)wired once the viewer is ready and sections exist.
  // POSITIONAL scroll-spy (rewritten 2026-08-13 — Fuad: the old one fired "as only barely
  // seeing the element", failed going upwards, and jumped stops). The IntersectionObserver it
  // replaced had three faults: (1) it observed HEADINGS, which are ~30px tall, so a 0.6 ratio
  // was satisfied by ~18px peeking past the bottom edge — hence the hair-trigger on the way
  // down; (2) an IO callback receives only the entries whose threshold JUST changed, not every
  // observed element, so "most visible among entries" compared an incomplete set — scrolling up
  // often delivered no entry at >=0.6 and the `if (!best) return` swallowed the update
  // entirely; (3) picking the highest ratio among whatever happened to fire let the active stop
  // jump non-adjacently. Measuring position against a line in the pane fixes all three: it is
  // symmetric up and down, always considers every section, and can only ever move to the
  // section you are actually reading.
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane || !sections.length) return;
    const byKey = {};
    for (const s of sections) if (s.anchor) byKey[s.key] = s.anchor;
    const tourIdx = {};
    tour.forEach((t, i) => { tourIdx[t.key] = i; });

    let raf = 0, lastKey = null;
    const pick = () => {
      raf = 0;
      if (suppressFollow.current) return;
      const box = pane.getBoundingClientRect();
      // the trigger line sits at 40% of the pane height — a heading becomes "current" only once
      // it has travelled up to near the middle of the reading pane, not when it first appears.
      const line = box.top + box.height * 0.4;
      let key = null;
      for (const s of sections) {
        const el = pane.querySelector(`[data-skey="${s.key}"]`);
        if (!el) continue;
        // the LAST heading at or above the line is the section being read; if none has reached
        // it yet (top of the pane) fall back to the first section.
        if (el.getBoundingClientRect().top <= line) key = s.key; else break;
      }
      if (key === null) key = sections[0].key;
      // BOTTOM CLAMP (Fuad 2026-08-13): the final section's heading can never reach the 40%
      // line — there is not enough content beneath it to scroll that far — so the last stop
      // would otherwise be unreachable by scrolling. At the end of the pane, it IS the one
      // being read.
      if (pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 24) key = sections[sections.length - 1].key;
      if (key === lastKey) return;
      lastKey = key;
      setActiveDetail(key in tourIdx ? tourIdx[key] : null);
      if (autoRef.current && ready && byKey[key]) flyTo(byKey[key], false);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(pick); };
    pane.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    pick();   // set the initial state without waiting for a scroll
    return () => {
      pane.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ready, sections, tour, flyTo]);

  // Slide the active chip into view WITHIN the horizontal strip whenever activeDetail changes —
  // whether the scroll-spy set it or a tap did (Fuad 2026-07-25: the deep-read buttons highlight on
  // scroll but the strip never moved, so late chips stayed off-screen). scrollLeft math only, NOT
  // scrollIntoView (which would also scroll the pane / page ancestors and fight the prose scroll).
  useEffect(() => {
    const strip = tourRef.current; if (!strip || activeDetail === null) return;
    // chips index: [0] is the "⌂ full view" chip, so tour[i] lives at child i+1
    const chip = strip.children[activeDetail + 1]; if (!chip) return;
    const pad = 24;   // keep a little of the neighbour chip visible on either side
    const left = chip.offsetLeft - pad;
    const right = chip.offsetLeft + chip.offsetWidth + pad;
    let target = strip.scrollLeft;
    if (left < strip.scrollLeft) target = left;                                   // chip is off the left edge
    else if (right > strip.scrollLeft + strip.clientWidth) target = right - strip.clientWidth;  // off the right
    if (target !== strip.scrollLeft) strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [activeDetail]);

  if (!work) return null;
  const a = work.artistData || {};
  const life = a.born ? `${a.born}–${a.died || ""}` : null;

  const activeKey = activeDetail !== null && tour[activeDetail] ? tour[activeDetail].key : null;
  return (
    <div className={"cv-study" + (collapsed ? " cv-study-collapsed" : "")} ref={splitRef}>
      <div className="cv-study-viewer" style={{ flexBasis: collapsed ? "100%" : (split * 100) + "%" }}>
        <div className="cv-osd-view" ref={elRef} />
        {/* 2026-12-17: when the tiles fail, nothing that offers what cannot work stays on screen —
            no zoom controls, no tour strip, no ⌖ look, no auto-follow (useOSDViewer also clears
            the viewer's own raw error text and navigator) */}
        {!err && <OSDControls viewerRef={viewerRef} />}
        {err && <div className="cv-osd-err">zoom unavailable — the tile source didn't load
          {" · "}<a href={"#/work/" + id} style={{ color: "inherit", textDecoration: "underline" }}>open in reader →</a></div>}
        {/* FIX 6a: the detail tour over the viewer — prev/next arrows step through the anchored
            chapters (fly + highlight/scroll the chapter), plus a chip strip. Sourced from `tour`
            (inspect.deeper anchors), so it appears for every studied work with anchored chapters. */}
        {tour.length > 0 && !err && (
          <React.Fragment>
            <div className="cv-study-tourarrows">
              <button className="cv-study-arrow" onClick={() => stepTour(-1)} disabled={activeDetail === null}
                title="Previous detail (←)" aria-label="Previous detail">‹</button>
              <span className="cv-study-arrow-lbl">{activeDetail === null ? "walk the details" : `${activeDetail + 1} / ${tour.length}`}</span>
              <button className="cv-study-arrow" onClick={() => stepTour(1)} disabled={activeDetail === tour.length - 1}
                title="Next detail (→)" aria-label="Next detail">›</button>
            </div>
            <div className="cv-osd-tour cv-study-tour" ref={tourRef}>
              <button className={"cv-osd-chip" + (activeDetail === null ? " cv-osd-chip-home" : "")}
                onClick={goHome} title="Return to full view">⌂ full view</button>
              {tour.map((d, i) => (
                <button key={d.key} className={"cv-osd-chip" + (activeDetail === i ? " cv-osd-chip-on" : "")}
                  onClick={() => goToDetail(i)} title={d.t}>
                  <span className="cv-osd-chip-n">{i + 1}</span>
                  <span className="cv-osd-chip-t">{d.t}</span>
                </button>
              ))}
            </div>
          </React.Fragment>
        )}
        {/* when the prose pane is collapsed, a small floating button brings it back */}
        {collapsed && (
          <button className="cv-study-restore" onClick={() => setCollapsed(false)} title="Show the study pane">☰ study</button>
        )}
        {/* exit study — always reachable from the viewer's top-right. The pane's own ✕ close is
            hidden when collapsed and below the fold on a phone, so this is the dependable way out
            (Fuad 2026-07-18). Hidden only on desktop-expanded where the pane ✕ is already visible. */}
        <button className="cv-study-exit" onClick={cvCloseOverlay} title="Leave the study (Esc)" aria-label="Close study">✕</button>
      </div>
      {/* draggable divider (inert on the stacked mobile layout via CSS) */}
      {!collapsed && (
        <div className="cv-study-divider" onPointerDown={onSplitDown} onTouchStart={onSplitDown}
          role="separator" aria-orientation="vertical" title="Drag to resize">
          <span className="cv-study-divider-grip" />
        </div>
      )}
      {!collapsed && (
      <div className="cv-study-pane" ref={paneRef}>
        <div className="cv-study-panehead">
          <button className="cv-study-back" onClick={cvCloseOverlay} title="Leave the study (Esc)" aria-label="Close">✕ close</button>
          <button className="cv-study-collapse" onClick={() => setCollapsed(true)} title="Hide the study pane (full-bleed viewer)">⤢ hide pane</button>
          {!err && <label className="cv-study-follow" title="Let the viewer follow your reading">
            <input type="checkbox" checked={autoFollow} onChange={e => setAutoFollow(e.target.checked)} />
            auto-follow
          </label>}
        </div>
        <div className="cv-study-body">
          <h1 className="cv-study-title">{work.title.replace(/^TBC — /, "")}</h1>
          <div className="cv-study-meta">
            <b onClick={() => go("artist", work.artistId)} style={{ cursor: "pointer" }}
              role="button" tabIndex={0} title="artist page"
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go("artist", work.artistId); } }}>{work.artist.replace(/\s*\(.*\)$/, "")}</b>
            {life ? ` · ${life}` : ""}{work.year ? ` · ${work.year}` : ""}
          </div>
          {!inspect && <p className="cv-study-empty">No study written for this work yet.</p>}
          {sections.map((s, i) => (
            <React.Fragment key={s.key}>
              {s.chapter && i === firstDeep && (
                <div className="cv-study-chaprule"><span>The study</span></div>
              )}
              <section className={"cv-study-sec" + (s.chapter ? " cv-study-chapter" : "") + (s.key === activeKey ? " cv-study-sec-on" : "")}>
                <h2 className="cv-study-sec-h" data-skey={s.key}>
                  <span>{s.label}</span>
                  {s.anchor && !err && (
                    <button className="cv-study-look" onClick={() => flyTo(s.anchor, false)}
                      title="Fly the viewer to this detail">⌖ look</button>
                  )}
                </h2>
                {/* cvProse (2026-12-17): *emphasis* and blank-line paragraphs rendered, data untouched */}
                <p className="cv-study-sec-txt">{cvProse(s.body, s.refs, id + " " + s.key)}</p>
              </section>
            </React.Fragment>
          ))}
          {/* beside = the outward closing paragraph. REQUIRED as of Fuad 2026-08-25 (it was optional per entry when piloted 2026-08-24). The guard is for entries written before the campaign, which have none yet — it is not a licence to omit one. */}
          {inspect && inspect.beside && (
            <React.Fragment>
              <div className="cv-study-chaprule"><span>beside</span></div>
              <p className="cv-study-sec-txt">{cvProse(inspect.beside, refsFor(inspect, "beside", "beside"), id + " beside")}</p>
            </React.Fragment>
          )}
          <div className="cv-study-foot">
            <button className="cv-study-home" onClick={goHome}>⌂ full view</button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

function Reader({ id, go }) {
  const w = useMemo(() => { const x = WORKS.find(x => x.id === id); return x ? enrich(x) : null; }, [id]);
  const [zoom, setZoom] = useState(false);       // plain Zoom overlay (fallback when OSD fails)
  const [deep, setDeep] = useState(false);       // DeepZoom (OSD) overlay
  const [tier, setTier] = useState("about");
  const [inspOpen, setInspOpen] = useState(false);
  // "More like this": null = not asked, "loading", "none" (no tour to compare by), or the works
  const [near, setNear] = useState(null);
  useEffect(() => { setNear(null); }, [id]);
  const askNear = () => {
    if (near && near !== "none") return;
    setNear("loading");
    const forId = id;
    ensureHuntNear().then(() => {
      const hits = huntNear(forId);
      const list = hits ? hits.map(h => WORK_BY_ID[h.id]).filter(Boolean).map(enrich) : null;
      setNear(cur => cur === "loading" ? (list && list.length ? list : "none") : cur);
    }).catch(() => setNear("none"));
  };
  // close returns to exactly the page it was opened from — see cvCloseOverlay (2026-12-17: it used
  // to depend on the cvDidNavigate flag, which plain card links never set)
  const close = cvCloseOverlay;
  const panelRef = useRef(null);
  const [heroFail, setHeroFail] = useState(false);   // the hero's image failed to load
  // FOCUS (2026-12-17): focus never entered the reader and Tab walked the cards behind it. Now the
  // panel is a modal dialog: the element that opened it is remembered, focus moves into the panel
  // on open, Tab cycles inside it, and on close focus goes back to the opener (not when another
  // overlay — the study, a second work — takes over; the opener is kept for that one's close).
  useEffect(() => {
    const a = document.activeElement;
    if (a && a !== document.body && !a.closest(".cv-reader, .cv-study, .cv-osd, .cv-zoom")) cvReaderOpener = a;
    return () => {
      const o = cvReaderOpener;
      setTimeout(() => {
        if (/^#\/(work|study)\//.test(location.hash)) return;
        if (o && o.isConnected) { try { o.focus({ preventScroll: true }); } catch (e) {} }
        cvReaderOpener = null;
      }, 0);
    };
  }, []);
  // SCROLL (2026-12-17): the panel element is reused, so a second work opened from inside the first
  // kept the first one's scroll (it opened 367px down). A new work opens at its top, focused.
  useEffect(() => {
    setZoom(false); setDeep(false); setTier("about"); setInspOpen(false); setHeroFail(false);
    const p = panelRef.current;
    if (p) { p.scrollTop = 0; try { p.focus({ preventScroll: true }); } catch (e) {} }
  }, [id]);
  useEffect(() => {
    const on = (e) => {
      if (e.key === "Escape" && !zoom && !deep) close();
      // Tab stays inside the panel while it is open (the zoom overlays keep their own keys)
      if (e.key === "Tab" && !zoom && !deep && panelRef.current) {
        const r = panelRef.current;
        const f = [...r.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')]
          .filter(el => el.getClientRects().length > 0);
        const act = document.activeElement;
        if (!f.length) { e.preventDefault(); r.focus(); return; }
        const first = f[0], last = f[f.length - 1];
        if (!r.contains(act)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
        else if (!e.shiftKey && act === last) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && (act === first || act === r)) { e.preventDefault(); last.focus(); }
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [zoom, deep]);
  // movement labels for this work's artist (art_data.artists[].movementQids -> art_data.movements).
  // Declared ABOVE the early return: hooks must run on every render (the first attempt sat below
  // it, in the wrong component, and took the reader down entirely).
  const styleTags = useMemo(() => {
    const ad = (w && AD.artists && AD.artists[w.artistId]) || null;
    const qids = (ad && ad.movementQids) || [];
    const seen = new Set();
    return qids.map(q => AD.movements && AD.movements[q]).filter(l => l && !seen.has(l) && seen.add(l)).slice(0, 2);
  }, [w]);
  if (!w) return null;
  const a = w.artistData;
  const life = a.born ? `${a.born}–${a.died || ""}` : null;
  const pal = (window.CANVAS_PALETTE || {})[id];
  // HOME (Fuad 2026-11-24: "we should include the home museums for any ingested artworks"). Where
  // the object lives when it is not on the wall in front of him: the canon `home` (the lender an
  // exhibition list names, via art_holders.js) or, failing that, Wikidata's P195 collection. Shown
  // only when it adds something — never when he saw it AT home (a TNM print at the TNM, a Tate
  // work at Tate Britain: same institution, so "Tate" is a name-prefix of the venue in that city).
  // For a SEEN work, P195 is not trusted: met in a museum's own rooms, a different P195 is usually a
  // past owner (Cache-cache "at" the Bellagio casino); met in a show, a print's qid is often another
  // museum's impression of the same design (Sumida's own Hokusai sheets resolving to the Met's). So a
  // seen work shows Home only when the canon states it (`home`, from the ingest's lender list).
  const homeAt = w.home === "private" ? { name: "a private collection" } : homeOf(w);
  const homeTrusted = !!w.home || !w.venues.length;
  const homeShown = homeAt && homeTrusted && !w.venues.some(v => (homeAt.museumId && v.id === homeAt.museumId) ||
    (homeAt.city && v.city === homeAt.city && v.name.startsWith(homeAt.name)));
  const read = (window.CANVAS_ART_ABOUT || {})[id];
  const inspect = (window.CANVAS_INSPECT || {})[id] || null;
  // FIX 6b: a deep-zoom detail tour is available if the work has hires details OR its study has at
  // least one anchored chapter (DeepZoom builds the tour from inspect.deeper in that case).
  const hasDetailTour = !!((w.hires && w.hires.details && w.hires.details.length) ||
    (inspect && (inspect.deeper || []).some(c => typeof c.x === "number" && typeof c.y === "number" && typeof c.w === "number" && typeof c.h === "number")));

  // Does this work have a usable OSD source? (IIIF, hires.img, or fallback imgZoom/img)
  const hasDeepZoom = !!resolveOSDSource(w);
  // Clicking the hero image opens DeepZoom when available; falls back to plain Zoom only if
  // OSD script failed to load (osdFailed flag) and we have a imgZoom/img to show.
  const openZoom = () => {
    if (hasDeepZoom && !osdFailed) { setDeep(true); return; }
    // OSD unavailable — fall back to plain overlay if we have a zoom-worthy URL
    const fallbackSrc = w.imgZoom || w.img;
    if (fallbackSrc) setZoom(true);
  };
  // Called by DeepZoom when the OSD script itself fails to load; switches to plain overlay.
  const handleOsdFail = () => {
    setDeep(false);
    const fallbackSrc = w.imgZoom || w.img;
    if (fallbackSrc) setZoom(true);
  };

  return (
    <React.Fragment>
      <div className="cv-reader-bg" onClick={close} />
      <div className="cv-reader" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="cv-r-title" tabIndex={-1}>
        <button className="cv-r-close" onClick={close} aria-label="Close">✕</button>
        {/* NO IMAGE / A FAILED IMAGE (2026-12-17): a work with no image opened with no hero and no
            word why (the wall card says why), and a hero that failed to load was an empty box. Both
            now say so in one honest line. */}
        {(!w.img || heroFail) && (
          <div className="cv-r-noimg">{!w.img
            ? (() => { const y = noImageWhy(w); return y[0].toUpperCase() + y.slice(1) + "."; })()   /* one rule with the wall card */
            : "The image didn't load — its host may be down; try again later."}</div>
        )}
        {/* FIX 5 (2026-07-17): when this work has a study (CANVAS_INSPECT entry), the hero opens Study
            mode instead of the bare DeepZoom overlay; works without a study keep the plain zoom. */}
        {w.img && !heroFail && <img className="hero" onError={() => setHeroFail(true)} src={w.img} alt={w.title + ", " + w.artist + (w.year ? ", " + w.year : "")}
          title={inspect ? "click to open the study" : "click to zoom"}
          style={{ cursor: inspect ? "pointer" : "zoom-in" }}
          role="button" tabIndex={0} aria-label={(inspect ? "open the study of " : "zoom into ") + w.title}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (inspect ? () => go("study", w.id) : openZoom)(); } }}
          onClick={inspect ? () => go("study", w.id) : openZoom} />}
        <div className="cv-r-body">
          <h1 className="cv-r-title" id="cv-r-title">{w.title.replace(/^TBC — /, "")}</h1>
          <div className="cv-r-meta"><b style={{ cursor: "pointer" }} title="artist page" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go("artist", w.artistId); } }} onClick={() => go("artist", w.artistId)}>{w.artist.replace(/\s*\(.*\)$/, "")}</b>{life ? ` · ${life}` : ""}{w.year ? ` · ${w.year}` : ""}{a.desc ? ` · ${a.desc}` : ""}</div>
          <div className="cv-chips">
            <ConfChip conf={w.seenConfidence} />
            {/* STYLE TAGS (Fuad 2026-08-13). Sourced from the artist's movementQids resolved
                through art_data.movements — real data already in the overlay, not guessed per
                work.
                Clicking one FILTERS THE WALL by that movement (Fuad 2026-08-24: "clicking a
                style such as impressionism shouldn't take to the artist's page but filter by
                impressionism"). It used to open the artist page, which answered a question
                nobody asked of a style chip — the artist's name is right above it and already
                links there. This matches the identical chip on the artist page, which has
                always routed to the wall. */}
            {styleTags.map(t => (
              <span key={t} className="cv-chip cv-chip-style" title={`see every work on the wall in ${t}`}
                role="button" tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go("wall", movSlug(t)); } }}
                onClick={() => go("wall", movSlug(t))}>{t}</span>
            ))}
            {w.floored && <span className="cv-chip" data-k="floored">★ peaked</span>}
            {!w.floored && w.favorite && <span className="cv-chip" data-k="floored">★ favorite</span>}
            {isLoved(w) && <span className="cv-chip" data-k="floored">♥ loved</span>}
            {isLiked(w) && <span className="cv-chip" data-k="floored"><ThumbIcon /> liked</span>}
            {w.wish && <span className="cv-chip">pilgrimage — not yet seen</span>}
            {w.via === "exhibition" && <span className="cv-chip">temporary exhibition</span>}
            {/* the full study is the flagship — promoted up here (Fuad: at the bottom it hides) */}
            {inspect && <button type="button" className="cv-chip cv-chip-study" onClick={() => go("study", w.id)}>Open the full study →</button>}
          </div>
          {/* 2026-12-17: 241 reads have no `deep` text, and their Interpretation tab opened an empty
              box with a byline. The tabs show only when both texts exist; a read with one text
              shows that one, and a read with neither draws no box. Prose goes through cvProse
              (*emphasis*, blank-line paragraphs). */}
          {read && (read.about || read.deep) && (() => {
            const both = !!(read.about && read.deep);
            const t = (tier === "deep" && read.deep) || !read.about ? "deep" : "about";
            return (
            <div className="cv-r-read">
              <div className="cv-r-read-head">
                <span className="lbl">The read</span>
                {both && <div className="cv-r-tiers">
                  <button data-on={t === "about"} onClick={() => setTier("about")}>Info</button>
                  <button data-on={t === "deep"} onClick={() => setTier("deep")}>Interpretation</button>
                </div>}
              </div>
              {/* full long-form studies live in Study mode (#/study/<id>), not as a flat tier here */}
              <div className="cv-r-read-txt">{cvProse(t === "deep" ? read.deep : read.about,
                refsFor(read, t, "about"), id + " read." + t)}</div>
              <div className="cv-r-read-by">via {(t === "deep" && read.deepBy) ? read.deepBy : (read.by || "Fable")}</div>
            </div>
            );
          })()}
          {/* WHERE I SAW IT + PALETTE SHARE A ROW (Fuad 2026-08-24: "Where I saw it line should
              live in the same row as the palette but as the first object"). Both are one-line
              facts about the object rather than reading, so they belong together and out of the
              way of the read above them. Palette leads, venue second (Fuad 2026-08-24). */}
          {(w.venues.length > 0 || pal || homeShown) && (
            <div className="cv-r-metarow">
              {pal && (
                <div className="cv-r-sec"><span className="lbl">Palette</span>
                  <span className="cv-pal">{pal.map(c => <i key={c} style={{ background: c }} title={c} />)}</span>
                </div>
              )}
              {(w.venues.length > 0 || homeShown) && (
                <div className="cv-r-sec">
                  {w.venues.length > 0 && (
                    <React.Fragment>
                      <span className="lbl">Where I saw it{w.venues.length > 1 ? " — an impression at each" : ""}</span>
                      {w.venues.map((v, vi) => (
                        <React.Fragment key={v.id}>
                          {vi > 0 ? " · " : ""}
                          <a className="cv-r-venue" href={"#/museum/" + v.id} onClick={(e) => { e.preventDefault(); go("museum", v.id); }}>{v.name.replace(/\s*\(.*\)$/, "")}, {v.city}</a>
                        </React.Fragment>
                      ))}
                      {w.exhibition ? ` — ${w.exhibition}` : ""}
                    </React.Fragment>
                  )}
                  {homeShown && (
                    <div className="cv-r-home" title="the collection that owns this object — where it lives, not a promise it is on the wall">
                      <span className="lbl">Home</span>
                      {homeAt.museumId && MUS_BY_ID[homeAt.museumId]
                        ? <a className="cv-r-venue" href={"#/museum/" + homeAt.museumId} onClick={(e) => { e.preventDefault(); go("museum", homeAt.museumId); }}>{homeAt.name.replace(/\s*\(.*\)$/, "")}, {homeAt.city}</a>
                        : <span>{homeAt.name}{homeAt.city ? ", " + homeAt.city : ""}</span>}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {/* Reader note quote HIDDEN (Fuad 2026-09-27: "hide in readers the quotes for now as they
              don't carry anything"). Notes stay in artworks.js; flip SHOW_READER_NOTE to restore. */}
          {SHOW_READER_NOTE && w.note && <div className="cv-r-note">{w.note}</div>}
          {/* The four-lens inspection panel (see / about / craft / context) was removed
              2026-08-24: "let's remove the inspection - a close reading by (...) element as it
              already lives as part of the tours". It duplicated the study tour's own four
              sections verbatim. The study is still one click away — the "Open the full study"
              chip sits with the grade chips at the top of the reader, and deep zoom has its own
              entry in the links row below. */}
          <div className="cv-r-links">
            {/* offered where there is a tour or a read to compare by; the vectors load on the click.
                First in the row (Fuad 2026-12-17: "at the far left") */}
            {(read || (window.CANVAS_INSPECT || {})[w.id]) && near !== "none" && !Array.isArray(near) &&
              <button type="button" className="cv-r-deep" onClick={askNear} disabled={near === "loading"}>{near === "loading" ? "≈ looking…" : "≈ More like this"}</button>}
            {hasDeepZoom && <button type="button" className="cv-r-deep" onClick={() => setDeep(true)}>⤢ Deep zoom</button>}
            {/* pseudo-qid works (met-, nga-, bm- …) have no Wikidata item — the link would 404 */}
            {w.qid && /^Q\d+$/.test(w.qid) && <a href={`https://www.wikidata.org/wiki/${w.qid}`} target="_blank" rel="noopener noreferrer">Wikidata ↗</a>}
            {/* say what the file ACTUALLY is. "Full resolution" was a promise the data could not
                keep for 844 works — Commons returns the original when asked for a bigger width,
                so the link opened a 363px Monet under a label implying otherwise.
                Ultra-HQ (Fuad 2026-08-22): giga-scan works carry the untouched original in
                hires.orig — that gets its own explicit footer link (the viewers stay on the
                6000px plate; see the ULTRA-HQ policy note above FullRes history). */}
            {w.hires && w.hires.orig ? (
              <React.Fragment>
                <a href={w.hires.orig} target="_blank" rel="noopener noreferrer"
                  title={`The untouched original scan — ${w.hires.w}×${w.hires.h}px, a very large download; browsers display giant scans downsampled`}>
                  {`Ultra HQ ↗ ${w.hires.w}×${w.hires.h}`}
                </a>
                {/* ?download flips Wikimedia to Content-Disposition: attachment (verified
                    2026-08-22) — saves the file instead of rendering it downsampled in a tab */}
                <a href={w.hires.orig + "?download"} title="Save the original file instead of opening it">⭳ save</a>
              </React.Fragment>
            ) : w.hires && w.hires.iiif && w.hires.w ? (
              /* IIIF works (Fuad 2026-08-24: "list the resolution in-line with how we've
                 marked other artworks"). These carry no `orig` — the master lives behind the
                 tile server — so they fell through to the Commons branch and advertised
                 either nothing or the dimensions of a thumbnail-grade Commons file. The real
                 number is the holder's master, which art_hires already records; the link asks
                 the tile server for it at full size. `full`, when present, overrides that guess:
                 `full/full` is an IIIF 2 spelling and is INVALID on IIIF 3 (National Gallery
                 London, 2026-08-25), where the size keyword is `max`. */
              <React.Fragment>
                {/* `flat` = the MEASURED ceiling of a single flat render, where the holder's
                    server clamps it below the master (National Gallery London: maxWidth/maxHeight
                    800, enforced with a 200). Without this the link read "Ultra HQ ↗ 28641×23726"
                    and delivered an 800px jpeg — the master on that host exists only tile by tile,
                    which the Deep zoom button already offers. Records with no `flat` are unchanged. */}
                <a href={w.hires.full || w.hires.iiif.replace(/\/info\.json$/, "/full/full/0/default.jpg")}
                  target="_blank" rel="noopener noreferrer"
                  title={w.hires.flat
                    ? `The largest single file this holder will serve — ${w.hires.flat[0]}×${w.hires.flat[1]}px. Its server clamps every flat render; the ${w.hires.w}×${w.hires.h} master is reachable only tile by tile, in the deep zoom.`
                    : `The holder's master scan — ${w.hires.w}×${w.hires.h}px, a very large download; browsers display giant scans downsampled`}>
                  {w.hires.flat
                    ? `Single file ↗ ${w.hires.flat[0]}×${w.hires.flat[1]}`
                    : `Ultra HQ ↗ ${w.hires.w}×${w.hires.h}`}
                </a>
                {/* the clamped file is not the stated resolution of the work (Fuad 2026-09-10) — the
                    master's size is printed beside it, since that is what the deep zoom serves */}
                {w.hires.flat && w.hires.iiif &&
                  <span className="cv-r-master" title="the holder's master, served tile by tile in the deep zoom">master {w.hires.w}×{w.hires.h}</span>}
                {!w.hires.flat &&
                  <a href={w.hires.img} title="A 3000px render, if the master is too large to open">⭳ 3000px</a>}
              </React.Fragment>
            ) : w.imgZoom && (
              <a href={w.imgZoom} target="_blank" rel="noopener noreferrer"
                title={w.px ? `Commons source is ${w.px[0]}×${w.px[1]}px` : undefined}>
                {w.px ? `Source image ↗ ${w.px[0]}×${w.px[1]}` : "Full resolution ↗"}
              </a>
            )}
            {/* cite the museum that serves the IIIF tiles (Fuad 2026-08-23). The zoom on
                these works is the holder's own scan, so the holder's object page is the
                citation — and the place to read the catalogue entry we deliberately keep
                out of the reads. hires.page is set at ingest and backfilled for older
                entries from the NGA opendata uuid→objectid map. */}
            {w.hires && w.hires.page && (
              <a href={w.hires.page} target="_blank" rel="noopener noreferrer"
                title="The holder's own catalogue entry — the source of this work's deep-zoom tiles">
                {HIRES_SOURCE_LABEL[w.hires.src] || "Museum page"} ↗
              </a>
            )}
            {a.qid && <a href={`https://www.wikidata.org/wiki/${a.qid}`} target="_blank" rel="noopener noreferrer">{w.artist.split(" ").pop()} on Wikidata ↗</a>}
          </div>
          {Array.isArray(near) && (
            <div className="cv-r-near">
              <div className="cv-a-secl">More like this — the works whose tours read closest to this one's</div>
              <PilReel works={near} go={go} />
            </div>
          )}
          {near === "none" && <div className="cv-r-near cv-r-near-none">Nothing to compare this one by yet — it has no tour of its own.</div>}
        </div>
      </div>
      {zoom && (w.imgZoom || w.img) && <Zoom src={w.imgZoom || w.img} alt={w.title + ", " + w.artist + (w.year ? ", " + w.year : "")} onClose={() => setZoom(false)} />}
      {deep && <DeepZoom work={w} onClose={() => setDeep(false)} onOsdFail={handleOsdFail} />}
    </React.Fragment>
  );
}

// ——— Museums index (#/museums): a country-grouped card gallery of every venue walked.
// Sections order by total works met (desc). Within a country, venues split three ways:
//   met  — the owner met canon works here (cards ordered by met desc, floored as tiebreak)
//   quiet — no met works, but a read/highlights/deck give it a reason to exist (muted cards)
//   rest — neither; folded into a "…and N more venues" row.
// A card reads: facade thumb (CANVAS_MUSEUM_DATA.img) or a cv-text variant, name, city,
// met + ★ floored counts and a ✦ marker when a read exists.
// Whole card → #/museum/<id>. Fallback country name for codes outside COUNTRY.
function countryName(cc) {
  if (COUNTRY[cc]) return COUNTRY[cc];
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of((cc || "").toUpperCase()) || (cc || "").toUpperCase(); }
  catch (e) { return (cc || "").toUpperCase(); }
}

// ——— WHAT "MET" MEANS (2026-12-17). Fuad's ruling: "met" is an artwork I've seen in person at a
// museum — seenConfidence sure or probably, which is exactly !isUnseen(w), the rule Portrait and the
// Map already follow. Museum pages, the museum index's "N met", its country tallies and the artist
// pages' "met at …" used to count every work whose seenAt named the venue, wish-list and unsure rows
// included (452 works on 32 museums; met-nyc's "98 met" held 50 of them). They all read these now.
// An unsure sighting still has one home on the museum page (its own "Unsure" group); a wish-list
// work whose seenAt is where it hangs appears once, under the reasons to return.
const seenHere = (w, mid) => (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt]).includes(mid);
const metHere = (w, mid) => !isUnseen(w) && seenHere(w, mid);
const metVenueIds = (w) => isUnseen(w) ? [] : seenAtIds(w);

// ——— HIGHLIGHT LABELS AT RENDER TIME (2026-12-17). museum_highlights.js / art_data.js notable rows
// carry Wikidata's blank-node address as the "artist" on 152 highlights
// ("http://www.wikidata.org/.well-known/genid/…") and a bare Q-number as the title on 29. Neither is
// a name: an address is no artist (shown as none), a Q-number is no title ("Untitled" — nothing is
// invented). The data files stay as they are; every tile, peek and deck card reads through these.
const isRawId = (s) => /^\s*(https?:\/\/|Q\d+\s*$)/i.test(String(s || "")) || /\.well-known\/genid/i.test(String(s || ""));
const hlTitle = (n) => { const t = String((n && n.title) || "").trim(); return !t || isRawId(t) ? "Untitled" : t; };
const hlArtist = (n) => { const a = String((n && n.artist) || "").trim(); return !a || isRawId(a) ? "" : a; };

// ——— ONE NAME PER ARTIST (2026-12-17). A heading used to take whichever spelling the first work
// carried ("Eugène Louis Boudin" where most works say "Eugène Boudin"; "Thomas Lawrence" against
// "Sir Thomas Lawrence"); 31 artist ids carry more than one. Now the page heading and the Artists
// index row both use the spelling most of that artist's works carry, ties to the shorter, and never
// an "Imitator of / Circle of / … and studio" variant while a plain spelling exists. Works data untouched.
const ARTIST_VARIANT_RE = /^(imitator|circle|follower|workshop|school|studio|manner|style|attributed|copy|pupil)s?\b|^after\b|\b(and|&)\s+(his\s+)?(studio|workshop|assistants?)\b/i;
let ARTIST_NAME_MAP = null;
const artistNameOf = (id) => {
  if (!ARTIST_NAME_MAP) {
    const tally = {};
    for (const w of WORKS) { if (!w.artistId) continue; const n = String(w.artist || "").replace(/\s*\(.*\)$/, "").trim(); if (!n) continue; const t = tally[w.artistId] = tally[w.artistId] || {}; t[n] = (t[n] || 0) + 1; }
    ARTIST_NAME_MAP = {};
    for (const aid in tally) {
      const names = Object.keys(tally[aid]), plain = names.filter(n => !ARTIST_VARIANT_RE.test(n)), pool = plain.length ? plain : names;
      ARTIST_NAME_MAP[aid] = pool.sort((a, b) => tally[aid][b] - tally[aid][a] || a.length - b.length || a.localeCompare(b))[0];
    }
  }
  return ARTIST_NAME_MAP[id] || null;
};
// every qid the canon holds, from the row and from the art_data overlay (enrich lets the overlay win)
let CANON_QID_SET = null;
const CANON_QIDS = () => CANON_QID_SET || (CANON_QID_SET = new Set(WORKS.flatMap(w => [w.qid, (AD.artworks[w.id] || {}).qid]).filter(Boolean)));
// cut a description at a word boundary with an ellipsis, never leaving an open bracket (2026-12-17:
// kin chips were sliced at 40 characters mid-word — "American painter and sculptor (1861-1909")
const clipWords = (s, n) => {
  s = String(s || "").trim(); if (s.length <= n) return s;
  let c = s.slice(0, n); const sp = c.lastIndexOf(" "); if (sp > n * 0.4) c = c.slice(0, sp);
  const open = c.lastIndexOf("("); if (open >= 0 && c.indexOf(")", open) < 0) c = c.slice(0, open);
  return c.replace(/[\s,;:·–—-]+$/, "") + "…";
};
// what a card with no picture says about why (2026-12-17). The shared Card used to print the work's
// cataloguing note ("… Artist Wikidata Q11554288.") and to call every missing image "in-copyright",
// which 175 of 218 such works by long-dead artists are not. Copyright is claimed only when the
// artist's dates say so (died within the last 70 years, or born after 1885 with no death recorded).
const noImageWhy = (w) => {
  if (/TBC/.test(w.title || "")) return "awaiting the recall deck";
  const a = AD.artists[w.artistId] || {}, now = new Date().getFullYear();
  const inCopy = a.died ? a.died > now - 71 : a.born ? a.born > 1885 : false;
  return inCopy ? "image withheld — the artist's work is still in copyright" : "no image on file yet";
};

function MuseumCard({ m, go, quiet }) {
  const DATA = (window.CANVAS_MUSEUM_DATA || {})[m.id] || null;
  const hasRead = !!(window.CANVAS_MUSEUM_ABOUT || {})[m.id];
  const img = DATA && DATA.img ? DATA.img : null;
  const name = m.name.replace(/\s*\(.*\)$/, "");
  return (
    <a className={"cv-musidx-card" + (img ? "" : " cv-musidx-text") + (quiet ? " cv-musidx-quiet" : "")}
      data-kind={m.kind} href={"#/museum/" + m.id} title={"open " + name}>
      {img
        ? <div className="cv-musidx-thumb"><LazyImg src={img} alt={name} /></div>
        : null}
      <div className="cv-musidx-body">
        <div className="cv-musidx-name">{name}{hasRead ? <span className="cv-musidx-read" title="has a read"> ✦</span> : null}</div>
        <div className="cv-musidx-city">{m.city}</div>
        <div className="cv-musidx-meta">
          {/* "met" = seen in person, sure or probably (2026-12-17, see metHere); a venue with only
              unsure sightings says so instead of "0 met" */}
          {m.met
            ? <span className="cv-musidx-met">{m.met} met</span>
            : m.unsure
            ? <span className="cv-musidx-met cv-musidx-none cv-musidx-unsure" title="sightings you are not sure of — none counted as met">{m.unsure} unsure</span>
            : (m.notVisited ? null : <span className="cv-musidx-met cv-musidx-none">no works met yet</span>)}
          {m.floored ? <span className="cv-musidx-floored">★ {m.floored}</span> : null}
          {/* green = undiscovered (the map/Portrait chase register): unseen works living here,
              resolved via art_holders.js. On a met venue it reads "+N to see"; on a never-walked
              holder museum it is the card's only tally. */}
          {m.notVisited ? <span className="cv-musidx-tosee">{m.met ? "+" : ""}{m.notVisited} to see</span> : null}
          {/* the DECK chip that used to sit here (linking to the per-museum #/deck/ route) is
              GONE (Fuad 2026-08-25: "we need the DECK buttons remove"). m.deck itself STAYS —
              Museums still uses it to decide whether a no-works-met venue is "quiet" rather
              than "rest". The per-museum deck route still resolves; it just has no affordance
              left anywhere, since "grade this museum's deck" in MuseumView is already gated
              off behind `false &&`. */}
        </div>
      </div>
    </a>
  );
}

function Museums({ go }) {
  const lazyGen = useLazyGen();   // HL is lazy now — deck presence feeds the quiet/rest split
  const HL = window.CANVAS_HIGHLIGHTS || {};
  const sections = useMemo(() => {
    // per-museum met/floored tallies from the enriched canon (seenAt → this venue).
    const met = {}, floored = {}, notVisited = {}, unsure = {};
    for (const w of WORKS.map(enrich)) {
      const seen = Array.isArray(w.seenAt) ? w.seenAt.filter(Boolean) : (w.seenAt ? [w.seenAt] : []);
      if (!seen.length) {
        // never stood in front of it: where does it live? (art_holders.js, the P195 collection
        // layer — the same chase/pilgrimage register as the map's green marks). Gate on absence
        // of seenAt (matches the recon's 1,899-unseen / 330-resolving census exactly), so no work
        // is ever counted as both met and not-visited, and met totals are unchanged from before.
        // HOLD is loaded EAGERLY (index.html <script src="art_holders.js">, not in LAZY_DATA),
        // so homeOf is populated at first render — no lazy-gen dep needed for it. The [lazyGen]
        // dep this memo already carries is for HL (highlights), which IS lazy.
        const h = homeOf(w);
        if (h && h.museumId && MUS_BY_ID[h.museumId]) notVisited[h.museumId] = (notVisited[h.museumId] || 0) + 1;
        continue;
      }
      // only works MET by the owner's rule count as met (2026-12-17, see metHere); a non-wish unsure
      // sighting is tallied apart so a venue left with nothing met can still say what it holds
      for (const id of seen) {
        if (isUnseen(w)) { if (!w.wish) unsure[id] = (unsure[id] || 0) + 1; continue; }
        met[id] = (met[id] || 0) + 1;
        if (w.floored || w.favorite) floored[id] = (floored[id] || 0) + 1;
      }
    }
    const by = {};
    for (const m of MUSEUMS) {
      const row = { ...m, ...(AD.museums[m.id] || {}), met: met[m.id] || 0, unsure: unsure[m.id] || 0, floored: floored[m.id] || 0, notVisited: notVisited[m.id] || 0, deck: HL[m.id] || null };
      (by[m.country] = by[m.country] || []).push(row);
    }
    // section order: total works met desc, then museum count desc as tiebreak.
    return Object.entries(by).map(([cc, list]) => {
      const metWorks = list.reduce((s, m) => s + m.met, 0);
      // within a country: met venues first (met desc, floored tiebreak), then NOT-VISITED holder
      // museums (never stood there, but they hold works still to be met — green register), then
      // quiet (read/deck), then rest.
      const has = (m) => m.deck || (window.CANVAS_MUSEUM_ABOUT || {})[m.id] || (window.CANVAS_MUSEUM_DATA || {})[m.id];
      // a venue with only unsure sightings (2026-12-17) stays in the main grid, after the met ones —
      // it is not "not visited", and its card says "N unsure" rather than "0 met"
      const withMet = list.filter(m => m.met > 0 || m.unsure > 0).sort((a, b) => b.met - a.met || b.unsure - a.unsure || b.floored - a.floored || a.name.localeCompare(b.name));
      const notVis = list.filter(m => m.met === 0 && !m.unsure && m.notVisited > 0).sort((a, b) => b.notVisited - a.notVisited || a.name.localeCompare(b.name));
      const quiet = list.filter(m => m.met === 0 && !m.unsure && m.notVisited === 0 && has(m)).sort((a, b) => a.name.localeCompare(b.name));
      const rest = list.filter(m => m.met === 0 && !m.unsure && m.notVisited === 0 && !has(m)).sort((a, b) => a.name.localeCompare(b.name));
      return { cc, metWorks, count: list.length, withMet, notVis, quiet, rest };
    }).sort((a, b) => b.metWorks - a.metWorks || b.count - a.count);
  }, [lazyGen]);
  return (
    <div className="cv-musidx">
      {sections.map(sec => (
        <MuseumSection key={sec.cc} sec={sec} go={go} />
      ))}
    </div>
  );
}

function MuseumSection({ sec, go }) {
  // open by default — the icon-first version meant a click before you could type (Fuad
  // 2026-08-13: "should as default let you already write in there").
  const [open, setOpen] = useState(true);
  return (
    <section className="cv-musidx-sec">
      <header className="cv-musidx-head">
        <h2 className="cv-musidx-country">{countryName(sec.cc)}</h2>
        <p className="cv-musidx-tally">{sec.count} museum{sec.count === 1 ? "" : "s"}{sec.metWorks ? ` · ${sec.metWorks} works met` : ""}</p>
      </header>
      {(sec.withMet.length || sec.quiet.length) ? (
        <div className="cv-musidx-grid">
          {sec.withMet.map(m => <MuseumCard key={m.id} m={m} go={go} />)}
          {sec.quiet.map(m => <MuseumCard key={m.id} m={m} go={go} quiet />)}
        </div>
      ) : null}
      {sec.notVis.length ? (
        <div className="cv-musidx-tosee-group">
          <p className="cv-musidx-subhead">Not visited · holds works still to be met</p>
          <div className="cv-musidx-grid">
            {sec.notVis.map(m => <MuseumCard key={m.id} m={m} go={go} quiet />)}
          </div>
        </div>
      ) : null}
      {sec.rest.length ? (
        open ? (
          <div className="cv-musidx-grid cv-musidx-rest">
            {sec.rest.map(m => <MuseumCard key={m.id} m={m} go={go} quiet />)}
          </div>
        ) : (
          <button className="cv-musidx-more" onClick={() => setOpen(true)}>
            …and {sec.rest.length} more venue{sec.rest.length === 1 ? "" : "s"}
          </button>
        )
      ) : null}
    </section>
  );
}

// ——— Museum pages (#/museum/<id>): the venue as a place you walked. Header (floored strip +
// stats + deck link) → optional museum read (CANVAS_MUSEUM_ABOUT overlay) → the encounters
// (canon works met here, permanent) → met-on-loan (via==="exhibition") → the artists → still in
// the building (highlights minus canon) → reasons to return (pilgrimage) → the colour of the
// place (aggregate palette). Works without the overlay/highlights render gracefully. Follows the
// StudyView/ArtistView patterns for structure; class prefix cv-mus-.
// normT/isMet mirror ArtistView so "still in the building" hides highlights already in the canon
// (qid match OR normalised-title match — series/prefix aware).
const museumNormT = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\bwomen\b/g, "woman").replace(/\bmen\b/g, "man")
  .replace(/\b(series|study|no\s*\d+)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// approximate hex distance for palette dedup (sum of abs channel diffs, 0..765)
const hexRGB = (h) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ""); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; };
const hexClose = (a, b) => { const x = hexRGB(a), y = hexRGB(b); if (!x || !y) return false; return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 46; };

// Visit-date eligibility, shared by the museum date chip and the map's trip strip (day-precise;
// a year-only value gets no chip and no strip entry).
const CV_TRIP_RANGES = [["2024-12-17", "2025-01-05"], ["2025-05-03", "2025-05-11"], ["2025-06-21", "2025-07-06"], ["2025-09-28", "2025-10-08"]];
const visitEligible = (dateStr, country) => {
  if (country === "au") return true;
  const em = String(dateStr).match(/(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/);
  if (!em) return true;
  const ey = +em[1];
  if (ey < 2024 || ey > 2025) return true;
  if (!em[3]) return false;
  const day = em[1] + "-" + em[2] + "-" + em[3];
  return day < "2024-06-25" || CV_TRIP_RANGES.some(([a, b]) => day >= a && day <= b);
};

function MuseumView({ museumId, go }) {
  const m = MUS_BY_ID[museumId];
  const HL = window.CANVAS_HIGHLIGHTS || {};
  const PAL = window.CANVAS_PALETTE || {};
  const ABOUT = (window.CANVAS_MUSEUM_ABOUT || {})[museumId] || null;
  const DATA = (window.CANVAS_MUSEUM_DATA || {})[museumId] || null;
  const INSPECT = window.CANVAS_INSPECT || {};
  const [tier, setTier] = useState("about");
  // the highlight currently being looked at in place (non-canon works only)
  const [peek, setPeek] = useState(null);
  // NO "+ deck" BUTTON HERE (Fuad 2026-08-25: "remove DECK buttons from the museum's page"). The
  // unmet-majors tiles below used to carry one, and the `queuedQids` / `queueMajor` state that
  // backed it lived on this line; both are gone. The affordance is NOT gone from the app — the
  // artist pages keep their copy (see ArtistView), which is where the By Your Artists deck is
  // actually fed from, and #/deck/by-artists still resolves. Don't reintroduce it here.

  // every canon work whose seenAt includes this museum, enriched. Split permanent vs on-loan.
  // (all hooks run unconditionally — the missing-museum guard sits AFTER them, below, so hook
  //  order stays stable per React's rules; met is empty for a bad id so the memos stay safe.)
  // 2026-12-17: `here` is every work whose seenAt names this museum; `met` is only the ones MET by
  // the owner's rule (see metHere) — unsure sightings and wish-list rows used to sit in the
  // encounters and in every count, and wish rows were listed a second time under the reasons to
  // return (84 works on 18 pages). Each now has exactly one group on the page.
  const here = useMemo(() => WORKS.map(enrich).filter(w => seenHere(w, museumId)), [museumId]);
  const met = useMemo(() => here.filter(w => !isUnseen(w)), [here]);

  // HELD HERE (Fuad 2026-08-28). The owner's report on the 7 never-visited holder museums
  // (ycba, mfa-boston, pushkin-moscow, nasjonalmuseet-oslo, getty-center, kroller-muller,
  // rijksmuseum): they "were not populated with data, pictures or mapped with artwork that
  // were added". Data/pictures now ship (museum_data/highlights); this is the works mapping.
  // Every canon work catalogued to THIS collection via art_holders.js (P195, homeOf().museumId)
  // that is NOT already met here — a work you saw here belongs to the encounters above, never
  // repeated below. Same enrich source as `met`, so the tiles are the identical idiom. For a
  // walked museum this is a quiet appendix; for the 7 unwalked ones it is the page's whole body.
  const metIds = useMemo(() => new Set(here.map(w => w.id)), [here]);   // every work with a group above (met, unsure, wish)
  const held = useMemo(() => WORKS.map(enrich).filter(w => {
    const h = homeOf(w);
    return h && h.museumId === museumId && !metIds.has(w.id);
  }), [museumId, metIds]);

  // ✦ has a read — the SHARED predicate (hasReadPass): a written read or a walked study tour.
  // This used to be a local copy of that rule; the ✦ badge on the cards below and the ✦ chip in
  // the filter row now cannot disagree with the artist page's (Fuad 2026-09-10).
  const hasRead = hasReadPass;
  // ★ floored/favorite first, then liked, then the rest; images ahead of text within a tier.
  const hangSort = (a, b) => {
    const wa = isFloored(a) ? 0 : softMark(a) ? 1 : 2, wb = isFloored(b) ? 0 : softMark(b) ? 1 : 2;
    return wa - wb || (b.imgGrid ? 1 : 0) - (a.imgGrid ? 1 : 0);
  };
  // memoised (2026-12-17) so a re-render hands the chunked walls the same lists, not fresh copies
  const encounters = useMemo(() => met.filter(w => w.via !== "exhibition").sort(hangSort), [met]);
  const onLoan = useMemo(() => met.filter(w => w.via === "exhibition").sort(hangSort), [met]);
  const heldSorted = useMemo(() => held.slice().sort(hangSort), [held]);   // same floored→liked→rest, images-first order
  // unsure sightings here (not wish-list rows — those go to the reasons to return): their own group
  const unsureHere = useMemo(() => here.filter(w => !w.wish && isUnseen(w)).sort(hangSort), [here]);
  const floored = met.filter(isFloored);
  const loved = met.filter(isLoved).length;
  const liked = met.filter(isLiked).length;

  // confidence breakdown for the stats title attr
  const conf = { sure: 0, probably: 0, unsure: 0 };
  for (const w of met) conf[w.seenConfidence === "sure" ? "sure" : w.seenConfidence === "probably" ? "probably" : "unsure"]++;

  // artists met here, by count (desc)
  const artistRows = useMemo(() => {
    const by = {};
    for (const w of met) { if (!w.artistId) continue; const r = by[w.artistId] = by[w.artistId] || { id: w.artistId, name: w.artist.replace(/\s*\(.*\)$/, ""), n: 0 }; r.n++; }
    return Object.values(by).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [met]);

  // still in the building: this museum's highlights minus the canon (by qid, then normalised title).
  // "the canon" here = met AND held (Fuad 2026-08-28): a work catalogued to this collection now
  // has its own "Held here" section below, so it must NOT also surface as an unmet highlight — that
  // would print the same painting twice on one page. Fold held qids/titles into both match sets.
  const canonQids = new Set([...here, ...held].map(w => w.qid).filter(Boolean));
  const canonT = [...here, ...held].map(w => museumNormT(w.title)).filter(Boolean);
  const isMet = (n) => {
    if (n.qid && canonQids.has(n.qid)) return true;
    const nt = museumNormT(n.title); if (nt.length < 4) return false;
    const series = /\bseries\b/i.test(n.title);
    return canonT.some(ct => ct === nt
      || (nt.length >= 5 && (ct.startsWith(nt + " ") || nt.startsWith(ct + " ")))
      || (series && (ct.includes(nt) || nt.includes(ct))));
  };
  const highlights = HL[museumId] || [];
  const unmet = useMemo(() => {
    const seen = new Set();
    return highlights.filter(n => { if (isMet(n) || (n.qid && seen.has(n.qid))) return false; if (n.qid) seen.add(n.qid); return true; });
  }, [museumId, here, held, highlights]);   // + highlights (2026-12-17): the lazy file landing after first paint left this empty

  // reasons to return: pilgrimage/wish works held by this venue. Two sources:
  //  1. artworks.js wish:true canon rows whose seenAt (holder ref) points at this museum
  //  2. hand-authored CANVAS_PILGRIMAGE entries (place/work) — match by a holder/museum/venue ref
  //     if one exists, else by city+country. pilgrimage.js currently ships only a place entry with
  //     no venue ref, so nothing binds to a specific museum here; the city-match keeps it working.
  const wishWorks = useMemo(() => here.filter(w => w.wish), [here]);   // from `here`: a wish row is never "met"

  // the colour of the place: union of met works' palettes, similar hexes deduped, cap 12
  const palette = useMemo(() => {
    const out = [];
    for (const w of met) { const p = PAL[w.id]; if (!p) continue; for (const hex of p) { if (out.length >= 12) break; if (!out.some(o => hexClose(o, hex))) out.push(hex); } }
    return out;
  }, [met]);

  // ——— all hooks are above this line; the missing-museum guard is safe here (stable per mount). ———
  if (!m) return <div className="cv-mus"><p>No museum here (yet).</p></div>;

  const pilgrimagePlaces = (window.CANVAS_PILGRIMAGE || []).filter(p =>
    p.museumId === museumId || p.holder === museumId || p.at === museumId ||
    (p.museumId == null && p.holder == null && p.at == null && p.city === m.city && p.country === m.country));

  // the country's NAME from the one source the index uses (2026-12-17): this looked up COUNTRY
  // alone, which has no no/es/ru, so four pages printed "Bergen · NO", "Madrid · ES" … (CSS uppercases)
  const cityLine = `${m.city} · ${countryName(m.country)}`;
  // registered temporary exhibitions at this venue — named on the page by their own titles only
  const showsHere = EXHIBITIONS.filter(x => x.venue === museumId && x.name).map(x => x.name);

  // building facts + imagery (data-driven; every element renders only when its datum exists)
  const fmtVisitors = (n) => n >= 1e6 ? +(n / 1e6).toFixed(1) + "M" : n >= 1e3 ? +(n / 1e3).toFixed(0) + "K" : String(n);
  const fmtWorks = (n) => n.toLocaleString("en-US");
  const architectsLine = DATA && Array.isArray(DATA.architects) && DATA.architects.length ? DATA.architects.join(" · ") : null;
  const hasReadPane = !!(ABOUT && (ABOUT.about || ABOUT.deep));

  // DRAG-SCROLL for the highlights strip (Fuad 2026-08-13). Native listeners rather than React
  // synthetic handlers: the synthetic version did not produce a drag in practice. Pointer is
  // captured on DOWN so the gesture survives leaving the element, and a 4px threshold keeps a
  // plain click opening the work — a real drag swallows the trailing click.
  // ENCOUNTER FILTER (Fuad 2026-08-13): filter what was met here by how it landed. Mirrors the
  // Wall's own chip vocabulary so the two pages filter alike. "unmet" is NOT here — unmet majors
  // are a separate section further down, not part of the encounters grid.
  //
  // RE-CUT INTO INDEPENDENT AXES (Fuad 2026-09-10: "Has a Read needs to be optional and possible to
  // choose with the other types, similar with Floored/Loved and Seen/Unsure"). All six chips used to
  // share ONE radio, so every question was exclusive and "the floored things here that also have a
  // read" — the question a museum page exists to answer — could not be asked at all. It now mirrors
  // the Wall's combining rules as well as its vocabulary: marks OR within themselves, status ORs
  // within itself, the two axes AND against each other, and ✦/⤢ are independent toggles that
  // combine with anything. "all" is a reset, not a seventh state you can sit in — it is lit exactly
  // when nothing is selected. The predicates are the SHARED ones (markPass, hasReadPass,
  // hasTourPass) rather than re-derived here; re-deriving is how "loved" drifted (2026-08-20).
  const [musMarks, setMusMarks] = useState(() => new Set());
  const [musStatus, setMusStatus] = useState(() => new Set());
  const [musRead, setMusRead] = useState(false);
  const [musTour, setMusTour] = useState(false);
  // NO "not seen" CHIP HERE, unlike the Wall's three-state axis: every work in this grid was met in
  // this building, so that state has no members on this page. And "unsure" keeps the museum's own
  // wider reading — seenConfidence !== "sure", which holds `probably` and an unrecorded confidence
  // inside it. The Wall's statusPass guards on `!= null` only to keep never-met works out of
  // "unsure", and that case cannot arise here, so the guard would only lose encounters.
  // 2026-12-17: unsure sightings left the encounters for their own group, so the second chip here
  // is "probably" now — the met-but-not-sure works (probably, or no confidence recorded). Calling
  // it "unsure" would name works the page no longer holds in this wall.
  const MUS_STATUS_FILTERS = [["sure", "seen", "seen"], ["probably", "probably", "probably"]];
  const musStatusPass = (w, k) => k === "sure" ? w.seenConfidence === "sure" : w.seenConfidence !== "sure";
  const musFiltOn = !!(musMarks.size || musStatus.size || musRead || musTour);
  const applyMusFilt = (list) => {
    let out = list;
    if (musMarks.size) out = out.filter(w => [...musMarks].some(k => markPass(w, k)));
    if (musStatus.size) out = out.filter(w => [...musStatus].some(k => musStatusPass(w, k)));
    if (musRead) out = out.filter(hasRead);
    // ⤢ ANDs against ✦ rather than replacing it. A tour is a subset of a read, so both lit reads as
    // "of the things with a read, the ones I walked" — which is what the two lit chips look like.
    if (musTour) out = out.filter(w => !!INSPECT[w.id]);
    return out;
  };
  // ONE chip row, rendered in two places (inside the wall's lead island, and standalone when the
  // filters empty the wall). It was duplicated markup; with four axes to keep in sync that was a
  // drift waiting to happen. `always` forces the "n of m" counter on for the empty case, where the
  // count is the only thing left saying why the wall is bare.
  const musFilterRow = (nShown, nTotal, always) => (
    <div className="cv-mus-filters">
      <button className="cv-mus-filt" data-on={!musFiltOn} title="everything met here"
        onClick={() => { setMusMarks(new Set()); setMusStatus(new Set()); setMusRead(false); setMusTour(false); }}>all</button>
      {MARK_FILTERS.map(([v, word, glyph, tip, phoneGlyph]) => (
        <button key={v} className={"cv-mus-filt" + (glyph === false ? " cv-f-bare" : "")} data-on={musMarks.has(v)} title={tip}
          onClick={() => setMusMarks(st => toggleInSet(st, v))}>
          <MarkFace word={word} glyph={glyph} phoneGlyph={phoneGlyph} />
        </button>
      ))}
      <span className="cv-filt-div" aria-hidden="true" />
      {MUS_STATUS_FILTERS.map(([v, label]) => (
        <button key={v} className="cv-mus-filt" data-on={musStatus.has(v)} title={label}
          onClick={() => setMusStatus(st => toggleInSet(st, v))}>
          <span className="cv-f-full">{label}</span>
          <span className="cv-f-tiny"><EyeIcon state={STATUS_ICON[v] || "half"} /></span>
        </button>
      ))}
      <span className="cv-filt-div" aria-hidden="true" />
      <button className="cv-mus-filt" data-on={musRead} title="has a read — a written close reading of the work"
        onClick={() => setMusRead(v => !v)}>
        <span className="cv-f-full">✦ has a read</span><span className="cv-f-tiny">✦</span>
      </button>
      <button className="cv-mus-filt" data-on={musTour} title="has a study tour — a walked close reading of the surface"
        onClick={() => setMusTour(v => !v)}>
        <span className="cv-f-full">⤢ tour</span><span className="cv-f-tiny">⤢</span>
      </button>
      {(always || musFiltOn) && <span className="cv-mus-filt-n">{nShown} of {nTotal}</span>}
    </div>
  );

  const flooredRef = useRef(null);
  useEffect(() => {
    const el = flooredRef.current;
    if (!el) return;
    let down = false, moved = false, x0 = 0, left0 = 0;
    const onDown = (e) => {
      if (e.button !== 0) return;
      down = true; moved = false; x0 = e.clientX; left0 = el.scrollLeft;
      // pointer capture is deliberately NOT taken here — see onMove
    };
    const onMove = (e) => {
      if (!down) return;
      const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 4) return;
      if (!moved) {
        // Capture only once a real drag begins (Fuad 2026-08-20: the works in this strip were not
        // clickable). Capturing on pointerdown retargets the following click to the CAPTURING
        // element, so every click landed on the container and the child button's onClick never ran.
        // The 4px threshold was doing its job and the capture was quietly eating the result.
        // Taking it here still keeps the gesture alive when the pointer leaves the strip, which is
        // all it was ever for, without standing between a plain click and its target.
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      }
      moved = true;
      e.preventDefault();
      el.scrollLeft = left0 - dx;
    };
    const onUp = (e) => {
      if (moved) { const kill = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener("click", kill, { capture: true, once: true }); }
      down = false;
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, []);
  const visitDate = (Array.isArray(m.visits) ? m.visits : []).find(d => /^\d{4}-\d{2}/.test(d)) || null;
  const visitMonthLabel = (dateStr) => {
    const dt = new Date(dateStr + (dateStr.length === 7 ? "-01" : ""));
    return isNaN(dt) ? null : dt.toLocaleString("en-US", { month: "short", year: "numeric" });
  };
  const showVisitChip = visitDate && visitEligible(visitDate, m.country) ? visitMonthLabel(visitDate) : null;

  // reusable card wall (uses the home Card so ✦ read markers + floored ★ + conf styling match).
  // Reveal-chunked (Fuad 2026-07-25): only the first ~30 cards mount up-front; the rest render as the
  // wall scrolls into view, so a 200-work venue no longer builds its whole masonry on first paint.
  // 2026-12-17: this was a component DEFINED HERE, so every render of the page made a new component
  // type and React remounted each wall — and a CSS multi-column wall re-balances every column as each
  // chunk of 30 mounts, so the work under your eyes moved 870–2,500px and clicks landed on the wrong
  // tile. Both are gone: MusWall (below StableWall's rules) deals each work once into a fixed lane.
  // (the JSX below names MusWall directly — a local alias would be a new component type per render)

  return (
    <div className="cv-museum">
      {/* 1. HEADER */}
      <div className="cv-mus-head" data-kind={m.kind}>
        <div className="cv-mus-head-main">
          <h1 className="cv-mus-h1">{m.name.replace(/\s*\(.*\)$/, "")}</h1>
          <div className="cv-mus-sub">{cityLine}</div>
          {DATA && (DATA.founded || architectsLine || DATA.style || DATA.visitors || DATA.site || showVisitChip) && (
            <div className="cv-mus-chips">
              {DATA.founded && <span className="cv-mus-chip">est. {DATA.founded}</span>}
              {architectsLine && <span className="cv-mus-chip">{architectsLine}</span>}
              {DATA.style && <span className="cv-mus-chip">{DATA.style}</span>}
              {DATA.visitors && <span className="cv-mus-chip">{fmtVisitors(DATA.visitors)} visitors/yr</span>}
              {showVisitChip && <span className="cv-mus-chip">visited · {showVisitChip}</span>}
              {DATA.site && <a className="cv-mus-chip cv-mus-chip-link" href={DATA.site} target="_blank" rel="noopener noreferrer">site ↗</a>}
            </div>
          )}
          {floored.length > 0 && (
            <div className="cv-mus-floored" ref={flooredRef}>
              {floored.filter(w => w.imgGrid).map(w => (
                <button className="cv-mus-floored-item" key={w.id} onClick={() => go("work", w.id)} title={w.title}>
                  <LazyImg src={w.imgGrid} alt={w.title} />
                </button>
              ))}
            </div>
          )}
          <div className="cv-mus-stats">
            {/* met = seen in person, sure or probably (2026-12-17, see metHere). A venue where nothing
                is met any more says so in words rather than "0 works met"; unsure sightings get
                their own count, and their own group below. */}
            {!met.length
              ? <span title="no work here is logged as seen in person, sure or probably">{unsureHere.length ? "nothing met for certain" : "not met yet"}{DATA && DATA.works ? ` · collection of ~${fmtWorks(DATA.works)}` : ""}</span>
              : DATA && DATA.works
              ? <span title="your coverage of the collection">{met.length} work{met.length !== 1 ? "s" : ""} met · of ~{fmtWorks(DATA.works)}</span>
              : <span title={`sure ${conf.sure} · probably ${conf.probably}`}>{met.length} work{met.length !== 1 ? "s" : ""} met</span>}
            {unsureHere.length ? <span title="sightings you are not sure of — listed under “Unsure” below, not counted as met">{unsureHere.length} unsure</span> : null}
            {floored.length ? <span>★ {floored.length} peaked</span> : null}
            {loved ? <span>♥ {loved} loved</span> : null}
            {liked ? <span><ThumbIcon /> {liked} liked</span> : null}
            {/* the quiet chase tally: works catalogued to this collection but not yet met here
                (Fuad 2026-08-28). Only shown when non-zero — for the 7 never-visited holders this
                is the only work-count the header can offer. */}
            {held.length ? <span className="cv-mus-heldstat">· {held.length} held here</span> : null}
            {unmet.length ? <span>{unmet.length} unmet major{unmet.length !== 1 ? "s" : ""}</span> : null}
            {/* "grade this museum's deck" HIDDEN "for now" (Fuad 2026-08-22) — the deck route
                itself stays live (recall grading still works via url); only the affordance is
                off. Flip `false` to bring it back. */}
            {false && highlights.length > 0 && <a className="cv-mus-gradebtn" href={"#/deck/" + museumId}>grade this museum's deck →</a>}
          </div>
        </div>
        {DATA && DATA.img && (
          <figure className="cv-mus-postcard">
            <img src={proxied(DATA.img)} data-orig={DATA.img} onError={unproxy} alt={m.name.replace(/\s*\(.*\)$/, "")} loading="lazy" />
            <figcaption>the building</figcaption>
          </figure>
        )}
      </div>

      {/* 2. MUSEUM READ (only when the overlay ships an entry) */}
      {hasReadPane && (
        <div className="cv-r-read cv-mus-read-pane">
          <div className="cv-r-read-head">
            <span className="lbl">The museum</span>
            {ABOUT.deep && (
              <div className="cv-r-tiers">
                <button data-on={tier === "about"} onClick={() => setTier("about")}>Info</button>
                <button data-on={tier === "deep"} onClick={() => setTier("deep")}>Interpretation</button>
              </div>
            )}
          </div>
          {/* the interior photo used to float right INSIDE this pane, squeezing the read to
              ~60% width. Folded out (Fuad 2026-08-13) — the description now takes the module's
              full width and the photo renders standalone below (2b), which also runs whether or
              not there is a read pane. */}
          {/* the museum read gets the same cross-reference treatment as an artwork read — same
              { about, deep, refs } shape, so a museum paragraph naming a work it holds links too */}
          <div className="cv-r-read-txt">{(() => { const t = (tier === "deep" && ABOUT.deep) ? "deep" : "about";
            return linkRefs(ABOUT[t], refsFor(ABOUT, t, "about"), museumId + " read." + t); })()}</div>
          <div className="cv-r-read-by">via {(tier === "deep" && ABOUT.deepBy) ? ABOUT.deepBy : (ABOUT.by || "Fable")}</div>
        </div>
      )}

      {/* 2b. INTERIOR STANDALONE (interior exists but no read pane to host it) */}
      {/* INTERIOR PHOTO DISABLED (Fuad 2026-08-13, explicit: "completely disable them for now").
          The data (DATA.interior) is untouched — re-enable by restoring this figure. */}

      {/* 3. THE ENCOUNTERS */}
      {encounters.length > 0 && (() => {
        const shown = applyMusFilt(encounters);
        return (
          <React.Fragment>
            {/* The heading and its filters are one centred island at the top of the wall now, rather
                than a heading, then a filter row, then the works (Fuad 2026-08-20, trying it out).
                Passed as `lead` so it lives inside the masonry and the works close around it. */}
            {shown.length ? (
              <MusWall works={shown} go={go} lead={
                <React.Fragment>
                  <div className="cv-mus-lead-l">The encounters — what I met here</div>
                  {musFilterRow(shown.length, encounters.length, false)}
                </React.Fragment>
              } />
            ) : (
              <React.Fragment>
                <div className="cv-a-secl">The encounters — what I met here</div>
                {musFilterRow(shown.length, encounters.length, true)}
                <p className="cv-mus-filt-none">Nothing here matches that.</p>
              </React.Fragment>
            )}
          </React.Fragment>
        );
      })()}

      {/* 4. MET ON LOAN HERE */}
      {/* the exhibitions are named now (2026-12-17) when the registry has them — by their own titles */}
      {onLoan.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">Met on loan here — temporary exhibitions</div>
          {showsHere.length > 0 && <p className="cv-mus-exh">{showsHere.join(" · ")}</p>}
          <MusWall works={onLoan} go={go} />
        </React.Fragment>
      )}
      {!onLoan.length && showsHere.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">Temporary exhibitions here</div>
          <p className="cv-mus-exh">{showsHere.join(" · ")}</p>
        </React.Fragment>
      )}

      {/* 4b. UNSURE (2026-12-17) — sightings not sure enough to count as met (seenConfidence
          "unsure"). They used to sit inside the encounters and in every "met" figure; this is their
          one home on the page, after the encounters and outside every count. */}
      {unsureHere.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl cv-mus-unsure-secl">Unsure — may have met here</div>
          <MusWall works={unsureHere} go={go} />
        </React.Fragment>
      )}

      {/* 5. THE ARTISTS */}
      {artistRows.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">The artists</div>
          <div className="cv-mus-artists">
            {artistRows.map(r => (
              <button className="cv-mus-artchip" key={r.id} onClick={() => go("artist", r.id)}>{r.name}<i>×{r.n}</i></button>
            ))}
          </div>
        </React.Fragment>
      )}

      {/* 6. STILL IN THE BUILDING */}
      {unmet.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">Still in the building — majors you haven't met</div>
          <RevealChunks items={unmet} initial={18} step={18} render={(slice) => (
            <div className="cv-a-unmet">
              {slice.map(n => {
                // A highlight can already BE a canon work — met at another venue, or a multi-venue
                // cast/impression — in which case sending you to Wikidata was throwing you off the
                // site to read about something the gallery already holds. Open the reader instead;
                // Wikidata stays the destination only for works genuinely not in the canon.
                const own = n.qid && WORK_BY_QID[n.qid];
                // labels through hlTitle / hlArtist (2026-12-17): no Wikidata addresses or Q-numbers
                const t = hlTitle(n), a = hlArtist(n);
                const cap = t + (a ? ` · ${a}` : "") + (n.year ? ` · ${n.year}` : "");
                return (
                  <div className="cv-a-unmet-item" key={n.qid || n.title}>
                    {own
                      ? <a href={`#/work/${own.id}`} title={t}>
                          <LazyImg src={n.img} alt={t} />
                          <span>{cap}</span>
                        </a>
                      : <a href="#" onClick={e => { e.preventDefault(); setPeek(n); }} title={`${t} — look closer`}>
                          <LazyImg src={n.img} alt={t} />
                          <span>{cap}</span>
                        </a>}
                  </div>
                );
              })}
            </div>
          )} />
        </React.Fragment>
      )}

      {/* 6b. HELD HERE (Fuad 2026-08-28). The owner's report on the 7 never-visited holder museums:
          they "were not populated with data, pictures or mapped with artwork that were added". This
          is the artwork mapping — canon works catalogued to this collection (art_holders.js P195)
          that were never met in person. On a walked venue it's a quiet appendix beneath the room you
          actually stood in; on the 7 unwalked holders every section above is empty and THIS leads —
          it is the page's body. Rendered in the chase register (the grey-green voice the Portrait and
          map use for undiscovered things), with the standing display caveat kept honest: P195 says
          CATALOGUED, not on-display (see fetch-holders.js header). Same Card tile + go("work") click-
          through as the encounters grid, sorted with the shared hangSort. */}
      {heldSorted.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl cv-mus-held-secl">Held here</div>
          <p className="cv-mus-held-sub">works on your pilgrimage, catalogued to this collection — not a promise they're on display</p>
          <MusWall works={heldSorted} go={go} />
        </React.Fragment>
      )}

      {/* 7. REASONS TO RETURN */}
      {(wishWorks.length > 0 || pilgrimagePlaces.length > 0) && (
        <React.Fragment>
          <div className="cv-a-secl">Reasons to return — the pilgrimage</div>
          {wishWorks.length > 0 && (
            <MusWall works={wishWorks} go={go} />   /* stable lanes like every other wall here (2026-12-17) */
          )}
          {pilgrimagePlaces.map(p => (
            <div className="cv-mus-row" key={p.id}>
              <span className="cv-mus-name">{p.title}</span>
              <span className="cv-mus-city">{p.city}</span>
              {p.note && <span className="cv-mus-note">{p.note}</span>}
            </div>
          ))}
        </React.Fragment>
      )}

      {/* 8. THE COLOUR OF THE PLACE */}
      {palette.length >= 4 && (
        <React.Fragment>
          <div className="cv-a-secl">The colour of the place</div>
          <div className="cv-mus-palette">{palette.map((c, i) => <i key={i} style={{ background: c }} title={c} />)}</div>
        </React.Fragment>
      )}
      <HighlightPeek item={peek} onClose={() => setPeek(null)} />
    </div>
  );
}

// ——— Phase 2: the recall deck — a core Canvas instrument. Two independent axes per card:
// SEEN (memory: didn't see / not sure / saw it — the tap that advances) and FEELING
// (♡ like / ♥ love — optional toggle, set before the seen-tap). Floored = saw it + ♥.
// "Didn't see it + ♥" is the most valuable answer of all: it builds the Pilgrimage list.
// Verdicts persist in localStorage as {seen, love}; the summary exports JSON for folding
// into artworks.js / pilgrimage.js. Old-format string verdicts are migrated on load.
// Decks > 40 cards are split into sequential parts of 40 (last part = remainder).
// Part routing: #/deck/<museumId>/2 — part 1 is the default (no suffix needed).
// Verdicts and the export are deck-wide (all parts share one storeKey); the part split
// is presentation-only slicing so already-graded items work exactly as before.
const DECK_PART_SIZE = 40;
const SEEN_OPTS = [["no", "didn't see it"], ["unsure", "not sure"], ["yes", "saw it"]];
const LOVE_OPTS = [[0, "○ nothing special"], [1, "♡ like it"], [2, "♥ love it"]];
const migrateVerdict = (v) => typeof v === "string"
  ? { seen: v === "floored" ? "yes" : v, love: v === "floored" ? 2 : 0 } : v;
function Deck({ museumId, part, go }) {
  const lazyGen = useLazyGen();   // HL is lazy now — the deck list itself depends on it
  const HL = window.CANVAS_HIGHLIGHTS || {};
  // the "by-artists" virtual deck: discovery works by artists you love, tied to no single venue
  const VIRTUAL = museumId === "by-artists";
  const mus = VIRTUAL ? { name: "Works by artists you love" } : MUS_BY_ID[museumId];
  const canonQids = useMemo(() => new Set(WORKS.map(w => (AD.artworks[w.id] || {}).qid).filter(Boolean)), []);
  // queued works added from artist pages (by-artists deck only). Read once at mount so grading
  // doesn't reshuffle the live deck; pruning happens in localStorage, reflected on next visit.
  const [queued] = useState(() => (museumId === "by-artists" ? readDeckQueue() : []));
  // full deck (all parts) — verdicts are stored here across parts. For the by-artists deck the
  // queued works (minus canon) come FIRST, then the shipped list, deduped by qid across both.
  const fullDeck = useMemo(() => {
    if (VIRTUAL) {
      const shipped = window.CANVAS_BY_ARTISTS || [];
      const seen = new Set();
      const merged = [];
      for (const w of [...queued, ...shipped]) {
        if (!w.qid || seen.has(w.qid) || canonQids.has(w.qid)) continue;
        seen.add(w.qid); merged.push(w);
      }
      return merged;
    }
    return (HL[museumId] || []).filter(w => !canonQids.has(w.qid));
  }, [museumId, queued, lazyGen]);
  const queuedCount = VIRTUAL ? fullDeck.filter(w => queued.some(q => q.qid === w.qid)).length : 0;
  // part splitting: 40-card pages (last page = remainder); part is 1-based
  const numParts = Math.max(1, Math.ceil(fullDeck.length / DECK_PART_SIZE));
  const safePart = Math.min(Math.max(part || 1, 1), numParts);
  const partStart = (safePart - 1) * DECK_PART_SIZE;
  const deck = fullDeck.slice(partStart, partStart + DECK_PART_SIZE);
  const partHref = (p) => "#/deck/" + museumId + (p > 1 ? "/" + p : "");

  const storeKey = "canvas-deck-" + museumId;
  const [verdicts, setVerdicts] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(storeKey)) || {};
      const out = {}; for (const q of Object.keys(raw)) out[q] = migrateVerdict(raw[q]);
      return out;
    } catch (e) { return {}; }
  });
  const firstOpen = deck.findIndex(w => !verdicts[w.qid]);
  const [i, setI] = useState(firstOpen < 0 ? deck.length : firstOpen);
  const [love, setLove] = useState(0);
  const [copied, setCopied] = useState(false);
  const [saveWarn, setSaveWarn] = useState(false);   // localStorage write failed (quota / private mode)
  // reset card index when part changes (key on Deck in App handles full remount, but guard here too)
  // + fullDeck.length (2026-12-17): a deck opened from its URL or reloaded mounts before the lazy
  // highlights land, so the first-open index was taken from an EMPTY deck — it reopened at "1 / 40"
  // with two answers stored, and showed card 1 instead of "Part 1 done". It is re-taken once they land.
  useEffect(() => {
    const fo = deck.findIndex(w => !verdicts[w.qid]);
    setI(fo < 0 ? deck.length : fo);
    setCopied(false);
  }, [safePart, museumId, fullDeck.length]);
  // an out-of-range part (#/deck/<id>/99) shows the last part; the address now says so too (2026-12-17)
  useEffect(() => {
    if (fullDeck.length && (part || 1) !== safePart) history.replaceState(history.state, "", partHref(safePart));
  }, [fullDeck.length, part, safePart]);
  useEffect(() => {   // returning to an answered card (Backspace) restores its feeling
    const w = deck[i]; setLove(w && verdicts[w.qid] ? verdicts[w.qid].love : 0);
  }, [i]);

  const judge = (seenV) => {
    if (i >= deck.length) return;
    const gradedQid = deck[i].qid;
    const next = { ...verdicts, [gradedQid]: { seen: seenV, love } };
    setVerdicts(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next)); setSaveWarn(false); }
    catch (e) { setSaveWarn(true); }   // quota/private-mode: grade shows but won't survive reload — say so
    // once a queued work is graded, prune it from the queue (harmless if it lingers, but tidy)
    if (VIRTUAL && isQueued(gradedQid)) writeDeckQueue(readDeckQueue().filter(w => w.qid !== gradedQid));
    setI(i + 1);
  };
  useEffect(() => {
    const on = (e) => {
      // keys typed into a field are the field's (2026-12-17): digits in the header search bar were
      // answering cards ("31" took a 3-card deck from "2 / 3" to the summary), Backspace stepped back
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key >= "1" && e.key <= "3") judge(SEEN_OPTS[+e.key - 1][0]);
      if (e.key === "4") setLove(love === 1 ? 0 : 1);
      if (e.key === "5") setLove(love === 2 ? 0 : 2);
      if (e.key === "Backspace" && i > 0) setI(i - 1);
      if (e.key === "Escape") go("museums");
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [i, verdicts, love, fullDeck]);   // + fullDeck (2026-12-17): the listener held the empty pre-load deck, so keys did nothing on a cold deck

  if (!mus) return <div className="cv-mus"><p>No deck for this museum (yet).</p></div>;
  // the highlights file is lazy: until it lands, say so rather than "no deck" (2026-12-17)
  if (!fullDeck.length) return <div className="cv-mus"><p>{!VIRTUAL && !window.CANVAS_HIGHLIGHTS ? "Dealing the deck…" : "No deck for this museum (yet)."}</p></div>;

  // Part nav strip (only shown when there are multiple parts)
  const partNav = numParts > 1 ? (
    <div className="cv-deck-parts">
      {Array.from({ length: numParts }, (_, pi) => {
        const pn = pi + 1;
        const pStart = pi * DECK_PART_SIZE;
        const pSlice = fullDeck.slice(pStart, pStart + DECK_PART_SIZE);
        const pCount = pSlice.length;
        return (
          <a key={pn} className={"cv-deck-part" + (pn === safePart ? " cv-deck-part-on" : "")}
            href={partHref(pn)}>Part {pn} <span className="cv-deck-part-n">·{pCount}</span></a>
        );
      })}
    </div>
  ) : null;

  if (i >= deck.length) {
    // summary is for ALL parts combined (full-deck verdicts)
    const rows = fullDeck.filter(w => verdicts[w.qid] && (verdicts[w.qid].seen !== "no" || verdicts[w.qid].love > 0))
      .map(w => ({ qid: w.qid, title: w.title, artist: w.artist, year: w.year, museum: VIRTUAL ? null : museumId, ...verdicts[w.qid] }));
    const seen = rows.filter(r => r.seen === "yes");
    const discoveries = rows.filter(r => r.seen !== "yes" && r.love > 0);
    const json = JSON.stringify(rows, null, 1);
    const nextPart = safePart < numParts ? safePart + 1 : null;
    return (
      <div className="cv-deck">
        {partNav}
        <div className="cv-deck-head">{VIRTUAL ? mus.name.replace(/\s*\(.*\)$/, "") : <a className="cv-deck-headlink" onClick={() => go("museum", museumId)}>{mus.name.replace(/\s*\(.*\)$/, "")}</a>} — Part {safePart} done{queuedCount > 0 ? <span className="cv-deck-queued"> · {queuedCount} from artist pages</span> : null}</div>
        <p className="cv-deck-sum">{seen.length} recognised across all parts ({seen.filter(r => r.love === 2).length} peaked) · {rows.filter(r => r.seen === "unsure").length} unsure · {discoveries.length} discoveries you'd love to see.</p>
        {nextPart && (
          <a className="cv-deck-btn cv-deck-btn-next" href={partHref(nextPart)}>Continue to Part {nextPart} →</a>
        )}
        {seen.length > 0 && (
          <React.Fragment>
            <div className="cv-deck-secl">Seen</div>
            <ul className="cv-deck-picks">{seen.map(p => <li key={p.qid}>{p.love === 2 ? "★ " : p.love === 1 ? "♡ " : ""}{hlTitle(p)}{hlArtist(p) ? " — " + hlArtist(p) : ""}</li>)}</ul>
          </React.Fragment>
        )}
        {discoveries.length > 0 && (
          <React.Fragment>
            <div className="cv-deck-secl">Discoveries → pilgrimage</div>
            <ul className="cv-deck-picks">{discoveries.map(p => <li key={p.qid}>{p.love === 2 ? "♥ " : "♡ "}{hlTitle(p)}{hlArtist(p) ? " — " + hlArtist(p) : ""}</li>)}</ul>
          </React.Fragment>
        )}
        {rows.length > 0 && (
          <React.Fragment>
            <button className="cv-deck-btn" onClick={() => { navigator.clipboard.writeText(json).then(() => setCopied(true)); }}>
              {copied ? "copied ✓" : "copy picks as JSON"}</button>
            <textarea className="cv-deck-json" readOnly value={json} rows={6} />
          </React.Fragment>
        )}
        <button className="cv-deck-btn" onClick={() => { setI(0); setCopied(false); }}>re-deal this part</button>
        <a className="cv-deal" href="#/museums">← back to museums</a>
      </div>
    );
  }

  const w = deck[i];
  return (
    <div className="cv-deck">
      {partNav}
      <div className="cv-deck-head">{VIRTUAL ? mus.name.replace(/\s*\(.*\)$/, "") : <a className="cv-deck-headlink" onClick={() => go("museum", museumId)}>{mus.name.replace(/\s*\(.*\)$/, "")}</a>}{numParts > 1 ? " · Part " + safePart : ""} · did you see this?{queuedCount > 0 ? <span className="cv-deck-queued"> · {queuedCount} from artist pages</span> : null}</div>
      <div className="cv-deck-prog">{i + 1} / {deck.length} · 1–3 seen · 4 ♡ · 5 ♥{i > 0 ? " · Backspace = back" : ""}</div>
      <div className="cv-deck-card" key={w.qid}>{/* remount per card: stale image must not linger under the next label */}
        {w.img
          ? <img src={proxied(w.img)} data-orig={w.img} alt={hlTitle(w)} loading="eager"
              onError={(e) => { const el = e.currentTarget; if (el.dataset.orig && el.src !== el.dataset.orig) el.src = el.dataset.orig; else el.style.display = "none"; }} />
          : <div className="cv-deck-noimg" style={{ padding: "60px 20px", color: "var(--ink-faint)", font: "400 14px/1.5 var(--serif)" }}>no image — judge from the title</div>}
        <div className="cv-deck-label">
          {/* hlTitle / hlArtist (2026-12-17): no Q-number titles or Wikidata addresses on a card */}
          <div className="cv-title">{hlTitle(w)}</div>
          <div className="cv-byline">{hlArtist(w) || "artist unknown"}{w.year ? " · " + w.year : ""}</div>
        </div>
      </div>
      <div className="cv-deck-love">
        {LOVE_OPTS.map(([v, label]) => (
          <button key={v} data-on={love === v} data-love={v} onClick={() => setLove(v)}>{label}</button>
        ))}
      </div>
      <div className="cv-deck-btns">
        {SEEN_OPTS.map(([v, label], k) => (
          <button key={v} data-v={v} onClick={() => judge(v)}><span className="key">{k + 1}</span>{label}</button>
        ))}
      </div>
      <div className="cv-deck-hint">{saveWarn
        ? "⚠ grades aren't being saved (storage unavailable — private mode?) — they'll be lost on reload"
        : "feeling first (optional), then the seen answer deals the next card — \"didn't see it\" + ♥ builds your pilgrimage list"}</div>
    </div>
  );
}

// ——— Phase 3: artist pages (charcoal-editorial per mockup 1c) + an artists index.
// Page = your history with them (canon works, floored/liked, venues) + their majors you
// haven't met (fame-ranked notable works minus the canon) — the artist-direction seeder.
function ArtistView({ artistId, go }) {
  const AD2 = AD.artists[artistId] || {};
  const works = useMemo(() => WORKS.map(enrich).filter(w => w.artistId === artistId), [artistId]);
  // queued-qids for the "+ deck" affordance: seeded from localStorage so an already-queued major
  // renders as "queued" immediately; adding one updates the set for instant feedback. Declared
  // before the early return below to keep the hook order stable (rules of hooks).
  const [queuedQids, setQueuedQids] = useState(() => new Set(readDeckQueue().map(w => w.qid)));
  // the highlight currently being looked at in place (non-canon works only)
  const [peek, setPeek] = useState(null);
  // canon wall page size (Fuad 2026-08-22: a hard 32 with an explicit button, not scroll-reveal).
  // The route keys this component by artist id, so a fresh artist resets to 32 by remount.
  const [wallN, setWallN] = useState(32);
  // ARTIST FILTER ROW (Fuad 2026-09-10: "I'd also like to add some basic filtering methods for
  // artists' pages"). The same chips, the same predicates and the same combining rules as the Wall
  // and the museum page: marks OR within themselves, status ORs within itself, the two axes AND
  // against each other, and ✦/⤢ are independent toggles that combine with anything. Unlike the
  // museum page this wall carries works never met — the canon includes what is still to come — so
  // the status axis keeps the Wall's full three states, statusPass and all.
  // Declared up here with wallN, ABOVE the early return below, to keep the hook order stable.
  const [aMarks, setAMarks] = useState(() => new Set());
  const [aStatus, setAStatus] = useState(() => new Set());
  const [aRead, setARead] = useState(false);
  const [aTour, setATour] = useState(false);
  // ✦ and ⤢ read the LAZY art-about.js / art_inspect.js globals, so this page has to re-render when
  // one of them lands — otherwise an artist opened straight from a cold boot shows no ✦ chip and
  // then never grows one (the stale-lazy bug class documented at useLazyGen).
  useLazyGen();
  // "SHOW 32 MORE" STAYS UNDER THE POINTER (2026-12-17). About 1,550 imaged works have no measured
  // plate size, so their tiles grow from nothing as the pictures land; with the button in view it
  // moved 450 → 310 → 524 → 256 → 511px in 0.7 s and a click could land on the wall. While the
  // button is on screen, any layout change that moves it is answered by scrolling the same distance,
  // so it holds still (the tiles above it give way instead). A press forgets the position, so the
  // growth it causes is not chased: the new works simply follow below. Never while a work or the
  // look-closer card is open over the page.
  const moreRef = useRef(null), moreTop = useRef(null), moreOff = useRef(false);
  useEffect(() => {
    const read = () => { const el = moreRef.current; return el ? el.getBoundingClientRect().top : null; };
    // while the button is on screen this hold owns the page's stability, so the browser's own scroll
    // anchoring (which would answer the same shift a second time) is off; elsewhere it is left on
    const anchor = (t) => { const own = t != null && t >= 0 && t < window.innerHeight && !moreOff.current; document.documentElement.style.overflowAnchor = own ? "none" : ""; };
    const onScroll = () => { moreOff.current = false; moreTop.current = /^#\/(work|study)\//.test(location.hash) ? null : read(); anchor(moreTop.current); };
    // a press, a route change or an overlay disarms it until the reader scrolls again
    const hold = () => {
      if (moreOff.current) return;
      if (/^#\/(work|study)\//.test(location.hash) || document.body.style.overflow === "hidden") { moreTop.current = null; return; }
      const last = moreTop.current; if (last == null) { moreTop.current = read(); return; }
      const t = read(); if (t == null) { moreTop.current = null; return; }
      if (last >= 0 && last < window.innerHeight && Math.abs(t - last) > 1) window.scrollBy(0, t - last);
      moreTop.current = read(); anchor(moreTop.current);
    };
    const disarm = () => { moreTop.current = null; moreOff.current = true; anchor(null); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("hashchange", disarm);
    // an image landing is answered in its own load task (capture phase) and a re-render in the
    // microtask after it commits, both before any click can be hit-tested against the moved layout;
    // the resize observer catches anything else at the next frame
    document.addEventListener("load", hold, true);
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(hold) : null;
    if (mo) mo.observe(document.body, { childList: true, subtree: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(hold) : null;
    if (ro) ro.observe(document.body);
    return () => { anchor(null); if (ro) ro.disconnect(); if (mo) mo.disconnect(); document.removeEventListener("load", hold, true); window.removeEventListener("hashchange", disarm); window.removeEventListener("scroll", onScroll); };
  }, []);
  // every toggle resets the pager: filtering to nine works while "show 32 more" still counts the
  // unfiltered tail would leave a button offering works the filter has already excluded.
  const aSet = (fn) => { setWallN(32); fn(); };
  const queueMajor = (n) => { addToDeckQueue(n); setQueuedQids(prev => new Set(prev).add(n.qid)); };
  if (!works.length && !AD2.qid) return <div className="cv-mus"><p>No artist here (yet).</p></div>;
  // the spelling most of their works carry, not the first work's (2026-12-17, see artistNameOf)
  const name = artistNameOf(artistId) || (works[0] && works[0].artist.replace(/\s*\(.*\)$/, "")) || AD2.label;
  // "Majors you haven't met" filters the notable list against the canon. Matching on qid alone
  // misses the common case where the canon holds a SPECIFIC painting (e.g. Haystacks, midday) but
  // the notable list carries the SERIES / generic qid (Haystacks). So also match by normalised
  // title: exact, prefix (canon specifies a base title), or series-stem containment. women→woman
  // so "Woman/Women in the Garden" unify. Kept strict enough that e.g. Irises ≠ Vase with Irises.
  const normT = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\bwomen\b/g, "woman").replace(/\bmen\b/g, "man")
    .replace(/\b(series|study|no\s*\d+)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const canonQids = new Set(works.map(w => w.qid).filter(Boolean));
  const canonT = works.map(w => normT(w.title)).filter(Boolean);
  const isMet = (n) => {
    if (canonQids.has(n.qid)) return true;
    const nt = normT(n.title); if (nt.length < 4) return false;
    const series = /\bseries\b/i.test(n.title);
    return canonT.some(ct => ct === nt
      || (nt.length >= 5 && (ct.startsWith(nt + " ") || nt.startsWith(ct + " ")))
      || (series && (ct.includes(nt) || nt.includes(ct))));
  };
  // + never a canon work at all (2026-12-17): a notable row whose qid IS in the canon is either theirs
  // (already on the wall above) or filed under someone else — Picasso's list carried Monet's The
  // Magpie (Q4429116), which is canon and met. Neither belongs under "majors you haven't met".
  const unmet = (AD2.notable || []).filter(n => !isMet(n) && !(n.qid && (WORK_BY_QID[n.qid] || CANON_QIDS().has(n.qid))));
  // cleaned + deduped, and each one links onto the wall filtered to that style. Keyed off the id
  // rather than works[0] so an artist with nothing hung yet still shows their movements.
  const movements = movsOf({ artistId });
  // "met at …" names only museums where a work of theirs is MET (2026-12-17, see metHere): 169 of
  // 774 artists counted a venue reached only through a wish-list or unsure work
  const venues = [...new Set(works.flatMap(metVenueIds))].map(id => MUS_BY_ID[id]).filter(Boolean);
  const floored = works.filter(isFloored).length;
  const loved = works.filter(isLoved).length;
  const liked = works.filter(isLiked).length;
  // A CHIP ONLY WHEN IT HAS MEMBERS (Fuad 2026-09-10). An artist with nothing floored would
  // otherwise get a ★ that empties his wall, which reads as a bug rather than as an answer; the
  // row should only ever offer questions this artist can answer. `all` is exempt — it is the way
  // back — and if `all` is all that would be left, `live` is false and no row renders at all: a
  // filter row with one dead button is worse than no filter row.
  const aRow = {
    marks: MARK_FILTERS.filter(([v]) => works.some(w => markPass(w, v))),
    status: STATUS_FILTERS.filter(([v]) => works.some(w => statusPass(w, v))),
    read: works.some(hasReadPass),
    tour: works.some(hasTourPass),
  };
  aRow.live = aRow.marks.length + aRow.status.length + (aRow.read ? 1 : 0) + (aRow.tour ? 1 : 0) > 0;
  const aFiltOn = !!(aMarks.size || aStatus.size || aRead || aTour);
  const aWorks = (() => {
    let out = works;
    if (aMarks.size) out = out.filter(w => [...aMarks].some(k => markPass(w, k)));
    if (aStatus.size) out = out.filter(w => [...aStatus].some(k => statusPass(w, k)));
    if (aRead) out = out.filter(hasReadPass);
    // ⤢ ANDs against ✦ — a tour is a subset of a read, so both lit means "of the read ones, the
    // ones I walked". Not memoised on purpose: both predicates read lazy globals, and a useMemo
    // here would need useLazyGen()'s counter in its deps to avoid the stale-chip bug.
    if (aTour) out = out.filter(hasTourPass);
    return out;
  })();
  return (
    <div className="cv-artist">
      {/* COMPRESSED to the museum header's grammar (Fuad 2026-08-19). It used to stack four
          blocks — dates, movements, stats — each with its own margin, so the header ran deep
          before a single work appeared. Now: title, ONE sub line, and a row of chips, with the
          portrait moved right and bottom-aligned like the museum postcard. Movements stay
          clickable, as chips rather than a prose run. */}
      <div className="cv-a-head">
        <div className="cv-a-head-main">
          <h1 className="cv-a-name">{name}</h1>
          <div className="cv-a-meta">{[
            AD2.born ? `${AD2.born}–${AD2.died || ""}` : "",
            AD2.desc ? AD2.desc.replace(/\s*\(\d{4}[–-]?\d{0,4}\)$/, "") : "",
          ].filter(Boolean).join(" · ")}</div>
          <div className="cv-a-chips">
            <span className="cv-a-chip">{works.length} in your canon</span>
            {floored > 0 && <span className="cv-a-chip">★ {floored} peaked</span>}
            {loved > 0 && <span className="cv-a-chip">♥ {loved} loved</span>}
            {liked > 0 && <span className="cv-a-chip"><ThumbIcon /> {liked} liked</span>}
            {venues.length > 0 && <span className="cv-a-chip" title={venues.map(v => v.name).join(", ")}>
              met at {venues.length === 1 ? venues[0].name.replace(/\s*\(.*\)$/, "") : `${venues.length} museums`}</span>}
          </div>
          {/* the read sits INSIDE the header block, under the chips: it is context for the name
              above it, not a section of its own. Most artists have none and the header simply
              ends at the chips. */}
          {ARTIST_READ[artistId] && <p className="cv-a-read">{ARTIST_READ[artistId]}</p>}
          {/* MOVEMENTS LAST, BELOW THE READ (Fuad 2026-08-22). A first pass used CSS order to
              push them to the end of the chip row, which was not far enough — that row sits above
              the read, so they were still ahead of it. These are links OUT to the wall rather than
              facts about this artist, so they belong after everything that describes him. Their own
              row, because that is the only way to get below the read. */}
          {movements.length > 0 && (
            <div className="cv-a-chips cv-a-movrow">
              {movements.map(m => (
                <button key={m} className="cv-a-chip cv-a-chip-mov" onClick={() => go("wall", movSlug(m))}
                  title={`see every work on the wall by artists working in ${m}`}>{m}</button>
              ))}
            </div>
          )}
        </div>
        {AD2.image && <img className="cv-a-face" src={proxied(AD2.image)} data-orig={AD2.image} onError={unproxy} alt={name} />}
      </div>
      <div className="cv-a-secl">In your canon</div>
      {aRow.live && (
        <div className="cv-mus-filters cv-a-filters">
          {/* "all" is never hidden and never conditional — it is the way back out */}
          <button className="cv-mus-filt" data-on={!aFiltOn} title={`every work by ${name} in the canon`}
            onClick={() => aSet(() => { setAMarks(new Set()); setAStatus(new Set()); setARead(false); setATour(false); })}>all</button>
          {aRow.marks.map(([v, word, glyph, tip, phoneGlyph]) => (
            <button key={v} className={"cv-mus-filt" + (glyph === false ? " cv-f-bare" : "")} data-on={aMarks.has(v)} title={tip}
              onClick={() => aSet(() => setAMarks(st => toggleInSet(st, v)))}>
              <MarkFace word={word} glyph={glyph} phoneGlyph={phoneGlyph} />
            </button>
          ))}
          {aRow.marks.length > 0 && aRow.status.length > 0 && <span className="cv-filt-div" aria-hidden="true" />}
          {aRow.status.map(([v, label]) => (
            <button key={v} className="cv-mus-filt" data-on={aStatus.has(v)} title={label}
              onClick={() => aSet(() => setAStatus(st => toggleInSet(st, v)))}>
              <span className="cv-f-full">{label}</span>
              <span className="cv-f-tiny"><EyeIcon state={STATUS_ICON[v]} /></span>
            </button>
          ))}
          {(aRow.read || aRow.tour) && <span className="cv-filt-div" aria-hidden="true" />}
          {aRow.read && (
            <button className="cv-mus-filt" data-on={aRead} title="has a read — a written close reading of the work"
              onClick={() => aSet(() => setARead(v => !v))}>
              <span className="cv-f-full">✦ has a read</span><span className="cv-f-tiny">✦</span>
            </button>
          )}
          {aRow.tour && (
            <button className="cv-mus-filt" data-on={aTour} title="has a study tour — a walked close reading of the surface"
              onClick={() => aSet(() => setATour(v => !v))}>
              <span className="cv-f-full">⤢ tour</span><span className="cv-f-tiny">⤢</span>
            </button>
          )}
          {aFiltOn && <span className="cv-mus-filt-n">{aWorks.length} of {works.length}</span>}
        </div>
      )}
      {/* FILTER FIRST, THEN SLICE — the pager pages the filtered wall, not the canon behind it */}
      <StableWall works={aWorks.slice(0, wallN)} className="cv-wall cv-a-wall" go={go} />
      {aWorks.length === 0 && <p className="cv-a-filt-none">Nothing of theirs matches that.</p>}
      {aWorks.length > wallN && (
        <div className="cv-more" ref={moreRef}>
          <button type="button" onClick={() => { moreTop.current = null; moreOff.current = true; setWallN(n => n + 32); }}>
            show 32 more · {aWorks.length - wallN} to go
          </button>
        </div>
      )}
      {unmet.length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">Their majors you haven't met</div>
          {/* deliberately unpaginated (Fuad 2026-08-22): the unmet list IS the destination —
              cutting it short hides exactly what this section exists to surface */}
          {((slice) => (
            <div className="cv-a-unmet">
              {slice.map(n => {
                const q = queuedQids.has(n.qid);
                return (
                  <div className="cv-a-unmet-item" key={n.qid}>
                    {/* same rule as the museum page: open ours in the Reader, peek at the rest
                        in place rather than shipping the visitor off to Wikidata */}
                    {/* titles through hlTitle (2026-12-17): a bare Q-number is not a title */}
                    {WORK_BY_QID[n.qid]
                      ? <a href={`#/work/${WORK_BY_QID[n.qid].id}`} title={hlTitle(n)}>
                          <LazyImg src={n.img} alt={hlTitle(n)} />
                          <span>{hlTitle(n)}{n.year ? ` · ${n.year}` : ""}</span>
                        </a>
                      : <a href="#" onClick={e => { e.preventDefault(); setPeek(n); }} title={`${hlTitle(n)} — look closer`}>
                          <LazyImg src={n.img} alt={hlTitle(n)} />
                          <span>{hlTitle(n)}{n.year ? ` · ${n.year}` : ""}</span>
                        </a>}
                    <button type="button" className="cv-a-unmet-add" data-q={q} disabled={q}
                      title={q ? "queued for the By Your Artists deck" : "add to the By Your Artists deck"}
                      onClick={() => queueMajor(n)}>{q ? "queued ✓" : "+ deck"}</button>
                  </div>
                );
              })}
            </div>
          ))(unmet)}
        </React.Fragment>
      )}
      {(AD2.similar || []).length > 0 && (
        <React.Fragment>
          <div className="cv-a-secl">Who's next — kin, teachers, students</div>
          <div className="cv-a-kin">
            {AD2.similar.slice(0, 8).map(s2 => {
              const inCanon = Object.entries(AD.artists).find(([k, v]) => v.qid === s2.qid);
              return inCanon
                ? <a key={s2.qid} className="cv-a-kin-chip" data-in="true" href={"#/artist/" + inCanon[0]}>{s2.label}<i>in your canon</i></a>
                : <a key={s2.qid} className="cv-a-kin-chip" href={"https://www.wikidata.org/wiki/" + s2.qid} target="_blank" rel="noopener noreferrer">{s2.label}{s2.desc ? <i title={s2.desc}>{clipWords(s2.desc, 40)}</i> : null}</a>;   /* word-boundary cut + "…" (2026-12-17) */
            })}
          </div>
        </React.Fragment>
      )}
      {AD2.qid && <div className="cv-r-links" style={{ padding: "18px 0 0" }}>
        <a href={`https://www.wikidata.org/wiki/${AD2.qid}`} target="_blank" rel="noopener noreferrer">Wikidata ↗</a>
      </div>}
      <HighlightPeek item={peek} onClose={() => setPeek(null)} />
    </div>
  );
}

// deterministic hue from a string, for the fallback avatar when an artist has no web photo
const strHue = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
const initialsOf = (name) => name.split(/\s+/).map(s => s[0]).filter(c => /[A-Za-zÀ-ÿ]/.test(c || "")).slice(0, 2).join("").toUpperCase();

function Artists({ go }) {
  const rows = useMemo(() => {
    const by = {};
    for (const w of WORKS.map(enrich)) {
      if (!w.artistId) continue;
      // the row's name is the artist page's heading (2026-12-17, see artistNameOf), not the first work's spelling
      const r = (by[w.artistId] = by[w.artistId] || { id: w.artistId, name: artistNameOf(w.artistId) || w.artist.replace(/\s*\(.*\)$/, ""), n: 0, fl: 0, lk: 0 });
      r.n++; if (isFloored(w)) r.fl++; if (softMark(w)) r.lk++;
    }
    // RANKED BY WORKS (Fuad 2026-10-02: "always lists the artists with highest amount of works").
    // The old order (floored x3 + liked) let a single floored work outrank an artist with dozens;
    // the marks now only break ties, then the name keeps equal counts in a stable order.
    // "Unknown" (anonymous works) is a bucket, not an artist — it stays on the page but sorts last.
    return Object.values(by).sort((a, b) => (a.id === "unknown") - (b.id === "unknown") || b.n - a.n || (b.fl * 3 + b.lk) - (a.fl * 3 + a.lk) || a.name.localeCompare(b.name));
  }, []);
  return (
    <div className="cv-artists">
      <p className="cv-deck-sum">{rows.length} artists in the canon, ranked by how many of their works it holds.</p>
      <div className="cv-artgrid">
        {rows.map(r => {
          const a = AD.artists[r.id] || {};
          const life = a.born ? `${a.born}–${a.died || ""}` : (a.desc ? a.desc.replace(/\s*\(\d{4}[–-]?\d{0,4}\)$/, "") : "");
          return (
            <button className="cv-artblob" key={r.id} onClick={() => go("artist", r.id)} title={r.name}>
              <span className="cv-artblob-face" data-empty={a.image ? "false" : "true"}
                style={a.image ? undefined : { background: `hsl(${strHue(r.id)} 34% 52%)` }}>
                {a.image
                  ? <LazyImg className="cv-artblob-photo" src={a.image} alt="" />
                  : <i>{initialsOf(r.name)}</i>}
                {r.fl > 0 && <b className="cv-artblob-star">★{r.fl}</b>}
              </span>
              <span className="cv-artblob-name">{r.name}</span>
              {life && <span className="cv-artblob-life">{life}</span>}
              <span className="cv-artblob-n">{r.n} work{r.n > 1 ? "s" : ""}{r.lk ? ` · ♡${r.lk}` : ""}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ——— Phase 4a: the painterly map (mockup 2b) — every museum pinned where it stands,
// sized by canon works; the trip strip below groups dated visits by year. Land geometry
// is rotation's simplified equirect world, copied (apps stay self-contained).
// CITY RADIUS IS LOGARITHMIC, CAPPED (Fuad 2026-08-22, fifth pass on map busy-ness). The old
// sqrt curve gave Paris (176 met works) a 12-unit world radius — rendered at half that is
// still 6 units, and Paris sits ~3.5 units from the Channel: the BUBBLE itself covered
// northern France, so its halo could only ever start "beyond the country". log2 compresses
// the giants (176 → ~5.1, 50 → ~4.1, 10 → ~3.0) while barely touching one-work towns, and
// the hard cap keeps every bubble smaller than a small country. ONE canonical helper — the
// halo seeding, dot eviction, branch and render all read it; keep them agreeing.
const cityRad = (n) => (n ? Math.min(5.2, 1.2 + Math.log2(1 + n) * 0.52) : 1.1);
// ——— WORLD-MAP LEADER LAYOUT (Fuad 2026-08-25, third report on this feature: "the lines are the
// same length around cities and overlapping with points over other lines" / "branching lines can
// vary in length and don't need to symmetrically go all around a city" / "worth taking a look at
// copying the pattern" from the city-entry view "how it branches off to institutions and artworks").
// The two previous attempts reasoned about the layout without measuring it and were wrong twice; the
// lesson (in .dtmp/map-leaders-v3) is that this is now MEASURED headlessly against the real data
// before it ships. What the numbers said about the layout this replaces, at the resting world view:
// TOKYO drew ten leaders at ONE length, and the median city drew a near-even 360-degree fan — the
// sunburst Fuad has now objected to three times.
//
// This ports the CITY-ENTRY pattern he likes (relaxFan seed + declutterLeaders, further down in
// MapView) to the world map, with GLOBAL collision avoidance instead of the city view's per-city one:
//   1. SEED each halo like the city view — a golden-angle spiral out of the bubble, biased toward
//      open space, relaxed dot-against-dot so siblings pack to ONE SIDE with distinct bearings, never
//      a full 360 ring. Each dot also carries a GRADUATED REST length (staggered by ordinal), so a
//      fan reads as varied lengths, EARNED BY ROOM: a halo alone on its coast fans out; one buried in
//      the dense European cluster keeps its leaders tight, because that is where reaching would
//      collide ("especially if they appear to end up colliding with surrounding branches").
//   2. DECLUTTER globally like the city view — every leader keeps its bearing unless it collides, and
//      length is the free variable, priced as deviation from that per-dot rest. A conflicted dot
//      reaches, shortens or re-angles to clear a dot / leader / bubble of ANY neighbour; NOTHING
//      prices angular evenness, so a city bunches to one side freely.
// Measured before -> after on the four overlaps Fuad named, resting frame (Z0=0.5): 74 -> 123, with
// distinct leader lengths 42 -> 401 (Tokyo 1 -> 10). The resting frame is the WORST case — at any
// deeper zoom the dots shrink in map units while geography holds, so at Z0=0.25 it is 85 -> 84. The
// residual clutter is the objectively dense Netherlands/Rhineland/N.France cluster (Cologne,
// Rotterdam, Amsterdam, Utrecht, Ede, Lille, Douai), where the cities sit a few map units apart and
// no length can keep every dot off every neighbour — that is geography, not a solver miss.
//
// Inputs are plain data (nothing global); .dtmp/map-leaders-v3/layout.js is a byte-parallel copy the
// harness runs, so the metrics above are of THIS code, not an approximation of it.
//   halos:   [{ list:[{w,venue}], x, y, r, city, far, cap }]  (r = bubble radius, world units)
//   bubbles: [{ x, y, r }] world units — every bubble a dot must clear (a dot MAY sit on its OWN)
//   opt:     { Z0, dotMul, rank }   (Z0 = zoom*dotZoom of the frame being solved)
// Returns nodes: [{ e, city, key, bx, by, rim, rad, ang, out, x, y, far }] — ang the solved bearing,
// out the solved length in RENDERED DOT RADII above the RENDERED rim (the currency the renderer draws
// in, so a leader rides the zoom with the dot it dodges).
function layoutWorldLeaders(halos, bubbles, opt) {
  const Z0 = opt.Z0, dotMul = opt.dotMul, rank = opt.rank;
  const dotR0 = 2.1 * Z0 * dotMul;             // a resting halo dot's rendered radius
  const HALF = 0.25;                            // half a leader's stroke
  // reach band in dot-radii above the rendered rim. MIN is the resting nub (dot touching its bubble);
  // REST is where an unconflicted dot parks so a quiet halo still visibly emerges; MAX bounds a dodge
  // and the neighbourhood search (raising it costs mount time quadratically).
  const MINOUT = 0.3, REST = 0.7, MAXOUT = 3.6, GA = 2.399963;
  // FAR-HALO REACH SCALING (Fuad 2026-09-01): unvisited venues with fewer connections get
  // shorter leaders — 1 conn ×0.5, 3 ×0.67, 5 ×0.75, asymptoting toward 1.
  const cityPts = halos.map(h => ({ x: h.x, y: h.y }));
  const nodes = [];
  for (const h of halos) {
    const list = [...h.list].sort((a, b) => rank(b.w) - rank(a.w)).slice(0, h.cap);
    if (!list.length) continue;
    const rimR = h.r * Z0 * dotMul;
    // seed bearing points at OPEN SPACE (away from the nearest neighbours) so a sparse halo leans
    // into empty map — the one-sided fan of the city view, not a spoke due east.
    let openAng = -Math.PI / 2;
    { let vx = 0, vy = 0;
      for (const o of cityPts) { const dx = h.x - o.x, dy = h.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < 0.01 || d2 > 40000) continue; vx += dx / d2; vy += dy / d2; }
      if (vx || vy) openAng = Math.atan2(vy, vx);
    }
    // ROOM MODULATES REACH. Variance is earned by free space: `room` is 1 in the open and eases hard
    // toward 0 as near neighbours pile up (the dense European mass runs crowd 4-8). It scales both the
    // base reach and the per-ordinal spread, so a crowded halo rests near the rim and an open one fans.
    let crowd = 0;
    for (const o of cityPts) { const d = Math.hypot(h.x - o.x, h.y - o.y); if (d > 0.01 && d < 12) crowd += (12 - d) / 12; }
    const room = 1 / (1 + 1.7 * crowd);
    const baseOut = MINOUT + room * (REST - MINOUT);
    // SEED on a tight golden-angle spiral just off the rim, relaxed in 2D against one another exactly
    // as relaxFan does, so every sibling gets a DISTINCT BEARING — the descent then spends length, and
    // never pulls two siblings out along one radial. Only the bearing is read back; the length is set
    // to the graduated rest. Angle from the seed, length from the descent, cleanly separated.
    const pts = list.map((e, i) => {
      const a = openAng + i * GA, r = rimR + dotR0 * (MINOUT + 0.32 * Math.sqrt(i));
      return { e, i, x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r,
               rad: (rank(e.w) === 2 ? 2.1 : 1.7) * Z0 * dotMul };
    });
    const floorR = rimR + dotR0 * MINOUT;
    const clearB = (p) => { let ex = p.x - h.x, ey = p.y - h.y, e = Math.hypot(ex, ey) || 0.001; if (e < floorR + p.rad) { p.x = h.x + ex / e * (floorR + p.rad); p.y = h.y + ey / e * (floorR + p.rad); } };
    for (let pass = 0; pass < 16; pass++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], min = a.rad + b.rad + 0.35 * dotR0;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= min) continue; if (d < 0.001) { dx = Math.cos(i) * 0.5; dy = Math.sin(i) * 0.5; d = Math.hypot(dx, dy); }
        const push = (min - d) / d / 2; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
      for (const p of pts) clearB(p);
    }
    for (const p of pts) clearB(p);
    // FOURTEENTH PASS (Fuad 2026-08-26: "vary the branches' length distance more, they don't
    // all have to be that long"). The graduated rest gave siblings NEAR-EQUAL reach at low
    // ordinals — visible sameness. Each dot now owns a stable factor (hashed off its venue,
    // so it never re-rolls between mounts) spanning 35%–100% of its earned reach: some dots
    // hug the rim as nubs, some fan to the old rest, and the ordinal graduation survives
    // inside the factor. Floor stays MINOUT; the descent still spends length only to dodge.
    const h01 = (s) => { let x = 7; for (let ci = 0; ci < s.length; ci++) x = (x * 31 + s.charCodeAt(ci)) >>> 0; return (x % 1000) / 1000; };
    const farScale = h.far ? 1 - 2 / (h.list.length + 3) : 1;
    for (const p of pts) {
      const vary = 0.35 + 0.65 * h01(String((p.e && p.e.venue) || p.i));
      const restOut = Math.min(MAXOUT, MINOUT + (baseOut - MINOUT + room * 0.45 * Math.sqrt(p.i)) * vary * farScale);
      const dx = p.x - h.x, dy = p.y - h.y;
      const seedOut = Math.max(MINOUT, Math.min(restOut, (Math.hypot(dx, dy) - rimR) / dotR0));
      nodes.push({ e: p.e, city: h.city, key: h.x + "|" + h.y, bx: h.x, by: h.y, rim: rimR,
                   rad: p.rad, ang: Math.atan2(dy, dx), out: seedOut, restOut, far: h.far, x: 0, y: 0 });
    }
  }
  const place = (n) => { const r = n.rim + dotR0 * n.out; n.x = n.bx + Math.cos(n.ang) * r; n.y = n.by + Math.sin(n.ang) * r; };
  for (const n of nodes) place(n);
  const segD = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - (ax + t * dx), ey = py - (ay + t * dy); return Math.sqrt(ex * ex + ey * ey);
  };
  const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const crosses = (ax, ay, bx, by, cx, cy, dx, dy) =>
    ((side(cx, cy, dx, dy, ax, ay) > 0) !== (side(cx, cy, dx, dy, bx, by) > 0)) &&
    ((side(ax, ay, bx, by, cx, cy) > 0) !== (side(ax, ay, bx, by, dx, dy) > 0));
  // per-dot candidate neighbourhood: two dots further apart than the sum of their max reaches can
  // never interact. A dot's OWN siblings ARE candidates — a free bearing lets two of one city meet,
  // and a sibling's leader is what a shortened dot most often lands on.
  const bubR = bubbles.map(b => ({ x: b.x, y: b.y, r: b.r * Z0 * dotMul }));
  const maxReachOf = (n) => n.rim + dotR0 * MAXOUT + n.rad;
  const cand = nodes.map(() => []);
  const bubCand = nodes.map(() => []);
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i], ra = maxReachOf(a);
    for (let j = 0; j < nodes.length; j++) {
      if (j === i) continue; const b = nodes[j];
      if (Math.hypot(a.bx - b.bx, a.by - b.by) < ra + maxReachOf(b)) cand[i].push(j);
    }
    for (const b of bubR) {
      if (Math.abs(b.x - a.bx) < 1e-6 && Math.abs(b.y - a.by) < 1e-6) continue;   // own bubble is allowed
      if (Math.hypot(a.bx - b.x, a.by - b.y) < ra + b.r) bubCand[i].push(b);
    }
  }
  // WHAT A CANDIDATE COSTS. Collisions are weighted an order above the length price, so clearing an
  // overlap is always worth a longer or re-angled leader (the request in as many words). A dot on a
  // foreign LEADER is charged hardest and in both directions — the smear Fuad named; a dot on a DOT
  // next, it kills a click target. Every term is a flat charge PLUS overlap depth, so the solver has a
  // slope to walk, not a cliff. The length price alone decides between two equally-clear positions and
  // there pulls the dot to its graduated rest (pulling IN priced harder than reaching OUT, so a
  // trapped dot tucks under a neighbour's leader rather than spears past it). No term prices evenness.
  // GRAZE (Fuad 2026-08-25: "shorten lines that are about to overlap other lines"). A leader that does
  // not overlap but passes within GRAZE of a neighbour's leader or dot is charged too, so a near-miss
  // is a cost the solve will pay a shorter leader to avoid — not just a true crossing. The charge
  // ramps from 0 at GRAZE clearance up to W_GRAZE at zero clearance, so it hands off smoothly to the
  // overlap terms and never double-counts (it fires only in the gap OUTSIDE the overlap threshold).
  const W_LINE = 40, W_DOT = 24, W_CROSS = 22, W_BUB = 24, W_GRAZE = 10, LEN = 1.1, REACH = 0.55;
  const GRAZE = 0.9 * dotR0;                 // clearance under which a near-miss is charged
  const graze = (clear) => clear < GRAZE ? W_GRAZE * (1 - clear / GRAZE) : 0;
  const costParts = (ni, x, y, out) => {
    const n = nodes[ni];
    const dOut = out - n.restOut;
    const lenC = dOut >= 0 ? REACH * dOut : LEN * (-dOut);
    let col = 0; const t1 = n.rad + HALF;
    for (const j of cand[ni]) {
      const o = nodes[j];
      const dx = x - o.x, dy = y - o.y, rr = n.rad + o.rad, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < rr) col += W_DOT * (1 + (rr - dd) / dotR0); else col += graze(dd - rr);
      const dOnO = segD(x, y, o.bx, o.by, o.x, o.y);
      if (dOnO < t1) col += W_LINE * (1 + (t1 - dOnO) / dotR0); else col += graze(dOnO - t1);
      const t2 = o.rad + HALF, oOnMe = segD(o.x, o.y, n.bx, n.by, x, y);
      if (oOnMe < t2) col += W_LINE * (1 + (t2 - oOnMe) / dotR0); else col += graze(oOnMe - t2);
      if (o.key !== n.key && crosses(n.bx, n.by, x, y, o.bx, o.by, o.x, o.y)) col += W_CROSS;
    }
    for (const b of bubCand[ni]) {
      const dx = x - b.x, dy = y - b.y, rr = b.r + n.rad, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < rr) col += W_BUB * (1 + (rr - dd) / dotR0); else col += graze(dd - rr);
    }
    return [col, lenC];
  };
  const costAt = (ni, x, y, out) => { const p = costParts(ni, x, y, out); return p[0] + p[1]; };
  // COORDINATE DESCENT on (length, bearing). Length is the primary lever (the city-view move); the
  // bearing opens up only for a dot that actually COLLIDES, so an off-rest but clear dot keeps the
  // one-sided bearing the seed handed it. Length offsets are RELATIVE to this dot's rest. Moving one
  // dot changes only the pairs its own cost sums, so the solve is monotone and can never return worse
  // than the seed. A DIRTY SET keeps the tail passes to a few dozen dots, not a full re-sweep.
  const DOUT = [0, -0.25, 0.25, -0.4, 0.4, -0.7, 0.7, -1.1, 1.1, -1.6, 1.6, 2.2, 2.9];
  // SHORTEN-FIRST clearing ladder (Fuad 2026-08-25: shortening should be "the first move tried" for
  // a leader about to overlap). Pure shortenings, shallowest first, tried BEFORE the mixed line
  // search — so a conflicted or grazing dot clears by pulling in when it can, and only reaches out
  // or re-angles when no shortening clears. It stops at the first offset that drops the collision to
  // zero, which is the SHORTEST clearing length by construction (the ladder deepens monotonically).
  const SHORT = [-0.2, -0.35, -0.55, -0.8, -1.1, -1.5, -2.0, -2.6];
  const JA = [0, 0.06, -0.06], JO = [0.25, -0.25, 0.6, -0.6];
  const SWEEP = 32;
  const clampO = (o) => o < MINOUT ? MINOUT : o > MAXOUT ? MAXOUT : o;
  let dirty = nodes.map(() => true);
  for (let pass = 0; pass < 9; pass++) {
    const moved = [];
    for (let ni = 0; ni < nodes.length; ni++) {
      if (!dirty[ni]) continue;
      const n = nodes[ni], a0 = n.ang, o0 = n.out;
      const cp = costParts(ni, n.x, n.y, n.out);
      let bA = n.ang, bO = n.out, bC = cp[0] + cp[1];
      const seedCol = cp[0];
      const tryAt = (a, o) => { o = clampO(o); const r = n.rim + dotR0 * o;
        const c = costAt(ni, n.bx + Math.cos(a) * r, n.by + Math.sin(a) * r, o);
        if (c < bC - 1e-9) { bC = c; bA = a; bO = o; } };
      // SHORTEN FIRST: if the incumbent collides or grazes, walk the shorten ladder and take the
      // first length that clears it (collision to ~0) at the same bearing. Preferring the shortest
      // clearing length over lengthening or re-angling is exactly the city-view's opportunistic
      // shortening — so when it succeeds we COMMIT to it and skip the reach line search + bearing
      // sweep below, which (pricing a reach cheaper than a pull-in) would otherwise trade the short
      // clearing leader for a longer one. If no shortening clears, the general search still runs.
      let cleared = false;
      if (seedCol > 1e-9) {
        for (const d of SHORT) {
          const o = clampO(n.restOut + d), r = n.rim + dotR0 * o;
          const cx = n.bx + Math.cos(n.ang) * r, cy = n.by + Math.sin(n.ang) * r;
          const cp2 = costParts(ni, cx, cy, o);
          if (cp2[0] < 1e-9) { const c = cp2[0] + cp2[1]; if (c < bC - 1e-9) { bC = c; bA = n.ang; bO = o; cleared = true; } break; }
        }
        n.ang = bA; n.out = bO; place(n);
      }
      if (!cleared) for (const d of DOUT) tryAt(n.ang, n.restOut + d);   // length line-search, about rest
      n.ang = bA; n.out = bO; place(n);
      if (seedCol > 1e-9 && !cleared) {
        // a conflicted dot gets the full RING SWEEP on the first two passes — that is where a boxed-in
        // dot escapes to the open side, a move a small nudge cannot make, and the wedge it needs often
        // only appears once its neighbours (still moving on pass 0) have settled on pass 1. Later
        // passes only refine; the dirty set keeps the second sweep cheap.
        if (pass < 2) for (let s = 1; s < SWEEP; s++) for (const d of DOUT)
          tryAt(n.ang + s / SWEEP * Math.PI * 2, n.restOut + d);
        else for (const j of JA) tryAt(n.ang + j, n.out);
        n.ang = bA; n.out = bO; place(n);
        for (const d of DOUT) tryAt(n.ang, n.restOut + d);
        n.ang = bA; n.out = bO; place(n);
        for (const j of JA) for (const f of JO) tryAt(n.ang + j, n.out + f);
        n.ang = bA; n.out = bO; place(n);
      }
      if (n.ang !== a0 || n.out !== o0) moved.push(ni);
    }
    if (!moved.length) break;
    const nd = nodes.map(() => false);
    for (const ni of moved) { nd[ni] = true; for (const j of cand[ni]) nd[j] = true; }
    dirty = nd;
  }
  return nodes;
}
// The map's visited-city bubbles: one per city, at the works-weighted centroid of its museums,
// lightly relaxed. Lifted verbatim out of MapView's mount memo (2026-12-16) so Portrait can resolve
// the chase's cities through the same bubbles the map folds them into — see wishPlace below.
const MAP_P = (lat, lng) => [(lng + 180) / 360 * 1000, (90 - lat) / 180 * 500];
function mapVisitedCities() {
  const P = MAP_P;
  const counts = {};
  for (const w of WORKS) for (const id of (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt || w.at])) if (id) counts[id] = (counts[id] || 0) + 1;
  const byCity = {};
  for (const m of MUSEUMS) {
    const d = AD.museums[m.id] || {}; if (d.lat == null) continue;
    const [x, y] = P(d.lat, d.lng);
    // `cc` rides along so a district folded onto this bubble can inherit the country as well as
    // the name — see the wish-list fold below, which used to keep the district's own country.
    const c = (byCity[m.city] = byCity[m.city] || { city: m.city, cc: m.country || "", xs: 0, ys: 0, k: 0, wxs: 0, wys: 0, wk: 0, n: 0, museums: [] });
    const n = counts[m.id] || 0; c.xs += x; c.ys += y; c.k++; c.n += n;
    // works-weighted accumulator: the anchor is pulled toward the museums that actually
    // hold the canon (min weight 1 so coordinate-only venues still register), so the bubble
    // sits on the loved-works mass rather than a plain geometric mean of every pin.
    const wt = n + 1; c.wxs += x * wt; c.wys += y * wt; c.wk += wt;
    c.museums.push({ id: m.id, name: m.name.replace(/\s*\(.*\)$/, ""), x, y, n });
  }
  // x/y = the single TRUE anchor (works-weighted centroid). The default bubble, the branch
  // root, the viewBox framing AND the museum fan all read this one point → every layer
  // diverges from exactly the same place (root cause of the old "emanates elsewhere" drift:
  // the bubble used the plain mean while relaxation then nudged it, so the branch fanned from
  // a spot the eye never saw). We keep ax/ay = this anchor and never let relaxation move it.
  const arr = Object.values(byCity).map(c => ({ ...c, x: c.wxs / c.wk, y: c.wys / c.wk }));
  // light relaxation only — cities rarely collide; radii are small and drift is hard-clamped to
  // 5 units so a city can never leave its spot even where two are close (e.g. European neighbours).
  for (const c of arr) { c.ox = c.x; c.oy = c.y; }
  const rOf = c => cityRad(c.n);
  for (let it = 0; it < 30; it++) {
    let moved = false;
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
      const a = arr[i], b = arr[j], min = rOf(a) + rOf(b) + 0.6;
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= min) continue; if (d < 0.01) { dx = 0.5; dy = 0.3; d = Math.hypot(dx, dy); }
      const push = (min - d) / d / 2; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push; moved = true;
    }
    for (const c of arr) { c.x += (c.ox - c.x) * 0.3; c.y += (c.oy - c.y) * 0.3; const ex = c.x - c.ox, ey = c.y - c.oy, e = Math.hypot(ex, ey); if (e > 5) { c.x = c.ox + ex / e * 5; c.y = c.oy + ey / e * 5; } }
    if (!moved) break;
  }
  const map = {}; for (const c of arr) map[c.city] = c;
  return { list: arr, byCity: map };
}
// WHERE A WANTED WORK GOES — the city resolution the map's pilgrimage layer runs for every work
// still to see, lifted out of MapView's wish memo (2026-12-16) so Portrait's "waiting in N cities"
// is the map list's city count by construction (they read 229 vs 213 while Portrait counted raw
// P131 names). `cities` is mapVisitedCities(). Returns the pieces MapView's loop uses; `cKey` is the
// key of the to-see list's city row, null for a work with no city at all.
const MAP_FOLD_R = 1.0;   // ~40 km in map units; see FAR CITIES in MapView
// P131 sometimes names an administrative entity nobody would put on an envelope
// ("Khamovniki District" is the Tretyakov's corner of Moscow). Only the handful that
// actually appear in the data; everything else keeps its honest name.
const CITY_ALIAS = { "Khamovniki District": "Moscow", "Glasgow City": "Glasgow", "Aberdeen City": "Aberdeen", "City of Edinburgh": "Edinburgh" };
function wishPlace(w, cities) {
  const nearVisited = (x, y) => {
    for (const c of cities.list) if (Math.hypot(x - c.ox, y - c.oy) < MAP_FOLD_R) return c;
    return null;
  };
  const mid = (Array.isArray(w.seenAt) ? w.seenAt[0] : w.seenAt) || w.at;
  const home = homeOf(w);
  const m = mid ? MUS_BY_ID[mid] : (home && home.museumId ? MUS_BY_ID[home.museumId] : null);
  const venueName = m ? m.name.replace(/\s*\(.*\)$/, "") : (home ? home.name : null);
  const rawCity = m ? m.city : (home ? home.city : null);
  const cityName = CITY_ALIAS[rawCity] || rawCity;
  const hasCoords = !m && home && home.lat != null;
  const [hx, hy] = hasCoords ? MAP_P(home.lat, home.lon) : [0, 0];
  const fold = (cityName && cities.byCity[cityName]) || (hasCoords ? nearVisited(hx, hy) : null);
  const rawCc = (m && m.country) || (home && home.country) || "";
  // THE LIST MUST NAME THE CITY THE MAP NAMES (Fuad 2026-09-14: "St Petersburg is displayed on
  // map but not showed under Russia on the list"). Wikidata P131 often returns a DISTRICT rather
  // than a city — "Leninsky City District" for a Saint Petersburg venue, the way "Khamovniki
  // District" stands for Moscow — and the MAP already resolves that: `fold` either name-matches
  // a visited city or folds by proximity, and the bubble is drawn under fold.city. The list keyed
  // on the unfolded name instead, so one and the same work showed on the map as Saint Petersburg
  // and in the list as Leninsky City District, under a Russia that appeared to hold nothing else.
  // Take the folded identity — name AND country — wherever the map found one.
  const cityLabel = fold ? fold.city : cityName;
  const cc = (fold && fold.cc) || rawCc;
  const cKey = cityLabel ? cityLabel + (cc ? ", " + String(cc).toUpperCase() : "") : null;
  return { m, home, venueName, cityName, hasCoords, hx, hy, fold, cityLabel, cc, cKey };
}
function MapView({ go, city: urlCity, part }) {
  const world = window.CANVAS_WORLD || null;
  // pilgrimage disclosure state: which cities are open, plus the two folded tails
  const [openCountry, setOpenCountry] = useState(() => new Set());
  const [openCity, setOpenCity] = useState(() => new Set());
  const [showUnplaced, setShowUnplaced] = useState(false);
  const toggleCity = (k) => setOpenCity(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const toggleCountry = (k) => setOpenCountry(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });
  // FIX 6 (Fuad 2026-07-25): on a phone the dots are tiny and the labels illegible, so make the
  // dots bigger — a VISUAL/hit-area multiplier applied to the rendered radii only (positions are
  // already collision-relaxed in map units, so we don't touch the layout, just paint fatter dots).
  // 1.7 -> 2.4 (map audit 2026-12-16, 12): at 344px the map is 320px wide, a third of the
  // desktop's pixels per map unit, and 1.7 still drew work dots 1.1px across and the biggest city
  // 3.2px. `narrow` also gives the phone its own, taller frame (see AR / HOME below).
  const [narrow] = useState(() => !!(typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(max-width: 620px)").matches));
  const dotMul = narrow ? 2.4 : 1;
  const P = MAP_P;
  const coordOf = (id) => { const d = AD.museums[id] || {}; return d.lat == null ? null : P(d.lat, d.lng); };
  const landPath = useMemo(() => (world && world.land ? world.land.join(" ") : ""), []);
  // ONE bubble per CITY at its true location (Fuad 2026-07-14). Per-museum pins overlapped badly,
  // and any anti-overlap relaxation that separated a city's 5–6 museums dragged them off the real
  // city (capitals "didn't match"). A city sits exactly where it is (cities are far apart → no
  // overlap) and BRANCHES to its museums → loved/liked works on click. Works are aggregated so the
  // bubble is sized by the whole city's canon, and each city keeps its museum list for the branch.
  // The build itself lives in mapVisitedCities() (above MapView) so Portrait can resolve the chase's
  // cities with the very code the map runs (Portrait audit 2026-12-16, 3).
  const cities = useMemo(() => mapVisitedCities(), []);
  // pilgrimage layer: wish ("to see") works you're still chasing. FIX 2 (2026-07-17): these pink ♥
  // dots used to fan from the holding MUSEUM's raw coordinate (coordOf(mid)) with a plain golden-angle
  // spiral and NO collision pass — so a) they emanated from a point that is NOT the city bubble (the
  // bubble sits on the works-weighted city anchor, offset from any single museum), and b) at a shared
  // venue several ♥ seeds landed on top of each other. Now each city's wishes fan out of that SAME
  // city-bubble anchor and run through a relaxation pass identical in spirit to relaxFan, so the ♥
  // dots share the city bubble's parent and never overlap. (Only shown in the all-cities view; during
  // focus the museum work-fans take over.)
  const { wishMarkers, wishCityReach, wishFar, wishFarByKey, wishTotals, wishCountries, wishCities, wishUnplaced, wishList } = useMemo(() => {
    const wishes = WORKS.map(enrich).filter(isUnseen);
    // WHERE A WANTED WORK GOES ON THE MAP (2026-08-19). It used to key off seenAt — the venue Fuad
    // stood in — which for a work he has NOT seen is empty by definition. After the photo import
    // that meant 1,007 of 1,094 fell into one "location TBC" bucket and drew no marker at all.
    // Now the anchor is the work's HOME (P195): the city it lives in, whether or not he has been
    // there. seenAt is still honoured first for the handful of wishes that carry one (a work met
    // at one venue but wanted at another), then home fills the rest in.
    const byCity = {}, byMus = {};
    // TRIP-PLANNER SHAPE (Fuad 2026-08-20). Keyed by institution the list ran to 323 groups, 174 of
    // them holding a single work — a median group size of 1, which is why it read as endless scroll.
    // You do not travel to a museum, you travel to a CITY and walk between its museums, so the city
    // is the outer level and the institution the inner one.
    const cityGroups = new Map(), unplacedWishes = [];
    // FAR CITIES (Fuad 2026-08-22: "map out the other galleries I haven't been to"). Until now a
    // wanted work only reached the MAP if its home city already had a visited bubble — the ~500
    // works homed in cities never walked fell through to the text list and drew nothing. Those
    // cities now become their own bubbles. Placement is name-match first, then a PROXIMITY FOLD:
    // P131 often names a district rather than the city ("Quartier Saint-Merri" for the Pompidou,
    // "Altstadt-Nord" for Museum Ludwig), and taking the name literally would ghost a second
    // bubble on top of the visited city it belongs to. Anything anchoring within FOLD_R (~40 km)
    // of a visited bubble joins that bubble — comfortably under any two real cities on this map.
    // The fold itself (alias, name match, FOLD_R proximity) lives in wishPlace() above MapView, so
    // Portrait counts the chase's cities with this exact code (Portrait audit 2026-12-16, 3).
    const farMap = new Map(), FOLD_R = MAP_FOLD_R;
    for (const w of wishes) {
      const place = wishPlace(w, cities);
      const { home, venueName, cityName, hasCoords, hx, hy, fold } = place;
      // list key: the institution that houses it, so the text list reads as an itinerary
      const key = venueName ? (cityName ? cityName + " — " + venueName : venueName) : "home unknown";
      (byMus[key] = byMus[key] || []).push(w);
      if (fold) {
        (byCity[fold.city] = byCity[fold.city] || { c: fold, list: [] }).list.push({ w, venue: venueName });
      } else if (cityName && hasCoords) {
        const fk = cityName + "|" + (home.country || "");
        let f = farMap.get(fk);
        if (!f) { f = { key: fk, city: cityName, cc: String(home.country || "").toUpperCase(), n: 0, wxs: 0, wys: 0, venues: new Map() }; farMap.set(fk, f); }
        f.n++; f.wxs += hx; f.wys += hy;
        let v = f.venues.get(venueName);
        if (!v) { v = { name: venueName, x: hx, y: hy, list: [] }; f.venues.set(venueName, v); }
        v.list.push(w);
      }
      // the list's city: the folded identity — name AND country (Fuad 2026-09-14, see wishPlace)
      const { cityLabel, cc, cKey } = place;
      if (cityLabel) {
        let c = cityGroups.get(cKey);
        if (!c) { c = { key: cKey, city: cityLabel, cc: String(cc || "").toUpperCase(), n: 0, floored: 0, venues: new Map() }; cityGroups.set(cKey, c); }
        c.n++; if (w.floored || w.favorite) c.floored++;
        const vn = venueName || "elsewhere in the city";
        if (!c.venues.has(vn)) c.venues.set(vn, []);
        c.venues.get(vn).push(w);
      } else unplacedWishes.push(w);
    }
    // FAR BUBBLES SIT AT THEIR TRUE COORDINATES, FULL STOP (Fuad 2026-08-22, third report:
    // Genoa in the sea, after Helsinki and Bordeaux). Two rounds of "gentler" collision
    // relaxation both lost to the same fact: at deep zoom even a 1.2-unit clamp is ~6px of
    // displacement, and for a coastal city the sea starts at 0. These bubbles are 3-4px marks;
    // two of them overlapping is cosmetically harmless and honestly TRUE (the cities are that
    // close), while a bubble off its coastline is false. So: no eviction, no mutual push, no
    // spring, no clamp — geography, verbatim. Density is handled where it can be, honestly:
    // z-order (far paints above the big visited discs, so a Fontainebleau stays visible at the
    // rim of Paris), the fisheye lens, and zoom. Do not reintroduce a relaxation here.
    const farRad = (f) => 1.1 + Math.sqrt(f.n) * 0.55;
    const visRad = (c) => cityRad(c.n);
    // MERGE overlapping far entries: Wikidata P131 can return different district names for
    // venues in the same city (e.g. "Sant Martí" and "Barcelona"), producing separate bubbles
    // at nearly identical coordinates. Absorb any far entry within FOLD_R of an earlier one.
    const farRaw = [...farMap.values()].map(f => ({
      ...f, x: f.wxs / f.n, y: f.wys / f.n, venues: [...f.venues.values()],
    }));
    // sort largest first so the primary city name wins
    farRaw.sort((a, b) => b.n - a.n);
    const farList = [];
    for (const f of farRaw) {
      const host = farList.find(h => Math.hypot(h.x - f.x, h.y - f.y) < FOLD_R);
      if (host) {
        host.n += f.n; host.venues.push(...f.venues);
        // re-centre on the merged works-weighted centroid
        host.wxs += f.wxs; host.wys += f.wys;
        host.x = host.wxs / host.n; host.y = host.wys / host.n;
      } else {
        farList.push(f);
      }
    }
    for (const f of farList) { f.r = farRad(f); }
    const farByKey = {}; for (const f of farList) farByKey[f.key] = f;
    const markers = [];
    // HALO CAP (Fuad 2026-08-19: zoom and pan went "slightly weird"). Anchoring wanted works on
    // their HOME collection took the halo from 87 markers to 1,303 — roughly 2,600 SVG nodes, each
    // rebuilding a fresh path string on every frame of a zoom or pan. New York alone drew 175 dots,
    // Paris 143, which is both unaffordable and unreadable: at that density no individual dot can
    // be told apart or aimed at. Each city now shows its strongest few, LOVED first, and the true
    // total lives on the bubble's tooltip and in the list below the map, which is where you would
    // actually read it. The collision relaxation is O(n²) per city, so this makes mount cheaper too.
    // Far cities cap lower (6): 118 of the 206 hold a single work anyway, and the far layer plus
    // its halos must stay lighter than the lived layer both visually and per frame.
    const HALO_CAP = 10, FAR_HALO_CAP = 6;
    const halosOf = [];
    for (const entry of Object.values(byCity)) {
      const c = entry.c;
      entry.total = entry.list.length;
      halosOf.push({ list: entry.list, cap: HALO_CAP, x: c.x, y: c.y, r: visRad(c), city: c.city, far: false });
    }
    for (const f of farList) {
      const flat = f.venues.flatMap(v => v.list.map(w => ({ w, venue: v.name })));
      halosOf.push({ list: flat, cap: FAR_HALO_CAP, x: f.x, y: f.y, r: f.r, city: f.city, far: true });
    }
    // every bubble a halo dot must clear: the visited cities AND the far ones. Solved in the RESTING
    // world frame (Z0 = dotZoom = bubZoom = 0.5 at the world view) because that is the frame Fuad
    // looks at and the worst case for overlap — see the layoutWorldLeaders header. dotMul is the
    // phone hit-area multiplier; the solve honours it so a fat-dot phone map stays non-overlapping.
    const bubbles = [...cities.list.map(c => ({ x: c.x, y: c.y, r: visRad(c) })),
                     ...farList.map(f => ({ x: f.x, y: f.y, r: f.r }))];
    const cityReach = new Map();
    const solved = layoutWorldLeaders(halosOf, bubbles, { Z0: 0.5, dotMul, rank: unseenRank });
    for (const n of solved) {
      const dotR0 = 2.1 * 0.5 * dotMul;
      // markers carry the SOLVED bearing (ringAng) and length (leadOut); `ring: 0` keeps fanAt on the
      // polar branch (it reads ringAng/leadOut, never a ring radius). x/y are the resting rendered dot
      // centre — dead to the halo renderer since fanAt rebuilds from bearing+length, but still what
      // the degenerate-marker guard reads, so it stays honest. cityScale = 1: the solve placed
      // full-size dots, so nothing shrinks them at render (the old per-city halo-shrink is gone —
      // length and bearing do that job per dot now).
      markers.push({ w: n.e.w, x: n.x, y: n.y, bx: n.bx, by: n.by, city: n.city, venue: n.e.venue,
        far: n.far, keepR: n.rim / (0.5 * dotMul), ring: 0, ringAng: n.ang, leadOut: n.out, cityScale: 1 });
      // the halo's reach in dot radii above the rim, so the city label clears the fringe
      cityReach.set(n.city, Math.max(cityReach.get(n.city) || 0, n.out + n.rad / dotR0));
    }
    // The old resting map ran a global bubble-eviction + dot-separation pass HERE, over mk.x/mk.y.
    // It was already dead (fanAt rebuilds a halo dot from its bearing and length, never mk.x/mk.y)
    // and is now removed: layoutWorldLeaders solves dot-off-bubble and dot-off-dot globally as part
    // of its cost, so mk.x/mk.y arrive already clear and only feed the degenerate-marker guard.
    // The text list is already keyed by institution, so it reads as an itinerary: the places
    // holding the most wanted works come first, and "home unknown" sinks to the bottom.
    // per-city totals BEFORE the halo cap, so the bubble can state what the dots no longer show
    const totals = {};
    for (const [city, entry] of Object.entries(byCity)) totals[city] = entry.total;
    // RANKED BY TRIP VALUE, not alphabetically and not purely by volume. Floored leads, because
    // those are the works you would actually cross a border for — New York holds the most wanted
    // works of anywhere (151) and exactly one of them floored him, which volume alone would have
    // put at the top of the page. Volume breaks the tie.
    const sortedCities = [...cityGroups.values()].map(c => ({
      ...c,
      venues: [...c.venues.entries()]
        .map(([name, list]) => ({ name, list: list.slice().sort((a, b) => unseenRank(b) - unseenRank(a) || String(a.title).localeCompare(String(b.title))) }))
        .sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name)),
    })).sort((a, b) => b.floored - a.floored || b.n - a.n || a.city.localeCompare(b.city));
    // COUNTRY above city (Fuad 2026-08-20). 235 cities roll up to 39 countries, which is how a trip
    // is actually decided — pick the country, then see which of its cities earn the detour. It also
    // retires the "Elsewhere" fold: a city holding one work is now simply near the bottom of an
    // already-collapsed country, so nothing has to be hidden by hand.
    const ccMap = new Map();
    for (const c of sortedCities) {
      let e = ccMap.get(c.cc);
      if (!e) { e = { cc: c.cc, name: countryName(c.cc), n: 0, floored: 0, cities: [], places: [] }; ccMap.set(c.cc, e); }
      e.n += c.n; e.floored += c.floored; e.cities.push(c);
    }
    // HAND-AUTHORED PLACES JOIN THEIR COUNTRY (Fuad 2026-09-14). They first rendered as a separate
    // block below the list, then briefly with their own country headings — which produced "two
    // polands now, the second is at the bottom of the list", because Poland already had a group up
    // top. A country is a country: CANVAS_PILGRIMAGE entries belong INSIDE the existing one, beside
    // its cities, not in a parallel list keyed the same way. They carry no works, so they add
    // nothing to the counts and cannot reorder anything.
    for (const pl of (window.CANVAS_PILGRIMAGE || [])) {
      const cc = String(pl.country || "").toUpperCase();
      let e = ccMap.get(cc);
      if (!e) { e = { cc, name: countryName(cc), n: 0, floored: 0, cities: [], places: [] }; ccMap.set(cc, e); }
      e.places.push(pl);
    }
    // Halo separation and the per-dot free bearing/length solve used to live here (the
    // cityScale halo-shrink and the LEADER LENGTH AND BEARING solve). Both are now folded into
    // layoutWorldLeaders above, which solves bearing and length per dot against every neighbour in
    // one place — so there is no separate cityScale (dots render full size, the solve accounts for
    // it) and no second solve here. cityReach was filled at the marker build above.
    const sortedCountries = [...ccMap.values()]
      .sort((a, b) => b.floored - a.floored || b.n - a.n || a.name.localeCompare(b.name));
    return {
      wishCountries: sortedCountries,
      wishMarkers: markers,
      // the city label reads the halo's MEASURED reach (dot radii above the rim), which is exactly
      // as tall as the solved fan actually stands — no longer estimated from a ring count.
      wishCityReach: cityReach,
      wishFar: farList,
      wishFarByKey: farByKey,
      wishTotals: totals,
      wishCities: sortedCities,
      wishUnplaced: unplacedWishes.sort((a, b) => unseenRank(b) - unseenRank(a) || String(a.title).localeCompare(String(b.title))),
      wishList: Object.entries(byMus).sort((a, b) =>
        (a[0] === "home unknown") - (b[0] === "home unknown") || b[1].length - a[1].length),
    };
    // dotMul joins the deps because the varied-length solve reasons about RENDERED sizes and
    // dotMul is one of them. It is a useState with no setter — a mount-time media-query read that
    // never changes — so this can never actually re-run the memo; it is here so the dependency is
    // honest rather than implied.
  }, [cities, dotMul]);
  const trips = useMemo(() => {
    const by = {};
    for (const m of MUSEUMS) for (const v of (m.visits || [])) {
      const y = String(v).match(/^(~?)(\d{4})/); if (!y) continue;
      if (!visitEligible(String(v), m.country)) continue;
      (by[y[2]] = by[y[2]] || new Set()).add(m.city);
    }
    return Object.entries(by).map(([y, s]) => [y, [...s]]).filter(([, c]) => c.length).sort((a, b) => b[0] - a[0]);
  }, []);
  // EXHIBITIONS VISITED (Fuad 2026-11-22: "between the timeline and the list of countries … with
  // hyperlinks to a wall that filters by those exhibitions"). Dates pass the same visitEligible gate as
  // the trip strip; a show whose dates are unrecorded still lists, undated, at the foot.
  const shows = useMemo(() => {
    const n = {}; for (const w of WORKS) if (w.exhibition) n[w.exhibition] = (n[w.exhibition] || 0) + 1;
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    // A show with no work logged still lists, just without the wall link.
    return EXHIBITIONS.filter(x => MUS_BY_ID[x.venue]).map(x => {
      const m = MUS_BY_ID[x.venue];
      const days = (x.visits || []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && visitEligible(d, m.country)).sort();
      // One date per show, the first visit (Fuad 2026-12-09: repeat visits listed every date).
      const first = days[0] || "";
      const when = first ? (([y, mo, dd]) => +dd + " " + MON[+mo - 1] + " " + y)(first.split("-")) : "";
      return { ...x, n: n[x.name] || 0, first, when, venueName: m.name.replace(/\s*\(.*\)$/, ""), city: m.city };
    }).sort((a, b) => (b.first || "").localeCompare(a.first || "") || a.name.localeCompare(b.name));
  }, []);

  // zoom + pan: the viewBox is state; wheel zooms toward the cursor, drag pans. Marker/label sizes
  // are multiplied by k = vb.w/880 so they stay a constant size on screen at any zoom. The wheel is
  // bound NON-passively via the DOM (React's onWheel is passive → the page used to scroll instead)
  // and every view change is coalesced to ONE state commit per animation frame (a wheel burst can't
  // trigger a re-render storm on the big land path — the earlier crash/VRAM spike).
  // A PHONE'S FRAME (map audit 12). The desktop frame crops the poles (y 40-420 of a world that
  // runs 0-500), which at 320px wide made a strip 138px tall. A phone shows the whole height of the
  // world instead - the same 880 units across in a 0.6 frame, 320x192px - so a region the map is
  // flown to has room above and below it.
  const AR = narrow ? 0.6 : 380 / 880;
  const HOME = narrow ? { x: 60, y: -14, w: 880, h: 528 } : { x: 60, y: 40, w: 880, h: 380 };
  const svgRef = React.useRef(null);
  const drag = React.useRef(null);
  const raf = React.useRef(0);
  const [vb, setVb] = useState(HOME);
  // ——— VIEW MODEL REWRITE (Fuad 2026-08-27, after the third gesture regression). The old
  // design kept the pending view in vbRef but ALSO reassigned vbRef from the render body, so
  // any unrelated re-render mid-gesture (lens, hover, the grow animation) stomped the target
  // back to the stale rendered frame — the zoom-in "jumps then corrects itself" bug. And the
  // preview was a CSS pixel transform on the <svg> itself, a second coordinate system that
  // had to be kept in sync with the SVG-user-unit render by hand. New contract, one system:
  //   vbRef       = the TARGET view. Written ONLY by preview()/commit(). Never in render.
  //   renderedRef = what React last rendered, recorded in a pre-paint layout effect.
  //   preview(v)  = set target + express (rendered → target) as a user-unit transform on the
  //                 inner <g> — same math the viewBox commit performs, so commit == preview
  //                 by construction and there is nothing to "correct".
  //   flush()     = render the target (gesture end / programmatic).
  // The svg element itself is never transformed, so getBoundingClientRect is always clean.
  const vbRef = React.useRef(HOME);
  const renderedRef = React.useRef(HOME);
  const gestG = React.useRef(null);
  const [hover, setHover] = useState(null);
  const k = vb.w / 880;
  // THE SIZE LAWS GLIDE (Fuad 2026-12-16: "the stepped resize as the zooming in stops is
  // distracting"). Two things depend on zoom. Holding a mark at a constant size on screen is `k`,
  // and the gesture preview already keeps that exact every frame (--cv-ik). But the LAWS - dots and
  // bubbles at half size on the world view and full size from 2.5x, the halo's reach, the label
  // size and which labels show - were also read straight off `k`, and `k` only changes when a
  // burst commits: every ~two wheel notches, and once more 160 ms after the wheel stops. Each
  // commit snapped all of them to their new values at once - the step. The laws now read `kz`,
  // which follows `k` over 260 ms: at the commit itself nothing changes size (kz is still the old
  // value), then the marks ease to where they belong. `k` stays the truth for everything else.
  const [kz, setKz] = useState(k);
  const kzA = React.useRef({ cur: k, from: k, to: k, t0: 0, raf: 0 });
  React.useEffect(() => {
    const a = kzA.current; if (Math.abs(a.to - k) < 1e-6) return;
    a.from = a.cur; a.to = k; a.t0 = performance.now();
    if (a.raf) cancelAnimationFrame(a.raf);
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { a.cur = k; a.raf = 0; setKz(k); return; }
    const tick = (now) => {
      const p = Math.min(1, (now - a.t0) / 260), e = 1 - Math.pow(1 - p, 3);
      a.cur = a.from + (a.to - a.from) * e; setKz(a.cur);
      a.raf = p < 1 ? requestAnimationFrame(tick) : 0;
    };
    a.raf = requestAnimationFrame(tick);
  }, [k]);
  React.useEffect(() => () => { if (kzA.current.raf) cancelAnimationFrame(kzA.current.raf); }, []);
  const sameVb = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  const applyPreview = () => {
    const g = gestG.current; if (!g) return;
    const el = svgRef.current;
    const r0 = renderedRef.current, t = vbRef.current;
    // FLUID MARKER SIZE (Fuad 2026-08-28: "resizing map... has a delayed font size and dot
    // size change — I'd like this to be more fluid"). The preview scales the whole gesture <g>
    // by kk = r0.w/t.w in user units; markers/labels were multiplied by k = vb.w/880 to hold a
    // CONSTANT screen size, but k only updates at commit — so mid-burst every dot and label rode
    // the preview scale and SNAPPED to the right size only at settle. We now hand the markers the
    // INVERSE of the preview scale as a CSS var (--cv-ik = t.w/r0.w = 1/kk), and their class
    // counter-scales them around their own centres per frame (canvas.css). One preview grows the
    // content, the same var shrinks the marks back to constant screen size — zero React renders,
    // no snap. This is also why it's seamless across the commit: this same applyPreview runs from
    // the post-commit layout effect (vb dep, below), so the var lands in lockstep with each flush.
    if (sameVb(r0, t)) { g.removeAttribute("transform"); if (el) el.style.setProperty("--cv-ik", "1"); return; }
    const kk = r0.w / t.w;
    g.setAttribute("transform", `translate(${r0.x - kk * t.x} ${r0.y - kk * t.y}) scale(${kk})`);
    // computed directly, NOT calc(1 / var(--kk)): division-by-a-var in CSS calc() has poor support.
    if (el) el.style.setProperty("--cv-ik", String(t.w / r0.w));
  };
  const flush = () => { if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; setVb(vbRef.current); }); };
  const preview = (next) => { vbRef.current = next; applyPreview(); };
  const commit = (next) => { vbRef.current = next; applyPreview(); flush(); };
  // THE VIEW STAYS ON THE WORLD (map audit 10). Nothing used to limit a pan - four long drags
  // left an empty frame - and zooming out stopped at full width wherever the last pointer had
  // been, off to one side ("-145 -144 880 380"), with the reset button already gone. Every
  // gesture's next view now passes through here: the world (0-1000 x 0-500) must cover at least
  // half the frame; full width IS home; and on the way out (`out`) the view leans toward home
  // from 560 units wide, so the last notches glide there instead of jumping.
  const fitVb = (v, out) => {
    const w = Math.min(880, Math.max(35, v.w)), h = w * AR;
    if (w >= 880) return HOME;
    let x = v.x, y = v.y;
    if (out) { const u = Math.max(0, (w - 560) / 320), e = u * u; x += (HOME.x - x) * e; y += (HOME.y - y) * e; }
    x = Math.max(-w / 2, Math.min(1000 - w / 2, x)); y = Math.max(-h / 2, Math.min(500 - h / 2, y));
    return { x, y, w, h };
  };
  React.useLayoutEffect(() => { renderedRef.current = vb; applyPreview(); }, [vb]);
  // ONE NAME PER PATCH OF MAP (map audit 8). The lens brings up the name of every city inside it,
  // and over Europe that was 36 names printed on top of each other (407 overlapping pairs). After
  // each render the names are walked nearest-the-pointer first (biggest city first when nothing is
  // hovered) and any name that would land on one already kept is hidden. Measured, not modelled:
  // the boxes are the rendered ones, so it holds at every zoom and under the lens.
  React.useLayoutEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const ls = [...svg.querySelectorAll("text.cv-city-lbl")];
    for (const t of ls) t.style.visibility = "";
    if (ls.length < 2) return;
    const items = ls.map(t => ({ t, p: +t.getAttribute("data-pri"), b: t.getBoundingClientRect() })).sort((a, b) => a.p - b.p);
    const kept = [];
    for (const it of items) {
      const b = it.b;
      if (kept.some(q => b.left < q.right + 3 && q.left < b.right + 3 && b.top < q.bottom + 1 && q.top < b.bottom + 1)) it.t.style.visibility = "hidden";
      else kept.push(b);
    }
  });
  // ——— cursor magnifier (fix 4, reworked 2026-07-17). SCALE-ONLY: the pointer is tracked in MAP
  // units (lens) and every bubble within LENS_R grows with a smooth cosine falloff (up to LENS_MAG
  // at the cursor), labels fade in and the nearest raises z-order — but POSITIONS STAY STATIC. The
  // earlier version also displaced nodes radially OUTWARD from the pointer, which made a bubble flee
  // the cursor as you approached (an anti-magnet). Static overlap is already handled by relaxFan, so
  // approaching a bubble now simply grows it → easier to hit. On touch there is no hover, so the
  // lens is driven by a tap that also nudges a semantic zoom step toward the tapped point.
  const [lens, setLens] = useState(null);           // { x, y } in map units, or null
  const lensRaf = React.useRef(0);
  const LENS_R = 26;                                 // magnifier radius, map units (scales with zoom via vb)
  const LENS_MAG = 2.1;                              // peak size multiplier at the cursor
  const LENS_SPREAD = 0.16;                          // (historic) how far the lens PARTED a cluster
  const LENS_PULL = 0.10;                            // how far it now draws one in — see `fish`
  const LENS_GRAB = 1.0;                             // extra size in the innermost third — makes small dots catchable
  // FAN SCALING (Fuad 2026-08-19: "the branches out from the big circles should decrease as I zoom
  // in"). Marker positions are solved ONCE, in world units, by a collision relaxation far too
  // expensive to re-run per frame for ~1,300 dots. So the solved offset from the city anchor is
  // simply re-scaled at render: k is vb.w/880, which shrinks as you zoom, so the fan contracts
  // toward its bubble and the halo stops sprawling across a zoomed-in view. Clamped so the dots
  // never collapse INTO the bubble at extreme zoom, and never overreach when zoomed out.
  // Floor 0.28 → 0.16 (Fuad 2026-08-22: "the branching needs to be shorter" once zoomed in);
  // ceiling 1.15 → 0.8 ("the longest lines are still too long") → 0.4 (third pass, same day:
  // "half the length they are now"). The fan renders at 40% of its solved length; fanAt clamps
  // the contracted offset at the marker's `keep` floor so no dot is ever pulled back inside
  // its own bubble — at this ceiling most dots ride near that floor, which is the point.
  // Both contraction factors are LAWS OF k, hoisted into named functions because the branch
  // declutter (see `declutterLeaders`) has to evaluate them at a k that is not this render's:
  // it runs the instant a city is focused, while the viewBox is still the world view, and has to
  // reason about the frame the focus effect is about to commit. One definition each, no drift.
  const FAN_K_AT = (kk) => Math.max(0.14, Math.min(0.24, kk * 0.24));
  const BRANCH_K_AT = (kk) => Math.max(0.35, Math.min(0.8, kk * 0.8));
  const fanK = FAN_K_AT(kz);
  const fanAt = (mk) => {
    const ox = mk.x - mk.bx, oy = mk.y - mk.by, len = Math.hypot(ox, oy) || 0.001;
    // COLLAR MODEL (Fuad 2026-08-22, sixth line-length pass: "cut pretty much all of them by
    // half again"). The dot keeps its solved ANGLE; its distance is pinned to a tight band just
    // off the rendered rim — floor = rim + rendered dot + a hair, cap = floor + 0.9 — so every
    // leader is a short whisker no matter how far the collision solver pushed the dot in world
    // units. Dense small cities may bead-overlap at rest; the fisheye parts them under the
    // cursor, and short-beats-separated is the owner's consistently chosen trade.
    // seventh pass (Fuad: "even shorter, probably by another half — way too long and
    // overlapping"): the collar sits ON the rim (dot centre at rim + 60% of dot radius, so
    // the dot visibly touches its bubble) and the band is 0.45 — leaders are nubs now.
    // Eighth pass (Fuad 2026-08-22: "further reduced in length, another half"): band 0.45 →
    // 0.22, so the leaders that still cleared the collar floor halve again.
    // Ninth pass (Fuad 2026-08-24: "reduce the length of the connected lines even further, we
    // need to avoid overlapping lines and dots — Paris begin to overlap with Dijon"). The
    // failure is no longer inside one city but BETWEEN neighbouring ones: a big city's halo
    // reaching far enough to touch its neighbour's. Band 0.22 → 0.11 and the fan ceiling
    // 0.32 → 0.24, which pulls the longest leaders in from both directions. He confirmed the
    // dot system itself reads right ("looking at Tokyo the dots properly fan out"), so the
    // angles and the collar model stay exactly as they are.
    // ELEVENTH PASS — read the ring assignment instead of rescaling the solved offset (see the
    // RING PACKING note where markers are built). Radius scales with the RENDERED dot size,
    // because that is what decides whether two dots touch: at the world view dots draw at half
    // size so the rings pull in tight, and they open out as you zoom exactly in step with the
    // dots growing. (Superseded by the thirteenth pass below, which keeps the currency and throws
    // away the ring: the claim that "no leader is longer than it has to be" was never true — every
    // leader on a ring was exactly as long as every other leader on that ring.)
    if (mk.ring != null) {
      // UNIT BUG (Fuad 2026-08-24: "the length of the lines is good now but the dot size has
      // decreased, which is wrong"). The previous pass bought shorter leaders by shrinking the
      // dots, which was treating the symptom. The cause: ring pitch was expressed in MAP units
      // (ring * 2.2) while the dot is drawn at 2.1 * k * dotMul * dotZoom, i.e. a constant SCREEN
      // size — two different spaces, so the spacing that was supposed to be "one dot" was not.
      // The dot's real rendered radius is still the unit everything here is measured in.
      const dotR = 2.1 * k * dotMul * dotZoom;         // the dot's radius in MAP units
      const rimR = (mk.keepR || 0) * bubZoom * dotMul;
      // THIRTEENTH PASS — LENGTH IS A FREEDOM, NOT A JITTER (Fuad 2026-08-25: "the lines are the
      // same length around cities and overlapping with points over other lines" / "Again,
      // branching lines can vary in length and don't need to symmetrically go all around a city").
      // The twelfth pass's note here said uneven lengths were deliberate; the rendered output said
      // otherwise — Tokyo drew ten leaders at one length, London three lengths for ten dots — and
      // the reason was this very line: `base` was a per-RING radius shared by every dot on it, and
      // ringVary a small, mostly-zero nudge on top. There is no shared radius any more. `leadOut`
      // is this dot's own distance, in RENDERED DOT RADII above the RENDERED rim, solved at mount
      // against its real neighbours (see LEADER LENGTH AND BEARING ARE BOTH FREE where the markers
      // are built), and `ringAng` is its own bearing, solved in the same place. Dot radii rather
      // than map units so a leader rides the zoom with the dot it is dodging; the rim term is the
      // floor by construction, since leadOut is solved with a positive minimum, so nothing here
      // needs to clamp. The fallback keeps a marker drawable if it somehow reached the renderer
      // unsolved (never in practice — the solver visits every ring marker).
      const r = rimR + dotR * (mk.leadOut != null ? mk.leadOut : 1.1 * (mk.cityScale || 1));
      return [mk.bx + Math.cos(mk.ringAng) * r, mk.by + Math.sin(mk.ringAng) * r];
    }
    const lo = (mk.keepR || 0) * bubZoom * dotMul + 2 * dotZoom * dotMul * 0.6;
    const newLen = Math.min(lo + 0.11, Math.max(lo, len * fanK));
    return [mk.bx + ox / len * newLen, mk.by + oy / len * newLen];
  };
  // WHAT MUST HOLD STILL WHILE THE MAP IS BEING ZOOMED (Fuad 2026-12-17: "when zoomed more in, the
  // dots still tend to jump when locking into the new state"). A gesture previews by scaling the
  // whole group; marks keep their SIZE through it because each counter-scales about its own centre
  // (.cv-cscale). But part of a mark's POSITION is also meant to be constant on screen - a halo
  // dot stands its rim distance (map units, rides the zoom) PLUS a lead of so-many dot radii (k
  // units, constant on screen); a label stands a fixed number of pixels off its bubble - and the
  // preview scaled those parts too, then the commit put them back: 2-5% of a dot's distance (several
  // px once zoomed in, where the distance is 100px and more) and up to 64% of a label's offset, in
  // one frame. Such a mark now counter-scales about the point its constant part is measured FROM
  // (kAbout) instead of about itself, so its offset and its size both hold through the preview and
  // the commit finds everything already where it belongs.
  const fanKPart = (mk) => {
    if (mk.ring == null) return [0, 0];
    const lead = 2.1 * k * dotMul * dotZoom * (mk.leadOut != null ? mk.leadOut : 1.1 * (mk.cityScale || 1));
    return [Math.cos(mk.ringAng) * lead, Math.sin(mk.ringAng) * lead];
  };
  const kAbout = (ox, oy) => ({ transform: `translate(${ox}px, ${oy}px) scale(var(--cv-ik, 1)) translate(${-ox}px, ${-oy}px)` });
  // DOT ZOOM (Fuad 2026-08-22: "the dots can start initially smaller — when zoomed in they can
  // be the size they are"). Halo dots render at 60% in the resting world view and ramp to full
  // size as the viewBox narrows; k = vb.w/880, full size from a 2.5x zoom (k ≤ 0.4) on down.
  // Resting floor 0.5 -> 0.34 (Fuad 2026-08-24: "further halve the line distance"). With dots
  // ring-packed at one diameter's spacing, the halo's reach IS a multiple of the rendered dot
  // size — so at constant dot size the reach cannot be halved without dots touching. Shrinking
  // the resting dot is the only lever that buys distance without reintroducing overlap. Full
  // size from a 2.5x zoom on down, unchanged.
  const dotZoom = Math.max(0.5, Math.min(1, 0.4 / kz));
  // Same idea for the CITY BUBBLES, harder (Fuad, same day: "the large city blobs should be
  // half the size when starting from the furthest" — the resting view was "super busy").
  // Half size at the world view, full from the same 2.5x zoom. Render-only: the world-unit
  // radii still drive halo seeding and dot eviction, which stay conservative.
  const bubZoom = Math.max(0.5, Math.min(1, 0.4 / kz));
  // pull any child toward its parent by the same zoom factor, so the opened branch contracts on
  // zoom exactly as the resting halo does
  const towards = (px, py, x, y) => [px + (x - px) * fanK, py + (y - py) * fanK];
  // MUSEUM FAN — its own factor (Fuad 2026-08-24: "the fan out for those browsed cities should
  // be further away from the main city: the museums sit too close and we're already looking at
  // the map from the context of a city anyway but the artwork dots are spaced out logically").
  // The opened branch is the opposite problem from the resting halo: there you are looking at a
  // continent and long leaders collide with the next city, here you are already inside one city
  // and have the room. So museums get ~2.5x the resting fan while their WORK dots keep the
  // resting spacing, which he signed off on. The focused viewBox is framed from `branch.reach`,
  // measured in uncontracted world units, so a longer museum fan still fits without reframing.
  const branchK = BRANCH_K_AT(kz);
  const towardsBranch = (px, py, x, y) => [px + (x - px) * branchK, py + (y - py) * branchK];
  // LABEL ZOOM (Fuad 2026-08-24: "reduce the text size when zoomed in so close"). Label sizes are
  // multiplied by k, which keeps them a CONSTANT size on screen at every zoom — so as you close
  // in and the dots grow, the names stop being annotation and start being furniture. This shrinks
  // them the deeper you go. Base curve pulled gentler (Fuad 2026-08-25: "the font size is
  // overpowering") — starts lower and eases toward its floor over more of the zoom, so a name is
  // small when it first appears and only grows a little as you close in, never becoming furniture.
  const labelZoom = Math.max(0.5, Math.min(0.82, Math.pow(kz / 0.4, 0.5) * 0.82));
  // LABEL LEVEL-OF-DETAIL (Fuad 2026-08-25: "let the font appear when zooming in closer to the map,
  // as currently the cities even not in-context appear too fast when zooming in"). The old rule
  // showed EVERY city name at one flat k<0.42, so the whole map lit up at once the moment you
  // committed to a region. Now a city's name appears LATER the smaller the city is: the biggest
  // cities (largest bubble) label first, at ~k 0.40; the smallest only once you are genuinely on
  // top of them, at ~k 0.24. cityLabelK returns each city's own threshold from its bubble radius
  // (cityRad spans ~1.1..5.2). The lens still reveals any name under the cursor regardless.
  const cityLabelK = (cr) => 0.24 + Math.min(1, Math.max(0, (cr - 1.1) / (5.2 - 1.1))) * 0.16;
  // FADE, don't pop: a name eases in over the last stretch of zoom before its threshold rather than
  // appearing whole. 1 once k is a hair past the threshold, 0 at/above it, linear across a small band.
  const labelFade = (kk, thr) => Math.max(0, Math.min(1, (thr - kk) / (thr * 0.14)));
  // VIEWPORT CULLING. Zooming and panning felt "weird" (Fuad 2026-08-19) because every halo marker
  // was re-solved and re-serialised into a path string on each frame, whether or not it was on
  // screen — and anchoring works on their home collection had taken the halo from 87 markers to
  // over a thousand. Panning at zoom is exactly the case where most of them are outside the frame.
  // The margin is a generous half-viewport so nothing pops in at the edge mid-drag.
  const inView = (x, y) => {
    const mx = vb.w * 0.5, my = vb.h * 0.5;
    return x >= vb.x - mx && x <= vb.x + vb.w + mx && y >= vb.y - my && y <= vb.y + vb.h + my;
  };
  // a consistently-bowed quadratic between two points. Bow is a fraction of the run's own length
  // so short connectors stay near-straight and long ones arc; the perpendicular is taken in a
  // fixed rotational direction so every branch off a bubble curves the same way.
  const bow = (x1, y1, x2, y2, amt = 0.18, cap = 2.2) => {
    const vx = x2 - x1, vy = y2 - y1, len = Math.hypot(vx, vy) || 1;
    const b = Math.min(len * amt, cap * k);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return `M${x1} ${y1} Q${mx - (vy / len) * b} ${my + (vx / len) * b} ${x2} ${y2}`;
  };
  const lensR = LENS_R * k;
  const setLensThrottled = (p) => { if (lensRaf.current) return; lensRaf.current = requestAnimationFrame(() => { lensRaf.current = 0; setLens(p); }); };
  // magnifier transform for one point: returns [x, y, scale]. Position is unchanged; only scale
  // ramps 1→LENS_MAG as the point nears the cursor (t is a 0..1 nearness ramp, cosine falloff).
  // `r` is the node's own radius in map units (optional). Big bubbles are already easy to hit,
  // and magnifying them by the full LENS_MAG while zoomed out made them balloon over their
  // neighbours and grab the cursor from far away (Fuad 2026-08-13: "too aggressive when you're
  // zoomed out for the biggest location blobs, the small ones are ok"). So the magnification is
  // damped by size: a small dot still gets the full effect, a large city bubble much less.
  // DISPLACEMENT (Fuad 2026-08-19: the branching "feels very inorganic"). Until now the lens only
  // magnified a node's SIZE and left every position untouched, so passing the cursor over a dense
  // cluster made the dots swell into each other instead of opening up — the map stayed rigid while
  // things merely got fatter. A real focus+context lens also PUSHES points radially away from the
  // cursor, so a crowd parts as you move through it and closes again behind you. The push is
  // proportional to the lens radius, which itself shrinks with zoom, so the effect stays the same
  // size on screen at every scale.
  const fish = (x, y, r) => {
    if (!lens) return [x, y, 1];
    const dx = x - lens.x, dy = y - lens.y, d = Math.hypot(dx, dy);
    if (d >= lensR) return [x, y, 1];
    const t = 0.5 + 0.5 * Math.cos(Math.PI * d / lensR);   // 1 at centre → 0 at edge (smooth)
    // NEAR-FIELD GRAB (Fuad 2026-08-19: the small dots are "still a bit hard to get"). The cosine
    // ramp is deliberately gentle across the whole lens, which is right for context but means a
    // dot is only ~2x even when you are almost on it. This second term lives in the innermost
    // third of the lens and is SQUARED, so it stays out of the way until the cursor is genuinely
    // close and then adds real size right where you are aiming. Damped by node size like the main
    // ramp, so it enlarges small dots and barely touches city bubbles.
    const near = Math.max(0, 1 - d / (lensR * 0.34));
    // size damping: full magnification up to ~3 map units, tapering to ~25% by ~12 units
    const damp = r ? Math.max(0.25, Math.min(1, 3 / r)) : 1;
    // The push profile is a SINE, not a falloff: zero at the cursor, peaking half a lens-radius
    // out, back to zero at the rim. The first attempt peaked at the CENTRE, which meant a dot fled
    // fastest exactly as you reached for it (Fuad 2026-08-19: "these escape the mouse cursor").
    // Zero at the centre means whatever you are aiming at holds still while its neighbours step
    // aside — the cluster opens AROUND the target instead of running from it — and zero at the rim
    // still leaves the rest of the map undisturbed.
    // MAGNET, NOT SPREAD (Fuad 2026-08-24: "those dots should behave as slight magnets when
    // interacting with the map"). The sign is now NEGATIVE: neighbours drift TOWARD the cursor
    // instead of stepping aside from it. The profile is unchanged and still earns its shape —
    // zero at the cursor means the dot you are aiming at holds perfectly still (an earlier build
    // peaked at the centre and dots fled the pointer, "these escape the mouse cursor"), and zero
    // at the rim leaves the rest of the map undisturbed. The pull is deliberately weaker than the
    // old push, 0.10 against 0.16: dots are being MAGNIFIED at the same time, so a strong inward
    // pull would collide the very cluster the ring packing was built to keep apart.
    const push = d > 0.001 ? -LENS_PULL * lensR * Math.sin(Math.PI * d / lensR) : 0;
    const ux = dx / (d || 1), uy = dy / (d || 1);
    return [x + ux * push, y + uy * push, 1 + (LENS_MAG - 1) * t * damp + LENS_GRAB * near * near * damp];
  };
  const clientToMap = (cx, cy) => {
    const el = svgRef.current; if (!el) return null; const r = el.getBoundingClientRect(); const v = vbRef.current;
    return { x: v.x + (cx - r.left) / r.width * v.w, y: v.y + (cy - r.top) / r.height * v.h };
  };
  // ——— branching: click a city → it fans out to its museums, and each museum to the loved/liked
  // works you saw there (hover a work for a preview, click to open). Pure geometry in map units;
  // focusing auto-zooms the viewBox to frame the branch. (Fuad 2026-07-14)
  const [focus, setFocus] = useState(null);
  // WHAT AN OPENED CITY SHOWS (map audit 4). It used to show one thing - the works already seen
  // there, loved or liked - under a legend that still said "not yet met", while the city's works
  // still to see (180 in Paris) were in no view of it. An opened walked city now has two faces and
  // a switch between them: "seen" (the default) and "tosee". The face rides the route as its third
  // segment - "#/map/Paris/2" is Paris, still to see - so a reload and Back keep it.
  const mode = part === 2 ? "tosee" : "seen";
  const TOSEE_CAP = 48;   // dots per museum in the "still to see" face; the list below the map has them all
  const preFocusVb = React.useRef(null);
  // ——— collision-relaxed radial fan (fix 2). Seed each child on a golden-angle spiral out of the
  // parent (guarantees an even, non-symmetrical spread that adapts to count), then run a few
  // relaxation passes: children that sit closer than their combined radii shove each other apart
  // and are gently pulled back toward the parent. Longer leader lines are preferred over overlap,
  // so no two bubbles clump. minR keeps the ring off the parent bubble; the result is used for
  // BOTH museums (out of the city) and works (out of each museum).
  // FIX 1 (2026-07-17): the parent-clear clamp is now RADIUS-AWARE. The old clamp pushed a node's
  // CENTRE to minR, ignoring the node's own radius and the parent's — so a fat child seeded at minR
  // still had its disc overlapping (and often sitting on top of) the parent bubble, which is exactly
  // the "stray dot in the centre of the city bubble" the owner saw. Now every node is kept so its
  // EDGE clears the parent bubble by `gap`: dist(center) >= parentR + nodeR + gap, enforced every
  // pass AND once more at the very end so no path can leave a marker under a parent. `parentR`/`gap`
  // come from opt; minR is still the seed ring but the clamp no longer trusts it alone.
  const relaxFan = (px, py, items, opt) => {
    const n = items.length; if (!n) return [];
    const GA = 2.399963;                                       // golden angle (rad) — even fan
    const minR = opt.minR, step = opt.step, sep = opt.sep, rOf = opt.rOf, seedAng = opt.seedAng || 0;
    const parentR = opt.parentR || 0, gap = opt.gap == null ? 1.2 : opt.gap;
    const nodes = items.map((it, i) => {
      const rr = minR + step * Math.sqrt(i);
      const a = seedAng + i * GA;
      return { it, x: px + rr * Math.cos(a), y: py + rr * Math.sin(a), r: rOf(it, i) };
    });
    const clearParent = (nd) => {
      const need = parentR + nd.r + gap;                       // node EDGE must clear the parent bubble
      let ex = nd.x - px, ey = nd.y - py, e = Math.hypot(ex, ey) || 0.001;
      const floor = Math.max(minR, need);
      if (e < floor) { nd.x = px + ex / e * floor; nd.y = py + ey / e * floor; }
    };
    for (let pass = 0; pass < 16; pass++) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = nodes[i], b = nodes[j], min = a.r + b.r + sep;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= min) continue; if (d < 0.001) { dx = Math.cos(i) * 0.5; dy = Math.sin(i) * 0.5; d = Math.hypot(dx, dy); }
        const push = (min - d) / d / 2; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
      }
      for (const nd of nodes) clearParent(nd);                 // radius-aware parent clear, every pass
    }
    for (const nd of nodes) clearParent(nd);                   // final hard guarantee: nothing under the parent
    return nodes;
  };
  // ——— LEADER DECLUTTER (Fuad 2026-08-24: "allow the lines to reduce their lengths if they are to
  // overlap with other lines ... we don't need all to be symmetrical, I do like how the lines and
  // dots branch off when clicking inside a city"). relaxFan above solves DOT versus DOT and has no
  // concept of the segments joining them, which is why an opened city still showed leaders crossing
  // each other and skewering other museums' dots — the dots were all legally spaced, the lines
  // between them were not. The branching is liked and is NOT redesigned here. Every leader keeps
  // its solved ANGLE exactly; the only thing this pass touches is how far along that angle the
  // child sits. The lengths therefore come out DELIBERATELY UNEVEN, and that unevenness is the fix
  // rather than a side effect — he asked for it in as many words. Where two leaders are both spent
  // we accept the overlap instead of bending an angle: a wrong angle is a lie about the geometry,
  // a touching line is only untidy.
  //
  // WHICH SPACE. Solved in RENDERED map units, not the world units relaxFan works in, because the
  // two are not the same picture. A museum draws at city + (m - city) * branchK — a uniform scale
  // about the city, which preserves crossings, so that tier alone could have been solved either
  // way. A WORK does not: it draws at M + (w - M) * fanK where M is the museum's ALREADY-CONTRACTED
  // position (see `towards` and the museum-fan note above), i.e. the vector runs from the contracted
  // parent to the UNcontracted child. That is not a scaled copy of the world-unit fan — it carries
  // an extra outward shove of fanK * (1 - branchK) * |m - city| — so a work leader's on-screen angle
  // and length are genuinely different quantities from its world-unit ones, and a crossing solved in
  // world units would be a crossing nobody can see. So: contract, solve, invert back to world units.
  // The inversion is exact, so the renderer reproduces this layout to the pixel.
  //
  // WHICH k. The contraction depends on k and at the moment a city is focused the live k is still
  // the world view's, so we use the k the focus effect is ABOUT to commit — half = max(28, reach+6),
  // w = 2 * half — measured from the pre-declutter extent. That is an upper bound, since this pass
  // only ever shortens, which leaves the clearances a hair conservative. In practice both laws sit
  // pinned at their FLOOR for any frame you can reach while focused (fanK leaves its floor only
  // above vb.w ~513 and branchK above ~385, while a focused frame is ~60-90 wide), so the solved
  // layout survives zooming unchanged; only the dot radii, which are screen-constant, breathe.
  //
  // A MOVED MUSEUM CARRIES ITS WORKS, rigidly, in the rendered space: the museum's step inward is
  // added to each of its works' raw anchors, which is exactly the amount that leaves fanK * (w - M)
  // — the work's entire rendered leader, angle and length — unchanged, so the sub-fan translates as
  // one body. This is not fussiness. The obvious alternative, letting each work re-derive from the
  // moved museum, does the OPPOSITE of what it sounds like: w is fixed while M steps toward the
  // city, so (w - M) grows and pulling a museum in FLINGS its works outward. The first build of this
  // pass did that and traded two crossings for fifty grazes before the numbers caught it.
  //
  // BEST-OF, NOT LAST. Shortening to clear a CROSSING is monotone — the new segment is a subset of
  // the old, so it cannot invent one — but shortening to clear a GRAZE moves a dot, and a moving dot
  // can wander onto some third line. So every pass is scored (a crossing counts treble a graze) and
  // the best state seen is what gets written back, with the untouched input as pass zero. That makes
  // the whole pass strictly non-worsening: if it cannot beat the layout it was handed, it hands it
  // straight back.
  //
  // Not modelled, on purpose: `grow` (the unfurl tween) and the cursor fisheye, both per-frame and
  // transient, and the bow on each connector — its control offset is capped at 2.2k / 1.4k, well
  // under a dot radius of mid-curve deviation, so the chord is a faithful stand-in and `pad` below
  // pays a little of it back. Runs once per focus change over <15 museums and <100 works, so the
  // O(n²) pair sweep is a few tens of thousands of cheap tests — never per frame.
  const declutterLeaders = (cx, cy, cityR, nodes) => {
    if (!nodes.length) return;
    let ext = cityR + 4;                                       // mirrors the reach loop / focus framing
    for (const nd of nodes) {
      ext = Math.max(ext, Math.hypot(nd.x - cx, nd.y - cy) + nd.mr + 5.2);
      for (const wn of nd.wnodes) ext = Math.max(ext, Math.hypot(wn.x - cx, wn.y - cy) + wn.r);
    }
    const kF = Math.max(28, ext + 6) * 2 / 880;                // the focused frame's k
    const bK = BRANCH_K_AT(kF), fK = FAN_K_AT(kF);
    const cityRr = cityR * 1.55 * kF;                          // the city blob as DRAWN
    const pad = 1.6 * kF;                                      // breathing room, and the bow's slop
    const KEEP = 0.45;                                         // never below this share of natural:
    const PASSES = 10, SHRINK = 0.92;                          // uneven is wanted, collapsed is not
    // One segment per leader. pid/cid are identities, not indices: two segments sharing an endpoint
    // (siblings off one parent, or a museum leader and the works hanging off its far end) meet there
    // by construction and must never be read as a collision. Museum ids are >= 0 and the sentinels
    // negative, so the three identity tests in `rel` cover every such pair.
    const segs = [], wSeg = [], wByM = nodes.map(() => []);
    const mSeg = nodes.map((nd, i) => {
      const dx = (nd.x - cx) * bK, dy = (nd.y - cy) * bK, L = Math.hypot(dx, dy) || 0.001;
      const s = { pid: -1, cid: i, mi: i, work: null, nd, px: cx, py: cy,
                  ux: dx / L, uy: dy / L, len: L, r: nd.mr * kF, x: cx + dx, y: cy + dy };
      s.floor = Math.min(L, Math.max(cityRr + s.r + pad, L * KEEP));
      segs.push(s); return s;
    });
    for (let i = 0; i < nodes.length; i++) for (const wn of nodes[i].wnodes) {
      const s = { pid: i, cid: -2, mi: i, work: wn, r: wn.r * kF * dotMul, wx: wn.x, wy: wn.y,
                  px: 0, py: 0, ux: 1, uy: 0, len: Infinity, floor: 0, x: 0, y: 0 };
      wByM[i].push(s); wSeg.push(s); segs.push(s);
    }
    // a work hangs off its museum's CURRENT rendered spot; its stored length is capped by, and on
    // first call set to, the full leader the renderer would draw
    const placeW = (s) => {
      const m = mSeg[s.mi];
      const dx = (s.wx - m.x) * fK, dy = (s.wy - m.y) * fK, L = Math.hypot(dx, dy) || 0.001;
      s.px = m.x; s.py = m.y; s.ux = dx / L; s.uy = dy / L;
      s.floor = Math.min(L, Math.max(m.r + s.r + pad, L * KEEP));
      s.len = Math.max(s.floor, Math.min(L, s.len));
      s.x = s.px + s.ux * s.len; s.y = s.py + s.uy * s.len;
    };
    const placeM = (s) => {
      const ox = s.x, oy = s.y;
      s.x = cx + s.ux * s.len; s.y = cy + s.uy * s.len;
      const dx = s.x - ox, dy = s.y - oy;                      // the sub-fan rides along, rigidly
      for (const w of wByM[s.mi]) { w.wx += dx; w.wy += dy; placeW(w); }
    };
    for (const s of wSeg) placeW(s);
    const side = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    const crosses = (a, b) => {
      const d1 = side(a.px, a.py, a.x, a.y, b.px, b.py), d2 = side(a.px, a.py, a.x, a.y, b.x, b.y);
      const d3 = side(b.px, b.py, b.x, b.y, a.px, a.py), d4 = side(b.px, b.py, b.x, b.y, a.x, a.y);
      return (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0);
    };
    // a line GRAZING a foreign dot reads as overlap just as loudly as a crossing does
    const grazes = (s, px, py, rad) => {
      const vx = s.x - s.px, vy = s.y - s.py, L2 = vx * vx + vy * vy || 1e-6;
      const t = Math.max(0, Math.min(1, ((px - s.px) * vx + (py - s.py) * vy) / L2));
      return Math.hypot(s.px + vx * t - px, s.py + vy * t - py) < rad;
    };
    const rel = (a, b) => a.pid === b.pid || a.pid === b.cid || a.cid === b.pid;
    const cost = (a, b) => {
      const rad = a.r + b.r + pad;
      return (crosses(a, b) ? 3 : 0) +
             ((grazes(a, b.x, b.y, rad) || grazes(b, a.x, a.y, rad)) ? 1 : 0);
    };
    const score = () => {
      let sc = 0;
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++)
        if (!rel(segs[i], segs[j])) sc += cost(segs[i], segs[j]);
      return sc;
    };
    // the whole solve is two numbers per leader (a length, and for a work the anchor its museum has
    // dragged around), so snapshotting the input costs nothing worth counting
    const capture = () => ({ m: mSeg.map(s => s.len), w: wSeg.map(s => [s.wx, s.wy, s.len]) });
    const restore = (st) => {
      mSeg.forEach((s, i) => { s.len = st.m[i]; s.x = cx + s.ux * s.len; s.y = cy + s.uy * s.len; });
      wSeg.forEach((s, i) => { s.wx = st.w[i][0]; s.wy = st.w[i][1]; s.len = st.w[i][2]; });
      for (const s of wSeg) placeW(s);
    };
    // every pair a move can possibly disturb. Moving a museum drags its sub-fan, so its own works
    // count as part of it; two works of ONE museum are rigid against each other and `rel` skips
    // them anyway, which is what makes this an exact accounting rather than a heuristic.
    const localCost = (s) => {
      let sc = 0;
      const mine = s.work ? [s] : [s, ...wByM[s.mi]];
      for (const p of mine) for (const o of segs) if (o !== p && !rel(p, o)) sc += cost(p, o);
      return sc;
    };
    const move = (s, len) => {
      s.len = len;
      if (s.work) { s.x = s.px + s.ux * s.len; s.y = s.py + s.uy * s.len; } else placeM(s);
    };
    // One step inward, KEPT ONLY IF IT PAYS. placeM's delta is computed from where the museum was,
    // so calling move() with the old length applies the exact inverse translation to the sub-fan —
    // the undo is reversible to the bit, which is what lets us gamble a move and take it back.
    // Accepting ties (<=, not <) is deliberate twice over: a step of 8% rarely clears a conflict on
    // its own, so demanding immediate profit would freeze the solve before it started, and a leader
    // whose overlap cannot be cleared at all still ends up shorter — which is the letter of the
    // request, "reduce their lengths if they are to overlap".
    const tryShrink = (s) => {
      const was = s.len, next = Math.max(s.floor, s.len * SHRINK);
      if (next >= was - 1e-6) return false;                    // already on its floor
      const before = localCost(s);
      move(s, next);
      if (localCost(s) <= before) return true;
      move(s, was); return false;
    };
    const start = capture(), sc0 = score();
    for (let pass = 0; pass < PASSES && sc0 > 0; pass++) {
      const tried = new Set();                                 // one ATTEMPT per leader per pass, so a
      let moved = false;                                       // crowded node can't stampede the solve
      for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
        const a = segs[i], b = segs[j];
        if (rel(a, b) || !cost(a, b)) continue;
        // spend the LONGER one's slack first, and fall through to the other if it has none left or
        // its step didn't pay. If neither can give, the overlap stands: angles win over tidiness.
        for (const t of a.len >= b.len ? [a, b] : [b, a]) {
          if (tried.has(t) || t.len <= t.floor + 1e-6) continue;
          tried.add(t);
          if (tryShrink(t)) { moved = true; break; }
        }
      }
      if (!moved) break;
    }
    if (score() > sc0) restore(start);                         // belt and braces: never ship a regression
    // back to world units. The renderer re-applies exactly the contraction inverted here, so what it
    // paints is what was solved. Museums first: the work write-back reads mSeg's RENDERED x/y, which
    // that loop leaves untouched (it writes to nd, not to the segment).
    for (const s of mSeg) {
      s.nd.x = cx + (s.x - cx) / bK; s.nd.y = cy + (s.y - cy) / bK;
      s.nd.lx = s.nd.x; s.nd.ly = s.nd.y - (s.nd.mr + 4.2);
    }
    for (const s of wSeg) {
      const m = mSeg[s.mi];
      s.work.x = m.x + (s.x - m.x) / fK; s.work.y = m.y + (s.y - m.y) / fK;
    }
  };
  // BOTH FACES ARE BUILT WHEN A CITY OPENS, AND THE FRAME FITS THE LARGER (Fuad 2026-12-16:
  // "flicking between Seen and Still to See causes to rescale the map at times, it shouldn't do
  // that"). The first cut built only the face on show and re-framed on every flick, so two fans of
  // different reach meant two zoom levels for one city. The frame is now set once per city, from
  // whichever face reaches further, and the switch only swaps what is drawn inside it - a zoom or
  // a pan made by hand survives the flick too.
  const buildBranch = (mode) => {
    if (!focus) return null;
    // FAR BRANCH (2026-08-22): a far city opens exactly like a visited one — venues fan out of
    // the bubble, wanted works fan out of each venue. The fan geometry is already synthetic
    // (relaxFan seeds a spiral; even the visited branch never used the museums' true coordinates),
    // so the only real differences are the source lists and that a far venue has no museum page
    // to click through to.
    const isFar = focus.startsWith("far:");
    const cv = isFar ? null : cities.byCity[focus];
    if (!isFar && !cv) return null;
    // a walked city's works still to see: the same city -> venue -> works shape the list below the
    // map is built from. A venue that is one of the city's walked museums keeps its page; the rest
    // are venues not yet walked. Each venue shows its strongest TOSEE_CAP (the lists arrive sorted
    // loved-first) - Washington holds 771 wanted works, most of them in one building.
    const wc = cv ? (wishCities.find(q => q.city === cv.city && q.cc === cv.cc) || wishCities.find(q => q.city === cv.city)) : null;
    const toSeeN = wc ? wc.n : 0;
    const toSee = (cv && mode === "tosee" && wc) ? {
      x: cv.x, y: cv.y, r: cityRad(cv.n), city: cv.city,
      venues: wc.venues.map(v => { const m = cv.museums.find(q => q.name === v.name); return { id: m ? m.id : null, name: v.name, list: v.list.slice(0, TOSEE_CAP), total: v.list.length }; }),
    } : null;
    if (isFar || toSee) {
      const f = isFar ? wishFarByKey[focus.slice(4)] : toSee; if (!f) return null;
      const cityR = f.r;
      const musR = (m) => 3.0 + Math.min(m.n, 8) * 0.16;
      const venues = f.venues.map(v => ({ id: v.id || null, name: v.name, n: v.list.length, list: v.list, total: v.total || v.list.length }));
      const mFan = relaxFan(f.x, f.y, venues, {
        minR: cityR + musR({ n: 0 }) + 0.4, step: 1.3, sep: 1.4, seedAng: -Math.PI / 2,
        parentR: cityR, gap: 0.8, rOf: musR,
      });
      const nodes = mFan.map((mn) => {
        const m = mn.it, mx = mn.x, my = mn.y;
        const works = [...m.list].sort((a, b) => unseenRank(b) - unseenRank(a));
        const outAng = Math.atan2(my - f.y, mx - f.x);
        const wRof = (w) => (unseenRank(w) === 2 ? 1.8 : unseenRank(w) === 1 ? 1.5 : 1.3);
        const wFan = relaxFan(mx, my, works, {
          minR: mn.r + 1.8 + 0.4, step: 0.8, sep: 0.7, seedAng: outAng - Math.PI / 2,
          parentR: mn.r, gap: 0.6, rOf: wRof,
        });
        const wnodes = wFan.map((wn) => ({ w: wn.it, x: wn.x, y: wn.y, r: wRof(wn.it) }));
        return { m, x: mx, y: my, mr: mn.r, wnodes, nw: works.length, lx: mx, ly: my - (mn.r + 4.2) };
      });
      declutterLeaders(f.x, f.y, cityR, nodes);   // shorten crossing leaders BEFORE measuring reach
      let reach = cityR + 4;
      for (const nd of nodes) {
        reach = Math.max(reach, Math.hypot(nd.x - f.x, nd.y - f.y) + nd.mr + 5.2);
        for (const wn of nd.wnodes) reach = Math.max(reach, Math.hypot(wn.x - f.x, wn.y - f.y) + wn.r);
      }
      let seenN = 0;
      if (cv) { const ids = new Set(cv.museums.map(m => m.id)); for (const w of WORKS.map(enrich)) if (!w.wish && (isFloored(w) || softMark(w)) && (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt]).some(id => ids.has(id))) seenN++; }
      return { c: { x: f.x, y: f.y, city: f.city }, nodes, cityR, reach, far: isFar, mode: "tosee", seenN, toSeeN: isFar ? f.n : toSeeN,
        capped: venues.some(v => v.total > v.list.length) };
    }
    const c = cv;
    // EVERY museum walked, not only the ones with a work logged (map audit 6, 7). The bubble's
    // tooltip counted them all - Paris "9 museums", Tokyo "12" - and the opened city drew 8, and a
    // city where nothing had been logged (thirteen of them, grey) had nothing to open to at all, so
    // its hand cursor led nowhere. A museum with no work logged is a hollow node: it still has a
    // page to click through to.
    const museums = c.museums.slice();
    const nm = museums.length || 1;
    const enriched = WORKS.map(enrich);
    // museum fan: starts CLOSE to the city bubble (minR) and adapts — length/angle fall out of the
    // relaxation, so a dense city just pushes its museums a little further, never symmetric-forced.
    const cityR = cityRad(c.n);
    // FIX 3 (2026-07-17): museum bubbles ~1.5x (rOf base 2.4→3.6). FIX 1: pass parentR=cityR so the
    // radius-aware clamp keeps every museum's disc off the city bubble. FIX 2: seed ring hugs the
    // city (minR small) and the radial step is gentle — a dense city packs a tighter fan (relaxation
    // + a second ring) instead of flinging museums across the country.
    // FIX 4 (2026-07-17 r4): museums come down a touch (base 3.6 -> 3.0) to rebalance against the much
    // smaller work dots so the fan reads as a tight halo, not city-sized satellites.
    const musR = (m) => 3.0 + Math.min(m.n, 8) * 0.16;
    // TIGHTER HALO (2026-07-17 r4): pull the museum ring right onto the city (minR offset + step + gap
    // all reduced) so the museums sit as a tight ring around the city bubble, not spokes. The clamp is
    // still radius-aware (parentR=cityR) so no museum disc ever overlaps the city.
    const mFan = relaxFan(c.x, c.y, museums, {
      minR: cityR + musR({ n: 0 }) + 0.4, step: 1.3, sep: 1.4, seedAng: -Math.PI / 2,
      parentR: cityR, gap: 0.8, rOf: musR,
    });
    const nodes = mFan.map((mn, i) => {
      const m = mn.it, mx = mn.x, my = mn.y;
      const works = enriched.filter(w => !w.wish && (isFloored(w) || softMark(w)) &&
        (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt]).includes(m.id));
      const nw = works.length;
      // FIX 4 (2026-07-17 r4): the work dots were almost city-sized (4.6/3.8). Shrink ~2.5x to a tight
      // constellation: floored 1.8, liked 1.5. The scale-only fisheye (up to 2.1x) restores hittability
      // on hover. FIX 1: with the smaller radii the ring hugs the museum tightly (seed offset is just the
      // largest work radius, gentle step, sep rebalanced to the smaller discs so the tighter fan still
      // has no overlaps). parentR=mn.r keeps every work disc clear of its museum bubble on all paths.
      // seed the work fan pointing AWAY from the city so works splay outward, not back over the ring
      const outAng = Math.atan2(my - c.y, mx - c.x);
      const wRof = (w) => (w.floored ? 1.8 : 1.5);
      const wFan = relaxFan(mx, my, works, {
        minR: mn.r + 1.8 + 0.4, step: 0.8, sep: 0.7, seedAng: outAng - Math.PI / 2,
        parentR: mn.r, gap: 0.6, rOf: wRof,
      });
      const wnodes = wFan.map((wn, j) => ({ w: wn.it, x: wn.x, y: wn.y, r: wRof(wn.it) }));
      // label sits clear ABOVE the bubble; leader line drawn if the offset is non-trivial
      return { m, x: mx, y: my, mr: mn.r, wnodes, nw, lx: mx, ly: my - (mn.r + 4.2) };
    });
    declutterLeaders(c.x, c.y, cityR, nodes);     // shorten crossing leaders BEFORE measuring reach
    // FIX 2 (2026-07-17): frame from the ACTUAL fan extent (every bubble edge relative to the city
    // anchor) rather than a loose formula, so the focused viewBox always contains the whole fan with
    // a small margin and never leaves the country. reach = furthest bubble edge from the city centre.
    let reach = cityR + 4;
    for (const nd of nodes) {
      reach = Math.max(reach, Math.hypot(nd.x - c.x, nd.y - c.y) + nd.mr + 5.2 /* label */);
      for (const wn of nd.wnodes) reach = Math.max(reach, Math.hypot(wn.x - c.x, wn.y - c.y) + wn.r);
    }
    return { c, nodes, cityR, reach, mode: "seen", seenN: nodes.reduce((n, nd) => n + nd.nw, 0), toSeeN };
  };
  const branchSeen = useMemo(() => buildBranch("seen"), [focus, wishFarByKey]);
  const branchToSee = useMemo(() => buildBranch("tosee"), [focus, wishFarByKey]);
  const branch = mode === "tosee" ? branchToSee : branchSeen;
  const frameReach = Math.max(branchSeen ? branchSeen.reach : 0, branchToSee ? branchToSee.reach : 0);
  // ——— divergence transition (fix 5). grow ramps 0→1 on focus (museums/works ease-OUT of the city
  // bubble) and 1→0 on collapse (they retract back into it). Per-node stagger is applied at render
  // time from the node index so museums unfurl in sequence, then their works. rAF drives it so the
  // leader lines (SVG geometry, not CSS-animatable) interpolate in lockstep with the bubbles.
  const [grow, setGrow] = useState(0);
  const growRaf = React.useRef(0), growFrom = React.useRef(0), growTo = React.useRef(0), growT0 = React.useRef(0);
  const animateGrow = (to, from) => {
    growFrom.current = from == null ? grow : from; growTo.current = to; growT0.current = performance.now();
    if (growRaf.current) cancelAnimationFrame(growRaf.current);
    const DUR = 420;
    const tick = (now) => {
      const p = Math.min(1, (now - growT0.current) / DUR);
      const e = 1 - Math.pow(1 - p, 3);                  // ease-out cubic
      setGrow(growFrom.current + (growTo.current - growFrom.current) * e);
      if (p < 1) growRaf.current = requestAnimationFrame(tick); else growRaf.current = 0;
    };
    growRaf.current = requestAnimationFrame(tick);
  };
  const framePending = React.useRef(false);
  // AN OPENED CITY HAS AN ADDRESS (map audit 3). Focus used to be component state only: the hash
  // stayed "#/map", so a reload or a shared link could not land on a city, and Back from a museum
  // page returned to the whole world. The city now rides the route - "#/map/Paris",
  // "#/map/far:Dijon|FR" - and the route is the one thing that opens or closes it: every way in
  // (a click, the trip strip) and every way out (the arrow, Escape, a click on open map, Back)
  // just changes the hash, and the effect below follows it.
  const urlFocus = (() => { if (!urlCity) return null; try { return decodeURIComponent(urlCity); } catch (e) { return urlCity; } })();
  const setHashCity = (f, toSee) => { cvDidNavigate = true; location.hash = f ? "/map/" + encodeURIComponent(f) + (toSee ? "/2" : "") : "/map"; };
  const focusOk = (f) => !!f && (f.indexOf("far:") === 0 ? !!wishFarByKey[f.slice(4)] : !!cities.byCity[f]);
  // a walked city opens on what you saw there - unless nothing was logged and something waits
  const openOnMap = (name) => { const c = cities.byCity[name]; setHashCity(name, !!(c && !c.n && wishTotals[name])); };
  const clearTok = React.useRef(0);
  const doFocus = (f) => {
    clearTok.current++;                                   // a close still easing out is called off
    if (!focus) preFocusVb.current = vbRef.current;
    setHover(null); setFocus(f); setGrow(0); animateGrow(1, 0);
    framePending.current = true;
  };
  const doClear = () => {
    const tok = ++clearTok.current;
    setHover(null); commit(preFocusVb.current || HOME); animateGrow(0);
    setTimeout(() => { if (clearTok.current === tok) setFocus(null); }, 440);
  };
  const focusCity = (c) => openOnMap(c.city);
  const focusFar = (f) => setHashCity("far:" + f.key);
  React.useEffect(() => {
    const want = focusOk(urlFocus) ? urlFocus : null;
    if (want) doFocus(want); else if (focus) doClear();
  }, [urlFocus]);
  // the other face of the same city: grow it out again, in the frame the city already has
  const modeWas = React.useRef(mode);
  React.useEffect(() => {
    if (modeWas.current === mode) return;
    modeWas.current = mode;
    if (!focus) return;
    setHover(null); setGrow(0); animateGrow(1, 0);
  }, [mode]);
  // FIX 2 (2026-07-17): frame the focused viewBox from the fan's MEASURED reach (branch.reach), not a
  // formula, so the whole fan fits with a small pad and no dot spills off the country. Runs the frame
  // once per fresh focus (framePending guards against re-frames on unrelated re-renders / hover).
  React.useEffect(() => {
    if (!branch || !framePending.current) return;
    framePending.current = false;
    const half = Math.max(28, frameReach + 6);        // +6 map-unit breathing pad; the larger of the two faces
    const w = half * 2, h = w * AR;
    commit({ x: branch.c.x - half, y: branch.c.y - h / 2, w, h });
  }, [branch]);
  const clearFocus = () => setHashCity(null);
  React.useEffect(() => {
    if (!focus) return;
    // not while a work is open over the map: the reader owns Escape then
    const onKey = (e) => { if (e.key === "Escape" && (location.hash || "").indexOf("#/map") === 0) clearFocus(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);
  // WHAT A CLICK OR A TAP MEANS (map audit 1). Every mark used to carry its own handler, and the
  // work dots sit ON the city bubbles: a real click on the middle of the ten biggest cities opened
  // the city for two of them and an artwork's page for the other eight (one in ten on a phone).
  // One function decides now, from the circles as they are drawn at that moment:
  //   zoomed out (k > 0.4, the dots still at reduced size) - the CITY owns its cluster. A click
  //     inside a bubble is that city (the one whose centre it is nearest, relative to its size,
  //     where two overlap); a click on a work dot is the dot's city; a near miss goes to the
  //     nearest city within reach. A dot whose city cannot be opened still opens its work.
  //   zoomed in - what is under the pointer: a dot is its work, a bubble its city.
  //   an opened city - a museum (its disc first, its name too) or a work; anything else closes it.
  // Reach is 6px for a mouse and 22px for a finger. Returns false when nothing was meant.
  const farKeyAt = new Map(wishFar.map(f => [f.x + "|" + f.y, f.key]));
  const ownerOf = (mk) => mk.far
    ? (farKeyAt.has(mk.bx + "|" + mk.by) ? "far:" + farKeyAt.get(mk.bx + "|" + mk.by) : undefined)
    : (cities.byCity[mk.city] ? "city:" + mk.city : undefined);
  const actAt = (cx, cy, kind) => {
    const svg = svgRef.current; if (!svg) return false;
    const reach = kind === "touch" ? 22 : 6;
    const hits = [];
    for (const el of svg.querySelectorAll("[data-act]")) {
      const c = el.querySelector("circle"); if (!c) continue;
      const b = c.getBoundingClientRect(); if (!b.width) continue;
      const r = b.width / 2, d = Math.hypot(cx - (b.left + r), cy - (b.top + r));
      const act = el.getAttribute("data-act");
      hits.push({ act, own: el.getAttribute("data-own"), r, d, edge: d - r });
      const t = el.querySelector("text.cv-map-mlabel");
      if (t) { const tb = t.getBoundingClientRect(); if (cx >= tb.left && cx <= tb.right && cy >= tb.top && cy <= tb.bottom) hits.push({ act, own: null, r: 999, d: 0, edge: -0.01 }); }
    }
    const typeOf = (h) => h.act.slice(0, h.act.indexOf(":"));
    const smallest = (l) => l.slice().sort((a, b) => a.r - b.r)[0] || null;
    const nearest = (l) => l.filter(h => h.edge <= reach).sort((a, b) => a.edge - b.edge)[0] || null;
    const inside = hits.filter(h => h.edge <= 0);
    let h = null;
    if (focus) {
      // paint order: a museum's disc is drawn over the works that fan from it, so the disc wins;
      // then a work dot; then a museum's name (r 999 marks a name hit); then the nearest of them
      const isMus = (q) => typeOf(q) !== "work";
      h = inside.filter(q => isMus(q) && q.r < 900).sort((a, b) => a.d / a.r - b.d / b.r)[0]
        || smallest(inside.filter(q => !isMus(q))) || inside[0] || nearest(hits);
      if (!h) { clearFocus(); return true; }
    } else if (k > 0.4) {
      const isCity = (q) => typeOf(q) !== "work";
      h = inside.filter(isCity).sort((a, b) => a.d / a.r - b.d / b.r)[0] || smallest(inside) || nearest(hits.filter(isCity)) || nearest(hits);
      if (h && typeOf(h) === "work" && h.own) h = { act: h.own };
    } else h = smallest(inside) || nearest(hits);
    if (!h) return false;
    const i = h.act.indexOf(":"), ty = h.act.slice(0, i), id = h.act.slice(i + 1);
    if (ty === "city") openOnMap(id);
    else if (ty === "far") setHashCity("far:" + id);
    else if (ty === "work") go("work", id);
    else if (ty === "museum") go("museum", id);
    return true;
  };
  const openFromStrip = (nm) => {
    openOnMap(nm);
    const w = document.querySelector(".cv-map-wrap"); if (w && w.scrollIntoView) w.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  React.useEffect(() => {
    const el = svgRef.current; if (!el) return;
    // CHOPPINESS FIX (2026-08-27, same idiom as the drag): a wheel burst used to commit a
    // re-render per rAF — every marker rebuilt each frame. Now the burst previews via one CSS
    // scale on the <svg> (origin at the cursor) and the viewBox commits ONCE, 160ms after the
    // last tick.
    //   FLUID SIZES (Fuad 2026-08-28, "more fluid"): the old trade — labels/dots scaling WITH the
    // content during the burst and only settling to exact sizes at commit — is now closed. The
    // markers carry a counter-scale off --cv-ik (see applyPreview), so they hold constant screen
    // size every frame of the burst instead of inflating then snapping. Nothing here changed:
    // the 160ms idle flush and the ~1.4-ratio mid-burst re-baseline both stay.
    let wheelIdle = 0;
    const onWheel = (e) => {
      // THE PAGE GETS ITS WHEEL BACK (map audit 9). Fully zoomed out there is nothing to zoom out
      // of, and the map - half the first screen - used to swallow the wheel anyway: neither it
      // nor the page moved. Wheel-down at full width is now the page's.
      if (e.deltaY > 0 && vbRef.current.w >= 880) return;
      e.preventDefault();
      setLensThrottled(null);
      // The svg element carries no transform (previews live on the inner <g> in user units),
      // so the rect is always the clean layout box and the target view is always vbRef —
      // no per-burst caching, no rendered-frame assumptions. See the view-model contract
      // at the top of the component.
      const r = el.getBoundingClientRect();
      const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
      const f = e.deltaY < 0 ? 1 / 1.18 : 1.18;
      const v = vbRef.current;
      const w = Math.min(880, Math.max(35, v.w * f)), h = w * AR;
      preview(fitVb({ x: v.x + mx * (v.w - w), y: v.y + my * (v.h - h), w, h }, f > 1));
      // RE-BASELINE MID-BURST (Fuad 2026-08-27 "zooming in jumps out of the container"):
      // a fast zoom-in compounds the preview scale (880→70 is ~12x) and the group renders
      // giant until the idle flush — visually the map explodes past its frame. Flushing a
      // render whenever the preview ratio passes ~two wheel steps (1.18² ≈ 1.4) caps the
      // preview at a subtle scale while still halving renders vs commit-per-frame
      // (flush is rAF-throttled; the transform re-expresses the remainder after each render).
      const ratio = renderedRef.current.w / w;
      if (ratio > 1.4 || ratio < 0.71) flush();
      clearTimeout(wheelIdle);
      wheelIdle = setTimeout(flush, 160);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => { el.removeEventListener("wheel", onWheel); clearTimeout(wheelIdle); if (raf.current) cancelAnimationFrame(raf.current); if (lensRaf.current) cancelAnimationFrame(lensRaf.current); if (growRaf.current) cancelAnimationFrame(growRaf.current); };
  }, []);
  // Gestures preview per event (one attribute write, zero React renders — the choppiness fix
  // survives) and flush a single render at rest.
  // The lens used to be dropped HERE, on mousedown (Fuad 2026-08-31: "clicking near the red dots
  // causes the red dots to collapse in size which causes to not fire the image"). Dropping it is
  // right for a PAN — a fisheye anchored to stale map coords smears as the map moves — but
  // mousedown is too early to know a pan is what this is. A plain click got its magnification
  // yanked out from under a stationary cursor: every dot in lens range snapped back to resting
  // size, so the one being aimed at shrank away and its hover never fired. The clear now waits
  // for the drag threshold in onMove, which is the first moment a pan is real.
  const dragged = React.useRef(false);      // the mouse-up that ends a pan is followed by a click: not a pick
  const lastTouch = React.useRef(0);        // a tap is followed by a synthesized click: already handled
  const onDown = (e) => { if (e.button !== 0) return; dragged.current = false; drag.current = { mx: e.clientX, my: e.clientY, v: vbRef.current, moved: false }; };
  const onMove = (e) => {
    if (drag.current && svgRef.current) {
      const r = svgRef.current.getBoundingClientRect(), d = drag.current;
      const dx = e.clientX - d.mx, dy = e.clientY - d.my;
      if (Math.abs(dx) + Math.abs(dy) > 3 && !d.moved) { d.moved = true; setLensThrottled(null); }
      if (d.moved) preview(fitVb({ ...d.v, x: d.v.x - dx / r.width * d.v.w, y: d.v.y - dy / r.height * d.v.h }));
      return;
    }
    const p = clientToMap(e.clientX, e.clientY); if (p) setLensThrottled(p);   // fisheye follows the cursor
  };
  const stop = () => { if (drag.current) { if (drag.current.moved) dragged.current = true; drag.current = null; flush(); } };
  const onLeave = () => { stop(); setLensThrottled(null); };
  // touch fallback: no hover, so a single tap sets the lens under the finger AND toggles a gentle
  // semantic zoom step toward that point (tap zoomed-out -> zoom in; tap zoomed-in -> zoom back out);
  // a drag still pans. This keeps tiny bubbles reachable on touch with no hover dependency.
  const touch = React.useRef(null);
  // two-finger pinch → zoom around the finger midpoint (touch-action:none feeds every touch to JS)
  const pinch = React.useRef(null);
  const fingerDist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  const onTouchStart = (e) => {
    if (e.touches.length >= 2) {
      const [a, b] = [e.touches[0], e.touches[1]];
      pinch.current = { d: fingerDist(a, b) || 1, v: vbRef.current };
      touch.current = null; drag.current = null; return;
    }
    // home = the map is at its resting view when the finger lands. There is nothing to pan there,
    // so one finger belongs to the PAGE (map audit 9: a swipe up that began on the map panned the
    // world out of the frame and scrolled nothing). The svg's touch-action follows the same test.
    const t = e.touches[0]; if (t) touch.current = { x: t.clientX, y: t.clientY, moved: false, t: Date.now(), home: sameVb(vbRef.current, HOME) };
  };
  const onTouchMove = (e) => {
    if (pinch.current && e.touches.length >= 2 && svgRef.current) {
      const [a, b] = [e.touches[0], e.touches[1]], p = pinch.current;
      const nd = fingerDist(a, b); if (nd < 1) return;
      const f = p.d / nd;   // fingers spreading → nd>d → f<1 → smaller viewBox → zoom in
      const r = svgRef.current.getBoundingClientRect();
      const fx = ((a.clientX + b.clientX) / 2 - r.left) / r.width, fy = ((a.clientY + b.clientY) / 2 - r.top) / r.height;
      const w = Math.min(880, Math.max(35, p.v.w * f)), h = w * AR;
      preview(fitVb({ x: p.v.x + fx * p.v.w - fx * w, y: p.v.y + fy * p.v.h - fy * h, w, h }, w > vbRef.current.w));
      return;
    }
    const t = e.touches[0], d = touch.current; if (!t || !d || !svgRef.current) return;
    if (Math.abs(t.clientX - d.x) + Math.abs(t.clientY - d.y) > 6) {
      d.moved = true;
      if (d.home) return;                       // resting view: the swipe is the page's
      if (!drag.current) drag.current = { mx: d.x, my: d.y, v: vbRef.current, moved: true };
      const r = svgRef.current.getBoundingClientRect(), dr = drag.current;
      preview(fitVb({ ...dr.v, x: dr.v.x - (t.clientX - dr.mx) / r.width * dr.v.w, y: dr.v.y - (t.clientY - dr.my) / r.height * dr.v.h }));
    }
  };
  const onTouchCancel = () => { touch.current = null; pinch.current = null; if (drag.current) { drag.current = null; flush(); } };
  const onTouchEnd = (e) => {
    // end / restart pinch cleanly as fingers lift
    if (pinch.current) { if (e.touches.length >= 2) { const [a, b] = [e.touches[0], e.touches[1]]; pinch.current = { d: fingerDist(a, b) || 1, v: vbRef.current }; } else { pinch.current = null; flush(); } touch.current = null; drag.current = null; return; }
    lastTouch.current = Date.now();
    const d = touch.current; if (drag.current) { drag.current = null; flush(); } touch.current = null; if (!d || d.moved) return;
    // a tap that finds a city, a museum or a work is that pick (see actAt); only a tap on open
    // map still does what every tap used to do - magnify there and step the zoom
    if (actAt(d.x, d.y, "touch")) return;
    const p = clientToMap(d.x, d.y); if (!p) return;
    setLens(p);                                   // magnify under the tap (hover-free)
    const v = vbRef.current, out = v.w < 300, f = out ? 1.6 : 1 / 1.6;   // toggle a zoom step
    const w = Math.min(880, Math.max(35, v.w * f)), h = w * AR;
    const el = svgRef.current, r = el.getBoundingClientRect();
    const fx = (d.x - r.left) / r.width, fy = (d.y - r.top) / r.height;
    commit(fitVb({ x: v.x + fx * v.w - fx * w, y: v.y + fy * v.h - fy * h, w, h }, f > 1));
  };
  const onMapClick = (e) => {
    if (dragged.current) { dragged.current = false; return; }
    if (Date.now() - lastTouch.current < 700) return;
    actAt(e.clientX, e.clientY, "mouse");
  };

  // on-screen zoom around the map centre — the touch-friendly path (pinch works too, but buttons
  // are the reliable way on a phone; ⌂ recovers a lost view). Fuad 2026-07-18.
  const zoomCenter = (f) => { const v = vbRef.current; const w = Math.min(880, Math.max(35, v.w * f)), h = w * AR; commit(fitVb({ x: v.x + 0.5 * v.w - 0.5 * w, y: v.y + 0.5 * v.h - 0.5 * h, w, h }, f > 1)); };
  // REGIONS (map audit 12) - on a phone the whole world is an overview and nothing more: one tap
  // flies to where the dots are. Boxes in map units (x = (lon + 180) / 360 * 1000, y = (90 - lat)
  // / 180 * 500); only the ones that hold a city are offered.
  const REGIONS = [["Europe", 469, 78, 611, 153], ["North America", 153, 106, 319, 183], ["Japan", 856, 122, 906, 167], ["Australia", 811, 278, 931, 372]];
  const regions = REGIONS.filter(([, x0, y0, x1, y1]) => cities.list.some(c => c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1));
  const flyTo = ([, x0, y0, x1, y1]) => {
    let w = (x1 - x0) * 1.14, h = (y1 - y0) * 1.14;
    if (h / w < AR) h = w * AR; else w = h / AR;
    commit(fitVb({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }));
  };

  return (
    <div className="cv-map">
      {/* the long map explainer was removed 2026-08-24 — it cost a block of vertical
          space above the map itself, and the affordances it described (click a city, hover a
          work, scroll to zoom) are all discoverable by doing them. */}
      <div className="cv-map-wrap" onMouseLeave={onLeave}>
        <div className="cv-map-zoom">
          <div className="cv-map-zoom-row">
            {focus && <button type="button" className="cv-map-reset" onClick={clearFocus} aria-label="Back to all cities" title="Back to all cities (Esc)">←</button>}
            <button type="button" onClick={() => zoomCenter(1 / 1.4)} aria-label="Zoom in" title="Zoom in">+</button>
          </div>
          <button type="button" onClick={() => zoomCenter(1.4)} aria-label="Zoom out" title="Zoom out">−</button>
          {/* shown whenever the view is not the whole world - it used to be joined by a second
              "Reset view" (the round arrow) that vanished at full width even when the map was off
              to one side */}
          {!focus && !sameVb(vb, HOME) && <button type="button" onClick={() => commit(HOME)} aria-label="Back to the whole world" title="Back to the whole world">⌂</button>}
        </div>
        {focus && branch && !branch.far && branch.toSeeN > 0 && (
          <div className="cv-map-mode" role="group" aria-label={"what to show of " + branch.c.city}>
            <button type="button" data-on={branch.mode === "seen"} onClick={() => setHashCity(focus)}
              title={"the works you loved or liked in " + branch.c.city + ", by museum"}>seen here <b>{branch.seenN}</b></button>
            <button type="button" data-on={branch.mode === "tosee"} onClick={() => setHashCity(focus, true)}
              title={"the works in " + branch.c.city + " you have not met yet, by where they live"}>still to see <b>{branch.toSeeN}</b></button>
          </div>
        )}
        <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          onMouseDown={onDown} onMouseMove={onMove} onMouseUp={stop} onClick={onMapClick}
          onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchCancel}
          style={{ touchAction: (!focus && sameVb(vb, HOME)) ? "pan-y" : "none" }}>
          {/* every marker lives inside this group: gesture previews are a user-unit
              transform here (see the view-model contract), never a CSS transform on the svg */}
          <g ref={gestG}>
          {landPath && <path d={landPath} fill="#d3c4ab" stroke="none" />}
          {/* DEFAULT: one bubble per city (click to branch) + the ♥ works you're still chasing.
              FIX 3 (2026-07-17 r4) Z-ORDER: all ♥ leader lines are drawn FIRST, in their own layer,
              so they render BEHIND the orange city bubbles — a line emerges from underneath its city
              and never crosses over the dots. City bubbles paint next, then the ♥ dots on top. */}
          {!focus && wishMarkers.map((mk, i) => {
            if (mk.x === mk.bx && mk.y === mk.by) return null;
            if (!inView(mk.bx, mk.by)) return null;
            const [px, py] = fanAt(mk);
            const [fx, fy] = fish(px, py);
            // (was: a curve, not a spoke, Fuad 2026-08-19 — superseded below)
            // STRAIGHT, NOT BOWED (Fuad 2026-08-24: "let's make the lines straight, unless
            // they're bending to avoid intersecting with other lines"). Ring packing already
            // guarantees leaders inside a city cannot cross — they are radii of concentric
            // circles from one centre — and halo separation stops them meeting a neighbour's.
            // With crossing designed out, the bow was decoration that made the map look tangled.
            //   CORRECTED 2026-08-25: only the first half of that was ever true. Two leaders of
            // ONE halo do share an origin and so cannot cross — that still holds — but "halo
            // separation stops them meeting a neighbour's" did not: the rendered map carried 82
            // crossings between neighbouring cities when this was written. Crossings are now
            // priced directly in the length/bearing solve and stand at 16, the residue being the
            // Randstad and the Île-de-France, where the city ANCHORS are 0.7–4.8 map units apart
            // and the halos have nowhere to be. Straight stays: the conclusion was right even
            // though the reason given for it was wrong, and Fuad asked for straight lines.
            const [kx, ky] = fanKPart(mk), ox = fx - kx, oy = fy - ky;
            const stroke = mk.far ? "oklch(0.5 0.12 150 / .38)" : "oklch(0.55 0.19 18 / .4)";
            return (
              <g key={"wl" + mk.w.id + "-" + i}>
                <path d={`M${mk.bx} ${mk.by}L${ox} ${oy}`} fill="none" stroke={stroke} strokeWidth={0.5 * k} />
                <path d={`M${ox} ${oy}L${fx} ${fy}`} fill="none" stroke={stroke} strokeWidth={0.5 * k} style={kAbout(ox, oy)} />
              </g>
            );
          })}
          {!focus && cities.list.map(c => {
            if (!inView(c.x, c.y)) return null;
            const cr = cityRad(c.n);
            const [fx, fy, fs] = fish(c.x, c.y, cr);
            return (
              <g key={c.city} className="cv-pin" data-act={"city:" + c.city} style={{ cursor: "pointer" }}>
                <circle className="cv-cscale" cx={fx} cy={fy} r={cr * fs * k * dotMul * bubZoom}
                  fill={c.n ? "oklch(0.55 0.13 46 / .82)" : "rgba(58,47,34,.45)"} stroke="#f4ecdf" strokeWidth={0.6 * k} />
                {/* the halo is capped, so the city's real want-to-see total is stated here rather
                    than implied by a count of dots that is deliberately not all of them */}
                <title>{c.city} — {c.n} work{c.n !== 1 ? "s" : ""} seen · {c.museums.length} museum{c.museums.length !== 1 ? "s" : ""}{wishTotals[c.city] ? ` · ${wishTotals[c.city]} still to see` : ""} · click to open</title>
                {/* CITY LABEL (Fuad 2026-08-24: "the name of the city always above the city blob
                    it represents", and "make sure it doesn't obfuscate the dots"). Two changes:
                    it is no longer gated on size or the lens — every city is named, always — and
                    it clears the WHOLE halo rather than the bubble rim, so it can never sit on
                    top of the work dots ringed around the blob. */}
                {/* Hidden at the world view, fading in as you zoom (Fuad 2026-08-24: "city
                    names should not be visible when maximally zoomed out, only when you start
                    to zoom in"). k is vb.w/880. First set to 0.82, which was the resting frame
                    itself and so fired almost immediately; 0.42 is about a 2.4x zoom, which is
                    where you have actually committed to a region (Fuad: "kicks in too fast, it
                    should kick in when you really zoom in close"). Now TIERED by city size
                    (Fuad 2026-08-25: "the cities even not in-context appear too fast when zooming
                    in") — cityLabelK gives the biggest cities ~0.40 and the smallest ~0.24, so
                    small cities out of context stay unlabelled until you are close, and the whole
                    map no longer lights up at once. The lens (fs>1.25) reveals any name under the
                    cursor early. Each name FADES in over the last stretch before its threshold.
                    CLEARANCE: the label sits above the halo and above its own glyph height.
                    The gap used to be 1.1 + 2.25*(rings+1) dot-radii, which scaled straight off
                    how many works a city holds — Paris at ~6 rings got ~17, Dijon at 0 got ~3,
                    and the two looked like different rules (Fuad: "London, Paris, Amsterdam too
                    far... Dijon is too close. I don't understand why there is such
                    discrepancy"). That was then rewritten as (2.7 + (rings+1)*0.67) * cityScale,
                    which was wrong in a way nothing caught: it estimated the halo's height from
                    the RING COUNT and then multiplied by the halo shrink, so a squeezed city like
                    London worked out at under one dot-radius of clearance while its leaders were
                    pushed OUT past two — the label sat in the dots. Since leader length became a
                    free per-dot quantity there is no ring height to estimate from anyway, so this
                    now reads the halo's MEASURED reach (`wishCityReach`, dot radii above the rim,
                    dot radius already included) and adds a fixed 1.8 of margin. Same units as
                    before, so the range still compresses; it is simply true now. */}
                {(() => {
                  const thr = cityLabelK(cr);
                  if (kz >= thr && fs <= 1.25) return null;
                  const op = fs > 1.25 ? 1 : labelFade(kz, thr);
                  if (op <= 0) return null;
                  /* Fuad 2026-08-25: big-city labels (London/Paris tier) sat too far out — pull
                     them ~1/3 in by shedding PADDING only, scaled by the same cr tier as
                     cityLabelK. The measured fan reach itself is never reduced: it is the
                     collision floor that keeps the name off the dots, so small cities (t=0)
                     are untouched and no tier can land inside its own fan. */
                  const t = Math.min(1, Math.max(0, (cr - 1.1) / (5.2 - 1.1)));
                  return (
                    // Fuad 2026-08-26: labels ×2 font, and HALF the old standoff — the rim
                    // clearance stays whole (a label may not enter its bubble); everything
                    // beyond it (hair + wish-fan clearance + label gap) is halved.
                    <text className="cv-city-lbl" data-pri={lens ? Math.hypot(c.x - lens.x, c.y - lens.y) : 1000 - cr} x={fx} y={fy - (cr * fs * dotMul * bubZoom) * k
                          - 0.5 * (2.4 * k
                            + 2.1 * k * dotMul * dotZoom * ((wishCityReach.get(c.city) || 1.1) + 1.8 - 1.3 * t)
                            + (7 - 5 * t) * k * dotMul * labelZoom)}
                      textAnchor="middle" style={{ fontSize: 10 * k * dotMul * labelZoom, opacity: op, ...kAbout(fx, fy) }}>{c.city}</text>
                  );
                })()}
              </g>
            );
          })}
          {/* FAR CITIES (2026-08-22): the galleries not yet walked, holding the works not yet
              seen. Same map language as the lived layer — a bubble sized by what it holds, a halo
              of its strongest wants, click to branch — but GREEN (Fuad: the first pass used a rose
              near the biography's warmth and the whole map read as one warm mush). Green is the
              unseen register everywhere on this map now; cool against the warm lived layer.
              Hollow was rejected for the work dots once (reads as a hole in the map); these are
              filled for the same reason, and distinguished by hue alone. Labels only from 10
              works up — at 8 the resting view grew a crowd of names (also Fuad). And, like the
              lived layer, only once ZOOMED toward them (Fuad 2026-08-25: names appear too fast):
              the far bubble's radius drives the same tiered threshold, so a big far city labels
              at ~0.40 and a small one only up close, faded in rather than popped. */}
          {!focus && wishFar.map(f => {
            if (!inView(f.x, f.y)) return null;
            const [fx, fy, fs] = fish(f.x, f.y, f.r);
            return (
              <g key={"far" + f.key} className="cv-pin" data-act={"far:" + f.key} style={{ cursor: "pointer" }}>
                <circle className="cv-cscale" cx={fx} cy={fy} r={f.r * fs * k * dotMul * bubZoom}
                  fill="oklch(0.52 0.09 150 / .55)" stroke="#f4ecdf" strokeWidth={0.5 * k} />
                <title>{f.city} — {f.n} work{f.n !== 1 ? "s" : ""} to see · {f.venues.length} venue{f.venues.length !== 1 ? "s" : ""} · not yet walked · click to open</title>
                {(() => {
                  if (f.n < 10 && fs <= 1.25) return null;
                  const thr = cityLabelK(f.r);
                  if (kz >= thr && fs <= 1.25) return null;
                  const op = (fs > 1.25 ? 1 : labelFade(kz, thr)) * 0.75;
                  if (op <= 0) return null;
                  // 8.5 (was 7.8, was 6): Fuad 2026-08-27 ×2 — first the −30% pass pushed these
                  // under legibility, then both tiers got a further "slightly bigger" bump
                  // (lived cities 9.2→10). ~85% of the lived size keeps the hierarchy.
                  return <text className="cv-city-lbl" data-pri={lens ? Math.hypot(f.x - lens.x, f.y - lens.y) : 1000 - f.r} x={fx} y={fy - (f.r * fs * dotMul * bubZoom + 1) * k} textAnchor="middle" style={{ fontSize: 8.5 * k * dotMul * labelZoom, opacity: op, ...kAbout(fx, fy) }}>{f.city}</text>;
                })()}
              </g>
            );
          })}
          {!focus && wishMarkers.map((mk, i) => {
            if (!inView(mk.bx, mk.by)) return null;
            const [px, py] = fanAt(mk);
            const [fx, fy, fs] = fish(px, py);
            const [kx, ky] = fanKPart(mk), dotAbout = kAbout(fx - kx, fy - ky);
            return (
              <g key={mk.w.id + "-" + i} className="cv-wishpin" data-act={"work:" + mk.w.id} data-own={ownerOf(mk)}
                onMouseEnter={e => setHover({ w: mk.w, mx: e.clientX, my: e.clientY, venue: mk.venue, city: mk.city })}
                onMouseMove={e => setHover(h => h && h.w === mk.w ? { ...h, mx: e.clientX, my: e.clientY } : h)}
                onMouseLeave={() => setHover(null)}>
                {/* GREEN IS THE FAR LAYER, NOT EVERY WANT (Fuad 2026-08-22, second pass: "the
                    artworks I've seen kept the old color style… but you've made everything
                    green"). The first green pass painted every chase dot green, including the
                    halos around cities already walked — at rest ALL dots are chase dots, so the
                    whole map went green. The register split he actually wants is by DISCOVERY:
                    dots orbiting a walked city keep the old loved-red/liked-amber, and only the
                    far layer — cities never walked, works to be discovered — wears green.
                    dotZoom starts them smaller at the resting view; full size from ~2.5x zoom. */}
                {/* cityScale must scale the DOT as well as the ring radius: a halo squeezed to
                    clear its neighbour would otherwise pack the same-size dots into a smaller
                    circumference and start overlapping internally — trading one collision for
                    another. See HALO SEPARATION where the factor is computed. */}
                {unseenRank(mk.w) === 2
                  ? <circle style={dotAbout} cx={fx} cy={fy} r={2.1 * fs * k * dotMul * dotZoom * Math.max(0.82, mk.cityScale || 1)} fill={mk.far ? "oklch(0.45 0.14 150 / .92)" : "oklch(0.55 0.19 18 / .92)"} stroke="#f7efe2" strokeWidth={0.5 * k} />
                  : <circle style={dotAbout} cx={fx} cy={fy} r={1.7 * fs * k * dotMul * dotZoom * Math.max(0.82, mk.cityScale || 1)} fill={mk.far ? "oklch(0.6 0.11 130 / .9)" : "oklch(0.62 0.12 52 / .9)"} stroke="#f7efe2" strokeWidth={0.45 * k} />}
              </g>
            );
          })}
          {/* FOCUSED: the branch — city → museums → works. grow (0→1) eases every child OUT of the
              city bubble with a per-node stagger; the fisheye reshapes it on top. */}
          {branch && (() => {
            const cx = branch.c.x, cy = branch.c.y, N = branch.nodes.length;
            // stagger: museum i unfurls over its slice of grow; its works trail just behind it
            const mProg = (i) => { const s = N > 1 ? 0.45 * i / (N - 1) : 0; return Math.max(0, Math.min(1, (grow - s) / (1 - s || 1))); };
            const lerp = (a, b, t) => a + (b - a) * t;
            // The opened branch gets the same zoom contraction and bowed connectors as the resting
            // halo — it was left out of the first pass, so clicking a city dropped you back into
            // rigid spokes that sprawled as you zoomed (Fuad 2026-08-19). Museum nodes pull toward
            // the city, work nodes toward their museum.
            const mAt = (nd) => towardsBranch(cx, cy, nd.x, nd.y);
            return (
              <g className="cv-branch">
                {branch.nodes.map((nd, i) => {
                  const g = mProg(i), [tx, ty] = mAt(nd), mx = lerp(cx, tx, g), my = lerp(cy, ty, g);
                  return <path key={"cm" + nd.m.id} d={bow(cx, cy, mx, my)} fill="none" stroke="rgba(58,47,34,.5)" strokeWidth={0.5 * k} style={{ opacity: g }} />;
                })}
                {branch.nodes.map((nd, i) => {
                  const g = mProg(i), [tx, ty] = mAt(nd), mx = lerp(cx, tx, g), my = lerp(cy, ty, g), wg = Math.max(0, (g - 0.3) / 0.7);
                  return nd.wnodes.map((wn, j) => {
                    const [wtx, wty] = towards(tx, ty, wn.x, wn.y);
                    const wx0 = lerp(mx, wtx, wg), wy0 = lerp(my, wty, wg);
                    const [fx, fy, fs] = fish(wx0, wy0);
                    return (
                      <g key={nd.m.id + "-w" + j} className="cv-wishpin" style={{ opacity: wg }} data-act={"work:" + wn.w.id}
                        onMouseEnter={e => setHover({ w: wn.w, mx: e.clientX, my: e.clientY, venue: nd.m.name, city: branch.c.city, seen: branch.mode === "seen" })}
                        onMouseMove={e => setHover(h => h && h.w === wn.w ? { ...h, mx: e.clientX, my: e.clientY } : h)}
                        onMouseLeave={() => setHover(null)}>
                        <path d={bow(mx, my, fx, fy, 0.16, 1.4)} fill="none" stroke="rgba(58,47,34,.26)" strokeWidth={0.3 * k} />
                        {/* red/amber = seen-and-loved/liked; a far branch's works are UNMET, so
                            they stay in the green register like every other unseen mark */}
                        <circle className="cv-cscale" cx={fx} cy={fy} r={wn.r * fs * k * dotMul}
                          fill={branch.far
                            ? (unseenRank(wn.w) === 2 ? "oklch(0.45 0.14 150 / .92)" : "oklch(0.6 0.11 130 / .9)")
                            : ((branch.mode === "tosee" ? unseenRank(wn.w) === 2 : wn.w.floored) ? "oklch(0.55 0.19 18 / .92)" : "oklch(0.62 0.12 52 / .9)")} stroke="#f7efe2" strokeWidth={0.4 * k} />
                      </g>
                    );
                  });
                })}
                {branch.nodes.map((nd, i) => {
                  const g = mProg(i), [tx, ty] = mAt(nd), mx = lerp(cx, tx, g), my = lerp(cy, ty, g);
                  const [fx, fy, fs] = fish(mx, my);
                  // LABEL PLACEMENT (Fuad 2026-08-19: the chip read "like a slapstick over a
                  // button", and labels were covering work dots). Two changes:
                  //   · the opaque pill is gone. The name is now halo-stroked text, the same
                  //     treatment the city labels already use, so it stays readable over land and
                  //     sea while occluding a fraction of what a filled rect did.
                  //   · it sits on the side FACING THE CITY. The work fan is deliberately seeded
                  //     pointing away from the city (seedAng, above), so the inward wedge is the
                  //     one part of a museum's surroundings the works never occupy — putting the
                  //     label anywhere else guarantees it lands on top of them.
                  const inward = fy > cy ? -1 : 1;                 // -1 = label above, 1 = below
                  // OVERLAP (Fuad 2026-08-24: "some texts overlap when clicking Paris"). Museums
                  // at similar bearings get labels at the same radius and collide. Stagger the
                  // offset by index so consecutive nodes sit on different lines; the fan order is
                  // by angle, so neighbours in the list are neighbours on the ring.
                  const stagger = (i % 3) * 2.6;
                  const lx = fx, ly = fy + inward * (nd.mr * fs + 3.4 + stagger) * k;
                  return (
                    <g key={"m" + (nd.m.id || nd.m.name)} className="cv-mus" style={{ opacity: g, cursor: nd.m.id ? "pointer" : "default" }}
                      data-act={nd.m.id ? "museum:" + nd.m.id : "none:"}>
                      <circle className="cv-cscale" cx={fx} cy={fy} r={nd.mr * fs * k}
                        fill={!nd.m.id ? "oklch(0.45 0.1 150 / .92)" : (branch.mode === "seen" && !nd.m.n) ? "#f4ecdf" : "oklch(0.5 0.14 46 / .95)"}
                        stroke={(nd.m.id && branch.mode === "seen" && !nd.m.n) ? "oklch(0.5 0.14 46 / .95)" : "#f4ecdf"} strokeWidth={((nd.m.id && branch.mode === "seen" && !nd.m.n) ? 1.1 : 0.7) * k} />
                      <text className="cv-map-mlabel" x={lx} y={ly + (inward > 0 ? 1.9 : 0) * k}
                        textAnchor="middle" style={{ fontSize: 7.6 * k, strokeWidth: 1.6 * k, ...kAbout(fx, fy) }}>{nd.m.name}</text>
                    </g>
                  );
                })}
                <circle className="cv-cscale" cx={cx} cy={cy} r={branch.cityR * 1.55 * k} fill={branch.far ? "oklch(0.36 0.1 150 / .96)" : "oklch(0.42 0.15 30 / .96)"} stroke="#f4ecdf" strokeWidth={0.9 * k} />
                {/* the opened city's name sits ABOVE its blob in the same ink as every other label
                    (Fuad 2026-08-24: "Paris should be also in same black font and the name
                    should be over the blob"). It used to be pale type dropped inside the
                    circle, which read as a different kind of thing from the museum names
                    around it and fought the blob's own fill for contrast. */}
                <text x={cx} y={cy - (branch.cityR * 1.55 + 3.4) * k} textAnchor="middle"
                  style={{ fontSize: 8.4 * k, fontWeight: 700, fill: "var(--ink)", ...kAbout(cx, cy) }}>{branch.c.city}</text>
              </g>
            );
          })()}
          </g>
        </svg>
        {hover && (
          <div className="cv-map-preview" style={{ left: Math.min(hover.mx + 16, (window.innerWidth || 1200) - 210), top: Math.min(hover.my + 16, (window.innerHeight || 800) - 160) }}>
            {hover.w.imgGrid && <img src={proxied(hover.w.imgGrid)} data-orig={hover.w.imgGrid} data-slug={hover.w.id} onError={unproxy} alt="" />}
            <div className="cv-map-preview-t">{hover.w.title}</div>
            <div className="cv-map-preview-s">{hover.w.artist.replace(/\s*\(.*\)$/, "")}{hover.w.year ? " · " + hover.w.year : ""}</div>
            {hover.venue && <div className="cv-map-preview-s">{hover.seen ? "seen at " : "to see at "}{hover.venue}, {hover.city}</div>}
          </div>
        )}
      </div>
      {narrow && !focus && regions.length > 0 && (
        <div className="cv-map-regions">
          <button type="button" data-on={sameVb(vb, HOME)} onClick={() => commit(HOME)}>World</button>
          {regions.map(r => <button type="button" key={r[0]} onClick={() => flyTo(r)}>{r[0]}</button>)}
        </div>
      )}
      {/* THE LEGEND IS OF WHAT IS ON THE MAP NOW (map audit 4): the world, an opened city's seen
          face, its still-to-see face, or a city not yet walked - four different sets of marks, and
          one fixed legend described only the first. */}
      {branch ? (
        <div className="cv-map-legend" data-of={branch.far ? "far" : branch.mode}>
          {branch.far ? (<>
            <span><i className="lg-farwish" /> loved, not yet met</span>
            <span><i className="lg-farlike" /> liked, not yet met</span>
            <span><i className="lg-farmus" /> where it lives, not yet walked</span>
          </>) : branch.mode === "tosee" ? (<>
            <span><i className="lg-wish" /> loved, not yet met</span>
            <span><i className="lg-like" /> liked, not yet met</span>
            <span><i className="lg-mus" /> a museum you've walked</span>
            {branch.nodes.some(nd => !nd.m.id) && <span><i className="lg-farmus" /> one you have not</span>}
            {branch.capped && <span className="cv-map-legend-note">the strongest {TOSEE_CAP} per museum — all {branch.toSeeN} are in the list below</span>}
          </>) : (<>
            <span><i className="lg-wish" /> loved, seen here</span>
            <span><i className="lg-like" /> liked, seen here</span>
            <span><i className="lg-mus" /> a museum you've walked</span>
            {branch.nodes.some(nd => !nd.m.n) && <span><i className="lg-hollow" /> walked, no work logged</span>}
          </>)}
        </div>
      ) : (
      <div className="cv-map-legend">
        <span><i className="lg-seen" /> museums you've walked</span>
        <span><i className="lg-empty" /> walked, no work logged</span>
        <span><i className="lg-far" /> holding your wants, not yet walked</span>
        <span><i className="lg-wish" /> loved, not yet met</span>
        <span><i className="lg-like" /> liked, not yet met</span>
        <span><i className="lg-farwish" /><i className="lg-farlike" /> loved · liked, where you have not walked</span>
      </div>
      )}
      <div className="cv-trips">
        {/* each walked city that can be opened is a button (map audit 14): the keyboard's way to a
            city - 198 bubbles as tab stops would be a trap - and a second way in for a mouse */}
        {trips.map(([y, names]) => (
          <div className="cv-trip-row" key={y}>
            <span className="cv-trip-year">{y}</span>
            <span className="cv-trip-cities">{names.map((nm, i) => {
              const c = cities.byCity[nm], opens = !!c;
              return (
                <React.Fragment key={nm}>{i > 0 ? " · " : ""}{opens
                  ? <button type="button" className="cv-trip-city" onClick={() => openFromStrip(nm)} title={"open " + nm + " on the map"}>{nm}</button>
                  : nm}</React.Fragment>
              );
            })}</span>
          </div>
        ))}
      </div>
      {shows.length > 0 && (
        <div className="cv-shows">
          <div className="cv-a-secl">Exhibitions — the shows I went to</div>
          {shows.map(x => {
            const body = (<>
              <span className="cv-show-when">{x.when || "—"}</span>
              <span className="cv-show-main">
                <span className="cv-show-name">{x.name}</span>
                <span className="cv-show-where">{x.venueName}, {x.city}{x.n ? " · " + x.n + (x.n === 1 ? " work" : " works") : ""}</span>
              </span>
            </>);
            return x.n ? (
              <a className="cv-show-row" key={x.id} href={"#/wall?tok=x:" + encodeURIComponent(x.id)}
                onClick={() => { cvDidNavigate = true; }} title={"open the wall on " + x.name}>{body}</a>
            ) : (<div className="cv-show-row" key={x.id}>{body}</div>);
          })}
        </div>
      )}
      {wishCities.length > 0 && (
        <div className="cv-map-tosee">
          <div className="cv-a-secl">To see — the pilgrimage</div>
          {/* Ranked by TRIP VALUE: floored first, then volume. New York holds more wanted works
              than anywhere (151) and exactly one of them floored him — volume alone would have led
              the page with it. "home" stays the honest word: P195 says where a work is catalogued,
              not what is hanging this week. */}
          <div className="cv-pil-note">
            Where each work lives, by city — the ones worth the trip first. Museums nest inside.
          </div>
          {wishCountries.map(co => {
            const cOpen = openCountry.has(co.cc);
            return (
              <div className="cv-pil-country" key={co.cc}>
                <button className="cv-pil-cityhead cv-pil-cchead" data-on={cOpen} onClick={() => toggleCountry(co.cc)}>
                  <span className="cv-pil-cityname">{co.name}</span>
                  <span className="cv-pil-citymeta">
                    {co.floored > 0 && <b>★ {co.floored}</b>}
                    {co.n} work{co.n === 1 ? "" : "s"} · {co.cities.length} cit{co.cities.length === 1 ? "y" : "ies"}
                    {co.places && co.places.length > 0 ? " · " + co.places.length + " place" + (co.places.length === 1 ? "" : "s") : ""}
                  </span>
                  <span className="cv-pil-caret" data-open={cOpen || undefined}>▸</span>
                </button>
                {/* TRANSITION ON DISCLOSURE, BOTH WAYS (Fuad 2026-08-22 ×2: open, then "an
                    appropriate folding transition as well" on close). The shared Fold animates
                    grid-rows in either direction and unmounts at rest — the reels hold ~1,500
                    LazyImg tiles across all venues, so they still never sit in a closed DOM. */}
                <Fold open={cOpen}>{co.cities.map(c => {
                  const open = openCity.has(c.key);
                  return (
                    <div className="cv-pil-city" key={c.key}>
                      <button className="cv-pil-cityhead" data-on={open} onClick={() => toggleCity(c.key)}>
                        <span className="cv-pil-cityname">{c.city}</span>
                        <span className="cv-pil-citymeta">
                          {c.floored > 0 && <b>★ {c.floored}</b>}
                          {c.n} work{c.n === 1 ? "" : "s"} · {c.venues.length} venue{c.venues.length === 1 ? "" : "s"}
                        </span>
                        <span className="cv-pil-caret" data-open={open || undefined}>▸</span>
                      </button>
                      <Fold open={open}>{c.venues.map(v => (
                        <div className="cv-pil-venue" key={v.name}>
                          <div className="cv-pil-venuename">{v.name} <span>· {v.list.length}</span></div>
                          <PilReel works={v.list} go={go} />
                        </div>
                      ))}</Fold>
                    </div>
                  );
                })}
                {/* a PLACE has no works behind it — it is somewhere to go, not a set of pictures to
                    look at — so it renders as a plain row rather than a collapsible city. */}
                {(co.places || []).map(pl => (
                  <div className="cv-pil-place" key={pl.id}>
                    <div className="cv-pil-placehead">
                      <span className="cv-pil-placename">{pl.title}</span>
                      <span className="cv-pil-placecity">{pl.city}</span>
                    </div>
                    {pl.note && <div className="cv-pil-placenote">{pl.note}</div>}
                  </div>
                ))}</Fold>
              </div>
            );
          })}

          {wishUnplaced.length > 0 && (
            <div className="cv-pil-city">
              <button className="cv-pil-cityhead" data-on={showUnplaced} onClick={() => setShowUnplaced(v => !v)}>
                <span className="cv-pil-cityname">Home not known</span>
                <span className="cv-pil-citymeta">{wishUnplaced.length} works</span>
                <span className="cv-pil-caret" data-open={showUnplaced || undefined}>▸</span>
              </button>
              <Fold open={showUnplaced}>
                <div className="cv-pil-venue">
                  <div className="cv-pil-venuename">No P195 on the record <span>· {wishUnplaced.length}</span></div>
                  <PilReel works={wishUnplaced} go={go} />
                </div>
              </Fold>
            </div>
          )}
          <div className="cv-pil-total r-mono">
            {wishCities.reduce((n, c) => n + c.n, 0) + wishUnplaced.length} works you're chasing, across {wishCities.length} cities
          </div>
        </div>
      )}
    </div>
  );
}

// ——— Portrait: reads your taste back to you (Canvas's answer to Rotation's Stories).
// Everything computed client-side from the loaded canon + overlays — no new data.
const hexHue = (hex) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); if (!m) return 0;
  const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return -1;   // grey → sorts to the end
  let h; if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};
const AFFINITY = new Set(window.CANVAS_AFFINITY || []);

// ——— Portrait modules of 2026-12-16 (the weather, what converts, how old they were, lifelines, and the
// palette by century). They keep the page's two registers: works MET carry the biography (terracotta),
// works still chased the green-grey horizon. "Loved" is the page's own test — floored or marked
// (isFloored || softMark) — and love points are the page's own (floored 3, marked 1). Learned from the
// Portrait audit's open rows (7, 9, 10, 13): every number a reader needs is printed, never left in a
// hover title; everything that responds to a click is a real <button> or <a> with the focus ring; phone
// targets are 24px or more; every chart has a scale or printed values.
const P_FAMS = [["umber", 0, 50], ["ochre", 50, 78], ["olive", 78, 150], ["verdigris", 150, 200], ["slate", 200, 262], ["violet", 262, 312], ["rose", 312, 360]];
// the palette's colour families, counted the same way the page always has (greys apart)
const palFamilies = (list) => {
  const cnt = { grey: 0 };
  for (const c of list) { const h = hexHue(c); if (h < 0) { cnt.grey++; continue; } const f = P_FAMS.find(([, a, b]) => h >= a && h < b); if (f) cnt[f[0]] = (cnt[f[0]] || 0) + 1; }
  return Object.entries(cnt).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
};
const palHueKey = (c) => { const h = hexHue(c); return h < 0 ? 999 : h; };
// a hue-sorted list spread evenly over S slots, so every selection fills the same strip and a change
// of selection can slide each slot to its new colour instead of cutting
const palResample = (list, S) => { const out = new Array(S), n = list.length; for (let i = 0; i < S; i++) out[i] = n ? list[Math.floor(i * n / S)] : null; return out; };
const P_WX_KINDS = [["season", "Season"], ["time", "Time of day"], ["weather", "Weather"], ["water", "Water"]];
// two spellings of one condition count once (the tours write both)
const P_WX_FOLD = { "weather:sunlit": "weather:sunlight", "time:moonlit": "time:moonlight" };
const P_NOW = new Date().getFullYear();
const pPct = (a, b) => b ? Math.round(100 * a / b) : 0;
const pCap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;
// a link to a work that reads as part of a sentence but is a real, focusable <a>
const PWorkLink = ({ w, go }) => <a className="cv-p-link" href={"#/work/" + w.id} onClick={(e) => { e.preventDefault(); go("work", w.id); }}>{w.title}</a>;

// everything the new modules need, from the works Portrait already holds (met = !isUnseen)
function portraitMore(data) {
  const met = data.metW, chase = data.chaseW, PAL = window.CANVAS_PALETTE || {}, HUNT = window.CANVAS_HUNT || {};
  const lov = (w) => isFloored(w) || softMark(w);   // the page's "loved"
  // A. the weather — conditions the tours name (season / time / weather / water), works met only
  const wxK = new Set(P_WX_KINDS.map(k => k[0])); const wxT = {}; let wxBase = 0, wxBaseL = 0;
  for (const w of met) {
    const h = HUNT[w.id]; if (!h) continue;
    const ts = new Set(h.filter(t => wxK.has(t.slice(0, t.indexOf(":")))).map(t => P_WX_FOLD[t] || t)); if (!ts.size) continue;
    const l = lov(w); wxBase++; if (l) wxBaseL++;
    for (const t of ts) { const e = wxT[t] = wxT[t] || { n: 0, l: 0 }; e.n++; if (l) e.l++; }
  }
  // the floor rises with the base: 8 works was 4% of the first 210, and 1 in 25 keeps the list to conditions that recur
  const wxMin = Math.max(8, Math.ceil(wxBase * 0.04));
  const wxRows = Object.entries(wxT).filter(([, e]) => e.n >= wxMin).map(([t, e]) => {
    const i = t.indexOf(":"), seen = pPct(e.n, wxBase), love = pPct(e.l, wxBaseL);
    return { kind: t.slice(0, i), term: t.slice(i + 1), n: e.n, l: e.l, seen, love, d: love - seen };
  }).sort((a, b) => b.d - a.d || b.love - a.love || a.term.localeCompare(b.term));
  const claim = wxRows.filter(r => Math.abs(r.d) >= 3 && r.l >= 5);
  const pull = claim.filter(r => r.d > 0)[0] || null, push = claim.filter(r => r.d < 0).slice(-1)[0] || null;
  const nearest = wxRows.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || b.l - a.l)[0] || null;
  const wx = { base: wxBase, baseL: wxBaseL, min: wxMin, rows: wxRows, pull, push, nearest, max: Math.max(1, ...wxRows.map(r => Math.max(r.seen, r.love))) };
  // B. what converts — loved ÷ met per museum, movement and artist
  const rate = (keysOf, min) => {
    const o = {};
    for (const w of met) for (const k of new Set(keysOf(w))) { const e = o[k] = o[k] || { k, n: 0, l: 0 }; e.n++; if (lov(w)) e.l++; }
    return Object.values(o).filter(e => e.n >= min).map(e => ({ ...e, r: pPct(e.l, e.n) }));
  };
  const hi = (rows) => rows.slice().sort((a, b) => b.l / b.n - a.l / a.n || b.n - a.n).slice(0, 6);
  const lo = (rows, top) => rows.filter(e => e.n >= 20 && !top.includes(e)).sort((a, b) => a.l / a.n - b.l / b.n || b.n - a.n).slice(0, 4);
  const artName = {}; for (const w of met) if (!artName[w.artistId]) artName[w.artistId] = w.artist.replace(/\s*\(.*\)$/, "");
  const musR = rate(w => seenAtIds(w).filter(id => MUS_BY_ID[id]), 15).map(e => ({ ...e, name: MUS_BY_ID[e.k].name.replace(/\s*\(.*\)$/, "") }));
  const movR = rate(w => movsOf(w), 15).map(e => ({ ...e, name: e.k }));
  const artR = rate(w => isAnonArtist(w.artistId) ? [] : [w.artistId], 8).map(e => ({ ...e, name: artName[e.k] }));
  const musTop = hi(musR), movTop = hi(movR), artTop = hi(artR);
  const cv = { mus: musTop, mov: movTop, art: artTop, movLow: lo(movR, movTop), artLow: lo(artR, artTop), nMus: musR.length, nMov: movR.length, nArt: artR.length };
  // C. how old they were — the artist's age when the work was made (kept 12–100), works met
  let both = 0; const ages = [];
  for (const w of met) {
    const a = AD.artists[w.artistId]; if (!a || typeof a.born !== "number" || typeof w.year !== "number" || !w.year) continue;
    both++; const age = w.year - a.born; if (age < 12 || age > 100) continue;
    ages.push({ w, age, l: lov(w) });
  }
  let ag = null;
  if (ages.length) {
    const lo5 = Math.floor(Math.min(...ages.map(a => a.age)) / 5) * 5, hi5 = Math.floor(Math.max(...ages.map(a => a.age)) / 5) * 5 + 5;
    const bins = []; for (let a = lo5; a < hi5; a += 5) bins.push({ a, n: 0, l: 0 });
    for (const r of ages) { const b = bins[Math.floor((r.age - lo5) / 5)]; b.n++; if (r.l) b.l++; }
    const la = ages.filter(r => r.l).sort((a, b) => a.age - b.age || a.w.year - b.w.year);
    const m = la.length, med = m ? (m % 2 ? la[(m - 1) / 2].age : (la[m / 2 - 1].age + la[m / 2].age) / 2) : null;
    const max = Math.max(...bins.map(b => b.n));
    const step = [5, 10, 20, 25, 50, 100, 200, 250, 500].find(s => max / s <= 5) || 1000;
    const ticks = []; for (let v = 0; v <= max; v += step) ticks.push(v);
    const young = la[0] || null, old = la.length ? la.slice().sort((a, b) => b.age - a.age || b.w.year - a.w.year)[0] : null;
    ag = { both, kept: ages.length, loved: m, bins, lo: lo5, hi: hi5, max, ticks, med, young, old };
  }
  // D. lifelines — the 14 artists with the most love points (the page's ranking) who have a birth year
  const ll = data.artists.filter(a => AD.artists[a.id] && typeof AD.artists[a.id].born === "number").slice(0, 14).map(a => {
    const A = AD.artists[a.id], died = typeof A.died === "number" ? A.died : null;
    const marks = met.filter(w => w.artistId === a.id && lov(w) && typeof w.year === "number" && w.year).map(w => w.year).sort((x, y) => x - y);
    // no death year: alive if born within a long lifetime of today, else the bar ends at the last work
    const living = died === null && A.born > P_NOW - 105;
    const end = died !== null ? died : living ? P_NOW : Math.max(A.born + 1, ...marks);
    return { id: a.id, name: a.name, love: a.love, born: A.born, died, living, end, marks };
  }).sort((a, b) => a.born - b.born || a.end - b.end);
  const lifeLo = ll.length ? Math.floor(Math.min(...ll.map(r => r.born)) / 50) * 50 : 1800;
  const lifeHi = ll.length ? Math.max(P_NOW, ...ll.map(r => r.end)) : P_NOW;
  // the axis is shared, but a stretch of more than a century that NO life on it covers (Leonardo, then
  // nobody until Hokusai) is cut out and drawn as a marked break, so the crowded centuries get the width
  const segs = []; const spans = ll.map(r => [r.born, r.end]).sort((a, b) => a[0] - b[0]);
  let s0 = lifeLo, e0 = null;
  for (const [b, e] of spans) {
    if (e0 !== null && b - e0 > 100) { const cutA = Math.ceil((e0 + 1) / 50) * 50, cutB = Math.floor((b - 1) / 50) * 50; if (cutB - cutA >= 100) { segs.push([s0, cutA]); s0 = cutB; } }
    e0 = e0 === null ? e : Math.max(e0, e);
  }
  segs.push([s0, lifeHi]);
  const GAP = 24;   // the break's width, in years of the scale around it
  const offs = []; let tot = 0; for (const [a, b] of segs) { offs.push(tot); tot += (b - a) + GAP; } tot -= GAP;
  const lifeX = (y) => { for (let k = segs.length - 1; k >= 0; k--) if (y >= segs[k][0] || k === 0) return (offs[k] + (y - segs[k][0])) / tot * 100; return 0; };
  const lifeTicks = []; for (const [a, b] of segs) for (let y = Math.ceil(a / 50) * 50; y <= b; y += 50) lifeTicks.push(y);
  const breaks = segs.slice(1).map((sg, k) => ({ from: segs[k][1], to: sg[0], x: (offs[k + 1] - GAP / 2) / tot * 100 }));
  const life = { rows: ll, lo: lifeLo, hi: lifeHi, ticks: lifeTicks, x: lifeX, breaks, segs };
  // E. the palette by century — the centuries labelled as the century columns are
  const byCent = {};
  const add = (w, into) => { const p = PAL[w.id]; if (!p || !p[0] || !w.year) return; const c = Math.floor((w.year - 1) / 100) + 1; const e = byCent[c] = byCent[c] || { met: [], chase: [] }; e[into].push(p[0]); };
  for (const w of met) add(w, "met"); for (const w of chase) add(w, "chase");
  for (const c in byCent) { byCent[c].met.sort((a, b) => palHueKey(a) - palHueKey(b)); byCent[c].chase.sort((a, b) => palHueKey(a) - palHueKey(b)); }
  const cents = Object.keys(byCent).map(Number).filter(c => byCent[c].met.length >= 8).sort((a, b) => a - b);
  const pal = { all: { met: data.swatches, chase: data.chaseSwatches }, byCent, cents };
  return { wx, cv, ag, life, pal };
}

// E. THE PALETTE, BY CENTURY (2026-12-16). The two strips (met above, still chasing beneath) are now a
// fixed number of slots holding the selection's hue-sorted colours spread across them, and each slot's
// colour eases (.cv-p-spectrum i transition), so switching century slides the strip to its new palette.
// ▶ walks the centuries in order, ~1.6 s each, and stops on the last; pressing a chip stops it.
function PortraitPalette({ pal, centLbl }) {
  const [slots] = useState(() => (window.matchMedia && window.matchMedia("(max-width: 620px)").matches) ? 200 : 480);
  const [sel, setSel] = useState("all");
  const [playing, setPlaying] = useState(false);
  const cents = pal.cents;
  useEffect(() => {
    if (!playing) return;
    const i = cents.indexOf(sel);
    if (i < 0 || i >= cents.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setSel(cents[i + 1]), 1600);
    return () => clearTimeout(t);
  }, [playing, sel]);
  const cur = sel === "all" ? pal.all : pal.byCent[sel];
  const metS = useMemo(() => palResample(cur.met, slots), [sel, slots]);
  const chaseS = useMemo(() => palResample(cur.chase, slots), [sel, slots]);
  const fams = useMemo(() => palFamilies(cur.met), [sel]);
  const pick = (c) => { setPlaying(false); setSel(c); };
  const play = () => { if (playing) { setPlaying(false); return; } setSel(cents[0]); setPlaying(true); };
  return (
    <div className="cv-p-sec">
      <div className="cv-p-lbl">The palette of your taste</div>
      {cents.length > 1 && (
        <div className="cv-p-chips" role="group" aria-label="Palette by century">
          <button type="button" className="cv-p-chip" aria-pressed={sel === "all"} onClick={() => pick("all")}>All</button>
          {cents.map(c => <button type="button" className="cv-p-chip" key={c} aria-pressed={sel === c} onClick={() => pick(c)}>{centLbl(c)}</button>)}
          <button type="button" className="cv-p-chip cv-p-play" aria-pressed={playing} aria-label={playing ? "Stop walking the centuries" : "Walk the centuries in order"} onClick={play}>{playing ? "■ stop" : "▶ play"}</button>
        </div>
      )}
      <div className="cv-p-spectrum" data-slots={slots}>{metS.map((c, i) => <i key={i} style={{ backgroundColor: c || "#ddd6cb" }} />)}</div>
      {pal.all.chase.length > 0 && (
        <>
          <div className="cv-p-lbl cv-p-lbl-chase cv-p-sublbl">Still chasing</div>
          <div className="cv-p-spectrum cv-p-spectrum-chase" data-slots={slots}>{chaseS.map((c, i) => <i key={i} style={{ backgroundColor: c || "#ddd6cb" }} />)}</div>
        </>
      )}
      <div className="cv-p-note">
        the dominant colour of every work you've met{sel !== "all" && <> from the <b>{centLbl(sel)}</b></>}, {cur.met.length} of them, sorted across the spectrum —
        {" "}mostly <b>{fams[0] && fams[0][0]}</b>{fams[1] && <> and <b>{fams[1][0]}</b></>}
        {fams[2] && <>, a seam of <b>{fams[2][0]}</b></>}
        {" "}({fams.slice(0, 3).map(([, n]) => n).join(" / ")} works)
        {pal.all.chase.length > 0 && (cur.chase.length > 0
          ? <>; beneath it, the {cur.chase.length} you're still chasing{sel !== "all" && " from then"}</>
          : <>; none of the works you're still chasing is from then</>)}
      </div>
    </div>
  );
}

// B. WHAT CONVERTS — the share of what you met that moved you
function PRateList({ title, rows, onPick, low }) {
  if (!rows.length) return null;
  return (
    <div className={"cv-p-ratelist" + (low ? " cv-p-ratelist-low" : "")}>
      <div className="cv-p-lbl cv-p-sublbl">{title}</div>
      {rows.map(r => (
        <button type="button" className="cv-p-raterow" key={r.k} onClick={() => onPick(r)}>
          <span className="cv-p-ratelbl">{r.name}</span>
          <span className="cv-p-bartrack"><i style={{ width: r.r + "%" }} /></span>
          <span className="cv-p-raten">{r.r}% · {r.l} of {r.n}</span>
        </button>
      ))}
    </div>
  );
}
function PortraitConverts({ cv, go }) {
  if (!cv.mus.length && !cv.mov.length && !cv.art.length) return null;
  return (
    <div className="cv-p-sec">
      <div className="cv-p-lbl">What converts</div>
      <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 12 }}>of the works you've met, the share that moved you — loved (floored or marked) out of met, for the museums and movements where you've met 15 or more and the artists where you've met 8 or more; the bar runs from none to all</div>
      <div className="cv-p-rates">
        <div><PRateList title="Museums" rows={cv.mus} onPick={(r) => go("museum", r.k)} /></div>
        <div>
          <PRateList title="Movements" rows={cv.mov} onPick={(r) => go("wall", movSlug(r.k))} />
          <PRateList title="Often met, seldom loved" rows={cv.movLow} low onPick={(r) => go("wall", movSlug(r.k))} />
        </div>
        <div>
          <PRateList title="Artists" rows={cv.art} onPick={(r) => go("artist", r.k)} />
          <PRateList title="Often met, seldom loved" rows={cv.artLow} low onPick={(r) => go("artist", r.k)} />
        </div>
      </div>
    </div>
  );
}

// C. HOW OLD THEY WERE — five-year bins; the pale shape is everything met from that age, the terracotta
// inside it the works that moved you, on the same scale
function PortraitAges({ ag, go }) {
  if (!ag || !ag.loved) return null;
  const span = ag.hi - ag.lo, X = (a) => ((a - ag.lo) / span * 100) + "%";
  const xt = []; for (let a = Math.ceil(ag.lo / 10) * 10; a <= ag.hi; a += 10) xt.push(a);
  const medTxt = String(ag.med);
  const nm = (w) => w.artist.replace(/\s*\(.*\)$/, "");
  return (
    <div className="cv-p-sec">
      <div className="cv-p-lbl">How old they were</div>
      <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 10 }}>the artist's age when each work was made, from the {ag.both} works you've met that carry both the work's year and the artist's birth year ({ag.kept} of them at an age from 12 to 100) — the pale shape is everything you've met from that age, the terracotta inside it what moved you</div>
      <p className="cv-p-prose cv-p-lead">
        The works that moved you were made at a median age of <b>{medTxt}</b> — the youngest,
        {" "}<PWorkLink w={ag.young.w} go={go} /> by {nm(ag.young.w)}, at <b>{ag.young.age}</b>; the oldest,
        {" "}<PWorkLink w={ag.old.w} go={go} /> by {nm(ag.old.w)}, at <b>{ag.old.age}</b>.
      </p>
      <div className="cv-p-age">
        <div className="cv-p-agey">{ag.ticks.map(v => <span key={v} style={{ bottom: (v / ag.max * 100) + "%" }}>{v}</span>)}</div>
        <div className="cv-p-ageplot">
          {ag.ticks.map(v => <i key={v} className="cv-p-agegrid" style={{ bottom: (v / ag.max * 100) + "%" }} />)}
          {ag.bins.map(b => (
            <div className="cv-p-agebin" key={b.a} data-age={b.a} data-n={b.n} data-l={b.l} style={{ left: X(b.a), width: (5 / span * 100) + "%" }}>
              <span className="cv-p-agebar-all" style={{ height: (b.n / ag.max * 100) + "%" }} />
              <span className="cv-p-agebar" style={{ height: (b.l / ag.max * 100) + "%" }} />
            </div>
          ))}
          <div className="cv-p-agemed" style={{ left: X(ag.med + 0.5) }}><span>median {medTxt}</span></div>
        </div>
        <div className="cv-p-agex">{xt.map(a => <span key={a} style={{ left: X(a) }}>{a}</span>)}</div>
      </div>
      <div className="cv-p-note"><i className="cv-p-key" /> moved you · <i className="cv-p-key cv-p-key-pale" /> everything you've met · the scale on the left counts works; the ages along the bottom are the artist's</div>
    </div>
  );
}

// D. LIFELINES — birth to death on one shared axis, sorted by birth, a mark at every loved work met.
// On a phone the chart scrolls inside its own box (as the century row does) and opens on the stretch
// with the most marks.
function PortraitLifelines({ life, go }) {
  const boxRef = useRef(null);
  useEffect(() => {
    const e = boxRef.current; if (!e || e.scrollWidth <= e.clientWidth + 1) return;
    const W = e.scrollWidth, cw = e.clientWidth;
    const xs = []; for (const r of life.rows) for (const y of r.marks) xs.push(life.x(y) / 100 * W);
    xs.sort((a, b) => a - b);
    let best = 0, bestN = -1, j = 0;
    // the window keeps clear of the faded 22px edges
    for (let i = 0; i < xs.length; i++) { while (j < xs.length && xs[j] <= xs[i] + cw - 44) j++; if (j - i > bestN) { bestN = j - i; best = xs[i]; } }
    e.scrollLeft = Math.max(0, Math.min(W - cw, best - 22));
  }, []);
  if (!life.rows.length) return null;
  const X = life.x;
  return (
    <div className="cv-p-sec">
      <div className="cv-p-lbl">Lifelines</div>
      <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 10 }}>the lives of the {life.rows.length} artists whose works have moved you most (the same love points as above), birth to death on one line of years, oldest first — a mark for every work of theirs you've met and love, at the year it was made; read straight down to see who was alive together{life.breaks.length > 0 && <> (the years none of them lived, {life.breaks.map(b => b.from + "–" + b.to).join(", ")}, are cut out at the //)</>}</div>
      <div className="cv-p-life" ref={boxRef}>
        <div className="cv-p-life-in">
          {life.ticks.map(y => <i key={y} className="cv-p-lifegrid" style={{ left: X(y) + "%" }} />)}
          {life.rows.map(r => {
            const l = X(r.born), w = X(r.end) - l, right = l > 78;
            return (
              <button type="button" className="cv-p-liferow" key={r.id} data-born={r.born} data-end={r.end} onClick={() => go("artist", r.id)}>
                <span className="cv-p-lifename" style={right ? { right: (100 - X(r.end)) + "%" } : { left: l + "%" }}>
                  <b>{r.name}</b> {r.born}–{r.died !== null ? r.died : r.living ? "" : "?"} · {r.marks.length} loved
                </span>
                <span className={"cv-p-lifebar" + (r.living ? " cv-p-lifebar-open" : "")} style={{ left: l + "%", width: w + "%" }} />
                {r.marks.map((y, k) => <span key={k} className="cv-p-lifemark" style={{ left: X(y + 0.5) + "%" }} />)}
              </button>
            );
          })}
          {life.breaks.map(b => <i key={b.from} className="cv-p-lifebreak" style={{ left: b.x + "%" }} />)}
          <div className="cv-p-lifeaxis">
            {life.ticks.map(y => <span key={y} style={{ left: X(y) + "%" }}>{y}</span>)}
            {life.breaks.map(b => <span key={"b" + b.from} className="cv-p-lifebreak-lbl" style={{ left: b.x + "%" }}>//</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

// A. THE WEATHER OF YOUR TASTE — share of what you've seen against share of what you love, per condition
function PortraitWeather({ wx }) {
  if (!wx.rows.length) return null;
  const side = (r) => <><b>{r.seen}%</b> of what you've seen and <b>{r.love}%</b> of what you love</>;
  let lead;
  if (wx.pull || wx.push) {
    lead = <>
      {wx.pull && <>{pCap(wx.pull.term)} is {side(wx.pull)}</>}
      {wx.pull && wx.push && "; "}
      {wx.push && <>{wx.pull ? wx.push.term : pCap(wx.push.term)} is {side(wx.push)}</>}
      {!wx.push && <>; nothing pulls the other way by 3 points or more</>}
      {!wx.pull && <>; nothing pulls toward love by 3 points or more</>}.
    </>;
  } else if (wx.nearest) {
    lead = <>No condition here pulls your love toward it or away from it by 3 points or more. The furthest apart is {wx.nearest.term}, {side(wx.nearest)} — {wx.baseL} of these {wx.base} works are ones you love, so the two shares can hardly part.</>;
  }
  const W = (v) => (v / wx.max * 100) + "%";
  return (
    <div className="cv-p-sec">
      <div className="cv-p-lbl">The weather of your taste</div>
      <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 10 }}>the seasons, hours, weather and water the tours name, in the {wx.base} works you've met that have one ({wx.baseL} of them loved); a condition shows once it is in {wx.min} or more of them, ordered by how much more you love it than you meet it</div>
      <p className="cv-p-prose cv-p-lead">{lead}</p>
      <div className="cv-p-wx">
        {P_WX_KINDS.map(([k, label]) => {
          const rows = wx.rows.filter(r => r.kind === k); if (!rows.length) return null;
          return (
            <div className="cv-p-wxkind" key={k}>
              <div className="cv-p-lbl cv-p-sublbl">{label}</div>
              {rows.map(r => (
                <div className="cv-p-wxrow" key={r.term} data-term={r.kind + ":" + r.term}>
                  <span className="cv-p-wxlbl">{r.term}</span>
                  <span className="cv-p-wxpair">
                    <span className="cv-p-wxline"><span className="cv-p-wxtrack"><i className="cv-p-wxseen" style={{ width: W(r.seen) }} /></span><span className="cv-p-wxn">{r.seen}%</span></span>
                    <span className="cv-p-wxline"><span className="cv-p-wxtrack"><i className="cv-p-wxlove" style={{ width: W(r.love) }} /></span><span className="cv-p-wxn cv-p-wxn-love">{r.love}%</span></span>
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div className="cv-p-note"><i className="cv-p-key cv-p-key-grey" /> of what you've seen · <i className="cv-p-key" /> of what you love — each bar's share is printed beside it</div>
    </div>
  );
}

function Portrait({ go }) {
  const PAL = window.CANVAS_PALETTE || {};
  const data = useMemo(() => {
    const works = WORKS.map(enrich);
    // BIOGRAPHY vs HORIZON (Fuad 2026-08-22 QC). Since the photo-import ~40% of the canon is
    // works never seen, and every figure here silently included them — "you've stood in front
    // of 1,894 works" was false, and an imported wish-list could crown the favourite artist.
    // Met works carry the biography; the chase is stated as its own register, like the map.
    const met = works.filter(w => !isUnseen(w));
    const chase = works.filter(isUnseen);
    const loved = met.filter(w => isFloored(w) || softMark(w));
    const museums = new Set(), countries = new Set();
    for (const w of met) for (const id of (Array.isArray(w.seenAt) ? w.seenAt : [w.seenAt || w.at])) { const m = MUS_BY_ID[id]; if (m) { museums.add(m.id); countries.add(m.country); } }
    // the chase's cities are the MAP's cities (Portrait audit 2026-12-16, 3): the same wishPlace()
    // fold of districts and near-duplicates the map's to-see list runs, so the two counts agree
    const chaseCities = new Set(), mapCities = mapVisitedCities();
    for (const w of chase) { const k = wishPlace(w, mapCities).cKey; if (k) chaseCities.add(k); }
    // artists ranked by impact — met works only
    const byArtist = {};
    for (const w of met) { if (isAnonArtist(w.artistId)) continue; const r = byArtist[w.artistId] = byArtist[w.artistId] || { id: w.artistId, name: w.artist.replace(/\s*\(.*\)$/, ""), n: 0, love: 0 }; r.n++; if (isFloored(w)) r.love += 3; if (softMark(w)) r.love += 1; }
    const artists = Object.values(byArtist).sort((a, b) => b.love - a.love || b.n - a.n);
    const found = artists.filter(a => !AFFINITY.has(a.id) && a.love >= 4).slice(0, 14);
    // "Calling from afar" (Fuad 2026-08-27): the same love scoring over CHASE works — wish works do
    // carry floored/liked marks from deck verdicts and imports, so this is non-empty. Excludes the
    // affinities and anyone already in `found` (a met-loved artist isn't "calling from afar").
    // Waiting to be met means NO work met (Portrait audit 2026-12-16, 8: six of the eight had been
    // met). An artist already met who has more to see belongs to the first list instead, whose chip
    // says how many more wait (toSee below).
    const byArtistChase = {};
    for (const w of chase) { if (isAnonArtist(w.artistId)) continue; const r = byArtistChase[w.artistId] = byArtistChase[w.artistId] || { id: w.artistId, name: w.artist.replace(/\s*\(.*\)$/, ""), n: 0, love: 0 }; r.n++; if (isFloored(w)) r.love += 3; if (softMark(w)) r.love += 1; }
    for (const a of found) a.toSee = byArtistChase[a.id] ? byArtistChase[a.id].n : 0;
    const calling = Object.values(byArtistChase).filter(a => !AFFINITY.has(a.id) && !byArtist[a.id] && a.love >= 4).sort((a, b) => b.love - a.love || b.n - a.n).slice(0, 8);
    // movements (loved among met)
    const movCount = {};
    // via movsOf so the labels are the cleaned ones the Wall's chips use — these bars link there
    for (const w of loved) for (const m of movsOf(w)) movCount[m] = (movCount[m] || 0) + 1;
    const movements = Object.entries(movCount).sort((a, b) => b[1] - a[1]).slice(0, 8);
    // chase register over movements (Fuad 2026-08-27): the loved-met bars ABOVE are the biography and
    // stay untouched; here every chase work adds to a parallel green count — wish works rarely carry
    // love marks, so this is ALL chase, not loved-gated. Two things fall out: a "+N" addendum per shown
    // movement, and the movements that are invisible in loved-met but heavy in chase (appended below).
    const movChase = {};
    for (const w of chase) for (const m of movsOf(w)) movChase[m] = (movChase[m] || 0) + 1;
    const shownMov = new Set(movements.map(e => e[0]));
    const movChaseOnly = Object.entries(movChase).filter(([m]) => !shownMov.has(m)).sort((a, b) => b[1] - a[1]).slice(0, 3);
    // centuries — met and chase kept apart, the same two registers the map wears
    const cent = {};
    for (const w of works) { if (!w.year) continue; const c = Math.floor((w.year - 1) / 100) + 1; const e = cent[c] = cent[c] || { met: 0, chase: 0 }; e[isUnseen(w) ? "chase" : "met"]++; }
    const centuries = Object.entries(cent).map(([c, v]) => ({ c: +c, met: v.met, chase: v.chase, n: v.met + v.chase })).sort((a, b) => a.c - b.c);
    // palette spectrum — dominant swatch of every work that has one, sorted by hue. Met and chase
    // are two strips (Portrait audit 2026-12-16, 6: 63% of the one strip was works not yet seen);
    // the families below name the met strip, the taste. Greys (hue −1) sort to the END (audit 12).
    const swatches = [], chaseSwatches = [];
    for (const w of works) { const p = PAL[w.id]; if (p && p[0]) (isUnseen(w) ? chaseSwatches : swatches).push(p[0]); }
    const hueKey = (c) => { const h = hexHue(c); return h < 0 ? 999 : h; };
    swatches.sort((a, b) => hueKey(a) - hueKey(b));
    chaseSwatches.sort((a, b) => hueKey(a) - hueKey(b));
    // the spectrum, named: cluster the swatches into hue families the caption can speak
    const famDef = [["umber", 0, 50], ["ochre", 50, 78], ["olive", 78, 150], ["verdigris", 150, 200], ["slate", 200, 262], ["violet", 262, 312], ["rose", 312, 360]];
    const famCount = { grey: 0 };
    for (const c of swatches) { const h = hexHue(c); if (h < 0) { famCount.grey++; continue; } const f = famDef.find(([, a, b]) => h >= a && h < b); if (f) famCount[f[0]] = (famCount[f[0]] || 0) + 1; }
    const families = Object.entries(famCount).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    // what you keep looking at — depicted motifs (P180), weighted by love. Proper nouns are
    // dropped (sitters and places aren't motifs) and pure atmosphere is stoplisted, or "sky"
    // wins every taste it is pointed at.
    const STOP = new Set(["sky", "cloud", "clouds", "daylight", "shadow", "grass", "standing", "sitting", "strolling", "contre-jour", "landscape"]);
    // Met and chase are counted apart (Portrait audit 2026-12-16, 5: 77% of the marked works feeding
    // the pills were still to see): the pills are the works met, and a smaller green row beneath
    // shows what leads among the works still chased.
    const subjCount = {}, subjChase = {};
    // HUNT-FIRST (Fuad 2026-08-26): motifs now come from OUR OWN prose (art_hunt.js — mined
    // from tours/reads, incl. the conditions Wikidata never records: morning, nocturne, mist).
    // Wikidata P180 stays only as the fallback for works with no text yet, so coverage grows
    // as tours complete — which is the accuracy plan.
    const HUNT = window.CANVAS_HUNT || {};
    for (const w of works) {
      const wt = isFloored(w) ? 3 : softMark(w) ? 1 : 0; if (!wt) continue;
      const into = isUnseen(w) ? subjChase : subjCount;
      const h = HUNT[w.id];
      if (h) {
        for (const ft of h) { const t = ft.split(':')[1]; if (STOP.has(t)) continue; into[t] = (into[t] || 0) + wt; }
        continue;
      }
      const s = SUBJ[w.id]; if (!s) continue;
      for (const d of (s.d || [])) { const raw = String(d); if (/^[A-ZÀ-Ż]/.test(raw)) continue; const t = raw.toLowerCase(); if (STOP.has(t)) continue; into[t] = (into[t] || 0) + wt; }
    }
    // 14 → 24 (Fuad 2026-08-26: "let 3 rows be displayed") — with the hunt terms feeding
    // this, the chip cloud earns roughly three wrapped rows at desktop width.
    const motifs = Object.entries(subjCount).sort((a, b) => b[1] - a[1]).slice(0, 24);
    const motifsChase = Object.entries(subjChase).sort((a, b) => b[1] - a[1]).slice(0, 12);
    // breadth vs depth — the whole canon speaks here (an artist chased is still a taste)
    // same exclusion: "spans N artists" must not count the anonymous bucket as one of them, and the
    // deepest-artist line must never be able to name it.
    const perArtist = {}; for (const w of works) if (!isAnonArtist(w.artistId)) perArtist[w.artistId] = (perArtist[w.artistId] || 0) + 1;
    const singles = Object.values(perArtist).filter(n => n === 1).length;
    const deepEntry = Object.entries(perArtist).sort((a, b) => b[1] - a[1])[0];
    const deepWork = deepEntry && works.find(w => w.artistId === deepEntry[0]);
    return {
      total: met.length, loved: loved.length,
      floored: met.filter(w => w.floored || w.favorite).length,
      museums: museums.size, countries: countries.size,
      chase: chase.length, chaseCities: chaseCities.size,
      artists, found, calling, movements, movChase, movChaseOnly, centuries, swatches, chaseSwatches, families, motifs, motifsChase,
      breadth: { artists: Object.keys(perArtist).length, singles, deepId: deepEntry ? deepEntry[0] : null, deepN: deepEntry ? deepEntry[1] : 0, deepName: deepWork ? deepWork.artist.replace(/\s*\(.*\)$/, "") : "" },
      topMovement: movements[0], favArtist: artists[0],
      metW: met, chaseW: chase,   // for portraitMore (the 2026-12-16 modules)
    };
  }, []);
  const more = useMemo(() => portraitMore(data), [data]);

  const cy = (c) => c >= 1 ? c + (["th", "st", "nd", "rd"][((c % 100 - c % 10 !== 10) && c % 10 < 4) ? c % 10 : 0] || "th") : "";
  // A column is labelled by the years it holds (Portrait audit 2026-12-16, 1): century c runs
  // (c−1)·100+1 … c·100, so the 19th century (1801–1900) reads "1800s". The label used to be the
  // century's END, a hundred years late. c ≤ 0 is BCE, the (1−c)th century BCE, labelled the same
  // way: c = −8 holds 900–801 BCE and reads "800s" over "BCE" (c = 0, 100–1 BCE, reads "100–1").
  const centTitle = (c) => c >= 1 ? cy(c) + " century" : cy(1 - c) + " century BCE";
  // the BCE line hangs below its label (cv-p-centbce) so those columns keep the shared floor
  const centLbl = (c) => c >= 1 ? (c === 1 ? "1–100" : (c - 1) * 100 + "s")
    : <>{c === 0 ? "100–1" : -c * 100 + "s"}<span className="cv-p-centbce">BCE</span></>;
  // on a phone the century row scrolls (Fuad 2026-08-22); it opens at the recent end, where the works are
  const centRef = useRef(null);
  useEffect(() => { const e = centRef.current; if (e && e.scrollWidth > e.clientWidth) e.scrollLeft = e.scrollWidth; }, []);
  const maxCent = Math.max(...data.centuries.map(c => c.n), 1);
  const maxMov = data.movements.length ? data.movements[0][1] : 1;

  return (
    <div className="cv-portrait">
      <p className="cv-p-read">
        You've stood in front of <b>{data.total}</b> works across <b>{data.museums}</b> museums in <b>{data.countries}</b> countries —
        {" "}<b>{data.loved}</b> of them moved you, <b>{data.floored}</b> stopped you cold.
        {data.chase > 0 && <> Another <b onClick={() => go("map")} style={{ cursor: "pointer", color: "oklch(0.45 0.12 150)" }}>{data.chase}</b> are waiting for you in <b>{data.chaseCities}</b> cities.</>}
        {/* ranked by love points over works met (floored 3, marked 1), so the sentence says that,
            not "return to most" (Portrait audit 2026-12-16, 4) */}
        {data.favArtist && <> The artist whose works have moved you most is <b onClick={() => go("artist", data.favArtist.id)} style={{ cursor: "pointer", color: "var(--accent)" }}>{data.favArtist.name}</b>.</>}
        {data.topMovement && <> Your eye lives in <b onClick={() => go("wall", movSlug(data.topMovement[0]))} style={{ cursor: "pointer", color: "var(--accent)" }}>{data.topMovement[0]}</b> — it accounts for more of what you love than any other movement, by far.</>}
      </p>

      {/* the palette, switchable by century (2026-12-16) — PortraitPalette above */}
      <PortraitPalette pal={more.pal} centLbl={centLbl} />

      <div className="cv-p-cols">
        <div className="cv-p-sec">
          <div className="cv-p-lbl">Where your love lives — movements</div>
          {/* the first row spells "+N unseen" once, teaching the bare "+N"s below it
              (Fuad 2026-08-27: the bare green numbers read confusing) */}
          {data.movements.map(([m, n], mi) => (
            <div className="cv-p-bar cv-p-barlink" key={m} onClick={() => go("wall", movSlug(m))}
              title={`${n} loved works you've met · ${data.movChase[m] || 0} works you haven't seen yet — click for the wall`}>
              <span className="cv-p-barlbl">{m}</span>
              <span className="cv-p-bartrack"><i style={{ width: (n / maxMov * 100) + "%" }} /></span>
              {/* The green "+N" chase suffix is RETIRED here (Fuad 2026-09-13). These rows already
                  carry a number — the loved-met count — so a second one beside it in another colour
                  was two figures competing on a bar that only needs one. The chase count is still
                  on the row: the title above reads it out in words. The three chase-ONLY rows below
                  keep their "+N", because there it is the only number the row has. */}
              <span className="cv-p-barn">{n}</span>
            </div>
          ))}
          {/* chase-only movements (Fuad 2026-08-27): big on the horizon, invisible in loved-met.
              Rendered in the green register — a green bar sized to its own chase count, so the
              section stops hiding whole schools that are all still to be seen. */}
          {data.movChaseOnly.map(([m, n]) => (
            <div className="cv-p-bar cv-p-barlink" key={"chase-" + m} onClick={() => go("wall", movSlug(m))}
              title={`${n} works still to see by artists working in ${m}`}>
              <span className="cv-p-barlbl">{m}</span>
              <span className="cv-p-bartrack"><i className="cv-p-bartrack-chase" style={{ width: (n / maxMov * 100) + "%" }} /></span>
              <span className="cv-p-barn cv-p-barn-chase">+{n}</span>
            </div>
          ))}
        </div>

        <div className="cv-p-sec cv-p-sec-cent">
          <div className="cv-p-lbl">Across the centuries</div>
          {/* two registers, stacked: sienna = met, green = still chasing — the map's colour
              grammar carried over, so the histogram stops silently mixing the two.
              The key sits ABOVE the chart so the chart can be pushed to the section's floor
              (margin-top:auto) and its bars share a baseline with the movements bars beside
              it (Fuad 2026-08-22: "align floor-wise"). */}
          <div className="cv-p-note" style={{ marginTop: 2 }}><i className="cv-p-key" /> met · <i className="cv-p-key cv-p-key-chase" /> still chasing</div>
          <div className="cv-p-cent" ref={centRef}>
            {data.centuries.map(({ c, n, met, chase }) => (
              <div className="cv-p-centcol" key={c} title={`${centTitle(c)} — ${met} met, ${chase} to see`}>
                {chase > 0 && <span className="cv-p-centbar cv-p-centbar-chase" style={{ height: (chase / maxCent * 100) + "%" }} />}
                {met > 0 && <span className="cv-p-centbar" style={{ height: (met / maxCent * 100) + "%" }} />}
                <span className="cv-p-centlbl">{centLbl(c)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2026-12-16 modules, in the page's order: what converts carries the movements on to museums and
          artists, how old they were follows the centuries (time again), lifelines follow the artists
          they draw, and the weather sits before the motifs it shares the tours' terms with (the
          motifs stay last, by the owner's call below) */}
      <PortraitConverts cv={more.cv} go={go} />
      <PortraitAges ag={more.ag} go={go} />

      {/* "Where love struck hardest" was tried here and cut (Fuad 2026-08-22) — the hit-rate
          framing didn't earn its place. Motifs moved to the page's END, also his call. A rate
          came back on 2026-12-16 as "What converts" above, picked by him from a list: it differs
          by saying "N of M" on every row and by a floor on M, so one loved work of one cannot lead. */}
      {/* "Breadth and depth" DISABLED "for now" (Fuad 2026-08-22) — kept in place rather than
          deleted because the framing may return; the data.breadth computation still runs. */}
      {false && (
        <div className="cv-p-sec">
          <div className="cv-p-lbl">Breadth and depth</div>
          <p className="cv-p-prose">
            Your canon spans <b>{data.breadth.artists}</b> artists — <b>{data.breadth.singles}</b> of them
            represented by a single work, one encounter that earned its place. At the other end
            {data.breadth.deepId && <> stands <b onClick={() => go("artist", data.breadth.deepId)} style={{ cursor: "pointer", color: "var(--accent)" }}>{data.breadth.deepName}</b> with <b>{data.breadth.deepN}</b>.</>}
            {" "}A taste that collects widely and digs where it matters.
          </p>
        </div>
      )}

      {data.found.length > 0 && (
        <div className="cv-p-sec">
          <div className="cv-p-lbl">Who your eye chose</div>
          <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 12 }}>your most-loved artists beyond the handful you walked in naming — ranked by how hard they hit</div>
          <div className="cv-p-found">
            {data.found.map(a => (
              <div className="cv-p-foundchip" key={a.id} onClick={() => go("artist", a.id)}>
                {AD.artists[a.id] && AD.artists[a.id].image && <LazyImg src={AD.artists[a.id].image} alt="" />}
                <div><b>{a.name}</b><span>{a.n} work{a.n > 1 ? "s" : ""} · {a.love} pts{a.toSee > 0 && <em className="cv-p-chipchase"> · {a.toSee} more to see</em>}</span></div>
              </div>
            ))}
          </div>
          {data.calling.length > 0 && (
            <>
              <div className="cv-p-lbl cv-p-lbl-chase" style={{ marginTop: 22 }}>Calling from afar</div>
              <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 12 }}>the artists your chase-list loves hardest, none of them met yet — ranked the same way</div>
              <div className="cv-p-found">
                {data.calling.map(a => (
                  <div className="cv-p-foundchip cv-p-foundchip-chase" key={a.id} onClick={() => go("artist", a.id)}>
                    {AD.artists[a.id] && AD.artists[a.id].image && <LazyImg src={AD.artists[a.id].image} alt="" />}
                    <div><b>{a.name}</b><span>{a.n} work{a.n > 1 ? "s" : ""} · {a.love} pts</span></div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <PortraitLifelines life={more.life} go={go} />
      <PortraitWeather wx={more.wx} />
      {data.motifs.length > 0 && (
        <div className="cv-p-sec">
          <div className="cv-p-lbl">What you keep looking at</div>
          <div className="cv-p-note" style={{ marginTop: 0, marginBottom: 12 }}>the things depicted in the works you've met and love, weighted by how hard they hit — and beneath, what leads in the works you're still chasing</div>
          <div className="cv-p-motifs">
            {data.motifs.map(([t, n]) => (
              <span className="cv-p-motif" key={t} title={`${n} love-weighted points`}>{t}<i>{n}</i></span>
            ))}
          </div>
          {data.motifsChase.length > 0 && (
            <>
              <div className="cv-p-lbl cv-p-lbl-chase cv-p-sublbl">Still chasing</div>
              <div className="cv-p-motifs cv-p-motifs-chase">
                {data.motifsChase.map(([t, n]) => (
                  <span className="cv-p-motif cv-p-motif-chase" key={t} title={`${n} love-weighted points`}>{t}<i>{n}</i></span>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ——— Home: one uniform grid — curated lead sequence followed by a deterministic
// day-seeded round-robin spread of liked/loved works, one per artist, images required.
// Lead order: two hand-pinned works, then impressionist/post-impressionist liked/floored
// works (best-per-artist, quality-sorted), with the two Leech paintings spliced in at
// ~position 6.  The seed rotates daily so the spread shifts without random flicker.
// No latest-skew: recency plays no role; the spread is artist-diversity + quality-gated.
// PINNED on Home — always present, never rotated out (Fuad 2026-08-13).
const HOME_LEAD_IDS = ["monet-woman-with-a-parasol", "podkowinski-szal-uniesien"];
const HOME_LEECH_IDS = ["leech-the-sunshade", "leech-convent-garden"];
// Deterministic per-day seed + PRNG. Everything not pinned rotates off this, so the wall is
// stable for a whole day (no flicker between renders) and genuinely different tomorrow.
// Previously the day only rotated the ARTIST ORDER of the round-robin while each artist always
// contributed their single best work — so the same ~24 pictures came back every day, reshuffled.
const homeDaySeed = () => {
  const d = new Date();
  return d.getFullYear() * 1000 + Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
};
const mulberry32 = (a) => () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const seededShuffle = (arr, rnd) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const IMPRESSIONIST_RE = /impressionis/i;   // matches "Impressionism" + "Post-impressionism"
const HOME_SPREAD_CAP = 24;   // spread cards (after lead); total wall ~28 max

// ——— homeHang — the curated daily wall: pinned leads, five impressionists that rotate each day,
// the Leech works spliced at their fixed position, then a round-robin spread over floored works.
// Lifted out of HomeView (Fuad 2026-08-20) so The Wall can offer the same thing without a second
// implementation drifting away from this one. It is a SELECTION and an ORDER, which is why it is a
// function and not a sort: no chip could reproduce the pinning or the day seed.
function homeHang(all) {
    const placed = new Set();
    // HOME IS FLOORED-ONLY (Fuad 2026-08-19: "Home should strictly be built from rotating artworks
    // that floored me"). Two exclusions matter and neither is obvious from the flag alone:
    //   · `liked` is out. It used to seed both the leads and the spread, and after the import it
    //     means "liked the look of a thumbnail in a matcher" for well over a thousand rows.
    //   · floored WISH/UNSURE works are out too. Their ★ came from loving a candidate on screen,
    //     not from being floored in the room — 68 of the 179 ★ works are that. "Floored me" is a
    //     claim about having been there.
    // Leaves 110 works across 51 artists, which is deep enough that the daily rotation genuinely
    // turns the wall over rather than reshuffling the same two dozen.
    const flooredMet = (w) => (w.floored || w.favorite) && !isUnseen(w) && (w.imgGrid || w.img);

    // helper: resolve the primary movement label for a work
    const movLabel = (w) => {
      const a = AD.artists[w.artistId];
      const q = a && a.movementQids && a.movementQids[0];
      return (q && (AD.movements || {})[q]) || null;
    };

    // 1. resolve the two explicit lead works (must have an id match in canon)
    const byId = {};
    for (const w of all) byId[w.id] = w;
    // hand-picked leads are held to the same bar — leech-convent-garden is liked, not floored,
    // so it no longer opens the page
    const leadExplicit = HOME_LEAD_IDS.map(id => byId[id]).filter(w => w && flooredMet(w));
    for (const w of leadExplicit) placed.add(w.id);

    // 2. impressionist / post-impressionist FLOORED works with images, best per artist
    const impPool = all.filter(w =>
      !placed.has(w.id) && flooredMet(w) && IMPRESSIONIST_RE.test(movLabel(w))
    );
    // sort: floored/favorite first, then liked; within tier by year ascending
    impPool.sort((a, b) => weight(a) - weight(b) || (a.year || 9999) - (b.year || 9999));
    // one best work per artist
    const impByArtist = {};
    for (const w of impPool) {
      const key = w.artistId || w.id;
      if (!impByArtist[key]) impByArtist[key] = w;
    }
    // up to 5 impressionist leads — WHICH five rotate daily (they were previously a fixed
    // quality-sorted slice, so the same five sat there permanently)
    const impRnd = mulberry32(homeDaySeed());
    const impLeads = seededShuffle(Object.values(impByArtist), impRnd).slice(0, 5);
    for (const w of impLeads) placed.add(w.id);

    // 3. Leech works — leech has no movementQids so splice them in explicitly at ~position 6
    //    (after lead[0..1] + 3 impressionists, i.e. after index 4 in the assembled sequence)
    const leechWorks = HOME_LEECH_IDS.map(id => byId[id]).filter(w => w && flooredMet(w));
    for (const w of leechWorks) placed.add(w.id);

    // assemble lead: explicit[0..1] + impLeads[0..2] + leechs + impLeads[3..4]
    const lead = [
      ...leadExplicit,
      ...impLeads.slice(0, 3),
      ...leechWorks,
      ...impLeads.slice(3),
    ];

    // 4. spread pool: floored works he actually met, not already placed
    const pool = all.filter(w => !placed.has(w.id) && flooredMet(w));

    // 5. group by artistId, sort each bucket by quality
    const byArtist = {};
    for (const w of pool) {
      const key = w.artistId || w.id;
      (byArtist[key] = byArtist[key] || []).push(w);
    }
    for (const key of Object.keys(byArtist)) {
      byArtist[key].sort((a, b) => weight(a) - weight(b));
    }

    // 6. daily rotation. Two things turn, not one: the artist ORDER, and WHICH work each
    //    artist contributes — the second is what actually changes the wall's content.
    const seed = homeDaySeed();
    const rnd = mulberry32(seed);
    const artistKeys = seededShuffle(Object.keys(byArtist).sort(), rnd);

    // 7. round-robin fill up to HOME_SPREAD_CAP, each artist starting at a day-dependent
    //    index into their own bucket so a prolific artist shows a different picture daily
    const picks = [];
    let round = 0;
    outer: while (picks.length < HOME_SPREAD_CAP) {
      let any = false;
      for (const key of artistKeys) {
        const bucket = byArtist[key];
        if (round >= bucket.length) continue;
        const w = bucket[(seed + round) % bucket.length];
        if (!w || picks.includes(w)) continue;
        picks.push(w);
        any = true;
        if (picks.length >= HOME_SPREAD_CAP) break outer;
      }
      if (!any) break;
      round++;
    }

    return [...lead, ...picks];
}

// HomeView lived here until 2026-08-20. It was an intro line over homeHang(all) — the Wall renders
// the same set from the same function with the chip lit, so keeping a second surface for it only
// gave the two copies somewhere to drift apart.

// ——— Search: live-filter across all enriched works (title + artist + museum name).
// Results appear as a dropdown (max 12). Clicking a work opens its Reader directly.
// Museum-name hits navigate to the museums view. ESC / click-outside closes.
// Keyboard: Arrow up/down moves selection; Enter opens the highlighted hit.
// Mobile: icon-only button expands to a full-width input.

// fold: NFD + strip combining marks → case-insensitive diacritic-insensitive substring match
// NFD + \p{M} strips ACCENTS (é → e, ń → n) but a stroke or a ligature is its own letter and has no
// decomposition: "szal" could not find Szał uniesień, "chelmonski" not Chełmoński, "fjaestad" not
// Fjæstad — 78 works (search audit 2026-12-16, 10). They are mapped by hand, after lower-casing.
const FOLD_STROKE = { "ł": "l", "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "đ": "d", "ð": "d", "þ": "th", "ı": "i" };
const fold = (s) => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[łøæœßđðþı]/g, (c) => FOLD_STROKE[c]);
// the words of a string, folded; and a light singular, so "dogs" and "dog" are one question
const srchWords = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
const srchStem = (w) => (w.length > 4 && w.endsWith("ies")) ? w.slice(0, -3) + "y"
  : (w.length > 4 && /(ch|sh|ss|x|z)es$/.test(w)) ? w.slice(0, -2)
  : (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) ? w.slice(0, -1) : w;
const SRCH_STOP = new Set(["the", "a", "an", "of", "in", "on", "at", "and", "or", "with", "to", "by", "for", "is", "are", "its", "his", "her", "from"]);

// SUBJECT SEARCH (art_subjects.js — Wikidata depicts P180 + genre P136). Covers 1,100 of 1,868
// works. Only this layer is trusted: mining the reads for subjects was built, measured at ~30%
// corroboration and left unwired — see DATA_NOISE.md §8. Note it can find dogs and the sea but
// never "morning": Wikidata records objects and genres, never conditions.
const SUBJ = window.CANVAS_SUBJECTS || {};
// Query expansion, so the word you reach for finds the word Wikidata used. One-way: the typed term
// on the left is widened into the terms on the right before matching.
const SUBJ_SYN = {
  ocean: ["sea", "marine", "seascape", "water"], sea: ["sea", "marine", "seascape"],
  coast: ["coast", "beach", "shore", "cliff", "harbour", "bay"],
  landscape: ["landscape", "countryside", "rural"], seascape: ["marine", "sea"],
  dog: ["dog", "puppy", "hound"], dogs: ["dog", "puppy", "hound"],
  cat: ["cat", "kitten"], horse: ["horse", "equestrian", "rider"], horses: ["horse", "equestrian"],
  bird: ["bird", "swan", "crow", "raven", "gull", "peacock"], birds: ["bird", "swan", "crow"],
  flower: ["flower", "blossom", "rose", "lily", "iris"], flowers: ["flower", "blossom", "rose", "lily"],
  tree: ["tree", "forest", "wood"], trees: ["tree", "forest", "wood"],
  mountain: ["mountain", "peak", "alp"], mountains: ["mountain", "peak", "alp"],
  boat: ["boat", "ship", "sail"], boats: ["boat", "ship", "sail"], ship: ["ship", "boat", "sail"],
  snow: ["snow", "winter", "ice"], sky: ["sky", "cloud"], cloud: ["cloud", "sky"], clouds: ["cloud", "sky"],
  nude: ["nude", "nudity"], nudes: ["nude", "nudity"],
  portrait: ["portrait"], portraits: ["portrait"],
  selfportrait: ["self-portrait"], "self portrait": ["self-portrait"],
  stilllife: ["still life"], "still life": ["still life"],
  religious: ["religious art", "saint", "christ", "angel", "madonna"],
  myth: ["mythological", "venus", "apollo", "diana", "nymph"], mythology: ["mythological", "venus", "apollo"],
  city: ["cityscape", "city", "street", "town"], street: ["street", "cityscape"],
  war: ["battle", "war", "soldier", "military"], battle: ["battle", "war", "soldier"],
  river: ["river", "seine", "stream"], garden: ["garden", "park"],
  woman: ["woman", "girl"], women: ["woman", "girl"], man: ["man", "boy"], men: ["man", "boy"],
  child: ["child", "girl", "boy", "infant"], children: ["child", "girl", "boy"],
};
const expandQuery = (needle) => SUBJ_SYN[needle] || [needle];
const subjTerms = (id) => {
  const s = SUBJ[id]; if (!s) return "";
  return [...(s.d || []), ...(s.g || [])].join(" ");
};
// TOKENS, not substrings. Matching a subject bag with `includes` is quietly wrong: "sea" hits
// "seat" (Whistler's Mother depicts a seat), "war" hits "Black Lion Wharf", "ice" hits "office".
// Each work gets a set of whole labels plus the whole words inside them, and a term must equal one.
const subjTokenSet = (id) => {
  const s = SUBJ[id]; if (!s) return null;
  const labels = [...(s.d || []), ...(s.g || [])].map(fold);
  if (!labels.length) return null;
  const toks = new Set(labels);                       // keeps multi-word labels: "still life"
  for (const l of labels) for (const word of l.split(/[^a-z0-9]+/)) if (word.length > 2) { toks.add(word); toks.add(srchStem(word)); }
  return toks;
};

// build the search index once at module level (enriched canon + museum name lookup)
const SEARCH_INDEX = (() => {
  const enriched = WORKS.map(enrich);
  return enriched.map(w => {
    const musNames = w.venues.map(v => v.name.replace(/\s*\(.*\)$/, "")).join(" ");
    const subj = subjTerms(w.id);
    return {
      id: w.id,
      title: w.title.replace(/^TBC — /, ""),
      artist: w.artist.replace(/\s*\(.*\)$/, ""),
      musNames,
      musIds: w.venues.map(v => v.id),
      imgGrid: w.imgGrid || null,
      subj,
      // pre-folded haystack for fast matching
      hay: fold(w.title + " " + w.artist + " " + musNames),
      // subjects are a TOKEN SET, kept separate so a title match still outranks a subject match —
      // searching "venus" should lead with the painting called Venus, not everything depicting her
      stok: subjTokenSet(w.id),
      year: w.year || null,
      // words, for matching by the START of a word in any field (Names) and by title word (Subjects)
      tw: srchWords(w.title), aw: srchWords(w.artist), mw: srchWords(musNames + " " + w.venues.map(v => v.city || "").join(" ")),
      tf: srchWords(w.title.replace(/^TBC — /, "")).join(" "),
      ttok: new Set(srchWords(w.title).map(srchStem)),
    };
  });
})();
const SRCH_BY_ID = new Map(SEARCH_INDEX.map(it => [it.id, it]));
// every museum, whether or not a work is logged there — by its name and by its city (search audit
// 12: "tokyo" offered 2 of Tokyo's 12 museums, and 38 museums could never be found at all)
const MUSEUM_SEARCH_INDEX = MUSEUMS.map(m => {
  const name = m.name.replace(/\s*\(.*\)$/, "");
  return { kind: "museum", id: m.id, title: name, artist: m.city || "", imgGrid: null, nw: srchWords(name), cw: srchWords(m.city || "") };
});

// artists are searchable too (Fuad 2026-07-24): one entry per canon artist, portrait thumb
// where Wikidata has one, routed to the artist page (#/artist/<id>).
const ARTIST_SEARCH_INDEX = (() => {
  const by = {};
  for (const w of WORKS) {
    if (!w.artistId) continue;
    const r = (by[w.artistId] = by[w.artistId] || { id: w.artistId, name: (w.artist || "").replace(/\s*\(.*\)$/, ""), n: 0 });
    r.n++;
  }
  return Object.values(by).map(r => {
    const a = AD.artists[r.id] || {};
    const name = a.label || r.name;
    return {
      kind: "artist", id: r.id, title: name,
      artist: `${r.n} ${r.n === 1 ? "work" : "works"} in the canon${a.desc ? " · " + a.desc : ""}`,
      imgGrid: a.image ? a.image.replace(/width=\d+/, "width=160") : null,
      hay: fold(name), nw: srchWords(name),
    };
  });
})();

// SUBJECTS — what a picture shows, or what it is like (search audit 2026-12-16, 1-9).
// Four witnesses, in the order they are trusted (Fuad 2026-12-16: "the best and most accurate stuff
// ends up being in our tours … the labelled works tend to be labelled a bit meh on Wikidata"):
//   the tour's MEANING  - cosine between the query and the work's own prose (huntSearch)
//   the tour's TERMS    - hunt terms mined from that prose (art_hunt.js: motif:cat, weather:snow …)
//   the TITLE           - every word of the query is a word of the title. Half the collection has
//                         neither a tour nor a Wikidata subject; its title is all there is to go on,
//                         and Subjects used to ignore titles altogether ("fuji": 11 of 194 Hokusais)
//   WIKIDATA            - depicts / genre labels. The weakest: it ranks a work without a tour
//                         below a titled one, and a work WITH a tour that the tour does not connect
//                         to the word goes last - listed, never dropped (it used to vanish).
// Words are compared in the singular, so "dogs" is "dog". A meaning-only match must be CLOSE: within
// 0.10 of the best for a single word (a lone noun embeds loosely - "cat" used to bring up Monet's
// water lilies), 0.20 for a phrase, and never when the best is under 0.36 (nonsense tops out near
// 0.32, so "xyzzy plugh" now says nothing was found instead of listing forty works).
function cvSubjectSearch(q) {
  const needle = fold(q).trim();
  const words = srchWords(q).filter(w => w.length > 1 && !SRCH_STOP.has(w));
  if (!words.length) return { rows: [], meaning: false };
  const stems = words.map(srchStem), phrase = stems.join(" "), single = stems.length === 1;
  // the singular's entry first, so "flowers" widens exactly as "flower" does
  const phraseSyn = (SUBJ_SYN[phrase] || SUBJ_SYN[needle] || []).map(fold);
  const syn = stems.map((st, i) => [...new Set([st, ...((SUBJ_SYN[st] || SUBJ_SYN[words[i]] || []).map(fold))])]);
  const wdOf = (it) => {
    if (!it.stok) return null;
    if (it.stok.has(needle) || it.stok.has(phrase)) return [phrase];
    const ph = phraseSyn.filter(t => it.stok.has(t)); if (ph.length) return ph.slice(0, 3);
    const got = [];
    for (const alts of syn) { const m = alts.find(t => it.stok.has(t)); if (!m) return null; got.push(m); }
    return got;
  };
  const titleOf = (it) => stems.every(st => it.ttok.has(st));
  const HX = window.CANVAS_HUNT || {};
  const kwOf = (id) => {
    const out = [];
    for (const ft of (HX[id] || [])) {
      const tw = srchWords(ft.slice(ft.indexOf(":") + 1)).map(srchStem);
      if (tw.length && tw.every(w => stems.includes(w))) out.push(tw.join(" "));
    }
    return [...new Set(out)];
  };
  const why = (kw, ti, wd, cos) => kw.length ? "in its tour: " + kw.join(", ") : ti ? "in the title" : wd ? "Wikidata: " + wd.join(", ") : cos ? "close in meaning" : "";
  const scored = new Map();
  let meaning = false;
  if (HUNT_STATE && needle.length >= 3) {
    meaning = true;
    const hits = huntSearch(single ? stems[0] : q, 240) || [];
    const top = hits.length ? hits[0].cos : 0;
    const near = top >= 0.36, floor = Math.max(0.30, top - (single ? 0.10 : 0.20));
    for (const h of hits) {
      const it = SRCH_BY_ID.get(h.id); if (!it) continue;
      const kw = kwOf(h.id), ti = titleOf(it), wd = wdOf(it);
      if (!kw.length && !ti && !wd && !(near && h.cos >= floor)) continue;
      scored.set(h.id, { it, score: h.cos + (kw.length ? 0.15 : 0) + (ti ? 0.15 : 0) + (wd ? 0.05 : 0), why: why(kw, ti, wd, true) });
    }
  }
  const prose = HUNT_STATE ? (HUNT_STATE.idSet || (HUNT_STATE.idSet = new Set(HUNT_STATE.workIds))) : null;
  for (const it of SEARCH_INDEX) {
    if (scored.has(it.id)) continue;
    const kw = kwOf(it.id), ti = titleOf(it), wd = wdOf(it);
    if (!kw.length && !ti && !wd) continue;
    const toured = !!(prose && prose.has(it.id));
    scored.set(it.id, { it, score: kw.length ? 0.42 : ti ? 0.45 + (wd ? 0.04 : 0) : toured ? 0.2 : 0.33, why: why(kw, ti, wd, false) });
  }
  const rows = [...scored.values()].sort((a, b) => b.score - a.score).map(r => ({ kind: "work", ...r.it, via: "subject", why: r.why }));
  return { rows, meaning };
}

// NAMES — what a thing is called (search audit 2026-12-16, 10-14). Every word of the query must
// START a word of the title, the artist, the museum or its city - so the words may come from
// different fields ("van gogh starry", "monet water lilies"), and three letters buried inside a
// word no longer count ("nga" used to match Bengalian, Hungary and Sangallo). Works are ordered by
// how the title answers: the whole title, its opening words, all the words in it, title and artist
// between them, the artist alone, the museum alone. Museums and artists are searched as lists of
// their own, not through the works that happened to match first. If nothing starts with the query
// at all, the old substring match is the fallback, so a fragment still finds something.
function cvNameSearch(q) {
  const words = srchWords(q);
  if (!words.length) return { artists: [], museums: [], works: [] };
  const phrase = words.join(" ");
  const pre = (arr, w) => arr.some(x => x.startsWith(w));
  const all = (arr) => words.every(w => pre(arr, w));
  const works = [];
  for (const it of SEARCH_INDEX) {
    let sc = 0;
    if (all(it.tw)) sc = it.tf === phrase ? 6 : it.tf.startsWith(phrase) ? 5 : 4;
    else if (all(it.aw)) sc = 3;
    else if (words.every(w => pre(it.tw, w) || pre(it.aw, w))) sc = 3.5;
    else if (words.every(w => pre(it.tw, w) || pre(it.aw, w) || pre(it.mw, w))) sc = 1;
    if (sc) works.push({ kind: "work", ...it, sc });
  }
  works.sort((a, b) => b.sc - a.sc);          // stable: the hand canon's order inside a rank
  const artists = ARTIST_SEARCH_INDEX.filter(a => all(a.nw));
  const museums = MUSEUM_SEARCH_INDEX.filter(m => words.every(w => pre(m.nw, w) || pre(m.cw, w)))
    .sort((a, b) => (all(b.nw) ? 1 : 0) - (all(a.nw) ? 1 : 0));
  if (!works.length && !artists.length && !museums.length) {
    const needle = fold(q).trim();
    for (const it of SEARCH_INDEX) if (it.hay.includes(needle)) works.push({ kind: "work", ...it, sc: 0 });
    for (const a of ARTIST_SEARCH_INDEX) if (a.hay.includes(needle)) artists.push(a);
  }
  return { artists, museums, works };
}

function SearchBar({ go }) {
  // The bar is always present now (Fuad 2026-08-19: "an actual search bar ready to go"); "open"
  // survives only to gate the results panel and to be the thing "/" and Cmd-K focus.
  const [open, setOpen] = useState(true);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  // TWO INTENTS, kept apart — the same split Rotation draws between Names and Themes. "names"
  // searches what a thing IS CALLED (title, artist, museum); "subjects" searches what a picture
  // CONTAINS or IS LIKE (its tour, its title, Wikidata). Muddling them makes both worse.
  const [mode, setMode] = useState("names");
  const [more, setMore] = useState(false);     // "show all N": the whole list instead of its first page
  const huntGen = useLazyGen();   // re-run results when the hunt model lands mid-typing
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const leftFrom = useRef(null);  // the page a result was opened from: Back to it reopens the list

  // found = everything that matches; results = the rows on screen (a first page, or all of it)
  const found = useMemo(() => {
    if (!fold(q).trim()) return null;
    if (mode === "subjects") { const r = cvSubjectSearch(q); return { works: r.rows, artists: [], museums: [], meaning: r.meaning }; }
    return cvNameSearch(q);
  }, [q, mode, huntGen]);
  const PAGE = mode === "subjects" ? 40 : 12;
  const results = useMemo(() => {
    if (!found) return [];
    if (more) return [...found.artists, ...found.museums, ...found.works.slice(0, 400)];
    return [...found.artists.slice(0, 3), ...found.museums.slice(0, 6), ...found.works.slice(0, PAGE)];
  }, [found, more, PAGE]);
  const total = found ? found.artists.length + found.museums.length + found.works.length : 0;
  // rows that would read exactly alike (70 works share a title and artist with another - five
  // Nymphéas, three Water Lilies): those also say where the work was seen
  const twinKeys = useMemo(() => {
    const n = {}; for (const r of results) if (r.kind === "work") { const k = r.title + "|" + r.artist + "|" + (r.year || ""); n[k] = (n[k] || 0) + 1; }
    return new Set(Object.keys(n).filter(k => n[k] > 1));
  }, [results]);
  const plural = (n, w) => n.toLocaleString("en-US") + " " + w + (n === 1 ? "" : "s");

  // a new question starts from its first page, with the first row selected
  useEffect(() => { setSel(0); setMore(false); }, [q, mode]);

  // close on click-outside — the question stays in the bar (it used to be wiped, so the list a
  // work was picked from could not be had back without typing it again: search audit 13)
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);
  // Back from a result returns to the list it was picked from
  useEffect(() => {
    const on = () => { if (leftFrom.current != null && (location.hash || "") === leftFrom.current) { leftFrom.current = null; setOpen(true); } };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const openResult = (r) => {
    leftFrom.current = location.hash || "";
    setOpen(false);
    if (r.kind === "museum") { go("museum", r.id); }   // straight to the venue page, not the index
    else if (r.kind === "artist") { go("artist", r.id); }
    else { go("work", r.id); }
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") { setOpen(false); setQ(""); return; }
    if (!open) { setOpen(true); return; }
    if (results.length === 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSel(s => Math.min(s + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (results[sel]) openResult(results[sel]); }
  };

  const expand = () => { setOpen(true); setTimeout(() => inputRef.current && inputRef.current.focus(), 0); };

  // "/" (or Cmd/Ctrl-K) summons search from anywhere — same muscle memory as Rotation/Culture
  useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      const typing = el && (/(input|textarea|select)/i.test(el.tagName || "") || el.isContentEditable);
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault(); expand();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="cv-search" ref={wrapRef}>
      <div className="cv-search-box">
        <input
          ref={inputRef}
          className="cv-search-input"
          type="search"
          /* the placeholder is the only signpost that subject search exists, so it names what the
             active mode will actually match rather than describing search in general */
          placeholder={mode === "subjects" ? "sea, dogs, quiet snow at dusk…" : "title, artist, museum…"}
          value={q}
          /* typing always shows the list: after a pick the bar keeps focus with its list shut, and
             a new question used to show nothing until the bar was clicked away from and back */
          onChange={e => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={onKeyDown}
          onFocus={() => { setOpen(true); ensureHuntModel(); }}
          onClick={() => setOpen(true)}
          autoComplete="off"
          autoCorrect="off"
          spellCheck="false"
        />
        {q && <button className="cv-search-dismiss" onClick={() => { setQ(""); inputRef.current && inputRef.current.focus(); }} aria-label="Clear">✕</button>}
      </div>
      {open && q.trim() && (
        <div className="cv-search-drop">
          {/* mode toggle lives IN the panel, not in the header — the header bar stays a bar, and
              the choice appears exactly when there is a result set to re-cast. */}
          <div className="cv-search-modes">
            <button data-on={mode === "names"} onMouseDown={e => { e.preventDefault(); setMode("names"); }}>Names</button>
            <button data-on={mode === "subjects"} onMouseDown={e => { e.preventDefault(); setMode("subjects"); }}>Subjects</button>
            <span className="cv-search-modehint">
              {mode === "subjects" ? "what a picture shows, or is like" : "title · artist · museum · city"}
            </span>
          </div>
          {total === 0 && (
            <div className="cv-search-empty">
              {mode === "subjects"
                ? <>Nothing here shows or reads as “{q.trim()}”. Subjects looks in the tours, the titles and Wikidata's subjects — try the plain word for the thing, or a few words for the scene.</>
                : <>No title, artist, museum or city begins with “{q.trim()}”.</>}
            </div>
          )}
          {/* how long the list is, before it is read (search audit 13: "monet" matched 195 works and
              showed 12, with no count and no way to the rest) */}
          {total > 0 && (
            <div className="cv-search-count">
              {mode === "subjects" ? plural(found.works.length, "work")
                : [found.works.length ? plural(found.works.length, "work") : "", found.artists.length ? plural(found.artists.length, "artist") : "", found.museums.length ? plural(found.museums.length, "museum") : ""].filter(Boolean).join(" · ")}
              {results.length < total ? <> · the first {results.length}</> : null}
            </div>
          )}
          {results.map((r, i) => (
            <div key={r.kind + r.id} className={"cv-search-hit" + (i === sel ? " cv-search-hit-sel" : "")}
              onMouseEnter={() => setSel(i)}
              onMouseDown={e => { e.preventDefault(); openResult(r); }}>
              {r.imgGrid
                ? <LazyImg className="cv-search-thumb" src={r.imgGrid} alt="" />
                : <span className="cv-search-thumb cv-search-thumb-empty" />}
              <span className="cv-search-hit-text">
                <span className="cv-search-hit-title">{r.title}</span>
                <span className="cv-search-hit-sub">{r.kind === "museum" ? "Museum · " : r.kind === "artist" ? "Artist · " : ""}{r.artist}
                  {/* the year tells twins apart (70 works share a title and artist with another) */}
                  {r.kind === "work" && r.year ? " · " + r.year : ""}
                  {r.kind === "work" && twinKeys.has(r.title + "|" + r.artist + "|" + (r.year || "")) ? " · " + (r.musNames || "not yet seen") : ""}
                  {/* say WHY a work with an unrelated title surfaced — every Subjects row carries its
                      witness now: the tour, the title, Wikidata, or closeness in meaning alone */}
                  {r.why && <span className="cv-search-why"> · {r.why}</span>}</span>
              </span>
            </div>
          ))}
          {results.length < total && (
            <button type="button" className="cv-search-more" onMouseDown={e => { e.preventDefault(); setMore(true); }}>
              show all {total.toLocaleString("en-US")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ——— WHERE A PAGE OPENS (2026-12-17). The app never scrolled on a route change, so a museum or an
// artist opened at the index's scroll position (index at 1,504px → the YCBA page at 1,504px, below
// its header; Thomas Cole at 1,315px showing the footer). Now: a NEW main page opens at its top, and
// Back / Forward to a page returns where you left it. Keyed on the page BENEATH the reader (App's
// `bg`), never the raw route, so opening or closing a work or a study (overlays, #/work/… #/study/…)
// never moves the page under it. Filter-ish routes stay one page: every wall address is "wall",
// every map address is "map". Each history entry carries an id in history.state (merged, never
// replacing what else lives there); positions are kept in memory against that id. Scroll events
// between a hash change and the commit are not recorded — they are the browser's own restoration
// or clamping on the old page, and would overwrite the position being left.
const CV_SCROLL_AT = {};
let cvScrollCur = null, cvScrollHold = false, cvScrollSeq = 0;
function usePageScroll(bg) {
  const v = bg.view === "pilgrimage" ? "map" : bg.view;
  const key = v === "museum" || v === "artist" ? v + "/" + bg.id : v === "deck" ? v + "/" + bg.id + "/" + (bg.part || 1) : v;
  useEffect(() => {
    const hold = () => { cvScrollHold = true; };
    const on = () => { if (!cvScrollHold && cvScrollCur) CV_SCROLL_AT[cvScrollCur] = window.scrollY; };
    window.addEventListener("hashchange", hold); window.addEventListener("popstate", hold);
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("hashchange", hold); window.removeEventListener("popstate", hold); window.removeEventListener("scroll", on); };
  }, []);
  // every commit: the entry on screen carries an id (a map city, a wall chip or a work overlay pushes
  // entries too), it is the one scroll is recorded against, and recording resumes
  const stamp = () => {
    let e = history.state && history.state.cvEntry;
    if (!e) { e = "p" + Date.now().toString(36) + "." + (++cvScrollSeq); try { history.replaceState({ ...(history.state || {}), cvEntry: e }, ""); } catch (err) {} }
    cvScrollCur = e;
  };
  useEffect(() => { stamp(); cvScrollHold = false; });
  React.useLayoutEffect(() => {
    const st = history.state && history.state.cvEntry;   // set = an entry seen before (Back / Forward)
    stamp();
    const want = st ? CV_SCROLL_AT[st] : 0;
    if (want == null) return;                       // an entry from before a reload: leave the browser be
    window.scrollTo(0, want);
    if (!want) return;
    // a page that grows after mount (chunked walls, lazy data) may not be tall enough yet: keep
    // trying for a moment, and stop the instant the reader takes over the scroll
    let raf = 0, stop = false; const t0 = performance.now();
    const quit = () => { stop = true; };
    const tick = () => { if (stop) return; if (Math.abs(window.scrollY - want) > 2) window.scrollTo(0, want); if (Math.abs(window.scrollY - want) > 2 && performance.now() - t0 < 2500) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    for (const ev of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(ev, quit, { passive: true, once: true });
    return () => { stop = true; cancelAnimationFrame(raf); for (const ev of ["wheel", "touchstart", "keydown", "mousedown"]) window.removeEventListener(ev, quit); };
  }, [key]);
}

function App() {
  const route = useRoute();
  const go = (view, id) => { cvDidNavigate = true; location.hash = id ? "/" + view + "/" + id : view === "home" ? "/" : "/" + view; };
  // lazy data tier: re-render the tree when a lazy overlay lands (render-scope readers see it
  // immediately), and prefetch on an idle timer so the overlays are usually resident before
  // the first click (Culture's idle-preload idiom)
  useLazyGen();
  useEffect(() => {
    const t = setTimeout(ensureLazyData, 1200);
    return () => clearTimeout(t);
  }, []);
  // deep links / navigation into surfaces that read the lazy overlays skip the idle wait
  useEffect(() => {
    if (["study", "work", "museum", "museums", "deck", "artist"].includes(route.view)) ensureLazyData();
  }, [route.view]);
  // HOME IS FOLDED INTO THE WALL (Fuad 2026-08-20). useRoute already parses "#/" as view="wall",
  // so the landing page IS the wall; it just opens with the today's-hang chip lit. There is no
  // second surface and no second nav entry — the chip is the whole difference, and turning it off
  // is how you get the full wall. "#/wall/<style+style>" still carries a style filter in the id.
  const view = route.view === "work" ? "work" : route.view;
  // WHAT SITS BEHIND THE READER (Fuad 2026-08-19). #/work/<id> and #/study/<id> are overlays, but
  // neither matched a branch in the content switch below, so both fell through to the default and
  // dropped HOME behind them — open a work from the map and the map vanished under the reader,
  // reappearing only on close. Remember the last real page and keep rendering that instead.
  // A ref, not state: it must already hold the previous page on the render where the overlay opens,
  // and it must never itself trigger a re-render. Cold deep-links to #/work/<id> have no previous
  // page, so they keep the old behaviour and land on the wall.
  const bgRoute = useRef({ view: "wall", id: null });
  if (route.view !== "work" && route.view !== "study") bgRoute.current = { ...route };
  const bg = (route.view === "work" || route.view === "study") ? bgRoute.current : { ...route };
  const bgView = bg.view;
  usePageScroll(bg);   // 2026-12-17: a new page opens at its top, Back returns to the place (see usePageScroll)
  return (
    <React.Fragment>
      {/* The whole app is hash-ROUTED, so letting this link actually navigate to "#cv-main" would
          make useRoute parse "cv-main" as a view and dump you on the Wall from wherever you were.
          Keep the href (it is what makes it a real skip link) but move focus by hand instead. */}
      <a className="cv-skip" href="#cv-main" onClick={(e) => { e.preventDefault(); const m = document.getElementById("cv-main"); if (m) m.focus(); }}>Skip to the gallery</a>
      <header className="cv-head">
        {/* the brand and "The Wall" mean the PLAIN wall (2026-12-17): they tell a mounted Wall so,
            since pressing them while the address is already #/ fires no hashchange — see the
            address-sync note in Wall */}
        <a className="cv-brand" href="#/" onClick={() => window.dispatchEvent(new Event("cv-wall-home"))}>Canvas<i>.</i></a>
        <nav className="cv-nav">
          {/* highlight follows the page BEHIND an open reader, so the nav does not go blank the
              moment you open a work from the map or a museum */}
          <a href="#/" data-on={bgView === "wall"} onClick={() => window.dispatchEvent(new Event("cv-wall-home"))}><span className="cv-f-full">The Wall</span><span className="cv-f-tiny">Wall</span></a>
          <a href="#/portrait" data-on={bgView === "portrait"}>Portrait</a>
          <a href="#/museums" data-on={bgView === "museums" || bg.view === "museum" || (bg.view === "deck" && bg.id !== "by-artists")}>Museums</a>
          <a href="#/artists" data-on={bgView === "artists" || bg.view === "artist"}>Artists</a>
          {/* By Your Artists removed from the nav (Fuad 2026-08-22). The route and the deck itself
              still work — #/deck/by-artists resolves, and the "+ deck" buttons on artist pages
              still queue into it — so nothing is orphaned; it just no longer takes a top-level
              slot. Re-add this line to bring it back. */}
          <a href="#/map" data-on={bgView === "map" || bgView === "pilgrimage"}>Map</a>
        </nav>
        <SearchBar go={go} />
      </header>
      {/* driven by `bg`, not `route`, so an open reader leaves the page beneath it intact */}
      <main id="cv-main" tabIndex={-1}>
        {bg.view === "deck" ? <Deck museumId={bg.id} part={bg.part} go={go} key={bg.id + "-" + bg.part} />
          : bg.view === "museum" ? <MuseumView museumId={bg.id} go={go} key={bg.id} />
          : bgView === "museums" ? <Museums go={go} />
          : bgView === "portrait" ? <Portrait go={go} />
          : (bgView === "map" || bgView === "pilgrimage") ? <MapView go={go} city={bgView === "map" ? bg.id : null} part={bgView === "map" ? bg.part : 1} />
          : bg.view === "artist" ? <ArtistView artistId={bg.id} go={go} key={bg.id} />
          : bgView === "artists" ? <Artists go={go} />
          : <Wall go={go} styleIds={bg.view === "wall" ? bg.id : null} />}
      </main>
      {route.view === "work" && <Reader id={route.id} go={go} />}
      {route.view === "study" && <StudyView id={route.id} go={go} key={route.id} />}
      {/* Site-switch leads, credit trails — same order as Rotation's footer (Fuad 2026-08-20). */}
      <footer className="cv-foot">
        <nav className="site-switch">part of <a href="/">fuad.au</a> · <a href="/rotation/">Rotation</a> · <a href="/culture/">Culture</a> · <a href="/canvas/">Canvas</a></nav>
        <span className="cv-foot-main">canvas · a personal gallery, reconstructed from memory · images via <a href="https://commons.wikimedia.org" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a> / <a href="https://www.wikidata.org" target="_blank" rel="noopener noreferrer">Wikidata</a></span>
      </footer>
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
