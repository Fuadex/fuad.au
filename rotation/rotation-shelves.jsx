// rotation-shelves.jsx — THE RECORD SHOP. Explore is the database; this is the wall.
// Every album you've played (≥3 plays) as a thin SPINE on genre shelves; hover (desktop) or
// first tap (mobile) fans a spine open into its cover; click again opens the Reader — a
// bottom-sheet with the big cover, your stats, and a 30-second needle-drop (the vinyl spins
// while it plays). Genre rows split into subgenre rows on demand.
//
// Architecture notes (evolution-friendly, deliberately self-contained):
//  · zero new data files — everything derives client-side from media-index (lazy),
//    track-previews (lazy) and the core EXPLORE records (family/subgenres/hue).
//  · collapsed spines are pure colored divs (no <img>, no text nodes beyond one span) —
//    a shelf of 100 spines costs ~100 cheap elements; covers mount ONLY when fanned open.
//  · rows use content-visibility so off-screen shelves don't layout at all.
//  · cover URLs are downscaled via CDN variants (Spotify hash swap · CAA front-250 · iTunes size swap).

const SH_MIN_PLAYS = 3;
const SH_CAP = 540;           // spines initially visible per shelf ("dig deeper" reveals more)
const SH_STEP = 720;          // per dig
const SH_CHUNK = 30;          // spines per content-visibility chunk (see ShShelf)

// — CDN size variants: tiny (instant, 64px) → small (sharp, ≈300px) for the fan-open; big for the Reader —
const shTiny = (url) => !url ? "" :
  url.includes("i.scdn.co/image/ab67616d0000b273") ? url.replace("ab67616d0000b273", "ab67616d00004851")
  : url.includes("600x600") ? url.replace("600x600", "100x100") : url;
const shSmall = (url) => !url ? "" :
  url.includes("i.scdn.co/image/ab67616d0000b273") ? url.replace("ab67616d0000b273", "ab67616d00001e02")
  : url.includes("600x600") ? url.replace("600x600", "300x300") : url;
const shBig = (url) => !url ? "" :
  url.includes("front-250") ? url.replace("front-250", "front-500") : url;

// — needle drop: plays the album's top track's 30s preview; reports state so the vinyl spins.
// Unplayed (shrinkwrapped) records have no track in our library → fall back to the keyless
// iTunes Search API (guarded: normalized album title must match exactly + artist must match).
const _shItCache = new Map();   // "artist~album~track" → previewUrl | null
const _shItName = new Map();    // same key → the track that url plays, when the record chose it (anyTrack)
// anyTrack (2026-12-16): a sealed record has no track of ours to name — nothing on it was played —
// so until now it never got a needle at all, though the page's own notes promised one. With
// anyTrack the record itself is resolved (exact title + artist guard, window.itunesAlbumPreview)
// and its first previewable track plays; the button's tooltip names it.
function ShNeedle({ trackKey, artist, album, track, hue, onState, anyTrack }) {
  const [playing, setPlaying] = React.useState(false);
  // The cache key includes the TRACK now. It used to be artist+album only, so every track on a
  // record shared one cached url and whichever resolved first answered for all of them.
  const ck = (artist || "") + "~" + (album || "") + "~" + (track || "");
  const [itUrl, setItUrl] = React.useState(() => _shItCache.has(ck) ? _shItCache.get(ck) : undefined);
  const ref = React.useRef(null);
  const set = (p) => { setPlaying(p); onState && onState(p); };
  React.useEffect(() => () => { if (ref.current) { ref.current.pause(); ref.current = null; } onState && onState(false); }, [trackKey, ck]);
  const hash = trackKey && window.ROTATION_PREVIEWS && window.ROTATION_PREVIEWS[trackKey];
  // vetted iTunes fallback (preview-fallback.js — keyed artistSlug~trackSlug). Mirrors PreviewBtn:
  // a curated URL for tracks the Spotify dump has no preview hash for. Preferred over the runtime
  // iTunes search below (it's human-adjudicated to the right version). Only the runtime search needs
  // the album title; a keyed fallback works in album-less contexts (the artist-header needle drop).
  const vetted = trackKey && window.ROTATION_PREVIEW_FALLBACK && window.ROTATION_PREVIEW_FALLBACK[trackKey];
  // RUNTIME iTunes search — the last resort, and until 2026-08-19 the source of a real defect.
  // It matched on ARTIST + ALBUM only and returned whatever track came back first, while the UI
  // attributed the needle to a specific song. Model/Actriz's Pirouette drop was labelled Poppy and
  // played whichever Pirouette track iTunes happened to rank first; the same album+artist guard
  // that made it feel safe was never checking the thing being named.
  // Now the TRACK must match too. That also unlocks album-less contexts (artist header, track
  // page): with a verified title, artist + track alone is enough to be sure what is playing.
  // 2026-09-01: the search itself moved to rotation-core (window.itunesPreview), shared with the
  // song page's PreviewBtn, which had a drifted copy of it. The version here folded the album into
  // the SEARCH TERM and then required the collection to match. That double-counted the album and
  // was why Chalk's Crystalpunk had no needle at all: "Chalk Crystalpunk Tongue" returns zero
  // results, so the collection guard never got to run. The album is now used to fetch the record's
  // real tracklist instead of to bias a search — which also means one lookup serves every track on
  // the shelf rather than one request per needle.
  React.useEffect(() => {
    if (hash || vetted || !artist || _shItCache.has(ck)) return;
    if (!track) {
      if (!anyTrack || !album || !window.itunesAlbumPreview) return;
      window.itunesAlbumPreview({ artist, album }).then(r => { _shItCache.set(ck, r ? r.url : null); if (r) _shItName.set(ck, r.track); setItUrl(r ? r.url : null); });
      return;
    }
    window.itunesPreview({ artist, album, track }).then(url => { _shItCache.set(ck, url); setItUrl(url); });
  }, [ck, hash, vetted]);
  const src = hash ? `https://p.scdn.co/mp3-preview/${hash}?cid=65b708073fc0480ea92a077233ca87bd` : (vetted || itUrl);
  if (!src) return null;
  const toggle = (e) => {
    e.stopPropagation();
    if (ref.current && !ref.current.paused) { ref.current.pause(); set(false); return; }
    if (!ref.current) {
      ref.current = new Audio(src);
      ref.current.addEventListener("ended", () => set(false));
      ref.current.addEventListener("error", () => set(false));
    }
    ref.current.play().catch(() => set(false));
    set(true);
  };
  return (
    <button className="sh-needle" data-on={playing} onClick={toggle} style={{ "--h": hue }}
      title={!track && _shItName.has(ck) ? "plays “" + _shItName.get(ck) + "”" : undefined}>
      {playing ? "❚❚ lift needle" : "▶ needle drop"}
    </button>
  );
}

// — the Reader: bottom sheet with cover + spinning vinyl + your stats —
function ShReader({ al, onClose, go, label }) {
  const R = window.ROTATION;
  const [spin, setSpin] = React.useState(false);
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!al) return null;
  const key = R.slug(al.artist) + "~" + R.slug(al.title);
  const meta = al.meta || 0;
  const typeName = meta && meta[1] === "s" ? "Single" : meta && meta[1] === "c" ? "Compilation" : "Album";
  // played albums have a full page — make the cover + title link to it (unplayed/shrinkwrap don't).
  const openPage = al.unplayed ? null : () => { onClose(); go("album", key); };
  return (
    <div className="sh-veil" onClick={onClose}>
      <div className="sh-reader" onClick={(e) => e.stopPropagation()}>
        <div className={"sh-sleeve" + (openPage ? " sh-sleeve-link" : "")} data-spin={spin}
          onClick={openPage || undefined} title={openPage ? "open full page" : undefined}>
          <div className="sh-vinyl" />
          {al.cover
            ? <img className="sh-reader-cover" src={imgProxied(shBig(al.cover))} alt=""
                onError={(e) => { const big = shBig(al.cover); if (e.target.src !== big && imgProxied(big) !== big) e.target.src = big; else if (e.target.src !== al.cover) e.target.src = al.cover; }} />
            : <GenCover hue={al.hue} name={al.title} size={168} radius={4} />}
        </div>
        <div className="sh-reader-body">
          {/* `label` is the name the label lens shelved this record under; shown instead of the raw
              index string there, so the Reader and the shelf it was pulled from say the same thing */}
          <div className="r-kicker">{typeName}{meta && meta[0] ? ` · ${meta[0]}` : ""}{label || (meta && meta[2]) ? ` · ${label || meta[2]}` : ""}</div>
          <div className={"sh-reader-title" + (openPage ? " sh-reader-title-link" : "")}
            onClick={openPage || undefined} title={openPage ? "open full page" : undefined}>{al.title}{openPage ? <span className="sh-title-arrow"> →</span> : null}</div>
          <div className="sh-reader-artist" onClick={() => { onClose(); go("artist", al.artistId); }}>{al.artist} →</div>
          {al.unplayed ? (
            <div className="sh-reader-stats">
              <span style={{ color: "var(--accent)" }}><b>still in shrinkwrap</b></span>
              {al.year ? <span>released <b>{al.year}</b></span> : null}
              {/* the whole name: the first word alone gave "you've played The 817×" */}
              {al.artistPlays ? <span>you've played {al.artist} <b>{fmt(al.artistPlays)}</b>×</span> : null}
            </div>
          ) : (
            <div className="sh-reader-stats">
              <span><b>{fmt(al.plays)}</b> plays</span>
              {al.firstYear ? <span>first <b>{al.firstYear}</b></span> : null}
              {al.lastYear && al.lastYear !== al.firstYear ? <span>last <b>{al.lastYear}</b></span> : null}
              {al.tt ? <span><b>{Math.min(al.played || 0, al.tt) || "?"}/{al.tt}</b> tracks</span> : null}
            </div>
          )}
          <div className="sh-reader-actions">
            <ShNeedle trackKey={al.topTrackKey} artist={al.artist} album={al.title} track={al.topTrackTitle} hue={al.hue} onState={setSpin} anyTrack={!!al.unplayed} />
            {!al.unplayed && <button className="sh-open" onClick={() => { onClose(); go("album", key); }}>full page →</button>}
            <a className="r-extlink r-extlink-lf" target="_blank" rel="noopener noreferrer"
              href={`https://www.last.fm/music/${encodeURIComponent(al.artist)}/${encodeURIComponent(al.title)}`}>last.fm ↗</a>
            <a className="r-extlink r-extlink-sp" target="_blank" rel="noopener noreferrer"
              href={`https://open.spotify.com/search/${encodeURIComponent(al.artist + " " + al.title)}`}>Spotify ↗</a>
          </div>
        </div>
        <button className="sh-x" onClick={onClose}>✕</button>
      </div>
    </div>
  );
}

