// rotation-app.jsx — shell: header nav, routing, tweaks, popover layer

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accH": 330,
  "font": "grotesk",
  "chart": "expressive",
  "density": "regular",
  "layout": "wall"
}/*EDITMODE-END*/;

const ACCENTS = [
  { h: 330, name: "Magenta" },
  { h: 255, name: "Electric" },
  { h: 188, name: "Cyan" },
  { h: 140, name: "Acid" },
  { h: 28,  name: "Ember" },
];

const NAV_FULL = [
  // order set by Fuad 2026-07-13, Time moved between Stories and Gigs 2026-08-20 (Fuad).
  // relabelled 2026-08-06 (Fuad): Calendar → Time, Shelves → Records. The ROUTE ids stay
  // `calendar`/`shelves` — they're woven through hash-sync, deep links and lazy chunk names —
  // so the new names are display-only, with #time / #records aliased in LEGACY below.
  ["overview", "Overview"],
  ["explore", "Explore"],
  ["shelves", "Records"],
  ["stories", "Stories"],
  ["calendar", "Time"],
  ["gigs", "Gigs"],
  // 2026-09-22 (Fuad: "Bring it back into the navbar and hide Spotify please"): the tab is
  // LIKED again, un-doing A11's one-day swap — back to the 2026-08-13 arrangement, with
  // Spotify hidden as it had been since 2026-07-18. What A11 built stays: the #spotify ROUTE
  // is live (deep links land on SpotifyView and light this tab through NAV_SUB below), and
  // the pages' sub-nav pair is now the one door into it from the site.
  ["liked", "Liked"],
];
// Hide tabs with no data behind them — avoids a dead-end. "Live" needs upcoming-concert cities;
// "Gigs" needs the attended-shows dataset (setlist.fm → gigs.json → ROTATION.GIGS).
const NAV = NAV_FULL.filter(([k]) => {
  if (k === "gigs") return !!(window.ROTATION && window.ROTATION.GIGS);
  return true;
});
// legacy view names (old Charts/Clock/Sound/Eras tabs) now resolve into the unified Explore view;
// the Map page moved INTO Overview (2026-07-05) — #map deep links land there.
const LEGACY = { charts: "explore", clock: "explore", sound: "explore", eras: "explore", mood: "explore", journey: "overview", map: "overview",
  // display renames (2026-08-06) — the new nav names work as deep links too
  time: "calendar", records: "shelves" };
// Routes that are NOT tabs but belong UNDER one — the tab stays lit while you are down there.
// #artist rides Explore (long-standing); #spotify rides Liked (2026-09-22 — the A11 swap
// reversed, so the relationship flipped with it): a #spotify deep link keeps working and reads
// as stepping into the Liked section's second page, not as a dead tab.
const NAV_SUB = { explore: ["artist"], liked: ["spotify"] };
const navOn = (k, v) => v === k || (NAV_SUB[k] || []).indexOf(v) >= 0;

