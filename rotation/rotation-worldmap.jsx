// rotation-worldmap.jsx — the Map band (lives inside Overview). A pan/zoomable bubble map of where the music comes from
// (world-map.js). Toggle countries ⇄ cities; colour by dominant genre or the top artist's genre;
// ▶ play the years to watch the map shift; click a country to zoom into its cities; click any
// place for a detail blob (top artists/albums/songs + Sound DNA, from the lazy geo-detail.js).

// MapFlow — the taste-flow that doubles as the Map's genre filter, legend AND full taste-journey.
// Computed from the place-scoped EXPLORE set (a.yp over the years). Three lenses over the same river:
// genre families → a family's subgenres (both drive the map filter via setFilt) → the bands behind
// the current slice as ribbons (artist view; click opens the artist). markYi marks the active year.
function MapFlow({ artists, filt, setFilt, years, markYi, go }) {
  const R = window.ROTATION;
  // pin the streamgraph height to the families-view size so drilling into a genre (whose subgenre
  // count differs) never changes the flow's height and shoves row-2 of the map band down.
  const FLOW_H = Math.min(920, 500 + Math.max(0, R.FAMILIES.length - 10) * 30);
  const [hi, setHi] = React.useState(-1);
  const [view, setView] = React.useState("genre");   // genre | artist
  const { fam, sub } = filt;
  React.useEffect(() => { setHi(-1); }, [fam, sub, view]);
  // NO HOVER POPUP HERE (Fuad 2026-12-16: "we can disable the hover popup on the genres, that's not
  // the point"). One was added the same day to give the year and the figure under the pointer;
  // the chart is for the shape of the years, and lighting the band with its legend entry is the
  // whole of its hover. The native title on each band still carries its peak.

  // ─── SHAPE: volume ⇄ share (Fuad 2026-09-01) ────────────────────────────────────────────────
  // Same data, two readings. VOLUME is the flow as it has always drawn — one scale for every year,
  // so the stack swells and thins with how much you played and the eye reads AMOUNT. SHARE scales
  // each year to fill the height, squaring the chart into a rectangle so the eye reads PROPORTION:
  // what a year was made of regardless of how big it was. A quiet 2013 and a huge 2019 become
  // directly comparable, which is exactly what the volume view hides.
  //
  // ANIMATED, not switched. The two shapes share every point — only the vertical scale differs —
  // so lerping that scale slides each band from one reading into the other. It reads as the chart
  // stretching out to the frame, which is what it is: no path re-matching, no cross-fade.
  const [shareOn, setShareOn] = React.useState(false);
  const [normT, setNormT] = React.useState(0);
  const normRaf = React.useRef(0);
  React.useEffect(() => {
    const to = shareOn ? 1 : 0;
    const reduced = typeof window !== "undefined" && window.matchMedia
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || typeof requestAnimationFrame === "undefined") { setNormT(to); return; }
    let from = null;
    const DUR = 620, t0 = performance.now();
    const ease = (p) => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);   // in-out cubic
    const step = (now) => {
      const p = Math.min(1, (now - t0) / DUR);
      setNormT((cur) => { if (from === null) from = cur; return from + (to - from) * ease(p); });
      if (p < 1) normRaf.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(normRaf.current);
    normRaf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(normRaf.current);
  }, [shareOn]);
  const series = React.useMemo(() => {
    const sumBy = (keyOf) => {
      const m = new Map();
      for (const a of artists) {
        if (!a.yp) continue;
        const k = keyOf(a); if (k == null) continue;
        if (!m.has(k)) m.set(k, new Array(years.length).fill(0));
        const arr = m.get(k); years.forEach((y, i) => { arr[i] += a.yp[y] || 0; });
      }
      return m;
    };
    if (view === "artist") {   // the bands behind the current place ∩ genre slice
      const fn = sub != null ? (a => (a.sq || a.s).indexOf(sub) >= 0) : fam != null ? (a => a.fm ? a.fm.includes(fam) : a.s.some(si => R.SUBS[si] && R.SUBS[si].fam === fam)) : (() => true);
      const inSlice = artists.filter(a => a.yp && fn(a));
      const out = inSlice.slice().sort((a, b) => b.plays - a.plays).slice(0, 12)
        .map(a => ({ key: a.id, name: a.name, hue: a.hue, id: a.id, vals: years.map(y => a.yp[y] || 0) })).filter(s => s.vals.some(v => v > 0));
      return out;
    }
    if (fam != null) {
      const m = sumBy(a => (a.s.length && R.SUBS[a.s[0]] && R.SUBS[a.s[0]].fam === fam) ? a.s[0] : null);
      const fhue = (R.FAMILIES.find(f => f.i === fam) || {}).hue || 0;
      const arr = [...m.entries()];
      return arr.map(([si, vals], idx) => ({ key: si, name: R.SUBS[si].name, hue: (fhue + (idx - (arr.length - 1) / 2) * 17 + 360) % 360, sub: si, vals })).filter(s => s.vals.some(v => v > 0));
    }
    // GHOST-FAMILY FIX (Fuad 2026-08-27 #4: "Other" band with no artists behind it): this
    // aggregation used to key on the FIRST sub's family (a.s[0]) while the drill filters by
    // the canonical a.fm list — an artist whose stale first-sub mapped to Other fed plays
    // into a band whose drill then matched nobody. Key on fm[0] when present so every band
    // shown is drillable by construction; a.s[0] stays as the fallback for fm-less rows.
    const m = sumBy(a => (a.fm && a.fm.length) ? a.fm[0] : (a.s.length ? (R.SUBS[a.s[0]] && R.SUBS[a.s[0]].fam) : null));
    return R.FAMILIES.map(f => ({ key: f.i, name: f.family, hue: f.hue, fam: f.i, vals: m.get(f.i) || new Array(years.length).fill(0) })).filter(s => s.vals.some(v => v > 0));
  }, [artists, fam, sub, view, years, R]);

  // families → their subgenres → the bands within (drilling a subgenre also scopes the map to it);
  // artist ribbons open the artist
  const onPick = (s, i) => {
    if (view === "artist") { go && go("artist", s.id); return; }
    if (fam == null) setFilt({ fam: s.fam, sub: null });        // family → its subgenres
    else { setFilt({ fam, sub: s.sub }); setView("artist"); }   // subgenre → its bands (+ scope the map)
  };
  const famName = fam != null ? (R.FAMILIES.find(f => f.i === fam) || {}).family : null;
  const hasFlow = artists.filter(a => a.yp).length >= 2 && series.length >= 1;

  return (
    <div className="r-card" style={{ padding: "13px 16px 11px", background: "var(--bg-2)" }}>
      {/* mpf-head: at phone width the breadcrumb takes a row of its own and the two segments share
          the next, instead of the title wrapping over the buttons (2026-12-16) */}
      <div className="mpf-head" style={{ display: "flex", alignItems: "center", gap: "6px 10px", marginBottom: 6, flexWrap: "wrap" }}>
        <div className="r-mono mpf-crumb" style={{ fontSize: 11, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 2, flex: "1 1 120px", minWidth: 0 }}>
          <span style={{ cursor: "pointer", color: fam == null ? "var(--ink)" : "var(--accent)" }} onClick={() => { setFilt({ fam: null, sub: null }); setView("genre"); }}>all genres</span>
          {fam != null && <><span style={{ margin: "0 7px", color: "var(--ink-faint)" }}>›</span><span style={{ cursor: "pointer", color: sub == null && view === "genre" ? "var(--ink)" : "var(--accent)" }} onClick={() => { setFilt({ fam, sub: null }); setView("genre"); }}>{famName}</span></>}
          {sub != null && <><span style={{ margin: "0 7px", color: "var(--ink-faint)" }}>›</span><span style={{ cursor: "pointer", color: view === "genre" ? "var(--ink)" : "var(--accent)" }} onClick={() => setView("genre")}>{R.SUBS[sub].name}</span></>}
        </div>
        <div className="r-seg r-seg-sm">
          {[["genre", fam != null ? "subgenres" : "genres"], ["artist", "bands"]].map(([k, lbl]) =>
            <button key={k} data-on={view === k} onClick={() => setView(k)}>{lbl}</button>)}
        </div>
        {/* shape toggle — what the height MEANS, independent of which series are shown */}
        <div className="r-seg r-seg-sm" title="volume: height is how much you played · share: every year fills the frame, so you read proportion">
          {[[false, "volume"], [true, "share"]].map(([v, lbl]) =>
            <button key={lbl} data-on={shareOn === v} onClick={() => setShareOn(v)}>{lbl}</button>)}
        </div>
      </div>
      {hasFlow
        ? <div className="mpf-well">
            <StreamGraph series={series} years={years} hi={hi} setHi={setHi} onPick={onPick} clickable={true} markYi={markYi} fixedH={FLOW_H} faint normT={normT} labelPx={7} />
          </div>
        : <div style={{ padding: 18, minHeight: 224, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 11 }}>not enough placed artists here for a flow.</div>}
      {hasFlow && <>
        {/* Legend well. The FLOOR (46px) is the 2026-07-05 rule: fewer series must not shrink the
            whole map/flow row. The CEILING is what was actually capping the legend — it was a flat
            `height: 46px`, so removing the hint line below it freed space the well could never use
            (Fuad 2026-08-24). min/max instead: it now grows into the line the hint gave back —
            one more row of swatches, net-zero to the card's height — and scrolls past that. */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", marginTop: 8,
          minHeight: 46, maxHeight: 66, overflowY: "auto",
          alignContent: "flex-start", scrollbarWidth: "thin" }}>
          {series.map((s, i) => (
            <div key={s.key} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(-1)} onClick={() => onPick(s)}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", opacity: hi < 0 || hi === i ? 1 : 0.4, transition: ".15s" }}>
              {/* hollow at rest, filled on hover — the same register as the flow bands (Fuad
                  2026-08-22: legend fills go hollow, hover restores the solid) */}
              <span style={{ width: 9, height: 9, borderRadius: 2, transition: "background .15s",
                background: hi === i ? `oklch(0.62 0.16 ${s.hue})` : `oklch(0.62 0.16 ${s.hue} / .14)`,
                boxShadow: `inset 0 0 0 1.5px oklch(0.62 0.16 ${s.hue})` }} />
              {/* short family names in the LEGEND only (Fuad 2026-08-20) — the bands themselves keep
                  the full name; this swatch list is the bit that wraps to several rows on a phone.
                  famShort falls through unchanged for anything not in the map, subgenres included,
                  so the ellipsis stays as the backstop for genuinely long names. */}
              <span style={{ fontSize: 11, color: "var(--ink-soft)" }}>{(n => n.length > 22 ? n.slice(0, 20) + "…" : n)(famShort(s.name))}</span>
            </div>
          ))}
        </div>
        {/* the "click a genre to drill into its subgenres" hint used to sit here. Removed
            2026-08-24: on a 1536px viewport it cost a line the genre bands needed, and the
            affordance is already carried by the cursor and the breadcrumb above. */}
      </>}
    </div>
  );
}

