// rotation-media.jsx — Album + Track pages and the shared audio widgets (radar, sparkline,
// quadrant, preview button, blurb switcher). Split from rotation-views2.jsx (2026-08-26, audit A5).

function yearSeries(tail, total) {
  if (tail == null || tail === 0) return [];
  if (typeof tail === "number") return [{ y: tail, p: total }];
  const out = []; for (let i = 0; i < tail.length; i += 2) out.push({ y: tail[i], p: tail[i + 1] });
  return out.sort((a, b) => a.y - b.y);
}
// share of your play-weighted library at or below `value` on an axis (0..100) → percent, via R.AUDIO_DIST.
function tastePctl(axis, value) {
  const D = window.ROTATION && window.ROTATION.AUDIO_DIST; if (!D) return null;
  const ai = D.axes.indexOf(axis); if (ai < 0 || value == null) return null;
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return D.cdf[ai][v] / 10;   // permille → percent
}
// mid-rank variant for tie-heavy axes: uses the midpoint of the CDF step so a track
// with value=8 on an axis where 90% sit at 0 doesn't rank above ~90% of the library.
// Guards v=0 by treating the lower bound as 0 (no entries below 0).
function tastePctlMid(axis, value) {
  const D = window.ROTATION && window.ROTATION.AUDIO_DIST; if (!D) return null;
  const ai = D.axes.indexOf(axis); if (ai < 0 || value == null) return null;
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const lo = v > 0 ? D.cdf[ai][v - 1] : 0;
  return (lo + D.cdf[ai][v]) / 2 / 10;   // midrank → percent; ties split evenly
}
// direction-aware "sits" phrase: a BELOW-median percentile reads as the low adjective, not
// "more <hi> than 10%" (which misleads — 10% means it's low). → { word, pct } for "More {word} than {pct}%".
function sitsWord(p, hi, lo) {
  if (p == null) return null;
  return p >= 50 ? { word: hi, pct: Math.round(p) } : { word: lo, pct: Math.round(100 - p) };
}
// play-weighted mean of an audio axis across your whole library (0..100), derived from R.AUDIO_DIST's CDF.
function libMean(axis) {
  const D = window.ROTATION && window.ROTATION.AUDIO_DIST; if (!D) return null;
  const ai = D.axes.indexOf(axis); if (ai < 0) return null;
  const c = D.cdf[ai]; let m = 0, prev = 0;
  for (let v = 0; v <= 100; v++) { m += v * (c[v] - prev) / 1000; prev = c[v]; }
  return m;
}
// radar / spider chart for N audio axes (each {label, value 0..100}). `avg` (same order/length) draws a
// dashed reference shape — your library average — so the solid shape's deviation reads at a glance.
function AudioRadar({ axes, hue, size = 188, avg = null }) {
  const n = axes.length, cx = size / 2, cy = size / 2, R = size / 2 - 30;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const poly = (r, sc) => axes.map((_, i) => pt(i, typeof r === "function" ? r(i) : r * sc).join(",")).join(" ");
  const col = `oklch(0.64 0.16 ${hue})`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ width: "100%", maxWidth: size, height: "auto", display: "block" }}>
      {[0.25, 0.5, 0.75, 1].map(f => <polygon key={f} points={poly(R * f, 1)} fill="none" stroke="var(--rule)" strokeWidth="1" />)}
      {axes.map((_, i) => { const [x, y] = pt(i, R); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--rule)" strokeWidth="1" />; })}
      {avg && <polygon points={poly(i => R * Math.max(0, Math.min(100, avg[i] || 0)) / 100, 1)} fill="none" stroke="var(--ink-faint)" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.85" />}
      <polygon points={poly(i => R * Math.max(0, Math.min(100, axes[i].value)) / 100, 1)} fill={col} fillOpacity="0.22" stroke={col} strokeWidth="1.7" />
      {axes.map((ax, i) => { const [x, y] = pt(i, R + 15); return (
        <text key={i} x={x} y={y} textAnchor={Math.abs(x - cx) < 6 ? "middle" : x > cx ? "start" : "end"}
          dominantBaseline="middle" fontFamily="var(--mono)" fontSize="8.5" fill="var(--ink-faint)">{ax.label}</text>); })}
      {axes.map((ax, i) => { const [x, y] = pt(i, R * Math.max(2, Math.min(100, ax.value)) / 100); return <circle key={i} cx={x} cy={y} r="2.1" fill={col} />; })}
    </svg>
  );
}
// library average in the radar's axis order: Energy, Tempo, Dance, Positive(valence), Acoustic, Instr.
function radarLibAvg() { return ["energy", "tempo", "dance", "valence", "acoustic", "instr"].map(a => libMean(a)); }
// tiny per-year play sparkline (bars).
function Sparkline({ series, hue, height = 34 }) {
  if (!series.length) return null;
  const max = Math.max(...series.map(s => s.p), 1);
  const y0 = series[0].y, y1 = series[series.length - 1].y, span = Math.max(1, y1 - y0);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height, marginTop: 2 }} title={`${y0}–${y1}`}>
      {series.map(s => (
        <div key={s.y} title={`${s.y}: ${fmt(s.p)}`} style={{ flex: 1, minWidth: 3,
          height: Math.max(2, s.p / max * height), background: `oklch(0.62 0.14 ${hue})`, borderRadius: "2px 2px 0 0", opacity: 0.55 + 0.45 * (s.p / max) }} />
      ))}
    </div>
  );
}
// tiny valence×energy quadrant with a single dot (where this track/album sits).
function MiniQuadrant({ valence, energy, hue, size = 96 }) {
  const p = 8, x = p + (valence / 100) * (size - 2 * p), y = p + (1 - energy / 100) * (size - 2 * p);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ width: size, height: size, display: "block" }}>
      <rect x="1" y="1" width={size - 2} height={size - 2} rx="5" fill="var(--bg-3)" stroke="var(--rule)" />
      <line x1={size / 2} y1={p} x2={size / 2} y2={size - p} stroke="var(--rule)" strokeWidth="1" />
      <line x1={p} y1={size / 2} x2={size - p} y2={size / 2} stroke="var(--rule)" strokeWidth="1" />
      <circle cx={x} cy={y} r="4.5" fill={`oklch(0.66 0.17 ${hue})`} stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}
const PITCH = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const keyName = (k, m) => (k == null || k < 0) ? "" : PITCH[k] + (m === 0 ? " min" : m === 1 ? " maj" : "");
// A single moving value→colour ramp shared by BOTH mood bars, so divergence reads as colour
// contrast at a glance: a low value sits deep cool violet (hue ~290), a high value warms to gold
// (hue ~85). Lightness/chroma stay moderate (0.62/0.13) to keep it in the app's muted voice.
// Hoisted to module scope 2026-09-01 so the album Sounds/Reads pair uses the same ramp as the song
// page — two ramps would make the same number read as two different colours between the views.
const moodColor = (v) => `oklch(0.62 0.13 ${290 - Math.max(0, Math.min(100, v)) / 100 * 205})`;
// Register vocabulary for calibrated/cathartic rows (GENIUS_MOOD[4] = index). ORDER IS THE EMIT'S —
// .sptmp/nrc-audit/emit_v5.js — do not reorder. Null for legacy 4-element rows. Per-register hue is
// for the bolded tone WORD, not the bars: neutral is chroma 0 (grey), anguished deep violet, joyful
// gold.
//
// NAMED _MED_* ON PURPOSE. These files are plain <script type="text/babel"> and share ONE top-level
// scope, so a bare `const REG_VOCAB` here collides with the identical declaration in
// rotation-explore.jsx (~L220) — media loads first, explore's redeclaration then throws
// "already declared" and the whole Explore page dies. That is exactly what happened on 2026-09-01
// when these were hoisted out of the component under their plain names. The comment in
// rotation-explore.jsx claiming each file's top-level consts are scoped separately is wrong; they
// are not. Prefixed here so both copies can coexist until one canonical home is agreed.
const _MED_REG_VOCAB = ['anguished', 'bittersweet', 'bleak', 'tender', 'angry', 'defiant', 'joyful', 'neutral', 'bitter'];
const _MED_REG_HUES = { anguished: 290, bleak: 250, bitter: 110, angry: 25, bittersweet: 320, tender: 350, neutral: 0, defiant: 45, joyful: 85 };

// Drag-to-scroll for the chip rails (Fuad 2026-09-01). Returns props to spread onto the scroller.
// Pointer events + setPointerCapture, so the drag survives leaving the element — the same idiom the
// world map's pan uses. The 4px threshold is what keeps CLICKING a chip working: below it nothing
// is suppressed, above it we mark the element dragging and swallow the click that the browser fires
// on release, so a drag that happens to end over a chip does not also navigate.
function useDragScroll() {
  const ref = React.useRef(null);
  const st = React.useRef({ down: false, x: 0, left: 0, moved: false });
  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    const el = ref.current; if (!el) return;
    st.current = { down: true, x: e.clientX, left: el.scrollLeft, moved: false };
  };
  const onPointerMove = (e) => {
    const el = ref.current, s = st.current;
    if (!el || !s.down) return;
    const dx = e.clientX - s.x;
    if (!s.moved && Math.abs(dx) > 4) {
      s.moved = true; el.setAttribute("data-drag", "");
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
    }
    if (s.moved) { el.scrollLeft = s.left - dx; e.preventDefault(); }
  };
  const end = () => {
    const el = ref.current;
    if (el) el.removeAttribute("data-drag");
    st.current.down = false;
    // leave `moved` set until the click handler below has had its chance to swallow it
  };
  const onClickCapture = (e) => {
    if (st.current.moved) { e.stopPropagation(); e.preventDefault(); st.current.moved = false; }
  };
  return { ref, onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture };
}
// TRACKDATA[7] and album DNA[5] hold RAW BPM as of 2026-09-01 (they were a lossy (bpm-50)/140
// remap that clipped everything at/above 190). Radar and percentile axes still want 0..100, so
// derive it from R.BPM_RANGE — the corpus's own measured min/max, recomputed each build — rather
// than a hand-picked range. Nothing can clip, because the range IS the data's extent.
const bpmAxis = (bpm) => {
  const r = (typeof R !== "undefined" && R.BPM_RANGE) || [40, 220];
  if (!(bpm > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((bpm - r[0]) / (r[1] - r[0]) * 100)));
};

// AlbumView — your history with one album: the tracks you've played from it (with per-song plays),
// when you played it, and the artist's genre/mood (joined from the inline universe). The album's
// identity is "artistSlug~titleSlug"; data comes from the lazy media-index, loaded on demand.

// AlbumTracksPlayed — the INNER body of the old "Tracks you've played" module (meta line, absorbed-
// edition chip, tracklist with the per-edition sub-sections). No card wrapper: it is now folded into
// "The record, as released" behind an expandable handle (Fuad 2026-07-17), and only used standalone as
// a fallback for albums with no MB spine. All page-derived values arrive as props so it stays pure.
function AlbumTracksPlayed({ data, extras, standout, maxT, hue, R, go, baseTracks, bonusSections }) {
  const row = (t, i, nStr) => (
    <div key={t.title + i} className="r-track-row" onClick={() => go("track", R.slug(data.artist) + "~" + R.slug(t.title))} title={`${t.title} →${t.e != null ? ` · energy ${t.e} · positivity ${t.v}` : ""}`} style={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr) 72px 46px", gap: 10, alignItems: "center", padding: "4px 4px", cursor: "pointer", borderRadius: 4 }}>
      <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{nStr != null ? nStr : (t.no ? String(t.no).padStart(2, "0") : String(i + 1).padStart(2, "0"))}</span>
      {/* one line with an ellipsis, not a two-line clamp — the released spine above wraps nothing,
          and a row that can silently become two was most of why this list read looser than it. */}
      <div style={{ fontSize: 13, lineHeight: 1.25, minWidth: 0, display: "flex", alignItems: "center", overflow: "hidden", whiteSpace: "nowrap" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
        {t.title}</span>{standout && t === standout ? <span title="your most-played from this album" style={{ color: "var(--accent)", marginLeft: 5, flex: "none" }}>★</span> : null}
        {" "}<LikedMark on={likedKey(R.slug(data.artist) + "~" + R.slug(t.title))} />
        {" "}<EngBar eng={engOf(R.slug(data.artist) + "~" + R.slug(t.title))} />
        {" "}<LiveMark on={seenLiveKey(R.slug(data.artist) + "~" + R.slug(t.title))} /></div>
      <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: (t.plays / maxT * 100) + "%", background: `oklch(0.6 0.14 ${hue})` }} /></div>
      <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-soft)", textAlign: "right" }}>{fmt(t.plays)}</span>
    </div>
  );
  const secHead = (name) => (
    <div key={"h~" + name} className="r-mono" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 8.5, color: "var(--ink-faint)", letterSpacing: ".14em", textTransform: "uppercase", margin: "12px 4px 4px" }}>
      <span>{name}</span>
      <span style={{ flex: 1, height: 1, background: "var(--rule)" }} />
    </div>
  );
  return (
    <>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 6, flexWrap: "wrap", gap: 6 }}><span className="lbl"><b>Tracks you've played</b></span>
        <span className="meta">{fmt(data.trackPlays)} plays across {data.tracks.length}</span></div>
      {/* absorbed edition chip — this canonical album merged one or more variant editions */}
      {extras && extras.from && extras.from.length > 0 && (
        <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".06em", textTransform: "uppercase", margin: "0 0 10px" }}>
          also logged as: <span style={{ color: "var(--ink-soft)" }}>{extras.from.join(", ")}</span>
        </div>
      )}
      {/* gap 1, as the released spine uses — 2 read looser across a long tracklist */}
      <div style={{ display: "grid", gap: 1 }}>
        {/* On a genuine double album the base list is CD 1 and needs saying so — otherwise the two
            sections read as "the album" plus an afterthought. Only shown when a split exists. */}
        {bonusSections.some(s => s.keepNo) ? secHead("CD 1") : null}
        {/* base tracklist — numbering as today (real Spotify no, else sequential) */}
        {baseTracks.map((t, i) => row(t, i))}
        {/* one restart-numbered sub-section per edition (disc-like), biggest first, catch-all last.
            A DISC section (keepNo) is the exception: its tracks already carry their true per-disc
            positions, so it keeps them rather than renumbering from 1 — the printed numbers should
            match the sleeve. */}
        {bonusSections.map(sec => (
          <React.Fragment key={"sec~" + sec.name}>
            {secHead(sec.name)}
            {sec.tracks.map((t, i) => row(t, i, sec.keepNo ? null : String(i + 1).padStart(2, "0")))}
          </React.Fragment>
        ))}
      </div>
    </>
  );
}

// AlbumTracksHandle — the expandable "tracks you've played ▾" foot for "The record, as released".
// Styled like the portrait's "the full read ▾" toggle; expanded shows exactly the old module content.
function AlbumTracksHandle(props) {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--rule)" }}>
      <button className="pv-toggle" onClick={() => setOpen(o => !o)} aria-expanded={open}
        style={{ margin: 0 }}>
        {open ? "hide the tracks you've played ▴" : "tracks you've played ▾"}
      </button>
      {/* 0fr -> 1fr animates to the real height, which a max-height guess cannot do here: a
          tracklist runs from three rows to forty. Mounted either way so there is a height to
          animate FROM; visibility trails the collapse so a shut list leaves the tab order. */}
      <div className="alb-trkfold" data-open={open}>
        <div><div style={{ marginTop: 12 }}><AlbumTracksPlayed {...props} /></div></div>
      </div>
    </div>
  );
}

// AlbumWordsBlock — the album "In its own words" row (signature phrases + bright/intense/unresolved
// bars), lifted OUT of PortraitCard (Fuad 2026-07-17) to sit as its own compact block directly under
// "The record, as released". Same content + same ww- styling as before. Presence-gated on the words
// overlay carrying this album id.
function AlbumWordsBlock({ id }) {
  const words = useWordsLayer();
  const w = (words && words.albums && words.albums[id]) || null;
  if (!w) return null;
  return (
    <div className="r-card ww-albumblock" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
      <div className="ww-own-h r-mono">In its own words</div>
      {w.phrases && w.phrases.length > 0 && (
        <div className="ww-chips">
          {w.phrases.map((ph, i) => <span key={i} className="ww-chip">{ph}</span>)}
        </div>
      )}
      <WordsWeatherBars v={w.v} a={w.a} x={w.x} />
      <style>{`
        /* album words block — reuses the ww-track grammar (compact bars + chips). No backticks here. */
        .ww-albumblock .ww-own-h { font-size: 9px; color: var(--ink-faint); letter-spacing: .14em; text-transform: uppercase; margin-bottom: 9px; }
        .ww-albumblock .ww-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
        .ww-albumblock .ww-chip { max-width: 100%; background: var(--bg-3); border: 1px solid var(--rule); border-radius: 999px;
          padding: 4px 11px; font-family: var(--serif); font-size: 12px; font-style: italic; line-height: 1.35;
          color: var(--ink-soft); white-space: normal; }
        .ww-albumblock .ww-bars { display: grid; gap: 7px; }
        .ww-albumblock .ww-axis { display: grid; grid-template-columns: 74px minmax(0,1fr) 30px; gap: 10px; align-items: center; }
        .ww-albumblock .ww-k { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); }
        .ww-albumblock .ww-bar { height: 6px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
        .ww-albumblock .ww-bar i { display: block; height: 100%; border-radius: 4px; }
        .ww-albumblock .ww-v { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); text-align: right; }
      `}</style>
    </div>
  );
}