// URL state — a lightweight hash handle per view/artist (e.g. #artist/nine-inch-nails) so pages are
// deep-linkable and the browser back/forward works. No router lib, no separate pages.
function parseHash() {
  const h = (window.location.hash || "").replace(/^#\/?/, "");
  if (!h) return { view: "overview", id: null };
  const i = h.indexOf("/");
  const view = i < 0 ? h : h.slice(0, i);
  const id = i < 0 ? null : decodeURIComponent(h.slice(i + 1));
  return { view: LEGACY[view] || view, id: id || null };
}
// WHERE EACH PAGE WAS LEFT (2026-12-16). The browser restores scroll on Back by itself, but it does
// it once, at the moment of the navigation — before this app has rendered the page it is going
// back to, and long before a page that mounts in stages (Overview's map band) has its full height.
// Back from an artist page landed at the top two times in three. So: remember the offset when a
// page is left (keyed by its hash), and on Back keep asking for it until the document is tall
// enough to give it — or the reader scrolls, taps or types, in which case it is theirs.
const _scrollMemo = new Map();
try { if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual"; } catch (e) {}
const _restoreScroll = () => {
  const y = _scrollMemo.get(window.location.hash || "");
  if (y == null) return;
  let tries = 0, stop = false;
  const cancel = () => { stop = true; };
  window.addEventListener("wheel", cancel, { once: true, passive: true });
  window.addEventListener("touchstart", cancel, { once: true, passive: true });
  window.addEventListener("keydown", cancel, { once: true });
  const tick = () => {
    if (stop) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.min(y, Math.max(0, max)));
    if (max >= y - 2 || ++tries > 40) return;     // there, or 3 s have gone by
    setTimeout(tick, 80);
  };
  requestAnimationFrame(tick);
};
const routeHash = (v, id) => (v === "overview" && !id) ? "" : "#" + v + (id ? "/" + encodeURIComponent(id) : "");

function RotationApp() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [route, setRoute] = React.useState(parseHash);
  const [pop, setPop] = React.useState(null);
  const [city, setCity] = React.useState(() => {
    const cs = (window.ROTATION && window.ROTATION.CITIES) || [];
    return cs[0] || "";
  });
  const [searchOpen, setSearchOpen] = React.useState(false);
  const R = window.ROTATION;
  const live = useLiveNow();

  // Deferred data (Phase 0): music-core.js paints the Overview; the rest of the dataset
  // (EXPLORE universe, albums, audio DNA, per-artist clocks) is injected AFTER first paint
  // so cold loads are ~445 KB gz lighter. Every non-Overview view reads a deferred key, so
  // it's gated below until rest lands (in practice always loaded before the user navigates;
  // a direct deep-link to a secondary view on a cold load sees a brief loader).
  const [restReady, setRestReady] = React.useState(() => !!(window.ROTATION && window.ROTATION._restLoaded));
  React.useEffect(() => {
    if (!R || R._restLoaded) { setRestReady(true); return; }
    window.__rotRest = () => setRestReady(true);
    // epoch-locked: REST_V (rest content hash, stamped into core at build) versions the URL so
    // the SW can never serve a stale rest against a fresh core (index-join corruption class).
    // ensureShard (2026-09-22, audit B2) strips the query when deriving the element id, so the
    // version can never fork the guard; its settle is fail-open, which is exactly the old
    // onerror arm — mount the views either way, every deferred read is guarded.
    const off = window.ensureShard("music-rest.js" + (R && R.REST_V ? "?v=" + R.REST_V : ""), null, () => setRestReady(true));
    // safety net in case onload/callback never fire
    const tid = setTimeout(() => setRestReady(r => r || !!(window.ROTATION && window.ROTATION._restLoaded)), 8000);
    return () => { off(); clearTimeout(tid); };
  }, []);

  // Spotify ♥/engagement overlays — injected post-mount (they only decorate artist/track
  // rows, which read window.ROTATION_LIKED/ROTATION_ENGAGE opportunistically at render;
  // a heart appearing a beat late on a page beats 733 KB blocking first paint).
  React.useEffect(() => {
    // audit B2 2026-09-22: ensureShard owns the global guard, the element guard and the
    // optional-file onerror (an absent overlay just means no hearts), so the loop only pairs
    // each file with the global it defines. No callback — rows read these opportunistically.
    for (const [src, glob] of [["spotify-liked.js", "ROTATION_LIKED"], ["spotify-engagement.js", "ROTATION_ENGAGE"]]) {
      window.ensureShard(src, glob);
    }
  }, []);

  const go = React.useCallback((view, id) => {
    _scrollMemo.set(window.location.hash || "", window.scrollY);   // where this page is being left
    setPop(null);
    const v = LEGACY[view] || view;
    setRoute({ view: v, id: id || null });
    const target = routeHash(v, id);
    if ((window.location.hash || "") !== target) window.history.pushState(null, "", target || (location.pathname + location.search));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  // expose go to hidden lab pages that can't receive it as a prop via the render tree
  React.useEffect(() => { window.__lab2Go = go; }, [go]);

  // back/forward + manual hash edits → sync the in-memory route (pushState above doesn't fire these)
  React.useEffect(() => {
    const onPop = () => { setPop(null); setRoute(parseHash()); _restoreScroll(); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onPop);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener("hashchange", onPop); };
  }, []);

  // keep popover from sticking when scrolling
  React.useEffect(() => {
    const clr = () => setPop(null);
    window.addEventListener("scroll", clr, { passive: true });
    return () => window.removeEventListener("scroll", clr);
  }, []);

  // touch: tap anywhere dismisses an open popover (fires before the next
  // element's click, so tapping a new cell clears-then-reopens cleanly)
  React.useEffect(() => {
    if (!pop) return;
    const clr = () => setPop(null);
    window.addEventListener("pointerdown", clr, { passive: true });
    return () => window.removeEventListener("pointerdown", clr);
  }, [pop]);

  // "/" opens artist search (unless typing in a field)
  React.useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (e.key === "/" && tag !== "input" && tag !== "textarea") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const v = LEGACY[route.view] || route.view;
  return (
    <div className="r-app" data-density={t.density} data-font={t.font}
      style={{ "--acc-h": t.accH }}>
      <style dangerouslySetInnerHTML={{ __html: cssRotation }} />

      <header className="r-head">
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <span className="r-wordmark" onClick={() => go("overview")} style={{ cursor: "pointer" }}>Rotation<span className="dot">.</span></span>
          <span className="r-sub">last.fm / fuadex</span>
        </div>
        <nav className="r-nav">
          {NAV.map(([k, lbl]) => (
            <button key={k} data-on={navOn(k, v)} onClick={() => go(k)}>
              <span className="gl" />{lbl}
            </button>
          ))}
        </nav>
        <div className="right">
          <button className="r-search-btn" onClick={() => setSearchOpen(true)} title="Search artists ( / )">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
            </svg>
            <span>Search</span>
          </button>
          <div className="r-live">
            <span className="dot" />{" "}
            <b onClick={() => go("artist", live.artistId)} style={{ cursor: "pointer" }}>{live.artist}</b>
            {" — "}
            <span onClick={() => go("track", (window.ROTATION ? window.ROTATION.slug(live.artist) + "~" + window.ROTATION.slug(live.track) : ""))}
              style={{ cursor: "pointer", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              title={live.track + " — open this song's page"}>{live.track}</span>
            {live.nowplaying && <span className="r-np-tag">live</span>}
          </div>
        </div>
      </header>

      <Boundary resetKey={v + "/" + (route.id || "")}>
        {/* Overview paints on music-core alone. Every other view reads a deferred key, so it
            waits for music-rest — gated views mount FRESH once ready, so their useMemos run
            with populated data (no stale-empty caching). */}
        {v === "overview"
          ? <OverviewView t={t} go={go} restReady={restReady} seed={route.id} />
          : !restReady
            ? <div className="r-rest-wait r-mono">loading your library…</div>
            : (<React.Fragment>
                {v === "stories" && <StoriesView t={t} go={go} seed={route.id} />}
                {v === "explore" && <ExploreView t={t} go={go} setPop={setPop} seed={route.id} />}
                {v === "shelves" && <ShelvesView go={go} seed={route.id} />}
                {v === "calendar" && <CalendarView go={go} seed={route.id} />}
                {v === "gigs" && <GigsView go={go} seed={route.id} />}
                {v === "spotify" && <SpotifyView go={go} />}
                {v === "liked" && <LikedView go={go} />}
                {v === "lab" && <LabView />}
                {v === "lab2" && <Lab2View />}
                {v === "artist" && <ArtistView t={t} id={route.id} go={go} setPop={setPop} city={city} setCity={setCity} />}
                {v === "album" && <AlbumView id={route.id} go={go} />}
                {v === "track" && <TrackView id={route.id} go={go} />}
                {/* unknown hash → say so instead of a silent blank content area */}
                {!["stories", "explore", "shelves", "calendar", "gigs", "spotify", "liked", "lab", "lab2", "artist", "album", "track"].includes(v) && (
                  <div className="r-view" style={{ textAlign: "center", padding: "60px 20px" }}>
                    <div className="r-card" style={{ display: "inline-block", padding: "36px 44px", color: "var(--ink-soft)", fontFamily: "var(--serif)", fontSize: 15 }}>
                      Nothing lives at <span style={{ fontFamily: "var(--mono)", fontSize: 12 }}>#{v}</span>.
                      <div style={{ marginTop: 14 }}><button className="r-back" onClick={() => go("overview")}>← back to overview</button></div>
                    </div>
                  </div>
                )}
              </React.Fragment>)}
      </Boundary>

      {/* Site-switch leads, credit trails (Fuad 2026-08-20). .r-foot is already space-between, so
          the swap is purely DOM order — no alignment rules to chase. */}
      <footer className="r-foot">
        <nav className="site-switch r-foot-links">part of <a href="/">fuad.au</a> · <a href="/rotation/">Rotation</a> · <a href="/culture/">Culture</a> · <a href="/canvas/">Canvas</a></nav>
        <div>rotation — <a href="https://www.last.fm/user/fuadex" target="_blank" rel="noopener noreferrer">last.fm/fuadex</a> · <a href="https://fuad.design" target="_blank" rel="noopener noreferrer">fuad.design</a> / 2026</div>
      </footer>

      <Popover data={pop} />
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} go={go} />

      <TweaksPanel>
        <TweakSection label="Identity" />
        <div className="tw-accents">
          {ACCENTS.map(a => (
            <button key={a.h} title={a.name} onClick={() => setTweak("accH", a.h)}
              data-on={t.accH === a.h}
              style={{ background: `oklch(0.72 0.15 ${a.h})` }} />
          ))}
        </div>
        <TweakRadio label="Type" value={t.font}
          options={[{ value: "grotesk", label: "Grotesk" }, { value: "editorial", label: "Editorial" }]}
          onChange={(val) => setTweak("font", val)} />
        <TweakSection label="Data viz" />
        <TweakRadio label="Charts" value={t.chart}
          options={[{ value: "expressive", label: "Expressive" }, { value: "minimal", label: "Minimal" }]}
          onChange={(val) => setTweak("chart", val)} />
        <TweakRadio label="Top-chart layout" value={t.layout}
          options={[{ value: "wall", label: "Wall" }, { value: "bars", label: "Bars" }, { value: "bubbles", label: "Bubbles" }]}
          onChange={(val) => setTweak("layout", val)} />
        <TweakSection label="Density" />
        <TweakRadio label="Spacing" value={t.density}
          options={[{ value: "compact", label: "Compact" }, { value: "regular", label: "Regular" }, { value: "comfy", label: "Comfy" }]}
          onChange={(val) => setTweak("density", val)} />
      </TweaksPanel>

      <style>{`
        /* the right cluster SHRINKS instead of wrapping the nav tabs to a second row (Fuad
           2026-08-13): a long now-playing title truncates with an ellipsis (full name in the
           hover title); the search button never shrinks. */
        .r-head .right { display: flex; align-items: center; gap: 10px; flex: 1 1 0; min-width: 0; justify-content: flex-end; overflow: hidden; }
        .r-head .right .r-search-btn { flex: 0 0 auto; }
        .r-head .r-live { min-width: 0; overflow: hidden; }
        .r-head .r-live b { white-space: nowrap; }
        .r-search-btn { display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px;
          background: transparent; border: 1px solid var(--rule); border-radius: 999px;
          color: var(--ink-dim); font-family: var(--mono); font-size: 10px; letter-spacing: .14em;
          text-transform: uppercase; cursor: pointer; transition: color .15s, border-color .15s; }
        .r-search-btn:hover { color: var(--ink); border-color: var(--ink-faint); }
        @media (max-width: 760px) {
          .r-search-btn span { display: none; }
          .r-search-btn { gap: 0; padding: 7px; }
        }
        .r-np-tag { font-family: var(--mono); font-size: 8px; letter-spacing: .14em; text-transform: uppercase;
          color: #0c0a08; background: var(--accent); border-radius: 3px; padding: 1px 4px; margin-left: 7px; vertical-align: 1px; }
        .r-foot { display: flex; justify-content: space-between; gap: 20px; flex-wrap: wrap;
          padding: 24px var(--pad); border-top: 1px solid var(--rule); font-family: var(--mono);
          font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        .r-foot a { color: var(--accent); text-decoration: none; }
        .r-foot a:hover { color: var(--ink); }
        .tw-accents { display: flex; gap: 8px; padding: 4px 0 10px; }
        .tw-accents button { width: 30px; height: 30px; border-radius: 8px; border: 2px solid transparent;
          cursor: pointer; transition: transform .15s, border-color .15s; }
        .tw-accents button:hover { transform: scale(1.1); }
        .tw-accents button[data-on="true"] { border-color: var(--ink); }
        .r-rest-wait { min-height: 60vh; display: flex; align-items: center; justify-content: center;
          color: var(--ink-faint); font-size: 11px; letter-spacing: .16em; text-transform: uppercase;
          animation: bootpulse 1.6s ease-in-out infinite; }
      `}</style>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<RotationApp />);