// progressive fan-open cover: the 64px CDN variant paints near-instantly (blurry for a beat),
// the 300px version swaps in as soon as it's downloaded — kills the "hover then wait" feel.
function ShFanCover({ cover }) {
  // proxy-first at every step (a caa/discogs cover benefits; scdn/mzstatic urls pass through
  // imgProxied untouched). The preloader retries direct if the proxied 300px fails.
  const [src, setSrc] = React.useState(() => imgProxied(shTiny(cover)));
  React.useEffect(() => {
    let dead = false;
    const im = new Image();
    const direct = shSmall(cover);
    im.src = imgProxied(direct);
    im.onload = () => { if (!dead) setSrc(im.src); };
    im.onerror = () => { if (!dead && im.src !== direct) im.src = direct; };
    return () => { dead = true; };
  }, [cover]);
  return <img className="sh-cover" src={src} alt="" draggable={false}
    onError={(e) => { const t = shTiny(cover); if (e.target.src !== t && imgProxied(t) !== t) e.target.src = t; else if (cover && e.target.src !== cover) e.target.src = cover; }} />;
}

// — one spine. Collapsed: a colored slab. Expanded: the cover slides out. —
// MEMOISED (2026-12-16). Fanning a spine open is a state change at the top of the page, and until
// now it re-rendered every spine on the wall — 6,463 of them, ~42 ms of main thread for each pointer
// move along a shelf. With the memo here and on ShShelf, a hover re-renders the two shelves and the
// two spines whose state actually changed. For it to hold, every prop must keep its identity
// between renders: `al` is a row of a memoised list, `expanded` a boolean, and the two callbacks
// are stable (ShShelf builds onExpand with useCallback; onOpen is a state setter).
const ShSpine = React.memo(function ShSpine({ al, expanded, onExpand, onOpen }) {
  // A sealed record has no wear and no plays of its own (2026-12-16). Its `plays` is the ARTIST's
  // total, kept only to order the sealed wall — it used to light the spine as a 300-play favourite
  // and print "· 6814 plays" on a record never played.
  const worn = al.unplayed ? 0 : al.plays >= 300 ? 3 : al.plays >= 100 ? 2 : al.plays >= 25 ? 1 : 0;
  return (
    <div className={"sh-spine" + (expanded ? " on" : "")} data-worn={worn} data-wrap={al.unplayed ? 1 : 0}
      style={{ "--h": al.hue }}
      onMouseEnter={() => onExpand(al.key)}
      onClick={(e) => { e.stopPropagation(); expanded ? onOpen(al) : onExpand(al.key); }}
      title={al.unplayed ? `${al.title} — ${al.artist} · sealed` : `${al.title} — ${al.artist} · ${al.plays} plays`}>
      {expanded
        ? (al.cover
          ? <ShFanCover cover={al.cover} />
          : <GenCover hue={al.hue} name={al.title} size={"100%"} radius={2} style={{ width: "100%", height: "100%" }} />)
        : <span className="sh-label">{al.title}</span>}
    </div>
  );
});

// ── RE-SHELVING LENSES — same records, different walls ──
const SH_LENSES = [["genre", "genre"], ["decade", "decade"], ["found", "when you found them"], ["mood", "mood"], ["done", "completeness"], ["labels", "label"]];
// what the wall holds, by kind of release — the kicker's tooltip (the wall is every RELEASE with
// three plays or more, and four in ten of them are singles and EPs)
const shKindsLine = (k) => [[k.a, "albums"], [k.s, "singles and EPs"], [k.c, "compilations"], [k.u, "with no type on record"]]
  .filter(q => q[0]).map(q => fmt(q[0]) + " " + q[1]).join(" · ");