function AlbumView({ id, go }) {
  const R = window.ROTATION;
  const [ready, setReady] = React.useState(!!window.ROTATION_MEDIA);
  // audit B2 2026-09-22 (4.3 + 4.4): an id-LESS injection with no onerror — AlbumView sat on
  // "loading album…" forever when media-index.js 404'd. ensureShard settles either way and the
  // view falls through to its own "Album not found." state one line below the gate.
  React.useEffect(() => window.ensureShard("media-index.js", "ROTATION_MEDIA", () => setReady(true)), []);
  // 30-second "needle drop" previews (same as Shelves) — load the hash index on demand
  const [, setPrevReady] = React.useState(!!window.ROTATION_PREVIEWS);
  React.useEffect(() => window.ensureShard("track-previews.js", "ROTATION_PREVIEWS", () => setPrevReady(true)), []);   // audit B2 2026-09-22
  // album "what it's about" blurb (Wikipedia themes section) — lazy + optional (404s harmlessly
  // if the build has no album-about layer yet)
  const [, setAaReady] = React.useState(!!window.ROTATION_ALBUM_ABOUT);
  React.useEffect(() => window.ensureShard("album-about-lazy.js", "ROTATION_ALBUM_ABOUT", () => setAaReady(true)), []);   // audit B2 2026-09-22
  // per-track themes for the "mostly about…" roll-up — tiny extra render when it arrives
  const [themesReady, setThemesReady] = React.useState(!!window.ROTATION_TRACKTHEMES);
  // audit B2 2026-09-22: this site had no id and TrackView's twin used "rotation-tthemes-js" —
  // a mismatched pair, so an album→track hop could fetch the same file twice. One tag now.
  React.useEffect(() => window.ensureShard("genius-themes-lazy.js", "ROTATION_TRACKTHEMES", () => setThemesReady(true)), []);
  // FABLE themes for the roll-up (preferred over the lexicon TRACKTHEMES). They ride in the gist
  // shard (about/g-NN.js), keyed artistSlug~trackSlug, first = primary — same source TrackView uses.
  // One album's tracks all share the artist's bucket, so a single loadAbout covers the whole record;
  // the callback flips gistReady and re-renders (mirrors the themesReady pattern, no flicker beyond
  // the same old-source→upgrade one).
  const [gistReady, setGistReady] = React.useState(false);
  React.useEffect(() => {
    if (!R || !R.loadAbout || !id) return;
    R.loadAbout(id, () => setGistReady(true));
  }, [id]);
  // album-level covers rollup (core feature) (MB works) — same file as the track bios, lazy + optional
  const [, setBioReady] = React.useState(!!window.ROTATION_ALBBIO);
  // NB the flag here is ALBBIO but the file defines ROTATION_TRACKBIO too, so the global guard
  // names the file's own primary global — one tag shared with TrackView's bio load (audit B2).
  React.useEffect(() => window.ensureShard("mb-track-bio.js", "ROTATION_ALBBIO", () => setBioReady(true)), []);
  // the album SPINE (core feature) — the canonical MB release as tracklist skeleton (true disc
  // boundaries, official order), with your plays hung off it. Lazy + optional.
  const [, setSpineReady] = React.useState(!!window.ROTATION_ALBSPINE);
  React.useEffect(() => window.ensureShard("mb-album-spine.js", "ROTATION_ALBSPINE", () => setSpineReady(true)), []);   // audit B2 2026-09-22
  // per-album LINEUP — members whose tenure covers the record's year (mb-lineup.js, lazy)
  const [, setMbReady] = React.useState(!!window.ROTATION_MB);
  React.useEffect(() => window.ensureShard("mb-lineup.js", "ROTATION_MB", () => setMbReady(true)), []);   // audit B2 2026-09-22
  // album extras (deluxe/bonus tracks + absorbed-edition names) — lazy + optional (404 = feature off).
  // shared script tag so every AlbumView reuses one load; graceful onerror keeps the page working.
  const [, setExReady] = React.useState(!!window.ROTATION_ALBUM_EXTRAS);
  // this site was already load-and-error symmetric — ensureShard is the same contract, shared
  // (audit B2 2026-09-22). 404 = feature off, page keeps working.
  React.useEffect(() => window.ensureShard("album-extras.js", "ROTATION_ALBUM_EXTRAS", () => setExReady(true)), []);
  const hueOf = (s) => { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };

  const data = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !id) return null;
    const sep = id.indexOf("~"); const aSlug = id.slice(0, sep), tSlug = id.slice(sep + 1);
    let bestIdx = -1, bestPlays = -1;
    for (let i = 0; i < M.albums.length; i++) { const al = M.albums[i]; if (al[2] > bestPlays && R.slug(M.artists[al[1]]) === aSlug && R.slug(al[0]) === tSlug) { bestIdx = i; bestPlays = al[2]; } }
    if (bestIdx < 0) return null;
    const al = M.albums[bestIdx], artist = M.artists[al[1]];
    const tracks = [];
    // discs = { albumIdx: { trackSlug: discNo } }, emitted only for real doubles (build-data's
    // 3-tracks-per-disc gate). Absent → every track is disc 1 and the page renders as it always has.
    const discMap = (M.discs && M.discs[bestIdx]) || null;
    for (const t of M.tracks) if (t[3] === bestIdx) tracks.push({ title: t[0], plays: t[2], no: t[5] || 0, e: t[6] != null ? t[6] : null, v: t[7] != null ? t[7] : null, bonus: t[8] === 1, disc: (discMap && discMap[R.slug(t[0])]) || 1 });
    const hasNos = tracks.some(t => t.no);
    // Sort by DISC first when we have one. Without it the two discs' positions interleave (two 01s,
    // two 02s…), which is exactly what the split is here to fix.
    tracks.sort((x, y) => (x.disc - y.disc) || (hasNos ? ((x.no || 999) - (y.no || 999)) || (y.plays - x.plays) : y.plays - x.plays));
    return { title: al[0], artist, plays: al[2], firstY: al[3], lastY: al[4], cover: al[6] || "", meta: al[7] || null,
      tracks, trackPlays: tracks.reduce((s, t) => s + t.plays, 0), dna: al[8] || null, ext: al[10] || null, reads: al[11] || null,
      series: yearSeries(al[5], al[2]), rank: bestIdx + 1, albumCount: M.albums.length };
  }, [ready, id]);

  // Drag-to-scroll rails — one per chip row. THESE MUST STAY ABOVE THE EARLY RETURNS BELOW.
  // They were originally declared down beside the render (~L374), which is after both guards: an
  // album mounting not-ready ran 5 hooks, then ran 9 once the media index landed, and React threw
  // "Rendered more hooks than during the previous render" (minified #310). It surfaced as an
  // intermittent crash when navigating between songs and albums, because that is exactly when the
  // not-ready render happens. Hooks before guards — no exceptions (Fuad reported 2026-09-01).
  const tagDrag = useDragScroll();
  const themeDrag = useDragScroll();

  if (!ready) return <div className="r-view"><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 40 }}>loading album…</div></div>;
  if (!data) return <div className="r-view"><button className="r-back" onClick={() => go("explore")}>← explore</button><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 24 }}>Album not found.</div></div>;

  const artistId = R.idForName(data.artist) || R.slug(data.artist);
  const rec = R.byId[artistId] || (R.expById && R.expById[artistId]);
  const known = !!rec;
  const hue = rec ? rec.hue : hueOf(data.artist);
  const subs = rec && rec.s ? rec.s.map(i => R.SUBS[i] && R.SUBS[i].name).filter(Boolean).slice(0, 6) : [];
  const maxT = Math.max(...data.tracks.map(t => t.plays), 1);
  const standout = data.tracks.reduce((a, b) => b.plays > (a ? a.plays : 0) ? b : a, null);
  const heardYr = data.firstY ? (data.firstY === data.lastY ? `${data.firstY}` : `${data.firstY}–${data.lastY}`) : "";
  const typeName = data.meta ? ({ a: "Album", s: "Single", c: "Compilation" }[data.meta[1]] || "Album") : "Album";
  const relYear = data.meta && data.meta[0] ? data.meta[0] : "";
  const label = data.meta && data.meta[2] ? data.meta[2] : "";
  const dna = data.dna;   // [energy, valence, dance, acoustic, instr, tempo]
  // dna[5] is RAW BPM now — the radar axis needs the 0..100 form, everything else is already 0..100
  const radar = dna ? [{ label: "Energy", value: dna[0] }, { label: "Tempo", value: bpmAxis(dna[5]) }, { label: "Dance", value: dna[2] }, { label: "Positive", value: dna[1] }, { label: "Acoustic", value: dna[3] }, { label: "Instr.", value: dna[4] }] : null;
  const eP = dna ? tastePctl("energy", dna[0]) : null, vP = dna ? tastePctl("valence", dna[1]) : null;
  const bpm = dna ? Math.round(dna[5]) : 0;   // raw BPM — no remap to undo
  // Album stat block — the same row the song page shows, averaged up to the album (Fuad
  // 2026-09-01: "I want the song-level values to also get averaged out at album level").
  // ext = media row [10] = [loud dBx10, live, speech, pop, keyPitch, keyMode], play-weighted in
  // build-data. Key is the play-weighted MODE, not a mean — pitch classes are categorical.
  // followers stays ARTIST-level: it is a property of the act, not of one record, so averaging it
  // across an album would be meaningless. It reads from R.AUDIO like the song page does.
  const ext = data.ext;
  const albSounds = dna ? dna[1] : null;   // play-weighted audio valence — "how it sounds"
  const albReads = data.reads || null;     // [play-weighted NRC lyric valence, N lyric-scored tracks]
  const albArtAF = R.AUDIO && R.AUDIO[artistId];
  const albAttrs = ext ? [
    { k: "tempo", v: bpm || "—", u: bpm ? " bpm" : "" },
    { k: "key", v: keyName(ext[4], ext[5]) || "—", t: "the key most of this album's plays sit in" },
    { k: "loud", v: ext[0] ? (ext[0] / 10).toFixed(1) : "—", u: ext[0] ? " dB" : "" },
    { k: "speech", v: ext[2], u: "%" },
    { k: "live", v: ext[1], u: "%" },
    { k: "pop", v: ext[3], u: "/100" },
    { k: "followers", v: albArtAF ? fmtK(albArtAF[8]) : "—", t: "the artist's Spotify followers" },
  ] : [];
  const avgSec = (R.TOTALS && R.TOTALS.avgTrackSec) || 216;
  const listenedMin = Math.round(avgSec * data.trackPlays / 60);
  const sr = data.series, sFirst = sr[0], sLast = sr[sr.length - 1], sPeak = sr.reduce((a, b) => b.p > (a ? a.p : 0) ? b : a, null);
  // Cap on how many album themes survive the roll-up. Was a hard 2 in BOTH roll-ups below, which
  // was right when this rendered as the prose line "Mostly about X, with Y" — two slots, two
  // themes. Now that it renders as chips in the DNA card the cap was just hiding work: Rust In
  // Peace has 10 themed tracks carrying 8 DISTINCT primary themes and showed two of them
  // (Fuad 2026-09-01).
  //
  // STILL PRIMARY-ONLY, deliberately. Each track contributes only its FIRST theme, because the
  // per-track lists are ranked and counting all three flattens the result — on Rust In Peace the
  // all-themes roll-up runs 17/17/17/16/16/16%, an ordering that carries no information, where
  // primary-only separates cleanly at 17/16/15/11/10%. So the album answers "what are these songs
  // mostly about", not "every subject the record brushes".
  const ALB_THEME_CAP = 5;
  // album theme roll-up: play-weighted primary themes across this album's tracks (≥2 themed).
  // PREFER the fable reads (R.aboutGist(key).themes — reasoned, first = primary) over the stale
  // lexicon source (ROTATION_TRACKTHEMES). Both are computed the same way; fable wins only when its
  // themed-track count is ≥2 AND ≥ half the lexicon's themed count for THIS album (so 2/14 fabled
  // tracks can't claim "mostly about…" over a 12-track lexicon coverage). gistReady/themesReady are
  // referenced so the memo recomputes when either lazy source lands.
  void gistReady; void themesReady;
  // fable roll-up (from the gist shard) → { list:[{theme,share}], themed }
  const albThemesFable = (() => {
    if (!R || !R.aboutGist) return { list: null, themed: 0 };
    const acc = new Map(); let themed = 0, tot = 0;
    for (const t of data.tracks) {
      const g = R.aboutGist(R.slug(data.artist) + "~" + R.slug(t.title));
      const th = g && g.themes;
      if (!th || !th.length) continue;
      themed++; tot += t.plays;
      acc.set(th[0], (acc.get(th[0]) || 0) + t.plays);
    }
    if (themed < 2 || !tot) return { list: null, themed };
    return { list: [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, ALB_THEME_CAP)
      .map(([theme, p]) => ({ theme, share: Math.round(p / tot * 100) })), themed };
  })();
  // lexicon roll-up (ROTATION_TRACKTHEMES) → { list:[{theme,share}], themed }
  const albThemesLex = (() => {
    const TT = window.ROTATION_TRACKTHEMES; if (!TT || !TT._themes) return { list: null, themed: 0 };
    const acc = new Map(); let themed = 0, tot = 0;
    for (const t of data.tracks) {
      const th = TT[R.slug(data.artist) + "~" + R.slug(t.title)];
      if (!th || !th.length) continue;
      themed++; tot += t.plays;
      acc.set(th[0][0], (acc.get(th[0][0]) || 0) + t.plays);
    }
    if (themed < 2 || !tot) return { list: null, themed };
    return { list: [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, ALB_THEME_CAP)
      .map(([i, p]) => ({ theme: TT._themes[i], share: Math.round(p / tot * 100) })), themed };
  })();
  // pick fable when it clears the coverage guard; else fall back to the lexicon unchanged.
  const albThemes = (() => {
    const fable = albThemesFable, lex = albThemesLex;
    if (fable.list && fable.themed >= 2 && fable.themed >= Math.ceil(lex.themed / 2))
      return { list: fable.list, src: "reads" };
    if (lex.list) return { list: lex.list, src: "lyric" };
    return null;
  })();
  // singles→LP absorb: this album row is KEPT + browsable, but if it's an absorbed single, surface
  // one subtle line linking to the LP it lives on. id is artistSlug~albumSlug (same absorb key).
  const livesOn = (() => {
    const lpId = window.ROTATION_absorbAlbum ? window.ROTATION_absorbAlbum(id) : id;
    if (!lpId || lpId === id) return null;
    const M = window.ROTATION_MEDIA, lpSlug = lpId.slice(lpId.indexOf("~") + 1);
    const row = M && M.albums.find(r => r[1] === M.artists.indexOf(data.artist) && R.slug(r[0]) === lpSlug);
    return { id: lpId, title: row ? row[0] : lpSlug };
  })();
  // album "what it's about" (Wikipedia themes) — id is artistSlug~albumSlug, same key the pull uses
  const albumAbout = (window.ROTATION_ALBUM_ABOUT && window.ROTATION_ALBUM_ABOUT[id]) || null; // [excerpt, wikiTitle]
  // album extras (same id key): { bonus:[track titles], from:[edition names], byEdition:{suffix:[…]} }.
  // The base tracklist renders first (real Spotify track numbers, or sequential fallback). The bonus
  // tracks — variant-only, marked live/demo/etc — split into one restart-numbered SUB-SECTION per
  // edition below it, disc-style. This kills track-NUMBER COLLISIONS after edition-merging: e.g. NIN's
  // "01 Mr. Self Destruct" (base) vs "01 Burn" (reissue) no longer share one flat number column — each
  // section restarts at 01. (True CD1/CD2 disc splits need MusicBrainz release data — a later pass.)
  // per-album last.fm genre chips — top tag names, ships in the SAME lazy file as extras (setExReady
  // covers the re-render). Same vocabulary + clickability as the artist page's last.fm tags.
  const genreTags = (window.ROTATION_ALBUM_TAGS && window.ROTATION_ALBUM_TAGS[id]) || null;
  const extras = (window.ROTATION_ALBUM_EXTRAS && window.ROTATION_ALBUM_EXTRAS[id]) || null;
  const bonusSet = extras && extras.bonus ? new Set(extras.bonus) : null;
  // a track is "below the line" when the edition-extras layer names it as bonus OR the media index
  // flagged it ([8]===1): listed only on a non-standard/deluxe disc, or a variant recording sitting
  // beside its studio base (STEP 3/4 of the album-homing reshape). Both keep the standard tracklist clean.
  const isBonus = (t) => (bonusSet && bonusSet.has(t.title)) || t.bonus;
  const anyBonus = data.tracks.some(isBonus);
  const standardTracks = anyBonus ? data.tracks.filter(t => !isBonus(t)) : data.tracks;
  const bonusTracks = anyBonus ? data.tracks.filter(isBonus) : [];
  // DISC SPLIT (Fuad 2026-09-01, The Fragile). Disc 1 stays the base list; discs 2+ become sections
  // ABOVE the edition/bonus ones, because they are the album proper and bonus material is not.
  // Only fires where build-data emitted a split, so single-disc pages are byte-for-byte unchanged.
  const discSections = (() => {
    const byDisc = new Map();
    for (const t of standardTracks) { const d = t.disc || 1; if (!byDisc.has(d)) byDisc.set(d, []); byDisc.get(d).push(t); }
    if (byDisc.size < 2) return [];
    return [...byDisc.keys()].filter(d => d > 1).sort((a, b) => a - b)
      .map(d => ({ name: "CD " + d, tracks: byDisc.get(d), keepNo: true }));
  })();
  const baseTracks = discSections.length ? standardTracks.filter(t => (t.disc || 1) === 1) : standardTracks;
  // build the per-edition sections from byEdition. Each section = { name, tracks[] }, tracks pulled
  // from bonusTracks (so we keep plays/mood/no); ordered by track count descending. Any bonus track
  // not attributable to a named edition (byEdition[""], or missing byEdition, or flagged only by the
  // media index) falls into a final "bonus & beside the album" catch-all.
  const bonusSections = (() => {
    if (!bonusTracks.length) return discSections;
    const byTitle = new Map(bonusTracks.map(t => [t.title, t]));
    const be = (extras && extras.byEdition) || null;
    const named = [], leftover = new Set(byTitle.keys());
    if (be) for (const suf in be) {
      if (!suf) continue;   // "" handled as catch-all below
      const rows = be[suf].map(ti => byTitle.get(ti)).filter(Boolean);
      if (rows.length) { named.push({ name: suf, tracks: rows }); rows.forEach(r => leftover.delete(r.title)); }
    }
    named.sort((a, b) => b.tracks.length - a.tracks.length);   // biggest editions first
    if (leftover.size) named.push({ name: "bonus & beside the album", tracks: [...leftover].map(ti => byTitle.get(ti)) });
    return discSections.concat(named);   // the record's own discs first, then editions/bonus
  })();

  return (
    <div className="r-view tv-page">
      {/* Album-header chip rows never wrap (Fuad 2026-08-16): when the tags overflow the row scrolls
          sideways instead of collapsing to a second line. Label (when present) stays fixed at the
          start; only the chips scroll. Hidden scrollbar + right-edge fade mask reads as "more →".
          Mirrors the .r-xscroll / .r-nav mobile precedents (rotation-core.jsx). */}
      <style>{`
        .alb-chiprow { display: flex; align-items: center; gap: 7px; min-width: 0; }
        .alb-chipscroll { display: flex; align-items: center; gap: 7px; flex: 1 1 auto; min-width: 0;
          flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;
          -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent 100%);
                  mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent 100%); }
        .alb-chipscroll::-webkit-scrollbar { display: none; }
        .alb-chiprow > .r-mono { flex-shrink: 0; }
        .alb-chipscroll > .r-chip { flex-shrink: 0; }
        /* the themes row reuses this scroller, so its chips must not shrink either */
        .alb-chipscroll .tv-theme { flex-shrink: 0; }
        /* drag-to-scroll (Fuad 2026-09-01): grab cursor at rest, grabbing while held. The chips
           keep their own pointer cursor — you drag the RAIL, you click a CHIP. */
        .alb-chipscroll { cursor: grab; }
        /* "tracks you have played" fold. 0fr -> 1fr animates to the list s REAL height, which a
           max-height guess cannot: a tracklist runs from three rows to forty, so any fixed ceiling
           either clips a double album or leaves a long lazy tail on a single. visibility trails the
           collapse so a shut list leaves the tab order, but appears at once on open. (Fuad 2026-09-13) */
        .alb-trkfold { display: grid; grid-template-rows: 0fr; opacity: 0; visibility: hidden;
          transition: grid-template-rows .32s cubic-bezier(.3,.8,.3,1), opacity .22s ease, visibility 0s linear .32s; }
        .alb-trkfold > div { overflow: hidden; min-height: 0; }
        .alb-trkfold[data-open="true"] { grid-template-rows: 1fr; opacity: 1; visibility: visible;
          transition: grid-template-rows .32s cubic-bezier(.3,.8,.3,1), opacity .25s ease .05s, visibility 0s; }
        @media (prefers-reduced-motion: reduce) {
          .alb-trkfold, .alb-trkfold[data-open="true"] { transition: none; }
        }
        .alb-chipscroll[data-drag] { cursor: grabbing; user-select: none; }
        .alb-chipscroll .r-chip, .alb-chipscroll .tv-theme { cursor: pointer; }
        /* .alb-artlink / .tv-alblink used to be declared here. They are used on the SONG page too,
           and this style block only mounts with AlbumView — so on a song page the classes applied
           with no rules behind them and nothing hovered. Both now live in rotation-core's global
           sheet. Do not move them back. */
      `}</style>
      {/* an album's natural parent is its artist — go up to them, not back out to Explore.
          The back button lives at page left ABOVE the cover — its original home; both
          2026-08-28 experiments (same-row merge, then in-column stack) reverted on the
          owner's call ("not over the cover" = regression). */}
      <button className="r-back" style={{ marginBottom: 6 }} onClick={() => (known ? go("artist", artistId) : go("explore"))}>← {known ? data.artist : "explore"}</button>
      <div className="tv-head" style={{ display: "flex", gap: 26, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 26 }}>
        <GenCover hue={hue} name={data.title} image={data.cover} thumb={data.cover} size={150} radius={6} />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="r-kicker">{typeName}{relYear ? ` · ${relYear}` : ""}{data.tracks.length ? ` · ${data.tracks.length} track${data.tracks.length !== 1 ? "s" : ""} played` : ""}</div>
          {/* Font scales down for long album titles so they fill the row before wrapping
              (Fuad 2026-08-28): >26 chars → small clamp, >18 → mid clamp, else full size. */}
          <h1 className="r-title" style={{ fontSize: data.title.length > 30 ? "clamp(22px,3vw,36px)" : data.title.length > 26 ? "clamp(26px,3.6vw,44px)" : data.title.length > 18 ? "clamp(30px,4.2vw,52px)" : "clamp(36px,5vw,64px)" }}>{data.title}<span className="dot">.</span></h1>
          <div style={{ color: "var(--ink-soft)", fontSize: 15, marginTop: 6 }}>
            by {known ? <b className="alb-artlink" onClick={() => go("artist", artistId)} title={`${data.artist} →`}>{data.artist}</b> : data.artist}</div>
          {livesOn && <div className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-faint)", marginTop: 5 }}>
            single · lives on <span className="link" style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => go("album", livesOn.id)} title={`${livesOn.title} →`}>{livesOn.title}</span></div>}
          {label && <div className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-faint)", marginTop: 4 }}>{label}{heardYr ? ` · you played it ${heardYr}` : ""}</div>}
          {/* album themes moved OUT of the header into the "Where it sits" card, matching where the
              song page puts them (Fuad 2026-09-01). */}
          {/* album's OWN last.fm genre tags — mirrors the artist page's last.fm chip row; clickable
              into Explore (same tag vocabulary the artist chips use). Album-specific, so it sits above
              the artist-level subgenre chips. Renders nothing when the album has no tags. */}
          {genreTags && genreTags.length > 0 && (
            <div className="alb-chiprow" style={{ marginTop: 12 }}>
              <span className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase" }}>last.fm</span>
              <div className="alb-chipscroll" {...tagDrag}>
                {genreTags.map(g => <span key={g} className="r-chip link" title={`Explore ${g} →`} onClick={() => go("explore", g)}>{g}</span>)}
              </div>
            </div>
          )}
          {subs.length > 0 && <div className="alb-chipscroll" style={{ marginTop: 12 }}>
            {subs.map(s => <span key={s} className="r-chip link" title={`Explore ${s} →`} onClick={() => go("explore", s)}>{s}</span>)}</div>}
          <div style={{ display: "flex", gap: 8, marginTop: 13, flexWrap: "wrap", alignItems: "center" }}>
            {standout && <ShNeedle trackKey={R.slug(data.artist) + "~" + R.slug(standout.title)} artist={data.artist} album={data.title} track={standout.title} hue={hue} />}
            <a className="r-extlink r-extlink-lf" href={`https://www.last.fm/music/${encodeURIComponent(data.artist)}/${encodeURIComponent(data.title)}`} target="_blank" rel="noopener noreferrer">last.fm ↗</a>
            <a className="r-extlink r-extlink-sp" href={`https://open.spotify.com/search/${encodeURIComponent(data.artist + " " + data.title)}`} target="_blank" rel="noopener noreferrer">Spotify ↗</a>
          </div>
        </div>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div><div className="r-stat-n" style={{ fontSize: 36 }}>{fmt(data.plays)}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>plays</div></div>
          {listenedMin > 0 && <div><div className="r-stat-n" style={{ fontSize: 36 }}>{listenedMin >= 60 ? Math.round(listenedMin / 60) + "h" : listenedMin + "m"}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>~listened</div></div>}
          <div><div className="r-stat-n" style={{ fontSize: 36, color: "var(--accent)" }}>#{fmt(data.rank)}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>your albums</div></div>
          {(() => {   // "front-to-back" sittings for this album (Phase 3 sessions layer), if any
            const SESS = R.INSIGHTS.SESSIONS, ft = SESS && SESS.sittings && SESS.sittings.byAlbum && SESS.sittings.byAlbum[id];
            return ft ? <div title="times you played this album start-to-finish in one sitting"><div className="r-stat-n" style={{ fontSize: 36 }}>{ft}×</div>
              <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>front-to-back</div></div> : null;
          })()}
        </div>
      </div>

      {/* PORTRAIT owns this slot (Fuad 2026-07-17). When a liner entry exists it is the primary read;
          a flick chip at its foot cycles to the OLD Wikipedia "What it's about" (source link intact)
          and back. When no entry exists, PortraitCard renders this same Wikipedia block verbatim as
          the fallback. Words ("In its own words") are lifted OUT to their own block below "The record,
          as released", so showWords is false here. */}
      <PortraitCard id={id} go={go} showWords={false} alt={albumAbout ? {
        label: "Wikipedia",
        node: (
          <div className="tv-about" style={{ maxWidth: "none", margin: 0 }}>
            <span className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".14em", textTransform: "uppercase", marginRight: 8 }}>What it's about</span>
            <span className="tv-about-txt">{albumAbout[0]}</span>
            {albumAbout[1] ? <a className="tv-about-src" href={`https://en.wikipedia.org/wiki/${encodeURIComponent(albumAbout[1].replace(/ /g, "_"))}`} target="_blank" rel="noopener noreferrer">via Wikipedia ↗</a> : null}
          </div>
        )
      } : null} />

      {dna && (
        <div className="tv-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1fr)", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
          <div className="r-card" style={{ padding: "16px 18px" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 6 }}><span className="lbl"><b>Album Audio DNA</b></span></div>
            {/* The 2026-08-28 graph/text flip was REVERTED same day (Fuad: "not working" — the
                auto-sized label column collapsed its bars). Original arrangement restored: graph
                left at fixed width, labels right taking the flexible space — with ONE survivor
                from the experiment: flex-start instead of center, so the text no longer floats
                vertically centered ("reads odd" was the original complaint). */}
            <div className="tv-dna-row" style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
              {/* The standing solid/dashed legend caption was dropped here (Fuad 2026-09-01) — it
                  restated the chart every time for information you need once. It moves to a hover
                  title instead, so the shape reads clean and the legend is still one pointer away.
                  The song page keeps its printed caption. */}
              <div style={{ flex: "0 0 auto", width: 188 }} title="solid = this album · dashed = your average">
                <AudioRadar axes={radar} hue={hue} avg={radarLibAvg()} />
              </div>
              {/* vertical rule between the radar and the bar column (Fuad 2026-09-01). alignSelf
                  stretch rather than a fixed height, so it tracks whichever side is taller — the
                  bar list grows when Sounds/Reads is present and shrinks when it isn't. Hidden on
                  the wrapped (narrow) layout, where the two stack and a vertical rule would sit
                  across the flow instead of between the columns. */}
              <div className="tv-dna-rule" aria-hidden="true" />
              <div style={{ flex: 1, minWidth: 170, display: "grid", gap: 8, alignContent: "start" }}>
                {[["Energy", dna[0]], ["Positivity", dna[1]], ["Danceability", dna[2]], ["Acousticness", dna[3]], ["Instrumental", dna[4]]].map(([label, v]) => (
                  <div key={label} style={{ display: "grid", gridTemplateColumns: "94px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                    <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>{label}</span>
                    <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: v + "%", background: `oklch(0.62 0.15 ${hue})` }} /></div>
                    <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{v}</span>
                  </div>
                ))}
                {/* Sounds vs Reads sits at the FOOT of the DNA bars (Fuad 2026-09-01, final
                    placement). Same grid as the bars above so the three columns line up, but the
                    fill uses moodColor rather than the album hue — these two are a value-to-colour
                    ramp shared with the song page, not another hue-tinted DNA axis, and colouring
                    them like the bars would imply they belong to the same scale. Divider above
                    marks that shift. Reads only appears when the album has lyric-scored tracks;
                    the count is shown because lyric coverage is thinner than audio coverage. */}
                {albReads && (
                  <div style={{ marginTop: 4, paddingTop: 10, borderTop: "1px solid var(--rule)", display: "grid", gap: 8 }}>
                    {albSounds != null && (
                      <div style={{ display: "grid", gridTemplateColumns: "94px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                        <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>Sounds</span>
                        <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: albSounds + "%", background: moodColor(albSounds) }} /></div>
                        <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{albSounds}</span>
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "94px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                      <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>Reads</span>
                      <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: albReads[0] + "%", background: moodColor(albReads[0]) }} /></div>
                      <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{albReads[0]}</span>
                    </div>
                    {/* Say what the two numbers MEAN, in the song page's words (Fuad 2026-09-01:
                        "I don't really know what exactly that means anyway"). Same matrix: name the
                        relationship, then name the tone. The register is the album's play-weighted
                        MODAL one, so it is a word off the record rather than an average of words.
                        Measured before writing this: sounds and reads correlate at r=0.178 across
                        9,343 albums and disagree by 30+ on 22.8% of them — so the pairing is doing
                        real work and the sentence has something to report. */}
                    <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}
                      title={`how it sounds (audio positivity) vs what it says (lyric positivity) · lyrics from ${albReads[1]} track${albReads[1] === 1 ? "" : "s"}`}>
                      {(() => {
                        const reg = albReads[2] != null && albReads[2] >= 0 ? _MED_REG_VOCAB[albReads[2]] : null;
                        const gap = albSounds != null ? albSounds - albReads[0] : null;
                        // 20, NOT the song page's 30. An album value is a play-weighted MEAN over
                        // its tracks, and averaging compresses spread — album gaps run median 15 /
                        // p75 28, so the track threshold only fires on 22.8% of albums and the
                        // sound axis almost never changes the sentence. That is what made Sounds
                        // look like it was riding along (Fuad 2026-09-01). At 20 it speaks on
                        // 39.3%, and cases like With Teeth (51 vs 25) stop being called agreement,
                        // which they plainly are not.
                        const div = gap != null && Math.abs(gap) >= 20;
                        const tone = reg ? <b style={{ color: `oklch(0.55 ${reg === "neutral" ? 0 : 0.13} ${_MED_REG_HUES[reg] || 0})` }}>{reg}</b> : null;
                        if (gap == null) return tone ? <>Reads {tone}.</> : "lyric tone across the album";
                        if (div) return gap > 0
                          ? (tone ? <>Sounds bright, reads {tone}.</> : <>Sounds brighter than it reads.</>)
                          : (tone ? <>Sounds heavy, reads {tone}.</> : <>Reads brighter than it sounds.</>);
                        return tone ? <>Sound and words agree — {tone}.</> : <>Sound and words agree.</>;
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
            {/* same stat row the song page carries, averaged to the album (Fuad 2026-09-01) */}
            {albAttrs.length > 0 && <div style={{ marginTop: 13, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(62px, 1fr))", gap: 9, borderTop: "1px solid var(--rule)", paddingTop: 12 }}>
              {albAttrs.map(s => (
                <div key={s.k} title={s.t || ""}>
                  <div className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{s.k}</div>
                  <div style={{ fontSize: 13, marginTop: 1, whiteSpace: "nowrap" }}>{s.v}{s.u && <span style={{ fontSize: 9, color: "var(--ink-faint)" }}>{s.u}</span>}</div>
                </div>
              ))}
            </div>}
          </div>
          <div className="r-card" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}><span className="lbl"><b>Where it sits</b></span></div>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <MiniQuadrant valence={dna[1]} energy={dna[0]} hue={hue} />
                <div style={{ fontSize: 12.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>
                  {(() => { const e = sitsWord(eP, "intense", "mellow"); return e && <div>More <b style={{ color: "var(--ink)" }}>{e.word}</b> than {e.pct}% of your plays.</div>; })()}
                  {(() => { const v = sitsWord(vP, "upbeat", "downbeat"); return v && <div>More <b style={{ color: "var(--ink)" }}>{v.word}</b> than {v.pct}% of them.</div>; })()}
                  <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", marginTop: 5 }}>album mood vs your library</div>
                </div>
              </div>
              {/* THEMES — moved here from the page header (Fuad 2026-09-01) so albums match songs,
                  where themes sit at the foot of "Where it sits" behind a hairline. Play-weighted
                  across the tracks you've played from this album.
                  The source sub-line ("from the reads" / "lyric themes") was dropped on Fuad's call
                  the same day — provenance the page never asked about. It still DECIDES which list
                  wins upstream (fable reads beat the lexicon when they clear the coverage guard),
                  it just isn't printed. The hover title carries how the roll-up is computed. */}
              {albThemes && (
                <div style={{ marginTop: 12, borderTop: "1px solid var(--rule)", paddingTop: 11 }}>
                  <div className="r-mono" style={{ fontSize: 9, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 7 }}>Themes</div>
                  {/* one row, scrolled rather than wrapped (Fuad 2026-09-01) — the cap is 5 and a
                      wrapped block cost two lines in a card that is already dense. alb-chipscroll
                      is the same scroller the last.fm genre row uses, so both behave alike. */}
                  <div className="alb-chipscroll" {...themeDrag} title="Play-weighted across the tracks you've played from this album">
                    <div className="tv-themes" style={{ margin: 0, flexWrap: "nowrap" }}>
                      {albThemes.list.map(t => <span key={t.theme} className="tv-theme">{t.theme}</span>)}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {sr.length > 0 && <div>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 4 }}><span className="lbl"><b>Your history</b></span>
                <span className="meta">{sFirst.y === sLast.y ? sFirst.y : `${sFirst.y}–${sLast.y}`}</span></div>
              <Sparkline series={sr} hue={hue} />
              <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 6 }}>
                {sFirst.y === sLast.y ? `All ${fmt(data.plays)} plays in ${sFirst.y}.` : `First in ${sFirst.y}, peaked ${sPeak.y} (${fmt(sPeak.p)}).`}</div>
            </div>}
          </div>
        </div>
      )}

      {(() => {
        // "the record, as released" (core feature) — MB canonical tracklist as the spine, your play
        // counts hung off each track (fold match); unplayed tracks ghosted. Disc boundaries real.
        // Match keys come from the resolution layer (ROTATION.matchKey / matchKeyLoose) — the ONE
        // canonical display-time bridge, shared with every other view. Never re-inline these.
        const _f = R.matchKey;    // strict: entity-decode + lowercase-alnum squash (the join key)
        const _fx = R.matchKeyLoose;  // + strips feat./with/[Explicit]/-Single credit segments
        const _fm = R.matchKeyMovement;  // strips a leading suite prefix → bare-movement key ("" if none)
        const aS = id.slice(0, id.indexOf("~"));
        const sp = window.ROTATION_ALBSPINE && window.ROTATION_ALBSPINE[aS] && window.ROTATION_ALBSPINE[aS][_f(data.title)];
        if (!sp) return null;
        // plays are AGGREGATED across the artist's releases (single/EP/album versions of the
        // same song share the mark — Fuad 2026-07-14: Oddworld's tracks were "unplayed" because
        // the plays sat on the singles). Falls back to this album's rows if media isn't loaded.
        const M2 = window.ROTATION_MEDIA;
        const pl = new Map(data.tracks.map(t => [_f(t.title), { title: t.title, plays: t.plays }]));
        // register a candidate under a key without letting a weaker entry clobber a stronger one.
        const put = (k, e) => { const cur = pl.get(k); if (!cur || e.plays > cur.plays) pl.set(k, e); };
        if (M2) {
          const aIx = M2.artists.indexOf(data.artist);
          if (aIx >= 0) {
            const agg = new Map();
            for (const t of M2.tracks) if (t[1] === aIx) {
              const k2 = _f(t[0]);
              const e2 = agg.get(k2) || { title: t[0], plays: 0 };
              e2.plays += t[2]; agg.set(k2, e2);
            }
            for (const [k2, e2] of agg) pl.set(k2, e2);
            // _fx layer: each agg entry has a distinct _f key, so a shared _fx key means two
            // different songs collapsed to the same credit-stripped form — SUM their plays there
            // (never double-counts a track with itself) and keep the higher-play title.
            const fxAgg = new Map();
            for (const e2 of agg.values()) {
              const kx = _fx(e2.title);
              const cur = fxAgg.get(kx);
              if (!cur) fxAgg.set(kx, { title: e2.title, plays: e2.plays });
              else { cur.plays += e2.plays; if (e2.plays > cur.plays - e2.plays) cur.title = e2.title; }
            }
            for (const [kx, ex] of fxAgg) put(kx, ex);
          }
        }
        // converse suite bridge: a PLAY row that itself carries the suite prefix (e.g. a raw
        // "Six Degrees…: Pt. III \"War Inside My Head\"" scrobble) also registers under its bare-
        // movement key, so a bare spine row can find it. Cheap + symmetric with the row-side try
        // below; "" (no prefix) is skipped so plain titles never collide.
        for (const e of [...pl.values()]) { const km = _fm(e.title); if (km) put(km, e); }
        const multi = sp.discs.length > 1;
        return (
          <div className="r-card" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 10, flexWrap: "wrap", gap: 6 }}>
              <span className="lbl"><b>The record, as released</b>{sp.d ? ` · ${sp.d.slice(0, 4)}` : ""}</span>
              <span className="meta">via MusicBrainz</span></div>
            {sp.discs.map(([dt, tracks], di) => (
              <div key={di} style={{ marginBottom: di < sp.discs.length - 1 ? 14 : 0 }}>
                {multi && <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".08em", textTransform: "uppercase", margin: "0 0 6px", borderBottom: "1px solid var(--rule)", paddingBottom: 4 }}>
                  disc {di + 1}{dt && dt !== data.title ? ` — ${dt}` : ""}</div>}
                <div style={{ display: "grid", gap: 1 }}>
                  {tracks.map((tt, i) => {
                    // last resort: spine titles sometimes carry a dash-subtitle the scrobble lacks;
                    // strip it UNLESS the tail is a numbered/part segment (spine "X - Part 2" must
                    // never match a scrobbled "X").
                    const _dashBase = (s) => { const m = /^(.*\S)\s+-\s+([^-]+)$/.exec(String(s)); return m && !/\b(pt|part|vol)\b|\d/i.test(m[2]) ? m[1] : null; };
                    // paren-strip: a spine title may carry a trailing parenthetical the scrobble lacks —
                    // strip it to match, UNLESS the paren marks a DISTINCT recording (a "(radio edit)"
                    // is its own track, must not inherit the album version's plays — else it and the
                    // canonical row would both claim the same count). Version markers are excluded.
                    const _parenBase = (s) => { const m = /^(.*\S)\s*\(([^)]*)\)\s*$/.exec(String(s)); return m && !/\b(radio|single|album|edit|version|remaster(ed)?|re-?master|mix|remix|live|acoustic|demo|instrumental|reprise|mono|stereo)\b/i.test(m[2]) ? m[1] : null; };
                    // suite bridge: a spine movement titled "«suite»: VI. Solitary Shell" strips to
                    // its bare-movement key and finds the scrobble folded onto "Solitary Shell".
                    const _mv = _fm(tt);
                    const hit = pl.get(_f(tt)) || (_parenBase(tt) ? pl.get(_f(_parenBase(tt))) : undefined) || pl.get(_fx(tt))
                      || (_mv ? pl.get(_mv) : undefined)
                      || (_dashBase(tt) ? (pl.get(_f(_dashBase(tt))) || pl.get(_fx(_dashBase(tt)))) : undefined);
                    const tid = hit ? aS + "~" + R.slug(hit.title) : null;
                    return (
                      <div key={i} className={hit ? "r-track-row" : undefined}
                        onClick={hit ? () => go("track", tid) : undefined}
                        style={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr) 52px", gap: 10, alignItems: "center", padding: "4px 4px", borderRadius: 4, cursor: hit ? "pointer" : "default", opacity: hit ? 1 : 0.38 }}>
                        <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{String(i + 1).padStart(2, "0")}</span>
                        <span style={{ fontSize: 13, minWidth: 0, display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tt}</span>
                          {tid && <LikedMark on={likedKey(tid)} />}
                          {tid && <EngBar eng={engOf(tid)} />}
                          {tid && <LiveMark on={seenLiveKey(tid)} />}</span>
                        <span className="r-mono" style={{ fontSize: 11, color: hit ? "var(--ink-soft)" : "var(--ink-faint)", textAlign: "right" }}>{hit ? fmt(hit.plays) : "—"}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {/* "Tracks you've played" is now FOLDED IN here behind an expandable handle (Fuad
                2026-07-17), styled like the portrait's "the full read" toggle. */}
            <AlbumTracksHandle data={data} extras={extras} standout={standout} maxT={maxT} hue={hue}
              R={R} go={go} baseTracks={baseTracks} bonusSections={bonusSections} />
          </div>
        );
      })()}

      {/* WORDS block — album "In its own words", relocated OUT of PortraitCard (Fuad 2026-07-17) to
          sit directly under "The record, as released" as its own compact ww- block. */}
      {/* words-layer pilot phased out 2026-08-27 (Fuad: "the reads all come from lyrics anyway") — component + data kept for possible repurpose */}
      {/* <AlbumWordsBlock id={id} /> */}

      {/* Fallback ONLY when the album has no MB spine (so "The record, as released" didn't render):
          keep "Tracks you've played" as a standalone card so the tracklist isn't lost. */}
      {!(window.ROTATION_ALBSPINE && window.ROTATION_ALBSPINE[id.slice(0, id.indexOf("~"))]
         && window.ROTATION_ALBSPINE[id.slice(0, id.indexOf("~"))][R.matchKey(data.title)]) && (
        <div className="r-card" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
          <AlbumTracksPlayed data={data} extras={extras} standout={standout} maxT={maxT} hue={hue}
            R={R} go={go} baseTracks={baseTracks} bonusSections={bonusSections} />
        </div>
      )}

      {(() => {
        // per-album LINEUP: who actually played on this record — tenure windows crossed with
        // the record's year (MB members via ROTATION_MB; spine date beats the meta year).
        const mb = window.ROTATION_MB && window.ROTATION_MB[id.slice(0, id.indexOf("~"))];
        if (!mb || mb.type === "Person" || !Array.isArray(mb.members) || !mb.members.length) return null;
        const _f2 = R.matchKey;   // resolution layer — same album-title↔spine-key bridge as above
        const sp2 = window.ROTATION_ALBSPINE && window.ROTATION_ALBSPINE[id.slice(0, id.indexOf("~"))];
        const spd = sp2 && sp2[_f2(data.title)] && sp2[_f2(data.title)].d;
        const yr = parseInt((spd || "").slice(0, 4)) || (data.meta && data.meta[0]) || null;
        if (!yr) return null;
        const on = mb.members.filter(m => {
          const from = parseInt(m.f) || parseInt(mb.from) || 0;
          const to = m.t ? (parseInt(m.t) || 9999) : 9999;
          return from <= yr && yr <= to;
        });
        if (!on.length) return null;
        return (
          <div className="r-card" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}>
              <span className="lbl">The {yr} lineup</span><span className="meta">who played on this record · via MusicBrainz</span></div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", fontSize: 12.5 }}>
              {on.map(m => (
                <span key={m.n}>{m.n}{m.i && m.i.length ? <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: 5 }}>{m.i.slice(0, 2).join(", ")}</span> : null}</span>
              ))}
            </div>
          </div>
        );
      })()}

      {(() => {
        // album-level covers rollup (core feature) — cov = covers ON this album; out = tracks here
        // that other library artists also recorded (each links straight to the counterpart).
        const ab = window.ROTATION_ALBBIO && window.ROTATION_ALBBIO[id];
        if (!ab) return null;
        const tlink = (ts, label) => <a onClick={() => go("track", id.slice(0, id.indexOf("~")) + "~" + ts)} style={{ cursor: "pointer", borderBottom: "1px dotted var(--ink-faint)" }}>{label}</a>;
        return (
          <div className="r-card" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}><span className="lbl">Shared songs</span><span className="meta">via MusicBrainz</span></div>
            <div style={{ display: "grid", gap: 6, fontSize: 12.5 }}>
              {(ab.cov || []).map(([ts, w]) => (
                <div key={"c" + ts}>{tlink(ts, ts.replace(/-/g, " "))}<span className="r-mono" style={{ fontSize: 10, color: "var(--ink-soft)", marginLeft: 8 }}>a cover — written by {w}</span></div>
              ))}
              {(ab.out || []).map(([ts, also]) => (
                <div key={"o" + ts}>{tlink(ts, ts.replace(/-/g, " "))}<span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", margin: "0 6px" }}>ALSO BY</span>
                  {also.map(([s, n, cts], i) => (
                    <React.Fragment key={s}>{i > 0 ? " · " : ""}<a onClick={() => cts ? go("track", s + "~" + cts) : go("artist", s)} style={{ cursor: "pointer", borderBottom: "1px dotted var(--ink-faint)" }}>{n}{cts ? " →" : ""}</a></React.Fragment>
                  ))}</div>
              ))}
            </div>
          </div>
        );
      })()}

      {known && <div style={{ marginTop: 14 }}><button className="r-back" style={{ margin: 0 }} onClick={() => go("artist", artistId)}>more from {data.artist} →</button></div>}
    </div>
  );
}

// PreviewBtn — plays the 30-second preview (hash from the lazy track-previews.js; the cid query
// param is constant across the whole dump). When the dump has no Spotify preview (e.g. much of
// NIN's catalog), falls back to a build-time VETTED iTunes preview URL keyed by track id
// (preview-fallback.js — window.ROTATION_PREVIEW_FALLBACK). That table was human-adjudicated so it
// never serves the wrong version (remix/dub/live).
// 2026-08-19: a THIRD source was added — the same track-verified runtime iTunes lookup the album
// and artist needles use. The old comment here said "NO runtime search / guessing", and the reason
// was sound: an unverified search can hand you a remix or a live cut. But the album needle had been
// doing exactly that search all along, which is why Model/Actriz's Pirouette had a needle while
// Poppy's own page had none. Requiring the TRACK NAME to match removes the guessing, so the same
// source can now serve all three pages instead of only one.
// 2026-09-01: that runtime lookup lived here as a private copy, and it DID hand back a remix —
// Chalk's "Tongue" played "Tongue (Torba Remix)" because the matcher stripped parentheticals.
// The whole resolver now lives once in rotation-core as window.itunesPreview, which prefers the
// album's real tracklist over a ranked search. Passing ALBUM is what makes that path available,
// so this call site now supplies it. See the long note there.
// If no source has the track, the button hides itself. One Audio element, toggled; cleaned on nav.
const PREVIEW_CID = "65b708073fc0480ea92a077233ca87bd";
function PreviewBtn({ id, hue, artist, title, album }) {
  const [playing, setPlaying] = React.useState(false);
  const ref = React.useRef(null);
  const hash = window.ROTATION_PREVIEWS && window.ROTATION_PREVIEWS[id];
  const fallback = window.ROTATION_PREVIEW_FALLBACK && window.ROTATION_PREVIEW_FALLBACK[id];
  const [itUrl, setItUrl] = React.useState(null);
  React.useEffect(() => {
    // On id change (navigation) or unmount: stop playback and reset UI state.
    return () => {
      if (ref.current) { ref.current.pause(); ref.current = null; }
      setPlaying(false);
    };
  }, [id]);
  React.useEffect(() => {
    setItUrl(null);
    if (hash || fallback || !artist || !title) return;
    let dead = false;
    window.itunesPreview({ artist, album, track: title })
      .then(u => { if (!dead) setItUrl(u); });
    return () => { dead = true; };
  }, [id, hash, fallback, artist, title, album]);
  const src = hash ? `https://p.scdn.co/mp3-preview/${hash}?cid=${PREVIEW_CID}` : (fallback || itUrl || null);
  if (!src) return null;
  const toggle = () => {
    if (ref.current && !ref.current.paused) { ref.current.pause(); setPlaying(false); return; }
    if (!ref.current) {
      ref.current = new Audio(src);
      ref.current.addEventListener("ended", () => setPlaying(false));
      ref.current.addEventListener("error", () => setPlaying(false));
    }
    ref.current.play().catch(() => setPlaying(false));
    setPlaying(true);
  };
  return (
    <button onClick={toggle} title="30-second preview"
      style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 14px", borderRadius: 999,
        border: `1px solid ${playing ? `oklch(0.6 0.14 ${hue} / .8)` : "var(--rule-2)"}`,
        background: playing ? `oklch(0.6 0.14 ${hue} / .16)` : "transparent",
        color: playing ? `oklch(0.82 0.12 ${hue})` : "var(--ink-soft)", cursor: "pointer",
        fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase" }}>
      {playing ? "❚❚ playing" : "▶ preview"}
    </button>
  );
}

// TrackView — one song's story: your play history joined with its Spotify audio DNA (energy, mood,
// acousticness, tempo, danceability, instrumentalness, key/mode, loudness, liveness, time signature) +
// stats (duration, popularity, explicit, track #, ranks). Identity is "artistSlug~trackSlug" (mirrors
// AlbumView). Needs media-index (plays/album) + the lazy track-audio.js (features), loaded on demand.
// "What it's about" — the Haiku gist is the default read; flick to Fable / Opus (deeper reads) or
// Genius (human, community-written) where present. All model reads live in llm-about (the old
// blurb-demo bake-off file was folded in and retired, 2026-07-18).
// Where the track carries a fableDeep close-reading, an Info / Interpretation toggle sits at the
// module's top right: Info = the normal one-line reads, Interpretation = Fable's longer reading.
// which READ sources live in the gist shard (light) vs the deep shard (mirrors shard-about.js).
const GIST_SRC = { haiku: 1, web: 1 };
// ── SIMILAR SONGS (pilot, Fuad 2026-09-13) ───────────────────────────────────────────────────────
// Replaces "More from <album>" on the song page. Everything it needs is ALREADY in memory there:
// TrackView loads track-audio (per-track features), genius-mood (lyric valence + register) and the
// media index. So this adds no fetch and no shipped file.
//
// Cost, measured rather than assumed: the index is a Float32Array built once per session (~24ms,
// ~1.2MB for 50k tracks) and each query is a single linear pass (~0.8ms). That is why there is no
// precomputed neighbour list — at this size brute force is cheaper than shipping one.
//
// THE METRIC. Audio distance alone is genre-blind: scored on features only, Nine Inch Nails' Burn
// lands next to Luxtorpeda and Clipse, because energy and valence do not encode genre. So:
//   1. weighted euclidean over the six audio dims (energy, valence, acoustic, tempo, dance, instr)
//   2. x1.9 when the two artists sit in different Sound-Map families — the genre term that fixes (1)
//   3. + lyric-valence distance, and x0.82 when the register matches, where both tracks have them
// Tempo carries a low weight on purpose: half-time and double-time detections make it noisy.
// Same artist is excluded outright, or this just becomes "More from" again.
const SIM_W = [1.0, 1.0, 0.7, 0.45, 0.6, 0.4];   // energy · valence · acoustic · tempo · dance · instr
let _simIdx = null;
function simIndex() {
  if (_simIdx) return _simIdx;
  const TA = window.ROTATION_TRACKAUDIO, R = window.ROTATION;
  if (!TA || !R) return null;
  const MO = window.ROTATION_MOOD || {};
  const keys = [], fam = [], lv = [], rg = [], art = [];
  const n = Object.keys(TA).length;
  const F = new Float32Array(n * 6);
  let m = 0;
  for (const k in TA) {
    const v = TA[k]; if (!v || v.length < 10) continue;
    const o = m * 6;
    F[o] = v[4]; F[o + 1] = v[5]; F[o + 2] = v[6]; F[o + 3] = v[7]; F[o + 4] = v[8]; F[o + 5] = v[9];
    const aS = k.slice(0, k.indexOf("~"));
    const rec = (R.expById && R.expById[aS]) || (R.byId && R.byId[aS]) || null;
    const mo = MO[k];
    keys.push(k); art.push(aS);
    fam.push(rec && rec.fm && rec.fm.length ? rec.fm[0] : -1);
    lv.push(mo && typeof mo[0] === "number" ? mo[0] : -1);
    rg.push(mo && mo[4] != null ? mo[4] : -1);
    m++;
  }
  // Display names come from the media index, not from the slug: a slug is lowercase and hyphenated,
  // so rendering it would show "love-you-to-death" where the page should say "Love You to Death".
  const disp = new Map();
  const MI = window.ROTATION_MEDIA;
  if (MI) for (const row of MI.tracks) {
    const a = MI.artists[row[1]] || "";
    const k = R.slug(a) + "~" + R.slug(row[0]);
    if (!disp.has(k)) disp.set(k, { t: row[0], a });
  }
  _simIdx = { F, keys, art, fam, lv, rg, m, disp, pos: new Map(keys.map((k, i) => [k, i])) };
  return _simIdx;
}
// nearest K to `id`, excluding its own artist. Returns [{ key, artist, title, d }].
function similarTo(id, K) {
  const ix = simIndex(); if (!ix) return [];
  const qi = ix.pos.get(id); if (qi == null) return [];
  const { F, art, fam, lv, rg, m } = ix;
  const qo = qi * 6, qArt = art[qi], qFam = fam[qi], qLv = lv[qi], qRg = rg[qi];
  // GENRE IS A GATE, NOT A NUDGE. A multiplier could not do this job: with 50k candidates there are
  // always tracks at near-zero audio distance, and 1.9x a tiny number still beats a same-genre track
  // twice as far away — which is why Nine Inch Nails kept returning Clipse. Same family only, and the
  // gate lifts just when that yields too few to fill the list.
  const scan = (sameFamOnly) => {
    const res = [];
    for (let i = 0; i < m; i++) {
      if (i === qi || art[i] === qArt) continue;
      if (sameFamOnly && !(qFam >= 0 && fam[i] === qFam)) continue;
      const o = i * 6;
      let d = 0;
      for (let j = 0; j < 6; j++) { const x = (F[o + j] - F[qo + j]) * SIM_W[j]; d += x * x; }
      d = Math.sqrt(d);
      if (qLv >= 0 && lv[i] >= 0) d += Math.abs(lv[i] - qLv) * 0.35;
      if (qRg >= 0 && rg[i] >= 0 && rg[i] === qRg) d *= 0.82;
      res.push([d, i]);
    }
    return res;
  };
  let out = qFam >= 0 ? scan(true) : [];
  if (out.length < K * 4) out = scan(false);   // thin family (or none) → open it up rather than starve
  out.sort((a, b) => a[0] - b[0]);
  // at most two per artist, so one prolific neighbour cannot fill the list
  const seen = new Map(), picked = [];
  for (const [d, i] of out) {
    const a = art[i]; const c = seen.get(a) || 0; if (c >= 2) continue;
    const nm = ix.disp.get(ix.keys[i]);
    seen.set(a, c + 1); picked.push({ key: ix.keys[i], artist: a, d, title: nm ? nm.t : null, artistName: nm ? nm.a : null });
    if (picked.length >= K) break;
  }
  return picked;
}
// ——— SAME THEMES (Fuad 2026-09-14: "introduce another 3 songs that have similar themes, can we do
// this cheap and dynamic?"). Deliberately a DIFFERENT question from similarTo() above, which gates on
// genre and measures audio distance: two songs can sit far apart in sound and be about the same
// thing. The picks exclude whatever `Similar` already listed, so the second list is never a repeat.
//
// IT MATCHES ON ROTATION_FILTER, NOT ROTATION_TRACKTHEMES. The first version used genius-themes (the
// 18-bucket EMBEDDING layer) and was wrong — Fuad: "the 3 songs proposed carry a different set of
// themes which essentially makes it incorrect". The chips this page renders prefer the REASONED
// themes off the fable read and fall back to embeddings; matching on embeddings alone meant that on
// any track with a read (~4,800 of them) the chips said one thing and this list matched another.
// filter-index is the merged vocabulary that already resolves exactly that precedence: 28 canonical
// buckets, REASONED themes winning where present and embeddings filling the rest, one bitmask per
// track. So the list now matches on the same themes the page is showing.
const themePop = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
let THEME_IX = null;
function themeIndex() {
  if (THEME_IX) return THEME_IX;
  const F = window.ROTATION_FILTER;
  if (!F || !F.themes || !F.t) return null;   // lazy file not in yet — do NOT cache the miss
  const names = F.themes, keys = [], mask = [];
  const df = new Array(names.length).fill(0);
  for (const k in F.t) {
    const m = F.t[k][0];
    if (!m) continue;                          // 19k of 45k tracks carry no theme at all
    keys.push(k); mask.push(m);
    for (let b = 0; b < names.length; b++) if (m & (1 << b)) df[b]++;
  }
  const N = keys.length;
  THEME_IX = { names, keys, mask, idf: df.map(d => Math.log(N / Math.max(1, d))) };
  return THEME_IX;
}
const themeTitleKey = (s) => s.replace(/[^a-z0-9]+/g, "");
// K picks, at most ONE per artist (three slots — a second track by the same act wastes one), and
// never a key already shown by `Similar`. Returns [] when the query track carries no themes, which
// is the honest answer rather than a filled list of weak matches.
//
// Ranked by IDF-WEIGHTED JACCARD over the union, exact theme-set matches first. The weighting
// matters: a bucket carried by a huge share of the library says almost nothing, a rare one says a
// lot. The union in the denominator stops a track with four themes from outranking a tight
// three-for-three match just by overlapping more.
function themeKin(id, K, exclude) {
  const ix = themeIndex(); if (!ix) return [];
  const row = window.ROTATION_FILTER.t[id];
  const qm = row ? row[0] : 0;
  if (!qm) return [];
  const qArt = id.slice(0, id.indexOf("~"));
  const qTitle = themeTitleKey(id.slice(id.indexOf("~") + 1));
  // one theme in common is a coincidence; two is a kinship. Fall back to one only when the query
  // track itself carries only one.
  const need = themePop(qm) >= 2 ? 2 : 1;
  let qw = 0;
  for (let b = 0; b < ix.names.length; b++) if (qm & (1 << b)) qw += ix.idf[b];
  const res = [];
  for (let i = 0; i < ix.keys.length; i++) {
    const k = ix.keys[i];
    if (k === id || (exclude && exclude.has(k))) continue;
    if (k.slice(0, k.indexOf("~")) === qArt) continue;
    const cm = ix.mask[i], sh = qm & cm;
    if (!sh || themePop(sh) < need) continue;
    let w = 0, uw = qw;
    for (let b = 0; b < ix.names.length; b++) {
      const bit = 1 << b;
      if (sh & bit) w += ix.idf[b];
      else if (cm & bit) uw += ix.idf[b];
    }
    res.push([cm === qm ? 1 : 0, uw ? w / uw : 0, w, k, sh]);
  }
  res.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  // dedupe on TITLE as well as artist: folded twins like novelists / novelists-fr are the same song
  // under two artist spellings, and the per-artist cap cannot see that.
  const seenA = new Set(), seenT = new Set(), out = [];
  const disp = (() => { const s = simIndex(); return s ? s.disp : null; })();
  for (const r of res) {
    const k = r[3], a = k.slice(0, k.indexOf("~")), t = themeTitleKey(k.slice(k.indexOf("~") + 1));
    if (seenA.has(a) || seenT.has(t) || t === qTitle) continue;
    seenA.add(a); seenT.add(t);
    const nm = disp ? disp.get(k) : null;
    out.push({ key: k, artist: a, exact: !!r[0],
      shared: ix.names.filter((_, b) => r[4] & (1 << b)),
      title: nm ? nm.t : null, artistName: nm ? nm.a : null });
    if (out.length >= K) break;
  }
  return out;
}
function BlurbSwitcher({ id, about }) {
  const R = window.ROTATION;
  const [, bump] = React.useReducer(x => x + 1, 0);   // re-render when a lazy data file lands
  // GIST first (light default read); DEEP loads only when a deep source / Interpretation opens.
  React.useEffect(() => {
    if (R && R.loadAbout) R.loadAbout(id, bump);
    window.ensureShard("instrumentals.js", "ROTATION_INSTRUMENTALS", bump);   // audit B2 2026-09-22 (was id-less)
  }, [id]);
  const [pick, setPick] = React.useState(null);
  const [mode, setMode] = React.useState("info");     // "info" | "deep" (Fable interpretation)
  const [altTake, setAltTake] = React.useState(false); // false = primary fable, true = fableAlt (the fold-merged twin's read)
  const [flickI, setFlickI] = React.useState(0);       // 0 = frontal fable; i>0 = flicks[i-1] (older/alternate take)
  React.useEffect(() => { setPick(null); setMode("info"); setAltTake(false); setFlickI(0); }, [id]);   // new song → default read; clicks never clobbered
  const gist0 = (R && R.aboutGist && R.aboutGist(id)) || null;   // read before deciding on deep load
  // pull the deep shard when a deep read is being shown: a picked deep source, the Interpretation
  // mode, OR when the DEFAULT source (gist.src) is itself a deep read (so it renders without a click).
  // Fable is the default read now (see `cur` below) and it lives in the DEEP shard, so the shard has
  // to be pulled on FIRST PAINT whenever the track has one — not only when gist.src happens to name a
  // deep source. Without the first clause the default rendered as “…” until you clicked another button
  // and back, which is what armed the deep load the long way round (Fuad 2026-09-13).
  const hasFableMark = !!(gist0 && gist0.has && gist0.has.includes("f"));
  // a nub renders the default straight out of the GIST shard, so those tracks no longer need the
  // deep pull on first paint at all — it waits for an Interpretation click.
  const defaultDeep = (hasFableMark && !(gist0 && gist0.nub)) || !!(gist0 && gist0.src && !GIST_SRC[gist0.src]);
  const needDeep = mode === "deep" || (pick && !GIST_SRC[pick]) || (!pick && defaultDeep);
  React.useEffect(() => { if (needDeep && R && R.loadAboutDeep) R.loadAboutDeep(id, bump); }, [needDeep, id]);
  const gist = gist0;                                            // src + haiku + web + has (deep markers)
  const deep = (R && R.aboutDeep && R.aboutDeep(id)) || null;    // sonnet/opus/fable/fableDeep (once loaded)
  const llm = (gist || deep) ? Object.assign({}, gist || {}, deep || {}) : null;   // merged, blob-shape
  // buttons: the model reads (Haiku · Sonnet · Opus · Fable), a Web read (researched from web sources
  // when the lyrics dump had none), then Genius (human). Default = the chosen source (llm.src).
  // Deep buttons appear from the gist's `has` marker even before
  // the deep shard lands; opening one triggers its load and re-render (text fills in).
  const sources = [];
  if (gist) {
    const hasMark = gist.has || "";
    const present = { haiku: !!gist.haiku, web: !!gist.web,
      sonnet: hasMark.includes("s"), opus: hasMark.includes("o"), fable: hasMark.includes("f") };
    for (const [m, label] of [["haiku", "Haiku"], ["sonnet", "Sonnet"], ["opus", "Opus"], ["fable", "Fable"], ["web", "Web"]]) {
      // FABLE'S INFO IS THE NUB wherever one exists (Fuad 2026-09-13): the ~48-word distillate, and
      // the long read it was distilled from moves to the Interpretation toggle. Tracks with no nub
      // yet are untouched — their read stays the info, so nothing regresses while coverage fills in.
      if (present[m]) sources.push({ m, label, text: (m === "fable" ? (llm.nub || llm.fable) : llm[m]) || null });   // text null until deep loads
    }
  }
  const geniusText = about && about[0];
  // GENIUS RETIRED FROM THE SWITCHER (Fuad 2026-09-13). It is no longer pushed as a normal source, so
  // no Genius button renders and it can never win the default. It survives as a LAST RESORT only when
  // the track has no model read at all: 353 songs ship a Genius blurb and nothing else, and dropping
  // it outright would leave their "What it s about" panel empty. A single source renders no button
  // row, so no Genius button appears in that case either — just the text.
  // NO outbound Genius link (Fuad 2026-09-29: "pull down those genius lyric links") — the blurb keeps a
  // plain-text "via Genius" credit (the brand span below), so community-written text stays attributed.
  if (geniusText && !sources.length) sources.push({ m: "genius", label: "Genius", text: geniusText, link: null });
  if (!sources.length) {
    // no read exists — if the track is classified instrumental, say so instead of vanishing
    const inst = window.ROTATION_INSTRUMENTALS;
    if (inst && inst.includes(id)) {
      return (
        <div className="tv-switch">
          <div className="tv-switch-head"><span className="tv-switch-lbl">What it's about</span></div>
          <div className="tv-switch-body">
            <span className="tv-switch-txt" style={{ fontStyle: "italic", color: "var(--ink-soft)" }}>Instrumental — no words to read.</span>
          </div>
        </div>
      );
    }
    return null;
  }
  // Fable is the default read (Fuad 2026-09-13), ahead of whatever gist.src names, falling back to
  // that and then to the first available source.
  const cur = sources.find(s => s.m === pick)
    || sources.find(s => s.m === "fable")
    || sources.find(s => gist && s.m === gist.src)
    || sources[0];
  const multi = sources.length > 1;
  // fableDeep/opusDeep live in the deep shard; the gist `has` "I" marker tells us one EXISTS so
  // the Interpretation toggle renders before the deep shard lands. Its text fills in on load.
  // THE FABLE READ IS THE INTERPRETATION once a nub has taken the info slot (Fuad 2026-09-13).
  // Where no nub exists the read stays the info and there is nothing to expand.
  //
  // fableDeep IS RETIRED (Fuad 2026-09-13, same day: "the old fabledeep entries get phased out").
  // It was a second, deeper close-reading stacked behind the read — a layer the nub/read split now
  // does the job of. All 138 tracks carrying one also carry a fable read, so retiring it costs
  // none of them their long read; it is dropped from the shard in shard-about.js and kept in
  // llm-about.js, which is the archive.
  //
  // opusDeep STAYS, and is not the same case: all 8 tracks carrying one have NO fable read at all,
  // so it is the only long read they have. Retiring it would leave them with nothing to expand.
  const fableAsDeep = !!(llm && llm.nub && llm.fable);
  const hasDeepRead = !!(gist && gist.has && gist.has.includes("I")) || !!(llm && llm.opusDeep) || fableAsDeep;
  const deepText = llm && (fableAsDeep ? llm.fable : llm.opusDeep);
  const deepBy = fableAsDeep ? "fable" : "opus";    // honest attribution in the brand line
  const showDeep = mode === "deep" && hasDeepRead;
  // The read's annotations — alt take, stacked second take, fnotes — belong to the FABLE READ, not
  // to whatever sits in the info slot, so they follow it: under the info while the info IS the read,
  // under the Interpretation once a nub has moved it there.
  const onFableRead = showDeep ? fableAsDeep : (cur.m === "fable" && !fableAsDeep);
  // a deep model read (sonnet/opus/fable) is selected but its shard hasn't landed yet
  const curLoading = !showDeep && cur.text == null && !GIST_SRC[cur.m] && cur.m !== "genius";
  return (
    <div className="tv-switch">
      <div className="tv-switch-head">
        <span className="tv-switch-lbl">What it's about</span>   {/* "full lyrics ↗" link to Genius removed (Fuad 2026-09-13) */}
        {multi && (
          <div className="tv-switch-btns" data-dim={showDeep}>
            {sources.map(s => (
              <button key={s.m} data-on={!showDeep && cur.m === s.m} data-m={s.m}
                title={s.m === "fable" ? "fable v" + ((llm && llm.fvr) || "2.2") : undefined}
                onClick={() => { setPick(s.m); setMode("info"); }}>{s.label}</button>
            ))}
          </div>
        )}
        {hasDeepRead && (
          <div className="tv-switch-mode">
            <button data-on={mode === "info"} onClick={() => setMode("info")}>Info</button>
            <button data-on={mode === "deep"} data-m={deepBy} onClick={() => setMode("deep")}>Interpretation</button>
          </div>
        )}
      </div>
      <div className="tv-switch-body">
        {/* the read + its attribution form one block; the brand anchors to THIS, not the whole
            body, so Means/Built can sit beneath it without pushing the credit down (2026-08-08) */}
        <div className="tv-switch-read">
        {/* fableAlt (Fuad 2026-08-11): after a coherency fold merged a duplicate spelling into
            this track, its own Fable read survives as `fableAlt`. A subtle flick swaps between the
            two takes — same tv-switch-mode button idiom, scoped to the Fable read only. */}
        {(() => {
          const hasAlt = onFableRead && llm && llm.fableAlt;
          const body = showDeep ? (deepText || "…") : (curLoading ? "…" : cur.text);
          // a flicked older take replaces the read in place — flicks never stack (Fuad 2026-11-04)
          const flick = onFableRead && !altTake && flickI > 0 && llm && llm.flicks ? llm.flicks[flickI - 1] : null;
          // the nub is typeset differently from the long read — see .tv-switch-txt[data-nub] in
          // rotation-core.jsx. It is short enough for the browser to balance; the read is not.
          const isNub = !showDeep && !flick && cur.m === "fable" && !!(llm && llm.nub);
          return <span className="tv-switch-txt" data-nub={isNub ? "true" : undefined}>{hasAlt && altTake ? llm.fableAlt : flick ? flick.t : body}</span>;
        })()}
        {onFableRead && llm && llm.fableAlt && (
          <div className="tv-switch-mode tv-switch-alt">
            <button data-on={!altTake} onClick={() => setAltTake(false)}>Take</button>
            <button data-on={altTake} onClick={() => setAltTake(true)}>Alt take</button>
          </div>
        )}
        {/* FLICKS (Fuad 2026-11-04, replacing the 2026-08-04 stacked fable2): older takes are a
            real flick system now — one read on the page, a chip (the Portrait card's pv-flick
            grammar) that cycles frontal → each older take → back, and names the version and the
            drafting model it reverts to (a stamp ending -o56 = Opus 5.6, pilot texts of 2026-12-23 · fvr 3.6+ = Opus 5 · 3.0–3.5 = Opus 5.5 · 2.3–2.9 = Opus 5 · 2.2 = Fable).
            Data: `flicks: [{t, fvr}]` in llm-about.js, migrated from fable2 by migrate-flicks.js
            (each flick's fvr recovered from git history — it was never stored on fable2). */}
        {onFableRead && !altTake && llm && llm.flicks && llm.flicks.length > 0 && (() => {
          const model = (v) => { const n = parseFloat(v || "2.2"); return /-o56$/.test(v || "") ? "Opus 5.6" : n >= 3.6 ? "Opus 5" : n >= 3 ? "Opus 5.5" : n >= 2.3 ? "Opus 5" : "Fable"; };
          const next = (flickI + 1) % (llm.flicks.length + 1);
          const tFvr = next === 0 ? (llm.fvr || "2.2") : (llm.flicks[next - 1].fvr || "2.2");
          return (
            <div className="tv-flickrow">
              <button className="tv-flick r-mono" onClick={() => setFlickI(next)}
                title={next === 0 ? "back to the current read" : "flick to this older take"}>
                {(next === 0 ? "back · " : "flick · ") + tFvr + " · " + model(tFvr)}
              </button>
            </div>
          );
        })()}
        {/* Fable addition (Fuad 2026-07-28): when QC sees a verified layer the read couldn't
            surface, it rides as `fnote` — an italic line under the Fable read, never an edit. */}
        {onFableRead && !altTake && flickI === 0 && llm && llm.fnote && (
          <span className="tv-switch-txt" style={{ display: "block", marginTop: 7, fontStyle: "italic", opacity: 0.85 }}>{llm.fnote}</span>
        )}
        {/* Second fnote slot (Fuad 2026-08-12): a further verified annotation stacks as
            `fnote2` under the first — same italic styling, only when present. */}
        {onFableRead && !altTake && flickI === 0 && llm && llm.fnote2 && (
          <span className="tv-switch-txt" style={{ display: "block", marginTop: 7, fontStyle: "italic", opacity: 0.85 }}>{llm.fnote2}</span>
        )}
        {showDeep
          ? <span className="tv-switch-brand" data-m={deepBy}>via {deepBy === "fable" ? "Fable" : "Opus"} · interpretation</span>
          : cur.m === "genius" && cur.link
            ? <a className="tv-switch-brand" data-m="genius" href={cur.link} target="_blank" rel="noopener noreferrer">via Genius ↗</a>
            /* v2 = Opus-authored + Fable-QC'd (Fuad 2026-07-27). v3 = the Fable QC pass was
               cut short and finished under Opus, so the credit names all three legs.
               a c on 3.8 or 3.9, and every plain 4.x = orchestrated and QC'd by Opus 5.6, no Fable leg (Fuad 2026-12-24); 3.4c is an older method step, not this. */
            : <span className="tv-switch-brand" data-m={cur.m}>via {cur.m === "fable" && llm && (llm.fv === 2 || llm.fv === 3) ? (llm.fv === 3 ? "Opus · Fable · Opus" : /^(3\.[89](\.\d+)?c|4\.\d+(\.\d+)?)$/.test(llm.fvr || "") ? "Opus · Opus 5.6" : "Opus · Fable") : cur.label}</span>}
        </div>
        {/* MEANS + BUILT (pilot 2026-08-08) — distilled from the same read, so they sit BELOW the
            read's attribution behind a hairline: the credit closes the read, these open a second
            register. They describe the song, not the selected tier, so they don't switch. */}
        {/* Meaning + Device stay on nubbed tracks (Fuad 2026-09-13, reversing the same day's hide).
            They do overlap the nub — it was written with means as its thesis anchor and built as the
            device its second sentence spends itself on — but the overlap is not reason enough to
            drop the structured rows, which are keyed, scannable and shared with the album pages. */}
        {llm && (llm.means || llm.built) && (
          <div className="tv-craft">
            {llm.means && <div className="tv-craft-row"><span className="tv-craft-k">Meaning</span><span className="tv-craft-v">{llm.means}</span></div>}
            {llm.built && <div className="tv-craft-row"><span className="tv-craft-k">Device</span><span className="tv-craft-v">{llm.built}</span></div>}
          </div>
        )}
      </div>
      {showDeep
        ? <div className="tv-switch-note r-mono">a closer reading of the lyric — how it works, not just what it says</div>
        : multi && <div className="tv-switch-note r-mono">different reads of what the song is about</div>}
    </div>
  );
}

// TrackWords — "What the words say" (pilot). Renders only when the words overlay carries this track
// (id is artistSlug~trackSlug, the same key TrackView routes by). Lead: the signature phrase (serif
// italic); beneath it the trajectory (smaller); then the free theme phrases as chips; and a compact
// three-mini-bar row for v/a/x labelled bright / intense / unresolved (matches the tv-mood bar grammar).
function TrackWords({ id }) {
  const words = useWordsLayer();
  const w = (words && words.tracks && words.tracks[id]) || null;
  if (!w) return null;
  return (
    <div className="r-card ww-track" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
      <div className="ww-own-h r-mono">What the words say</div>
      {w.s && <p className="ww-sig">{w.s}</p>}
      {w.tr && <p className="ww-tr">{w.tr}</p>}
      {w.t && w.t.length > 0 && (
        <div className="ww-chips">
          {w.t.map((ph, i) => <span key={i} className="ww-chip">{ph}</span>)}
        </div>
      )}
      <WordsWeatherBars v={w.v} a={w.a} x={w.x} />
      <style>{`
        /* words overlay (pilot) — scoped ww- styles for the track card. No backticks in comments. */
        .ww-track .ww-own-h { font-size: 9px; color: var(--ink-faint); letter-spacing: .14em; text-transform: uppercase; margin-bottom: 9px; }
        .ww-sig { font-family: var(--serif); font-style: italic; font-size: 16px; line-height: 1.5; color: var(--ink); margin: 0; }
        .ww-tr { font-size: 12px; line-height: 1.55; color: var(--ink-soft); margin: 6px 0 0; }
        .ww-track .ww-chips { display: flex; flex-wrap: wrap; gap: 7px; margin: 12px 0; }
        .ww-track .ww-chip { max-width: 100%; background: var(--bg-3); border: 1px solid var(--rule); border-radius: 999px;
          padding: 4px 11px; font-family: var(--mono); font-size: 10px; letter-spacing: .04em; line-height: 1.35;
          color: var(--ink-soft); white-space: normal; }
        .ww-track .ww-bars { display: grid; gap: 7px; }
        .ww-track .ww-axis { display: grid; grid-template-columns: 74px minmax(0,1fr) 30px; gap: 10px; align-items: center; }
        .ww-track .ww-k { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); }
        .ww-track .ww-bar { height: 6px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
        .ww-track .ww-bar i { display: block; height: 100%; border-radius: 4px; }
        .ww-track .ww-v { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); text-align: right; }
      `}</style>
    </div>
  );
}

function TrackView({ id, go }) {
  const R = window.ROTATION;
  const [ready, setReady] = React.useState(!!(window.ROTATION_MEDIA && window.ROTATION_TRACKAUDIO));
  React.useEffect(() => {
    // audit B2 2026-09-22 (4.3 + 4.4): seven id-LESS injections behind a counting gate with no
    // onerror anywhere — ONE 404 among them and TrackView sat on "loading track…" forever, the
    // worst of the eight hanging views. The counter now settles on either outcome, so a missing
    // file costs its own card rather than the page; `data` re-tests ROTATION_MEDIA and
    // ROTATION_TRACKAUDIO and the view falls through to "Track not found."
    const want = [
      ["media-index.js", "ROTATION_MEDIA"], ["track-audio.js", "ROTATION_TRACKAUDIO"],
      ["track-previews.js", "ROTATION_PREVIEWS"], ["preview-fallback.js", "ROTATION_PREVIEW_FALLBACK"],
      ["genius-mood-lazy.js", "ROTATION_MOOD"], ["genius-about-lazy.js", "ROTATION_ABOUT"],
      ["mb-track-bio.js", "ROTATION_TRACKBIO"],   // song bios (writers/covers/versions) via MusicBrainz
    ];
    let need = want.length;
    const done = () => { if (--need <= 0) setReady(true); };
    const offs = want.map(([src, glob]) => window.ensureShard(src, glob, done));   // already-loaded globals settle inline
    return () => offs.forEach(off => off());
  }, []);
  // the gist shard carries themes/means for the mood card (the switcher pulls the same shard —
  // loadAbout is cached, so asking twice costs one fetch)
  const [, bumpGist] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => { if (R && R.loadAbout) R.loadAbout(id, bumpGist); }, [id]);
  const hueOf = (s) => { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };

  const data = React.useMemo(() => {
    const M = window.ROTATION_MEDIA, A = window.ROTATION_TRACKAUDIO; if (!M || !A || !id) return null;
    const sep = id.indexOf("~"); const aSlug = id.slice(0, sep), tSlug = id.slice(sep + 1);
    let bestIdx = -1, bestPlays = -1;
    for (let i = 0; i < M.tracks.length; i++) { const t = M.tracks[i]; if (t[2] > bestPlays && R.slug(M.artists[t[1]]) === aSlug && R.slug(t[0]) === tSlug) { bestIdx = i; bestPlays = t[2]; } }
    const feat = A[id] || null;
    if (bestIdx < 0 && !feat) return null;
    const t = bestIdx >= 0 ? M.tracks[bestIdx] : null;
    const artist = t ? M.artists[t[1]] : aSlug;
    const albIdx = t ? t[3] : -1; const alb = albIdx >= 0 ? M.albums[albIdx] : null;
    // song pages aggregate plays across ALL of the artist's releases of the title (single +
    // album + EP versions are the same song — Fuad 2026-07-14); the host album stays bestIdx's.
    let plays = 0;
    if (t) for (let i = 0; i < M.tracks.length; i++) { const o = M.tracks[i]; if (o[1] === t[1] && R.slug(o[0]) === tSlug) plays += o[2]; }
    // ranks + siblings (from the media index)
    let artistRank = 0, artistTracks = 0, globalRank = bestIdx >= 0 ? bestIdx + 1 : 0;
    const siblings = [];
    if (t) {
      const aIx = t[1];
      for (let i = 0; i < M.tracks.length; i++) { const o = M.tracks[i]; if (o[1] === aIx) { artistTracks++; if (o[2] > plays || (o[2] === plays && i < bestIdx)) artistRank++; } }
      if (albIdx >= 0) for (let i = 0; i < M.tracks.length && siblings.length < 20; i++) { const o = M.tracks[i]; if (i !== bestIdx && o[3] === albIdx) siblings.push({ title: o[0], plays: o[2], no: o[5] || 0, id: R.slug(artist) + "~" + R.slug(o[0]) }); }
      siblings.sort((x, y) => (x.no && y.no) ? x.no - y.no : y.plays - x.plays);
    }
    // track→album navigation: if the track's home album is an absorbed SINGLE row, route to the LP
    // it lives on (link, not merge — the single row still exists, this only redirects the chip).
    let albName = alb ? alb[0] : "", albId = alb ? R.slug(M.artists[alb[1]]) + "~" + R.slug(alb[0]) : "";
    if (albId && window.ROTATION_absorbAlbum) {
      const lpId = window.ROTATION_absorbAlbum(albId);
      if (lpId !== albId) {
        albId = lpId;
        // resolve the LP's display title from the media index (fallback: keep the single's label)
        const [lpaSlug, lpSlug] = lpId.split("~");
        const lpRow = M.albums.find(r => R.slug(M.artists[r[1]]) === lpaSlug && R.slug(r[0]) === lpSlug);
        if (lpRow) albName = lpRow[0];
      }
    }
    return {
      title: t ? t[0] : tSlug, artist, plays,
      album: albName, albumId: albId,
      cover: alb && alb[6] ? alb[6] : "", trackNo: (t && t[5]) || (feat && feat[3]) || 0,
      dur: feat ? feat[0] : 0, pop: feat ? feat[1] : 0, explicit: feat ? !!feat[2] : false,
      feat: feat && feat.length >= 16 ? feat : null,
      series: t ? yearSeries(t[4], plays) : [], artistRank: artistRank + 1, artistTracks, globalRank,
      siblings: siblings.slice(0, 8),
    };
  }, [ready, id]);

  // EVERY HOOK MUST SIT ABOVE THE TWO GUARDS BELOW (bug fix 2026-09-13, React #310
  // "Rendered more hooks than during the previous render"). The themes block used to live further
  // down, after `if (!ready)` / `if (!data)` had already returned. That is fine on a render that
  // gets past them and fatal on the pair that does not: opening a song before the media shards are
  // in window renders the "loading track…" branch with 5 hooks, the effect above then flips `ready`,
  // and the next render runs 8. React counts hooks positionally, so the mismatch throws and the
  // page dies. It read as random because it depends entirely on whether ROTATION_MEDIA and
  // ROTATION_TRACKAUDIO happened to be loaded already — browse to a song and it works, land on one
  // cold and it breaks.
  //
  // These read `id` and globals, never `data`, so they are safe above the guards. Anything added
  // here later must go above them too.
  // THEMES + MEANS (pilot 2026-08-08) — reasoned from the fable read, not the NRC lexicon.
  // They ride in the GIST shard so they paint with the bars instead of popping in late; the
  // switcher below loads the same shard, and loadAbout is idempotent.
  const tGist = (R && R.aboutGist && R.aboutGist(id)) || null;
  // the embedding-theme store, for the fallback below. Same lazy idiom AlbumView uses; fetched only
  // when this page actually needs it, and the tag is reused if AlbumView already pulled it.
  const [themesReady, setThemesReady] = React.useState(!!window.ROTATION_TRACKTHEMES);
  React.useEffect(() => window.ensureShard("genius-themes-lazy.js", "ROTATION_TRACKTHEMES", () => setThemesReady(true)), []);   // audit B2 2026-09-22 (was "rotation-tthemes-js" vs AlbumView's id-less twin)
  // filter-index — the MERGED 28-bucket theme masks (reasoned themes winning over embeddings) that
  // the "Same themes" list below matches on. Explore already pulls this file through the same
  // id-keyed loader, so arriving from there costs nothing; arriving cold it lands after paint and
  // the section appears when it does. Declared here with the other hooks, above every early return.
  const [filtReady, setFiltReady] = React.useState(!!window.ROTATION_FILTER);
  React.useEffect(() => {
    // audit B2 2026-09-22: ensureShard — same tag Explore uses, and fail-open, so a 404 leaves
    // the "Same themes" list empty instead of permanently un-ready.
    return window.ensureShard("filter-index.js", "ROTATION_FILTER", () => setFiltReady(true));
  }, []);
  // THEMES: reasoned first, embeddings as the fallback (Fuad 2026-09-13). The fable read wins
  // wherever one exists — it is a close reading of the words. Where none does, the lyric-embedding
  // themes stand in rather than the page showing nothing: 21,570 library tracks (a quarter of all
  // plays) carry embedding themes and no read, and the store already ships for AlbumView's roll-up.
  //
  // They are NOT the same claim and are not presented as one. The embedding layer scores an anchor
  // cosine over an 18-theme vocabulary — the 28-bucket list is a superset — so a fallback can only
  // ever show one of the 18, and `themesAreML` marks it in the UI. Cap 3: that is what the store
  // holds per track, and a weak third is already thin evidence.
  const themesReasoned = (tGist && tGist.themes && tGist.themes.length) ? tGist.themes : null;
  const themesML = React.useMemo(() => {
    if (themesReasoned) return null;
    const TT = window.ROTATION_TRACKTHEMES; if (!TT || !TT._themes) return null;
    const row = TT[id]; if (!row || !row.length) return null;
    return row.slice(0, 3).map(([ti]) => TT._themes[ti]).filter(Boolean);
  }, [themesReasoned, id, themesReady]);
  const themes = themesReasoned || (themesML && themesML.length ? themesML : null);
  const themesAreML = !themesReasoned && !!themes;

  if (!ready) return <div className="r-view"><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 40 }}>loading track…</div></div>;
  if (!data) return <div className="r-view"><button className="r-back" onClick={() => go("explore")}>← explore</button><div className="r-mono" style={{ color: "var(--ink-faint)", padding: 24 }}>Track not found.</div></div>;

  const artistId = R.idForName(data.artist) || R.slug(data.artist);
  const rec = R.byId[artistId] || (R.expById && R.expById[artistId]);
  const known = !!rec;
  const hue = rec ? rec.hue : hueOf(data.artist);
  const mmss = (s) => s ? Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") : "";
  const f = data.feat;
  // lyric mood (NRC) + "seen live" — both keyed by the same slug id TrackView routes by
  const EMO_NAMES = ["anger", "anticipation", "disgust", "fear", "joy", "sadness", "surprise", "trust"];
  // Row shape: [valence, emoIdx, words, flag?, regIdx?] — flag 1 = calibrated whole-lyric re-score,
  // flag 2 = cathartic (dark register, NRC valence kept); regIdx = REG_VOCAB index (absent on legacy rows).
  const mood = (window.ROTATION_MOOD && window.ROTATION_MOOD[id]) || null; // [valence, emoIdx, words, flag?, regIdx?]
  const about = (window.ROTATION_ABOUT && window.ROTATION_ABOUT[id]) || null; // [excerpt, geniusId]
  const audVal = f ? f[5] : null;    // Spotify audio valence ("sounds")
  const lyrVal = mood ? mood[0] : null;  // NRC lyric valence ("reads")
  const lyrEmo = mood && mood[1] >= 0 ? EMO_NAMES[mood[1]] : null;
  const seenLive = !!(R.GIGS && R.GIGS.liveSongs && R.GIGS.liveSongs.indexOf(id) >= 0);
  const divergent = (audVal != null && lyrVal != null && Math.abs(audVal - lyrVal) >= 30);
  // shared with the album caption via the file-level _MED_* copies (see the note at the top).
  const reg = (mood && mood[4] != null) ? _MED_REG_VOCAB[mood[4]] : null;
  const regColor = reg ? `oklch(0.55 ${reg === 'neutral' ? 0 : 0.13} ${_MED_REG_HUES[reg] || 0})` : null;
  const bpm = f ? Math.round(f[7]) : 0;   // raw BPM straight from the dump — no remap to undo
  const totalMin = data.dur && data.plays ? Math.round(data.dur * data.plays / 60) : 0;
  const radar = f ? [{ label: "Energy", value: f[4] }, { label: "Tempo", value: bpmAxis(f[7]) }, { label: "Dance", value: f[8] }, { label: "Positive", value: f[5] }, { label: "Acoustic", value: f[6] }, { label: "Instr.", value: f[9] }] : null;
  const bars = f ? [["Energy", f[4]], ["Positivity", f[5]], ["Danceability", f[8]], ["Acousticness", f[6]], ["Liveness", f[11]], ["Instrumental", f[9]]] : null;
  const eP = f ? tastePctl("energy", f[4]) : null, vP = f ? tastePctl("valence", f[5]) : null;
  // "In your rotation, this track is…" — the audio axes where THIS song is a genuine outlier
  // against YOUR own distribution. Reworked 2026-07-07 (Fuad: a bare "top 26%" meant nothing):
  // tighter gate (≥85 / ≤15 pctile, so only real standouts speak) + comparative wording
  // ("faster than 88% of what you play"). `p` = share of your plays with a lower value on the axis.
  const tasteStandouts = (() => {
    if (!f) return [];
    // DIMS reworked 2026-08-27: zero-heavy axes (acoustic, dance, instr) used at-or-below CDF which
    // made a track with acoustic=8 rank above ~90% of the library — "more acoustic than 90%"
    // was a lie. Fix: tastePctlMid splits ties, and an absolute floor must clear before the hi
    // claim fires (acoustic >=40, instrumental >=70, danceable >=50; energy/valence/tempo omitted
    // as their distributions are well-spread). Valence words renamed: lyric side owns bright/dark
    // since the 2026-08-27 recalibration; these words describe the SOUND.
    const DIMS = [
      // plain adjectives only — the "more" now lives once on the right ("more than 88%"), so the
      // adjective column stays short and the bars line up in a row (Fuad 2026-07-14).
      { k: "energy",   i: 4, hi: "intense",      lo: "mellow" },
      { k: "valence",  i: 5, hi: "sunny",         lo: "sombre" },
      { k: "tempo",    i: 7, hi: "fast",           lo: "slow" },
      { k: "acoustic", i: 6, hi: "acoustic",       lo: null,  min: 40 },
      { k: "dance",    i: 8, hi: "danceable",      lo: null,  min: 50 },
      { k: "instr",    i: 9, hi: "instrumental",   lo: null,  min: 70 },
    ];
    const out = [];
    for (const d of DIMS) {
      // tempo is RAW BPM in the store now; AUDIO_DIST is bucketed 0..100, so fold it to the axis
      // before the percentile lookup. The `min` gates below are all on 0..100 axes, and tempo has
      // no min gate, so this conversion is the only place the change is felt here.
      const raw = d.k === "tempo" ? bpmAxis(f[d.i]) : f[d.i];
      const p = tastePctlMid(d.k, raw); if (p == null) continue;
      // TEMPO SANITY (2026-08-27, ゆきこさん: energy 94 yet "slow"): the dump's beat tracker
      // half-times songs with mixed passages, so a tempo claim must not contradict energy —
      // a frantic track is never "slow", a dead-calm one is never "fast". Suppress, don't fix:
      // we can't recover the true BPM, only refuse the absurd sentence.
      if (d.k === "tempo" && ((p <= 15 && f[4] >= 80) || (p >= 85 && f[4] <= 20))) continue;
      if (p >= 85 && d.hi && (d.min == null || raw >= d.min)) out.push({ phrase: d.hi, pct: p, ex: p - 50 });        // above most of your rotation
      else if (p <= 15 && d.lo) out.push({ phrase: d.lo, pct: 100 - p, ex: 50 - p }); // below most of it
    }
    return out.sort((a, b) => b.ex - a.ex).slice(0, 3);
  })();
  const sr = data.series, first = sr[0], last = sr[sr.length - 1], peak = sr.reduce((a, b) => b.p > (a ? a.p : 0) ? b : a, null);
  const kName = f ? keyName(f[13], f[14]) : "";
  const artAF = R.AUDIO && R.AUDIO[artistId];   // artist-level: [..7 pop, 8 followers ..]
  // mirror the artist "Sound DNA" stat grid — tempo → followers (7), but per-song where it differs.
  const attrs = f ? [
    { k: "tempo", v: bpm || "—", u: bpm ? " bpm" : "" },
    { k: "key", v: kName || "—" },
    { k: "loud", v: f[10] ? (f[10] / 10).toFixed(1) : "—", u: f[10] ? " dB" : "" },
    { k: "speech", v: f[12], u: "%" },
    { k: "live", v: f[11], u: "%" },
    { k: "pop", v: data.pop, u: "/100" },
    { k: "followers", v: artAF ? fmtK(artAF[8]) : "—", t: "the artist's Spotify followers" },
  ] : [];

  return (
    <div className="r-view tv-page">
      {/* Back button at page left ABOVE the cover — original home; both 2026-08-28 experiments
          reverted on the owner's call ("not over the cover" = regression). */}
      <button className="r-back" style={{ marginBottom: 6 }} onClick={() => go(data.albumId ? "album" : "explore", data.albumId || undefined)}>← {data.album || "explore"}</button>
      <div className="tv-head" style={{ display: "flex", gap: 26, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 24 }}>
        <GenCover hue={hue} name={data.title} image={data.cover} thumb={data.cover} size={132} radius={6} />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="r-kicker">Song{data.trackNo ? ` · track ${data.trackNo}` : ""}{data.dur ? ` · ${mmss(data.dur)}` : ""}{data.explicit ? " · explicit" : ""}</div>
          <h1 className="r-title" style={{ fontSize: data.title.length > 30 ? "clamp(22px,3vw,36px)" : data.title.length > 26 ? "clamp(26px,3.6vw,44px)" : data.title.length > 18 ? "clamp(30px,4.2vw,52px)" : "clamp(36px,5vw,64px)" }}>{data.title}<span className="dot">.</span></h1>
          <div style={{ color: "var(--ink-soft)", fontSize: 15, marginTop: 6 }}>
            {/* Both were bare pointers with no feedback. The ARTIST gets the same treatment as on
                album pages (accent + underline). The ALBUM gets a quieter one on Fuad's call —
                it sits at ink-soft and just lifts to full ink on hover, so the two links do not
                compete in the same line. */}
            by {known ? <b className="alb-artlink" onClick={() => go("artist", artistId)} title={`${data.artist} →`}>{data.artist}</b> : data.artist}
            {data.album && <> · <span className="tv-alblink" onClick={() => go("album", data.albumId)} title={`${data.album} →`}>{data.album}</span></>}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 13, flexWrap: "wrap", alignItems: "center" }}>
            <PreviewBtn id={id} hue={hue} artist={data.artist} title={data.title} album={data.album} />
            {seenLive && <span className="tv-seen" title="You've watched this performed live — it's in a setlist from a show you attended">🎤 Seen live</span>}
            <a className="r-extlink r-extlink-lf" href={`https://www.last.fm/music/${encodeURIComponent(data.artist)}/_/${encodeURIComponent(data.title)}`} target="_blank" rel="noopener noreferrer">last.fm ↗</a>
            <a className="r-extlink r-extlink-sp" href={`https://open.spotify.com/search/${encodeURIComponent(data.artist + " " + data.title)}`} target="_blank" rel="noopener noreferrer">Spotify ↗</a>
          </div>
        </div>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
          <div><div className="r-stat-n" style={{ fontSize: 34 }}>{fmt(data.plays)}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>plays</div></div>
          {totalMin > 0 && <div><div className="r-stat-n" style={{ fontSize: 34 }}>{totalMin >= 60 ? Math.round(totalMin / 60) + "h" : totalMin + "m"}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>listened</div></div>}
          {data.artistTracks > 1 && <div><div className="r-stat-n" style={{ fontSize: 34, color: "var(--accent)" }}>#{data.artistRank}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>of {data.artistTracks} by artist</div></div>}
          {data.pop > 0 && <div><div className="r-stat-n" style={{ fontSize: 34 }}>{data.pop}</div>
            <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>popularity</div></div>}
        </div>
      </div>

      {/* The subrow that sat here is retired (Fuad 2026-09-01).
            · "Next to everything you play, it's…" (tasteStandouts) is DISABLED for now on Fuad's
              call. Its derivation is left intact above, so restoring it is putting one block back.
            · Sounds/Reads MOVED into the Audio DNA card, at the foot of the bars — the same place
              album pages put it, so the two views read alike. */}

      {/* "what it's about" — real Genius blurb always; the bake-off model reads where present */}
      <BlurbSwitcher id={id} about={about} />

      {/* PILOT: the words-annotation overlay — sits with the reads, gated on words-layer.js carrying this id */}
      {/* words-layer pilot phased out 2026-08-27 (Fuad: "the reads all come from lyrics anyway") — component + data kept for possible repurpose */}
      {/* <TrackWords id={id} /> */}

      {f ? (
        <div className="tv-grid" style={{ display: "grid", gridTemplateColumns: "minmax(0,1.1fr) minmax(0,1fr)", gap: "var(--gap)", marginBottom: "var(--gap)" }}>
          <div className="r-card" style={{ padding: "16px 18px" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 6 }}><span className="lbl"><b>Audio DNA</b></span></div>
            {/* The 2026-08-28 flip REVERTED same day with the album block (the auto-sized label
                column collapsed its bars). Graph left / labels right restored; flex-start kept. */}
            <div className="tv-dna-row" style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div style={{ flex: "0 0 auto", width: 188 }} title="solid = this song · dashed = your average">
                <AudioRadar axes={radar} hue={hue} avg={radarLibAvg()} />
              </div>
              {/* same vertical rule the album DNA card carries — stretches to the taller column,
                  hidden below 600px where .tv-dna-row stacks (Fuad 2026-09-01) */}
              <div className="tv-dna-rule" aria-hidden="true" />
              <div style={{ flex: 1, minWidth: 170, display: "grid", gap: 8, alignContent: "start" }}>
                {bars.map(([label, v]) => (
                  <div key={label} style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                    <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>{label}</span>
                    <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: v + "%", background: `oklch(0.62 0.15 ${hue})` }} /></div>
                    <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{v}</span>
                  </div>
                ))}
                {/* Sounds/Reads at the foot of the bars — moved here 2026-09-01 so songs match
                    albums. Divider marks the shift: these two are a shared value-to-colour ramp,
                    not another hue-tinted DNA axis. */}
                {lyrVal != null && (
                  <div style={{ marginTop: 4, paddingTop: 10, borderTop: "1px solid var(--rule)", display: "grid", gap: 8 }}>
                  {/* Same three-column grid and xp-bar as the DNA bars directly above, so the two
                      pairs line up as one list (Fuad 2026-09-01: "in songs I want the same format
                      as it's in album"). Only the FILL differs — moodColor, not the track hue,
                      because these are a shared value-to-colour ramp rather than another
                      hue-tinted DNA axis.
                      NO .tv-mood CLASS. That rule draws a bordered, padded 520px card
                      (rotation-core.jsx ~L281) — right when this was a standalone panel in its own
                      subrow, wrong now that it is a continuation of the bar list. It was why the
                      song version still looked boxed next to the album's after the grid was
                      already matched. */}
                  <div style={{ display: "grid", gap: 8 }}>
                    {audVal != null && (
                      <div style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                        <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>Sounds</span>
                        <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: audVal + "%", background: moodColor(audVal) }} /></div>
                        <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{audVal}</span>
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "96px minmax(0,1fr) 26px", gap: 10, alignItems: "center" }}>
                      <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)" }}>Reads</span>
                      <div className="xp-bar" style={{ width: "100%" }}><div style={{ width: lyrVal + "%", background: moodColor(lyrVal) }} /></div>
                      <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right" }}>{lyrVal}</span>
                    </div>
                    {/* The consensus sentence + the axis help. Sized down to 9.5px mono to match the
                        album caption exactly — .tv-mood-note's own 12px belonged to the boxed panel
                        this used to live in. The class stays because .txt's flex and the help
                        chip's absolute positioning hang off it. */}
                    <div className="tv-mood-note r-mono" style={{ fontSize: 9.5, color: "var(--ink-soft)", marginTop: 2 }}>
                      <span className="txt">
                        {/* COPY MATRIX (Fuad 2026-08-27): on recalibrated rows the tone word must be
                            the whole-lyric REGISTER (reg), never the NRC word-count emotion (lyrEmo),
                            and the consensus sentence is recomputed from audVal vs the CURRENT lyrVal.
                            Rows without reg (legacy 4-element mood, or mark set but index missing) fall
                            back to the unmarked lyrEmo copy so 4-element rows still render correctly. */}
                        {(mood && mood[3] === 2 && reg)
                          ? <>Reads <b style={{ color: regColor }}>{reg}</b>; the sound carries it as triumph.</>
                          : (mood && mood[3] === 1 && reg)
                            ? (audVal == null
                                ? <>Reads <b style={{ color: regColor }}>{reg}</b>.</>
                                : (divergent
                                    ? (audVal > lyrVal
                                        ? <>Sounds bright, reads <b style={{ color: regColor }}>{reg}</b>.</>
                                        : <>Sounds heavy, reads <b style={{ color: regColor }}>{reg}</b>.</>)
                                    : <>Sound and words agree — <b style={{ color: regColor }}>{reg}</b>.</>))
                            : (audVal == null
                                ? (lyrEmo ? <>Lyric tone reads <b>{lyrEmo}</b>.</> : null)
                                : <>
                                    {divergent
                                      ? (audVal > lyrVal ? <>Bright sound, bleak words.</> : <>Heavy sound, hopeful words.</>)
                                      : <>Sound and words agree.</>}
                                    {lyrEmo ? <> Lyric tone reads <b>{lyrEmo}</b>.</> : null}
                                  </>)}
                        {/* The "calibrated" provenance chip and the ? help bubble were removed here
                            on Fuad's call (2026-09-01) — the row now carries the sentence alone,
                            matching the album caption. The scoring provenance still EXISTS and
                            still drives the copy: mood[3]===1 rows are the whole-lyric re-scores
                            and mood[3]===2 the cathartic ones, and the matrix above still branches
                            on both. It simply is not labelled on screen any more.
                            "cathartic" is the sibling chip and is deliberately left in place —
                            Fuad named calibrated and the question mark, not this one. */}
                        {mood && mood[3] === 2 && (
                          <span className="tv-mood-src" title="Reads furious, feels triumphant — the whole-lyric model rated this lyric's felt energy bright while its register stays dark, so the lexicon value was kept and the tension is named instead.">cathartic</span>
                        )}
                      </span>
                    </div>
                  </div>
                  </div>
                )}
              </div>
            </div>
            {attrs.length > 0 && <div style={{ marginTop: 13, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(62px, 1fr))", gap: 9, borderTop: "1px solid var(--rule)", paddingTop: 12 }}>
              {attrs.map(s => (
                <div key={s.k} title={s.t || ""}>
                  <div className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{s.k}</div>
                  <div style={{ fontSize: 13, marginTop: 1, whiteSpace: "nowrap" }}>{s.v}{s.u && <span style={{ fontSize: 9, color: "var(--ink-faint)" }}>{s.u}</span>}</div>
                </div>
              ))}
            </div>}
          </div>

          <div className="r-card" style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}><span className="lbl"><b>Where it sits</b></span></div>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <MiniQuadrant valence={f[5]} energy={f[4]} hue={hue} />
                <div style={{ fontSize: 12.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>
                  {(() => { const e = sitsWord(eP, "intense", "mellow"); return e && <div>More <b style={{ color: "var(--ink)" }}>{e.word}</b> than {e.pct}% of your plays.</div>; })()}
                  {(() => { const v = sitsWord(vP, "upbeat", "downbeat"); return v && <div>More <b style={{ color: "var(--ink)" }}>{v.word}</b> than {v.pct}% of them.</div>; })()}
                  <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", marginTop: 5 }}>valence × energy vs your library</div>
                </div>
              </div>
              {/* THEMES (pilot 2026-08-08, relocated here 2026-08-16 per Fuad) — reasoned from the
                  fable read, not the NRC lexicon. Stacked at the bottom of "Where it sits" behind a
                  hairline, matching how stacked sub-sections separate elsewhere in this view. */}
              {themes && themes.length > 0 && (
                <div style={{ marginTop: 12, borderTop: "1px solid var(--rule)", paddingTop: 11 }}>
                  <div className="r-mono" style={{ fontSize: 9, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 7 }}>Themes{themesAreML ? <span style={{ marginLeft: 6, opacity: .7 }}>· from lyrics</span> : null}</div>
                  {/* the ? help bubble that sat after these chips is gone (Fuad 2026-09-01, with
                      the Sounds/Reads one). Its copy moves to a hover title on the row, so the
                      explanation is still reachable without a glyph sitting in the chip flow. */}
                  <div className="tv-themes" style={{ margin: 0 }} data-ml={themesAreML}
                    title={themesAreML
                      ? "No close read exists for this song yet, so these come from the lyric-embedding layer — an 18-theme vocabulary scored by similarity, not reasoned. Treated as a placeholder until a read lands."
                      : "The threads the lyrics keep returning to, reasoned from a close read of the words rather than counted off a lexicon. The first is the song's spine; the rest are what it brushes against."}>
                    {themes.map(t => <span key={t} className="tv-theme">{t}</span>)}
                  </div>
                </div>
              )}
            </div>
            {sr.length > 0 && <div>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 4 }}><span className="lbl"><b>Your history</b></span>
                <span className="meta">{first.y === last.y ? first.y : `${first.y}–${last.y}`}</span></div>
              <Sparkline series={sr} hue={hue} />
              <div style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 6 }}>
                {first.y === last.y ? `All ${fmt(data.plays)} plays in ${first.y}.` : `First in ${first.y}, peaked ${peak.y} (${fmt(peak.p)}).`}
                {data.globalRank ? <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)" }}> · #{fmt(data.globalRank)} track all-time</span> : null}
              </div>
            </div>}
          </div>
        </div>
      ) : (
        <div className="r-card" style={{ padding: "16px 18px", marginBottom: "var(--gap)" }}>
          <div className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)" }}>No audio features or lyric read matched for this track.</div>
          {data.series.length > 0 && <div style={{ marginTop: 10 }}><Sparkline series={data.series} hue={hue} /></div>}
          {/* no audio features → no "Where it sits" card, so themes land here instead (2026-08-16) */}
          {themes && themes.length > 0 && (
            <div style={{ marginTop: 12, borderTop: "1px solid var(--rule)", paddingTop: 11 }}>
              <div className="r-mono" style={{ fontSize: 9, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 7 }}>Themes{themesAreML ? <span style={{ marginLeft: 6, opacity: .7 }}>· from lyrics</span> : null}</div>
              <div className="tv-themes" style={{ margin: 0 }}>
                {themes.map(t => <span key={t} className="tv-theme">{t}</span>)}
              </div>
            </div>
          )}
        </div>
      )}

      {(() => {
        // SIMILAR — the pilot that replaces "More from <album>". Deliberately NOT album-scoped: the
        // siblings list was reachable from the album page anyway, and this answers a question the
        // page could not ask before. Renders nothing when the track has no measured audio.
        // 8, not 6 (Fuad 2026-09-14). The two-per-artist cap inside similarTo still holds, so the
        // extra pair widens the field rather than letting one prolific neighbour take more of it.
        const sim = similarTo(id, 8);
        // \u2026then three by THEME, behind a hairline. Excludes everything `Similar` just listed, so the
        // second list is always three songs you have not already been offered on this page.
        // 4, not 3 (Fuad 2026-09-14). Measured before changing it: across a 273-track sample only
        // 0.4% of themed tracks cannot fill four slots under the one-per-artist cap, so the extra
        // row is almost never a thin one.
        const kin = themeKin(id, 4, new Set(sim.map(s => s.key)));
        if (!sim.length && !kin.length) return null;
        // the union of what the three picks actually share with this song — never a theme the query
        // does not carry, because themeKin only ever reports bits of the query's own mask
        const kinThemes = kin.length
          ? Array.from(new Set([].concat.apply([], kin.map(k => k.shared || [])))).slice(0, 3)
          : [];
        // a track with no media-index row keeps its slug rather than rendering blank
        const slugOf = (k) => { const i = k.indexOf("~"); return { a: k.slice(0, i), t: k.slice(i + 1) }; };
        const Row = (s, i) => {
          const parts = slugOf(s.key);
          const rec = (R.expById && R.expById[s.artist]) || (R.byId && R.byId[s.artist]) || null;
          const tTitle = s.title || parts.t;
          const tArtist = (rec && rec.name) || s.artistName || parts.a;
          // a theme pick says WHICH themes it shares on hover, so the claim is checkable against
          // the chips above rather than asserted
          const why = s.shared && s.shared.length ? "\nshares " + s.shared.join(" \u00b7 ") : "";
          return (
            <div key={s.key + i} className="r-track-row" onClick={() => go("track", s.key)} title={tTitle + " \u2014 " + tArtist + why + " \u2192"}
              style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 96px", gap: 10, alignItems: "center", padding: "4px 4px", cursor: "pointer", borderRadius: 4 }}>
              <span style={{ fontSize: 13, minWidth: 0, display: "flex", alignItems: "center", gap: 6, overflow: "hidden", whiteSpace: "nowrap" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{tTitle}</span>
                <LikedMark on={likedKey(s.key)} />
                <EngBar eng={engOf(s.key)} />
                <LiveMark on={seenLiveKey(s.key)} /></span>
              <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {tArtist}</span>
            </div>
          );
        };
        return (
          <div className="r-card" style={{ padding: "16px 18px" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}><span className="lbl"><b>Similar</b></span>
              <span className="meta">by sound, genre and mood</span></div>
            <div style={{ display: "grid", gap: 1 }}>{sim.map(Row)}</div>
            {/* the hairline + stacked sub-section idiom this view already uses for Themes inside
                "Where it sits" \u2014 same rule colour, same spacing, so it reads as one card. */}
            {kin.length > 0 && (
              <div style={{ marginTop: 12, borderTop: "1px solid var(--rule)", paddingTop: 11 }}>
                <div className="r-card-h" style={{ padding: 0, marginBottom: 6 }}>
                  <span className="lbl"><b>Same themes</b></span>
                  {/* name the themes being matched on. They are the query's OWN buckets, so this
                      line can be checked against the chips in "Where it sits" — which is exactly
                      what went wrong when this matched the embedding layer instead. */}
                  <span className="meta">{kinThemes.length ? kinThemes.join(" · ") : "by what they are about"}</span></div>
                <div style={{ display: "grid", gap: 1 }}>{kin.map(Row)}</div>
              </div>
            )}
          </div>
        );
      })()}

      {(() => {
        // PILOT: the song's biography — writers, cover status, cross-library versions (MB works)
        const b = window.ROTATION_TRACKBIO && window.ROTATION_TRACKBIO[id];
        if (!b) return null;
        return (
          <div className="r-card" style={{ padding: "16px 18px" }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}>
              <span className="lbl">The song itself{!b.own && b.w ? " · a cover" : ""}</span>
              <span className="meta">via MusicBrainz</span></div>
            <div style={{ display: "grid", gap: 7, fontSize: 13 }}>
              {b.w && <div><span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginRight: 8, letterSpacing: ".06em" }}>WRITTEN BY</span>{b.w.join(", ")}</div>}
              {b.also && b.also.length > 0 && (
                <div><span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginRight: 8, letterSpacing: ".06em" }}>ALSO IN YOUR LIBRARY BY</span>
                  {b.also.map(([s, n, ts], i) => (
                    // link straight to the counterpart's own version when we can key it;
                    // artist page only as fallback (Fuad: "hyperlink direct to the cover")
                    <React.Fragment key={s}>{i > 0 ? " · " : ""}<a onClick={() => ts ? go("track", s + "~" + ts) : go("artist", s)} style={{ cursor: "pointer", borderBottom: "1px dotted var(--ink-faint)" }}>{n}{ts ? " →" : ""}</a></React.Fragment>
                  ))}</div>
              )}
              {b.v > 1 && <div className="r-mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>{b.v} recorded versions exist on MusicBrainz (live takes included)</div>}
            </div>
          </div>
        );
      })()}

      {known && <div style={{ marginTop: 14 }}><button className="r-back" style={{ margin: 0 }} onClick={() => go("artist", artistId)}>more from {data.artist} →</button></div>}
    </div>
  );
}

Object.assign(window, { AlbumView, TrackView });
