// rotation-artist.jsx — the artist page (split from rotation-views2.jsx, 2026-08-26; audit A5).
// ArtistView + MiniArtistView + the artist-page cards (flow, lineup, sound-similar, meta,
// portrait/words layer). Evaluation order preserved: this file replaces the first third of
// views2 at the same index.html position, so every later script still sees its definitions.

const DNA_AXES = ["NRG", "MOOD", "ACOU", "BPM", "DANCE", "INSTR"];

// Per-artist album/song streamgraph (reuses the Journey StreamGraph). Flow data lives in a
// separate artist-flow.js, lazy-loaded on the first artist-page visit so first paint stays lean.
function ArtistFlow({ id, hue, go, drill: drillProp, setDrill: setDrillProp, onAlbum, className }) {
  const get = () => (window.ROTATION_FLOW && window.ROTATION_FLOW.byId[id]) || (window.ROTATION_FLOW ? false : null);
  const [flow, setFlow] = React.useState(get);
  const [mode, setMode] = React.useState("albums");  // albums | songs
  // drill (album index when broken into its songs) can be CONTROLLED by the parent, so the
  // selection also scopes the artist page's Top-tracks + Sound-DNA cards (Fuad, 2026-07-07)
  const [drillS, setDrillS] = React.useState(null);
  const drill = drillProp !== undefined ? drillProp : drillS;
  const setDrill = setDrillProp || setDrillS;
  const [hi, setHi] = React.useState(-1);
  // report the drilled album object (name + per-track year series) upward
  React.useEffect(() => {
    if (onAlbum) onAlbum(drill != null && flow && flow.albums && flow.albums[drill] ? flow.albums[drill] : null);
  }, [drill, flow]);
  // audit B2 2026-09-22: ONE canonical tag for artist-flow.js (it was "rotation-flow-js" here and
  // at the twin below). The settle fires on a 404 too, where get() returns null and the flowmap
  // renders nothing — exactly what it already does for an artist with no flow record.
  React.useEffect(() => window.ensureShard("artist-flow.js", "ROTATION_FLOW", () => setFlow(get())), [id]);
  React.useEffect(() => { setMode("albums"); setDrill(null); setHi(-1); }, [id]);  // reset on artist change
  if (!flow) return null;
  if ((flow.albums || []).length < 1 && (flow.tracks || []).length < 1) return null;

  // singles→LP absorb: fold any absorbed-single album stream into its host LP stream so the single
  // stops appearing as its own blob and its plays count under the LP. Aggregation is already done
  // build-side (ARTIST_FLOW), so this is a defensive render-time pass over ROTATION_ALBUM_ABSORB —
  // it also keeps the flowmap correct if a stale single ever survives into the flow data.
  const absorbFold = (albums) => {
    const R = window.ROTATION, ABS = window.ROTATION_ALBUM_ABSORB;
    if (!R || !ABS || !albums || !albums.length) return albums;
    const out = [], byKey = new Map();
    for (const al of albums) {
      const k0 = id + "~" + R.slug(al.name), k = ABS[k0] || k0;
      if (k === k0 && !byKey.has(k)) { byKey.set(k, al); out.push(al); continue; }
      const host = byKey.get(k);
      if (host) { host.vals = host.vals.map((v, i) => v + (al.vals[i] || 0)); }   // single → LP stream
      else { byKey.set(k, al); out.push(al); }   // LP not seen yet — carry the single, host may merge later
    }
    return out;
  };
  let items, years, drillAlbum = null;
  if (mode === "songs") { items = flow.tracks; years = flow.years; }
  else if (drill != null && flow.albums[drill]) { drillAlbum = flow.albums[drill]; items = drillAlbum.tracks; years = drillAlbum.tyears; }
  else { items = absorbFold(flow.albums); years = flow.years; }
  const series = items.map((it, i) => ({ key: it.name + i, name: it.name, hue: (hue + (i - (items.length - 1) / 2) * 15 + 360) % 360, vals: it.vals, mute: !!it.other }));
  const canDrill = mode === "albums" && drill == null;
  // albums drill into their songs; songs (top-songs mode OR inside a drilled album) open the track page
  const onPick = canDrill
    ? ((s, i) => { if (!s.mute && (flow.albums[i].tracks || []).length) { setDrill(i); setHi(-1); } })
    : (go ? ((s) => { if (!s.mute) go("track", id + "~" + window.ROTATION.slug(s.name)); }) : null);

  return (
    <div className={"r-card" + (className ? " " + className : "")} style={{ padding: 18, touchAction: "manipulation" }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 10 }}>
        <span className="lbl"><b>How they played out</b></span>
        {/* r-seg-sm to match the covers/list toggle on the Albums card (Fuad 2026-09-13): this was
            the full-size segment, 9.5px on 7px/12px padding against their 9px on 3px/7px. */}
        <div className="r-seg r-seg-sm">
          {[["albums", "albums"], ["songs", "songs"]].map(([k, lbl]) =>
            <button key={k} data-on={mode === k} onClick={() => { setMode(k); setDrill(null); setHi(-1); }}>{lbl}</button>)}
        </div>
      </div>
      {drillAlbum && (
        <div className="r-mono" style={{ fontSize: 11, marginBottom: 8 }}>
          <span style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => { setDrill(null); setHi(-1); }}>‹ albums</span>
          <span style={{ margin: "0 8px", color: "var(--ink-faint)" }}>›</span>
          <span style={{ color: "var(--ink)" }}>{drillAlbum.name}</span>
        </div>
      )}
      {series.length < 1
        ? <div style={{ padding: 26, textAlign: "center", color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 11 }}>Nothing tagged over time here.</div>
        : <StreamGraph series={series} years={years} hi={hi} setHi={setHi} onPick={onPick} clickable={!!onPick} faint />}
      {series.length >= 1 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 12 }}>
          {series.map((s, i) => (
            <div key={s.key} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(-1)} onClick={() => onPick && onPick(s, i)}
              style={{ display: "inline-flex", alignItems: "center", gap: 7, transition: ".15s", opacity: hi < 0 || hi === i ? 1 : 0.34, cursor: onPick && !s.mute ? "pointer" : "default" }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: s.mute ? "oklch(0.55 0.02 270)" : `oklch(0.62 0.16 ${s.hue})`, flex: "none" }} />
              <span style={{ fontSize: 11, color: "var(--ink-soft)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 180 }}>{s.name}</span>
            </div>
          ))}
        </div>
      )}
      <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", marginTop: 10 }}>
        {canDrill ? "thickness = plays that year · click an album to break it into its songs"
          : drillAlbum ? "the songs on this record, over time — click one for its page" : "your top songs across the years — click one for its page"}
      </div>
    </div>
  );
}

// Lightweight page for an explorable artist that isn't in the kept top-205 (no full per-artist
// build). Shows what the EXPLORE record carries: plays, subgenres, listeners, debut, year shape.
// MiniArtistDetail — top tracks/albums for a long-tail artist, lazy-loaded from artist-detail.js
// (interned, fetched once on first mini-page visit so the main payload stays lean).
function MiniArtistDetail({ id, name, go }) {
  const [d, setD] = React.useState(window.ROTATION_ADETAIL || null);
  // `settled` = the shard resolved, either way. Audit B2 2026-09-22 (4.4): this view sat on
  // "loading the rest…" FOREVER when artist-detail.js 404'd, because the injection carried no
  // onerror. ensureShard fires either way, so a miss now renders the same nothing the view
  // already renders for an artist that is absent from the detail file.
  const [settled, setSettled] = React.useState(!!window.ROTATION_ADETAIL);
  const [simTab, setSimTab] = React.useState("lastfm");
  React.useEffect(() => window.ensureShard("artist-detail.js", "ROTATION_ADETAIL", () => {
    setD(window.ROTATION_ADETAIL || null); setSettled(true);
  }), []);
  if (!d) return settled ? null : <div className="r-card" style={{ padding: "16px 20px", color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 12 }}>loading the rest…</div>;
  const R = window.ROTATION, rec = d.d[id], NM = d.names;
  if (!rec) return null;
  const artistName = name || (R.expById && R.expById[id] && R.expById[id].name) || "";
  // rows link to the real track/album pages — same routes the kept-artist page uses
  const Col = ({ title, rows, kind }) => (rows && rows.length) ? (
    <div className="r-card" style={{ padding: 18 }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 10 }}><span className="lbl"><b>{title}</b></span></div>
      {rows.map(([ti, p], i) => (
        <div key={i} className="r-track-row" onClick={() => go(kind, R.slug(artistName) + "~" + R.slug(NM[ti]))}
          style={{ display: "flex", alignItems: "center", gap: 10, padding: "5px 2px", borderBottom: "1px solid var(--rule)", cursor: "pointer" }}>
          <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", width: 18 }}>{String(i + 1).padStart(2, "0")}</span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{NM[ti]}</span>
          <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>{fmt(p)}</span>
        </div>))}
    </div>) : null;
  return (
    <div style={{ display: "grid", gap: "var(--gap)" }}>
      {rec.bio && <div className="r-card" style={{ padding: "16px 20px", fontSize: 13.5, lineHeight: 1.6, color: "var(--ink-soft)" }}>{rec.bio}</div>}
      {(rec.t || rec.al) && <div className="m-stack" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--gap)" }}>
        <Col title="Top tracks" rows={rec.t} kind="track" />
        <Col title="Top albums" rows={rec.al} kind="album" />
      </div>}
      {((rec.sim && rec.sim.length > 0) || (R.AUDIO && R.AUDIO[id])) && <div className="r-card" style={{ padding: 18 }}>
        <div className="r-card-h" style={{ padding: 0, marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className="lbl"><b>Sounds like</b></span>
          <div className="r-seg">
            {rec.sim && rec.sim.length > 0 && <button data-on={simTab === "lastfm"} onClick={() => setSimTab("lastfm")}>last.fm</button>}
            {R.AUDIO && R.AUDIO[id] && <button data-on={simTab === "sound"} onClick={() => setSimTab("sound")}>by sound</button>}
          </div>
        </div>
        {(simTab === "sound" || !(rec.sim && rec.sim.length)) && R.AUDIO && R.AUDIO[id] ? <SoundSimilar id={id} go={go} /> : (
        /* Sounds like — inside the dossier this is compacted to ONE ROW (mav-simrow: cap 6, no wrap);
           the wider band page keeps the wrapping auto-fill grid (Fuad 2026-07-18). */
        <div className="mav-simrow r-hovgrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(110px,1fr))", gap: 12 }}>
          {/* no in-library status here either — see the band-page tiles for why the name-match
              miss is not evidence of absence. A real record still shows its play count. */}
          {rec.sim.slice(0, 6).map((name, i) => { const rid = (R.idForName && R.idForName(name)) || R.slug(name); const s = R.byId[rid] || (R.expById && R.expById[rid]); return (
            <div key={name + i} className={s ? "r-hovtile" : ""} onClick={() => s && go("artist", rid)} style={{ cursor: s ? "pointer" : "default" }}>
              <div className="r-hovtile-art">
                <GenCover hue={s ? s.hue : 210} name={name} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={4} />
              </div>
              <div className="r-hovtile-lbl" style={{ fontSize: 12, lineHeight: 1.2, marginTop: 6 }}>{name}</div>
              {s ? <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)" }}>{fmt(s.plays)} plays →</div> : null}
            </div>); })}
        </div>)}
      </div>}
      {rec.mem && rec.mem.length > 0 && <div className="r-card" style={{ padding: 18 }}>
        <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}><span className="lbl"><b>Members</b></span><span className="meta">musicbrainz · discogs</span></div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{rec.mem.map(m => <span key={m} className="r-chip" style={{ fontSize: 11 }}>{m}</span>)}</div>
      </div>}
      <ArtistScreenCard id={id} name={name} />
    </div>
  );
}

// ── ON SCREEN (2026-12-15, Fuad: "have a section on what movies, shows, games etc. the artist is
// related to") ───────────────────────────────────────────────────────────────────────────────
// The films, series and games an artist scored or has a song in, read from R.SCREEN — the
// build's CROSS-REFERENCES join of three sources: soundtrack albums actually in the library,
// Culture's composer credits, and the hand ledger screen-links.json. R.SCREEN rides the deferred
// payload, so the card is simply absent until it lands, and absent for good on an artist with no
// row. A row is [workIndex, role ("s" score | "g" song), plays, track?]; the work carries its
// Culture id when Culture knows it, which is what turns the right-hand cell into a door: your
// rating for something seen, "on your watchlist" for something not yet. Eight rows at rest.
function ArtistScreenCard({ id, name }) {
  const [open, setOpen] = React.useState(false);
  const R = window.ROTATION, S = R && R.SCREEN;
  const rows = S && S.by && S.by[id];
  if (!rows || !rows.length) return null;
  const total = rows.reduce((s, r) => s + (r[2] || 0), 0);
  const shown = open ? rows : rows.slice(0, 8);
  const door = (w) => {
    if (!w.c) return null;
    const href = "/culture/#/" + (w.w ? "wishlist" : "library") + "?open=" + encodeURIComponent(w.c);
    const txt = w.w ? "on your watchlist" : w.r ? "you rated it " + w.r + (w.f ? " ★" : "") : "in Culture";
    return <a className="av-screen-door" href={href} title="open this in Culture">{txt} ↗</a>;
  };
  return (
    <div className="r-card av-screen" style={{ padding: 18 }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}>
        <span className="lbl">On <b>screen</b></span>
        <span className="meta">{rows.length} {rows.length === 1 ? "title" : "titles"}</span></div>
      <div style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: 10 }}>
        Films, series and games with {name}'s music in them{total > 0
          ? <> — <b style={{ color: "var(--ink)" }}>{fmt(total)}</b> {total === 1 ? "play" : "plays"} of that music here</> : null}.
      </div>
      <div>
        {shown.map((r) => {
          const w = S.works[r[0]];
          const bits = [w.k || null, r[1] === "g" ? "song" : "score", r[3] ? "“" + r[3] + "”" : null, r[2] ? fmt(r[2]) + (r[2] === 1 ? " play" : " plays") : null].filter(Boolean);
          return (
            <div key={r[0]} className="av-screen-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="av-screen-t">{w.t}{w.y ? <span className="av-screen-y"> {w.y}</span> : null}</div>
                <div className="av-screen-sub">{bits.join(" · ")}</div>
              </div>
              {door(w)}
            </div>
          );
        })}
      </div>
      {rows.length > 8 && (
        <button className="av-screen-more" onClick={() => setOpen(v => !v)} aria-expanded={open}>
          {open ? "fewer" : "all " + rows.length}
        </button>
      )}
      {/* the card carries its own rules: it renders under both the full artist page and the mini
          dossier, and only the first of those ships the av-* stylesheet. No backticks in here. */}
      <style>{`
        .av-screen-row { display: flex; align-items: center; gap: 12px; padding: 7px 2px; border-bottom: 1px solid var(--rule); }
        .av-screen-row:last-child { border-bottom: 0; }
        .av-screen-t { font-size: 13px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .av-screen-y { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); }
        .av-screen-sub { font-family: var(--mono); font-size: 9.5px; letter-spacing: .06em; text-transform: uppercase;
          color: var(--ink-faint); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .av-screen-door { flex: none; font-family: var(--mono); font-size: 9.5px; letter-spacing: .06em; text-transform: uppercase;
          color: var(--ink-soft); text-decoration: none; white-space: nowrap; transition: color .15s; }
        .av-screen-door:hover { color: var(--accent); }
        .av-screen-more { margin-top: 12px; background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 3px 9px;
          color: var(--ink-faint); cursor: pointer; font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
          transition: color .15s, border-color .15s; }
        .av-screen-more:hover { color: var(--accent); border-color: var(--accent-dim); }
        .av-screen-more:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      `}</style>
    </div>
  );
}