function MapView({ go, embedded, extYear, onYear, calPeriod, onStats, calSlot, statSlot, initFilter, onFilter, onClearPeriod }) {
  const R = window.ROTATION;
  const G = R.INSIGHTS.GEOGRAPHY;
  const cityPts = G.cityPoints || [];
  const geoYears = G.geoYears || [];
  const FAMHUE = React.useMemo(() => { const m = {}; R.FAMILIES.forEach(f => m[f.i] = f.hue); return m; }, [R]);
  const _if = initFilter || {};   // seeded from the Overview hash (genre + mode + place)
  // THE PLACE ROUND-TRIPS TOO (2026-12-16): a picked country or city used to be transient, so a
  // reload or a shared link silently dropped it while keeping the genre. _ip = {c, ci} from the
  // hash: c = the focused country's code, ci = "CODE|City" for a picked city.
  const _ip = _if.place || {};

  const [world, setWorld] = React.useState(window.ROTATION_WORLD || null);
  const [worldGone, setWorldGone] = React.useState(false);   // world-map.js settled with no data (audit B2 2026-09-22)
  const [mode, setMode] = React.useState(_if.mode || "country");   // countries are the default lens (Fuad, 2026-07-16)
  const [colorBy, setColorBy] = React.useState("dominant"); // dominant | top
  const [focus, setFocus] = React.useState(_ip.c || null);
  const [yearIdx, setYearIdx] = React.useState(null);       // null = all-time
  // the Overview calendar rail scrubs the map's year from outside. Deliberately does NOT call
  // onYear: this is the inbound half of the sync, and echoing it back would loop.
  React.useEffect(() => {
    if (extYear == null) return;
    const i = geoYears.indexOf(extYear);
    if (i >= 0) setYearIdx(i);
  }, [extYear]);
  // Outbound half (Fuad 2026-09-13): the map used to take a year from the calendar but never give
  // one back, so scrubbing the map left the rail sitting on a different year. Every USER-driven
  // year change goes through here, which reports upward; the effect above stays silent, so the
  // two directions cannot chase each other.
  const pickYear = React.useCallback((i) => {
    setYearIdx(i);
    if (onYear) onYear(i == null ? null : geoYears[i]);
  }, [onYear, geoYears]);
  const [playing, setPlaying] = React.useState(false);
  const [hi, setHi] = React.useState(null);
  const [sel, setSel] = React.useState(_ip.ci ? { kind: "city", key: _ip.ci } : _ip.c ? { kind: "country", key: _ip.c } : null);
  const [pane, setPane] = React.useState("artists");
  const [filt, setFilt] = React.useState(_if.filt || { fam: null, sub: null }); // genre pivot: size every place by this genre
  // report the serializable filter (genre + mode + place) up so the Overview can put it in the URL
  React.useEffect(() => {
    if (onFilter) onFilter({ mode, filt, place: (focus || (sel && sel.kind === "city")) ? { c: focus || null, ci: sel && sel.kind === "city" ? sel.key : null } : null });
  }, [mode, filt, focus, sel]);
  // The results count is no longer chosen by hand (Fuad 2026-09-13: the 10/50 segment is gone). It
  // is set once from the viewport, because the right number is a function of how much room the page
  // has: a phone buries everything under the results, a 2k display leaves the band looking empty.
  // Read once at mount on purpose — a starting size, not a live responsive binding, so the count
  // never changes under the reader mid-scroll. The old rot-ov-results-n preference is now unused.
  const [limit] = React.useState(() => {
    try {
      if (window.matchMedia("(min-width: 2000px)").matches) return 50;   // 2k and wider
      if (window.matchMedia("(max-width: 760px)").matches) return 10;    // phones
    } catch (e) {}
    return 25;                                                          // ordinary desktop
  });
  // "show 25 more" rides ON TOP of the viewport baseline rather than replacing it. Transient by
  // design: a new filter or a new slice starts over.
  const [extra, setExtra] = React.useState(0);
  const shownN = limit + extra;
  React.useEffect(() => { setExtra(0); }, [limit, pane, mode, sel, focus, yearIdx, filt.fam, filt.sub, calPeriod]);
  const [disp, setDisp] = React.useState("list"); // results display for artists: list ⇄ cover grid
  // albums + songs list/grid toggle, persisted separately
  const [resView, setResView] = React.useState(() => {
    try { const v = localStorage.getItem("rot-ov-results-view"); if (v === "grid" || v === "list") return v; } catch (e) {}
    return "list";
  });
  const setResViewPersist = (v) => { setResView(v); try { localStorage.setItem("rot-ov-results-view", v); } catch (e) {} };
  const [adetail, setADetail] = React.useState(window.ROTATION_ADETAIL || null); // lazy tracks/albums for the long tail
  // artist-x.js — the KEPT artists' own top albums/songs and their `origin`, split out of
  // music-rest.js by the 2026-09-22 audit (B1). This band is the only reader outside the artist
  // page, and it reads exactly two things: resultMedia's kept-artist branch (topAlbums/topTracks,
  // the mirror of adetail's tail branch right beside it) and periodPlaces' origin fallback —
  // kept records carry NO co/ci, so origin is their only place field, while EXPLORE rows carry
  // co/ci directly and are unaffected. ON DEMAND, NOT AT MOUNT: unlike adetail (idle-warmed just
  // below, because its counts are load-bearing from the first report), neither of these surfaces
  // until the reader engages the map — the albums/songs pane, or a slice/period that makes the
  // filtered counts visible (the Overview tiles fall back to lifetime totals while `active` is
  // false). So the 880 KB gz stays off the landing page entirely unless it is asked for, which is
  // the whole point of the split. axReady = SETTLED (landed or failed); it re-runs the two memos.
  const [axReady, setAxReady] = React.useState(() => !!(R && R._artistXLoaded));
  const ensureArtistXHere = React.useCallback(() => {
    if (window.ensureArtistX) window.ensureArtistX(() => setAxReady(true));
  }, []);
  // song→album cover lookup: if ROTATION_MEDIA is already loaded, build a title+artist keyed map
  // so each song row can show its album cover instead of the artist/generative cover. Falls back
  // to artist art when the media-index isn't loaded or the track isn't found in it.
  // media index loaded here explicitly (covers were hit-or-miss before) + an ALBUM cover map —
  // album tiles had no cover source at all (Fuad 2026-07-14)
  const [mediaReady2, setMediaReady2] = React.useState(!!window.ROTATION_MEDIA);
  // ON THE ALBUMS/SONGS PANE, NOT AT MOUNT (2026-12-16): the only thing this 7.6 MB file feeds in
  // the band is cover art on the albums and songs rows — the artists list the page opens on never
  // reads it, yet it was fetched on every visit to Overview. The pane buttons call ensureMediaHere;
  // rows render on generated covers for the moment it takes to land, then pick up the real ones.
  const ensureMediaHere = React.useCallback(() => {
    if (!window.ROTATION_MEDIA) window.ensureShard("media-index.js", "ROTATION_MEDIA", () => setMediaReady2(true));   // audit B2 2026-09-22 — one tag, shared with every other media-index site
  }, []);
  const songAlbumCover = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.tracks || !M.albums || !M.artists) return {};
    const out = {};
    for (const t of M.tracks) {
      const cover = M.albums[t[3]] && M.albums[t[3]][6];
      if (cover) out[t[0] + "\x00" + M.artists[t[1]]] = cover;
    }
    return out;
  }, [adetail, mediaReady2]);
  const albumCoverMap2 = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.albums || !M.artists) return {};
    const out = {};
    for (const al of M.albums) if (al[6]) out[al[0] + "\x00" + M.artists[al[1]]] = al[6];
    return out;
  }, [adetail, mediaReady2]);
  const [view, setView] = React.useState({ s: 1, x: 0, y: 0 });
  const svgRef = React.useRef(null);
  const gRef = React.useRef(null);
  const viewRef = React.useRef(view);   // live view during a gesture (avoids a React re-render per frame)
  const drag = React.useRef(null);
  const ptrs = React.useRef(new Map());
  const pinch = React.useRef(null);
  const moved = React.useRef(false);
  // 2026-09-22 (audit B6) — TOUCH READOUT. The bubbles hovered on mouseEnter and opened on click,
  // which on a finger collapsed into one event: a tap flew straight into the country and the line
  // above the map — flag, name, plays, artist count — was unreadable on a phone, though it is the
  // only place those numbers appear before you commit. Touch now gets the two moves a mouse has:
  // the first tap READS the bubble (the hover equivalent, pinned), a second tap on the same bubble
  // OPENS it. ptrKind says which device the click came from (set on the svg's pointerdown, which
  // bubbles from the circle and always precedes the click); tapRead remembers which bubble a
  // finger has already read. Mouse passes through both refs untouched — one click, same as ever.
  const ptrKind = React.useRef("mouse");
  const tapRead = React.useRef(null);
  const tapPt = React.useRef(null);   // where the finger actually landed (see onMapTap)
  React.useEffect(() => { viewRef.current = view; }, [view]);
  // Pan/zoom by writing the <g> transform directly each frame — re-rendering the whole map (land +
  // bubbles) on every pointermove crashes mobile browsers (GPU/memory). We commit to React state once
  // on gesture end so bubble sizes (r/√s) and stroke widths re-derive.
  const applyView = (raw) => { const v = clampView(raw); viewRef.current = v; const g = gRef.current; if (g) g.setAttribute("transform", `translate(${v.x} ${v.y}) scale(${v.s})`); };
  const commitView = () => { if (moved.current) setView(viewRef.current); };

  // ── cursor FISHEYE ─────────────────────────────────────────────────────────
  // Subtle proximity enlargement of the nearest bubbles, mirroring TourMap's useTourMapNav in
  // rotation-views3.jsx (~L2160, the canonical copy): pointermove → rAF → for each bubble compute
  // an eased k in [1, FISH_MAXK] within ~R_PX screen px, write the r attribute from the UNSCALED
  // base (data-r0). Each bubble's on-screen radius already = r0 / s^0.8, so the fisheye writes
  // r = (r0 / s^0.8) * k — growth stays constant on screen at any zoom. Paused during any pan/pinch
  // gesture (drag/pinch/ptrs) so it never fights the transform write. No hover readout (that stays
  // the existing hb text above the map). Reads live viewRef so it survives mid-gesture.
  const fishRaf = React.useRef(0);