function shGroupBy(lens, albums, R, labelGrouped, gWindow) {
  if (lens === "genre" || !lens) return shGroupShelves(albums, R, gWindow);
  if (lens === "labels") return shGroupLabels(albums, labelGrouped);
  const groups = new Map();
  const put = (k, name, hue, order, al) => {
    if (!groups.has(k)) groups.set(k, { fam: "L" + k, name, hue, order, albums: [], plays: 0 });
    const g = groups.get(k); g.albums.push(al); g.plays += al.plays;
  };
  for (const al of albums) {
    if (lens === "decade") {
      const y = (al.meta && al.meta[0]) || 0;
      if (!y) put("zz", "year unknown", 260, -1, al);
      else { const d = Math.floor(y / 10) * 10; put(String(d), `${d}s`, (200 + (d / 10) * 37) % 360, d, al); }
    } else if (lens === "found") {
      const y = al.firstYear || 0;
      if (!y) put("zz", "undated", 260, -1, al);
      else put(String(y), `${y} — when you found them`, (120 + (y - 2006) * 17) % 360, y, al);
    } else if (lens === "mood") {
      const d = al.dna;
      if (!d || !d.length) put("zz", "unmeasured", 260, -1, al);
      else {
        const e = d[0], v = d[1];
        const z = e >= 50 ? (v < 50 ? ["di", "dark · intense", 8, 4] : ["bi", "bright · intense", 60, 3])
          : (v < 50 ? ["dc", "dark · calm", 250, 2] : ["bc", "bright · calm", 150, 1]);
        put(z[0], z[1], z[2], z[3], al);
      }
    } else if (lens === "done") {
      if (!al.tt) put("zz", "length unknown", 260, -1, al);
      else {
        const pct = Math.min(1, (al.played || 0) / al.tt);
        // "finished" names its own bar (2026-12-16). It read "finished — every track" while starting
        // at 90%: 135 of its 3,335 records had a track unplayed. The 90% stays — track counts in the
        // index are not exact (315 records count more played tracks than the album lists), so a
        // strict 100% would drop records that were in fact played through.
        const z = pct >= 0.9 ? ["a", "finished — nine tracks in ten, or more", 150, 3] : pct >= 0.34 ? ["b", "half-heard", 60, 2] : ["c", "barely opened", 8, 1];
        put(z[0], z[1], z[2], z[3], al);
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.order - a.order);
}

// ── LABEL NAMES ───────────────────────────────────────────────────────────────────────────────
// Until 2026-12-16 the label lens read one source: mb-album-labels.js, a MusicBrainz pull of 1,137
// albums. The wall holds 11,696 records, so 10,606 of them (91%) stood on a shelf called "no label
// on record" — while the Reader, opened on any of them, printed a label, because the media index
// carries one for 9,595 (a[7][2], the release's own label string). The lens now reads both:
// MusicBrainz where it has the album (its names are the ones label-parents.js was written against),
// the index everywhere else.
// The index's strings are a distributor's free text, so they are cleaned before they are shelved:
//   · tail words that do not tell two labels apart are ignored when comparing ("Atlantic Records",
//     "Atlantic", "Atlantic Recording Corporation" are one label), and a known spelling wins;
//   · "X under exclusive license to Y" is X; "American/Columbia" goes to whichever half a parent
//     company is known for;
//   · the artist's own name, the word "Independent", a distributor's default ("1315893 Records
//     DK2") or a bare number is nobody's label: those records share one shelf, "self-released";
//   · a label with a single record on the wall does not get a shelf to itself (there are ~1,500);
//     they share one, "labels with one record here".
const SH_LBL_TAIL = new Set("records record recordings recording music label labels inc llc ltd limited pty gmbh co corp corporation entertainment group company uk us usa ca australia japan germany france poland sweden finland norway denmark netherlands italy spain russia brazil mexico canada europe america asia nz international intl worldwide catalog catalogue".split(" "));
// what may be left over when an artist's own name is taken out of a label string and the string is
// still the artist's own imprint: "Berried Alive Productions", "Bloodywood Media Private Limited"
const SH_LBL_OWN = new Set("productions production media private official studios studio pd p d and ab".split(" "));
// A major's name at the front of a longer one is that major ("Sony Music Direct (Japan) Inc.",
// "Universal Music Australia Pty. Ltd.", "Warner Records"). Only these, and only before a word they
// are actually followed by: a general first-word rule would file Rise Against under Rise Records.
const SH_LBL_MAJOR = { sony: "Sony Music", universal: "Universal Music Group", umc: "Universal Music Group", warner: "Warner Music Group", wm: "Warner Music Group", bmg: "BMG" };
const SH_LBL_MAJOR_NEXT = new Set("music records bros rights classics republic strategic uk us australia japan germany france poland sweden finland italy spain brazil mexico canada".split(" "));
const SH_LBL_SELF = /^(independent|self ?released?|unsigned|diy|none|not on label|no label|distrokid( records)?|tunecore|cd ?baby|routenote|\d+( records dk\d?)?)$/;
function shLabelToks(s) {
  let t = String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  t = t.replace(/\((p|c)\)|[℗©]/g, " ").replace(/\(.*?\)/g, " ").replace(/&/g, " and ")
    .replace(/[^a-z0-9぀-ヿ一-鿿]+/g, " ").trim();
  const toks = t.split(" ").filter(Boolean);
  if (toks[0] === "the" && toks.length > 1) toks.shift();
  return toks;
}
function shLabelNorm(s) {
  const toks = shLabelToks(s);
  while (toks.length > 1 && SH_LBL_TAIL.has(toks[toks.length - 1])) toks.pop();
  return toks.join(" ");
}
function shLabelResolver() {
  const PARENTS = window.ROTATION_LABEL_PARENTS || {}, CANON = window.ROTATION_LABEL_CANON || {};
  // normalized name → { name, parent }: first the spellings the hand-kept maps know, then every
  // label met on the way, so later variants of one fold onto the first (most-played) spelling
  const known = new Map();
  const learn = (name, parent) => { const n = shLabelNorm(name); if (n && !known.has(n)) known.set(n, { name, parent: parent || null }); };
  for (const k of Object.keys(PARENTS)) learn(CANON[k] || k, PARENTS[k]);
  for (const v of new Set(Object.values(PARENTS))) learn(v, v);
  for (const k of Object.keys(CANON)) learn(CANON[k], PARENTS[CANON[k]] || PARENTS[k]);
  const one = (raw) => {
    const exact = CANON[raw] || raw;
    if (PARENTS[raw] || PARENTS[exact]) return { name: exact, parent: PARENTS[raw] || PARENTS[exact] };
    const n = shLabelNorm(raw), hit = known.get(n);
    if (hit) return hit;
    const t = shLabelToks(raw);
    const major = SH_LBL_MAJOR[t[0]] && (t.length === 1 || SH_LBL_MAJOR_NEXT.has(t[1])) ? SH_LBL_MAJOR[t[0]] : null;
    const made = { name: exact, parent: major };
    if (n) known.set(n, made);
    return made;
  };
  // the names the hand-kept maps know, before anything is learned from the wall: a string that is
  // one of these is a label even when it is also the artist's name (Monstercat on Monstercat)
  const curated = new Set(known.keys());
  // Is this string the artist's own imprint? Their name, with nothing left over but the words an
  // imprint is dressed in: "Pink Floyd Records", "Attila Music LLC", "2022 Pezet". Judged on whole
  // words — "Marilyn Manson / Interscope" leaves "interscope" over and is not.
  const ownImprint = (toks, artistToks) => {
    if (!artistToks.length || !artistToks.every(t => toks.includes(t))) return false;
    return toks.every(t => artistToks.includes(t) || SH_LBL_TAIL.has(t) || SH_LBL_OWN.has(t) || /^\d+$/.test(t));
  };
  const fromIndex = (raw, artist) => {
    const s = String(raw).replace(/\s+under (exclusive )?licen[cs]e.*$/i, "").replace(/\s+licen[cs]ed (by|to).*$/i, "").replace(/[,;]\s*$/, "").trim();
    const toks = shLabelToks(s), flat = toks.join(" "), at = shLabelToks(artist);
    if (!flat || SH_LBL_SELF.test(flat)) return { self: true };
    if (curated.has(shLabelNorm(s))) return one(s);
    if (ownImprint(toks, at)) return { self: true };
    // "American/Columbia", "Rhino/Elektra", "Limp Bizkit / Interscope": the artist's own name is
    // not one of the labels; of the rest, the one a parent company is known for decides, else the first
    const parts = s.split(/\s*\/\s*/).filter(p => p && !ownImprint(shLabelToks(p), at) && shLabelToks(p).length).map(one);
    return parts.find(q => q.parent) || parts[0] || { self: true };
  };
  return { one, fromIndex };
}

// group albums by record label. Two modes:
//   grouped=true  → cluster labels under their PARENT COMPANY (label-parents.js);
//                   every imprint's albums merge into ONE shelf titled with the company,
//                   its 2+ constituent labels listed in a subtitle caption.
//   grouped=false → SPLIT into the specific labels themselves (variants still folded).
// Returns a flat list ordered by album count DESC, then three shelves that are not a label:
// "labels with one record here", "self-released", "no label on record" (each marked special).
// Each group: { key, name, hue, albums, sublabels: Map<labelName, al[]>|null, labelNames, special }
// The list also carries .labelOf — Map<album key, label name> — so the Reader can print the name
// the record was shelved under.
function shGroupLabels(albums, grouped) {
  const ALB = window.ROTATION_ALB_LABELS;   // { "artistSlug~albumSlug": [labelName, parentName|null] }
  const R   = window.ROTATION;
  const _slugFn = (s) => {
    const t = (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    if (t) return t;
    // hash fallback for non-latin (mirrors lib-slug.js)
    let h = 5381; for (let i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
    return "a-" + h.toString(36).slice(0, 7);
  };
  const slugFn = (R && R.slug) ? R.slug : _slugFn;
  // hue by group-name hash (stable, varied)
  const lhue = (s) => {
    let h = 0; for (let i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
    return Math.round(h % 360);
  };
  const res = shLabelResolver();
  // Two passes, MusicBrainz first: its spelling of a label is then the one the index's variants
  // of the same label fold onto.
  const mb = albums.map(al => { const row = ALB ? ALB[al.artistId + "~" + slugFn(al.title)] : undefined; return row && row[0] ? row[0] : null; });
  const lab = new Array(albums.length);
  albums.forEach((al, i) => { if (mb[i]) lab[i] = res.one(mb[i]); });
  albums.forEach((al, i) => {
    const raw = al.meta && al.meta[2];
    if (!mb[i]) { lab[i] = raw ? res.fromIndex(raw, al.artist) : null; return; }
    // MusicBrainz sometimes names the imprint of one pressing (The Downward Spiral: "Chronicles")
    // where the index names the label everyone knows (Interscope). When MusicBrainz's label leads
    // to no parent company and the index's does, the index's is the more useful shelf.
    if (!lab[i].parent && raw) { const li = res.fromIndex(raw, al.artist); if (li && !li.self && li.parent) lab[i] = li; }
  });

  const byGroup = new Map(), labelOf = new Map(), self = [], none = [];
  albums.forEach((al, i) => {
    const l = lab[i];
    if (!l) { none.push(al); return; }
    if (l.self) { self.push(al); labelOf.set(al.key, "self-released"); return; }
    const groupKey = grouped ? (l.parent || l.name) : l.name;
    if (!byGroup.has(groupKey)) byGroup.set(groupKey, { name: groupKey, hue: lhue(groupKey), sublabels: new Map(), albums: [] });
    const g = byGroup.get(groupKey);
    g.albums.push(al); labelOf.set(al.key, l.name);
    if (!g.sublabels.has(l.name)) g.sublabels.set(l.name, []);
    g.sublabels.get(l.name).push(al);
  });

  const out = [], lone = [];
  for (const [key, g] of byGroup) {
    if (g.albums.length === 1) { lone.push(g.albums[0]); continue; }
    // constituent label names by album count DESC (for the subtitle)
    const labelNames = [...g.sublabels.entries()].sort((x, y) => y[1].length - x[1].length).map(e => e[0]);
    // only surface sublabels when grouping actually merged 2+ distinct labels
    const showSubs = grouped && g.sublabels.size >= 2;
    out.push({ key, name: g.name, hue: g.hue, albums: g.albums, sublabels: showSubs ? g.sublabels : null, labelNames });
  }
  out.sort((x, y) => y.albums.length - x.albums.length);
  lone.sort((x, y) => y.plays - x.plays);
  const special = (key, name, hue, list) => { if (list.length) out.push({ key, name, hue, albums: list, sublabels: null, labelNames: [], special: true }); };
  special("__one__", "labels with one record here", 205, lone);
  special("__self__", "self-released", 300, self);
  special("__nolabel__", "no label on record", 260, none);
  out.labelOf = labelOf;
  return out;
}

// group album records into genre shelves (family rows), Misc last — shared by both modes
// `window` reorders the genre shelves by how much a family was played in a chosen period rather
// than across all time (Fuad 2026-08-19). "r12" is the rolling last 365 days; a number is a
// calendar year; null keeps the all-time order. Both windows come from R.GENRE_FLOW, which the
// build fills — the shelf's own album plays cannot answer it, since an album's total says nothing
// about WHEN it was played.
function shGroupShelves(albums, R, window) {
  const byFam = new Map();
  for (const al of albums) {
    const f = al.fam != null ? al.fam : -1;
    if (!byFam.has(f)) byFam.set(f, { fam: f, albums: [], plays: 0 });
    const g = byFam.get(f); g.albums.push(al); g.plays += al.plays;
  }
  const famName = (f) => f === -1 ? "Misc / uncharted" : ((R.FAMILIES.find(x => x.i === f) || {}).family || "—");
  const famHue = (f) => f === -1 ? 260 : ((R.FAMILIES.find(x => x.i === f) || {}).hue || 260);
  const GF = R.GENRE_FLOW;
  let weight = null;
  if (window && GF) {
    if (window === "r12") weight = GF.r12 || null;
    else { const row = (GF.years || []).find(y => y.year === window); weight = row ? row.fams : null; }
  }
  // a family with no plays in the window sinks below the ranked ones rather than vanishing —
  // the shelf still exists, it just was not what you were listening to
  const wOf = (g) => (weight && g.fam >= 0 && weight[g.fam]) || 0;
  return [...byFam.values()]
    .sort((a, b) => (a.fam === -1) - (b.fam === -1) || (weight ? wOf(b) - wOf(a) || b.plays - a.plays : b.plays - a.plays))
    .map(g => ({ ...g, name: famName(g.fam), hue: famHue(g.fam), windowPlays: weight ? wOf(g) : null }));
}

// ShShelf — TOP-LEVEL component on purpose: defining it inside ShelvesView gave it a new
// identity every render, so any tap remounted the row and reset its horizontal scroll (the
// mobile "position jumps back" bug). Stable identity = React keeps the DOM (and scrollLeft).
// Desktop rows drag-to-pan (Culture-style); the scrollbar is replaced by a progress line + %.
// Progress updates go straight to the DOM (refs) — a 500-spine row must not re-render per frame.
// `sealed` — the shelf holds unplayed records: its header counts artists, not plays (the records'
//   `plays` is their artist's total, which summed to "880 records · 321,324 plays").
// `note`   — a figure the shelf was ORDERED by that the header would not otherwise show (the genre
//   shelves sort by a period's plays while printing all-time ones).
// MEMOISED on its data, not its callbacks (2026-12-16) — see SH_SHELF_SAME below.
// `expanded` is the key of the fanned-open spine IF it is on this shelf, else null: the page keeps
// { key, shelf } and hands each shelf only its own, so a hover on one shelf changes no prop of the
// other sixteen.
function ShShelfInner({ id, name, hue, albums, depth, cap, onMore, splittable, splitLabel, splitOn, onSplit, splitPill, expanded, setExpanded, setReader, sealed, note }) {
  const onExpand = React.useCallback((key) => setExpanded(key == null ? null : { key, shelf: id }), [id, setExpanded]);
  const visible = albums.slice(0, cap);
  // SPINES IN CHUNKS OF 30 (2026-12-16). A shelf draws up to 540 spines and shows about 66; the
  // rest sit scrolled out of the row. They were all laid out, painted and hit-tested anyway, so
  // fanning one spine open cost the whole row: ~5 ms of paint and ~4.5 ms of hit-testing per frame
  // (traced with tools/render-audit/rprofile.js). Each chunk is content-visibility:auto, which lets
  // the browser skip the ones outside the row's window entirely and bring them back as they scroll
  // in — no scroll bookkeeping here, and the DOM, the search-in-page text and the scroll width
  // stay what they were. A skipped chunk needs its width told to it: 18px spines, 2px apart.
  const chunks = React.useMemo(() => { const out = []; for (let i = 0; i < visible.length; i += SH_CHUNK) out.push(visible.slice(i, i + SH_CHUNK)); return out; }, [albums, cap]);
  const rowRef = React.useRef(null), barRef = React.useRef(null), pctRef = React.useRef(null), progRef = React.useRef(null), trackRef = React.useRef(null);
  const drag = React.useRef({ down: false, moved: false });
  const progDrag = React.useRef(null);   // the live scrub gesture (see onProgDown)
  const syncProg = () => {
    const el = rowRef.current; if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (progRef.current) progRef.current.style.display = max > 4 ? "" : "none";
    if (max <= 4) return;
    const pct = el.scrollLeft / max;
    const thumb = Math.max(8, (el.clientWidth / el.scrollWidth) * 100);
    if (barRef.current) { barRef.current.style.width = thumb + "%"; barRef.current.style.marginLeft = (pct * (100 - thumb)) + "%"; }
    if (pctRef.current) pctRef.current.textContent = String(Math.round(pct * 100)).padStart(2, "0") + "%";
    if (trackRef.current) trackRef.current.setAttribute("aria-valuenow", String(Math.round(pct * 100)));
  };
  React.useEffect(() => { syncProg(); }, [cap, albums.length]);
  // 2026-09-22 (audit B5) — the thumb was only re-measured on scroll and on [cap, albums.length],
  // so any change to the ROW's own width left it describing a shelf that no longer existed: a
  // phone rotated from 360 to 800 kept the 8% stub it had computed for the narrow viewport. One
  // observer per shelf, reading numbers that are already laid out when it fires (no forced reflow,
  // no loop: the bar it writes to is a sibling of the row it watches).
  React.useEffect(() => {
    const el = rowRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => syncProg());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // arrows (Culture-style) — scroll a screenful; appear only on row hover via CSS
  const arrow = (dir) => { const el = rowRef.current; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.82, behavior: "smooth" }); };
  // the progress bar itself is a scrubber: click or drag anywhere on the track to seek the row
  const seek = (clientX) => {
    const t = trackRef.current, el = rowRef.current; if (!t || !el) return;
    const r = t.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    el.scrollLeft = frac * (el.scrollWidth - el.clientWidth); syncProg();
  };
  // 2026-09-22 (audit B5) — TOUCH. A finger that lands on a 20px-tall strip under a horizontal
  // scroller is very often starting a VERTICAL page scroll, and seek-on-press flung the shelf to
  // wherever that finger happened to touch. Touch now commits only when the gesture says so: a
  // horizontal drag scrubs, a tap that ends without travel jumps, and a vertical move hands the
  // gesture back to the page (touch-action: pan-y on the track lets the browser take it).
  // Mouse keeps the immediate seek-on-press a scrubber is expected to have.
  const onProgDown = (e) => {
    const touch = e.pointerType === "touch";
    progDrag.current = { touch, x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    if (!touch) { seek(e.clientX); e.preventDefault(); }
  };
  const onProgMove = (e) => {
    const d = progDrag.current; if (!d) return;
    if (d.touch && !d.moved) {
      const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
      if (dy > dx) { progDrag.current = null; return; }   // it was a page scroll after all
      if (dx < 4) return;                                  // below the slop threshold: still a tap
      d.moved = true;
    }
    seek(e.clientX);
  };
  const onProgUp = (e) => {
    const d = progDrag.current;
    if (d && d.touch && !d.moved) seek(e.clientX);        // a tap on the track jumps there
    progDrag.current = null;
  };
  const onProgCancel = () => { progDrag.current = null; };
  const onDown = (e) => { if (e.button !== 0) return; drag.current = { down: true, x: e.clientX, sl: rowRef.current.scrollLeft, moved: false }; };
  React.useEffect(() => {
    const onMove = (e) => {
      const d = drag.current; if (!d.down) return;
      const el = rowRef.current; if (!el) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 4) { d.moved = true; el.classList.add("dragging"); setExpanded(null); }
      if (d.moved) el.scrollLeft = d.sl - dx;
    };
    const onUp = () => {
      const d = drag.current; if (!d.down) return;
      if (rowRef.current) rowRef.current.classList.remove("dragging");
      d.down = false;
      if (d.moved) setTimeout(() => { d.moved = false; }, 0);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, []);
  const onClickCapture = (e) => { if (drag.current && drag.current.moved) { e.stopPropagation(); e.preventDefault(); } };
  return (
    <section className="sh-shelf" data-depth={depth || 0}>
      <div className="sh-shelf-h">
        <span className="sh-shelf-name" style={{ "--h": hue }}>{name}</span>
        <span className="sh-shelf-n">{fmt(albums.length)} records · {sealed
          ? fmt(new Set(albums.map(a => a.artistId)).size) + " artists"
          : fmt(albums.reduce((s, a) => s + a.plays, 0)) + " plays"}{note ? <span className="sh-shelf-w"> · {note}</span> : null}</span>
        {splittable && (
          splitPill
            ? <button className="r-seg-sm sh-groupsplit" onClick={onSplit}>{splitOn ? "merge ▴" : `${splitLabel || "split"} ▸`}</button>
            : <button className="sh-split" onClick={onSplit}>{splitOn ? "merge ▴" : `${splitLabel || "split"} ▾`}</button>
        )}
      </div>
      <div className="sh-rowwrap">
        <button className="sh-arrow sh-arrow-l" onClick={() => arrow(-1)} aria-label="scroll left" tabIndex={-1}>‹</button>
        <div className="sh-row" ref={rowRef} onScroll={syncProg} onMouseLeave={() => setExpanded(null)}
          onMouseDown={onDown} onClickCapture={onClickCapture}>
          {chunks.map((part, ci) => (
            <div key={ci} className="sh-chunk" style={{ containIntrinsicWidth: "auto " + (part.length * 20 - 2) + "px" }}>
              {part.map(al => (
                <ShSpine key={al.key} al={al} expanded={expanded === al.key}
                  onExpand={onExpand} onOpen={setReader} />
              ))}
            </div>
          ))}
          {albums.length > cap && (
            <button className="sh-more" onClick={onMore}>+{fmt(albums.length - cap)}<br />dig<br />deeper</button>
          )}
        </div>
        <button className="sh-arrow sh-arrow-r" onClick={() => arrow(1)} aria-label="scroll right" tabIndex={-1}>›</button>
      </div>
      <div className="sh-prog" ref={progRef}>
        <div className="sh-prog-track" ref={trackRef} onPointerDown={onProgDown} onPointerMove={onProgMove} onPointerUp={onProgUp} onPointerCancel={onProgCancel}
          role="scrollbar" aria-orientation="horizontal" aria-label={"scan the " + name + " shelf"} title="drag to scan the shelf"><i ref={barRef} style={{ "--h": hue }} /></div>
        <span ref={pctRef} className="r-mono">0%</span></div>
    </section>
  );
}
// What makes a shelf need re-rendering. The callbacks (onMore, onSplit, setExpanded, setReader) are
// deliberately NOT compared: the page creates onMore and onSplit afresh on every render, so
// comparing them would defeat the memo. That is safe only because of what they close over — state
// setters and functional updates, plus the one value (is this shelf split?) that arrives here as
// `splitOn` and so forces a re-render, and a fresh closure, when it changes. A callback that reads
// any other page state must have that state added to this list.
const SH_SHELF_SAME = (a, b) => a.id === b.id && a.albums === b.albums && a.cap === b.cap && a.expanded === b.expanded
  && a.name === b.name && a.hue === b.hue && a.depth === b.depth && a.splittable === b.splittable && a.splitLabel === b.splitLabel
  && a.splitOn === b.splitOn && a.splitPill === b.splitPill && a.sealed === b.sealed && a.note === b.note;
const ShShelf = React.memo(ShShelfInner, SH_SHELF_SAME);

function ShelvesView({ go, seed }) {
  const R = window.ROTATION;
  // restore mode/lens from the hash (#shelves/l=mood, #shelves/m=wrap) — bookmarkable like Explore.
  const _seed = React.useRef((() => {
    const o = { mode: "racks", lens: "genre", labelGrouped: true };
    for (const kv of (seed || "").split(";")) { const i = kv.indexOf("="); if (i < 0) continue; const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (k === "m" && v === "wrap") o.mode = "wrap"; else if (k === "l" && SH_LENSES.some(l => l[0] === v)) o.lens = v;
      else if (k === "g" && v === "split") o.labelGrouped = false; }
    return o;
  })()).current;
  const [ready, setReady] = React.useState(!!(window.ROTATION_MEDIA && window.ROTATION_PREVIEWS));
  const [expanded, setExpanded] = React.useState(null);   // the fanned-open spine: { key, shelf } | null
  const expFor = (id) => expanded && expanded.shelf === id ? expanded.key : null;
  const [reader, setReader] = React.useState(null);       // album in the Reader
  const [caps, setCaps] = React.useState({});             // shelfKey → extra visibility
  const [split, setSplit] = React.useState({});           // famIdx → split into subgenre rows
  const [justMerged, setJustMerged] = React.useState(null); // fam that just merged back → gets the reveal animation too
  const mergeFam = (fam) => { setSplit(p => ({ ...p, [fam]: false })); setJustMerged(fam); setTimeout(() => setJustMerged(null), 450); };
  const [mode, setMode] = React.useState(_seed.mode);     // racks | wrap (the Unplayed Shelf)
  const [lens, setLens] = React.useState(_seed.lens);     // re-shelving lens (racks mode)
  // genre-shelf ordering period: "r12" (rolling last 365 days, the default) | a calendar year |
  // "all". Only meaningful under the genre lens; the other lenses have their own natural order.
  const [gWindow, setGWindow] = React.useState("r12");
  const [labelsReady, setLabelsReady] = React.useState(!!(window.ROTATION_ALB_LABELS && window.ROTATION_LABEL_PARENTS));
  // label shelves shown beyond the first eight. A number, not a flag (2026-12-16): with the index's
  // labels read in there are ~900 label shelves, and "expand — all" in one press is a wall of them.
  const [labelsMore, setLabelsMore] = React.useState(0);
  const setLabelsExpanded = (on) => setLabelsMore(on ? Infinity : 0);
  const [labelGrouped, setLabelGrouped] = React.useState(_seed.labelGrouped); // labels lens: cluster by parent company vs split into specific labels
  // per-group inline split: conglomerate names currently unravelled into per-label shelves.
  // session-local only (never mirrored to the hash) and reset whenever the global grouping
  // toggle flips or the lens changes — the global "every label" view supersedes it entirely.
  const [splitGroups, setSplitGroups] = React.useState(() => new Set());
  React.useEffect(() => { setSplitGroups(new Set()); }, [labelGrouped, lens]);
  const toggleSplitGroup = (key) => setSplitGroups(prev => {
    const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next;
  });
  // mirror mode/lens/label-grouping into the URL (replaceState — no history spam)
  const _shMounted = React.useRef(false);
  React.useEffect(() => {
    if (!_shMounted.current) { _shMounted.current = true; if (seed) return; }
    if (!(window.location.hash || "").startsWith("#shelves")) return;
    const parts = [];
    if (mode === "wrap") parts.push("m=wrap");
    if (lens !== "genre") parts.push("l=" + lens);
    if (lens === "labels" && !labelGrouped) parts.push("g=split");   // grouped is the default
    const target = "#shelves" + (parts.length ? "/" + parts.join(";") : "");
    if ((window.location.hash || "") !== target) window.history.replaceState(null, "", target);
  }, [mode, lens, labelGrouped]);
  const [unReady, setUnReady] = React.useState(!!window.ROTATION_UNPLAYED);
  React.useEffect(() => {
    // audit B2 2026-09-22 (4.3 + 4.4): two id-less injections with no onerror — ShelvesView was
    // stuck "stocking the shelves…" forever if either 404'd. Settling either way lets the gate
    // below distinguish "still loading" from "the index never arrived".
    let need = 2;
    const done = () => { if (--need <= 0) setReady(true); };
    const offs = [
      window.ensureShard("media-index.js", "ROTATION_MEDIA", done),
      window.ensureShard("track-previews.js", "ROTATION_PREVIEWS", done),
    ];
    return () => offs.forEach(off => off());
  }, []);
  React.useEffect(() => {   // shrinkwrap data loads only when the mode is first opened
    if (mode !== "wrap") return;   // unchanged: the shrinkwrap data loads on first open only
    return window.ensureShard("shelves-unplayed.js", "ROTATION_UNPLAYED", () => setUnReady(true));   // audit B2 2026-09-22
  }, [mode]);
  React.useEffect(() => {   // label data + parent map load only when the labels lens is first opened
    if (lens !== "labels") return;
    const haveAll = () => window.ROTATION_ALB_LABELS && window.ROTATION_LABEL_PARENTS;
    if (haveAll()) { if (!labelsReady) setLabelsReady(true); return; }
    // audit B2 2026-09-22 — ensureShard; the flag still turns on haveAll(), so a 404 on either
    // file leaves the labels lens empty rather than half-drawn.
    let need = 2;
    const done = () => { if (--need <= 0 && haveAll()) setLabelsReady(true); };
    const offs = [
      window.ensureShard("mb-album-labels.js", "ROTATION_ALB_LABELS", done),
      window.ensureShard("label-parents.js", "ROTATION_LABEL_PARENTS", done),
    ];
    return () => offs.forEach(off => off());
  }, [lens]);

  // one pass over the media index → album records with family/sub + top-track preview key
  const data = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M) return null;
    // artist meta (resolved once per artist name)
    const meta = M.artists.map(name => {
      const id = (R.idForName && R.idForName(name)) || R.slug(name);
      const rec = (R.expById && R.expById[id]) || R.byId[id];
      return { name, id, rec, hue: rec ? rec.hue : 210, fam: rec && rec.fam != null ? rec.fam : (rec && rec.s && rec.s.length ? (R.SUBS[rec.s[0]] || {}).fam : null), sub: rec && rec.s && rec.s.length ? rec.s[0] : null };
    });
    // per-album fam JOIN — R.ALBUMS carries a per-album family (own tag evidence, gated ≥50%,
    // afam:1 when the album broke from its artist's family). The wall would otherwise shelve
    // every album off the ARTIST meta chain (meta[].fam), which mis-files albums whose own
    // evidence differs (Muse LPs → Prog via artist, but Alternative by album; TR&AR/Junkie XL
    // /Massive Attack scores → Electronic via artist, but Score by album). Build the join ONCE:
    //   key = canonical artistId + "\x00" + matchKey(title)  →  { fam, afam }
    // keyed by idForName(row.artist) so it folds to the SAME id the wall resolves per artist.
    // R.ALBUMS lives in the REST bundle (ShelvesView only mounts after restReady) — guard anyway.
    const albFam = new Map();
    if (R.ALBUMS && R.ALBUMS.length && R.matchKey) {
      for (const al of R.ALBUMS) {
        const aid = (R.idForName && R.idForName(al.artist)) || al.artistId;
        if (!aid || !al.title) continue;
        albFam.set(aid + "\x00" + R.matchKey(al.title), { fam: al.fam, afam: al.afam || 0 });
      }
    }
    // per-album top track (for the needle drop) + played-track count (for completeness)
    const top = new Map(), cnt = new Map();
    for (const t of M.tracks) {
      const ai = t[3]; if (ai < 0) continue;
      cnt.set(ai, (cnt.get(ai) || 0) + 1);
      const cur = top.get(ai);
      if (!cur || t[2] > cur[1]) top.set(ai, [t[0], t[2]]);
    }
    const albums = [];
    for (let i = 0; i < M.albums.length; i++) {
      const a = M.albums[i];
      if (a[2] < SH_MIN_PLAYS || !a[0]) continue;
      const m = meta[a[1]];
      const tt = top.get(i);
      // prefer the album's OWN family (R.ALBUMS join) over the artist meta chain; fall back to
      // the artist family (m.fam) when the album has no confident per-album evidence / no row.
      const aj = (m.id && R.matchKey) ? albFam.get(m.id + "\x00" + R.matchKey(a[0])) : null;
      albums.push({
        key: "a" + i, title: a[0], artist: m.name, artistId: m.id, plays: a[2],
        firstYear: a[3], lastYear: a[4], cover: a[6] || "", meta: a[7] || 0, dna: a[8] || 0, tt: a[9] || 0,
        played: cnt.get(i) || 0, hue: m.hue, fam: aj && aj.fam != null ? aj.fam : m.fam, afam: aj ? aj.afam : 0, sub: m.sub,
        topTrackKey: tt ? R.slug(m.name) + "~" + R.slug(tt[0]) : null,
        // the top track's real TITLE, so the needle can verify it is playing that song and not
        // merely something else off the same record
        topTrackTitle: tt ? tt[0] : null,
      });
    }
    albums.sort((x, y) => y.plays - x.plays);
    // what kind of release each one is, for the line under the title: the wall is every RELEASE
    // with three plays, and four in ten of them are singles and EPs
    const kinds = { a: 0, s: 0, c: 0, u: 0 };
    for (const al of albums) { const k = al.meta && al.meta[1]; kinds[k === "a" || k === "s" || k === "c" ? k : "u"]++; }
    return { albums, kinds };
  }, [ready, R]);
  const rackShelves = React.useMemo(() => data ? shGroupBy(lens, data.albums, R, labelGrouped, gWindow === "all" ? null : gWindow) : null, [data, lens, labelsReady, labelGrouped, R, gWindow]);
  // a split shelf's sub-rows, computed once per wall: recomputed on every render they were new
  // arrays each time, which re-rendered every sub-shelf on every hover (see SH_SHELF_SAME)
  const subCache = React.useMemo(() => new Map(), [rackShelves, lens]);

  // the shrinkwrap wall — LPs by well-played artists that were never pressed play on
  const unData = React.useMemo(() => {
    const UN = window.ROTATION_UNPLAYED; if (!UN) return null;
    // THE SNAPSHOT IS RE-TESTED AGAINST TODAY (2026-12-16). spotify-unplayed.json is a diff taken
    // once, in July. The wall went on calling a record "never pressed play on" after it had plays
    // (46 of them by December, one with 8), and kept artists who are under the 20 plays its own
    // lede states (42 records). Both tests now run here, against the index as it is, each time the
    // wall is built — so the wall cannot drift from the sentence above it, whatever the file's age.
    // Titles are compared exactly (case and spacing aside): R.matchKey would reduce every title in
    // a non-Latin script to one key and call an artist's whole sealed catalogue played.
    const M = window.ROTATION_MEDIA, playedKey = new Set();
    const tkey = (t) => String(t || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (M) {
      const aid = M.artists.map(n => (R.idForName && R.idForName(n)) || R.slug(n));
      for (const a of M.albums) if (a[0] && a[2] > 0) playedKey.add(aid[a[1]] + "\x00" + tkey(a[0]));
    }
    const albums = [];
    let i = 0;
    for (const [artist, list0] of Object.entries(UN)) {
      const id = (R.idForName && R.idForName(artist)) || R.slug(artist);
      const rec = (R.expById && R.expById[id]) || R.byId[id];
      if (!rec || rec.plays < 20) continue;
      const list = list0.filter(q => !playedKey.has(id + "\x00" + tkey(q[0])));
      const hue = rec ? rec.hue : 210;
      const fam = rec && rec.fam != null ? rec.fam : (rec && rec.s && rec.s.length ? (R.SUBS[rec.s[0]] || {}).fam : null);
      const sub = rec && rec.s && rec.s.length ? rec.s[0] : null;
      const aPlays = rec ? rec.plays : 0;
      for (const [title, year, cover] of list) {
        albums.push({ key: "u" + (i++), title, artist, artistId: id, plays: aPlays, artistPlays: aPlays,
          unplayed: true, year, cover, hue, fam, sub, meta: [year, "a", ""], firstYear: 0, lastYear: 0, tt: 0, played: 0, topTrackKey: null });
      }
    }
    albums.sort((x, y) => y.artistPlays - x.artistPlays || (y.year || 0) - (x.year || 0));
    return { albums, shelves: shGroupShelves(albums, R) };
  }, [unReady, R, ready]);

  if (!ready) return <div className="r-view"><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 40 }}>stocking the shelves…</div></div>;
  // audit B2 2026-09-22 (4.4): `ready` can now settle with media-index.js absent, so say so
  // instead of stocking forever — data is null only when ROTATION_MEDIA never arrived.
  if (!data) return <div className="r-view"><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 40 }}>the library index isn’t available right now.</div></div>;

  // lens-aware shelf splitting: genre → subgenre rows · decade → 5-year bins · mood → by depth
  const SPLIT_LABELS = { genre: "split into subgenres", decade: "split into 5-year bins", mood: "split by depth" };
  const subRows = (g) => {
    const by = new Map();
    const push = (k, al) => { if (!by.has(k)) by.set(k, []); by.get(k).push(al); };
    if (lens === "decade") {
      for (const al of g.albums) {
        const y = (al.meta && al.meta[0]) || 0;
        push(y ? `${Math.floor(y / 5) * 5}–${Math.floor(y / 5) * 5 + 4}` : "year unknown", al);
      }
      return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    }
    if (lens === "mood") {
      for (const al of g.albums) {
        const d = al.dna || [50, 50];
        const depth = Math.max(Math.abs((d[0] || 50) - 50), Math.abs((d[1] || 50) - 50));
        push(depth >= 30 ? `deepest ${g.name.replace(" · ", "-")}` : `${g.name.replace(" · ", "-")} — on the edge`, al);
      }
      return [...by.entries()].sort((a, b) => a[0].startsWith("deepest") ? -1 : 1);
    }
    // genre: albums keyed by their artist's primary sub within this family
    for (const al of g.albums)
      push(al.sub != null && R.SUBS[al.sub] && R.SUBS[al.sub].fam === g.fam ? R.SUBS[al.sub].name : "other", al);
    return [...by.entries()].sort((a, b) => (a[0] === "other") - (b[0] === "other") ||
      b[1].reduce((s2, x) => s2 + x.plays, 0) - a[1].reduce((s2, x) => s2 + x.plays, 0));
  };

  // The genre shelves are ordered by a period's plays (last 12 months by default) while each header
  // printed only all-time figures, so seven shelves sat above one with a bigger number and nothing
  // said why (2026-12-16). The figure that ordered them now rides in the header.
  const winNote = (g) => (mode === "racks" && lens === "genre" && g.windowPlays != null)
    ? fmt(g.windowPlays) + (gWindow === "r12" ? " in the last 12 months" : " in " + gWindow) : null;

  const dig = () => {
    const pool = mode === "wrap" && unData ? unData.albums : data.albums.filter(a => a.plays >= 20);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) setReader(pick);
  };

  return (
    <div className="r-view">
      <div className={"r-viewhead sh-head" + (mode === "wrap" ? "" : " r-headbare")}>
        <div>
          <div className="r-kicker" title={mode === "wrap" ? undefined : shKindsLine(data.kinds)}>Records · {mode === "wrap"
            ? (unData ? `${fmt(unData.albums.length)} LPs still in shrinkwrap` : "…")
            : `${fmt(data.albums.length)} records racked · 3+ plays each`}</div>
          {/* "The record shop." retired (Fuad 2026-09-13) — the kicker above already names the page.
              The wrap view keeps its own title: it is a separate sub-page and dropping that was not asked. */}
          {mode === "wrap" && <h1 className="r-title">Still <em>sealed</em><span className="dot">.</span></h1>}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span className="r-seg">
            <button data-on={mode === "racks"} onClick={() => setMode("racks")}>the racks</button>
            <button data-on={mode === "wrap"} onClick={() => setMode("wrap")}>shrinkwrapped</button>
          </span>
          {/* the words drop on a phone and the die carries it alone (Fuad 2026-08-21). The label
              is its own span so it can be hidden without losing the button's accessible name,
              which the title now supplies. */}
          <button className="sh-dig" onClick={dig} title="crate dig">🎲<span className="sh-dig-lbl"> crate dig</span></button>
        </div>
      </div>
      {/* The racks carry no line under the title (Fuad 2026-12-16: "I think we can remove this
          anyway"). What it had come to say — every release with three plays, counted by kind — is
          in the kicker above: the rule in words, the breakdown on hover. The sealed wall keeps its
          sentence; it states that wall's rule and nothing else on the page does. */}
      {mode === "wrap" && (
        <p className="r-lede" style={{ marginTop: 0, marginBottom: 22 }}>
          Records by artists you love (20+ plays) that you've <b>never pressed play on</b>. The blind-spot wall.
        </p>
      )}

      {mode === "racks" && (
        <div className="sh-lensbar">
          <span className="r-mono" style={{ fontSize: 9, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ink-faint)" }}>shelve by</span>
          {SH_LENSES.map(([k, lbl]) => (
            <button key={k} className="sh-lens" data-on={lens === k} onClick={() => { setLens(k); setSplit({}); if (k !== "labels") setLabelsExpanded(false); }}>{lbl}</button>
          ))}
          {/* genre shelves are ordered by a PERIOD, not by all-time plays — what you have been
              reaching for lately says more than what you played most a decade ago. Only shown
              under the genre lens; the others carry their own natural order. */}
          {(lens === "genre" || !lens) && R.GENRE_FLOW && (
            <span className="sh-labelseg-wrap">
              {/* "sorted by", not "ranked by" (Fuad 2026-08-20) — the control reorders the shelves, it
                  does not score them, and "ranked" implies a judgement it never makes */}
              <span className="r-mono sh-labelseg-cap">sorted by</span>
              <select className="sh-gwin" value={gWindow} onChange={e => { setGWindow(e.target.value === "all" || e.target.value === "r12" ? e.target.value : +e.target.value); setSplit({}); }}
                aria-label="rank genre shelves by period">
                <option value="r12">last 12 months</option>
                {(R.GENRE_FLOW.years || []).slice().reverse().map(y => <option key={y.year} value={y.year}>{y.year}</option>)}
                <option value="all">all time</option>
              </select>
            </span>
          )}
          {lens === "labels" && (
            <span className="sh-labelseg-wrap">
              <span className="r-mono sh-labelseg-cap">group</span>
              <span className="r-seg sh-labelseg" role="group" aria-label="group labels by parent company">
                <button data-on={labelGrouped} onClick={() => { setLabelGrouped(true); setLabelsExpanded(false); }}>parent company</button>
                <button data-on={!labelGrouped} onClick={() => { setLabelGrouped(false); setLabelsExpanded(false); }}>every label</button>
              </span>
            </span>
          )}
        </div>
      )}

      {mode === "wrap" && !unData && <div className="r-mono" style={{ color: "var(--ink-faint)", padding: 30 }}>unwrapping…</div>}

      {/* LABELS MODE — clamped; grouped = one merged shelf per conglomerate (imprint list as
          a caption), split = one shelf per label */}
      {mode === "racks" && lens === "labels" && (() => {
        if (!labelsReady) return <div className="r-mono" style={{ color: "var(--ink-faint)", padding: 30 }}>loading label data…</div>;
        const SH_LABEL_CLAMP = 8, SH_LABEL_STEP = 40;
        const groups = rackShelves || [];
        // the three shelves that are not a label (one-record labels, self-released, no label) are
        // always on the page, after the list: between them they hold close to half the wall, and
        // behind an "expand" they read as records the lens had lost
        const named = groups.filter(g => !g.special), specials = groups.filter(g => g.special);
        const shown = Math.min(named.length, SH_LABEL_CLAMP + labelsMore);
        const moreBar = named.length > SH_LABEL_CLAMP ? (
          <div key="__more__" className="sh-expand-row">
            {shown < named.length && <button className="sh-expand-btn" data-act="more" onClick={() => setLabelsMore(m => m + SH_LABEL_STEP)}>
              {fmt(Math.min(SH_LABEL_STEP, named.length - shown))} more {labelGrouped ? "companies" : "labels"} ↓</button>}
            {shown < named.length && <button className="sh-expand-btn" data-act="all" onClick={() => setLabelsMore(Infinity)}>all {fmt(named.length)} ↓</button>}
            {shown > SH_LABEL_CLAMP && <button className="sh-expand-btn" data-act="collapse" onClick={() => setLabelsMore(0)}>collapse ↑</button>}
            <span className="r-mono sh-expand-n">{fmt(shown)} of {fmt(named.length)} shown</span>
          </div>
        ) : null;
        // the "more" row sits between the named shelves and the three special ones
        const visible = named.slice(0, shown).concat(moreBar ? [{ __more: true }] : [], specials);
        return (
          <>
            {visible.map((g) => {
              if (g.__more) return moreBar;
              const shelfId = "labels:" + g.key;
              // A conglomerate is splittable when grouping actually merged 2+ imprints
              // (shGroupBy only fills g.sublabels in that case).
              const multi = !!(g.sublabels && g.labelNames.length >= 2);
              const splitOpen = multi && splitGroups.has(g.key);

              // PER-GROUP SPLIT — unravel JUST this conglomerate in place: one shelf per
              // constituent label, nested under a group header (mirrors the .sh-famgroup
              // pattern), while every other group stays merged. Reuses the same ShShelf
              // rendering the global "every label" view uses, fed the per-label album lists
              // that shGroupBy already tracked in g.sublabels.
              if (splitOpen) {
                // constituent labels, most-albums-first (labelNames is already sorted so)
                const rows = g.labelNames.map(lname => [lname, g.sublabels.get(lname)]);
                return (
                  <div key={shelfId} className="sh-famgroup">
                    <div className="sh-shelf-h" style={{ marginBottom: 2 }}>
                      <span className="sh-shelf-name" style={{ "--h": g.hue, fontSize: 17 }}>{g.name}</span>
                      <span className="sh-shelf-n">{fmt(g.albums.length)} records · {fmt(g.labelNames.length)} labels</span>
                      <button className="r-seg-sm sh-groupsplit" onClick={() => toggleSplitGroup(g.key)}>merge ▴</button>
                    </div>
                    {rows.map(([lname, arr], si) => (
                      <div key={g.key + "|" + lname} className="sh-reveal" style={{ animationDelay: (si * 45) + "ms" }}>
                        <ShShelf id={shelfId + "|" + lname} name={lname} hue={g.hue} albums={arr} depth={1}
                          cap={SH_CAP + (caps[shelfId + "|" + lname] || 0)}
                          onMore={() => setCaps(p => ({ ...p, [shelfId + "|" + lname]: (p[shelfId + "|" + lname] || 0) + SH_STEP }))}
                          expanded={expFor(shelfId + "|" + lname)} setExpanded={setExpanded} setReader={setReader} />
                      </div>
                    ))}
                  </div>
                );
              }

              // MERGED (default) — ONE shelf per conglomerate (all imprints racked together),
              // with the top-6-imprints "+N more" line as a subtitle (full list in the tooltip)
              // and, for 2+-imprint groups, an inline split pill that unravels this group only.
              const subtitle = multi ? (() => {
                // constituent labels, most-albums-first; clamp to keep the subtitle to one
                // tidy line even when a conglomerate swallows a dozen imprints.
                const SUB_MAX = 6;
                const shown = g.labelNames.slice(0, SUB_MAX);
                const extra = g.labelNames.length - shown.length;
                const text = shown.join(" · ") + (extra > 0 ? ` +${extra} more` : "");
                return <div className="sh-labelsub" title={g.labelNames.join(" · ")}>{text}</div>;
              })() : null;
              // one shelf — title = conglomerate name, albums = every imprint's albums merged,
              // count = group total (ShShelf derives the header count from albums.length).
              // splittable=multi surfaces the inline "split · N labels" pill in the shelf header.
              const shelf = (
                <ShShelf id={shelfId} name={g.name} hue={g.hue} albums={g.albums}
                  cap={SH_CAP + (caps[shelfId] || 0)}
                  onMore={() => setCaps(p => ({ ...p, [shelfId]: (p[shelfId] || 0) + SH_STEP }))}
                  splittable={multi} splitLabel={`split · ${g.labelNames.length} labels`}
                  splitOn={false} splitPill onSplit={() => toggleSplitGroup(g.key)}
                  expanded={expFor(shelfId)} setExpanded={setExpanded} setReader={setReader} />
              );
              return subtitle
                ? <div key={shelfId} className="sh-labelgroup">{shelf}{subtitle}</div>
                : React.cloneElement(shelf, { key: shelfId });
            })}
          </>
        );
      })()}

      {/* ALL OTHER MODES */}
      {(mode === "wrap" || lens !== "labels") && (mode === "wrap" ? (unData ? unData.shelves : []) : rackShelves || []).map(g => split[g.fam] && mode === "racks" && SPLIT_LABELS[lens]
        ? (
          <div key={g.fam} className="sh-famgroup">
            <div className="sh-shelf-h" style={{ marginBottom: 2 }}>
              <span className="sh-shelf-name" style={{ "--h": g.hue, fontSize: 17 }}>{g.name}</span>
              <span className="sh-shelf-n">{fmt(g.albums.length)} records · {fmt(g.plays)} plays{winNote(g) ? <span className="sh-shelf-w"> · {winNote(g)}</span> : null}</span>
              <button className="sh-split" onClick={() => mergeFam(g.fam)}>merge ▴</button>
            </div>
            {(subCache.get(g.fam) || (subCache.set(g.fam, subRows(g)), subCache.get(g.fam))).map(([sname, arr], si) => (
              <div key={g.fam + sname} className="sh-reveal" style={{ animationDelay: (si * 45) + "ms" }}>
                <ShShelf id={g.fam + ":" + sname} name={sname} hue={g.hue} albums={arr} depth={1}
                  cap={SH_CAP + (caps[g.fam + ":" + sname] || 0)}
                  onMore={() => setCaps(p => ({ ...p, [g.fam + ":" + sname]: (p[g.fam + ":" + sname] || 0) + SH_STEP }))}
                  expanded={expFor(g.fam + ":" + sname)} setExpanded={setExpanded} setReader={setReader} />
              </div>
            ))}
          </div>
        )
        : <div key={mode + lens + g.fam} className={justMerged === g.fam ? "sh-reveal" : undefined}>
            <ShShelf id={mode + lens + g.fam} name={g.name} hue={g.hue} albums={g.albums}
              cap={SH_CAP + (caps[mode + lens + g.fam] || 0)}
              onMore={() => setCaps(p => ({ ...p, [mode + lens + g.fam]: (p[mode + lens + g.fam] || 0) + SH_STEP }))}
              splittable={mode === "racks" && !!SPLIT_LABELS[lens] && g.albums.length > 6 && g.fam !== "Lzz"}
              splitLabel={SPLIT_LABELS[lens]} splitOn={!!split[g.fam]}
              onSplit={() => split[g.fam] ? mergeFam(g.fam) : setSplit(p => ({ ...p, [g.fam]: true }))}
              sealed={mode === "wrap"} note={winNote(g)}
              expanded={expFor(mode + lens + g.fam)} setExpanded={setExpanded} setReader={setReader} />
          </div>)}

      {reader && <ShReader al={reader} onClose={() => setReader(null)} go={go}
        label={mode === "racks" && lens === "labels" && rackShelves && rackShelves.labelOf ? rackShelves.labelOf.get(reader.key) : null} />}

      <style>{`
        /* top margin was -6px, pulling the bar up under the line that used to sit above it; with that
           line gone (2026-12-16) the bar sat 2px under the mode buttons on a phone */
        .sh-lensbar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin: 4px 0 20px; }
        .sh-lens { padding: 5px 12px; border-radius: 999px; border: 1px solid var(--rule); background: none;
          color: var(--ink-faint); cursor: pointer; font-family: var(--mono); font-size: 9px;
          letter-spacing: .1em; text-transform: uppercase; transition: color .15s, border-color .15s; }
        .sh-lens:hover { color: var(--ink); }
        .sh-lens[data-on="true"] { color: var(--accent); border-color: var(--accent-dim); }
        /* the global grouped-versus-split toggle. Grouped with its own "group" caption and
           given breathing room so it reads as a distinct control rather than another lens
           pill; on a narrow lens bar it wraps as one unit onto its own line (~344px). */
        .sh-labelseg-wrap { display: inline-flex; align-items: center; gap: 6px; margin-left: 8px; flex: none; }
        .sh-labelseg-cap { font-size: 9px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-faint); }
        /* period picker for the genre shelves — a select rather than chips because the year list
           runs to seventeen entries and would swamp the lens row.
           NO BACKTICKS in here — this whole block is a template literal.
           The OPEN list is drawn by the OS, not by this page. A transparent background left the
           expanded options illegible (Fuad 2026-08-19) because the native popup inherits the
           CONTROL's colours rather than the page's dark surface — transparent resolves against a
           system-white menu, so dark text landed on dark. The control now carries real values and
           the options get their own literal ones: the popup sits outside this stylesheet's cascade
           in several browsers, so a var() there cannot be relied on. */
        /* The lede sat too far under "The record shop." (Fuad 2026-08-20). The gap was the
           shared .r-viewhead bottom margin — pad*1.35, ~46px — barely dented by the old
           marginTop:-8 on the paragraph. Halving it here rather than pulling the paragraph
           up with a bigger negative keeps it proportional under every density setting. */
        .sh-head { margin-bottom: calc(var(--pad) * 0.65); }
        .sh-gwin { font-family: var(--mono); font-size: 10px; letter-spacing: .04em; padding: 5px 24px 5px 10px;
          border-radius: 999px; border: 1px solid var(--rule); background-color: var(--bg-3); color: var(--ink);
          cursor: pointer; appearance: none; -webkit-appearance: none;
          background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
          background-position: right 11px center, right 7px center; background-size: 4px 4px, 4px 4px; background-repeat: no-repeat; }
        .sh-gwin:hover { border-color: var(--ink-faint); }
        .sh-gwin:focus-visible { outline: 2px solid var(--accent-dim); outline-offset: 1px; }
        .sh-gwin option { background-color: #1b1824; color: #f1eef6; }
        .sh-labelseg { flex: none; }
        @media (max-width: 560px) {
          /* claim a full row so the toggle never gets buried mid-line among the lens pills */
          .sh-labelseg-wrap { margin-left: 0; flex-basis: 100%; margin-top: 2px; }
        }
        .sh-labelsub { font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em;
          color: var(--ink-faint); margin: -2px 0 10px; line-height: 1.5; }
        /* grouped-labels: one merged shelf per conglomerate; the imprint list rides just under
           the shelf header as a caption (the shelf owns its own header/row/progress). */
        .sh-labelgroup { margin-bottom: 26px; }
        .sh-labelgroup .sh-shelf { margin-bottom: 0; }
        .sh-labelgroup .sh-labelsub { margin: 6px 0 0; }
        .sh-shelf { margin-bottom: 26px; content-visibility: auto; contain-intrinsic-size: auto 190px; }
        .sh-shelf[data-depth="1"] { margin: 0 0 16px 14px; }
        .sh-famgroup { margin-bottom: 30px; }
        .sh-shelf-h { display: flex; align-items: baseline; gap: 12px; margin-bottom: 8px; flex-wrap: wrap; }
        .sh-shelf-name { font-family: var(--serif); font-style: italic; font-size: 20px;
          color: oklch(0.82 0.12 var(--h)); }
        .sh-shelf-n { font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        .sh-split { margin-left: auto; background: none; border: none; color: var(--ink-faint); cursor: pointer;
          font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase; }
        .sh-split:hover { color: var(--accent); }
        /* per-group inline split — a small pill in the conglomerate header (matches the
           r-seg-sm control register). Sits self-aligned so it hugs the header baseline row. */
        .sh-groupsplit { margin-left: auto; align-self: center; border: 1px solid var(--rule-2); border-radius: 999px;
          background: rgba(255,255,255,.02); color: var(--ink-soft); cursor: pointer;
          font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
          padding: 4px 9px; white-space: nowrap; transition: color .15s, border-color .15s; }
        .sh-groupsplit:hover { color: var(--accent); border-color: var(--accent-dim); }
        /* row + arrows sit side by side; the arrows own a gutter and never cover the albums */
        .sh-rowwrap { display: flex; align-items: stretch; border-bottom: 3px solid var(--rule-2); }
        .sh-row { flex: 1; min-width: 0; display: flex; align-items: flex-end; gap: 2px; overflow-x: auto; padding: 6px 2px 0;
          -webkit-overflow-scrolling: touch; scrollbar-width: none; cursor: grab; user-select: none; }
        .sh-row::-webkit-scrollbar { display: none; }
        /* a run of 30 spines the browser may skip while it is scrolled out of the row (see ShShelf).
           Laid out exactly as the row lays its children out, so the wall looks the same; the clip
           margin keeps a spine's glow from being cut at its chunk's edge. */
        .sh-chunk { flex: none; display: flex; align-items: flex-end; gap: 2px; content-visibility: auto;
          contain-intrinsic-height: 128px; overflow-clip-margin: 16px; }
        .sh-row:active, .sh-row.dragging { cursor: grabbing; }
        .sh-cover { -webkit-user-drag: none; user-drag: none; }
        /* Culture-style arrows — BESIDE the row in their own 24px gutter (reserved even when hidden,
           so nothing shifts and the edge albums are never obscured); fade in on hover */
        .sh-arrow { flex: none; width: 24px; align-self: stretch; border: none; background: none; cursor: pointer;
          display: flex; align-items: center; justify-content: center; font-size: 22px; line-height: 1;
          color: var(--ink-faint); opacity: 0; transition: opacity .15s; padding: 0 0 3px; }
        .sh-rowwrap:hover .sh-arrow { opacity: .7; }
        .sh-arrow:hover { opacity: 1; color: var(--accent); }
        @media (hover: none) { .sh-arrow { display: none; } }
        .sh-prog { display: flex; align-items: center; gap: 8px; margin-top: 5px; }
        /* the track is a scrubber: 12px hit area (via padding) around a 2px visual line.
           2026-09-22 (audit B5): the ground used to be --bg-3, which at 2px on a --bg page is
           not a line you can see. The thumb therefore read as a decorative tick with no extent
           behind it, which is why the audit recorded the shelf as having no position indicator
           at all: the POSITION was drawn, the WHOLE it sits in was not. --rule is visible but
           stays a step under the 3px --rule-2 shelf board above it, so the two never read as a
           doubled rule.
           box-sizing is the reason it was never drawn: the global reset makes every box
           border-box, so a 2px height under 12px of hit-area padding resolved to a ZERO-height
           content box, and background-clip: content-box then had nothing to paint. The ground
           has been authored and invisible for as long as the control has existed. content-box
           here restores it; the padding is trimmed by 1px a side so the control keeps exactly
           the 12px it occupies today and desktop does not shift.
           touch-action is pan-y, not none: a finger that lands on the track must still be able
           to scroll the page vertically. The horizontal axis is left to the page so the scrub
           gesture keeps getting pointermove (see onProgDown). */
        .sh-prog-track { flex: 1; box-sizing: content-box; height: 2px; background: var(--rule); border-radius: 2px; position: relative;
          padding: 5px 0; background-clip: content-box; cursor: pointer; touch-action: pan-y; }
        .sh-prog-track i { display: block; height: 2px; width: 0; background: oklch(0.55 0.11 var(--h, 260) / .8); border-radius: 2px; }
        .sh-prog-track:hover i { background: oklch(0.65 0.13 var(--h, 260)); }
        .sh-prog-track:active i { background: oklch(0.72 0.145 var(--h, 260)); }
        .sh-prog > span { font-size: 8.5px; color: var(--ink-faint); width: 30px; text-align: right; }
        .sh-reveal { animation: shReveal .32s cubic-bezier(.25,.8,.35,1) both; }
        @keyframes shReveal { from { opacity: 0; transform: translateY(-10px); } }
        /* spine = ONE flat tone of the artist's genre hue, tuned DEEPER + RICHER to sit in the
           site's palette (the earlier lighter mix read pastel/detached — Fuad). */
        .sh-spine { flex: none; width: 18px; height: 128px; border-radius: 2px 2px 0 0; cursor: pointer;
          position: relative; overflow: hidden;
          background: oklch(0.31 0.075 var(--h));
          box-shadow: inset -2px 0 3px rgba(0,0,0,.4);
          transition: width .22s cubic-bezier(.3,.8,.3,1), box-shadow .22s; }
        .sh-spine[data-worn="1"] { background: oklch(0.35 0.095 var(--h)); }
        .sh-spine[data-worn="2"] { background: oklch(0.4 0.115 var(--h)); }
        .sh-spine[data-worn="3"] { background: oklch(0.46 0.135 var(--h));
          box-shadow: inset -2px 0 3px rgba(0,0,0,.4), 0 -2px 12px oklch(0.6 0.14 var(--h) / .45); }
        .sh-spine:hover { box-shadow: inset -2px 0 3px rgba(0,0,0,.35), 0 -3px 14px oklch(0.6 0.14 var(--h) / .35); }
        .sh-spine.on { width: 128px; }
        .sh-label { position: absolute; inset: 8px 0 6px; writing-mode: vertical-rl; font-family: var(--sans, Inter, sans-serif);
          font-size: 9px; font-weight: 500; letter-spacing: .02em; color: rgba(255,255,255,.72); white-space: nowrap;
          overflow: hidden; text-overflow: ellipsis; text-align: left; pointer-events: none; }
        .sh-spine[data-worn="3"] .sh-label { color: rgba(255,255,255,.9); }
        /* shrinkwrap gloss — a diagonal sheen on never-played records */
        .sh-spine[data-wrap="1"]::after { content: ""; position: absolute; inset: 0; pointer-events: none;
          background: linear-gradient(115deg, transparent 32%, rgba(255,255,255,.16) 46%, transparent 58%); }
        .sh-cover { width: 128px; height: 128px; object-fit: cover; display: block; }
        .sh-more { flex: none; width: 44px; height: 128px; border: 1px dashed var(--rule-2); border-bottom: none;
          border-radius: 2px 2px 0 0; background: none; color: var(--ink-faint); cursor: pointer;
          font-family: var(--mono); font-size: 8.5px; letter-spacing: .06em; text-transform: uppercase; line-height: 1.7; }
        .sh-more:hover { color: var(--accent); border-color: var(--accent-dim); }
        .sh-dig { padding: 8px 16px; border-radius: 999px; border: 1px solid var(--rule-2); background: none;
          color: var(--ink-soft); cursor: pointer; font-family: var(--mono); font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
        .sh-dig:hover { color: var(--accent); border-color: var(--accent-dim); }
        .sh-expand-btn { padding: 8px 20px; border-radius: 999px; border: 1px solid var(--rule-2); background: none;
          color: var(--ink-faint); cursor: pointer; font-family: var(--mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase;
          transition: color .15s, border-color .15s; }
        .sh-expand-btn:hover { color: var(--accent); border-color: var(--accent-dim); }
        .sh-expand-row { display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; margin: 8px 0 28px; }
        .sh-expand-n { font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        /* the figure a shelf was ordered by, when it is not the one beside it */
        .sh-shelf-w { color: var(--ink-soft); }

        /* Reader — bottom sheet */
        .sh-veil { position: fixed; inset: 0; background: rgba(5,4,8,.6); backdrop-filter: blur(3px); z-index: 80;
          display: flex; align-items: flex-end; justify-content: center; animation: shIn .18s ease-out; }
        @keyframes shIn { from { opacity: 0; } }
        .sh-reader { position: relative; width: min(680px, 100%); background: var(--panel);
          border: 1px solid var(--rule-2); border-bottom: none; border-radius: 14px 14px 0 0;
          padding: 22px 24px calc(22px + env(safe-area-inset-bottom, 0px)); display: flex; gap: 22px; align-items: center;
          animation: shUp .24s cubic-bezier(.2,.8,.3,1); }
        @keyframes shUp { from { transform: translateY(40px); opacity: 0; } }
        .sh-sleeve { position: relative; flex: none; width: 168px; height: 168px; z-index: 0; }
        .sh-reader-body { position: relative; z-index: 1; }
        .sh-x { z-index: 2; }
        .sh-vinyl { position: absolute; top: 6px; left: 26px; width: 156px; height: 156px; border-radius: 50%;
          background: repeating-radial-gradient(circle, #0c0b0e 0 2px, #17161b 2px 4px);
          box-shadow: 0 0 0 1px #000; transition: transform .5s ease, left .4s ease; }
        .sh-vinyl::after { content: ""; position: absolute; inset: 38%; border-radius: 50%;
          background: oklch(0.55 0.13 330); }
        .sh-reader [data-spin] { }
        .sh-sleeve[data-spin="true"] .sh-vinyl { left: 74px; animation: shSpinV 1.8s linear infinite; }
        @keyframes shSpinV { to { transform: rotate(360deg); } }
        .sh-reader-cover { position: relative; width: 168px; height: 168px; object-fit: cover; border-radius: 4px;
          box-shadow: 4px 0 18px rgba(0,0,0,.5); }
        .sh-reader-body { min-width: 0; flex: 1; }
        .sh-reader-title { font-family: var(--serif); font-style: italic; font-size: 24px; line-height: 1.15; margin: 4px 0 2px; }
        .sh-sleeve-link { cursor: pointer; }
        .sh-sleeve-link .sh-reader-cover { transition: box-shadow .18s; }
        .sh-sleeve-link:hover .sh-reader-cover { box-shadow: 4px 0 24px rgba(0,0,0,.6); }
        .sh-reader-title-link { cursor: pointer; transition: color .15s; }
        .sh-reader-title-link:hover { color: var(--accent); }
        .sh-title-arrow { color: var(--ink-faint); font-size: .72em; vertical-align: middle; }
        .sh-reader-title-link:hover .sh-title-arrow { color: var(--accent); }
        .sh-reader-artist { color: var(--ink-soft); cursor: pointer; font-size: 14px; margin-bottom: 10px; }
        .sh-reader-artist:hover { color: var(--accent); }
        .sh-reader-stats { display: flex; gap: 14px; flex-wrap: wrap; font-family: var(--mono); font-size: 10px;
          letter-spacing: .06em; text-transform: uppercase; color: var(--ink-faint); margin-bottom: 14px; }
        .sh-reader-stats b { color: var(--ink); font-size: 12px; }
        /* ONE row, always — even mid-playback. nowrap + shrinkable pills; labels are
           equal width ("▶ needle drop" ⇄ "❚❚ lift needle") so nothing ever rewraps. */
        .sh-reader-actions { display: flex; gap: 8px; flex-wrap: nowrap; align-items: center; min-width: 0; }
        .sh-reader-actions > * { flex: 0 1 auto; min-width: 0; white-space: nowrap; }
        .sh-needle { padding: 7px 12px; border-radius: 999px; cursor: pointer; font-family: var(--mono);
          font-size: 10px; letter-spacing: .1em; text-transform: uppercase; text-align: center;
          border: 1px solid var(--rule-2); background: none; color: var(--ink-soft); }
        @media (max-width: 520px) {
          .sh-reader-actions { gap: 5px; }
          .sh-reader-actions .sh-needle, .sh-reader-actions .sh-open, .sh-reader-actions .r-extlink { padding: 6px 8px; font-size: 9px; letter-spacing: .06em; }
        }
        /* the four buttons were 2px too wide for a 344px sheet and further over on anything
           narrower; the row is one line by rule, so the buttons give, not the row (2026-12-16) */
        @media (max-width: 360px) {
          .sh-reader-actions { gap: 4px; }
          .sh-reader-actions .sh-needle, .sh-reader-actions .sh-open, .sh-reader-actions .r-extlink { padding: 6px 6px; letter-spacing: .02em; }
        }
        .sh-needle[data-on="true"] { color: oklch(0.82 0.12 var(--h)); border-color: oklch(0.6 0.14 var(--h) / .7);
          background: oklch(0.6 0.14 var(--h) / .13); }
        .sh-open { padding: 7px 14px; border-radius: 999px; cursor: pointer; font-family: var(--mono);
          font-size: 10px; letter-spacing: .1em; text-transform: uppercase; border: 1px solid var(--rule-2);
          background: none; color: var(--ink-soft); }
        .sh-open:hover { color: var(--ink); }
        .sh-x { position: absolute; top: 10px; right: 12px; background: none; border: none; color: var(--ink-faint);
          cursor: pointer; font-size: 14px; }
        @media (max-width: 620px) {
          /* Shelve-by becomes a rail (Fuad 2026-08-21) — same treatment as Explore's chip rows.
             The whole bar scrolls rather than just the buttons: the label is the first item, so
             it is what you see at rest and it scrolls away only once you start browsing. */
          .sh-lensbar {
            flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; min-width: 0;
            scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-bottom: 4px;
            -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
                    mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
          }
          .sh-lensbar::-webkit-scrollbar { display: none; }
          .sh-lensbar > * { flex: none; }
          .sh-dig-lbl { display: none; }
          .sh-dig { padding: 8px 13px; }
          .sh-reader { flex-direction: column; align-items: flex-start; gap: 14px; }
          /* In a column the text block was as wide as its longest line, not as wide as the sheet:
             at 344px it ran 33px past the edge and the last button was cut off (2026-12-16).
             Stretched, it is the sheet's width and its lines wrap inside it. */
          .sh-reader-body { align-self: stretch; }
          .sh-sleeve { width: 132px; height: 132px; }
          .sh-reader-cover { width: 132px; height: 132px; }
          .sh-vinyl { width: 122px; height: 122px; left: 20px; }
          .sh-sleeve[data-spin="true"] .sh-vinyl { left: 54px; }
          .sh-spine { height: 108px; }
          .sh-chunk { contain-intrinsic-height: 108px; }
          .sh-spine.on { width: 108px; }
          .sh-cover { width: 108px; height: 108px; }
          .sh-more { height: 108px; }
          /* 2026-09-22 (audit B5) — at 360 a genre shelf is a ~10,850px scroller with the hover
             arrows suppressed, so this line is the only map of it AND the only way to cross it
             in one gesture. Finger-scale: a 3px stroke instead of a hairline and a 26px hit
             band around it (padding, not height, so the line itself stays thin). */
          .sh-prog { gap: 10px; margin-top: 3px; }
          .sh-prog-track { height: 3px; padding: 10px 0; }
          .sh-prog-track i { height: 3px; }
        }
      `}</style>
    </div>
  );
}

Object.assign(window, { ShelvesView });