function MiniArtistView({ a, go }) {
  const R = window.ROTATION;
  const subs = (a.s || []).map(i => R.SUBS[i] && R.SUBS[i].name).filter(Boolean);
  const years = React.useMemo(() => Object.keys(R.CLOCK_BY_YEAR).map(Number).sort((x, y) => x - y), []);
  const spark = a.yp ? years.map(y => a.yp[y] || 0) : null;
  const L = a.l ? (a.l >= 1e6 ? (a.l / 1e6).toFixed(1) + "M" : a.l >= 1000 ? Math.round(a.l / 1000) + "k" : a.l) : null;
  const af = R.AUDIO && R.AUDIO[a.id];   // measured audio is shipped for the long tail too
  const dna = af ? [af[0], af[1], af[2], af[3], af[4], af[5]] : null;
  const avg = React.useMemo(() => { const ks = ["energy", "valence", "acoustic", "tempo", "dance", "instr"]; return ks.map(k => R.ARTISTS.reduce((s, x) => s + x.audio[k], 0) / R.ARTISTS.length); }, []);
  const soundAlike = React.useMemo(() => {
    const me = R.AUDIO && R.AUDIO[a.id]; if (!me) return [];
    const out = [];
    for (const sid in R.AUDIO) { if (sid === a.id) continue; const v = R.AUDIO[sid]; let d = 0; for (let k = 0; k < 6; k++) { const dd = me[k] - v[k]; d += dd * dd; } out.push([sid, d]); }
    return out.sort((x, y) => x[1] - y[1]).slice(0, 6).map(e => e[0]);
  }, [a.id]);
  // COMPACT DOSSIER (Fuad 2026-07-17): sparse explore artists (showing-teeth etc.) looked scattered
  // when 1-2 of the three row modules had no data. Count the row modules that actually carry data —
  // spark (year plays), Sound DNA (measured audio), flow (albums/tracks over time) — and when 2 or
  // fewer survive, drop the row/grid layout for ONE centered card that stacks whatever exists as
  // SECTIONS (portrait/gist, spark, DNA, then the MiniArtistDetail body). Full-module artists (all 3)
  // keep the existing layout untouched. Flow presence is read lazily so the decision settles once
  // artist-flow.js lands (mirrors ArtistFlow's own loader) rather than flickering.
  const [flowReady, setFlowReady] = React.useState(!!window.ROTATION_FLOW);
  // audit B2 2026-09-22: same shard, same canonical tag as ArtistFlow's loader above — whichever
  // mounts first pays. flowRec below re-tests window.ROTATION_FLOW, so a 404 settles the decision
  // as "no flow module" rather than leaving the layout undecided.
  React.useEffect(() => window.ensureShard("artist-flow.js", "ROTATION_FLOW", () => setFlowReady(true)), [a.id]);
  // Header "needle drop" for a long-tail artist too — the most-played track that has a playable
  // preview from EITHER source: a Spotify hash (track-previews.js) OR a vetted iTunes URL
  // (preview-fallback.js, keyed artistSlug~trackSlug). Fractalize etc. get a preview here just like
  // kept artists do. Top tracks live in artist-detail.js (ROTATION_ADETAIL); we lazy-load all three
  // and re-render on each load, then let ShNeedle resolve whichever source the chosen key carries.
  const [prevReady, setPrevReady] = React.useState(!!(window.ROTATION_PREVIEWS && window.ROTATION_PREVIEW_FALLBACK && window.ROTATION_ADETAIL));
  React.useEffect(() => {
    // audit B2 2026-09-22: the three-arg local loader is gone (two of its three calls passed no
    // id at all). ensureShard derives one tag per file, so these share the very tags the artist
    // page and the search overlay use, and bump runs on a 404 too — the needle then simply has
    // no source, which ShNeedle already handles.
    const bump = () => setPrevReady(p => !p ? true : p);
    const offs = [
      window.ensureShard("track-previews.js", "ROTATION_PREVIEWS", bump),
      window.ensureShard("preview-fallback.js", "ROTATION_PREVIEW_FALLBACK", bump),
      window.ensureShard("artist-detail.js", "ROTATION_ADETAIL", bump),
    ];
    return () => offs.forEach(off => off());
  }, [a.id]);
  // {key, title} — see the twin in the artist page below. Falls through to the most-played track
  // when neither preview table has it, so ShNeedle can attempt a track-verified lookup instead of
  // the header simply having no needle.
  const needleKey = React.useMemo(() => {
    const P = window.ROTATION_PREVIEWS, F = window.ROTATION_PREVIEW_FALLBACK, D = window.ROTATION_ADETAIL;
    const rec = D && D.d && D.d[a.id];
    if (!rec || !rec.t || !rec.t.length) return null;
    const ranked = rec.t.slice().sort((x, y) => (y[1] || 0) - (x[1] || 0));
    for (const [ti] of ranked) {
      const title = D.names[ti];
      const k = R.slug(a.name) + "~" + R.slug(title);
      if ((P && P[k]) || (F && F[k])) return { key: k, title };
    }
    const topTitle = D.names[ranked[0][0]];
    return topTitle ? { key: R.slug(a.name) + "~" + R.slug(topTitle), title: topTitle } : null;
  }, [a.id, prevReady]);

  const sparkHas = !!(spark && spark.some(v => v > 0));
  const dnaHas = !!dna;
  const flowRec = flowReady && window.ROTATION_FLOW && window.ROTATION_FLOW.byId[a.id];
  const flowHas = !!(flowRec && (((flowRec.albums || []).length >= 1) || ((flowRec.tracks || []).length >= 1)));
  const moduleCount = (sparkHas ? 1 : 0) + (dnaHas ? 1 : 0) + (flowHas ? 1 : 0);
  const compact = moduleCount <= 2;

  // shared header — identical in both layouts
  const header = (
    <div style={{ display: "flex", gap: 26, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 24 }}>
      <GenCover hue={a.hue} name={a.name} size={120} radius={6} />{/* auto-resolves THUMBS + Spotify-alt fallback */}
      <div style={{ flex: 1, minWidth: 240 }}>
        <div className="r-kicker">explore{a.d ? ` · est. ${a.d}` : ""}</div>
        <h1 className="r-title" style={{ fontSize: "clamp(32px,4.5vw,54px)" }}>{a.name}<span className="dot">.</span></h1>
        <ArtistMeta gender={a.g} life={a.ty ? { type: a.ty, ended: !!a.ed, end: a.en } : null} size={16} />
        <div style={{ display: "flex", gap: 7, marginTop: 12, flexWrap: "wrap" }}>
          {subs.slice(0, 6).map(s => <span key={s} className="r-chip link" title={`Explore ${s} →`} onClick={() => go("explore", s)}>{s}</span>)}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
          {needleKey && <ShNeedle trackKey={needleKey.key} track={needleKey.title} artist={a.name} hue={a.hue} />}
          {[["last.fm", `https://www.last.fm/music/${encodeURIComponent(a.name)}`], ["Spotify", `https://open.spotify.com/search/${encodeURIComponent(a.name)}`]].map(([l, h]) =>
            <a key={l} href={h} target="_blank" rel="noopener noreferrer" style={{ fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".08em", textTransform: "uppercase", padding: "6px 11px", borderRadius: 999, border: "1px solid var(--rule)", color: "var(--ink-soft)", textDecoration: "none" }}>{l} ↗</a>)}
        </div>
      </div>
      <div style={{ display: "flex", gap: 26 }}>
        <div><div className="r-stat-n" style={{ fontSize: 34 }}>{fmt(a.plays)}</div>
          <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>plays</div></div>
        {L && <div><div className="r-stat-n" style={{ fontSize: 34 }}>{L}</div>
          <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>listeners ww</div></div>}
      </div>
    </div>
  );

  // spark + DNA sections, shared markup (rendered in the row band OR stacked in the dossier)
  const sparkSection = sparkHas ? (
    <div className="r-card av-minicard av-spark-card" style={{ padding: 18 }}>
      <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".14em", textTransform: "uppercase", marginBottom: 12 }}>Plays by year</div>
      <Spark data={spark} w={300} h={64} run={true} stroke="var(--accent)" fill="var(--accent-bg)" />
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
        <span className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)" }}>{years[0]}</span>
        <span className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)" }}>{years[years.length - 1]}</span>
      </div>
    </div>
  ) : null;
  const dnaSection = dnaHas ? (
    <div className="r-card av-minicard av-mini-dna" style={{ padding: 18 }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 4 }}><span className="lbl"><b>Sound DNA</b></span></div>
      {/* two-column inside the dossier (change 3, Fuad 2026-07-18): radar LEFT, measure bars stacked
          row-by-row to its RIGHT. av-dna-split governs the columns; it falls back to stacked on
          narrow widths (and the non-dossier band keeps the radar-over-bars stack via its own rules). */}
      <div className="av-dna-split">
      <div className="av-dna-radar">
      <Radar axes={DNA_AXES} values={dna} values2={avg} run={true} size={224} />
      <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", textAlign: "center", marginTop: 4 }}>solid = {a.name.split(" ")[0]} · dashed = your average · measured</div>
      </div>
      <div className="av-dna-bars" style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9 }}>
        {[
          { k: "tempo", v: Math.round(50 + af[3] * 140), u: " bpm", f: af[3] },
          { k: "key", v: af[6] >= 0.5 ? "major" : "minor", f: af[6] },
          { k: "loud", v: Math.round(af[9]), u: " dB", f: Math.max(0, Math.min(1, (af[9] + 60) / 60)) },
          { k: "speech", v: Math.round(af[10] * 100), u: "%", f: af[10] },
          { k: "live", v: Math.round(af[11] * 100), u: "%", f: af[11] },
          { k: "pop", v: af[7], u: "/100", f: af[7] / 100 },
          { k: "followers", v: fmtK(af[8]), f: null },
        ].map(s => (
          <div key={s.k}>
            <div className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{s.k}</div>
            <div style={{ fontSize: 13, marginTop: 1, whiteSpace: "nowrap" }}>{s.v}{s.u && <span style={{ fontSize: 9, color: "var(--ink-faint)" }}>{s.u}</span>}</div>
            {s.f != null && <div style={{ height: 3, background: "var(--bg-3)", borderRadius: 2, marginTop: 5, overflow: "hidden" }}><div style={{ height: "100%", width: (s.f * 100) + "%", background: `oklch(0.62 0.15 ${a.hue})` }} /></div>}
          </div>
        ))}
      </div>
      </div>
    </div>
  ) : null;

  // COMPACT DOSSIER — one centered ~700px card, everything stacked as sections of a single document.
  if (compact) {
    return (
      <div className="r-view mav-compact">
        <button className="r-back" onClick={() => go("explore")}>← explore</button>
        {/* HEADER constrained to the dossier width (Fuad 2026-07-18): on sparse pages the page
            header ran wider than the dossier card and broke the single-column read. Wrapping it in
            mav-dossier-head (same 700px cap, centered) aligns header + dossier as one column. */}
        <div className="mav-dossier-head">{header}</div>
        <div className="mav-dossier">
          {/* portrait/gist first, if this artist has a portrait entry */}
          <PortraitCard id={a.id} go={go} />
          {sparkSection}
          {dnaSection}
          {/* the rest of the long-tail detail (bio, top tracks/albums, similar) as the closing sections */}
          <MiniArtistDetail id={a.id} name={a.name} hue={a.hue} go={go} />
        </div>
        <style>{`
          /* compact dossier — a single centered column so a sparse explore artist reads as one
             composed document, not scattered cards. The inner cards keep their own r-card chrome
             but line up in one narrow stack. No backticks in this comment. */
          /* minmax(0,1fr) (Fuad 2026-08-16, the Fu Manchu "tabulated" report): without it the single
             implicit column grows to the widest child's MIN-CONTENT — the simrow's fixed-size cover
             tiles forced ~560px, the whole dossier overflowed the phone viewport, and justify-self
             centering (spark card) centered inside that oversized column, i.e. shoved right and
             clipped. A compressible column keeps the dossier at viewport width; the simrow's own
             overflow:hidden then does its job. */
          .mav-dossier { max-width: 700px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--gap); }
          .mav-dossier > .av-minicard { max-width: none; }
          /* Plays by year is a small centered lego block in the dossier too (Fuad 2026-07-20).
             Capping it here (higher specificity than the max-width:none above) means it is never
             full width in ANY state — including the brief pre-flow-load window when a minirow
             artist momentarily renders as a 2-module dossier. */
          .mav-dossier > .av-minicard.av-spark-card { max-width: 340px; justify-self: center; }
          /* header shares the dossier's width + centering so everything reads as one column. */
          .mav-dossier-head { max-width: 700px; margin: 0 auto; }
          /* Sounds like (change 2): ONE row of similar-artist tiles inside the dossier — override the
             auto-fill wrap with a single non-wrapping row, tiles flow left to right and are capped in
             JS at 6 so they don't overflow. Only applies within the dossier column. */
          /* overflow was hidden here and it clipped the hover ring's top and left edges — the
             2px box-shadow is drawn OUTSIDE the tile's box, and .r-hovgrid pads 3px on those two
             sides precisely so it has somewhere to land (2026-08-20). Clipping at the padding box
             cancelled that. It is not needed either: the row is nowrap with flex 1 1 0 children,
             so tiles SHRINK to fit rather than overflowing, and JS caps the list at 6.
             (Fuad 2026-08-24: "the top left has its top and left sides' strokes cut".) */
          .mav-dossier .mav-simrow { display: flex !important; flex-wrap: nowrap; overflow: visible; }
          .mav-dossier .mav-simrow > * { flex: 1 1 0; min-width: 0; }
          .mav-dossier .mav-simrow > * > div:not(:first-child) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          /* Sound DNA two-column (change 3): radar LEFT, measure bars stacked row-by-row RIGHT.
             The bars grid is forced to a single column so each measure is its own row beside the
             radar. Falls back to stacked (radar over bars) below 560px. Dossier-scoped only.
             !important because the bars grid carries inline grid-template-columns / margin-top
             defaults for the band page, which we must beat here. */
          .mav-dossier .av-dna-split { display: grid; grid-template-columns: 224px minmax(0, 1fr); gap: 20px; align-items: center; }
          .mav-dossier .av-dna-split .av-dna-bars { margin-top: 0 !important; grid-template-columns: 1fr !important; gap: 11px; }
          @media (max-width: 560px){
            .mav-dossier .av-dna-split { grid-template-columns: 1fr; gap: 12px; }
            .mav-dossier .av-dna-split .av-dna-bars { margin-top: 14px !important; grid-template-columns: repeat(4, 1fr) !important; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="r-view mav-band">
      <button className="r-back" onClick={() => go("explore")}>← explore</button>
      {header}
      {/* secondary modules — a CENTERED flex band with a consistent card width. Full 3-module artists
         fill the row in thirds; the compact-dossier path above handles the sparse (<=2 module) case,
         so this band now only runs for full-module artists (Fuad 2026-07-17). The m-stack breakpoint
         collapses it to a single column at <=860px. */}
      <div className="av-minirow" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "var(--gap)", alignItems: "flex-start", marginBottom: "var(--gap)" }}>
      {sparkSection}
      {dnaSection}
      <ArtistFlow id={a.id} hue={a.hue} go={go} className="av-minicard" />
      </div>
      <MiniArtistDetail id={a.id} name={a.name} hue={a.hue} go={go} />
      <style>{`
        /* the whole 3-module explore page stays a centered column (Fuad 2026-07-24): .r-view has no
           width cap, so on a wide monitor MiniArtistDetail ("description onwards") ran full-bleed —
           the "full width" Fluke/Ils complaint. Thin mini-page content never earns the full viewport. */
        .mav-band { max-width: 1120px; margin: 0 auto; }
        /* sparse mini-artist band: every surviving module gets the SAME flex-basis and cap, so a
           lone survivor centers at a readable width (not a full-page slab), a pair sits as equal
           halves, and a full trio fills the row in thirds — a composed band at any survivor count. */
        .av-minirow > .av-minicard { flex: 1 1 360px; max-width: 540px; }
        /* Plays by year stays a small lego block here too — never grabs a full third/half of the band. */
        .av-minirow > .av-spark-card { flex: 0 1 300px; max-width: 340px; }
        /* Sound DNA is content-narrow (radar + a 4-col stat grid); keep it from stretching so wide
           it reads sparse — a tighter cap keeps it tidy next to a sparkline or on its own. */
        .av-minirow > .av-mini-dna { flex: 1 1 320px; max-width: 440px; }
        /* mirror the m-stack breakpoint: one full-width column on small screens */
        @media (max-width: 860px){
          .av-minirow > .av-minicard { flex: 1 1 100%; max-width: none; }
          /* ...but Plays by year stays a small centered lego block on mobile too — the full-width
             rule above would otherwise strand the 300px sparkline in a full-width card (Fuad 2026-07-20). */
          .av-minirow > .av-spark-card { flex: 0 1 300px; max-width: 300px; }
        }
      `}</style>
    </div>
  );
}
// WeightRadar — the Sound DNA hexagon, but draggable: pull each axis out to weight it more, in to
// weight it less. The artist's actual DNA shows dashed underneath for reference.
function WeightRadar({ axes, weights, setWeight, dna }) {
  const size = 234, cx = size / 2, cy = size / 2, maxR = size / 2 - 32, N = axes.length;
  const ref = React.useRef(null);
  const [drag, setDrag] = React.useState(-1);
  const ang = (i) => (-Math.PI / 2) + i * 2 * Math.PI / N;
  const P = (i, r) => [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))];
  const poly = (pts) => pts.map(p => p.map(n => n.toFixed(1)).join(",")).join(" ");
  const update = (i, e) => { const r = ref.current.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * size, y = (e.clientY - r.top) / r.height * size; const a = ang(i); const proj = (x - cx) * Math.cos(a) + (y - cy) * Math.sin(a); setWeight(axes[i].k, Math.max(0, Math.min(2, Math.round(proj / maxR * 2 * 20) / 20))); };
  const onMove = (e) => { if (drag >= 0) { e.preventDefault(); update(drag, e); } };
  const wPoly = axes.map((a, i) => P(i, (weights[a.k] / 2) * maxR));
  const dPoly = dna ? axes.map((a, i) => P(i, Math.max(0, Math.min(1, dna[i])) * maxR)) : null;
  return (
    <svg ref={ref} viewBox={`0 0 ${size} ${size}`} style={{ width: "100%", maxWidth: size, height: "auto", display: "block", margin: "0 auto", touchAction: "none" }}
      onPointerMove={onMove} onPointerUp={() => setDrag(-1)} onPointerLeave={() => setDrag(-1)} onPointerCancel={() => setDrag(-1)}>
      {[0.5, 1].map(f => <polygon key={f} points={poly(axes.map((a, i) => P(i, f * maxR)))} fill="none" stroke="var(--rule)" strokeWidth="0.5" />)}
      {axes.map((a, i) => { const [x, y] = P(i, maxR); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--rule)" strokeWidth="0.5" />; })}
      {dPoly && <polygon points={poly(dPoly)} fill="var(--accent)" fillOpacity="0.07" stroke="var(--accent)" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="3 3" />}
      <polygon points={poly(wPoly)} fill="var(--accent)" fillOpacity="0.16" stroke="var(--accent)" strokeWidth="1.5" />
      {axes.map((a, i) => { const [x, y] = wPoly[i]; return <circle key={i} cx={x} cy={y} r={drag === i ? 8 : 6} fill="var(--accent)" stroke="var(--bg-2)" strokeWidth="2" style={{ cursor: "grab" }}
        onPointerDown={(e) => { e.preventDefault(); setDrag(i); try { ref.current.setPointerCapture(e.pointerId); } catch (x) {} }} />; })}
      {axes.map((a, i) => { const [x, y] = P(i, maxR + 16); return <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontFamily="var(--mono)" fontSize="9" fill={weights[a.k] == 0 ? "var(--ink-faint)" : "var(--ink-soft)"}>{a.label}</text>; })}
    </svg>
  );
}
// TouchSlider — a pointer-capture range control. Native <input type=range> drops the drag the moment
// a finger slides off the 3px track; here setPointerCapture keeps tracking the finger anywhere on
// screen until release. Big invisible vertical hit area, optional centre-anchored fill (for bipolar
// sliders like obscure↔famous).
function TouchSlider({ min, max, step, value, onChange, center }) {
  const ref = React.useRef(null);
  const drag = React.useRef(false);
  const set = (clientX) => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    let t = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    let v = Math.round((min + t * (max - min)) / step) * step;
    onChange(Math.max(min, Math.min(max, +v.toFixed(4))));
  };
  const pct = ((value - min) / (max - min)) * 100;
  const fill = center ? { left: Math.min(50, pct) + "%", width: Math.abs(pct - 50) + "%" } : { left: 0, width: pct + "%" };
  return (
    <div ref={ref} className="ts-hit"
      onPointerDown={(e) => { e.preventDefault(); drag.current = true; try { ref.current.setPointerCapture(e.pointerId); } catch (x) {} set(e.clientX); }}
      onPointerMove={(e) => { if (drag.current) { e.preventDefault(); set(e.clientX); } }}
      onPointerUp={() => { drag.current = false; }} onPointerLeave={() => {}} onPointerCancel={() => { drag.current = false; }}>
      <div className="ts-track"><div className="ts-fill" style={fill} /><div className="ts-thumb" style={{ left: pct + "%" }} /></div>
    </div>
  );
}

// SoundSimilar — weighted nearest-neighbour discovery. Distance over the measured audio axes (the 6
// main weighted via a draggable DNA radar, the rest via sliders), a genre-overlap term, an
// obscure↔famous lean. Shows 6/10/20.
function SoundSimilar({ id, go, ctl }) {
  const R = window.ROTATION;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const AX = React.useMemo(() => [
    { i: 0, k: "energy", l: "NRG", n: v => v }, { i: 1, k: "mood", l: "MOOD", n: v => v }, { i: 2, k: "acoustic", l: "ACOU", n: v => v },
    { i: 3, k: "tempo", l: "BPM", n: v => v }, { i: 4, k: "dance", l: "DANCE", n: v => v }, { i: 5, k: "instr", l: "INSTR", n: v => v },
    { i: 9, k: "loud", n: v => clamp((v + 60) / 60) }, { i: 10, k: "speech", n: v => v }, { i: 11, k: "live", n: v => v },
    { i: 6, k: "key", n: v => v }, { i: 12, k: "length", n: v => clamp((v - 60) / 300) },
  ], []);
  const MAIN = AX.slice(0, 6).map(a => ({ k: a.k, label: a.l }));
  const EXTRA = AX.slice(6);
  const cand = React.useMemo(() => {
    const ex = R.expById || {}, out = [];
    for (const cid in (R.AUDIO || {})) { const af = R.AUDIO[cid]; const rec = ex[cid] || R.byId[cid]; out.push({ id: cid, vec: AX.map(a => a.n(af[a.i])), s: (rec && rec.s) || [], pop: (af[7] || 0) / 100, rec }); }
    return out;
  }, [R, AX]);
  const meEntry = cand.find(c => c.id === id);
  const [w, setW] = React.useState(() => Object.fromEntries(AX.map(a => [a.k, 1])));
  const [genreW, setGenreW] = React.useState(1.2);
  const [lean, setLean] = React.useState(0);
  // count + tune-panel toggle can be lifted to the parent (Artist page renders them inline with the
  // last.fm/by-sound switch); fall back to internal state when uncontrolled (Fuad 2026-07-07)
  const [countI, setCountI] = React.useState(8);
  const [openI, setOpenI] = React.useState(false);
  const count = ctl ? ctl.count : countI, setCount = ctl ? ctl.setCount : setCountI;
  const open = ctl ? ctl.open : openI, setOpen = ctl ? ctl.setOpen : setOpenI;

  const results = React.useMemo(() => {
    if (!meEntry) return [];
    const meS = new Set(meEntry.s), wArr = AX.map(a => w[a.k]);
    return cand.filter(c => c.id !== id).map(c => {
      let dist = 0; for (let k = 0; k < wArr.length; k++) { const d = meEntry.vec[k] - c.vec[k]; dist += wArr[k] * d * d; }
      let inter = 0; for (const x of c.s) if (meS.has(x)) inter++;
      const jac = (meS.size + c.s.length - inter) ? inter / (meS.size + c.s.length - inter) : 0;
      return { c, score: -(dist + genreW * (1 - jac) * 3) + lean * c.pop * 2 };
    }).sort((a, b) => b.score - a.score).slice(0, count);
  }, [meEntry, cand, w, genreW, lean, count, id, AX]);

  if (!meEntry) return <div className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)" }}>no measured audio for this artist.</div>;
  const reset = () => { setW(Object.fromEntries(AX.map(a => [a.k, 1]))); setGenreW(1.2); setLean(0); };
  const genreLabel = genreW == 0 ? "ignored" : genreW < 0.9 ? "loose" : genreW < 1.8 ? "balanced" : "strict";

  return (
    <div>
      {!ctl && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <div className="r-seg r-seg-sm">{[8, 16, 24].map(n => <button key={n} data-on={count === n} onClick={() => setCount(n)}>{n}</button>)}</div>
        <button onClick={() => setOpen(o => !o)} className="r-mono" style={{ fontSize: 10, padding: "4px 10px", borderRadius: 999, border: "1px solid var(--rule)", background: open ? "var(--bg-3)" : "transparent", color: "var(--ink-soft)", cursor: "pointer" }}>tune {open ? "▴" : "▾"}</button>
      </div>}
      {open && (
        <div className="r-card" style={{ padding: "14px 16px", marginBottom: 12, background: "var(--bg-2)" }}>
          {/* ctl = artist-page card (lives in the narrow .av-simcard): the two-column
              radar|sliders grid can't fit ~318px, so restack to one column (av-tunestack)
              — radar centred on top, sliders full-width below. The uncontrolled dossier keeps
              the wide two-column form. m-stack still collapses both on phones. (Fuad 2026-08-16) */}
          <div className={"m-stack" + (ctl ? " av-tunestack" : "")} style={{ display: "grid", gridTemplateColumns: ctl ? "1fr" : "minmax(0,234px) 1fr", gap: "var(--gap)", alignItems: "center" }}>
            <div>
              <WeightRadar axes={MAIN} weights={w} setWeight={(k, v) => setW(p => ({ ...p, [k]: v }))} dna={meEntry.vec.slice(0, 6)} />
              <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)", textAlign: "center", marginTop: 2 }}>drag an axis · out = matters more · dashed = this artist</div>
            </div>
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px,1fr))", gap: "8px 12px" }}>
                {EXTRA.map(a => (
                  <div key={a.k}><span className="r-mono" style={{ fontSize: 8.5, letterSpacing: ".05em", textTransform: "uppercase", color: w[a.k] == 0 ? "var(--ink-faint)" : "var(--ink-soft)" }}>{a.k}</span>
                    <TouchSlider min={0} max={2} step={0.1} value={w[a.k]} onChange={v => setW(p => ({ ...p, [a.k]: v }))} /></div>
                ))}
              </div>
              <div style={{ display: "flex", gap: "12px 22px", flexWrap: "wrap", alignItems: "flex-start", marginTop: 16 }}>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <div className="r-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 8.5, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 4 }}>
                    <span>weight by shared genre</span><span style={{ color: genreW == 0 ? "var(--ink-faint)" : "var(--accent)" }}>{genreLabel}</span></div>
                  <TouchSlider min={0} max={2.5} step={0.1} value={genreW} onChange={setGenreW} />
                  <div className="r-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "var(--ink-faint)", marginTop: 2 }}><span>any sound</span><span>same scene</span></div>
                </div>
                <div style={{ flex: 1, minWidth: 160 }}>
                  <div className="r-mono" style={{ fontSize: 8.5, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 4 }}>lean</div>
                  <TouchSlider min={-1} max={1} step={0.1} value={lean} onChange={setLean} center />
                  <div className="r-mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 8, color: "var(--ink-faint)", marginTop: 2 }}><span>obscure</span><span>famous</span></div>
                </div>
              </div>
              <div style={{ textAlign: "right", marginTop: 10 }}><button onClick={reset} className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", background: "none", border: "none", cursor: "pointer" }}>reset</button></div>
            </div>
          </div>
        </div>
      )}
      {/* artist page (ctl set) pins the 4-across, two-row-then-scroll footprint; the dossier's
          uncontrolled use keeps the loose auto-fill wrap */}
      {(() => {
        const grid = <div className={"r-hovgrid " + (ctl ? "av-simgrid" : "")} style={ctl ? undefined : { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(80px,1fr))", gap: 10 }}>
          {results.map(({ c }) => { const s = c.rec, name = (s && s.name) || c.id, nav = !!(R.byId[c.id] || (R.expById && R.expById[c.id])); return (
            <div key={c.id} className={nav ? "r-hovtile" : ""} onClick={() => nav && go("artist", c.id)} style={{ cursor: nav ? "pointer" : "default" }}>
              <div className="r-hovtile-art">
                <GenCover hue={(s && s.hue) || 210} name={name} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={4} />
              </div>
              {/* ctl (artist-page card) uses the Albums tile system: 10px 2-line-clamped title +
                  8.5px "N plays" (no arrow). The uncontrolled dossier/fallback keeps the looser 12/9. */}
              <div className="r-hovtile-lbl" style={ctl
                ? { fontSize: 10, lineHeight: 1.2, marginTop: 6, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }
                : { fontSize: 12, lineHeight: 1.2, marginTop: 6 }}>{name}</div>
              {s && s.plays != null && <div className="r-mono" style={{ fontSize: ctl ? 8.5 : 9, color: "var(--ink-faint)" }}>{fmt(s.plays)} plays{ctl ? "" : " →"}</div>}
            </div>); })}
        </div>;
        return ctl ? <div className="av-simscroll">{grid}</div> : grid;
      })()}
      <style>{`.ts-hit { position: relative; padding: 9px 0; margin-top: 1px; cursor: pointer; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
        .ts-track { position: relative; height: 4px; border-radius: 4px; background: var(--bg-3); }
        .ts-fill { position: absolute; top: 0; height: 100%; border-radius: 4px; background: var(--accent); }
        .ts-thumb { position: absolute; top: 50%; width: 15px; height: 15px; border-radius: 50%; background: var(--accent); border: 2px solid var(--bg-2); transform: translate(-50%, -50%); box-shadow: 0 1px 3px rgba(0,0,0,.3); }`}</style>
    </div>
  );
}

// gender glyph (solo artists) + active/disbanded/deceased badge, from MusicBrainz. Accepts either the
// kept-artist shape (gender "Female", life {type,ended,end}) or the mini shape (g "f", ty/ed/en).
function genderGlyph(g) {
  const s = (g || "").toLowerCase();   // accepts full MB strings or the mini codes f/m/x
  if (s === "f" || s === "female") return { ch: "♀", label: "Female" };
  if (s === "m" || s === "male") return { ch: "♂", label: "Male" };
  if (s === "x" || s === "non-binary" || s === "other") return { ch: "⚧", label: s === "other" ? "Other" : "Non-binary" };
  return null;   // "Not applicable" / unknown → no glyph
}
function lifeBadge(life) {
  if (!life || !life.type) return null;
  const t = life.type[0].toLowerCase();
  if (life.ended) return { txt: t === "p" ? (life.end ? "Died " + life.end : "Deceased") : (life.end ? "Disbanded " + life.end : "Disbanded"), tone: "muted" };
  if (t === "g") return { txt: "Active", tone: "active" };   // living solo artists get no badge (noise)
  return null;
}
// VOCALS badge — GLYPH-FIRST (Fuad: "keep the gender glyphs"). The badge shows the mic + the gender
// SIGNS in lineup order (vx "fm" → ♀♂, "n" → ⚧); a solo act with no lineup vocals falls back to its
// own MusicBrainz gender rendered as the same single sign — the old standalone ♀/♂/⚧, now folded into
// the badge, so no artist loses their sign. The spelled-out words ride in the tooltip. Only the
// instrumental case ("") has no glyph, so it stays a word.
const _VOX_WORD = { m: "male", f: "female", n: "non-binary" };
const _VOX_GLYPH = { m: "♂", f: "♀", n: "⚧" };
function VocalsBadge({ vx, gender, size }) {
  let glyphs, text, tip;
  if (vx === undefined || vx === null) {
    // no lineup vocals data — fall back to the solo artist's own MusicBrainz gender sign, if any
    const g = genderGlyph(gender);
    if (!g) return null;
    glyphs = g.ch;
    tip = g.label.toLowerCase() + " vocals — vocalist gender (MusicBrainz)";
  } else if (vx === "") {
    text = "instrumental"; tip = "instrumental — no vocalist";   // no glyph exists for instrumental
  } else {
    const seen = [], gl = [], words = [];   // preserve lineup order, drop repeat dupes of the same gender
    for (const ch of vx) { const w = _VOX_WORD[ch]; if (w && !seen.includes(w)) { seen.push(w); gl.push(_VOX_GLYPH[ch]); words.push(w); } }
    glyphs = gl.join(""); tip = words.join(" + ") + " vocals — vocalist genders (MusicBrainz lineup / verified)";
  }
  return (
    <span className="r-mono" title={tip}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 9, letterSpacing: ".1em", textTransform: "uppercase", padding: "2.5px 8px", borderRadius: 999, border: "1px solid var(--rule-2)", color: "var(--ink-faint)" }}>
      <span style={{ fontSize: (size || 12) - 1, lineHeight: 1 }}>🎤</span>
      {glyphs ? <span style={{ fontSize: (size || 12), lineHeight: 1, letterSpacing: 0 }}>{glyphs}</span> : text}</span>
  );
}
function ArtistMeta({ gender, life, size, seenLive, onTour, vx }) {
  const g = genderGlyph(gender);   // still gates the early-return; the sign itself now renders inside VocalsBadge
  let b = lifeBadge(life);
  // Reactivated = a band killed for a while (death/breakup) that returned. Two sources:
  //  1. the hand-curated ledger (pins.json react:true → life.react) — the authoritative signal;
  //  2. derived: a "disbanded" GROUP with fresh tour dates (kept for artists not in the ledger).
  // Deceased Persons keep their badge: their events are tribute billings, not comebacks.
  if (b && life && life.react)
    b = { txt: "Reactivated", tone: "react", tip: `disbanded${life.end ? " " + life.end : ""} — since reactivated` };
  else if (b && onTour && life && life.ended && life.type[0].toLowerCase() !== "p")
    b = { txt: "Reactivated", tone: "react", tip: `on record as disbanded${life.end ? " " + life.end : ""} — yet they have upcoming dates` };
  if (!g && !b && !seenLive && !onTour && vx === undefined) return null;
  // on-tour badge: amber — upcoming Ticketmaster dates around the configured markets
  const ot = onTour ? { txt: "On tour" + (onTour[0] > 1 ? " ×" + onTour[0] : ""), tip: `${onTour[0]} upcoming date${onTour[0] !== 1 ? "s" : ""} around your markets · next: ${onTour[1]}${onTour[2] ? " · " + onTour[2] : ""}` } : null;
  // seen-live badge: purple, so it doesn't fight the green "Active" badge sitting next to it
  const sl = seenLive ? { txt: "Seen live" + (seenLive.count > 1 ? " ×" + seenLive.count : ""), tip: `you attended ${seenLive.count} show${seenLive.count !== 1 ? "s" : ""}${seenLive.first ? " · " + seenLive.first.slice(0, 4) + (seenLive.last && seenLive.last.slice(0, 4) !== seenLive.first.slice(0, 4) ? "–" + seenLive.last.slice(0, 4) : "") : ""}` } : null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 9, flexWrap: "wrap" }}>
      <VocalsBadge vx={vx} gender={gender} size={size} />
      {b && <span className="r-mono" title={b.tip} style={{ fontSize: 9, letterSpacing: ".1em", textTransform: "uppercase", padding: "2.5px 8px", borderRadius: 999, border: "1px solid " + (b.tone === "active" ? "oklch(0.6 0.13 150 / .5)" : b.tone === "react" ? "oklch(0.62 0.16 45 / .5)" : "var(--rule-2)"), color: b.tone === "active" ? "oklch(0.72 0.15 150)" : b.tone === "react" ? "oklch(0.75 0.16 45)" : "var(--ink-faint)", cursor: b.tip ? "help" : undefined }}>{b.txt}</span>}
      {ot && <span className="r-mono" title={ot.tip} style={{ fontSize: 9, letterSpacing: ".1em", textTransform: "uppercase", padding: "2.5px 8px", borderRadius: 999, border: "1px solid oklch(0.68 0.14 70 / .55)", color: "oklch(0.79 0.13 75)", cursor: "help" }}>{ot.txt}</span>}
      {sl && <span className="r-mono" title={sl.tip} style={{ fontSize: 9, letterSpacing: ".1em", textTransform: "uppercase", padding: "2.5px 8px", borderRadius: 999, border: "1px solid oklch(0.6 0.16 305 / .55)", color: "oklch(0.74 0.14 305)", cursor: "help" }}>🎤 {sl.txt}</span>}
    </div>
  );
}

// Shared "seen live" lookup — a track id (artistSlug~trackSlug) that appears in a setlist
// from a show Fuad attended. Built once from ROTATION.GIGS.liveSongs, reused across the
// artist top-tracks, album tracklist and track-page siblings so the 🎤 marker is consistent.
let _liveSet = null;
function seenLiveKey(trackId) {
  if (_liveSet === null) { const R = window.ROTATION; _liveSet = new Set((R && R.GIGS && R.GIGS.liveSongs) || []); }
  return _liveSet.has(trackId);
}
const LiveMark = ({ on }) => on
  ? <span className="r-livemark" title="You've watched this performed live">🎤</span>
  : null;
// "liked on Spotify" ♥ + per-track engagement bar — same track-row treatment as the 🎤 marker.
// Both read committed, PII-free data (window.ROTATION_LIKED, window.ROTATION_ENGAGE) keyed by
// artist~track slug. Engagement = [plays, skipPct]; the bar fills with the "listened through" share.
const likedKey = (key) => !!(window.ROTATION_LIKED && window.ROTATION_LIKED[key]);
const LikedMark = ({ on }) => on
  ? <span className="r-likemark" title="You liked this on Spotify">♥</span>
  : null;
const engOf = (key) => (window.ROTATION_ENGAGE || {})[key] || null;
const EngBar = ({ eng }) => {
  if (!eng) return null;
  const [plays, skipPct] = eng, keep = Math.max(0, 100 - skipPct);
  return <span className="r-engbar" title={`Spotify · ${plays} plays · ${keep}% listened through · ${skipPct}% skipped`}>
    <span className="r-engbar-fill" style={{ width: keep + "%" }} /></span>;
};

// Upcoming Ticketmaster dates for this artist (a.onTour is baked in; the full event list rides
// on the lazy tm-tour-lazy.js, loaded on demand). Sits above the Seen-live card on the page.
// ConcertRow moved here from the retired rotation-live-view.jsx (2026-08-27) — the artist
// page upcoming-shows list is its only consumer since LiveView was retired.
function ConcertRow({ g, onArtist }) {
  const d = new Date(g.date);
  const mo = d.toLocaleString("en", { month: "short" }).toUpperCase();
  return (
    <div className="r-gig" onClick={onArtist ? () => onArtist(g.artistId) : undefined}
      style={{ display: "grid", gridTemplateColumns: "44px 36px 1fr auto", gap: 13, alignItems: "center",
        padding: "11px 4px", borderBottom: "1px solid var(--rule)", cursor: onArtist ? "pointer" : "default" }}>
      <div style={{ textAlign: "center" }}>
        <div className="r-mono" style={{ fontSize: 9, color: "var(--accent)", letterSpacing: ".1em" }}>{mo}</div>
        <div className="r-stat-n" style={{ fontSize: 22 }}>{d.getDate()}</div>
      </div>
      <GenCover hue={g.hue} name={g.artist} size={36} radius={3} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 500, display: "flex", alignItems: "center", gap: 8 }}>
          {g.artist}{g.inLibrary && <span className="r-mono" style={{ fontSize: 8, color: "var(--accent)", border: "1px solid var(--accent-dim)", borderRadius: 3, padding: "1px 4px", letterSpacing: ".06em" }}>YOURS</span>}</div>
        <div style={{ fontSize: 11.5, color: "var(--ink-faint)" }}>{g.venue}</div>
      </div>
      <button className="r-alert">tickets ↗</button>
    </div>
  );
}

function ArtistTourCard({ a, go }) {
  const R = window.ROTATION;
  const [tour, setTour] = React.useState(window.ROTATION_TOUR || null);
  React.useEffect(() => {
    if (!a.onTour) return;   // unchanged: no dates announced, so the file is never wanted
    // audit B2 2026-09-22: ensureShard replaces the prev-tag / onload / onerror fork. The
    // fail-open outcome is identical — a 404 leaves ROTATION_TOUR undefined, the card falls to
    // the same empty {artists: []} and renders its no-dates state instead of spinning.
    return window.ensureShard("tm-tour-lazy.js", "ROTATION_TOUR", () => setTour(window.ROTATION_TOUR || { artists: [] }));
  }, []);
  if (!a.onTour) return null;
  const dfmt = window.fmtDate;   // core's "8 Mar 2026" formatter (dedup 2026-07-18)
  const rec = tour && tour.artists.find(x => x.id === a.id);
  const n = a.onTour[0];
  return (
    <div className="r-card" style={{ padding: 18 }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}>
        <span className="lbl">On <b>tour</b></span>
        <span className="meta" style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => go("gigs")}>tour explorer ↗</span></div>
      <div style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: rec ? 12 : 0 }}>
        {a.react
          ? <><b style={{ color: "oklch(0.75 0.16 45)" }}>Reactivated</b> — on record as disbanded, yet </>
          : <>{a.name} has </>}
        <b style={{ color: "var(--ink)" }}>{n}</b> upcoming date{n !== 1 ? "s" : ""} around your markets{a.seenLive ? <> · you've already seen them <b style={{ color: "var(--ink)" }}>{a.seenLive.count === 1 ? "once" : a.seenLive.count + "×"}</b></> : null}.
      </div>
      {!rec ? <div className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>loading dates…</div> : (
        <div style={{ display: "grid", gap: 2 }}>
          {rec.events.map((e, i) => (
            <a key={(e.url || e.d) + i} className="av-tourrow" href={e.url || undefined} target="_blank" rel="noopener noreferrer" data-dead={!e.url}>
              <span className="r-mono av-tourrow-d">{dfmt(e.d)}</span>
              <span className="av-tourrow-w">{e.v}{e.city ? `, ${e.city}` : ""}{e.cc ? ` (${e.cc})` : ""}</span>
              {e.url ? <span className="av-tourrow-out">↗</span> : null}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  Former-members block for "The lineup" — faint rule + collapse past 10
// ─────────────────────────────────────────────────────────────────
// "bare" (2026-09-21): mb-lineups.json knows plenty of bands with no current member left, so this
// block can now be the only thing in the roster. Drop the divider rule when nothing sits above it --
// a hairline with clear air over it reads as a mistake.
function LineupFormer({ former, Row, bare }) {
  const [open, setOpen] = React.useState(false);
  const LIMIT = 10;
  const shown = open ? former : former.slice(0, LIMIT);
  const extra = former.length - LIMIT;
  return (
    <div style={bare ? {} : { marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--rule)" }}>
      <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginBottom: 8 }}>formerly</div>
      <div style={{ display: "grid", gap: 1 }}>{shown.map(Row)}</div>
      {extra > 0 && (
        <button className="av-more" style={{ marginTop: 8 }} onClick={() => setOpen(o => !o)}>
          {open ? "show less ▴" : `+${extra} more ▾`}
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  Lineup card — MusicBrainz per-artist distill, collapsed by default.
//  Shows header + aka + a one-line summary; tapping unravels full rows.
// ─────────────────────────────────────────────────────────────────
function LineupCard({ mb }) {
  const glyph = (g) => g === "F" ? "♀" : g === "M" ? "♂" : g === "X" ? "⚧" : "";   // X = mb-lineups' non-binary
  const years = mb.from ? (mb.to ? mb.from + "–" + mb.to : mb.from + " →") : "";
  const headBits = [mb.type, mb.area, years].filter(Boolean);
  const aka = mb.aka || [];
  const isPerson = mb.type === "Person";
  const members = (!isPerson && mb.members) ? mb.members : [];
  // same contract as the Family tree card's roster (2026-09-21): mb-lineups.json's per-member "c"
  // flag decides, and only an entry that has none falls back to the old end-date rule.
  const isCur = (m) => m.c == null ? !m.t : !!m.c;
  const current = members.filter(isCur);
  const former = members.filter(m => !isCur(m));
  const tenure = (m) => m.f ? (m.t ? m.f + "–" + m.t : m.f + " →") : (m.t ? "–" + m.t : "");
  const Row = (m, i) => (
    <div key={m.n + i} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", padding: "3px 0" }}>
      <span style={{ fontSize: 13, color: "var(--ink)" }}>{m.n}</span>
      {glyph(m.g) && <span style={{ fontSize: 11, color: "var(--ink-faint)" }}>{glyph(m.g)}</span>}
      {(m.i || []).length > 0 && (
        <span style={{ display: "inline-flex", gap: 5, flexWrap: "wrap" }}>
          {m.i.slice(0, 4).map((r, ri) => (
            <span key={r + ri} className="r-mono" style={{ fontSize: 9, color: "var(--ink-soft)", padding: "1px 6px", borderRadius: 999, border: "1px solid var(--rule)" }}>{r}</span>
          ))}
        </span>
      )}
      {tenure(m) && <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: "auto" }}>{tenure(m)}</span>}
    </div>
  );
  // Instrument normalisation for the summary line.
  // "lead vocals" / "background vocals" → "vocals"; "drums (drum set)" / "drum kit" → "drums".
  // Deduped, first-seen order, up to 4 labels.
  const normInstr = (raw) => {
    const s = raw.toLowerCase().trim();
    if (s.includes("vocal")) return "vocals";
    if (s.includes("drum")) return "drums";
    return raw;
  };
  const instrSummary = (() => {
    const seen = [], seenSet = new Set();
    for (const m of current) {
      for (const instr of (m.i || [])) {
        const n = normInstr(instr);
        if (!seenSet.has(n)) { seenSet.add(n); seen.push(n); }
        if (seen.length >= 4) break;
      }
      if (seen.length >= 4) break;
    }
    return seen;
  })();
  const [open, setOpen] = React.useState(false);
  return (
    <div className="r-card av-lineupcard" style={{ padding: 18 }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 10 }}>
        <span className="lbl">The <b>lineup</b></span>
        <span className="meta">musicbrainz</span></div>
      {headBits.length > 0 && (
        <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: aka.length ? 6 : 10 }}>
          {headBits.map((b, i) => <React.Fragment key={i}>{i > 0 && <span style={{ color: "var(--ink-faint)" }}> · </span>}{b}</React.Fragment>)}
        </div>
      )}
      {aka.length > 0 && (
        <div style={{ fontSize: 12, color: "var(--ink-faint)", marginBottom: 10 }}>
          also known as: <span style={{ color: "var(--ink-soft)" }}>{aka.slice(0, 4).join(", ")}</span>
        </div>
      )}
      {/* full-lineup control matches the portrait's "full read" toggle (Fuad 2026-08-27 #7):
          underlined label, accent on hover, and the lineup PEEKS mask-faded under the row
          on hover before click-to-open — same mechanism as .pv-readbody. */}
      {members.length > 0 && (
        <div className={"av-lineupwrap" + (open ? " open" : "")}>
          {!open && (
            <div className="av-lineuprow" onClick={() => setOpen(true)}>
              <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
                <b style={{ color: "var(--ink)" }}>{current.length}</b>{" member"}{current.length !== 1 ? "s" : ""}
                {instrSummary.length > 0 && (
                  <span style={{ color: "var(--ink-faint)" }}>{" — "}{instrSummary.join(" · ")}</span>
                )}
              </span>
              <span className="av-lineup-toggle">{"▾ full lineup"}</span>
            </div>
          )}
          <div className="av-lineupbody">
            {current.length > 0 && <div style={{ display: "grid", gap: 1 }}>{current.map(Row)}</div>}
            {former.length > 0 && <LineupFormer former={former} Row={Row} />}
            {open && <button className="av-more" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>{"▴ collapse"}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  Per-artist barcode strip — active-day hairlines from artist-days.js
// ─────────────────────────────────────────────────────────────────
function ArtistBarcode({ artistId, daysReady }) {
  const AD = window.ROTATION_ARTIST_DAYS;
  // decode base36 delta encoding → array of integer day-offsets from global start
  const offsets = React.useMemo(() => {
    if (!AD || !AD.days || !AD.days[artistId]) return null;
    const tokens = AD.days[artistId].split(",");
    const result = [];
    let running = 0;
    for (let i = 0; i < tokens.length; i++) {
      running += parseInt(tokens[i], 36);
      result.push(running);
    }
    return result;
  }, [artistId, daysReady]);

  if (!offsets || offsets.length === 0) return null;

  const startMs = new Date(AD.start).getTime();
  const nowMs = Date.now();
  const totalDays = Math.max(1, Math.round((nowMs - startMs) / 86400000));
  const W = 1000, H = 28;
  const firstOffset = offsets[0];
  const lastOffset = offsets[offsets.length - 1];
  const firstYear = new Date(startMs + firstOffset * 86400000).getFullYear();
  const lastYear = new Date(startMs + lastOffset * 86400000).getFullYear();

  const lines = offsets.map(off => {
    const x = ((off / totalDays) * W).toFixed(2);
    const isoDate = new Date(startMs + off * 86400000).toISOString().slice(0, 10);
    return (
      <line key={off} x1={x} x2={x} y1="0" y2={H}
        stroke="oklch(0.44 0.10 300)" strokeWidth="0.8" opacity="0.8">
        <title>{isoDate}</title>
      </line>
    );
  });

  // width:100% of the (now fit-content) stat column — no fixed 560 cap, so the barcode
  // hugs the plays→listeners stat row's width (Fuad 2026-07-12).
  return (
    <div style={{ marginBottom: 10, width: "100%", minWidth: 280 }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}
        style={{ display: "block", imageRendering: "crispEdges" }}
        preserveAspectRatio="none">
        {lines}
      </svg>
      <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)", letterSpacing: ".08em", textAlign: "right", marginTop: 3 }}>
        every active day · {firstYear}→{lastYear}
      </div>
    </div>
  );
}

// useWordsLayer — lazy-load words-layer.js (the unconstrained words-annotation overlay) once, the
// same script-tag pattern PortraitCard uses. Returns window.ROTATION_WORDS (or null until it lands).
// Shared by TrackWords (per-track) and PortraitCard (per-album).
function useWordsLayer() {
  const [ready, setReady] = React.useState(!!window.ROTATION_WORDS);
  // audit B2 2026-09-22 — ensureShard; the ready flag still turns on DATA, not on the load event,
  // so a 404 leaves the overlay off exactly as an empty file would.
  React.useEffect(() => window.ensureShard("words-layer.js", "ROTATION_WORDS", () => { if (window.ROTATION_WORDS) setReady(true); }), []);
  return ready ? (window.ROTATION_WORDS || null) : null;
}

// WordsWeatherBars — the three words-only axes (valence/arousal/tension 0-100) as a compact mini-bar
// row, matching the Emotional Weather / tv-mood-bar grammar: label · track · fill · value. Labelled
// bright / intense / unresolved. Shared visual for track + album.
function WordsWeatherBars({ v, a, x }) {
  const rows = [["bright", v, "oklch(0.72 0.15 85)"], ["intense", a, "oklch(0.66 0.18 25)"], ["unresolved", x, "oklch(0.55 0.12 300)"]];
  return (
    <div className="ww-bars">
      {rows.map(([label, val, col]) => (
        <div className="ww-axis" key={label}>
          <span className="ww-k">{label}</span>
          <div className="ww-bar"><i style={{ width: (val || 0) + "%", background: col }} /></div>
          <span className="ww-v">{val == null ? "—" : val}</span>
        </div>
      ))}
    </div>
  );
}

// PortraitCard — shared artist/album "Portrait" overlay (pilot). Data lives in two lazy files:
//   portraits.js       -> window.ROTATION_PORTRAITS   {id: {gist, portrait?|liner?, by}}
//   portrait-facts.js  -> window.ROTATION_PORTRAIT_FACTS {id: [{k, v, x}]}
// Both are loaded once on first mount (same script-tag pattern as mb-lineup.js / label-parents.js).
// This card now OWNS the old-blurb slot (Fuad 2026-07-17): when a portrait/liner entry exists it is
// the primary read, with a subtle flick chip at the module's bottom-right that cycles to the OLD
// source (last.fm wiki on artists / Wikipedia on albums) and back. When NO entry exists it renders
// the `alt` fallback verbatim — the exact old blurb the page showed before. So the parent no longer
// gates the old block on portrait presence; it hands its old-source content in as `alt` and lets
// this card decide. `alt` = { label, node } where node is the old source's inner JSX (attribution
// links preserved). `words` (album-only) is the "In its own words" block, now lifted OUT to the
// parent, so it is passed as `false`/absent here.
// There is deliberately NO crossover slot — artists carry portrait, albums carry liner.
// Linkify track titles inside an album read (Fuad 2026-07-25): mentioned songs become quiet
// links — no decoration at rest, dotted underline + accent on hover (the site's inline-link
// grammar). Case-SENSITIVE exact-title matching with non-letter boundaries, longest title
// first, so common-word titles (Only, Wish, Stone…) only match their capitalized mentions.
// Generalized for artist portraits (Fuad 2026-07-26): items may carry route:"album" so an
// artist read's anchor ALBUMS link to their album pages; same matcher, same quiet grammar.
function linkifyTracks(text, tracks, go) {
  if (!text || !tracks || !tracks.length || !go) return text;
  const isWord = (c) => /[A-Za-z0-9]/.test(c || "");
  const hits = [];
  for (const tr of tracks) {
    let from = 0;
    while (true) {
      const i = text.indexOf(tr.title, from);
      if (i < 0) break;
      const before = text[i - 1], after = text[i + tr.title.length];
      if (!isWord(before) && !isWord(after) &&
          !hits.some(h => i < h.end && i + tr.title.length > h.start)) {
        hits.push({ start: i, end: i + tr.title.length, tid: tr.tid, route: tr.route || "track", label: tr.title });
      }
      from = i + tr.title.length;
    }
  }
  if (!hits.length) return text;
  hits.sort((a, b) => a.start - b.start);
  const out = []; let pos = 0;
  hits.forEach((h, i) => {
    if (h.start > pos) out.push(text.slice(pos, h.start));
    out.push(<a key={"tl" + i} className="pv-tracklink" onClick={(e) => { e.stopPropagation(); go(h.route, h.tid); }}>{h.label}</a>);
    pos = h.end;
  });
  if (pos < text.length) out.push(text.slice(pos));
  return out;
}

// pv-/ww- shared styles — injected ONCE at load, NOT rendered inside PortraitCard. The
// "tracks you've played" handle (AlbumTracksHandle) and other blocks reuse .pv-toggle etc.
// on albums with NO portrait entry; when these rules lived in PortraitCard's <style>, such
// pages got native browser button chrome (ODDWORLD bug, Fuad 2026-08-12). No backticks in
// the CSS comments below. Global-scope note: PV_WW_CSS is views2-only (collision-grepped).
const PV_WW_CSS = `
        /* Portrait overlay (pilot) — scoped pv- styles. No backticks in these comments. */
        .pv-by { font-size: 9.5px; color: var(--ink-faint); letter-spacing: .1em; text-transform: uppercase; }
        /* .pv-gist is plain serif lead text. Quote-mark / blockquote styling is RESERVED for a
           future tier and is deliberately not applied to the gist today. */
        .pv-gist { font-family: var(--serif); font-size: 15px; line-height: 1.55; color: var(--ink-soft); margin: 0; }
        /* mentioned-track links in album reads (Fuad 2026-07-25): invisible at rest, dotted
           underline + accent on hover — clickable without decorating the prose. */
        .pv-tracklink { cursor: pointer; border-bottom: 1px dotted transparent; transition: color .15s ease, border-color .15s ease; }
        .pv-tracklink:hover { color: var(--accent); border-bottom-color: var(--accent-dim); }
        /* flick chip — bottom-right, subtle; cycles Portrait to the old source and back. */
        .pv-flickrow { display: flex; justify-content: flex-end; margin-top: 14px; }
        .pv-flick { background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 3px 10px;
          cursor: pointer; font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        .pv-flick-gist { margin-left: 9px; padding: 1px 8px; vertical-align: 1px; white-space: nowrap; }
        .pv-flick:hover { color: var(--accent); border-color: var(--accent-dim); }
        /* old-source face reuses the parent blocks' own inline styling (the alt node is rendered
           verbatim), so no extra rules are needed for .pv-altface / .pv-card-altonly. */
        .pv-toggle { margin-top: 12px; background: none; border: none; padding: 0; cursor: pointer;
          font-family: var(--mono); font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        .pv-toggle:hover { color: var(--accent); }
        /* THE FULL READ toggle (Fuad 2026-08-19): the fact chips left this row again — they now sit
           bottom-LEFT in .pv-footrow — so this row holds the toggle alone and renders only when there
           IS a read to expand. .pv-readbody stays the immediate + sibling of .pv-readrow so the
           hover-peek adjacency holds. No backticks in these comments. */
        /* symmetric breathing room below the toggle to match the 12px above (Fuad 2026-08-16,
           album context) — the read body/footer no longer sits tight under the control */
        .pv-readrow { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 7px 12px;
          margin-top: 12px; margin-bottom: 12px; }
        .pv-toggle-read { margin-top: 0; flex: 0 0 auto; text-align: left; text-decoration: underline;
          text-underline-offset: 3px; text-decoration-color: var(--rule); text-decoration-thickness: 1px; }
        .pv-toggle-read:hover { text-decoration-color: var(--accent-dim); }
        /* the chip block now lives in the FOOTER, bottom-LEFT (Fuad 2026-08-19): it takes the
           remaining width so the flick stays pinned right, and wraps overflow into further
           LEFT-aligned lines within its own column. */
        .pv-foot-chips { flex: 1 1 auto; min-width: 0; align-self: center;
          display: flex; flex-wrap: wrap; gap: 7px; justify-content: flex-start; }
        /* the clicked chip's derivation: a plain BLOCK below the footer row (not a flex child of it),
           so nothing can push it right. Left-anchored at a readable measure, under its chip. */
        .pv-foot-deriv { display: block; max-width: 440px; margin-left: 0; margin-right: auto;
          text-align: left; }
        /* fixed-width label slot: the ▾/▴ label swap must not shift the toggle's x/y. The longest
           label ("the full read ▾") sets the min-width; the shorter "less ▴" left-aligns into it,
           so nothing to the right reflows and the button never resizes. */
        .pv-toggle-lbl { display: inline-block; min-width: 8.6em; text-align: left; }
        /* STICKY UNRAVEL: one height-clamped body under the toggle. At rest it peeks a couple of
           lines (mask-faded) on hover of the row; on click (.open) it unrolls in place to full
           height with a quick ease-out — continuing from the peek, anchored where the peek was
           (grows downward, no jump). */
        /* the duration is set inline per-open from the measured height; the CURVE lives here.
           A gentle ease-out-quart: quick to commit, slow to settle, so the read arrives rather
           than snapping into place. Opacity leads slightly on the way in so text is already
           readable as the last of the height resolves. */
        .pv-readbody { max-height: 0; overflow: hidden; opacity: 0;
          -webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
          mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
          transition: max-height .22s cubic-bezier(.22,.68,.36,1), opacity .16s ease-out; }
        /* hover-peek: scoped to the TOGGLE via :has(.pv-toggle-read:hover). The chips have since moved
           out of this row (2026-08-19) so a plain :hover would now behave too, but the scoped form is
           kept — it states the intent and survives anything else landing in the row. Graceful no-op on
           browsers without :has() — they simply lose the hover-peek (click-to-open is unaffected). */
        .pv-readrow:has(.pv-toggle-read:hover) + .pv-readbody:not(.open) { max-height: 46px; opacity: .85; }
        /* no max-height here on purpose — the effect sets it to the measured height and then
           releases the clamp entirely. A flat 4000px was the old bug: the transition spent most of
           its time travelling through space the content never occupied. No backticks in here. */
        .pv-readbody.open { opacity: 1; pointer-events: auto;
          -webkit-mask-image: none; mask-image: none; }
        .pv-peek-p { margin-top: 6px; pointer-events: none; }
        .pv-full { font-family: var(--serif); font-size: 15px; line-height: 1.62; color: var(--ink-soft); margin: 12px 0 0; }
        .pv-facts { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--rule); }
        /* FOOTER row (Fuad 2026-08-19): carries the fact chips bottom-LEFT and the via-source flick
           bottom-RIGHT, wrapping so the clicked chip's derivation can drop to its own line beneath.
           align-items:center keeps a one-line flick optically level with a one-line chip row; when
           the chips wrap to several lines the flick stays centred against the block. No backticks
           in these comments. */
        .pv-footrow { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
          gap: 7px 12px; margin-top: 14px; }
        .pv-flick-foot { flex: 0 0 auto; align-self: center; }
        /* Mobile ≤560px: give the chips the full width and let the flick drop under them, right-aligned.
           A single chip can be nearly the whole frame at this size, so sharing a row reads as broken. */
        @media (max-width: 560px){
          .pv-foot-chips { flex-basis: 100%; }
          .pv-flick-foot { margin-left: auto; }
          .pv-foot-deriv { max-width: none; }
        }
        .pv-chips { display: flex; flex-wrap: wrap; gap: 7px; }
        .pv-chip { max-width: 100%; background: var(--bg-3); border: 1px solid var(--rule); border-radius: 999px;
          padding: 4px 11px; cursor: pointer; font-family: var(--mono); font-size: 10px; letter-spacing: .04em;
          color: var(--ink-soft); white-space: normal; text-align: left; line-height: 1.35; }
        .pv-chip b { color: var(--ink); font-weight: 600; }
        .pv-chip .pv-sep { color: var(--ink-faint); }
        .pv-chip:hover { border-color: var(--accent-dim); color: var(--ink); }
        .pv-chip.on { border-color: var(--accent-dim); background: var(--accent-bg); color: var(--ink); }
        .pv-deriv { margin-top: 9px; font-size: 12px; line-height: 1.5; color: var(--ink-soft);
          border-left: 2px solid var(--accent-dim); padding: 2px 0 2px 11px; }
        /* words overlay (pilot) — scoped ww- styles, shared by track + album. No backticks in comments. */
        .ww-own { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--rule); }
        .ww-own-h { font-size: 9px; color: var(--ink-faint); letter-spacing: .14em; text-transform: uppercase; margin-bottom: 9px; }
        .ww-chips { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
        .ww-chip { max-width: 100%; background: var(--bg-3); border: 1px solid var(--rule); border-radius: 999px;
          padding: 4px 11px; font-family: var(--serif); font-size: 12px; font-style: italic; line-height: 1.35;
          color: var(--ink-soft); white-space: normal; }
        .ww-bars { display: grid; gap: 7px; }
        .ww-axis { display: grid; grid-template-columns: 74px minmax(0,1fr) 30px; gap: 10px; align-items: center; }
        .ww-k { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); }
        .ww-bar { height: 6px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
        .ww-bar i { display: block; height: 100%; border-radius: 4px; }
        .ww-v { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); text-align: right; }
`;
if (!document.getElementById("pv-shared-styles")) {
  const _pvst = document.createElement("style"); _pvst.id = "pv-shared-styles";
  _pvst.textContent = PV_WW_CSS; document.head.appendChild(_pvst);
}

function PortraitCard({ id, alt, showWords = true, go }) {
  const [pReady, setPReady] = React.useState(!!window.ROTATION_PORTRAITS);
  const [fReady, setFReady] = React.useState(!!window.ROTATION_PORTRAIT_FACTS);
  // the three portrait shards below are all audit B2 2026-09-22 — ensureShard, data-gated flags
  React.useEffect(() => window.ensureShard("portraits.js", "ROTATION_PORTRAITS", () => { if (window.ROTATION_PORTRAITS) setPReady(true); }), []);
  React.useEffect(() => window.ensureShard("portrait-facts.js", "ROTATION_PORTRAIT_FACTS", () => { if (window.ROTATION_PORTRAIT_FACTS) setFReady(true); }), []);
  // EARNED BULLETS (Fuad 2026-08-27 #8): the build-emitted rule-pool chips. Loaded beside
  // the pilot facts file; where an artist has earned bullets they REPLACE the pilot chips
  // (album keys keep the pilot facts — the emitter only covers artists).
  const [bReady, setBReady] = React.useState(!!window.ROTATION_BULLETS);
  React.useEffect(() => window.ensureShard("bullets.js", "ROTATION_BULLETS", () => { if (window.ROTATION_BULLETS) setBReady(true); }), []);
  const [open, setOpen] = React.useState(false);   // full read (portrait/liner) toggle
  // The unravel animates to the read's MEASURED height. It used to transition to a flat
  // max-height:4000px over a fixed 220ms, which is why it felt off (Fuad 2026-08-20): on a 300px
  // read the visible motion was over in about 16ms and the remaining 200ms ran through empty space,
  // and closing did the same in reverse — a long pause, then a slam. Duration now scales with the
  // distance actually travelled, so a two-line liner and a ten-paragraph portrait both feel right.
  const bodyRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const el = bodyRef.current; if (!el) return;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { el.style.transitionDuration = "0ms"; el.style.maxHeight = open ? "none" : ""; return; }
    const target = el.scrollHeight;
    el.style.transitionDuration = Math.min(460, Math.max(170, Math.round(target * 0.5))) + "ms";
    if (open) {
      el.style.maxHeight = target + "px";
      // release the clamp once it lands, so the block can still grow afterwards (a late-loading
      // image, a font swap) instead of staying pinned to whatever height it had at open time
      const done = (e) => { if (e.propertyName === "max-height") el.style.maxHeight = "none"; };
      el.addEventListener("transitionend", done);
      return () => el.removeEventListener("transitionend", done);
    }
    // closing from max-height:none — pin the real height, force a reflow, then fall back to the clamp
    el.style.maxHeight = target + "px";
    void el.offsetHeight;
    el.style.maxHeight = "";
  }, [open]);
  const [chip, setChip] = React.useState(-1);      // index of the one expanded fact chip, -1 = none
  const [gistFlip, setGistFlip] = React.useState(false);   // the short text's own flick: gist ⇄ gistAlt.t
  const [face, setFace] = React.useState("portrait");   // "portrait" (default) | "alt" (old source), via the flick chip
  // words overlay (pilot) — album-only "In its own words" row; keyed by the same artistSlug~albumSlug id.
  // Now lifted OUT to the parent on albums (its own compact block under "The record, as released");
  // showWords stays true only where the old inline behaviour is still wanted (none currently).
  const words = useWordsLayer();
  const w = (showWords && words && words.albums && words.albums[id]) || null;

  // link items for read-linkification. Albums: the album's track list (media-index is already
  // resident — AlbumView gates on it before rendering this card). Artists (Fuad 2026-07-26):
  // the artist's ALBUM titles (route to album pages) plus their track titles where no album
  // shares the name — artist reads anchor albums, so albums win title ties (title tracks:
  // a "Toxicity" mention links the record, not the song). Hook stays ABOVE the early return
  // per React's rules. On artist pages media-index may not be resident — items stay null and
  // the read renders unlinked; same graceful degradation as before.
  const albumTracks = React.useMemo(() => {
    if (!go || !window.ROTATION_MEDIA || !window.ROTATION) return null;
    const M = window.ROTATION_MEDIA, R = window.ROTATION;
    if (id.includes("~")) {
      const ai = M.albums.findIndex(a => R.slug(M.artists[a[1]]) + "~" + R.slug(a[0]) === id);
      if (ai < 0) return null;
      const artistSlug = id.slice(0, id.indexOf("~"));
      const seen = new Set(); const out = [];
      for (const t of M.tracks) {
        if (t[3] !== ai || seen.has(t[0])) continue;
        seen.add(t[0]);
        out.push({ title: t[0], tid: artistSlug + "~" + R.slug(t[0]), route: "track" });
      }
      return out.sort((a, b) => b.title.length - a.title.length);
    }
    const rec = window.ROTATION.byId && window.ROTATION.byId[id];
    const artIdx = rec ? M.artists.indexOf(rec.name) : -1;
    if (artIdx < 0) return null;
    const seen = new Set(); const out = [];
    for (const a of M.albums) {
      if (a[1] !== artIdx || seen.has(a[0])) continue;
      seen.add(a[0]);
      out.push({ title: a[0], tid: id + "~" + R.slug(a[0]), route: "album" });
    }
    for (const t of M.tracks) {
      if (t[1] !== artIdx || seen.has(t[0])) continue;
      seen.add(t[0]);
      out.push({ title: t[0], tid: id + "~" + R.slug(t[0]), route: "track" });
    }
    return out.sort((a, b) => b.title.length - a.title.length);
  }, [id, go]);

  if (!pReady) return null;
  const p = window.ROTATION_PORTRAITS && window.ROTATION_PORTRAITS[id];
  // No portrait entry: this card OWNS the slot, so render the old source verbatim as the fallback
  // (the exact block the page showed before). Nothing to show if there's no fallback either.
  if (!p) return alt && alt.node ? (
    <div className="r-card pv-card pv-card-altonly" style={{ padding: "18px 22px", marginBottom: "var(--gap)" }}>{alt.node}</div>
  ) : null;
  const facts = (bReady && window.ROTATION_BULLETS && window.ROTATION_BULLETS[id])
    || (fReady && window.ROTATION_PORTRAIT_FACTS && window.ROTATION_PORTRAIT_FACTS[id]) || [];
  const full = p.portrait || p.liner || "";           // no crossover slot: one or the other
  // the derivation values are trusted; a v of "[object Object]" is a known upstream stringify
  // artifact (e.g. seen-live), so we drop it from the chip label and lean on the derivation text.
  const badV = (v) => v == null || v === "[object Object]";

  // the flick chip only shows when there IS an old source to cycle to
  const hasAlt = !!(alt && alt.node);
  const showAlt = face === "alt" && hasAlt;
  // EARLIER READ face (Fuad 2026-08-13, reversing the 07-28 arrangement): the approved Fable
  // synthesis is now the FRONTAL liner/arc; the superseded Opus read rides linerPrev/arcPrev
  // as the flickable secondary. Cycle: portrait → earlier read → old source → portrait
  // (absent faces skipped). liner2/arc2 fields are retired.
  // artists (Fuad 2026-12-25): a replaced portrait flicks too, once its credit is on record (byPrev);
  // older entries that store portraitPrev without a byPrev stay as they were.
  const prevText = p.linerPrev || (p.byPrev && p.portraitPrev) || "";
  const hasPrev = !!prevText;
  const showPrev = face === "prev" && hasPrev;
  const nextFace = (f) => f === "portrait" ? (hasPrev ? "prev" : (hasAlt ? "alt" : "portrait"))
    : f === "prev" ? (hasAlt ? "alt" : "portrait") : "portrait";
  const flickLabel = face === "portrait" && hasPrev ? "via " + (p.byPrev || "Opus") + " ⇄" : hasAlt ? "via " + alt.label + " ⇄" : "via Opus ⇄";

  return (
    <div className="r-card pv-card" style={{ padding: "18px 22px", marginBottom: "var(--gap)" }}>
      {showAlt ? (
        // OLD SOURCE face — last.fm wiki (artists) / Wikipedia (albums), verbatim, attribution intact
        <div className="pv-altface">{alt.node}</div>
      ) : showPrev ? (
        // EARLIER READ face — the superseded Opus liner/arc, kept flickable, always expanded
        <div className="pv-prevface">
          <div className="r-card-h" style={{ padding: 0, marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span className="lbl"><b>Portrait</b></span>
            <span className="r-mono pv-by">via {p.byPrev || "Opus"} · earlier read</span>
          </div>
          {prevText.split(/\n+/).filter(Boolean).map((para, i) => (
            <p key={i} className="pv-full">{linkifyTracks(para, albumTracks, go)}</p>
          ))}
          {p.arcPrev && (
            <p className="pv-full pv-arc" style={{ fontStyle: "italic", opacity: 0.85 }}>{linkifyTracks(p.arcPrev, albumTracks, go)}</p>
          )}
          <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".06em", marginTop: 10 }}>
            {p.byPrev ? "the earlier " + (p.linerPrev ? "album" : "artist") + " read — superseded by the one up front" : "the earlier album read — superseded by the Fable synthesis up front"}</div>
        </div>
      ) : (
        <>
          <div className="r-card-h" style={{ padding: 0, marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span className="lbl"><b>Portrait</b></span>
            {p.by && <span className="r-mono pv-by">via {p.by}</span>}
          </div>
          {/* gist renders as plain serif lead text — quote-mark/blockquote styling is intentionally
              NOT applied (the class is reserved for a future tier). */}
          {/* gistAlt {t, by} (Fuad 2026-12-24): a second short text kept on its own flick, separate
              from the earlier-read face, so a front gist can sit over a newer full read. */}
          <p className="pv-gist">{linkifyTracks(gistFlip && p.gistAlt ? p.gistAlt.t : p.gist, albumTracks, go)}
            {p.gistAlt && (
              <button className="pv-flick pv-flick-gist r-mono" onClick={() => setGistFlip(v => !v)} aria-pressed={gistFlip}
                title={gistFlip ? "back to the first short text" : "another short text, by " + p.gistAlt.by}>
                {gistFlip ? "back ⇄" : "other take ⇄"}
              </button>
            )}</p>
          {/* LAYOUT (Fuad 2026-08-19, reversing the 08-17 arrangement): the fact CHIPS moved back
              DOWN to the module's bottom-LEFT, sharing the footer row with the via-source flick,
              which stays bottom-right (.pv-footrow is a space-between row again). The read row above
              is now the toggle alone. The clicked chip's derivation drops to its own full-width line
              under the footer, left-anchored at a readable width. The read body unravels below the
              toggle row as before. */}
          {(facts.length > 0 || full || hasAlt || hasPrev) && (
            <div className="pv-facts pv-controlrow-wrap">
              {/* THE FULL READ row: the toggle, alone on its line. The read below UNRAVELS in place
                  from the hover-peek: one height-clamped body that peeks when the toggle is hovered
                  and expands fully on click (sticky — grows downward, never jumps). .pv-readbody
                  stays the immediate + sibling of .pv-readrow so the peek adjacency selector fires. */}
              {full && (
                <div className={"pv-readrow" + (open ? " open" : "")}>
                  <button className="pv-toggle pv-toggle-read"
                    onClick={() => setOpen(o => !o)} aria-expanded={open}>
                    <span className="pv-toggle-lbl">{open ? "less ▴" : "the full read ▾"}</span>
                  </button>
                </div>
              )}
              {full && (
                <div ref={bodyRef} className={"pv-readbody" + (open ? " open" : "")} aria-hidden={!open}>
                  {/* every paragraph is always rendered and the clamp does the peeking. This used to
                      swap to a one-paragraph slice when closed, which meant that on CLOSE React had
                      already shrunk the content before the animation could measure it — so there was
                      nothing left to collapse and the fold just vanished. Links stay inert while
                      peeking via .pv-peek-p's pointer-events:none. */}
                  {full.split(/\n+/).filter(Boolean).map((para, i) => (
                    <p key={i} className={"pv-full" + (open ? "" : " pv-peek-p")}>
                      {linkifyTracks(para, albumTracks, go)}
                    </p>
                  ))}
                </div>
              )}
              {/* Fable-QC arc coda (album reads, Fuad 2026-07-25): where the tracklist order
                  reframes the read, a single italic clause — a labeled lens, never a rewrite. */}
              {p.arc && open && (
                <p className="pv-full pv-arc" style={{ fontStyle: "italic", opacity: 0.85 }}>{linkifyTracks(p.arc, albumTracks, go)}</p>
              )}
              {/* Fable note (artist reads, Fuad 2026-07-26): knowledge-grounded context verified
                  against the world, appended after the read — never a rewrite. Same italic coda
                  grammar as the album arc. */}
              {p.note && open && (
                <p className="pv-full pv-arc" style={{ fontStyle: "italic", opacity: 0.85 }}>{linkifyTracks(p.note, albumTracks, go)}</p>
              )}
              {/* Signatures (artist reads, Fuad 2026-11-26, Frost* the pilot): the catalogue's
                  verified distinctive devices — discovered at the reads workshop (diff positionals,
                  cross-song threads, DV-grounded sound facts), each citing the songs where it
                  fires. Never brainstormed; evidence-bound by rule. */}
              {p.signatures && open && (
                <div style={{ marginTop: 10 }}>
                  <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".06em", marginBottom: 4 }}>SIGNATURES</div>
                  <p className="pv-full" style={{ fontSize: 13 }}>{linkifyTracks(p.signatures, albumTracks, go)}</p>
                </div>
              )}
              {/* footnote slot (Fuad 2026-08-12, AtF Cavalera line the first user): a small factual
                  aside that earned keeping but would overload the arc. Rides the frontal read now
                  that the synthesis is the primary face (2026-08-13). */}
              {p.note2 && open && (
                <p style={{ fontFamily: "var(--serif)", fontSize: 12.5, lineHeight: 1.5, color: "var(--ink-faint)", marginTop: 8 }}>
                  ✱ {linkifyTracks(p.note2, albumTracks, go)}</p>
              )}
              {hasPrev && open && (
                <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".06em", marginTop: 10 }}>
                  synthesized from the songs' Opus · Fable reads</div>
              )}
            </div>
          )}
          {/* words-layer pilot phased out 2026-08-27 (Fuad: "the reads all come from lyrics anyway") — component + data kept for possible repurpose */}
          {/* {w && (
            <div className="ww-own">
              <div className="ww-own-h r-mono">In its own words</div>
              {w.phrases && w.phrases.length > 0 && (
                <div className="ww-chips">
                  {w.phrases.map((ph, i) => <span key={i} className="ww-chip">{ph}</span>)}
                </div>
              )}
              <WordsWeatherBars v={w.v} a={w.a} x={w.x} />
            </div>
          )} */}
          {/* FOOTER (Fuad 2026-08-19): the module's bottom row — fact CHIPS pinned bottom-LEFT,
              via-source flick pinned bottom-RIGHT. Either side may be absent (a portrait with facts
              but nothing to flick to, or the reverse) and space-between still parks the survivor on
              its own edge, because each side is rendered as its own flex child. */}
          {(facts.length > 0 || hasAlt || hasPrev) && (
            <div className="pv-footrow">
              {facts.length > 0 ? (
                <div className="pv-chips pv-foot-chips">
                  {facts.map((f, i) => (
                    <button key={i} className={"pv-chip" + (chip === i ? " on" : "")}
                      onClick={() => setChip(c => c === i ? -1 : i)} aria-expanded={chip === i}>
                      <b>{f.k}</b>{!badV(f.v) && <span className="pv-sep"> · {f.v}</span>}
                    </button>
                  ))}
                </div>
              ) : <span />}
              {(hasAlt || hasPrev) && (
                <button className="pv-flick pv-flick-foot r-mono" onClick={() => setFace(nextFace)}
                  title={hasPrev ? "see the earlier Opus read" : "see the " + alt.label + " source"}>
                  {flickLabel}
                </button>
              )}
            </div>
          )}
          {/* The clicked chip's derivation is a SIBLING of the footer row, not a flex child of it
              (Fuad 2026-08-19): it must read as a plain block dropping straight underneath the chips.
              As a wrapped flex item it inherited the row's justify-content and sat visually right;
              outside the row there is no alignment context to fight — it is simply a left-aligned
              block at a readable measure. */}
          {chip >= 0 && facts[chip] && (
            <div className="pv-deriv pv-foot-deriv">{facts[chip].x}</div>
          )}
        </>
      )}
      {/* FLICK CHIP — bottom-right; cycles the old source back to Portrait. On the PORTRAIT face the
          flick now lives inline in the compact control row above (Fuad 2026-07-18), so this bottom
          row only renders on the OLD-SOURCE face, to flip back. */}
      {(showAlt || showPrev) && (
        <div className="pv-flickrow">
          <button className="pv-flick r-mono" onClick={() => setFace(nextFace)}
            title={showPrev && hasAlt ? "see the " + alt.label + " source" : "back to the Portrait read"}>
            {showPrev && hasAlt ? "via " + alt.label + " ⇄" : "via Portrait ⇄"}
          </button>
        </div>
      )}
    </div>
  );
}

function ArtistView({ t, id, go, setPop, city, setCity }) {
  const R = window.ROTATION;
  const full = R.byId[id];
  const a = full || R.ARTISTS[0];
  const [ref, seen] = useInView();
  const avg = React.useMemo(() => {
    const ks = ["energy", "valence", "acoustic", "tempo", "dance", "instr"];
    return ks.map(k => R.ARTISTS.reduce((s, x) => s + x.audio[k], 0) / R.ARTISTS.length);
  }, []);
  // nearest neighbours by measured sound (6-axis euclidean over the whole audio map)
  const soundAlike = React.useMemo(() => {
    const me = R.AUDIO && R.AUDIO[a.id]; if (!me) return [];
    const out = [];
    for (const sid in R.AUDIO) { if (sid === a.id) continue; const v = R.AUDIO[sid]; let d = 0; for (let k = 0; k < 6; k++) { const dd = me[k] - v[k]; d += dd * dd; } out.push([sid, d]); }
    return out.sort((x, y) => x[1] - y[1]).slice(0, 6).map(e => e[0]);
  }, [a.id]);
  const [simTab, setSimTab] = React.useState("lastfm");
  const [simN, setSimN] = React.useState(8);      // last.fm sounds-like depth (8 ⇄ 16)
  const [albMode, setAlbMode] = React.useState("covers");   // albums: covers (default) ⇄ list
  const [compsOpen, setCompsOpen] = React.useState(false);  // comps/live/OSTs section — collapsed by default
  // by-sound depth (8/16/24) + tune-panel toggle lifted here so they sit inline with the
  // last.fm/by-sound switch in the header (Fuad 2026-07-07)
  const [soundCount, setSoundCount] = React.useState(8);
  const [soundOpen, setSoundOpen] = React.useState(false);
  // 30-s preview hashes for the header "needle drop" (plays the artist's most-played playable song)
  const [prevReady, setPrevReady] = React.useState(!!window.ROTATION_PREVIEWS);
  React.useEffect(() => {
    // audit B2 2026-09-22: both were id-LESS injections (track-previews.js had five such sites
    // across four files). One tag per file now, and the flag flips on a 404 too.
    const offs = [
      window.ensureShard("track-previews.js", "ROTATION_PREVIEWS", () => setPrevReady(true)),
      // vetted iTunes fallback table (preview-fallback.js) — PreviewBtn's non-Spotify source
      window.ensureShard("preview-fallback.js", "ROTATION_PREVIEW_FALLBACK", () => setPrevReady(true)),
    ];
    return () => offs.forEach(off => off());
  }, []);
  // flowmap album selection (drill lifted OUT of ArtistFlow) scopes Top tracks + Sound DNA
  // to that album (Fuad, 2026-07-07). selAlbum = the flow album object {name, tracks:[{name,vals}]}.
  const [flowDrill, setFlowDrill] = React.useState(null);
  const [selAlbum, setSelAlbum] = React.useState(null);
  React.useEffect(() => { setFlowDrill(null); setSelAlbum(null); }, [id]);
  const clearAlbumSel = () => { setFlowDrill(null); setSelAlbum(null); };
  // per-track audio features load lazily the first time an album is drilled
  const [taReady, setTaReady] = React.useState(!!window.ROTATION_TRACKAUDIO);
  React.useEffect(() => {
    if (!selAlbum) return;   // unchanged: the blob is only wanted once an album is drilled
    // audit B2 2026-09-22: was id-less, so a drill during another view's in-flight fetch minted a
    // second 3.77 MB tag. albumDna re-tests the global, so a 404 just leaves the radar empty.
    return window.ensureShard("track-audio.js", "ROTATION_TRACKAUDIO", () => setTaReady(true));
  }, [selAlbum]);
  // album DNA = mean of the drilled album's per-track features (0–100 → radar's 0–1).
  // Kept ABOVE the early returns like every other hook here (hook order must stay stable).
  const albumDna = React.useMemo(() => {
    if (!selAlbum || !taReady || !window.ROTATION_TRACKAUDIO) return null;
    const TA = window.ROTATION_TRACKAUDIO, vs = [];
    for (const tr of (selAlbum.tracks || [])) {
      const f = TA[R.slug(a.name) + "~" + R.slug(tr.name)];
      if (f && f.length >= 10) vs.push([f[4], f[5], f[6], f[7], f[8], f[9]]);
    }
    if (!vs.length) return null;
    const m = [0, 0, 0, 0, 0, 0];
    for (const v of vs) for (let k = 0; k < 6; k++) m[k] += v[k];
    return { vec: m.map(x => x / vs.length / 100), n: vs.length, of: (selAlbum.tracks || []).length };
  }, [selAlbum, taReady, a.id]);
  // artist-x.js — the twelve heavy per-artist fields (bio, top tracks/albums, similar, members,
  // wd, the three genre rails, origin) split out of music-rest.js by the 2026-09-22 audit (B1):
  // 879 KB gz that every route used to pay for data only THIS page and the map band read. They
  // merge onto the very record `a` below already points at, so nothing here changes shape — the
  // fields just arrive a beat later, exactly as ROTATION_MB / ROTATION_ADETAIL do. Every read of
  // them downstream is already absence-guarded (`a.topAlbums || []`, `a.bio && …`, `a.styles &&
  // …`), which is what makes the pre-load render safe rather than blank-with-a-crash. axReady
  // means SETTLED (landed or failed) — it exists to re-render once they land, not to gate.
  // ABOVE THE EARLY RETURNS, like every other hook in this component (React #310 — see the
  // genOpen note below).
  const [, setAxReady] = React.useState(() => !!(window.ROTATION && window.ROTATION._artistXLoaded));
  React.useEffect(() => {
    if (window.ensureArtistX) window.ensureArtistX(() => setAxReady(true));
  }, []);
  // artist-days.js — lazy-loaded once; presence-only day offsets for the barcode strip
  const [daysReady, setDaysReady] = React.useState(!!window.ROTATION_ARTIST_DAYS);
  // the four MB/day shards below are all audit B2 2026-09-22 — ensureShard, data-gated flags
  React.useEffect(() => window.ensureShard("artist-days.js", "ROTATION_ARTIST_DAYS", () => { if (window.ROTATION_ARTIST_DAYS) setDaysReady(true); }), []);
  // mb-lineup.js — lazy-loaded once on ArtistView mount (mirrors artist-days.js): MusicBrainz
  // lineup distill, powers "The lineup" card. Presence-gated — no entry → no card.
  const [mbReady, setMbReady] = React.useState(!!window.ROTATION_MB);
  React.useEffect(() => window.ensureShard("mb-lineup.js", "ROTATION_MB", () => { if (window.ROTATION_MB) setMbReady(true); }), []);
  // mb-kinds.js — GLOBAL MB release-group types (loads once; kept above the early returns
  // so hook order stays stable)
  const [, setKindsReady] = React.useState(!!window.ROTATION_MB_KINDS);
  React.useEffect(() => window.ensureShard("mb-kinds.js", "ROTATION_MB_KINDS", () => setKindsReady(true)), []);
  // mb-artist-x.js — PILOT MB extras (label eras + producer/mix credits), same lazy pattern.
  const [mbxReady, setMbxReady] = React.useState(!!window.ROTATION_MBX);
  React.useEffect(() => window.ensureShard("mb-artist-x.js", "ROTATION_MBX", () => { if (window.ROTATION_MBX) setMbxReady(true); }), []);
  // Instrument taxonomy strip — a compact "{N}-piece · {glyphs}" line derived from the
  // MusicBrainz CURRENT lineup (t === ""), shown up near the header. Solo artists (type
  // Person) and groups with no member data are skipped. Each member contributes up to 2
  // glyphs when their instruments span groups; the sequence caps at 8 (+"…"). Kept ABOVE the
  // early returns so hook order stays stable across navigations. (Fuad 2026-07-12)
  const instrStrip = React.useMemo(() => {
    const mb = mbReady && window.ROTATION_MB && window.ROTATION_MB[a.id];
    if (!mb || mb.type === "Person" || !Array.isArray(mb.members)) return null;
    const current = mb.members.filter(m => !m.t);
    if (current.length === 0) return null;
    // group key → glyph. bass uses the guitar glyph with a "b" superscript so it reads apart
    // from a lead guitar (owner's-call: keep it readable, not a new emoji).
    const glyphOf = (key) => key === "bass"
      ? <span>🎸<sup style={{ fontSize: 7, verticalAlign: "super" }}>b</sup></span>
      : ({ vocals: "🎤", guitar: "🎸", drums: "🥁", keys: "🎹", electronics: "🎛️", strings: "🎻", brass: "🎺", wind: "🪈" })[key];
    // classify one instrument name into a group key (order matters — bass before guitar).
    const classify = (raw) => {
      const s = raw.toLowerCase();
      if (/vocal|sing|voice/.test(s)) return "vocals";
      if (/bass/.test(s)) return "bass";
      if (/guitar/.test(s)) return "guitar";
      if (/drum|percussion/.test(s)) return "drums";
      if (/key|piano|synth|organ|mellotron/.test(s)) return "keys";
      if (/program|electron|turntable|sampler|sequenc|machine/.test(s)) return "electronics";
      if (/violin|viola|cello|string/.test(s)) return "strings";
      if (/sax|trumpet|brass|horn|trombone/.test(s)) return "brass";
      if (/flute|wind|clarinet|oboe|recorder/.test(s)) return "wind";
      return null;   // other/unknown → skip
    };
    const LABELS = { vocals: "vocals", bass: "bass", guitar: "guitar", drums: "drums", keys: "keys", electronics: "electronics", strings: "strings", brass: "brass", wind: "wind" };
    const seq = [];        // ordered group keys, one entry per glyph rendered
    const counts = {};     // group key → count, for the tooltip expansion
    for (const m of current) {
      const groups = [];   // distinct groups THIS member contributes (cap 2)
      for (const instr of (m.i || [])) {
        const k = classify(instr);
        if (k && !groups.includes(k)) groups.push(k);
        if (groups.length >= 2) break;
      }
      for (const k of groups) { seq.push(k); counts[k] = (counts[k] || 0) + 1; }
    }
    if (seq.length === 0) return null;
    const overflow = seq.length > 8;
    const shown = overflow ? seq.slice(0, 8) : seq;
    // tooltip: "2x vocals · 2x guitar · bass · drums", in the ORDER groups first appear
    const order = []; seq.forEach(k => { if (!order.includes(k)) order.push(k); });
    const tip = order.map(k => (counts[k] > 1 ? counts[k] + "x " : "") + LABELS[k]).join(" · ");
    return { n: current.length, glyphs: shown.map(glyphOf), overflow, tip };
  }, [a.id, mbReady]);
  // the genres row's fold state (see the Genres block far below). It lives up HERE, with the other
  // hooks, because of the rule the next comment states: ArtistView is mounted once and re-fed a new
  // `id` prop — app.jsx renders it without a key — so a hook declared after the guards below is
  // called on a full artist and skipped on a mini one, and navigating between the two changes the
  // hook count mid-instance. That is React #310, and it is what this cost on the song page.
  const [genOpen, setGenOpen] = React.useState(false);
  // artists outside the kept 205 still rank in Explore — give them a lightweight page
  // (return AFTER hooks so hook order stays stable across navigations).
  if (!full && R.expById && R.expById[id]) return <MiniArtistView a={R.expById[id]} go={go} />;
  // unknown id (e.g. a connection to an artist not in the explorable set) — graceful, not the #1 artist
  if (!full) return (
    <div className="r-view">
      <button className="r-back" onClick={() => go("explore")}>← explore</button>
      <div className="r-card" style={{ padding: "44px 24px", textAlign: "center", color: "var(--ink-soft)", fontFamily: "var(--serif)", fontSize: 15 }}>
        This artist isn't in your library's profiled set — no page to show yet.
      </div>
    </div>
  );
  const dna = [a.audio.energy, a.audio.valence, a.audio.acoustic, a.audio.tempo, a.audio.dance, a.audio.instr];
  const af = R.AUDIO && R.AUDIO[a.id];   // [..,6 major, 7 popularity, 8 followers]
  const peakIdx = a.era.indexOf(Math.max(...a.era));
  const peakYear = (R.ERA_START || 2014) + peakIdx;
  // Per-artist top tracks/albums computed in build-data.js — full top per artist, not
  // globally-capped lists. NIN gets all their top tracks, Midori gets theirs, etc.
  const allAlbums = a.topAlbums || [];
  // sectioned album taxonomy (build-data tags each entry with kind ∈ single/ep/album/comp/live/ost;
  // kind=single may carry `on` = the canonical slug of the host album it appears on).
  // MB release-group types override the title heuristic where we have them — GLOBAL since
  // 2026-07-14 (mb-kinds.js, all 1,300+ artists), with the pilot MBX kinds as fallback.
  const _mbKinds = (window.ROTATION_MB_KINDS && window.ROTATION_MB_KINDS[a.id])
    || (mbxReady && window.ROTATION_MBX && window.ROTATION_MBX[a.id] && window.ROTATION_MBX[a.id].kinds) || null;
  const _kfold = R.matchKey;   // resolution layer — album title ↔ MB-kinds map key (same squash)
  const kindOf = (al) => (_mbKinds && _mbKinds[_kfold(al.title)]) || al.kind;
  const albums = allAlbums.filter(al => !kindOf(al) || kindOf(al) === "album");     // LPs (+ anything unknown)
  const epsSingles = allAlbums.filter(al => kindOf(al) === "ep" || kindOf(al) === "single")
    .sort((x, y) => (kindOf(x) === "ep" ? 0 : 1) - (kindOf(y) === "ep" ? 0 : 1) || (y.plays || 0) - (x.plays || 0)); // EPs surface above the singles maze
  const comps = allAlbums.filter(al => ["comp", "live", "ost"].includes(kindOf(al)));
  const goAlbum = (title) => go("album", R.slug(a.name) + "~" + R.slug(title));
  const tracks = a.topTracks || [];
  // album-scoped views (active while an album is drilled in the flow):
  // tracks from the flow's per-album series; DNA = mean of per-track features (0–100 → 0–1)
  const albTracks = selAlbum
    ? (selAlbum.tracks || []).map(t => ({ title: t.name, plays: (t.vals || []).reduce((s, v) => s + v, 0) }))
        .sort((x, y) => y.plays - x.plays)
    : null;
  const shownTracks = albTracks || tracks;
  // "needle drop" for the artist: the most-played track that actually has a playable preview —
  // EITHER a Spotify hash (ROTATION_PREVIEWS) OR a vetted iTunes URL (ROTATION_PREVIEW_FALLBACK,
  // keyed artistSlug~trackSlug). Lesser-known artists (e.g. Fractalize) whose only preview lives in
  // the fallback table now get a needle too. Fall through to the next track if the top one has
  // neither. prevReady re-renders on load. ShNeedle resolves whichever source the key carries.
  // Returns {key, title}: the title lets ShNeedle verify a runtime iTunes result really is this
  // song. If neither table has anything we now fall through to the most-played track anyway —
  // ShNeedle will try a track-verified lookup and simply render nothing if it comes back empty.
  // That is what closes the gap Fuad hit: Model/Actriz had a needle on its album and none on the
  // artist, purely because the album had a source the artist page could not reach.
  const needleKey = (() => {
    const P = window.ROTATION_PREVIEWS, F = window.ROTATION_PREVIEW_FALLBACK;
    if (!tracks.length) return null;
    const ranked = tracks.slice().sort((x, y) => y.plays - x.plays);
    for (const tr of ranked) {
      const k = R.slug(a.name) + "~" + R.slug(tr.title);
      if ((P && P[k]) || (F && F[k])) return { key: k, title: tr.title };
    }
    const top = ranked[0];
    return top ? { key: R.slug(a.name) + "~" + R.slug(top.title), title: top.title } : null;
  })();
  // Search ALL real concerts (not just the chosen city) for this artist's upcoming dates.
  const upcoming = Object.values(R.CONCERTS || {}).flat().filter(g => g.artistId === a.id)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const hasConcertData = (R.CITIES || []).length > 0;
  const shareOfTotal = (a.plays / R.TOTALS.scrobbles * 100);

  // GENRES, ONE LINE (Fuad 2026-09-13). The classifier already converges last.fm + Discogs +
  // Spotify into a single deduplicated set — that is what _voteArtist produces and what `s` holds
  // — so the page leads with it and folds the three raw rails behind a click. The rails are kept
  // rather than dropped because they quote each service verbatim, which is the only way to see a
  // source disagree (the Stones rail reading "blues" while last.fm led with classic rock was found
  // exactly that way). `s` lives on the EXPLORE record, not the kept-artist one; every view but
  // Overview mounts behind restReady, so expById is always populated by the time we are here.
  const _exp = (R.expById && R.expById[a.id]) || null;
  const genreSubs = ((_exp && _exp.s) || []).map(i => R.SUBS[i] && R.SUBS[i].name).filter(Boolean);

  return (
    <div className="r-view tv-page av-page" ref={ref}>
      {/* FINAL layout after three 2026-08-28 iterations, owner-settled: back button alone at
          page left above the cover (original home, tight margin) and the kicker back in the
          text column directly OVER the artist name — both same-row merges were regressions. */}
      <button className="r-back" style={{ marginBottom: 6 }} onClick={() => go("explore")}>← explore</button>
      {/* header */}
      <div style={{ display: "flex", gap: 26, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 30 }}>
        <GenCover hue={a.hue} name={a.name} size={150} radius={6} />
        <div style={{ flex: 1, minWidth: 240 }}>
          <div className="r-kicker">#{String(a.rank).padStart(2, "0")} all time
            {a.origin && a.origin.city ? ` · ${a.origin.city.toUpperCase()}, ${a.origin.country}` : a.country ? ` · ${a.country.toUpperCase()}` : ""}
            {a.debut ? ` · EST. ${a.debut}` : ""}</div>
          <h1 className="r-title" style={{ fontSize: "clamp(36px,5vw,64px)" }}>{a.name}<span className="dot">.</span></h1>
          <ArtistMeta gender={a.gender} life={a.life} size={18} seenLive={a.seenLive} onTour={a.onTour} vx={a.vx} />
          {/* GENRES <-> SOURCES, one or the other, never both (Fuad 2026-09-13). The converged
              line is the resting state; clicking its label unravels it into the three source
              rails, and clicking any rail label folds them back. Both halves use .av-tagrow, so
              "genres" reads as a fourth source rather than a different kind of control, and both
              ride the 0fr -> 1fr grid collapse so the swap is a morph rather than a jump.
              Chips keep their own click (navigate to Explore) — only the LABEL toggles, which
              keeps "open the sources" and "explore this genre" from fighting over one target. */}
          <div className="av-genfold" data-open={genreSubs.length > 0 && !genOpen} aria-hidden={!(genreSubs.length > 0 && !genOpen)}>
            <div>
              <div className="av-tagrow av-srcrow">
                <button className="av-srclbl" onClick={() => setGenOpen(true)} aria-expanded={genOpen}
                  title="show what last.fm, Discogs and Spotify each say">genres</button>
                {genreSubs.map(g => <span key={g} className="r-chip link" title={`Explore ${g} →`} onClick={() => go("explore", g)}>{g}</span>)}
              </div>
            </div>
          </div>
          <div className="av-genfold" data-open={genreSubs.length === 0 || genOpen} aria-hidden={!(genreSubs.length === 0 || genOpen)}>
            <div>
              {/* the last.fm rail quotes the SOURCE (a.tagsLf = raw cache top-4) rather than the
                  generic-filtered a.tags — the filtered residue misquoted last.fm (the Stones rail
                  read "blues" while last.fm leads with classic rock; owner-reported 2026-08-28).
                  a.tags stays the nav vocabulary everywhere else. */}
            {((a.tagsLf && a.tagsLf.length ? a.tagsLf : a.tags) || []).length > 0 && (
              <div className="av-tagrow av-srcrow">
                <button className="av-srclbl" onClick={() => setGenOpen(false)} title="back to the one line">last.fm</button>
                {(a.tagsLf && a.tagsLf.length ? a.tagsLf : a.tags).map(g => <span key={g} className="r-chip link" title={`Explore ${g} →`} onClick={() => go("explore", g)}>{g}</span>)}
              </div>
            )}
            {a.styles && a.styles.length > 0 && (
              <div className="av-tagrow av-srcrow">
                <button className="av-srclbl" onClick={() => setGenOpen(false)} title="back to the one line">discogs</button>
                {a.styles.map(s => <span key={s} className="r-chip link" title={`Explore ${s} →`} onClick={() => go("explore", s)} style={{ fontSize: 10.5, padding: "3px 8px", borderColor: "var(--line)" }}>{s}</span>)}
              </div>
            )}
            {a.spotGenres && a.spotGenres.length > 0 && (
              <div className="av-tagrow av-srcrow">
                <button className="av-srclbl" onClick={() => setGenOpen(false)} title="back to the one line">spotify</button>
                {a.spotGenres.map(s => <span key={s} className="r-chip link" title={`Explore ${s} →`} onClick={() => go("explore", s)} style={{ fontSize: 10.5, padding: "3px 8px", borderColor: "var(--line)" }}>{s}</span>)}
              </div>
            )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 13, flexWrap: "wrap", alignItems: "center" }}>
            {needleKey && <ShNeedle trackKey={needleKey.key} track={needleKey.title} artist={a.name} hue={a.hue} />}
            <a className="r-extlink r-extlink-lf" href={`https://www.last.fm/music/${encodeURIComponent(a.name)}`} target="_blank" rel="noopener noreferrer">last.fm ↗</a>
            <a className="r-extlink r-extlink-sp" href={`https://open.spotify.com/search/${encodeURIComponent(a.name)}`} target="_blank" rel="noopener noreferrer">Spotify ↗</a>
          </div>
        </div>
        {/* stat column hugs the stat ROW's intrinsic width (fit-content) instead of a fixed
           560px, so the barcode squeezes down to just the plays→listeners block. Still
           right-stuck via marginLeft:auto; min-width floor keeps it from collapsing on
           narrow artists (Fuad 2026-07-12). */}
        <div style={{ display: "flex", flexDirection: "column", gap: 0, alignSelf: "flex-end", marginLeft: "auto", width: "fit-content", maxWidth: "100%", minWidth: 280 }}>
          {/* instrument strip rides ABOVE the barcode (Fuad 2026-07-12), right-aligned with it */}
          {instrStrip && (
            <div title={instrStrip.tip} style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end",
              marginBottom: 8, cursor: "default" }}>
              <span className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-soft)", letterSpacing: ".02em" }}>{instrStrip.n}-piece</span>
              <span style={{ color: "var(--ink-faint)" }}>·</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 14, lineHeight: 1 }}>
                {instrStrip.glyphs.map((g, i) => <span key={i}>{g}</span>)}
                {instrStrip.overflow && <span style={{ fontSize: 12, color: "var(--ink-faint)" }}>…</span>}
              </span>
            </div>
          )}
          {/* width:0 + minWidth:100% — the barcode contributes NOTHING to the column's intrinsic
             width, so the column sizes to the STAT ROW alone and the barcode then fills exactly
             that width (the "hug the plays→listeners block" ask, done right this time). */}
          <div style={{ width: 0, minWidth: "100%" }}>
            <ArtistBarcode artistId={a.id} daysReady={daysReady} />
          </div>
          <div className="av-hstats" style={{ display: "flex", gap: 26, justifyContent: "flex-end" }}>
            <div><div className="r-stat-n" style={{ fontSize: 38 }}>{fmt(a.plays)}</div>
              <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>plays</div></div>
            <div><div className="r-stat-n" style={{ fontSize: 38 }}>{peakYear}</div>
              <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>peak year</div></div>
            <div><div className="r-stat-n" style={{ fontSize: 38, color: "var(--accent)" }}>{shareOfTotal.toFixed(1)}%</div>
              <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>of all plays</div></div>
            {a.listeners != null && (
              <div><div className="r-stat-n" style={{ fontSize: 38 }}>{a.listeners >= 1e6 ? (a.listeners / 1e6).toFixed(1) + "M" : a.listeners >= 1000 ? Math.round(a.listeners / 1000) + "k" : a.listeners}</div>
                <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginTop: 5 }}>listeners ww</div></div>
            )}
          </div>
          {/* MILESTONE BAR REMOVED (2026-09-21). Fuad: "I'm not sure the progress bar on artists'
              pages is necessary." This was the "About to tip over" rail added 2026-09-19 when the
              Overview's artist-milestone pulse card relocated here — top-80-nearest-round-number
              pick became this artist's own next round, same 40-play bar, same 500-to-5k-then-1,000
              ladder. The Overview's own Scrobbles card lost ITS milestone bar the same day for the
              same objection ("redundant, and it grew the whole row" — rotation-views1.jsx); this
              one didn't survive the second look either. */}
        </div>
      </div>

      {/* PORTRAIT owns this slot (Fuad 2026-07-17). When a portrait entry exists it is the primary
          read; a flick chip at its foot cycles to the OLD last.fm wiki/bio (attribution link intact)
          and back. When no entry exists, PortraitCard renders this same bio block verbatim as the
          fallback — so artists without a portrait keep exactly the old "About" card. */}
      <PortraitCard id={id} go={go} alt={(a.bio && a.bio.length > 40) ? {
        label: "last.fm",
        node: (
          <>
            <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", letterSpacing: ".14em", textTransform: "uppercase", marginBottom: 10 }}>About</div>
            <p style={{ fontFamily: "var(--serif)", fontSize: 15.5, lineHeight: 1.55, color: "var(--ink-soft)", margin: 0 }}>
              {a.bio.length > 620 ? a.bio.slice(0, 620).replace(/\s+\S*$/, "") + "…" : a.bio}
            </p>
            {/* attribution — last.fm's API terms ask that wiki/bio text credit + link back to them */}
            <a href={`https://www.last.fm/music/${encodeURIComponent(a.name)}/+wiki`} target="_blank" rel="noopener noreferrer"
              style={{ display: "inline-block", marginTop: 10, fontFamily: "var(--mono)", fontSize: 9.5, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--ink-faint)", textDecoration: "none" }}>
              via last.fm ↗
            </a>
          </>
        )
      } : null} />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--gap)" }}>
          {/* row 2 on PC: flow (wide — Sound DNA moved to the bottom row for breathing room,
             Fuad 2026-07-06) · top tracks · albums. This row ALWAYS has all three modules, so it
             gets an explicit 3-col template above the m-stack breakpoint rather than auto-fit
             — auto-fit's 2-track band (min 300 + gap: any width in ~620-940px fits only two, so
             albums wrapped to a lonely second row) is gone (Fuad 2026-07-16). FLOW EXPANSION
             (Fuad 2026-07-18): the middle flow column is given the lion's share via unequal fr
             weights 0.85 / 1.4 / 0.9 — flow eats into the top-tracks and albums columns, but
             tracks still fit their line at ~1400px (nothing gets eaten) and albums lose about one
             cover-square. minmax(0,*) keeps every child shrinkable in-track. */}
          <div className="m-stack av-row3" style={{ display: "grid", gridTemplateColumns: "minmax(0, 0.85fr) minmax(0, 1.4fr) minmax(0, 0.9fr)", gap: "var(--gap)", alignItems: "start" }}>
            {/* top tracks · how they played out (flow now in the MIDDLE — Fuad 2026-07-06) · albums.
               alignItems:stretch (was start) so the three modules share the tallest sibling's
               height instead of the releases card ballooning — matters at the owner's 200-250%
               laptop zoom, where the covers grid reflows tall (Fuad 2026-07-12). */}
            <div className="r-card" style={{ padding: 18 }}>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}>
                <span className="lbl"><b>Top tracks</b>{selAlbum && (
                  <span className="r-mono" style={{ fontSize: 9.5, color: `oklch(0.66 0.14 ${a.hue})`, marginLeft: 8 }}>
                    · {selAlbum.name}
                    <button onClick={clearAlbumSel} title="back to all tracks"
                      style={{ marginLeft: 6, border: "none", background: "none", color: "var(--ink-faint)", cursor: "pointer", fontSize: 10, padding: 0 }}>✕</button>
                  </span>
                )}</span>
                <span className="meta">{shownTracks.length} listed</span></div>
              {(shownTracks.length ? shownTracks : [{ title: "—", plays: 0 }]).map((tr, i) => {
                const clickable = !!tr.plays;
                return (
                <div key={tr.title + i} className={clickable ? "r-track-row" : undefined} onClick={clickable ? () => go("track", R.slug(a.name) + "~" + R.slug(tr.title)) : undefined} title={clickable ? `${tr.title} →` : undefined}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0",
                  cursor: clickable ? "pointer" : "default",
                  borderBottom: i < shownTracks.length - 1 ? "1px solid var(--rule)" : "none" }}>
                  <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", width: 18 }}>{String(i + 1).padStart(2, "0")}</span>
                  <span style={{ fontSize: 13, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.title}</span>
                  <LikedMark on={likedKey(R.slug(a.name) + "~" + R.slug(tr.title))} />
                  <LiveMark on={clickable && seenLiveKey(R.slug(a.name) + "~" + R.slug(tr.title))} />
                  <EngBar eng={engOf(R.slug(a.name) + "~" + R.slug(tr.title))} />
                  <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-soft)" }}>{tr.plays ? fmt(tr.plays) : "—"}</span>
                </div>
              );})}
            </div>
            {/* how they played out — flow, in the middle; drill is lifted so the album
                selection scopes Top tracks + Sound DNA too */}
            <ArtistFlow id={a.id} hue={a.hue} go={go} drill={flowDrill} setDrill={setFlowDrill} onAlbum={setSelAlbum} />
            {/* releases — sectioned taxonomy: Albums (covers/list), EPs & singles (spine rows),
                Comps/live/OSTs (collapsed). Each section renders only when non-empty. */}
            {/* releases card — flex column so its body scrolls INSIDE a bounded height rather
               than the whole card dictating the row's height at high zoom. maxHeight is a soft
               cap; short release lists still shrink to fit (Fuad 2026-07-12). */}
            {/* modest fixed cap + internal scroll — "roughly match the row, don't blow it out" */}
            <div className="r-card" style={{ padding: 18, display: "flex", flexDirection: "column", maxHeight: 620 }}>
              <div style={{ overflowY: "auto", minHeight: 0, marginRight: -4, paddingRight: 4 }}>
              {albums.length > 0 && <React.Fragment>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}>
                <span className="lbl"><b>Albums</b></span>
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                  <div className="r-seg r-seg-sm">
                    <button data-on={albMode === "covers"} onClick={() => setAlbMode("covers")}>covers</button>
                    <button data-on={albMode === "list"} onClick={() => setAlbMode("list")}>list</button>
                  </div>
                  <span className="meta">{albums.length}</span>
                </span></div>
              {albMode === "covers" ? (
                <div className="av-albumcovers r-hovgrid" style={{
                  display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: 10 }}>
                  {albums.map((al, i) => (
                    <div key={al.title + i} className="r-hovtile" style={{ minWidth: 0 }} onClick={() => goAlbum(al.title)} title={`${al.title} →`}>
                      <div className="r-hovtile-art">
                        <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                      </div>
                      <div className="r-hovtile-lbl" style={{ fontSize: 10, marginTop: 5, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{al.title}</div>
                      <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>{fmt(al.plays)} plays</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: "grid", gap: 2 }}>
                  {albums.map((al, i) => (
                    <div key={al.title + i} className="r-track-row" onClick={() => goAlbum(al.title)} title={`${al.title} →`}
                      style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 4px", cursor: "pointer", borderRadius: 4 }}>
                      <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={30} radius={2} />
                      <span style={{ flex: 1, minWidth: 0, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{al.title}</span>
                      <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)" }}>{fmt(al.plays)}</span>
                    </div>
                  ))}
                </div>
              )}
              </React.Fragment>}

              {/* EPs & singles — same covers/list toggle as Albums; singles with `on` show host album. */}
              {epsSingles.length > 0 && (() => {
                const titleForSlug = (s) => { const hit = allAlbums.find(al => R.slug(al.title) === s); return hit ? hit.title : null; };
                return (
                <div style={{ marginTop: albums.length ? 16 : 0 }}>
                  <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}>
                    <span className="lbl"><b>EPs & singles</b></span><span className="meta">{epsSingles.length}</span></div>
                  {albMode === "covers" ? (
                    /* r-hovgrid / r-hovtile / -art / -lbl: the same hover treatment the Albums grid
                       above uses. EPs, singles and comps were plain divs, so only LPs lifted on
                       hover (Fuad 2026-09-01). The grid class matters as well as the tile: it pads
                       3px top-left so the tile's 2px shadow ring has somewhere to land. */
                    <div className="av-albumcovers r-hovgrid" style={{
                      display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: 10 }}>
                      {epsSingles.map((al, i) => {
                        const onTitle = al.on ? titleForSlug(al.on) : null;
                        const nav = al.on ? () => go("album", R.slug(a.name) + "~" + al.on) : () => goAlbum(al.title);
                        return (
                          <div key={al.title + i} className="r-hovtile" style={{ minWidth: 0 }} onClick={nav}
                            title={onTitle ? `${onTitle} →` : `${al.title} →`}>
                            <div className="r-hovtile-art">
                              <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                            </div>
                            <div className="r-hovtile-lbl" style={{ fontSize: 10, marginTop: 5, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{al.title}</div>
                            <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>
                              <span style={{ textTransform: "uppercase", letterSpacing: ".05em" }}>{al.kind}</span>
                              {onTitle && <span style={{ marginLeft: 4 }}>· on {onTitle}</span>}
                            </div>
                            <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>{fmt(al.plays)} plays</div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 2 }}>
                      {epsSingles.map((al, i) => {
                        const onTitle = al.on ? titleForSlug(al.on) : null;
                        const nav = al.on ? () => go("album", R.slug(a.name) + "~" + al.on) : () => goAlbum(al.title);
                        return (
                          <div key={al.title + i} className="r-track-row" onClick={nav}
                            title={onTitle ? `${onTitle} →` : `${al.title} →`}
                            style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 4px", cursor: "pointer", borderRadius: 4 }}>
                            <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={30} radius={2} />
                            <span style={{ flex: 1, minWidth: 0, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {al.title}
                              {onTitle && <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: 7 }}>→ appears on {onTitle}</span>}
                            </span>
                            <span className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{al.kind}</span>
                            <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)" }}>{fmt(al.plays)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );})()}

              {/* Compilations, live & OSTs — same covers/list as above, collapsed behind "+ N more" */}
              {comps.length > 0 && (
                <div style={{ marginTop: (albums.length || epsSingles.length) ? 16 : 0 }}>
                  <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}>
                    <span className="lbl"><b>Compilations, live & OSTs</b></span>
                    <button className="av-more" onClick={() => setCompsOpen(o => !o)}>{compsOpen ? "hide ▴" : `+ ${comps.length} more`}</button>
                  </div>
                  {compsOpen && (albMode === "covers" ? (
                    <div className="av-albumcovers r-hovgrid" style={{
                      display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))", gap: 10 }}>
                      {comps.map((al, i) => (
                        <div key={al.title + i} className="r-hovtile" style={{ minWidth: 0 }} onClick={() => goAlbum(al.title)} title={`${al.title} →`}>
                          <div className="r-hovtile-art">
                            <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                          </div>
                          <div className="r-hovtile-lbl" style={{ fontSize: 10, marginTop: 5, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{al.title}</div>
                          <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)", textTransform: "uppercase", letterSpacing: ".05em" }}>{al.kind}</div>
                          <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>{fmt(al.plays)} plays</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 2 }}>
                      {comps.map((al, i) => (
                        <div key={al.title + i} className="r-track-row" onClick={() => goAlbum(al.title)} title={`${al.title} →`}
                          style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 4px", cursor: "pointer", borderRadius: 4 }}>
                          <GenCover hue={a.hue} name={al.title} image={al.cover} thumb={al.cover} size={30} radius={2} />
                          <span style={{ flex: 1, minWidth: 0, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{al.title}</span>
                          <span className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{al.kind}</span>
                          <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)" }}>{fmt(al.plays)}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              </div>
            </div>
          </div>

          {/* bottom row: how-they-played-out + family tree — kept at their ⅓ widths but
             CENTERED in the row rather than stretched across it (Fuad, 2026-07-04) */}
          <div className="m-stack av-endrow" style={{ display: "flex", gap: "var(--gap)", justifyContent: "center", alignItems: "flex-start", flexWrap: "wrap" }}>
          {/* sound DNA — collapsed down from row 2, kept COMPACT (~224px) so it doesn't stretch
              wide; flow + albums breathe in row 2 instead (Fuad, 2026-07-06) */}
          <div className="r-card av-dnacard" style={{ padding: 18 }}>
            <div className="r-card-h" style={{ padding: 0, marginBottom: 8 }}><span className="lbl"><b>Sound DNA</b></span>
              <span className="meta">{albumDna
                ? `${selAlbum.name.length > 22 ? selAlbum.name.slice(0, 21) + "…" : selAlbum.name} · ${albumDna.n}/${albumDna.of} tracks measured`
                : selAlbum ? "no per-track audio for this album" : (a.am ? "measured" : "inferred")}</span></div>
            <div className="av-dna" style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center" }}>
              <div style={{ flex: "0 0 auto", width: 156, maxWidth: "100%" }}>
                <Radar axes={DNA_AXES} values={albumDna ? albumDna.vec : dna} values2={albumDna ? dna : avg} run={seen} size={156} />
                <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)", textAlign: "center", marginTop: 2 }}>
                  {albumDna ? `solid = album · dashed = ${a.name.split(" ")[0]}` : `solid = ${a.name.split(" ")[0]} · dashed = your avg`}</div>
              </div>
              {/* tempo → followers — two-column so the seven measures fit the module height rather
                  than stacking into a tall single strip (Fuad, 2026-07-06) */}
              {af && <div style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 12, rowGap: 8 }}>
                {[
                  { k: "tempo", v: Math.round(50 + a.audio.tempo * 140), u: " bpm", f: a.audio.tempo },
                  { k: "key", v: af[6] >= 0.5 ? "major" : "minor", f: af[6] },
                  { k: "loud", v: Math.round(af[9]), u: " dB", f: Math.max(0, Math.min(1, (af[9] + 60) / 60)) },
                  { k: "speech", v: Math.round(af[10] * 100), u: "%", f: af[10] },
                  { k: "live", v: Math.round(af[11] * 100), u: "%", f: af[11] },
                  { k: "pop", v: af[7], u: "/100", f: af[7] / 100 },
                  { k: "followers", v: fmtK(af[8]), f: null },
                ].map(s => (
                  <div key={s.k} style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6 }}>
                      <span className="r-mono" style={{ fontSize: 8, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--ink-faint)" }}>{s.k}</span>
                      <span style={{ fontSize: 11.5, whiteSpace: "nowrap" }}>{s.v}{s.u && <span style={{ fontSize: 8, color: "var(--ink-faint)" }}>{s.u}</span>}</span>
                    </div>
                    <div style={{ height: 3, background: "var(--bg-3)", borderRadius: 2, marginTop: 3, overflow: "hidden" }}>{s.f != null && <div style={{ height: "100%", width: (s.f * 100) + "%", background: `oklch(0.62 0.15 ${a.hue})` }} />}</div>
                  </div>
                ))}
              </div>}
            </div>
          </div>
          {/* sounds like — swapped down from row 2 */}
          <div className="r-card av-simcard" style={{ padding: 18 }}>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 14 }}>
                <span className="lbl"><b>Sounds like</b></span>
                {/* All controls stay on ONE row even in "by sound": the seg/tune paddings are
                    tightened inside .av-simhead (see css) so 8·16·24 + tune + [last.fm|by sound]
                    fit the ~354px card without wrapping to a second line. (Fuad 2026-08-16) */}
                <span className="av-simhead" style={{ display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "flex-end", marginLeft: "auto" }}>
                  {simTab === "lastfm" && (a.similar || []).length > 8 && (
                    <button className="av-more" onClick={() => setSimN(n => n === 8 ? 16 : 8)}>{simN === 8 ? "16 ▾" : "8 ▴"}</button>
                  )}
                  {simTab === "sound" && <React.Fragment>
                    <div className="r-seg r-seg-sm">{[8, 16, 24].map(n => <button key={n} data-on={soundCount === n} onClick={() => setSoundCount(n)}>{n}</button>)}</div>
                    <button onClick={() => setSoundOpen(o => !o)} className="r-mono av-tunebtn" data-on={soundOpen} style={{ fontSize: 10, borderRadius: 999, border: "1px solid var(--rule)", background: soundOpen ? "var(--bg-3)" : "transparent", color: "var(--ink-soft)", cursor: "pointer" }}>tune</button>
                  </React.Fragment>}
                  <div className="r-seg r-seg-sm">
                    {[["lastfm", "last.fm"], ["sound", "by sound"]].map(([k, l]) => <button key={k} data-on={simTab === k} onClick={() => setSimTab(k)}>{l}</button>)}
                  </div>
                </span></div>
              {simTab === "sound" ? <SoundSimilar id={a.id} go={go} ctl={{ count: soundCount, setCount: setSoundCount, open: soundOpen, setOpen: setSoundOpen }} /> : (() => {
                const items = (a.similar || []).slice(0, simN).map((sid, i) => { const name = (a.similarNames || [])[i]; const rid = (R.idForName && R.idForName(name)) || R.slug(name); const rec = R.byId[rid] || (R.expById && R.expById[rid]); return { name, navId: rec ? rid : null, hue: rec ? rec.hue : (a.hue + 40 + i * 25) % 360, plays: rec ? rec.plays : null, played: !!rec || (R.played && R.played(name)) }; });
                if (!items.length) return <div className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)" }}>no last.fm matches here.</div>;
                // r-hovgrid was missing HERE only (Fuad 2026-08-27 #6: hover ring clipped at
                // top/left on the Last.fm tab, fine on By Sound) — it carries the 3px padding
                // the outside-drawn ring needs inside the clipping scroller.
                return <div className="av-simscroll"><div className="r-hovgrid av-simgrid">
                  {items.map((it, i) => (
                    // In-library status is gone from these tiles (Fuad 2026-08-19: "currently
                    // pointless"). It was inferred by name-matching a last.fm similar-artist
                    // string against the scrobble index, so a MISS never meant "not in the
                    // library" — only "the names didn't line up" (aliases, non-Latin scripts,
                    // punctuation). A HIT is still trustworthy, so a real play count still shows;
                    // the badge, the "not yet scrobbled" negative, and the dimming are dropped.
                    // the translateY(-3px) nudge is gone (Fuad 2026-08-20) — a tile that moves under
                    // the cursor is one you have to re-aim at. Ring and brightness instead.
                    <div key={it.name + i} className={it.navId ? "r-hovtile" : ""} onClick={() => it.navId && go("artist", it.navId)}
                      style={{ display: "flex", flexDirection: "column", gap: 8, cursor: it.navId ? "pointer" : "default" }}>
                      <div className="r-hovtile-art" style={{ position: "relative" }}>
                        <GenCover hue={it.hue} name={it.name} size={"100%"} style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={4} />
                      </div>
                      <div className="r-hovtile-lbl" style={{ fontSize: 10, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{it.name}</div>
                      {it.plays != null ? <div className="r-mono" style={{ fontSize: 8.5, color: "var(--ink-faint)" }}>{fmt(it.plays)} plays</div> : null}
                    </div>
                  ))}
                </div></div>;
              })()}
            </div>

          {/* family tree — members + shared-member lineage (MusicBrainz + Discogs + Wikidata)
              PLUS the MB lineup roster (injected here; the standalone LineupCard is removed).
              Renders when tree data OR MB data is present. */}
          {((a.members && a.members.length > 0) || (a.wd && a.wd.lineup) || (a.connections && a.connections.length > 0) || (mbReady && window.ROTATION_MB && window.ROTATION_MB[a.id])) && (() => {
            // Wikidata lineup carries gender MB can't (its `gender` is null for Groups). Merge it
            // in: colour a member's dot by gender, and surface Wikidata-only members (e.g. a new
            // vocalist) the MB/Discogs lists haven't caught up to.
            const wdLine = (a.wd && a.wd.lineup) || [];
            const genderOf = {}; wdLine.forEach(m => { genderOf[m.n] = m.g; });
            const base = a.members || [];
            const extra = wdLine.map(m => m.n).filter(n => !base.includes(n));
            const roster = [...base, ...extra];
            const dot = (g) => g && /female|woman/i.test(g) ? "var(--accent)" : g ? "var(--rule-2)" : "transparent";
            const wCity = a.wd && a.wd.city, wInc = a.wd && a.wd.inception, wDis = a.wd && a.wd.dissolved;
            // widen the card once the members' other bands ("rotated to") start filling it, so
            // those orphan chips get room instead of wrapping into a tall column (Fuad 2026-07-06)
            const otherBands = (a.connections || []).reduce((n, l) => n + (l.others ? l.others.length : 0), 0);
            const famWide = otherBands >= 6 || roster.length >= 10;

            // MB lineup section — mirrors LineupCard internals, rendered inside this card
            const mb = mbReady && window.ROTATION_MB && window.ROTATION_MB[a.id];
            const mbYears = mb ? (mb.from ? (mb.to ? mb.from + "-" + mb.to : mb.from + " ->") : "") : "";
            const mbHeadBits = mb ? [mb.type, mb.area, mbYears].filter(Boolean) : [];
            const mbAka = (mb && mb.aka) || [];
            const isPerson = mb && mb.type === "Person";
            const mbMembers = (mb && !isPerson && mb.members) ? mb.members : [];
            // CURRENT/PAST SPLIT (2026-09-21). mb-lineups.json ships an explicit per-member "c" flag
            // (1 current / 0 past); the older mb-artists member shape has none, so an absent "c"
            // falls back to the end-date rule this card has always used. That fallback is the whole
            // point of the flag: 81 members in the dump left their band with NO end date recorded,
            // and the old "no end date = still in the band" rule read every one of them as current.
            // It also means a stale shard -- an older CI build, a cached mb-lineup.js -- keeps
            // rendering exactly as it did before.
            const mbIsCurrent = (m) => m.c == null ? !m.t : !!m.c;
            const mbCurrent = mbMembers.filter(mbIsCurrent);
            const mbFormer = mbMembers.filter(m => !mbIsCurrent(m));
            // a band with nobody current (disbanded, or MB simply never closed the question) still
            // deserves a summary line, so the collapsed row counts and samples the past roster then.
            const mbSummary = mbCurrent.length ? mbCurrent : mbFormer;
            // an open arrow means "still in the band", so only a CURRENT member gets one. 81 members
            // in the dump left with no end date recorded (Soundgarden's whole surviving lineup among
            // them) -- they get a bare trailing dash: started then, ended at some point MB never wrote
            // down. Members with no "c" flag at all (legacy mb-artists shape) keep the old arrow.
            const tenure = (m) => m.f ? (m.t ? m.f + "-" + m.t : mbIsCurrent(m) ? m.f + " ->" : m.f + "-") : (m.t ? "-" + m.t : "");
            const normInstr = (raw) => { const s = raw.toLowerCase().trim(); if (s.includes("vocal")) return "vocals"; if (s.includes("drum")) return "drums"; return raw; };
            const instrSummary = (() => {
              const seen = [], seenSet = new Set();
              for (const m of mbSummary) {
                for (const instr of (m.i || [])) {
                  const n = normInstr(instr);
                  if (!seenSet.has(n)) { seenSet.add(n); seen.push(n); }
                  if (seen.length >= 4) break;
                }
                if (seen.length >= 4) break;
              }
              return seen;
            })();
            const MbRow = (m, i) => {
              const gg = genderGlyph(m.g === "F" ? "f" : m.g === "M" ? "m" : m.g === "X" ? "x" : (m.g || ""));   // "X" = mb-lineups' non-binary (2026-09-21)
              return (
                <div key={m.n + i} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", padding: "3px 0" }}>
                  <span style={{ fontSize: 13, color: "var(--ink)" }}>{m.n}</span>
                  {gg && <span title={gg.label} style={{ fontSize: 11, color: "var(--ink-faint)" }}>{gg.ch}</span>}
                  {(m.i || []).length > 0 && (
                    <span style={{ display: "inline-flex", gap: 5, flexWrap: "wrap" }}>
                      {m.i.slice(0, 4).map((r, ri) => (
                        <span key={r + ri} className="r-mono" style={{ fontSize: 9, color: "var(--ink-soft)", padding: "1px 6px", borderRadius: 999, border: "1px solid var(--rule)" }}>{r}</span>
                      ))}
                    </span>
                  )}
                  {tenure(m) && <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: "auto" }}>{tenure(m)}</span>}
                </div>
              );
            };

            // lineup open/close state — stored in the IIFE via a ref trick: React.useState
            // can't be called inside an IIFE, so we lift it to a small inner component.
            // ROSTER DEFAULT-STATE (2026-09-21): the progress bar came off the artist header today
            // for the same objection this answers — the owner wants who's CURRENTLY in the band
            // visible without a click. mbCurrent now always renders (same MbRow: chips + tenure),
            // right under the shares-members-with lines; only FORMERLY — still 10-capped with
            // "+N more" — sits behind an expander, reworded from "N members — ... ▾ full lineup"
            // (that line used to describe BOTH lists at once) to "▾ N former members" now that
            // it's former-only. A band with nobody current has nothing to put ahead of the fold,
            // so it keeps the OLD fully-collapsed card whole (mbSummary already falls back to
            // mbFormer for exactly this case, above) — a wall of past members shouldn't unfold on
            // page load just because the current list is empty.
            const LineupRoster = () => {
              const [open, setOpen] = React.useState(false);
              if (mbMembers.length === 0) return null;
              if (!mbCurrent.length) {
                return (
                  <div className={"av-lineupwrap" + (open ? " open" : "")}>
                    {!open && (
                      <div className="av-lineuprow" onClick={() => setOpen(true)}>
                        <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>
                          <b style={{ color: "var(--ink)" }}>{mbSummary.length}</b>{" past member"}{mbSummary.length !== 1 ? "s" : ""}
                          {instrSummary.length > 0 && (
                            <span style={{ color: "var(--ink-faint)" }}>{" — "}{instrSummary.join(" · ")}</span>
                          )}
                        </span>
                        <span className="av-lineup-toggle">{"▾ full lineup"}</span>
                      </div>
                    )}
                    <div className="av-lineupbody">
                      <LineupFormer former={mbFormer} Row={MbRow} bare />
                      {open && <button className="av-more" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>{"▴ collapse"}</button>}
                    </div>
                  </div>
                );
              }
              return (
                <React.Fragment>
                  <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginBottom: 8 }}>Members</div>
                  <div style={{ display: "grid", gap: 1 }}>{mbCurrent.map(MbRow)}</div>
                  {mbFormer.length > 0 && (
                    <div className={"av-lineupwrap" + (open ? " open" : "")}
                      style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--rule)" }}>
                      {!open && (
                        <div className="av-lineuprow" onClick={() => setOpen(true)}>
                          <span className="av-lineup-toggle">{"▾ "}{mbFormer.length}{" former member"}{mbFormer.length !== 1 ? "s" : ""}</span>
                        </div>
                      )}
                      <div className="av-lineupbody">
                        <LineupFormer former={mbFormer} Row={MbRow} bare />
                        {open && <button className="av-more" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>{"▴ collapse"}</button>}
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            };

            const hasMb = !!mb;
            // what actually renders ABOVE the MB block, so the MB border-top divider only
            // draws when there's content over it (the flat member row + Formed line are now
            // hidden in the MB case — don't count them then). (Fuad 2026-07-12)
            const showFlatMembers = roster.length > 0 && mbMembers.length === 0;
            const showFormed = (wCity || wInc) && !(mb && mbHeadBits.length > 0);
            const hasTreeData = showFlatMembers || (a.connections && a.connections.length > 0) || showFormed;

            return (
            <div className={`r-card av-famcard${famWide ? " wide" : ""}`} style={{ padding: 18 }}>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 14 }}>
                <span className="lbl"><b>Family tree</b></span>
                <span className="meta">musicbrainz · discogs{a.wd ? " · wikidata" : ""}</span></div>
              {/* "Formed in {city}" — dropped when the MB header line (type · area · years)
                 is present, since that's the preferred header and its area/years overlap
                 this line's inception/dissolved (Fuad 2026-07-12). */}
              {(wCity || wInc) && !(mb && mbHeadBits.length > 0) && (
                <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: 14 }}>
                  Formed{wCity ? <> in <b style={{ color: "var(--ink)" }}>{wCity}</b></> : null}
                  {wInc ? <>, <span className="r-mono">{wInc}{wDis ? `-${wDis}` : ""}</span></> : null}
                  {wDis ? <span style={{ color: "var(--ink-faint)" }}> · disbanded</span> : null}
                </div>
              )}
              {/* legacy flat member chip-row — only a FALLBACK now; when the MB roster below
                 exists it renders the same names (with tenure/instruments), so we drop this
                 duplicate and keep MB as the source of truth (Fuad 2026-07-12). */}
              {roster.length > 0 && mbMembers.length === 0 && (
                <div style={{ marginBottom: (a.connections && a.connections.length) ? 16 : 0 }}>
                  <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginBottom: 8 }}>Members</div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {roster.map(m => (
                      <span key={m} className="r-chip" style={{ fontSize: 11, display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {genderOf[m] ? <span style={{ width: 6, height: 6, borderRadius: 999, background: dot(genderOf[m]) }} /> : null}
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {a.connections && a.connections.length > 0 && (
                <div style={{ marginBottom: hasMb ? 18 : 0 }}>
                  <div className="r-mono" style={{ fontSize: 9, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase", marginBottom: 10 }}>Shares members with</div>
                  <div style={{ display: "grid", gap: 9 }}>
                    {a.connections.map((l, i) => (
                      <div key={l.person + i} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 13, color: "var(--ink-soft)", minWidth: 104 }}>{l.person}</span>
                        <span style={{ color: "var(--ink-faint)" }}>→</span>
                        {l.others.map(o => {
                          const oid = (R.idForName && R.idForName(o.name)) || o.artistId;
                          const openable = !!R.byId[oid] || !!(R.expById && R.expById[oid]); // kept OR explorable
                          return (
                            <span key={o.name} className="r-hovchip" data-open={openable} onClick={() => openable && go("artist", oid)}
                              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 9px", borderRadius: 999,
                                border: "1px solid var(--rule)", fontSize: 11.5, cursor: openable ? "pointer" : "default",
                                color: openable ? "var(--ink)" : "var(--ink-soft)" }}>
                              <span style={{ width: 8, height: 8, borderRadius: 2, background: `oklch(0.62 0.16 ${o.hue})` }} />{o.name}
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {hasMb && (
                <div style={{ borderTop: hasTreeData ? "1px solid var(--rule)" : "none", paddingTop: hasTreeData ? 14 : 0 }}>
                  {mbHeadBits.length > 0 && (
                    <div style={{ fontSize: 12, color: "var(--ink-soft)", marginBottom: mbAka.length ? 6 : 10 }}>
                      {mbHeadBits.map((b, i) => <React.Fragment key={i}>{i > 0 && <span style={{ color: "var(--ink-faint)" }}> · </span>}{b}</React.Fragment>)}
                    </div>
                  )}
                  {mbAka.length > 0 && (
                    <div style={{ fontSize: 12, color: "var(--ink-faint)", marginBottom: 10 }}>
                      also known as: <span style={{ color: "var(--ink-soft)" }}>{mbAka.slice(0, 4).join(", ")}</span>
                    </div>
                  )}
                  {mbMembers.length > 0 && <LineupRoster />}
                </div>
              )}
            </div>
            );
          })()}
          </div>

          {/* PILOT: the paper trail — label eras + studio hands from the MB B/C/D harvest */}
          {(() => {
            const x = mbxReady && window.ROTATION_MBX && window.ROTATION_MBX[a.id];
            if (!x || (!(x.labels || []).length && !(x.prod || []).length)) return null;
            const era = ([n, from, to, cnt]) => from ? `${n} ${from}${to !== from ? "–" + to : ""}` : n;
            return (
              <div className="r-card" style={{ padding: 18 }}>
                <div className="r-card-h" style={{ padding: 0, marginBottom: 10 }}>
                  <span className="lbl">The paper trail</span><span className="meta">via MusicBrainz</span></div>
                <div style={{ display: "grid", gap: 8, fontSize: 13 }}>
                  {(x.labels || []).length > 0 && (
                    <div><span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginRight: 8, letterSpacing: ".06em" }}>LABELS</span>
                      {x.labels.map(era).join(" · ")}</div>
                  )}
                  {(x.prod || []).length > 0 && (
                    <div><span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginRight: 8, letterSpacing: ".06em" }}>PRODUCED BY</span>
                      {x.prod.map(([n, c]) => c > 1 ? `${n} (${c})` : n).join(" · ")}
                      <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginLeft: 8 }}>across your top tracks</span></div>
                  )}
                  {(x.mix || []).length > 0 && (
                    <div><span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", marginRight: 8, letterSpacing: ".06em" }}>MIXED BY</span>
                      {x.mix.map(([n, c]) => c > 1 ? `${n} (${c})` : n).join(" · ")}</div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* on tour — upcoming Ticketmaster dates, above Seen live (Fuad 2026-07-06) */}
          <ArtistTourCard a={a} go={go} />

          {/* seen live — from Fuad's attended setlist.fm shows (ROTATION.GIGS) */}
          {a.seenLive && (
            <div className="r-card" style={{ padding: 18 }}>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 12 }}>
                <span className="lbl">Seen <b>live</b></span>
                <span className="meta" style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => go("gigs")}>gigs ↗</span></div>
              <div style={{ fontSize: 13, color: "var(--ink-soft)", marginBottom: a.seenLive.songs.length ? 12 : 0 }}>
                You've seen {a.name} <b style={{ color: "var(--ink)" }}>{a.seenLive.count === 1 ? "once" : a.seenLive.count + " times"}</b>
                {a.seenLive.first ? <> · <span className="r-mono">{a.seenLive.first.slice(0, 4) === a.seenLive.last.slice(0, 4) ? a.seenLive.first.slice(0, 4) : a.seenLive.first.slice(0, 4) + "–" + a.seenLive.last.slice(0, 4)}</span></> : null}.
                {a.seenLive.songs.length ? <> {a.seenLive.songs.length} songs performed{a.seenLive.songs.some(s => s.played) ? <> — <span style={{ color: "var(--accent)" }}>highlighted</span> ones you also play</> : null}:</> : null}
              </div>
              {a.seenLive.songs.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {a.seenLive.songs.map(s => (
                    // played songs are in the rotation, so they have a track page (id = artist~track);
                    // link those, leave the un-scrobbled ones as plain chips.
                    <span key={s.title} className={"r-chip" + (s.played ? " av-livesong" : "")} style={{ fontSize: 11,
                      color: s.played ? "var(--accent)" : "var(--ink-soft)",
                      borderColor: s.played ? "var(--accent-dim)" : "var(--rule)" }}
                      title={s.played ? "open this song →" : undefined}
                      onClick={s.played ? () => go("track", a.id + "~" + R.slug(s.title)) : undefined}>
                      {s.title}{s.times > 1 ? <span style={{ color: "var(--ink-faint)" }}> ×{s.times}</span> : null}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* live near you */}
          {hasConcertData && (
            <div className="r-card" style={{ padding: 18 }}>
              <div className="r-card-h" style={{ padding: 0, marginBottom: 14 }}>
                <span className="lbl">Upcoming <b>shows</b></span>
                <span className="meta" style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => go("live")}>all concerts ↗</span></div>
              {upcoming.length ? upcoming.map(g => <ConcertRow key={g.id} g={g} />) : (
                <div style={{ padding: "14px 16px", border: "1px dashed var(--rule-2)", borderRadius: 6,
                  fontSize: 13, color: "var(--ink-soft)" }}>
                  No upcoming {a.name} dates in the data right now.
                </div>
              )}
            </div>
          )}

          {/* on screen — films, series and games with this artist's music (R.SCREEN); last in the
              row, after the concerts (Fuad 2026-12-15) */}
          <ArtistScreenCard id={a.id} name={a.name} />
      </div>
      <style>{`
        .r-alert { font-family: var(--mono); font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase;
          background: var(--accent-bg); border: 0; color: var(--accent-ink); padding: 8px 12px; border-radius: 5px; cursor: pointer; white-space: nowrap; }
        @media (max-width: 860px){ .r-view > div[style*="340px"]{ grid-template-columns: 1fr !important; }
          .r-view div[style*="1fr 1fr"]{ grid-template-columns: 1fr !important; } }
        /* av-row3 = the kept-artist row (top tracks · flow · albums) — always three modules, so an
           explicit even 3-col template (no auto-fit wrap band). Children must shrink in-track. The
           m-stack rule collapses it to one column at <=860px. */
        .av-row3 > * { min-width: 0; }
        .av-more { background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 3px 9px;
          color: var(--ink-faint); cursor: pointer; font-family: var(--mono); font-size: 9px; letter-spacing: .1em; }
        .av-more:hover { color: var(--accent); border-color: var(--accent-dim); }
        /* full-lineup control = the portrait full-read toggle idiom (Fuad 2026-08-27 #7):
           underlined label + accent hover, and the roster PEEKS mask-faded on row hover.
           Browsers without :has() lose only the peek; click-to-open is unaffected. */
        .av-lineuprow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; cursor: pointer; }
        .av-lineup-toggle { font-size: 12px; color: var(--ink-soft); text-decoration: underline;
          text-underline-offset: 3px; text-decoration-color: var(--rule); text-decoration-thickness: 1px; }
        .av-lineuprow:hover .av-lineup-toggle { color: var(--accent); text-decoration-color: var(--accent-dim); }
        .av-lineupbody { max-height: 0; overflow: hidden; opacity: 0;
          -webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
          mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
          transition: max-height .22s cubic-bezier(.22,.68,.36,1), opacity .16s ease-out; }
        .av-lineupwrap:has(.av-lineuprow:hover) .av-lineupbody { max-height: 52px; opacity: .8; }
        .av-lineupwrap.open .av-lineupbody { max-height: 1400px; opacity: 1;
          -webkit-mask-image: none; mask-image: none; }
        /* bottom row: each card keeps its ~⅓ width and the pair sits centered; the m-stack
           class turns this into a 1-col grid on mobile (flex props are then inert) */
        .av-endrow > * { flex: 0 1 calc((100% - 2 * var(--gap)) / 3); min-width: 300px; }
        /* Sound DNA stays compact (radar-width) rather than stretching to a full third */
        .av-endrow > .av-dnacard { flex: 0 0 236px; min-width: 236px; }
        @media (max-width: 980px){ .av-endrow > .av-dnacard { flex: 1 1 100%; } }
        /* Sounds-like is width-MATCHED to the Albums card in the av-row3 band above it. Both bands
           are direct children of the same full-width page column, so each sees the same content
           width W (100% of the band). The Albums card is av-row3's 3rd grid column
           (template 0.85fr | 1.4fr | 0.9fr, two var(--gap) gaps), so its width is
           (W - 2·gap) · 0.9/3.15. We express the SAME formula here as a flex-basis, so the sim card
           tracks the Albums column width at every viewport — not just one pinned px. The family tree
           (the sole grower) absorbs the remaining endrow width. (Fuad 2026-08-16) */
        .av-endrow > .av-simcard { flex: 0 1 calc((100% - 2 * var(--gap)) * 0.9 / 3.15); min-width: 300px; }
        /* the tile grid — fixed 4 columns (minmax(0,1fr) so a long name can't force min-content
           growth and re-tabulate the row), capped to two rows tall then scrolls. At the matched
           width the inner room is (basis - 2·18 pad), so each tile = (inner - 3·10 gap)/4 ≈ 72px at a
           1280px content area (same square as the Albums covers grid) and grows with the viewport. */
        .av-simgrid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
        /* Two rows fully visible + a peek of row 3 to signal scroll. Row height at the ~72px tile =
           cover 72 + gap 8 + title(2 lines · 10px · 1.2 = 24) + plays(8.5px ≈ 12) ≈ 116px; two rows +
           the 10px row-gap = 242px, + ~28px peek of the next row ≈ 270px. Only capped where the card
           width is fixed — on stacked mobile the tiles grow, so a px cap would slice mid-row; there
           the page scrolls instead. */
        .av-simscroll { max-height: 270px; overflow-y: auto; }
        .av-simscroll > .av-simgrid { padding-right: 2px; }
        @media (max-width: 860px){ .av-simscroll { max-height: none; overflow-y: visible; } }
        /* Sounds-like HEADER — keep every control on ONE row even on "by sound" at the narrow
           (~354px) matched card width. No wrap; instead tighten the seg + tune paddings so the
           8·16·24 seg + tune + [last.fm|by sound] seg fit beside the label. Scoped to this card's
           header span so the site-wide r-seg-sm idiom is untouched. (Fuad 2026-08-16) */
        .av-simhead { flex-wrap: nowrap; }
        .av-simhead .r-seg { padding: 2px; }
        .av-simhead .r-seg-sm button { padding: 3px 4px; letter-spacing: .02em; }
        .av-simhead .av-tunebtn { padding: 3px 7px; }
        .av-simhead .av-tunebtn[data-on="true"] { border-color: var(--accent-dim); }
        /* a touch more room at the widest matched width (≥1440-ish) — the labels can breathe */
        @media (min-width: 1400px){ .av-simhead .r-seg-sm button { padding: 3px 7px; letter-spacing: .06em; } .av-simhead { gap: 8px; } }
        /* tune panel restack inside the narrow card: single column already set inline; center the
           radar block and let the slider block run full width. */
        .av-tunestack { justify-items: center; }
        .av-tunestack > * { width: 100%; min-width: 0; }
        /* family tree absorbs the width the sim card gave up */
        .av-endrow > .av-famcard { flex: 1 1 400px; }
        /* family tree grows wider still when a band's members have rotated through many other bands */
        .av-endrow > .av-famcard.wide { flex: 1.6 1 440px; }
        /* Desktop visual order: Sound DNA | Family tree | Sounds like. The cards render in DOM
           order (DNA, Sounds-like, family) so the mobile m-stack keeps that stack; above the
           m-stack breakpoint we reorder with flex order so Sounds-like sits on the RIGHT and
           the family tree (the only growing card) sits between the two pinned cards. Scoped to
           ≥861px so the ≤860 grid stack stays in DOM order untouched. (Fuad 2026-08-16) */
        @media (min-width: 861px){
          .av-endrow > .av-dnacard { order: 0; }
          .av-endrow > .av-famcard { order: 1; }
          .av-endrow > .av-simcard { order: 2; }
        }
        /* on-tour date rows */
        .av-tourrow { display: flex; align-items: baseline; gap: 10px; padding: 6px 4px; border-radius: 4px;
          text-decoration: none; color: var(--ink-soft); border-bottom: 1px solid var(--rule); }
        .av-tourrow:last-child { border-bottom: none; }
        .av-tourrow:hover { color: var(--accent); background: var(--bg-3); }
        .av-tourrow[data-dead="true"] { pointer-events: none; }
        .av-tourrow-d { font-size: 10.5px; color: var(--ink-faint); white-space: nowrap; flex: none; width: 92px; }
        .av-tourrow-w { flex: 1; min-width: 0; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .av-tourrow-out { flex: none; font-size: 10px; color: var(--ink-faint); }
        /* plays->peak->share->listeners row: the 38px figures don't fit four-up on a phone (the
           "listeners ww" label clipped off the edge), so shrink the figures + gap on narrow screens
           (Fuad 2026-07-18) */
        /* GENRES / SOURCE RAILS (Fuad 2026-09-13). These MUST sit at stylesheet scope, not inside
           the 620px block below: .av-tagrow lives there because the per-source scroller is a mobile
           treatment, and putting these beside it meant the fold only collapsed on a phone and the
           rows lost their flex and gap on every other width.
           One label style for all four rows so the converged line reads as a fourth source rather
           than a widget, and the row rule carries the display/gap/wrap the three rails used to get
           from an inline style — so all four separate their chips identically. flex-wrap stays
           WRAP here, which is the desktop behaviour the rails always had; the 620px block still
           overrides it to nowrap + scroll on phones. */
        .av-srcrow { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
        .av-srclbl {
          flex: none; background: transparent; border: 0; padding: 0; cursor: pointer;
          font-family: var(--mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase;
          color: var(--ink-faint); transition: color .15s;
        }
        .av-srclbl:hover, .av-srclbl:focus-visible { color: var(--accent); }
        /* 0fr -> 1fr animates to the content REAL height, which matters because the two halves
           differ from one row to three and a max-height guess would clip one or lag the other.
           visibility trails the collapse so a folded half leaves the tab order, but appears at once
           on open. */
        .av-genfold {
          display: grid; grid-template-rows: 0fr; opacity: 0; visibility: hidden;
          transition: grid-template-rows .3s cubic-bezier(.3,.8,.3,1), opacity .2s ease, visibility 0s linear .3s;
        }
        .av-genfold > div { overflow: hidden; min-height: 0; }
        .av-genfold[data-open="true"] {
          grid-template-rows: 1fr; opacity: 1; visibility: visible;
          transition: grid-template-rows .3s cubic-bezier(.3,.8,.3,1), opacity .25s ease .05s, visibility 0s;
        }
        @media (prefers-reduced-motion: reduce) {
          .av-genfold, .av-genfold[data-open="true"] { transition: none; }
        }
        @media (max-width: 620px){
          .av-hstats { gap: 14px !important; }
          .av-hstats .r-stat-n { font-size: 23px !important; }
          /* GENRE TAGS: one rail per SOURCE (Fuad 2026-08-21). last.fm, discogs and spotify each
             keep their own scroller rather than being merged into one row — the three vocabularies
             disagree with each other, which is the interesting part, and a combined rail would lose
             which service said what. A well-tagged artist carries a dozen last.fm tags on its own,
             so wrapping cost three or four lines per source before the page had started. Each
             source label is the first item in its own rail, so it is what you see at rest and only
             scrolls away once you move through that service's tags. */
          .av-tagrow {
            flex-wrap: nowrap !important; overflow-x: auto; overflow-y: hidden; min-width: 0;
            scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-bottom: 3px;
            -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
                    mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
          }
          .av-tagrow::-webkit-scrollbar { display: none; }
          .av-tagrow > * { flex: none; }
        }
        /* live-set song chips that you also have in rotation link to the track page */
        .av-livesong { cursor: pointer; text-decoration: none; }
        .av-livesong:hover { border-color: var(--accent) !important; color: var(--accent) !important; }
      `}</style>
    </div>
  );
}

Object.assign(window, { ArtistView, MiniArtistView, ArtistMeta, ConcertRow });