const mpRadExp = (s) => 0.8 + 0.15 * Math.min(1, (s - 1) / 5);   // bubbles shrink further when deep-zoomed (Fuad 2026-07-12)
  const FISH_R_PX = 45, FISH_MAXK = 1.22;
  // Two transition modes for the bubbles (Fuad 2026-07-15 — the size/colour morphs stopped firing
  // after the first hover because reset left transition="" forever): IDLE animates r on a data
  // change (year scrub / mode); FISH turns r off so the cursor fisheye drives r per frame without
  // lag. fishOn flips them ONCE per engage/reset instead of every frame.
  const FISH_TR = "fill .5s, fill-opacity .12s";
  const IDLE_TR = "r .6s cubic-bezier(.3,.8,.3,1), fill .5s, fill-opacity .12s";
  const fishOn = React.useRef(false);
  const resetFisheye = () => { const el = svgRef.current; if (!el) return; const s = viewRef.current.s; for (const c of el.querySelectorAll(".mp-bub")) { const r0 = +c.dataset.r0; if (r0) { c.style.transition = IDLE_TR; c.setAttribute("r", (r0 / Math.pow(s, mpRadExp(s))).toFixed(3)); } } fishOn.current = false; };
  const runFisheye = (cx, cy) => {
    const el = svgRef.current; if (!el) return;
    // never during a gesture (pan/pinch) — the transform write owns the frame then
    if (drag.current || pinch.current || ptrs.current.size > 0) return;
    if (fishRaf.current) return;
    fishRaf.current = requestAnimationFrame(() => {
      fishRaf.current = 0;
      const rect = el.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      if (cx < rect.left || cx > rect.right || cy < rect.top || cy > rect.bottom) { resetFisheye(); return; }
      const v = viewRef.current;
      // client px → svg viewBox units → model (pre-transform) units the data-cx/cy live in
      const sx = (cx - rect.left) / rect.width * W, sy = (cy - rect.top) / rect.height * Hh;
      const mvx = (sx - v.x) / v.s, mvy = (sy - v.y) / v.s;
      // fisheye radius: FISH_R_PX screen px → viewBox units (W/rect.width) → model units (÷s)
      const rr = FISH_R_PX * (W / rect.width) / v.s;
      const inv = 1 / rr, sk = 1 / Math.pow(v.s, mpRadExp(v.s));
      const bubs = el.querySelectorAll(".mp-bub");
      if (!fishOn.current) { for (const c of bubs) c.style.transition = FISH_TR; fishOn.current = true; }  // r off while the fisheye drives
      for (const c of bubs) {
        const bx = +c.dataset.cx, by = +c.dataset.cy, r0 = +c.dataset.r0;
        if (!r0) continue;
        const dnorm = Math.hypot((bx - mvx) * inv, (by - mvy) * inv);   // 0 at cursor, 1 at edge
        const k = dnorm >= 1 ? 1 : 1 + (FISH_MAXK - 1) * (1 - dnorm) * (1 - dnorm);
        c.setAttribute("r", (r0 * sk * k).toFixed(3));
      }
    });
  };
  React.useEffect(() => () => { if (fishRaf.current) cancelAnimationFrame(fishRaf.current); }, []);

  // audit B2 2026-09-22 (4.3 + 4.4): "rotation-world-js" here vs "wm-lazy" on the gigs map meant
  // the guard never held across the two routes, and no onerror meant the band never drew when
  // world-map.js 404'd. One canonical tag, and worldGone names the miss in the gate below.
  React.useEffect(() => window.ensureShard("world-map.js", "ROTATION_WORLD", () => {
    const G = window.ROTATION_WORLD; if (G) setWorld(G); else setWorldGone(true);
  }), []);
  // long-tail tracks/albums, so the results work without picking a place. audit B2 2026-09-22:
  // ensureShard also closes the hole where an EXISTING tag got no listener at all — the second
  // caller (the pane button after the idle prefetch) then waited on an event already fired.
  // adSettled = artist-detail.js has landed OR failed. While it has not, a slice's album/song
  // counts are missing every tail artist, so onStats reports them as null (pending) rather than
  // as a short number.
  const [adSettled, setAdSettled] = React.useState(() => !!window.ROTATION_ADETAIL);
  const ensureADetail = () => { window.ensureShard("artist-detail.js", "ROTATION_ADETAIL", () => { setADetail(window.ROTATION_ADETAIL || null); setAdSettled(true); }); };
  // ON DEMAND, NOT AT IDLE (2026-12-16): the 2026-09-21 idle prefetch still pulled 3.9 MB on every
  // open of Overview, though unfiltered nothing on screen reads it — the strip shows lifetime
  // totals while `active` is false. What it feeds is resultMedia's tail-artist albums/songs, which
  // surface only on the albums/songs pane or as a slice's album/song tiles. So it now loads on the
  // same trigger as artist-x below (any slice going active) and from the pane buttons.
  // artist-x on demand (audit 2026-09-22, B1): the moment a place/genre/year/period slice goes
  // active, resultMedia's albums/songs counts start being SHOWN (the Overview tiles switch off
  // their lifetime fallback) and periodPlaces starts ringing origins — both of which need the
  // kept artists' heavy fields. Until then nothing on screen depends on them, so nothing is
  // fetched. The albums/songs pane buttons ensure it too, beside ensureADetail.
  React.useEffect(() => {
    if (axReady && adSettled) return;
    if (sel || focus || filt.fam != null || filt.sub != null || yearIdx != null) { if (!axReady) ensureArtistXHere(); if (!adSettled) ensureADetail(); }
    else if (calPeriod && !axReady) ensureArtistXHere();   // a period's albums/songs come from calendar-detail, so it needs no artist-detail
  }, [axReady, adSettled, sel, focus, filt.fam, filt.sub, yearIdx, calPeriod, ensureArtistXHere]);
  // calendar-detail.js (3.5 MB) — read only when a day/week/month is picked. It used to be warmed
  // at idle by the calendar rail on every visit; since 2026-12-16 it loads on the pick itself (or
  // on a seeded period from the URL), and cdState tells the Results to say it is fetching rather
  // than show the unfiltered list under a period header. "gone" = the file failed to load.
  const [cdState, setCdState] = React.useState(() => window.ROTATION_CAL_DETAIL ? "ready" : "idle");
  // The ensureShard unsubscribe is deliberately not returned as the cleanup: setCdState("loading")
  // re-runs this effect, and unsubscribing then would drop the very listener that ends the wait.
  React.useEffect(() => {
    if (!calPeriod || cdState !== "idle") return;
    setCdState("loading");
    window.ensureShard("calendar-detail.js", "ROTATION_CAL_DETAIL", () => setCdState(window.ROTATION_CAL_DETAIL ? "ready" : "gone"));
  }, [calPeriod, cdState]);
  const avg = React.useMemo(() => { const ks = ["energy", "valence", "acoustic", "tempo", "dance", "instr"]; return ks.map(k => R.ARTISTS.reduce((s, x) => s + x.audio[k], 0) / R.ARTISTS.length); }, []);
  React.useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setYearIdx(i => { const n = (i == null ? 0 : i + 1); if (n >= geoYears.length) { setPlaying(false); return geoYears.length - 1; } return n; }), 1100);
    return () => clearInterval(t);
  }, [playing, geoYears]);
  // While the year animation runs, keep the calendar rail on the year being shown. Reported from
  // an effect rather than from inside the setYearIdx updater: React may invoke an updater more
  // than once, and a parent setState from inside one is a side effect in the wrong place.
  React.useEffect(() => {
    if (!playing || !onYear || yearIdx == null) return;
    onYear(geoYears[yearIdx]);
  }, [playing, yearIdx]);
  const W = world ? world.w : 1000, Hh = world ? world.h : 500;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // ZOOM DEPTH (Fuad 2026-08-31: "allow to zoom in closer, especially when in cities' view").
  // The interactive ceiling was 14 and the country fly-in 12. 14x shows ~26° of longitude — wide
  // enough that two cities in the same country sit almost on top of each other, which is the wrong
  // resting place for a view whose whole point is cities. MAXZ 60 gives ~6°, roughly 400km across
  // at European latitudes, so a country's scene reads as separate dots.
  //   FRAME_MAXZ is separate and lower on purpose: it only has to FIT a country, and the bbox
  // helper already floors a country at 8 map units, so no bbox ever asks for more than ~39. At the
  // old 12 the fly-in under-zoomed nearly every European country (Poland wanted 19.5, the
  // Netherlands 39.1); 40 lets every one of them frame at its natural size, and landing closer is
  // what makes the deeper interactive ceiling reachable rather than a thing you have to grind to.
  //   The limit past this is DATA, not interaction: world-map.js land paths are integer
  // coordinates, so the coastline is quantised to ~40km and cannot be zoomed into meaningfully.
  // coastFade retires the outline before the staircase becomes the loudest thing on screen.
  const MAXZ = 60, FRAME_MAXZ = 40;
  // A THUMB DRIFTS (2026-12-21, Fuad: "pressing on mobile still doesn't fire the way it should").
  // Zoomed in, one finger pans the map, and the pan used to start on the first pointermove: a tap
  // that drifted 2px dragged the map out from under itself and was then thrown away as a drag
  // (measured: 3 of 4 drifting taps on a city did nothing). A finger now has to travel TAP_SLOP
  // screen px before the pan begins; the pan then starts from where it crossed, so nothing jumps.
  const TAP_SLOP = 10;
  const coastFade = (s) => clamp(1 - (s - 14) / 16, 0, 1);
  // Panning has never been bounded. At 14x drifting into blank space was survivable; at 60x it is
  // easy and there is no reset button outside the focused view, so hold the pan to keep the map
  // covering all but a slim margin of the frame. s >= 1 always, so the map is never smaller than
  // the viewport and this range is never empty.
  const PAN_SLACK = 0.15;
  const clampView = (v) => {
    const mx = W * PAN_SLACK, my = Hh * PAN_SLACK;
    return { s: v.s, x: clamp(v.x, W - W * v.s - mx, mx), y: clamp(v.y, Hh - Hh * v.s - my, my) };
  };
  const toSvg = (cx, cy) => { const el = svgRef.current; if (!el) return [W / 2, Hh / 2]; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return [W / 2, Hh / 2]; return [(cx - r.left) / r.width * W, (cy - r.top) / r.height * Hh]; };
  React.useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const onWheel = (e) => { e.preventDefault(); setViewAnim(false); const [sx, sy] = toSvg(e.clientX, e.clientY); setView(v => { const ns = clamp(v.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 1, MAXZ); return clampView({ s: ns, x: sx - (sx - v.x) / v.s * ns, y: sy - (sy - v.y) / v.s * ns }); }); };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [world]);
  const onDown = (e) => {
    setViewAnim(false);   // dragging must be instant, not eased
    ptrKind.current = e.pointerType;   // audit B6 2026-09-22 — a bubble's click needs to know
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = false;
    tapPt.current = { x: e.clientX, y: e.clientY };
    if (ptrs.current.size === 1) drag.current = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y }; // mouse, or one finger when zoomed
  };
  // grab the pointer once a real drag/pinch starts (not on a tap — that would steal the bubble's click);
  // capture keeps moves flowing and suppresses pointerleave once the gesture crosses the map's edge
  const capture = (e) => { if (!moved.current) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {} } };
  const onMove = (e) => {
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...ptrs.current.values()];
    if (pts.length >= 2) {                    // two-finger pinch-zoom (one finger still scrolls the page)
      e.preventDefault(); capture(e); moved.current = true;
      const [a, b] = pts, dist = Math.hypot(a.x - b.x, a.y - b.y), mx2 = (a.x + b.x) / 2, my2 = (a.y + b.y) / 2;
      if (pinch.current) { const [sx, sy] = toSvg(mx2, my2), ratio = dist / pinch.current; const v = viewRef.current; const ns = clamp(v.s * ratio, 1, MAXZ); applyView({ s: ns, x: sx - (sx - v.x) / v.s * ns, y: sy - (sy - v.y) / v.s * ns }); }
      pinch.current = dist; drag.current = null; return;
    }
    pinch.current = null;
    // mouse pans always; a single finger pans only when zoomed in (otherwise the page scrolls)
    if (drag.current && (e.pointerType === "mouse" || viewRef.current.s > 1)) {
      const el = svgRef.current; if (!el) return;
      if (e.pointerType !== "mouse" && !drag.current.live) {   // still inside the tap's slop: not a pan yet
        if (Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) < TAP_SLOP) return;
        drag.current = { x: e.clientX, y: e.clientY, vx: viewRef.current.x, vy: viewRef.current.y, live: true };
      }
      if (e.pointerType !== "mouse" && e.cancelable) e.preventDefault();
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      const dx = (e.clientX - drag.current.x) / r.width * W, dy = (e.clientY - drag.current.y) / r.height * Hh;
      if (Math.abs(dx) + Math.abs(dy) > 3) { capture(e); moved.current = true; }
      applyView({ s: viewRef.current.s, x: drag.current.vx + dx, y: drag.current.vy + dy });
      return;
    }
    // no active gesture → the cursor fisheye owns the move (mouse only; touch has no hover)
    if (e.pointerType === "mouse") runFisheye(e.clientX, e.clientY);
  };
  const onUp = (e) => {
    if (e && e.pointerId != null) ptrs.current.delete(e.pointerId); if (ptrs.current.size < 2) pinch.current = null; if (ptrs.current.size === 0) { drag.current = null; commitView(); }
    // 2026-09-22 (audit B6) — a finger that lands on open water releases the pinned readout and the
    // "already read" arming with it, so the next tap on a bubble reads it rather than flying to it.
    // Guarded on the target: a bubble's own pointerup bubbles through here too.
    // (the release of the pinned readout that lived here moved to onMapTap, which runs on the click
    // that follows — see there)
  };
  // A FINGER PICKS THE NEAREST PLACE (2026-12-16, Fuad: "there were some issues clicking on a country
  // on mobile"). At phone width the map is 310px wide and its 80 country bubbles are, measured, 2.6
  // to 19.8px across — 78 of them under 12px, the median 2.8px. Only a tap landing exactly on a
  // bubble counted; anything else fell on the land, which is one shape with no country in it, and
  // did nothing. A tap that misses now goes to the bubble whose edge is nearest, within a thumb's
  // reach (TAP_REACH px); the bubble already read keeps first claim on the second tap, so "tap
  // again to zoom in" does not jump to a neighbour in a cluster. The same two steps as a direct
  // hit: first tap reads, second opens. Mouse is untouched — a click on open water is still a no-op.
  // This runs on CLICK, not pointerup: a finger's pointerleave fires between the two and clears the
  // readout (see onLeave), so anything pinned on pointerup would be wiped a moment later.
  const TAP_REACH = 26;
  const tapBubble = (b) => {
    if (ptrKind.current === "touch" && tapRead.current !== b.key) { tapRead.current = b.key; setHi(b.key); return; }
    tapRead.current = null;
    openBubble(b);
  };
  const onMapTap = (e) => {
    if (ptrKind.current !== "touch" || moved.current) return;
    const el = svgRef.current; if (!el) return;
    // EVERY finger tap is picked here, from the tap POINT (2026-12-21) — a tap that lands on a bubble
    // included (its own onClick stands aside for touch). The element under the finger was the wrong
    // judge: small bubbles are drawn over big ones, so a tap dead centre on the United Kingdom
    // opened Ireland, and one on Los Angeles opened Inglewood. Inside several bubbles at once, the
    // one whose centre is nearest in its own radii wins (centre of the UK: UK; centre of Ireland:
    // Ireland). Outside them all, the nearest edge within TAP_REACH, as before.
    // The bubble already read keeps the second tap only when that tap is on it, or within HOLD_REACH
    // of it with no other bubble under the finger. It used to keep any tap within TAP_REACH, so
    // after reading Germany a tap on Poland opened Germany.
    // The point is the POINTERDOWN's, never the click's: a phone browser "adjusts" a tap onto the
    // nearest small clickable thing before it dispatches the click (measured in Chrome: finger at
    // x 169 on the United Kingdom, click delivered at x 165 on Ireland), so the click's own
    // coordinates are already the wrong answer.
    const HOLD_REACH = 10;
    const px = tapPt.current ? tapPt.current.x : e.clientX, py = tapPt.current ? tapPt.current.y : e.clientY;
    let best = null, inside = null, held = null;
    for (const c of el.querySelectorAll(".mp-bub")) {
      const r = c.getBoundingClientRect(); if (!r.width) continue;
      const rad = r.width / 2, d = Math.hypot(r.left + rad - px, r.top + r.height / 2 - py), edge = d - rad;
      if (edge > TAP_REACH) continue;
      const key = c.getAttribute("data-key");
      if (key === tapRead.current) held = { key, edge };
      if (edge <= 0 && (!inside || d / rad < inside.f)) inside = { key, f: d / rad };
      if (!best || edge < best.edge) best = { key, edge };
    }
    const keep = held && (held.edge <= 0 || (held.edge <= HOLD_REACH && !inside));
    const key = keep ? held.key : inside ? inside.key : (best && best.key);
    const b = key != null ? bubbles.find(q => String(q.key) === key) : null;
    if (b) tapBubble(b); else { tapRead.current = null; setHi(null); }   // open water: let go of the readout
  };
  // only clear hover on leave — never drop an active drag/pinch (pointer capture keeps the gesture
  // alive past the edge; the window pointerup/cancel handler below does the real cleanup on release)
  // Deliberately NOT guarded against touch (audit B6, 2026-09-22): a finger's pointerleave fires on
  // release, but the compatibility click is dispatched AFTER it, so the tap re-pins the readout the
  // leave just cleared — and a gesture that leaves WITHOUT a click (a drag off the bubble) correctly
  // ends up with no readout at all. Don't "fix" this by skipping touch here; that keeps a stale
  // bubble lit after a pan.
  const onLeave = () => { setHi(null); resetFisheye(); };
  // a gesture can end off the map (finger/mouse released outside its bounds) — clear drag state globally
  React.useEffect(() => {
    const up = (e) => { if (e && e.pointerId != null) ptrs.current.delete(e.pointerId); if (ptrs.current.size < 2) pinch.current = null; if (ptrs.current.size === 0) { drag.current = null; commitView(); } };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, []);
  // smooth the <g> transform for PROGRAMMATIC zooms (fly into a clicked country, zoom back out on
  // deactivate) but keep it OFF during interactive pan/wheel so those stay instant (Fuad 2026-07-15).
  const setViewAnim = (on) => { const g = gRef.current; if (g) g.style.transition = on ? "transform .6s cubic-bezier(.3,.8,.3,1)" : "none"; };
  const frame = (bb) => { if (!bb) return; const [x0, y0, x1, y1] = bb, bw = Math.max(8, x1 - x0), bh = Math.max(8, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; const s = clamp(Math.min(W / (bw * 1.6), Hh / (bh * 1.6)), 1, FRAME_MAXZ); setViewAnim(true); setView(clampView({ s, x: W / 2 - cx * s, y: Hh / 2 - cy * s })); };
  const reset = () => { setFocus(null); setSel(null); setViewAnim(true); setView({ s: 1, x: 0, y: 0 }); };
  // a country seeded from the URL flies in once the geometry lands, as a click on it would
  const _seedFramed = React.useRef(false);
  React.useEffect(() => {
    if (_seedFramed.current || !world || !_ip.c) return;
    _seedFramed.current = true;
    if (world.bbox && world.bbox[_ip.c]) frame(world.bbox[_ip.c]);
  }, [world]);

  // genre pivot — sum every place's plays for the selected family/subgenre (membership-based, like Explore).
  // year-aware: when a year is active we sum that year's plays (a.yp) so genre × year combine.
  // family membership → the record's `fm` set (mention ≠ membership, 2026-08-12); subgenre → `sq`
  // (qualifying subs, ≥25% of top-tag weight) falling back to `s` for legacy records.
  const matchGenre = (a) => filt.sub != null ? ((a.sq || a.s).includes(filt.sub)) : (a.fm ? a.fm.includes(filt.fam) : a.s.some(si => R.SUBS[si] && R.SUBS[si].fam === filt.fam));
  // Resolve an id back to its EXPLORE/core record. Hoisted out of periodArtsFiltered below (Fuad
  // 2026-09-21) — the peak-year/since-year accumulation in the onStats pass needs the same lookup
  // for calendar-period rows, whose `a` is the bare {id,name,hue} calendar-detail shape and carries
  // no `.yp` of its own.
  const recOf = (id) => (R.expById && R.expById[id]) || (R.byId && R.byId[id]) || (R.EXPLORE && R.EXPLORE.find(a => a.id === id));
  // The calendar year(s) a picked day/week/month period touches — almost always one, except a week
  // straddling New Year's Eve. Mirrors daysIn()'s own week-start-plus-6 math below (Fuad 2026-09-21,
  // for the peak-year/since-year clamp in the onStats pass).
  const calWindowYears = (cp) => {
    if (!cp) return null;
    const y0 = +cp.key.slice(0, 4);   // day "YYYY-MM-DD" / week start / month "YYYY-MM" all lead with the year
    if (cp.gran !== "week") return [y0];
    const y1 = new Date(Date.parse(cp.key + "T00:00:00Z") + 6 * 86400e3).getUTCFullYear();
    return y1 === y0 ? [y0] : [y0, y1];
  };
  const filtSums = React.useMemo(() => {
    if (filt.sub == null && filt.fam == null) return null;
    const yr = yearIdx != null ? geoYears[yearIdx] : null;
    const country = {}, city = {};
    for (const a of R.EXPLORE) {
      if (!matchGenre(a)) continue;
      const w = yr != null ? (a.yp ? (a.yp[yr] || 0) : 0) : a.plays;
      if (!w) continue;
      if (a.co) country[a.co] = (country[a.co] || 0) + w;
      if (a.co && a.ci) { const k = a.co + "|" + a.ci; city[k] = (city[k] || 0) + w; }
    }
    return { country, city };
  }, [filt, yearIdx, R]);
  const gval = (c) => !filtSums ? 0 : (c.code ? filtSums.country[c.code] : filtSums.city[c.country + "|" + c.city]) || 0;
  const sizeOf = (c) => filtSums ? gval(c) : (yearIdx != null ? (c.yr ? c.yr[yearIdx] : 0) : c.plays);
  // the flow rescopes to the selected place (or the whole world); the results list is the place ∩ genre ∩ year set.
  // When a calendar period is active, the flow narrows to THAT period's top artists (calendar-detail
  // keeps 5-6 per day/week — thin, but honest: "the journey of what you played that day").
  const flowArtists = React.useMemo(() => {
    if (calPeriod && window.ROTATION_CAL_DETAIL) {
      const CD = window.ROTATION_CAL_DETAIL, P = CD[calPeriod.gran] && CD[calPeriod.gran][calPeriod.key];
      if (P && P.a && P.a.length) {
        const byIdSet = [];
        for (const [ni] of P.a) {
          const name = CD.names[ni]; const id = (R.idForName && R.idForName(name)) || R.slug(name);
          const rec = R.EXPLORE.find(a => a.id === id);
          if (rec) byIdSet.push(rec);
        }
        if (byIdSet.length >= 2) {
          // the period flow respects the PLACE selection too (Fuad 2026-08-22: calendar+country
          // left the flow unfiltered while calendar+flow did narrow the countries — composition
          // must hold in both directions). A narrowed set below 2 returns anyway: the flow's
          // "not enough placed artists here" empty state is the honest answer, not a silent
          // fall-through to the place's all-time journey.
          if (!sel) return byIdSet;
          if (sel.kind === "country") return byIdSet.filter(a => a.co === sel.key);
          const [iso, city] = sel.key.split("|");
          return byIdSet.filter(a => a.co === iso && a.ci === city);
        }
      }
    }
    if (!sel) return R.EXPLORE;
    if (sel.kind === "country") return R.EXPLORE.filter(a => a.co === sel.key);
    const [iso, city] = sel.key.split("|"); return R.EXPLORE.filter(a => a.co === iso && a.ci === city);
  }, [sel, R, calPeriod, cdState]);
  const filteredArtists = React.useMemo(() => {
    let set = flowArtists;
    if (filt.fam != null || filt.sub != null) set = set.filter(matchGenre);
    return set;
  }, [flowArtists, filt]);
  // calendar-rail period override: when a day/week is picked, results come from calendar-detail
  // (top artists/albums/songs for that exact period) instead of the geography slice.
  const periodData = React.useMemo(() => {
    if (!calPeriod || !window.ROTATION_CAL_DETAIL) return null;
    const CD = window.ROTATION_CAL_DETAIL;
    // Union the DAY records across the period instead of reading the stored week/month one
    // (Fuad 2026-08-20). The stored records cap at 6 artists / 5 albums / 10 songs, which is why a
    // picked month here showed six artists — but the Time page has never used them: it aggregates
    // detail.day over the range and gets roughly ten times the depth from the same file.
    //
    // Worth recording, because the obvious fix was the wrong one: raising the build caps to
    // unlimited takes calendar-detail.js from 3.5 MB to 17.5 MB, mostly because the interned name
    // pool goes 28k -> 82k. Fuad's instinct that the infrastructure already existed was right, and
    // it costs nothing — the per-day rows were already shipping.
    const daysIn = () => {
      const k = calPeriod.key, out = [];
      const push = (iso) => {
        const p = CD.day && CD.day[iso]; if (p) out.push(p);
        // per-year plays off day-series where it is loaded: calendar-detail has no record at all for
        // some light days (four of November 2026's), so summing records alone came up short
        const ds = DS ? DS.counts[Math.round((Date.parse(iso + "T00:00:00Z") - dsStart) / 86400e3)] : null;
        const v = ds != null ? ds : (p ? p.t || 0 : 0);
        if (v) { const y = +iso.slice(0, 4); byYear[y] = (byYear[y] || 0) + v; }
      };
      if (calPeriod.gran === "day") { push(k); return out; }
      const startMs = Date.parse(k + "T00:00:00Z");
      if (calPeriod.gran === "week") { for (let i = 0; i < 7; i++) push(new Date(startMs + i * 86400e3).toISOString().slice(0, 10)); return out; }
      const [y, m] = k.split("-").map(Number), dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (let d = 1; d <= dim; d++) push(`${k}-${String(d).padStart(2, "0")}`);
      return out;
    };
    const byYear = {};   // year -> plays of the period's days in it (the true day totals, not the listed rows)
    const DS = window.ROTATION_DAYS, dsStart = DS ? Date.parse(DS.start + "T00:00:00Z") : 0;
    const entries = daysIn();
    const P = entries.length ? mergeBreakdowns(entries)
      : (CD[calPeriod.gran] && CD[calPeriod.gran][calPeriod.key]);   // fall back to the stored record
    if (!P) return null;
    const NM = CD.names;
    // SPREAD THE RESOLVED RECORD, don't mint a bare {id,name,hue} (2026-09-21, backend audit's
    // live find): this line already looks the real record up for its hue and then THREW IT AWAY,
    // which is the single root of the bare-row class — every downstream field read (debutYears'
    // d, the READS bar's lv, peak-year's yp) either null'd out under a calendar pick or had to
    // grow its own recOf. Carrying the whole record here kills the class at the source; the
    // mint-shape fields stay last so id/name always win.
    const arts = (P.a || []).map(([ni, p]) => { const name = NM[ni]; const id = (R.idForName && R.idForName(name)) || R.slug(name); const rec = R.byId[id] || (R.expById && R.expById[id]); return { a: { ...(rec || {}), id, name, hue: rec ? rec.hue : 210 }, p }; });
    const albums = (P.al || []).map(([ti, ai, p]) => { const artist = NM[ai]; const id = (R.idForName && R.idForName(artist)) || R.slug(artist); return { title: NM[ti], artist, aid: id, plays: p }; });
    const songs = (P.s || []).map(([ti, ai, p]) => { const artist = NM[ai]; const id = (R.idForName && R.idForName(artist)) || R.slug(artist); return { title: NM[ti], artist, aid: id, plays: p }; });
    // t = the period's TRUE play count (2026-12-16). Each day record stores its full total `t` but
    // only its top ~6 artists, so summing the listed rows gave 847 for a month of 1,543 plays and
    // every tile built on that sum undercounted. The listed rows stay a sample of the period, said
    // as such beside the list; t is what the header and the strip report.
    const listedPlays = arts.reduce((s, e) => s + e.p, 0);
    const stored = CD[calPeriod.gran] && CD[calPeriod.gran][calPeriod.key];
    const yrSum = Object.values(byYear).reduce((a, b) => a + b, 0);
    const t = (DS && yrSum) || (stored && stored.t) || P.t || listedPlays;   // day-series first: it is what avg/day divides
    if (!yrSum && t) byYear[+calPeriod.key.slice(0, 4)] = t;
    return { arts, albums, songs, t, listedPlays, byYear, label: calPeriod.key + (calPeriod.gran === "week" ? " (week)" : "") };
  }, [calPeriod, R, cdState]);   // cdState: the detail file now loads on the pick, so the memo must re-run when it lands
  // period rows filtered through whatever ELSE is active (Fuad 2026-08-22: "not possible to
  // filter by both calendar and country or subgenre" — the period used to REPLACE the other
  // filters). calendar-detail rows are just artist names, so membership is proven against the
  // artist's EXPLORE record: genre via matchGenre, place via co/ci. An artist with no record
  // can't prove membership and drops — honest for a filtered view.
  const periodArtsFiltered = React.useMemo(() => {
    if (!periodData) return null;
    const genreOn = filt.fam != null || filt.sub != null;
    if (!genreOn && !sel) return periodData.arts;
    return periodData.arts.filter(e => {
      const rec = recOf(e.a.id); if (!rec) return false;
      if (genreOn && !matchGenre(rec)) return false;
      if (sel) {
        if (sel.kind === "country") { if (rec.co !== sel.key) return false; }
        else { const [iso, city] = sel.key.split("|"); if (rec.co !== iso || rec.ci !== city) return false; }
      }
      return true;
    });
  }, [periodData, filt, sel, R]);
  const resultArtists = React.useMemo(() => {
    if (periodData) return periodArtsFiltered;
    const yr = yearIdx != null ? geoYears[yearIdx] : null;
    // UNCAPPED (Fuad 2026-07-26): the old .slice(0, 25) both blocked the 50-row selector and
    // made the results-card "plays" stat sum only the top 25 (81,838 mystery). The render
    // paths slice to `limit`; the reduce over the full array is the honest slice total.
    return filteredArtists.map(a => ({ a, p: yr != null ? (a.yp ? (a.yp[yr] || 0) : 0) : a.plays }))
      .filter(e => e.p > 0).sort((x, y) => y.p - x.p);
  }, [filteredArtists, yearIdx, periodData, periodArtsFiltered]);
  // albums/songs aggregated from each filtered artist's own top lists (kept records + lazy detail) —
  // so the results work without picking a place. all-time (per-artist lists aren't year-split).
  const resultMedia = React.useMemo(() => {
    if (periodData) {
      // albums/songs follow the same composed slice: keep only rows whose artist survived
      const keep = new Set(periodArtsFiltered.map(e => e.a.id));
      const same = periodArtsFiltered.length === periodData.arts.length;
      return {
        albums: same ? periodData.albums : periodData.albums.filter(x => keep.has(x.aid)),
        songs: same ? periodData.songs : periodData.songs.filter(x => keep.has(x.aid)),
      };
    }
    const set = filteredArtists.slice().sort((a, b) => b.plays - a.plays).slice(0, 160);
    const albums = [], songs = [];
    for (const a of set) {
      const kept = R.byId[a.id];
      if (kept) {
        for (const t of (kept.topAlbums || [])) albums.push({ title: t.title, artist: a.name, aid: a.id, plays: t.plays });
        for (const t of (kept.topTracks || [])) songs.push({ title: t.title, artist: a.name, aid: a.id, plays: t.plays });
      } else if (adetail && adetail.d[a.id]) {
        const rec = adetail.d[a.id], NMx = adetail.names;
        for (const [ti, p] of (rec.al || [])) albums.push({ title: NMx[ti], artist: a.name, aid: a.id, plays: p });
        for (const [ti, p] of (rec.t || [])) songs.push({ title: NMx[ti], artist: a.name, aid: a.id, plays: p });
      }
    }
    albums.sort((x, y) => y.plays - x.plays); songs.sort((x, y) => y.plays - x.plays);
    return { albums, songs };
  }, [filteredArtists, adetail, axReady, periodData, periodArtsFiltered]);   // axReady: kept artists' topAlbums/topTracks land with artist-x.js (audit B1)
  const resultDNA = React.useMemo(() => {
    const yr = yearIdx != null ? geoYears[yearIdx] : null;
    const acc = [0, 0, 0, 0, 0, 0]; let w = 0;
    for (const a of filteredArtists) { const af = R.AUDIO[a.id]; if (!af) continue; const ww = yr != null ? (a.yp ? (a.yp[yr] || 0) : 0) : a.plays; if (!ww) continue; for (let k = 0; k < 6; k++) acc[k] += af[k] * ww; w += ww; }
    return w ? acc.map(x => x / w) : null;
  }, [filteredArtists, yearIdx]);
  // report the current filtered totals so the Overview stat strip (hours / distinct artists)
  // reflects whatever slice is active. period > place/genre/year > lifetime.
  React.useEffect(() => {
    if (!onStats) return;
    // Both counts come off resultArtists — literally the array the Results list renders — rather
    // than being re-derived from filteredArtists alongside it. They used to be computed twice,
    // which was fine only for as long as the two derivations agreed. This also lets the strip
    // show a share stat that is honestly "the artists you are looking at right now".
    // Still waiting for calendar-detail under a period pick: report nothing rather than the
    // unfiltered totals for a beat, which made the strip jump lifetime -> period (2026-12-16).
    if (calPeriod && !periodData && cdState !== "gone") return;
    const listedPlays = resultArtists.reduce((s, e) => s + e.p, 0);
    // A WHOLE PERIOD (no place/genre on top) reports its true day totals, not the listed rows'
    // sum (2026-12-16) — see periodData.t. Under period + place/genre the true count is not in
    // the data (calendar-detail keeps each day's top artists only), so the listed sum stands and
    // the payload says so through artistsExact:false.
    const periodWhole = !!(periodData && !sel && filt.fam == null && filt.sub == null);
    const plays = periodWhole ? periodData.t : listedPlays;
    const artists = resultArtists.length;
    const artistsExact = !periodData;   // under a period the artist (and album/song) counts are the listed top rows only
    // ALBUMS AND SONGS RIDE ALONG (Fuad 2026-09-21: "Overall it'd be better if we had numbers
    // updating with filters"). The Overview's catalogue tiles were lifetime-frozen because nothing
    // handed them a filtered count — but resultMedia is exactly that count, already built for the
    // Results pane's own "N of M" footer, so this is two array lengths rather than new plumbing.
    // They are the rows RESULTS SHOWS, not a distinct-media recount of the slice: off a period
    // they come from calendar-detail, otherwise from each of the top 160 artists' own top lists.
    // null while artist-detail.js is still on its way under a slice: the tail artists' albums and
    // songs are not in resultMedia yet, and a short number would read as the answer (2026-12-16).
    const mediaPending = !periodData && !adSettled;
    const albums = mediaPending ? null : resultMedia.albums.length, songs = mediaPending ? null : resultMedia.songs.length;
    // Seen-live plays inside the same rows (Fuad 2026-08-22: the Overview % should follow the
    // filter). Resolved through R.byId — seenLive ships only on kept core records, so rest rows
    // count 0 exactly as the lifetime stat counts them.
    const liveListed = resultArtists.reduce((s, e) => {
      const core = e.a && R.byId[e.a.id]; return s + (core && core.seenLive ? e.p : 0);
    }, 0);
    // Over a whole period the listed rows are a sample of `plays`, so their seen-live share is
    // carried onto the true total; otherwise seen-live % would shrink by the unlisted plays.
    const livePlays = periodWhole && listedPlays ? Math.round(liveListed / listedPlays * plays) : liveListed;
    // Debut-year histogram over the same rows, so the Decades card can follow the filter. A year
    // histogram rather than a decade one because Decades drills down to single years when you click
    // a bar, and ~120 year buckets is small enough to hand over on every filter change where the
    // 6,000 artist rows behind them are not.
    const debutYears = {};
    // THROUGH recOf, NOT e.a.d DIRECTLY (2026-09-21, Fuad: "after filtering by calendar, eras
    // disappear from Overview"): calendar-period rows are the bare calendar-detail {id,name,hue}
    // shape with no debut field, so this histogram came back EMPTY under any calendar pick and
    // the Decades card — whose fy branch trusts an fStats.debutYears object once a filter is on —
    // unmounted itself. Same resolution the peak-year aggregate got at birth, retrofitted here.
    for (const e of resultArtists) {
      const rec = (e.a && e.a.d != null) ? e.a : recOf(e.a && e.a.id);
      const y = rec && rec.d; if (y) debutYears[y] = (debutYears[y] || 0) + e.p;
    }
    // Play-weighted audio valence over the same rows, so Emotional weather's SOUNDS bar can follow
    // the filter. Artists with no measured vector drop out of both halves of the mean rather than
    // counting as neutral, and sndPlays is reported so the card can say how much of the slice it
    // actually measured. The READS bar has no client-side equivalent — lyric valence lives only in
    // the build-time genius-mood store — so it stays all-time and the card labels it as such.
    let _vs = 0, _vp = 0;
    for (const e of resultArtists) {
      const af = R.AUDIO && R.AUDIO[e.a && e.a.id]; if (!af) continue;
      _vs += af[1] * e.p; _vp += e.p;
    }
    const sndValence = _vp ? Math.round((_vs / _vp) * 100) : null;
    const sndPlays = _vp;
    // READS, the same shape: `lv` is the artist's play-weighted lyric valence, shipped since the
    // 2026-09-13 build. Already 0-100, so no rescale. Artists without lyrics leave the mean rather
    // than counting as neutral, exactly as above.
    let _ls = 0, _lp = 0;
    for (const e of resultArtists) {
      const lv = e.a && e.a.lv; if (lv == null) continue;
      _ls += lv * e.p; _lp += e.p;
    }
    const rdsValence = _lp ? Math.round(_ls / _lp) : null;
    const rdsPlays = _lp;
    // PEAK YEAR / SINCE — one more scan of the same Results rows (Fuad 2026-09-21: the Overview
    // strip's last two time-only impostor tiles, days played and heaviest day, only ever followed
    // a TIME pick — day-series carries no place or genre, so under a place/genre filter they kept
    // silently showing the unsliced lifetime numbers). `yp` (lifetime per-year plays) already
    // rides on every core ARTISTS record and the top of the EXPLORE tail for the genre pivot above,
    // so folding a year→plays aggregate into this pass is one more loop, not new data — build-data.js
    // is untouched.
    //   A TIME filter (a year pick or a calendar period — this band's own yearIdx/calPeriod) clamps
    // the aggregate to the years THAT PICK NAMES: summing a.yp unclamped under a 2013 pick would
    // surface the surviving artists' lifetime peak (2017, say) instead of the honest answer "you
    // picked 2013". A place/genre slice with no time pick has no window to clamp to, so it sums
    // every year of yp for the slice's own rows — "when was this corner of the library heaviest" is
    // exactly the intended reading. Unfiltered, the same sum runs over the full Explore-eligible
    // base — the payload's existing slight-undercount-vs-raw-scrobbles convention, same as
    // `plays`/`artists` above.
    const timeWindow = periodData ? calWindowYears(calPeriod) : (yearIdx != null ? [geoYears[yearIdx]] : null);
    const yrAgg = {};
    for (const e of resultArtists) {
      // non-period rows are real EXPLORE/core records already (yp lives right on e.a); a calendar-
      // period row is the bare calendar-detail {id,name,hue} shape and needs the recOf lookup.
      const rec = e.a && e.a.yp ? e.a : recOf(e.a && e.a.id);
      const yp = rec && rec.yp; if (!yp) continue;
      if (timeWindow) { for (const y of timeWindow) { const v = yp[y]; if (v) yrAgg[y] = (yrAgg[y] || 0) + v; } }
      else { for (const y in yp) yrAgg[y] = (yrAgg[y] || 0) + yp[y]; }
    }
    // a whole period knows its exact per-year plays from the day records themselves
    if (periodWhole) { for (const y in yrAgg) delete yrAgg[y]; for (const y in periodData.byYear) yrAgg[y] = periodData.byYear[y]; }
    let peakYear = null, sinceYear = null;
    for (const y in yrAgg) {
      const v = yrAgg[y], yn = +y;
      if (v > 0 && (sinceYear == null || yn < sinceYear)) sinceYear = yn;
      if (!peakYear || v > peakYear.plays) peakYear = { y: yn, plays: v };
    }
    const active = !!(sel || focus || filt.fam != null || filt.sub != null || yearIdx != null || periodData);
    // Report even when nothing is filtered: `active:false` keeps every existing consumer on its
    // lifetime branch (they all gate on .active), while still publishing the Results totals.
    if (!active) { onStats({ active: false, plays, artists, artistsExact, listedPlays, albums, songs, debutYears, livePlays, sndValence, sndPlays, rdsValence, rdsPlays, peakYear, sinceYear }); return; }
    const avgSec = (R.TOTALS && R.TOTALS.avgTrackSec) || 216;
    // `slice` = a place/genre filter is active (not just a year/period). The Overview stat strip uses
    // it to decide whether to size avg/day from this (EXPLORE-scoped) count or from the exact day-series
    // total (which is right for a pure time filter). periodData is a time filter → slice:false.
    if (periodData) { onStats({ active: true, slice: false, plays, artists, artistsExact, listedPlays, albums, songs, debutYears, livePlays, sndValence, sndPlays, rdsValence, rdsPlays, peakYear, sinceYear, hours: Math.round(plays * avgSec / 3600), label: [periodData.label, sel ? selName : null, filt.sub != null ? R.SUBS[filt.sub].name : filt.fam != null ? famShort(R.FAMILIES[filt.fam].family) : null].filter(Boolean).join(" · ") }); return; }
    const yr = yearIdx != null ? geoYears[yearIdx] : null;
    const slice = !!(sel || focus || filt.fam != null || filt.sub != null);
    onStats({ active: true, slice, plays, artists, artistsExact, listedPlays, albums, songs, debutYears, livePlays, sndValence, sndPlays, rdsValence, rdsPlays, peakYear, sinceYear, hours: Math.round(plays * avgSec / 3600), label: [sel ? selName : null, filt.sub != null ? R.SUBS[filt.sub].name : filt.fam != null ? famShort(R.FAMILIES[filt.fam].family) : null, yr].filter(Boolean).join(" · ") || "filtered" });
  }, [resultArtists, resultMedia, filteredArtists, yearIdx, periodData, sel, focus, filt, onStats, adSettled, cdState, calPeriod]);
  // calendar-period → the places its top artists come from. calendar-detail only stores the
  // top 5-6 artists per day/week, so a full dot re-weight would be dishonest — instead we
  // RING those artists' origins and dim the rest ("where that day's music came from").
  const periodPlaces = React.useMemo(() => {
    if (!periodData) return null;
    const cc = new Set(), ci = new Set();
    for (const e of periodData.arts) {
      const rec = R.byId[e.a.id] || (R.expById && R.expById[e.a.id]);
      const co = rec && (rec.co || (rec.origin && rec.origin.country));
      const cty = rec && (rec.ci || (rec.origin && rec.origin.city));
      if (co) { cc.add(co); if (cty) ci.add(co + "|" + cty); }
    }
    return cc.size ? { cc, ci } : null;
  }, [periodData, R, axReady]);   // axReady: kept records' `origin` lands with artist-x.js (audit B1)
  // only plot country bubbles that actually have artists in EXPLORE — else a country whose only
  // artists fall below the EXPLORE cutoff (e.g. Jamaica/Morocco with a single low-play act) shows a
  // bubble that clicks through to an empty Results list (Fuad 2026-07-15).
  const exploreCC = React.useMemo(() => new Set((R.EXPLORE || []).map(a => a.co).filter(Boolean)), [R]);
  // BOTH lenses are built every render and the inactive one is handed r = 0, which is what makes
  // countries <-> cities animate. A year scrub already morphed smoothly because the year keeps the
  // same keys and only moves r, and IDLE_TR transitions r; swapping the arrays on a mode change
  // instead unmounted one set and mounted the other, and an unmounted circle cannot transition. So
  // the outgoing lens now shrinks to nothing while the incoming one grows. Keys are namespaced by
  // kind so the two sets can never collide. (Fuad 2026-09-13)
  const bubbles = React.useMemo(() => {
    if (!world) return [];
    const proj = (c) => [(c.lng + 180) / 360 * world.w, (90 - c.lat) / 180 * world.h];
    // `live` false => radius 0: still mounted, so it can grow back, but sized to nothing.
    const build = (set, kind, base, scale, project, live) => {
      const mx = Math.max(1, ...set.map(sizeOf));
      return set.map((c, i) => {
        const [x, y] = project(c);
        const sv = sizeOf(c);
        const r = !live ? 0 : (((yearIdx != null || filtSums) && sv === 0) ? 0 : base + Math.sqrt(sv / mx) * scale);
        return { key: kind + ":" + (kind === "country" ? c.code : i), kind, x, y, r, c };
      });
    };
    // A focused country shows only its own cities, at their own scale — no second lens to hold.
    if (focus) return build(cityPts.filter(c => c.country === focus), "city", 2, 16, proj, true);
    const C = world.centroids;
    return [
      ...build(G.countries.filter(c => C[c.code] && exploreCC.has(c.code)), "country", 4, 28, (c) => C[c.code], mode !== "city"),
      ...build(cityPts, "city", 2.5, 24, proj, mode === "city"),
    ];
  }, [world, mode, focus, yearIdx, filtSums, R]);

  // metrics you can colour the map by — measured audio dims + a few derived place metrics.
  // each returns a 0-1 normalised value per place → a cool→warm temperature hue.
  const METRICS = {
    energy: { kind: "audio", idx: 0, lo: "low", hi: "high", label: "energy" },
    valence: { kind: "audio", idx: 1, lo: "dark", hi: "bright", label: "mood" },
    acoustic: { kind: "audio", idx: 2, lo: "electric", hi: "acoustic", label: "acousticness" },
    dance: { kind: "audio", idx: 4, lo: "still", hi: "danceable", label: "danceability" },
    instr: { kind: "audio", idx: 5, lo: "vocal", hi: "instr.", label: "instrumentalness" },
    tempo: { kind: "audio", idx: 3, lo: "slow", hi: "fast", label: "tempo (bpm)" },
    major: { kind: "audio", idx: 6, lo: "minor", hi: "major", label: "major-key" },
    loud: { kind: "audio", idx: 9, xf: (v) => clamp((v + 60) / 60, 0, 1), lo: "quiet", hi: "loud", label: "loudness" },
    speech: { kind: "audio", idx: 10, lo: "sung", hi: "spoken", label: "speechiness" },
    live: { kind: "audio", idx: 11, lo: "studio", hi: "live", label: "liveness" },
    pop: { kind: "audio", idx: 7, xf: (v) => v / 100, lo: "obscure", hi: "mainstream", label: "popularity" },
    followers: { kind: "audio", idx: 8, xf: (v) => clamp(Math.log10(v + 1) / 7, 0, 1), lo: "cult", hi: "famous", label: "followers" },
    vintage: { kind: "debut", lo: "classic", hi: "recent", label: "vintage (debut yr)" },
    diversity: { kind: "diversity", lo: "focused", hi: "eclectic", label: "diversity" },
    depth: { kind: "depth", lo: "wide", hi: "deep", label: "depth (plays/artist)" },
  };
  const placeMetric = React.useMemo(() => {
    const M = METRICS[colorBy]; if (!M) return null;
    let C = {}, Ci = {};
    if (M.kind === "audio" || M.kind === "debut") {
      const cc = {}, cic = {}, acc = (m, k, v, w) => { if (!m[k]) m[k] = [0, 0]; m[k][0] += v * w; m[k][1] += w; };
      for (const a of R.EXPLORE) {
        let v; if (M.kind === "audio") { const af = R.AUDIO[a.id]; if (!af) continue; v = M.xf ? M.xf(af[M.idx]) : af[M.idx]; } else { if (!a.d) continue; v = a.d; }
        const w = a.plays; if (a.co) acc(cc, a.co, v, w); if (a.co && a.ci) acc(cic, a.co + "|" + a.ci, v, w);
      }
      const red = (m) => { const o = {}; for (const k in m) o[k] = m[k][1] ? m[k][0] / m[k][1] : null; return o; };
      C = red(cc); Ci = red(cic);
      if (M.kind === "debut") { const all = [...Object.values(C), ...Object.values(Ci)].filter(x => x != null); const lo = Math.min(...all), hi = Math.max(...all); const nz = (x) => x == null ? null : (hi > lo ? (x - lo) / (hi - lo) : 0.5); for (const k in C) C[k] = nz(C[k]); for (const k in Ci) Ci[k] = nz(Ci[k]); }
    } else if (M.kind === "diversity") {
      const cs = {}, cis = {};
      for (const a of R.EXPLORE) { if (a.co) { (cs[a.co] = cs[a.co] || new Set()); a.s.forEach(si => cs[a.co].add(si)); } if (a.co && a.ci) { const k = a.co + "|" + a.ci; (cis[k] = cis[k] || new Set()); a.s.forEach(si => cis[k].add(si)); } }
      for (const k in cs) C[k] = cs[k].size; for (const k in cis) Ci[k] = cis[k].size;
      const mx = Math.max(1, ...Object.values(C), ...Object.values(Ci)); for (const k in C) C[k] /= mx; for (const k in Ci) Ci[k] /= mx;
    } else if (M.kind === "depth") {
      for (const c of G.countries) if (c.artists) C[c.code] = c.plays / c.artists;
      for (const c of cityPts) if (c.artists) Ci[c.country + "|" + c.city] = c.plays / c.artists;
      const mx = Math.max(1, ...Object.values(C), ...Object.values(Ci)); for (const k in C) C[k] /= mx; for (const k in Ci) Ci[k] /= mx;
    }
    return { country: C, city: Ci, lo: M.lo, hi: M.hi };
  }, [colorBy, R]);
  const placeHue = (c) => {
    if (placeMetric) { const e = c.code ? placeMetric.country[c.code] : placeMetric.city[c.country + "|" + c.city]; if (e == null) return "var(--bg-3)"; return `oklch(0.66 0.15 ${(250 - e * 230).toFixed(0)})`; }
    if (filtSums) { const fi = filt.sub != null ? (R.SUBS[filt.sub] && R.SUBS[filt.sub].fam) : filt.fam; return (fi != null && FAMHUE[fi] != null) ? `oklch(0.63 0.17 ${FAMHUE[fi]})` : "var(--accent)"; }
    let fi; if (yearIdx != null) fi = c.yf ? c.yf[yearIdx] : -1; else fi = colorBy === "top" ? c.tf : c.df; return (fi >= 0 && FAMHUE[fi] != null) ? `oklch(0.63 0.17 ${FAMHUE[fi]})` : "var(--accent)";
  };
  const openBubble = (b) => {
    // clicking the already-selected place again DEACTIVATES it and zooms back out to the world
    // (Fuad 2026-07-15 — needs an obvious way out, and the zoom should reverse).
    if (b.kind === "city" && sel && sel.kind === "city" && sel.key === b.c.country + "|" + b.c.city) { reset(); return; }
    if (b.kind === "country") {
      if (sel && sel.kind === "country" && sel.key === b.c.code) { reset(); return; }   // click again → zoom out
      setFocus(b.c.code); frame(world.bbox[b.c.code]); setSel({ kind: "country", key: b.c.code });
    }
    else setSel({ kind: "city", key: b.c.country + "|" + b.c.city });
    setPane("artists");
  };

  const hb = hi != null ? bubbles.find(b => b.key === hi) : null;
  const listBase = focus ? cityPts.filter(c => c.country === focus) : (mode === "city" ? cityPts : G.countries);
  const list = filtSums
    ? listBase.map(t => [t, gval(t)]).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 19).map(e => e[0])
    : listBase.slice(0, 19);
  const listMax = Math.max(1, ...list.map(t => filtSums ? gval(t) : t.plays));
  const selName = sel ? (sel.kind === "country" ? ((G.countries.find(c => c.code === sel.key) || {}).name || sel.key) : sel.key.split("|")[1]) : "";
  const selFlag = sel ? (sel.kind === "country" ? (G.countries.find(c => c.code === sel.key) || {}).flag : (cityPts.find(c => c.country + "|" + c.city === sel.key) || {}).flag) : "";
  const focusName = focus ? ((G.countries.find(c => c.code === focus) || {}).name || focus) : null;

  if (!world) return (
    <div className={embedded ? "map-embed" : "r-view"}><div className="r-viewhead"><div><div className="r-kicker">Geography</div>{!embedded && <h1 className="r-title">Where it <em>comes from</em><span className="dot">.</span></h1>}</div></div>
      <div style={{ padding: embedded ? 30 : 60, textAlign: "center", color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 12 }}>{worldGone ? "the map geometry isn’t available right now." : "loading the map…"}</div></div>
  );

  // Scope line + play count for the results module. Computed here rather than inside the results
  // card because it now renders up in the view head, on the Geography kicker’s row, instead of
  // restating the same register further down the page (Fuad 2026-09-13).
  const resGName = filt.sub != null ? R.SUBS[filt.sub].name : filt.fam != null ? famShort(R.FAMILIES[filt.fam].family) : null;
  const resParts = periodData   // a period COMPOSES with place/genre, so the caption names every active axis
    ? ["on " + periodData.label, sel ? (selFlag + " " + selName) : null, resGName].filter(Boolean)
    : [sel ? (selFlag + " " + selName) : "everywhere", resGName || "all genres", yearIdx != null ? geoYears[yearIdx] : "all years"];
  const resListedPlays = resultArtists.reduce((s, e) => s + e.p, 0);
  // a whole day/week/month pick shows its true plays (periodData.t), the same figure onStats reports
  const resPeriodWhole = !!(periodData && !sel && filt.fam == null && filt.sub == null);
  const resTotalPlays = resPeriodWhole ? periodData.t : resListedPlays;
  const resEyebrow = periodData ? "on this " + calPeriod.gran : "results";

  return (
    <div className={embedded ? "map-embed" : "r-view tv-page"} style={embedded ? undefined : { maxWidth: 1360 }}>
      <div className={"r-viewhead" + (embedded ? " r-headbare" : "")} style={embedded ? { marginBottom: 16 } : undefined}>
        <div>
          <div className="r-kicker">Geography · {G.totalCountries} countries · {fmt(cityPts.length)} cities{yearIdx != null ? " · " + geoYears[yearIdx] : ""}</div>
          {/* The embedded heading ("Where it comes from.") is retired on Overview (Fuad 2026-09-13):
              the band already carries a Geography kicker. The standalone Map page keeps its h1. */}
          {embedded ? null : <h1 className="r-title">Where it <em>comes from</em><span className="dot">.</span></h1>}
        </div>
        {/* One row, never two, and always the SAME row height. The clear button appears and
            disappears with the filters: allowed to wrap it pushed the page down a whole row, and
            even inline it is 17.5px against the 13.2px scope line, so the head still grew ~4px the
            moment you filtered. minHeight floors the row at the button height, so both states
            measure identically and nothing below moves. The scope line shrinks and clips rather
            than wrapping (its middle span is the flexible part). */}
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "nowrap", minWidth: 0, minHeight: 18 }}>
          {/* Results scope + play count, lifted out of the results card so it reads on the Geography
              kicker’s line rather than repeating that register further down (Fuad 2026-09-13). */}
          <div className="r-mono mp-scope">
            <span className="mp-scope-eb">{resEyebrow}</span>
            <span className="mp-scope-parts" title={resParts.join("  ·  ")}>{resParts.join("  ·  ")}</span>
            <span className="mp-scope-plays">{fmt(resTotalPlays)} plays</span>
          </div>
          {/* clear-all clears the CALENDAR too (Fuad 2026-08-22) — the period lives upstairs in
              Overview state, reached through onClearPeriod; the button also shows when the
              calendar is the ONLY active filter */}
          {(sel || focus || filt.fam != null || filt.sub != null || (calPeriod && onClearPeriod)) && (
            <button className="mp-clear" onClick={() => { reset(); setFilt({ fam: null, sub: null }); if (onClearPeriod) onClearPeriod(); }}>✕ clear filters</button>
          )}
        </div>
      </div>

      {/* colour-by + year controls */}
      <div className="map-ctl">
        <div className="r-seg" title="how the bubbles are coloured">
          <button data-on={colorBy === "dominant" && yearIdx == null && !filtSums} disabled={yearIdx != null || !!filtSums} onClick={() => setColorBy("dominant")}>genre</button>
          <button data-on={colorBy === "top" && yearIdx == null && !filtSums} disabled={yearIdx != null || !!filtSums} onClick={() => setColorBy("top")}>top artist</button>
          <select className="map-soundsel" data-on={!!METRICS[colorBy]} value={METRICS[colorBy] ? colorBy : ""} onChange={(e) => setColorBy(e.target.value || "dominant")} title="colour by a measured dimension">
            <option value="">by sound / metric…</option>
            {Object.keys(METRICS).map(k => <option key={k} value={k}>{METRICS[k].label}</option>)}
          </select>
        </div>
        {!focus && <div className="r-seg" title="countries or cities">
          {[["country", "countries"], ["city", "cities"]].map(([k, l]) => <button key={k} data-on={mode === k} onClick={() => { setMode(k); setHi(null); }}>{l}</button>)}
        </div>}
        <div className="map-years">
          <button className="map-play" data-on={playing} onClick={() => { if (!playing && (yearIdx == null || yearIdx >= geoYears.length - 1)) pickYear(0); setPlaying(p => !p); }}>{playing ? "❚❚" : "▶"}</button>
          <input className="map-slider" type="range" min="0" max={geoYears.length} value={yearIdx == null ? 0 : yearIdx + 1}
            onChange={(e) => { setPlaying(false); const v = +e.target.value; pickYear(v === 0 ? null : v - 1); }} />
          <span className="map-yrlabel">{yearIdx == null ? "all years" : geoYears[yearIdx]}</span>
        </div>
      </div>

      {/* fixed-height + nowrap so hover text (with its taller flag glyph) can NEVER reflow the map
          below. Those rules moved into .mp-hint (audit B6, 2026-09-22) — unchanged for a mouse, but
          a coarse pointer gets a fixed TWO-line box instead, because at 360 one nowrap line cut
          "scroll to zoom, drag to pan" off mid-word behind an ellipsis. Two lines, always, readout
          or help: the height is the same either way, so the map below still never moves. */}
      <div className="mp-hint">
        {focus ? <><span style={{ cursor: "pointer", color: "var(--accent)", fontFamily: "var(--mono)", fontSize: 12 }} onClick={reset}>‹ world</span> &nbsp;
            {/* 2026-08-28: show selected city after country when user drills country → city */}
            {/* 2026-12-21: a city read inside a country shows here too. The first tap on a city used
                to change nothing on screen, because this line kept saying "cities of …". */}
            {hb && hb.kind === "city"
              ? <><span style={{ fontSize: 18 }}>{hb.c.flag}</span> <b style={{ color: "var(--ink)" }}>{hb.c.city}</b> — {fmt(yearIdx != null ? sizeOf(hb.c) : hb.c.plays)} plays{yearIdx != null ? " in " + geoYears[yearIdx] : " · " + hb.c.artists + " artists"} <span style={{ color: "var(--ink-faint)", fontSize: 12 }}><span className="r-fine">(click for its scene)</span><span className="r-coarse">(tap again for its scene)</span></span></>
              : sel && sel.kind === "city"
              ? <><b style={{ color: "var(--ink)" }}>{focusName}</b><span style={{ color: "var(--ink-faint)" }}> · </span>{selFlag && <><span style={{ fontSize: 18 }}>{selFlag}</span> </>}<b style={{ color: "var(--ink)" }}>{selName}</b></>
              : <>cities of <b style={{ color: "var(--ink)" }}>{focusName}</b> — <span className="r-fine">click one for its scene</span><span className="r-coarse">tap one twice for its scene</span></>}</>
          : hb ? (hb.kind === "city"
            ? <><span style={{ fontSize: 18 }}>{hb.c.flag}</span> <b style={{ color: "var(--ink)" }}>{hb.c.city}</b>, {hb.c.country} — {fmt(yearIdx != null ? sizeOf(hb.c) : hb.c.plays)} plays{yearIdx != null ? " in " + geoYears[yearIdx] : " · " + hb.c.artists + " artists"}</>
            : <><span style={{ fontSize: 18 }}>{hb.c.flag}</span> <b style={{ color: "var(--ink)" }}>{hb.c.name}</b> — {fmt(yearIdx != null ? sizeOf(hb.c) : hb.c.plays)} plays{yearIdx != null ? " in " + geoYears[yearIdx] : " · " + hb.c.artists + " artists"} <span style={{ color: "var(--ink-faint)", fontSize: 12 }}><span className="r-fine">(click to zoom in)</span><span className="r-coarse">(tap again to zoom in)</span></span></>)
            : sel && sel.kind === "city" ? <>{selFlag && <><span style={{ fontSize: 18 }}>{selFlag}</span> </>}<b style={{ color: "var(--ink)" }}>{selName}</b>{/* 2026-08-28: city selected in flat city mode */}</>
            : filtSums ? <>showing <b style={{ color: "var(--ink)" }}>{filt.sub != null ? R.SUBS[filt.sub].name : R.FAMILIES[filt.fam].family}</b> across {mode === "city" ? "cities" : "the world"} — bigger means it ran deeper there{list[0] ? <> · led by <b style={{ color: "var(--ink)" }}>{list[0].flag} {list[0].code ? list[0].name : list[0].city}</b></> : null}</>
            : <span style={{ color: "var(--ink-faint)" }}>
                {/* the same sentence in both dialects (audit B6, 2026-09-22): a finger has no
                    hover and no wheel, and it reads a bubble on the first tap, opens on the second. */}
                <span className="r-fine">{mode === "city" ? "every dot a city — hover to read, click for its scene" : "click a country to zoom into its cities · scroll to zoom, drag to pan"}</span>
                <span className="r-coarse">{mode === "city" ? "every dot a city — tap to read it, tap again for its scene" : "tap a country to read it, again to zoom in · pinch to zoom, drag to pan"}</span>
              </span>}
      </div>

      <div className="mp-grid">
      <div className="mp-map">
      <div className="r-card" style={{ padding: 0, overflow: "hidden", background: "var(--bg-2)" }}>
        {/* touch-action was pan-y at rest and "none" once zoomed — so the moment you drilled into a
            country the map ate every vertical swipe and the page under it could not be scrolled at
            all, with no visible way back except the ‹ world link. pan-y at every zoom level now
            (audit B6, 2026-09-22): a vertical swipe always belongs to the page, and the single-
            finger pan survives as a gesture that STARTS sideways — once the browser hands the
            gesture over, the pan is free in both axes. Two-finger pinch/pan is unaffected, and it
            matches what the Explore clouds and the gigs map settled on in the same pass. */}
        <svg ref={svgRef} viewBox={`0 0 ${world.w} ${world.h}`} style={{ width: "100%", height: "auto", display: "block", cursor: "grab", touchAction: "pan-y" }}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onLeave} onClick={onMapTap}>
          <g ref={gRef} transform={`translate(${view.x} ${view.y}) scale(${view.s})`}>
            {world.land.map((d, i) => <path key={i} d={d} fill="var(--bg-3)" stroke="var(--rule-2)" strokeWidth={0.4 / view.s} strokeOpacity={coastFade(view.s)} />)}
            {bubbles.slice().sort((a, b) => b.c.plays - a.c.plays).map(b => {
              // SELECTED bubbles now read as selected (Fuad 2026-09-01: clicking a city "shouldn't
              // just filter everything, the css should update to actually being active on the
              // map"). Until now `sel` only drove the filtering — the dot you clicked looked
              // identical to every other dot, so the map gave no answer to "which one did I pick".
              // Selection borrows the hover treatment (full-opacity fill) and holds it after the
              // pointer leaves. NO accent ring: it was added first and Fuad cut it same-day —
              // "we don't need a stroke around it, just having the square get filled is enough".
              // The filled legend swatch below the map carries the state; a ring on the dot as
              // well was saying it twice.
              const selKey = sel ? sel.key : null;
              const isSel = selKey != null && selKey === (b.kind === "country" ? b.c.code : b.c.country + "|" + b.c.city);
              const on = hi === b.key || isSel, col = placeHue(b.c);
              // calendar-period filter: only the origins of that period's top artists REMAIN
              // on the map (Fuad 2026-07-05 — hiding beats dimming, visually)
              const inPeriod = periodPlaces
                ? (b.kind === "country" ? periodPlaces.cc.has(b.c.code) : periodPlaces.ci.has(b.c.country + "|" + b.c.city))
                : null;
              if (inPeriod === false) return null;
              // data-cx/cy/r0 feed the cursor fisheye (see runFisheye) — r0 is the UNSCALED base
              // radius; the fisheye writes r from it each frame. `r` IS in the CSS transition
              // (the smooth year-morph Fuad missed — 2026-07-14); the fisheye suppresses the
              // transition inline while the cursor is engaged and restores it on reset.
              return <circle key={b.key} className="mp-bub" data-key={b.key} data-cx={b.x} data-cy={b.y} data-r0={b.r}
                cx={b.x} cy={b.y} r={b.r / Math.pow(view.s, mpRadExp(view.s))} fill={col} fillOpacity={on ? 0.72 : 0.34}
                stroke={inPeriod ? "var(--accent)" : col} strokeWidth={((inPeriod ? 1.8 : on ? 1.6 : 0.7)) / view.s}
                style={{ cursor: "pointer", pointerEvents: b.r ? "auto" : "none",   // the shrunk-away lens must not eat clicks
                  transition: "r .6s cubic-bezier(.3,.8,.3,1), fill .5s, fill-opacity .12s" }}
                onPointerEnter={() => setHi(b.key)} onClick={(e) => {
                  if (ptrKind.current === "touch") return;   // a finger's pick is made from the tap point: let it reach onMapTap
                  e.stopPropagation();
                  if (moved.current) return;
                  // audit B6 2026-09-22 — first tap reads, second opens (see ptrKind/tapRead and tapBubble)
                  tapBubble(b);
                }} />;
            })}
          </g>
        </svg>
      </div>

      </div>

      {/* the flow doubles as filter — pick a band to scope the map; picking a place rescopes the flow.
          MapFlow's own interactive legend is THE genre legend (static FAMILIES strip removed, Fuad
          2026-07-04); only the metric gradient shows when colouring by a measured dimension. */}
      <div className="mp-flow" style={{ marginTop: "var(--gap)" }}>
        <MapFlow artists={flowArtists} filt={filt} setFilt={setFilt} years={geoYears} markYi={yearIdx} go={go} />
        {placeMetric && <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 10, alignItems: "center", minHeight: 20 }}>
          <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{METRICS[colorBy].label}:</span>
          <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{placeMetric.lo}</span>
          <span style={{ width: 130, height: 9, borderRadius: 3, background: "linear-gradient(90deg, oklch(0.66 0.15 250), oklch(0.66 0.15 135), oklch(0.66 0.15 30))" }} />
          <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{placeMetric.hi}</span>
        </div>}
      </div>

      {/* breakdown list */}
      <div className="mp-list" style={{ marginTop: "var(--gap)" }}>
        {/* section title-eyebrow → canonical 10px (Fuad 2026-08-24: eyebrow collapse, two sizes only) */}
        <div className="r-mono" style={{ fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 10 }}>{focus ? "Cities in " + focusName : mode === "city" ? "Deepest cities" : "Deepest countries"}</div>
        <div style={{ maxHeight: 200, overflowY: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px,1fr))", gap: "5px 22px", paddingRight: 4 }}>
          {list.map((t, i) => (
            // data-on marks the SELECTED row (Fuad 2026-09-01: the click should read as active
            // "on the clicked city under the map" too, not only filter the panes). Row key matches
            // the same shape `sel` uses — country code, or "COUNTRY|City".
            <div key={(t.code || t.city) + i} className="map-listrow"
              data-on={(sel && sel.key === (t.code ? t.code : t.country + "|" + t.city)) || undefined}
              onMouseEnter={() => setHi(t.code ? t.code : "c" + cityPts.filter(c => !focus || c.country === focus).indexOf(t))} onMouseLeave={() => setHi(null)}
              onClick={() => { if (t.code) openBubble({ kind: "country", c: t }); else { setSel({ kind: "city", key: t.country + "|" + t.city }); setPane("artists"); } }}
              {...window.rKb(() => { if (t.code) openBubble({ kind: "country", c: t }); else { setSel({ kind: "city", key: t.country + "|" + t.city }); setPane("artists"); } })}>
              <span className="map-sw" style={{ width: 11, height: 11, borderRadius: 3, "--sw": placeHue(t), flex: "none" }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.flag} {t.code ? t.name : t.city} <span className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)" }}>· {t.artists}a</span></div>
                <div style={{ height: 4, background: "var(--bg-3)", borderRadius: 3, overflow: "hidden", marginTop: 3 }}><div style={{ height: "100%", width: ((filtSums ? gval(t) : t.plays) / listMax * 100) + "%", background: "var(--accent-dim)", borderRadius: 3 }} /></div>
              </div>
              <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-soft)" }}>{fmtK(filtSums ? gval(t) : t.plays)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* lifetime stat strip (slotted in from Overview) — row 2 centre, under the flow (Fuad
          2026-07-06). hours + distinct artists react to the active filter; the rest are lifetime. */}
      {statSlot && <div className="mp-stats" style={{ marginTop: "var(--gap)" }}>{statSlot}</div>}

      {/* the calendar rail (slotted in from Overview) — row 2 right, under the results; picking a
          day/week swaps the results to that period */}
      {calSlot && <div className="mp-cal" style={{ marginTop: "var(--gap)" }}>{calSlot}</div>}

      {/* results — top artists + albums + songs + DNA for the current place ∩ genre ∩ year (no place needed) */}
        <div className="r-card mp-results" style={{ marginTop: "var(--gap)", padding: 22 }}>
          {/* top margin 16 -> 0: it stood this row off the scope header, which now lives up in the
              view head, so the card padding is the whole gap. (Fuad 2026-09-13) */}
          <div className="mp-resctl" style={{ display: "flex", alignItems: "center", gap: "8px 10px", flexWrap: "wrap", margin: "0 0 14px" }}>
            {/* r-seg-sm — the SAME variant class as the flowmap's genres/bands segment, not a
                local pixel copy of its numbers (that copy is what kept drifting; Fuad 2026-08-24:
                make them match by construction). */}
            <div className="r-seg r-seg-sm">
              {[["artists", "artists"], ["albums", "albums"], ["songs", "songs"], ["dna", "dna"]].map(([k, l]) => <button key={k} data-on={pane === k} onClick={() => { setPane(k); if (k === "albums" || k === "songs") { ensureADetail(); ensureArtistXHere(); ensureMediaHere(); } }}>{l}</button>)}
            </div>
            {/* artists list/grid: word buttons replaced with the calendar's icon toggle (Fuad 2026-08-24) */}
            {pane === "artists" && <div className="r-seg r-seg-sm cal-view-seg" title="list / grid view">
              <button data-on={disp === "list"} onClick={() => setDisp("list")} title="list view">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <line x1="4" y1="2" x2="12" y2="2"/><line x1="4" y1="6" x2="12" y2="6"/><line x1="4" y1="10" x2="12" y2="10"/>
                  <rect x="0" y="0.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="4.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="8.5" width="2.5" height="2.5" rx="0.5"/>
                </svg>
              </button>
              <button data-on={disp === "grid"} onClick={() => setDisp("grid")} title="grid view">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="0" y="0" width="5" height="5" rx="1"/><rect x="7" y="0" width="5" height="5" rx="1"/>
                  <rect x="0" y="7" width="5" height="5" rx="1"/><rect x="7" y="7" width="5" height="5" rx="1"/>
                </svg>
              </button>
            </div>}
            {(pane === "albums" || pane === "songs") && (
              <div className="r-seg r-seg-sm cal-view-seg" title="list / grid view">
                <button data-on={resView === "list"} onClick={() => setResViewPersist("list")} title="list view">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <line x1="4" y1="2" x2="12" y2="2"/><line x1="4" y1="6" x2="12" y2="6"/><line x1="4" y1="10" x2="12" y2="10"/>
                    <rect x="0" y="0.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="4.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="8.5" width="2.5" height="2.5" rx="0.5"/>
                  </svg>
                </button>
                <button data-on={resView === "grid"} onClick={() => setResViewPersist("grid")} title="grid view">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <rect x="0" y="0" width="5" height="5" rx="1"/><rect x="7" y="0" width="5" height="5" rx="1"/>
                    <rect x="0" y="7" width="5" height="5" rx="1"/><rect x="7" y="7" width="5" height="5" rx="1"/>
                  </svg>
                </button>
              </div>
            )}

          </div>
          {/* year-slice note = footnote-grade (Fuad 2026-08-24: eyebrow collapse, two sizes only) */}
          {!periodData && yearIdx != null && (pane === "albums" || pane === "songs") && <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)", marginBottom: 8 }}>albums &amp; songs aren't split by year — showing all-time for this slice.</div>}
          <div className="mp-resbody">
          {/* a period was picked but its detail file is still on the way (it loads on the pick
              since 2026-12-16): say so instead of showing the unfiltered list under its header */}
          {calPeriod && !periodData && <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: 12 }}>{cdState === "gone" ? "this " + calPeriod.gran + "’s detail isn’t available right now." : "loading that " + calPeriod.gran + "…"}</div>}
          {/* THE LIST IS A SAMPLE UNDER A PERIOD (2026-12-16): calendar-detail keeps each day's top
              artists, albums and songs only, so the rows cannot add up to the period. The header
              carries the true total; this line says in words how much of it the list holds. */}
          {periodData && pane !== "dna" && (() => {
            const n = pane === "artists" ? resultArtists.length : pane === "songs" ? resultMedia.songs.length : resultMedia.albums.length;
            if (!n) return null;
            return <div className="r-mono mp-listednote" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginBottom: 8 }}>
              top {fmt(n)} {pane} of the {calPeriod.gran} listed{pane === "artists" ? <> · {fmt(resListedPlays)} of {resPeriodWhole ? "its " + fmt(periodData.t) : "the " + calPeriod.gran + "’s"} plays</> : null} — the calendar keeps each day’s top {pane} only</div>;
          })()}
          {!(calPeriod && !periodData) && pane === "artists" && (resultArtists.length
            ? (disp === "grid"
              // r-hovgrid / r-hovtile / -art / -lbl: the accent ring the artist page puts on its
              // albums and sounds-like tiles. r-hovgrid pads top and left so the ring, drawn
              // outside the tile box, is not clipped by the grid edge. (Fuad 2026-09-13)
              ? <div className="mp-covergrid r-hovgrid">{resultArtists.slice(0, shownN).map((e, i) => { const a = e.a, kept = !!R.byId[a.id] || !!(R.expById && R.expById[a.id]); return (
                  <div key={a.id} className={"mp-coveritem" + (kept ? " r-hovtile" : "")} data-link={kept} onClick={() => kept && go("artist", a.id)}>
                    <div className="r-hovtile-art" style={{ position: "relative" }}><GenCover hue={a.hue || 210} name={a.name} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={4} />
                      <span className="r-mono" style={{ position: "absolute", top: 4, left: 5, fontSize: 8.5, color: "rgba(255,255,255,.85)", textShadow: "0 1px 2px #000" }}>{String(i + 1).padStart(2, "0")}</span></div>
                    <div className="mp-covernm r-hovtile-lbl">{a.name}</div><div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>{fmt(e.p)}</div></div>); })}</div>
              : <div className="cal-rows">{resultArtists.slice(0, shownN).map((e, i) => { const a = e.a, kept = !!R.byId[a.id] || !!(R.expById && R.expById[a.id]); return (
                  <div key={a.id} className="cal-row" data-link={kept} onClick={() => kept && go("artist", a.id)} {...(kept ? window.rKb(() => go("artist", a.id)) : {})}>
                    <span className="cal-rk">{String(i + 1).padStart(2, "0")}</span><GenCover hue={a.hue || 210} name={a.name} size={34} radius={3} />
                    <span className="cal-nm">{a.name}</span><span className="cal-pl">{fmt(e.p)}</span></div>); })}</div>)
            : <div style={{ color: "var(--ink-soft)" }}>Nothing matches this filter.</div>)}
          {!(calPeriod && !periodData) && (pane === "albums" || pane === "songs") && (() => {
            const isSongs = pane === "songs";
            const rows = isSongs ? resultMedia.songs : resultMedia.albums;
            if (!rows.length) return <div style={{ color: "var(--ink-soft)", fontFamily: "var(--mono)", fontSize: 12 }}>{(adSettled || periodData) ? "Nothing here." : "loading…"}</div>;
            const shown = rows.slice(0, shownN);
            if (resView === "grid") return (
              <div className="mp-medgrid">{shown.map((r, i) => {
                const hue = (R.byId[r.aid] || {}).hue || 210;
                const ck3 = r.title + "\x00" + r.artist;
                const albumCover = isSongs ? (songAlbumCover[ck3] || "") : (albumCoverMap2[ck3] || "");
                const mid = R.slug(r.artist) + "~" + R.slug(r.title);
                return (
                  <div key={r.aid + "|" + r.title + i} className="mp-medtile" data-link={true} onClick={() => go(isSongs ? "track" : "album", mid)} title={r.title}>
                    <GenCover hue={hue} name={r.title} image={albumCover} thumb={albumCover} size="100%" style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                    <div className="mp-medtile-title">{r.title}</div>
                    <div className="mp-medtile-plays">{isSongs ? r.artist + " · " : ""}{fmt(r.plays)}</div>
                  </div>
                );
              })}</div>
            );
            return <div className="cal-rows">{shown.map((r, i) => {
              const hue = (R.byId[r.aid] || {}).hue || 210;
              const ck3 = r.title + "\x00" + r.artist;
              const albumCover = isSongs ? (songAlbumCover[ck3] || "") : (albumCoverMap2[ck3] || "");
              const mid = R.slug(r.artist) + "~" + R.slug(r.title);
              return (
                <div key={r.aid + "|" + r.title + i} className="cal-row" data-link={true} onClick={() => go(isSongs ? "track" : "album", mid)} {...window.rKb(() => go(isSongs ? "track" : "album", mid))} title={`${r.title} →`}>
                  <span className="cal-rk">{String(i + 1).padStart(2, "0")}</span>
                  <GenCover hue={hue} name={r.title} image={albumCover} thumb={albumCover} size={34} radius={3} />
                  <div style={{ minWidth: 0, flex: 1 }}><div className="cal-nm" style={{ fontStyle: "italic" }}>{r.title}</div><div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)" }}>{r.artist}</div></div>
                  <span className="cal-pl">{fmt(r.plays)}</span>
                </div>
              );
            })}</div>;
          })()}
          {pane === "dna" && (resultDNA
            ? <div style={{ display: "flex", justifyContent: "center", padding: "6px 0" }}><div style={{ maxWidth: 340, width: "100%" }}>
                <Radar axes={["NRG", "MOOD", "ACOU", "BPM", "DANCE", "INSTR"]} values={resultDNA} values2={avg} run={true} size={300} />
                <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", textAlign: "center", marginTop: 6 }}>solid = this slice · dashed = your average</div></div></div>
            : <div style={{ color: "var(--ink-soft)" }}>No DNA for this slice.</div>)}
          {/* show-more: extends past the 10/25/50 baseline in 25s, so a deep slice can be read
              all the way down without making 200 the persisted default (Fuad 2026-08-09) */}
          {pane !== "dna" && (() => {
            const total = pane === "artists" ? resultArtists.length
              : pane === "songs" ? resultMedia.songs.length : resultMedia.albums.length;
            if (total <= shownN) return null;
            const next = Math.min(25, total - shownN);
            return (
              <div className="mp-more">
                <button onClick={() => setExtra(x => x + 25)}>show {next} more</button>
                <span className="r-mono">{shownN} of {fmt(total)}</span>
              </div>
            );
          })()}
          </div>
        </div>
      </div>

      <style>{`.map-ctl { display: flex; gap: 14px 18px; flex-wrap: wrap; align-items: center; margin-top: 6px; }
        /* THE LINE ABOVE THE MAP (audit B6, 2026-09-22). It carries three states — the help copy,
           the hovered/tapped bubble's readout, the focused-country breadcrumb — and its height is
           load-bearing: it must not change between them, or the map jumps whenever you read a dot.
           Fine pointers keep the exact rules it shipped with (one 26px nowrap line, ellipsis).
           Coarse pointers get TWO 19px lines and normal wrapping: at 360 the help copy is 456px of
           text in a 328px box, so the one-line version simply deleted the second half of the
           sentence. Still a fixed height, so the no-reflow guarantee holds on a phone too. */
        .mp-hint { font-family: var(--serif); font-size: 15px; color: var(--ink-soft); margin: 10px 0;
          height: 26px; line-height: 26px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        @media (pointer: coarse) {
          .mp-hint { height: 38px; line-height: 19px; white-space: normal; font-size: 13.5px;
            /* two lines, then an ellipsis — the genre-spread state ("showing X across the world…")
               is the one message that can still outrun the box, and it should say so rather than
               vanish. line-clamp is the only way to get an ellipsis on a wrapped line. */
            display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
        }
        /* the map band's columns must never grow past their share: bare fr / block children have an
           implicit min-width:auto, so a wide flow/results/list — or drilling a subgenre — could blow
           the whole band past the viewport. Pin every child + track to a 0 min (Fuad 2026-07-16). */
        .mp-grid, .mp-map, .mp-flow, .mp-results, .mp-list, .mp-stats, .mp-cal { min-width: 0; max-width: 100%; }
        .mp-map > .r-card, .mp-flow > .r-card { min-width: 0; max-width: 100%; }
        /* PC composition (Fuad, 2026-07-04): map · flow · results at 3:3:2, height-matched on
           one row; row 2 = deepest places stretched under map+flow, calendar squeezed to its
           right under the results. The results body is a flexed scroll well (height:0 + grow)
           so a long list can never inflate the shared row height — map/flow set it. */
        @media (min-width: 1150px) {
          /* map column widened (was 3fr:3fr:2fr) so the world fills its container instead of
             sitting small and letterboxed in a narrow cell (Fuad 2026-07-06) */
          .mp-grid { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr) minmax(0, 4fr); gap: var(--gap); align-items: stretch; }
          .mp-map { grid-column: 1; grid-row: 1; display: flex; flex-direction: column; }
          .mp-map > .r-card { flex: 1; display: flex; align-items: center; }
          .mp-flow { grid-column: 2; grid-row: 1; margin-top: 0 !important; display: flex; flex-direction: column; }
          .mp-flow > .r-card { flex: 1; }
          /* top padding 16 -> 13 so the artists/albums/songs/dna segment lands on exactly the same
             line as the flowmap s genres/bands/volume/share (Fuad 2026-09-13). Both cards are
             grid-row 1 of a stretch grid, so their tops are level; the flow card sets 13px on its own
             .r-card and its segment is the first child, as this one s is, so matching the padding is
             the whole alignment. */
          .mp-results { grid-column: 3; grid-row: 1; margin-top: 0 !important; padding: 13px 16px 12px !important;
            display: flex; flex-direction: column; min-height: 0; }
          /* the old 15px title step-down is gone: the title is mono-11 at every width now, so the
             band needs no override. Rows tightened one notch IN THE BAND ONLY (6px→4px vertical)
             — with the header cuts this is what fits all 10 default rows inside the map/flow
             height on 4K instead of 9.5 (Fuad 2026-08-24: PRO8L3M was the half row). */
          .mp-resbody { flex: 1 1 0; height: 0; min-height: 0; overflow-y: auto; padding-right: 4px; }
          .mp-results .cal-row { padding: 4px 6px; }
          .mp-results .mp-covergrid { grid-template-columns: repeat(5, 1fr); gap: 6px; }
          .mp-results .mp-covergrid .mp-covernm { font-size: 8.5px; }
          /* deepest-cities + stat strip sit ~2/3 the calendar's height: stop them stretching
             the shared row and cap the list well (Fuad 2026-07-06). Cut by one row-height so the
             whole band gets shorter (list scrolls internally, Fuad 2026-07-18). */
          .mp-list { grid-column: 1; grid-row: 2; margin-top: 0 !important; align-self: start; }
          .mp-list > div:last-child { max-height: 94px !important; }
          .mp-stats { grid-column: 2; grid-row: 2; margin-top: 0 !important; display: flex; align-self: start; }
          .mp-stats > .r-card { flex: 1; }
          .mp-cal { grid-column: 3; grid-row: 2; margin-top: 0 !important; }
        }
        /* mobile / tablet single-column stack order (Fuad 2026-07-18): map, flow, then RESULTS,
           then the calendar, and the deepest-places list + lifetime stats after. Below 1150 the
           band is one column, so drive the visual order with flex order (the grid above owns >=1150). */
        @media (max-width: 1149px) {
          .mp-grid { display: flex; flex-direction: column; }
          .mp-map { order: 1; } .mp-flow { order: 2; } .mp-results { order: 3; }
          .mp-cal { order: 4; } .mp-list { order: 5; } .mp-stats { order: 6; }
        }
        /* Sized to THIS row, not to the segmented controls elsewhere on the page (Fuad 2026-09-13).
           The row it sits on is text only — a 10px eyebrow and the 11px scope line, so ~13px tall —
           and matching .r-seg-sm s 25px made the button, not the text, set the head s height. 8.5px
           on 2px padding lands ~17.5px: still a legible pill, no longer the tallest thing in the row.
           flex 0 0 auto keeps it whole while the scope line beside it does the shrinking. */
        .mp-clear { font-family: var(--mono); font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase;
          padding: 2px 8px; line-height: 1.35; border-radius: 999px; border: 1px solid var(--accent-dim);
          color: var(--accent); background: var(--accent-bg); cursor: pointer; flex: 0 0 auto;
          white-space: nowrap; align-self: center; }
        .mp-clear:hover { background: transparent; }
        /* deepest countries/cities swatches: hollow at rest, filled when the row is hovered —
           the flow bands' quiet-until-cursor register (Fuad 2026-08-22) */
        .map-sw { background: transparent; box-shadow: inset 0 0 0 1.5px var(--sw); transition: background .15s; }
        .map-listrow:hover .map-sw { background: var(--sw); }
        /* a SELECTED row keeps the hovered swatch fill after the pointer leaves, so the place you
           picked stays legible while you read the panes it filtered (Fuad 2026-09-01). */
        .map-listrow[data-on] .map-sw { background: var(--sw); }
        /* cover grid: fixed columns so a lone last item doesn't stretch into an orphan */
        /* Relocated results scope. Sits at the head’s right edge on the kicker row; the middle
           span is the only flexible part, so a long place+genre clips there instead of pushing
           the play count onto a second line. */
        .mp-scope { display: flex; align-items: baseline; gap: 8px; min-width: 0; flex: 0 1 auto; }
        .mp-scope-eb { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-faint); flex: 0 0 auto; }
        .mp-scope-parts { font-size: 11px; color: var(--ink-soft); min-width: 0; flex: 0 1 auto;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .mp-scope-plays { font-size: 11px; color: var(--ink-soft); flex: 0 0 auto; }
        /* PHONE (2026-12-16 audit). The scope line is the only place the page says what is filtered,
           and at 344px it read "everywhere · all genre…": it wraps there instead of being cut. The
           year slider was a 4px line to hit with a thumb; the line stays 4px and the padding around
           it is the hit area (content-box, so the track is still only the line). */
        @media (max-width: 760px) {
          .mp-scope { flex-wrap: wrap; row-gap: 2px; }
          .mp-scope-parts { white-space: normal; overflow: visible; }
          /* .map-years in front: the base .map-slider rule sits LATER in this sheet and its background
             shorthand reset the clip to border-box, so the 26px hit area painted as a solid bar */
          .map-years .map-slider { box-sizing: content-box; padding: 13px 0; background-clip: content-box; }
        }
        /* phone: the breadcrumb gets its own row, the two segments share the next one */
        @media (max-width: 560px) { .mpf-head .mpf-crumb { flex-basis: 100% !important; } }   /* !important: the crumb's flex is inline */
        .mp-covergrid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
        .mp-coveritem { cursor: pointer; min-width: 0; }
        .mp-coveritem[data-link="false"] { cursor: default; }
        .mp-covernm { font-size: 10.5px; margin-top: 6px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .map-years { display: flex; gap: 10px; align-items: center; flex: 1 1 260px; min-width: 200px; }
        .map-play { font-family: var(--mono); font-size: 11px; letter-spacing: .08em; padding: 5px 11px; border-radius: 999px; border: 1px solid var(--accent); color: var(--accent); background: transparent; cursor: pointer; flex: none; }
        .map-play[data-on="true"] { background: var(--accent); color: #0c0a08; }
        .map-slider { flex: 1; min-width: 90px; height: 4px; -webkit-appearance: none; appearance: none; background: var(--bg-3); border-radius: 3px; outline: none; cursor: pointer; }
        .map-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 15px; height: 15px; border-radius: 50%; background: var(--accent); cursor: pointer; border: 2px solid var(--bg-2); }
        .map-slider::-moz-range-thumb { width: 15px; height: 15px; border-radius: 50%; background: var(--accent); cursor: pointer; border: 2px solid var(--bg-2); }
        .map-yrlabel { font-family: var(--mono); font-size: 10px; color: var(--ink-soft); flex: none; min-width: 56px; text-align: right; }
        .map-soundsel { font-family: var(--mono); font-size: 10px; padding: 4px 6px; border-radius: 999px; border: 1px solid var(--rule); color: var(--ink-soft); background: var(--bg-2); cursor: pointer; }
        .map-soundsel[data-on="true"] { border-color: var(--accent); color: var(--accent); }
        /* .map-limseg's own type/padding rule was removed 2026-08-24 — it was dead anyway
           (.mp-resctl .r-seg button outranks it 2 classes to 1) and it read as if the 10/25/50
           seg had a size of its own. It gets the shared results-control size below. */
        .mp-more { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 12px 0 2px; }
        .mp-more button { font-family: var(--mono); font-size: 10px; letter-spacing: .08em; text-transform: uppercase;
          padding: 6px 14px; border-radius: 999px; border: 1px solid var(--rule); background: none;
          color: var(--ink-soft); cursor: pointer; transition: border-color .15s, color .15s; }
        .mp-more button:hover { border-color: var(--accent-dim); color: var(--accent); }
        .mp-more .r-mono { font-size: 9.5px; color: var(--ink-faint); }
        /* RESULTS CONTROLS — artists/albums/songs/sound dna · list/grid · 10/25/50 now carry
           r-seg-sm in the markup, the SAME variant class as the flowmap's genres/bands segment,
           so they match by construction (Fuad 2026-08-24). The pixel-copy override that lived
           here is gone on purpose — a local copy of core's numbers is exactly what drifts. */
        @media (max-width: 1560px) { .mp-resctl { gap: 6px 8px; } }
        /* one line, clipped with a soft fade rather than an ellipsis (Fuad 2026-08-20). The mask
           is anchored to the element's RIGHT EDGE, and the element is full width, so a short title
           ends long before the fade zone and shows no fade at all — only an overflowing one runs
           into it. The full string stays available as the title attribute. */
        .mp-restitle { white-space: nowrap; overflow: hidden; min-width: 0;
          -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 56px), transparent 100%);
          mask-image: linear-gradient(to right, #000 calc(100% - 56px), transparent 100%); }
        .map-listrow { display: flex; align-items: center; gap: 10px; padding: 3px 4px; border-radius: 5px; cursor: pointer; transition: background .12s, box-shadow .12s; }
        .map-listrow:hover { background: var(--bg-3); }
        /* SELECTED row: the filled swatch (above) is the signal; this just holds the hover
           background so the row stays picked out. The accent hairline that was here went with the
           bubble's ring on 2026-09-01 — one marker, not three. */
        .map-listrow[data-on] { background: var(--bg-3); }
        /* min-width:0 on the GRID and the ROW, not only on the name (Fuad 2026-08-20: a long
           artist, album or song name pushed the play count past the edge of a phone screen).
           This is the Overview Results panel, and it carries its OWN copy of the .cal-* rules
           — so fixing the identical block in rotation-calendar.jsx never reached it.
           A grid track and a flex item both refuse to shrink below their content unless told
           they may, so however well .cal-nm clamps inside the row, the row itself could still
           widen and carry .cal-pl off the viewport. flex:none on the rank and the count stops
           either of them being what gives instead. */
        .cal-rows { display: grid; gap: 2px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
        .cal-row { display: flex; align-items: center; gap: 11px; padding: 6px 6px; border-radius: 6px; transition: background .12s; min-width: 0; overflow: hidden; }
        .cal-row[data-link="true"] { cursor: pointer; } .cal-row[data-link="true"]:hover { background: var(--bg-3); }
        .cal-rk { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); width: 18px; flex: none; }
        .cal-nm { font-size: 13.5px; flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cal-pl { font-family: var(--mono); font-size: 11px; color: var(--ink-soft); flex: none; }
        /* album/song cover grid in the results panel */
        .mp-medgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 10px; margin-bottom: 4px; }
        @media (min-width: 1150px) { .mp-results .mp-medgrid { grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px; } }
        .mp-medtile { min-width: 0; cursor: pointer; }
        .mp-medtile-title { font-size: 10px; margin-top: 5px; line-height: 1.2;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .mp-medtile-plays { font-family: var(--mono); font-size: 8.5px; color: var(--ink-faint);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`}</style>
    </div>
  );
}
