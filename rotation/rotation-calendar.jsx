// rotation-calendar.jsx — the listening calendar. Tier 1: a contributions-style heatmap of daily
// plays (calendar.js). Tier 2: click a Day/Week/Month to load period summaries (calendar-detail.js,
// only fetched on first drill) and show a bottom overview — top artists/albums/songs + Sound DNA.
// Also hosts the Rhythm clock (moved from Explore 2026-07-05).

// ClockCard — VERTICAL hour-of-day histogram (00→23 as rows), all-time or a single year.
// Lives to the RIGHT of the calendar as a sticky rail. Clicking an hour selects it (future:
// filters the heatmap once per-day-hour data exists — see ROADMAP).
function ClockCard({ R, selHours, setSelHours, customRange }) {
  const days = R.CLOCK.days;
  const grid = R.CLOCK.grid;
  // Range-awareness: when a customRange is active, lazy-load day-hours.js and build the hour
  // histogram over ONLY the range's days; otherwise fall back to the all-time clock grid.
  const [dayHours, setDayHours] = React.useState(window.ROTATION_DAY_HOURS || null);
  React.useEffect(() => {
    if (!customRange) return;   // unchanged: only a custom range wants the file
    // audit B2 2026-09-22: ensureShard subscribes to the shared tag instead of polling it every
    // 80 ms, and settles on a 404 — dayHours stays null, rangeActive stays false and the clock
    // falls back to the all-time grid, which is the degrade the old onerror already chose.
    return window.ensureShard("day-hours.js", "ROTATION_DAY_HOURS", () => setDayHours(window.ROTATION_DAY_HOURS || null));
  }, [customRange]);

  const rangeActive = !!(customRange && dayHours);
  // Histogram over range days (decode day-hours rows for every offset inside [start,end]).
  const rangeHours = React.useMemo(() => {
    if (!rangeActive) return null;
    const startMs = new Date(dayHours.start + "T00:00:00Z").getTime();
    const i0 = Math.round((customRange[0] - startMs) / 86400e3);
    const i1 = Math.round((customRange[1] - startMs) / 86400e3);
    const tot = new Array(24).fill(0);
    for (let i = i0; i <= i1; i++) {
      const row = dayHours.rows[i.toString(36)];
      if (!row) continue;
      for (const p of row.split(";")) { if (!p) continue; const [hs, cs] = p.split(":"); tot[parseInt(hs, 36)] += parseInt(cs, 36); }
    }
    return tot;
  }, [rangeActive, dayHours, customRange]);

  const rangeLabel = React.useMemo(() => {
    if (!customRange) return "";
    const M = window.MON;
    const fD = (ms) => { const dt = new Date(ms); return dt.getUTCDate() + " " + M[dt.getUTCMonth()] + " " + String(dt.getUTCFullYear()).slice(2); };
    return fD(customRange[0]) + " → " + fD(customRange[1]);
  }, [customRange]);

  const hourTot = React.useMemo(() =>
    rangeHours || Array.from({ length: 24 }, (_, h) => days.reduce((s, _, di) => s + grid[di][h], 0)), [R, rangeHours]);
  const max = Math.max(1, ...hourTot);
  const total = hourTot.reduce((a, b) => a + b, 0) || 1;
  const peakHour = hourTot.indexOf(Math.max(...hourTot));
  const nightShare = hourTot.slice(0, 5).reduce((a, b) => a + b, 0) / total * 100;
  const hr = (h) => (h % 12 === 0 ? 12 : h % 12) + (h < 12 ? "am" : "pm");
  const selShare = selHours.size ? Array.from(selHours).reduce((s, h) => s + hourTot[h], 0) / total * 100 : 0;
  const toggle = (h) => { const n = new Set(selHours); n.has(h) ? n.delete(h) : n.add(h); setSelHours(n); };
  return (
    <div className="r-card cal-clock" style={{ padding: "14px 14px 12px" }}>
      <div className="r-card-h" style={{ padding: 0, marginBottom: 4, display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 6 }}>
        <span className="lbl" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><b>Rhythm</b>{rangeActive && <span style={{ color: "var(--ink-faint)", fontWeight: 400 }}> · {rangeLabel}</span>}</span>
        {selHours.size > 0 && <button onClick={() => setSelHours(new Set())} className="r-mono" style={{ background: "none", border: "none", color: "var(--ink-faint)", cursor: "pointer", fontSize: 9, flexShrink: 0 }}>clear ✕</button>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--ink-soft)", marginBottom: 10 }}>
        {selHours.size > 0
          ? <>Selected <b style={{ color: "var(--ink)" }}>{selHours.size}h</b> · <b style={{ color: "var(--accent)" }}>{selShare.toFixed(0)}%</b> of plays</>
          : <>Peak <b style={{ color: "var(--ink)" }}>{hr(peakHour)}</b> · <b style={{ color: "var(--accent)" }}>{nightShare.toFixed(0)}%</b> pre-5AM · <span style={{ color: "var(--ink-faint)" }}>tap hours to select</span></>}
      </div>
      <div style={{ display: "grid", gap: 2 }}>
        {hourTot.map((v, h) => {
          const on = selHours.has(h);
          return (
            <div key={h} onClick={() => toggle(h)} title={`${hr(h)} · ${fmt(v)} plays`}
              style={{ display: "grid", gridTemplateColumns: "30px 1fr 30px", gap: 6, alignItems: "center", cursor: "pointer", opacity: selHours.size && !on ? 0.4 : 1 }}>
              <span className="r-mono" style={{ fontSize: 8.5, color: on || h === peakHour ? "var(--accent)" : "var(--ink-faint)", textAlign: "right" }}>{hr(h)}</span>
              <div style={{ height: 8, background: "var(--bg-3)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{ height: "100%", width: (v / max * 100) + "%", background: on || h === peakHour ? "var(--accent)" : `oklch(0.5 0.1 var(--acc-h))`, outline: on ? "1px solid var(--accent)" : "none" }} />
              </div>
              <span className="r-mono" style={{ fontSize: 8, color: "var(--ink-faint)" }}>{fmtK(v)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Panel size clamps (desktop mode only — mobile is the CSS bottom-sheet, untouched).
const PANEL_MIN_W = 320, PANEL_MIN_H = 280;
const panelMaxW = () => Math.round(window.innerWidth * 0.92);
const panelMaxH = () => Math.round(window.innerHeight * 0.85);
// Clamp a stored {x,y,w,h} so the panel stays usable: size within [min, viewport-max], and at
// least the title bar reachable (x ≤ innerWidth−120, y ≤ innerHeight−60, both ≥ 0). Returns a
// normalised object (w/h may be undefined if never resized — CSS default width then applies).
function clampPanelBox(s) {
  if (!s || typeof s.x !== "number" || typeof s.y !== "number") return null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const out = { x: s.x, y: s.y };
  if (typeof s.w === "number") out.w = Math.max(PANEL_MIN_W, Math.min(panelMaxW(), s.w));
  if (typeof s.h === "number") out.h = Math.max(PANEL_MIN_H, Math.min(panelMaxH(), s.h));
  out.x = Math.max(0, Math.min(vw - 120, out.x));
  out.y = Math.max(0, Math.min(vh - 60, out.y));
  return out;
}

// Draggable, repositionable, resizable floating panel; remembers {x,y,w,h} in localStorage.
// On mobile (≤760px) it becomes a bottom sheet that opens in a COLLAPSED "peek" state: a slim
// ~44px pill docked above the barcode scrubber. Tapping the pill expands to the full sheet;
// the drag bar's ▼ button collapses back to peek; ✕ closes fully.
function DraggablePanel({ storageKey, title, onClose, children }) {
  const ref = React.useRef(null);
  const boxRef = React.useRef(null);
  // Initialise from storage, clamped against the CURRENT viewport in the useState initializer so
  // an off-screen 4K position never paints (refinement #4 — runs before first paint).
  const [box, setBox] = React.useState(() => {
    try { const c = clampPanelBox(JSON.parse(localStorage.getItem(storageKey) || "null")); if (c) { boxRef.current = c; return c; } } catch (e) {}
    return null;
  });
  const persist = () => { try { localStorage.setItem(storageKey, JSON.stringify(boxRef.current)); } catch (e) {} };

  // On window resize, re-clamp position AND size so a shrunk viewport can't strand the panel.
  React.useEffect(() => {
    const onResize = () => {
      if (!boxRef.current) return;
      const c = clampPanelBox(boxRef.current);
      boxRef.current = c; setBox(c); persist();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Bar drag = reposition (Pointer Events → mouse + pen; touch on mobile keeps the sheet path). ──
  const startDrag = (e) => {
    if (e.button != null && e.button !== 0) return;
    // On mobile the bar RESIZES the sheet (onBarTouchStart) — don't hijack touch here.
    if (e.pointerType === "touch" && window.innerWidth <= 760) return;
    const r = ref.current.getBoundingClientRect();
    const off = { x: e.clientX - r.left, y: e.clientY - r.top };
    const move = (ev) => {
      const cur = boxRef.current || {};
      const c = clampPanelBox({ ...cur, x: ev.clientX - off.x, y: ev.clientY - off.y });
      boxRef.current = c; setBox(c);
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      persist();
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    e.preventDefault();
  };

  // ── Resize (desktop only): corner grip + right/bottom edges. Pointer Events + capture = mouse
  //    AND touch/pen on desktop-width viewports. dir picks which dimensions grow. ──
  const startResize = (dir) => (e) => {
    if (e.button != null && e.button !== 0) return;
    if (window.innerWidth <= 760) return;   // mobile sheet owns sizing
    e.preventDefault(); e.stopPropagation();
    const r = ref.current.getBoundingClientRect();
    const start = { mx: e.clientX, my: e.clientY, w: r.width, h: r.height, x: r.left, y: r.top };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
    const target = e.currentTarget;
    const move = (ev) => {
      const cur = boxRef.current || { x: start.x, y: start.y };
      let w = cur.w, h = cur.h;
      if (dir.indexOf("e") >= 0) w = Math.max(PANEL_MIN_W, Math.min(panelMaxW(), start.w + (ev.clientX - start.mx)));
      if (dir.indexOf("s") >= 0) h = Math.max(PANEL_MIN_H, Math.min(panelMaxH(), start.h + (ev.clientY - start.my)));
      const c = clampPanelBox({ x: cur.x != null ? cur.x : start.x, y: cur.y != null ? cur.y : start.y, w, h });
      boxRef.current = c; setBox(c);
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      try { target.releasePointerCapture(ev.pointerId); } catch (err) {}
      persist();
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  // Mobile peek state — collapses the sheet to a slim pill above the scrubber.
  // Opens in peek by default (non-intrusive); tapping expands; ▼ collapses back; ✕ closes fully.
  // State resets per selection (component remounts when panelOpen toggles via the key prop on the
  // parent, so no persistent storage needed here — just React state).
  const [sheetPeek, setSheetPeek] = React.useState(true);
  const [sheetH, setSheetH] = React.useState(40);

  // ── Dynamic scrubber anchor (bug #2/#3) ──────────────────────────────────────────────────
  // The bottom scrubber (.bc-scrubber) is position:fixed but its bottom offset is JS-driven: 0
  // while scrolling, rising above the footer at page end. Its rendered height also varies with
  // the safe-area inset and — on Firefox Android — with URL-bar collapse (which changes
  // innerHeight and bumps the strip). A hard-coded `bottom: 92px` therefore drifts off the strip.
  // Mirror the scrubber's own docking listener: on every scroll/resize (rAF-throttled, plus the
  // visualViewport events that fire on URL-bar collapse) read the scrubber's LIVE top edge and
  // expose it as `--scrub-top` (distance from the viewport bottom to the scrubber's top). The CSS
  // sheet rules pin the panel's bottom to that value so the panel bottom sits EXACTLY on the
  // scrubber's top edge — in peek, at page bottom, and through URL-bar collapse.
  const [scrubTop, setScrubTop] = React.useState(92);
  React.useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const sc = document.querySelector(".bc-scrubber");
      if (!sc) return;
      const r = sc.getBoundingClientRect();
      // gap from the viewport bottom up to the scrubber's top edge.
      const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
      const gap = Math.max(0, Math.round(vh - r.top));
      setScrubTop(gap);
    };
    const onChange = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", onChange, { passive: true });
    window.addEventListener("resize", onChange);
    const vv = window.visualViewport;
    if (vv) { vv.addEventListener("resize", onChange); vv.addEventListener("scroll", onChange); }
    return () => {
      window.removeEventListener("scroll", onChange);
      window.removeEventListener("resize", onChange);
      if (vv) { vv.removeEventListener("resize", onChange); vv.removeEventListener("scroll", onChange); }
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Finger-resize the EXPANDED sheet by dragging the bar. (In peek the overlay button owns the
  // tap — see the expand handler below — so this only runs when already expanded.)
  const onBarTouchStart = () => {
    if (sheetPeek) return;
    const move = (ev) => {
      const t = ev.touches[0]; if (!t) return;
      setSheetH(Math.round(Math.max(24, Math.min(90, (window.innerHeight - t.clientY) / window.innerHeight * 100))));
    };
    const end = () => { window.removeEventListener("touchmove", move); window.removeEventListener("touchend", end); };
    window.addEventListener("touchmove", move, { passive: true }); window.addEventListener("touchend", end);
  };

  // ── Peek → expand: ONE tap target (bug #1) ───────────────────────────────────────────────
  // Firefox Android fired a synthetic click that fell through the pill onto the first artist row
  // that appeared once the sheet expanded (ghost/tap-through). Fix: a full-size overlay button is
  // the ONLY thing that receives the peek tap. It expands on pointerup and preventDefault()s so no
  // synthetic click is generated and nothing underneath (page rows or the just-revealed body) is
  // hit. stopPropagation keeps it off the bar's own handlers.
  // Expanding also UNMOUNTS this overlay (it's rendered only while peeked), so the synthetic click
  // the same tap emits a beat later lands on the just-revealed first artist row → it navigated
  // away instead of expanding, and only a long-press (which fires no synthetic click) "worked".
  // Swallow that one trailing click at the document level (capture phase) so the expand tap can
  // never also trigger a row (Fuad 2026-07-16).
  const onPeekExpand = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const swallow = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
    document.addEventListener("click", swallow, { capture: true, once: true });
    // if no synthetic click arrives (e.g. mouse/pen), don't leave the one-shot armed for a later real click
    setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 500);
    setSheetPeek(false);
  };

  // Explicit w/h only apply on desktop (CSS `!important` sheet rules win on mobile ≤760px).
  const style = {
    ...(box ? { left: box.x, top: box.y, right: "auto", bottom: "auto" } : {}),
    ...(box && box.w ? { width: box.w } : {}),
    ...(box && box.h ? { height: box.h, maxHeight: box.h } : {}),
    "--sheet-h": sheetH + "vh",
    "--scrub-top": scrubTop + "px"
  };
  return (
    <div ref={ref} className="cal-float" data-peek={sheetPeek ? "true" : "false"} style={style}>
      <div className="cal-float-bar" onPointerDown={startDrag} onTouchStart={onBarTouchStart}>
        <span className="cal-float-grip">⠿</span>
        <span className="cal-float-title">{title}</span>
        {/* On mobile expanded: ▼ collapses back to peek; on peek: ▲ hint; desktop: neither shown */}
        <button className="cal-float-peek-btn" title="collapse to pill"
          onClick={(e) => { e.stopPropagation(); setSheetPeek(p => !p); }}>
          {sheetPeek ? "▲" : "▼"}
        </button>
        <button className="cal-float-x" onClick={onClose} title="close">✕</button>
      </div>
      {/* Peek-only expand target (bug #1): a full-size transparent button over the pill. It's the
          sole tap target in peek — pointer-events on the bar content are disabled via CSS so the
          tap can't reach the title/rows. Expands on pointerup + preventDefault (no ghost click). */}
      {sheetPeek && (
        <button className="cal-float-peek-hit" aria-label="expand overview"
          onPointerUp={onPeekExpand} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} />
      )}
      <div className="cal-float-body">{children}</div>
      {/* Desktop resize affordances — hidden on mobile via CSS. Edges are 6px invisible strips;
          the corner is a 24×24 target. All use Pointer Events (mouse + touch/pen). */}
      <div className="cal-float-rz cal-float-rz-e" onPointerDown={startResize("e")} />
      <div className="cal-float-rz cal-float-rz-s" onPointerDown={startResize("s")} />
      <div className="cal-float-rz cal-float-rz-se" onPointerDown={startResize("se")} title="resize">
        <svg viewBox="0 0 10 10" width="10" height="10"><path d="M9 1 L1 9 M9 5 L5 9" stroke="currentColor" strokeWidth="1" fill="none" /></svg>
      </div>
    </div>
  );
}

function sumHours(h, hrs) { if (!h) return 0; let s = 0; for (const x of hrs) s += h[x] || 0; return s; }

// mergeBreakdowns — fold a list of period-like sub-breakdowns into ONE ranked pseudo-period.
// No longer calendar-private: the Overview map unions day records the same way (2026-08-20), so it
// is exported onto window at the foot of this file.
// Each entry is { t, a, al, s, d } (t=plays, a/al/s = ranked id-rows [..ids, plays], d=6-slot DNA).
// Ranked lists are id-joined + play-summed; d is weight-averaged by each entry's t. Used by both
// mergeHours (month × selected-hours) and the calendar range overview (day entries across a range).
function mergeBreakdowns(entries) {
  const merge = (key) => {
    const m = new Map();
    for (const e of entries) { const rows = e && e[key]; if (!rows) continue;
      for (const row of rows) { const id = row.slice(0, -1).join("|"); const plays = row[row.length - 1];
        const cur = m.get(id); if (cur) cur[cur.length - 1] += plays; else m.set(id, row.slice()); } }
    return [...m.values()].sort((a, b) => b[b.length - 1] - a[a.length - 1]);
  };
  let t = 0; const dsum = [0, 0, 0, 0, 0, 0]; let tw = 0;
  for (const e of entries) { if (!e) continue; t += e.t;
    for (let i = 0; i < 6; i++) dsum[i] += (e.d ? e.d[i] : 0) * e.t; tw += e.t; }
  return { t, a: merge("a"), al: merge("al"), s: merge("s"), d: dsum.map(x => Math.round(x / (tw || 1) * 100) / 100) };
}
// merge the selected hours' month sub-breakdowns into one ranked set (Tier 2)
function mergeHours(period, hrs) {
  const subs = hrs.map(hr => period.h[hr]).filter(Boolean);
  return { ...mergeBreakdowns(subs), n: period.n };
}

// ─────────────────────────────────────────────────────────────────
//  BARCODE SCRUBBER — full-bleed sticky-bottom strip on the calendar page.
//  Every active listening day as a hairline across all years. The pane IS the
//  time control: Day/Week/Month granularity, two Premiere-style range handles
//  that clip a custom [start,end] day range (shared with the heatmap's selRange
//  contract), a year-segment click that selects the whole year, and a toggle
//  between the barcode view and a compact Horizon chart. All views share ONE
//  overlay layer (handles + veils), so drag/year-select behave identically.
// ─────────────────────────────────────────────────────────────────

// Horizon banding — adapted from rotation-lab.jsx HorizonInner to the slim strip.
const CAL_HORIZON_BANDS = 5;
const CAL_HORIZON_COLORS = [
  "oklch(0.28 0.08 260)",
  "oklch(0.38 0.12 280)",
  "oklch(0.48 0.15 300)",
  "oklch(0.60 0.18 320)",
  "oklch(0.74 0.18 340)",
];

const DAY_MS = 86400e3;

function BarcodeScrubber({ years, selYear, onYear, gran, setGran, setSel, customRange, setCustomRange, onRangeCommit, tint }) {
  const [days, setDays] = React.useState(window.ROTATION_DAYS || null);
  const [view, setView] = React.useState(() => {
    // horizon is the DEFAULT (Fuad 2026-07-12: better perf); barcode only if explicitly chosen
    try { return localStorage.getItem("rot-cal-strip-view") === "barcode" ? "barcode" : "horizon"; } catch (e) { return "horizon"; }
  });
  const [hoverDay, setHoverDay] = React.useState(null);   // day offset under cursor (context readout)
  const stripRef = React.useRef(null);   // the interactive strip element (for px↔day mapping)
  const scrubRef = React.useRef(null);   // the fixed .bc-scrubber wrapper — docked above the footer

  // Dock the fixed bar above the app footer. `.r-app` has overflow-x:hidden, which defeats
  // position:sticky in real browsers, so we go fixed + compute the bottom offset from the footer
  // each scroll/resize (rAF-throttled). While scrolling: pinned to the viewport bottom (off=0).
  // At page end: rides up so its bottom sits exactly on the footer's top edge.
  React.useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const el = scrubRef.current; if (!el) return;
      const ft = document.querySelector(".r-foot");
      const off = ft ? Math.max(0, window.innerHeight - ft.getBoundingClientRect().top) : 0;
      el.style.bottom = off + "px";
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();  // run once on mount (and again below when data loads)
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  // Re-dock once the history data loads (the strip height / footer position can shift).
  React.useEffect(() => {
    const el = scrubRef.current; if (!el) return;
    const ft = document.querySelector(".r-foot");
    const off = ft ? Math.max(0, window.innerHeight - ft.getBoundingClientRect().top) : 0;
    el.style.bottom = off + "px";
  }, [days]);

  // audit B2 2026-09-22: the "reuse the lab's tag id" convention is now structural — ensureShard
  // derives the id from day-series.js itself, so the lab, the Overview and this strip share one
  // tag without agreeing on a spelling, and the poll fallback is gone with it.
  React.useEffect(() => window.ensureShard("day-series.js", "ROTATION_DAYS", () => setDays(window.ROTATION_DAYS || null)), []);

  const setViewPersist = (v) => { setView(v); try { localStorage.setItem("rot-cal-strip-view", v); } catch (e) {} };

  const STRIP_H = 40;   // interactive strip height (px, viewBox units and CSS px)

  // Lab-matched color tiers (mirrors BarcodeStrip in rotation-lab.jsx exactly).
  const COL_PEAK   = "oklch(0.80 0.18 340)";  // top 5%
  const COL_HEAVY  = "oklch(0.62 0.15 320)";  // top 20%
  const COL_ACTIVE = "oklch(0.44 0.10 300)";  // active

  // Day-index → viewBox-x mapping (viewBox width = 1000). msStart = UTC ms of counts[0].
  const meta = React.useMemo(() => {
    if (!days) return null;
    const n = days.counts.length;
    const msStart = new Date(days.start + "T00:00:00Z").getTime();
    return { n, msStart, msEnd: msStart + (n - 1) * DAY_MS };
  }, [days]);

  // THE STRIP FOLLOWS THE LENS (2026-12-16). \`tint\` is the heatmap's own per-cell fills
  // ({ year: [fill per day] }, null in the default lens) — already computed and memoised for the
  // grid, so the strip adds no data and no new arithmetic: one pass maps its ~6,000 day indexes
  // onto those fills, and the two mark layers below rebuild once per lens or selection change.
  // Nothing here runs on hover: the layers are memoised on (days, tintAt), and tintAt only changes
  // when the fills do. Fuad had set this aside as "super heavy"; measured, a lens switch repaints
  // grid and strip together in well under a frame budget's worth of script (see lens.js).
  // In the default lens tint is null and both layers are exactly what they were.
  const TINT_DIM = "oklch(0.30 0.02 285)";   // a day the lens has nothing to say about: present, unlit
  const tintAt = React.useMemo(() => {
    if (!days || !tint) return null;
    const n = days.counts.length, t0 = new Date(days.start + "T00:00:00Z").getTime(), out = new Array(n);
    let y = -1, jan1 = 0, row = null;
    for (let i = 0; i < n; i++) {
      const ms = t0 + i * DAY_MS, yy = new Date(ms).getUTCFullYear();
      if (yy !== y) { y = yy; jan1 = Date.UTC(y, 0, 1); row = tint[y] || null; }
      out[i] = row ? (row[Math.round((ms - jan1) / DAY_MS)] || null) : null;
    }
    return out;
  }, [days, tint]);

  // Memoize the static hairlines — they change only with the lens.
  const hairlines = React.useMemo(() => {
    if (!days) return null;
    const counts = days.counts;
    const n = counts.length;
    const sorted = counts.slice().sort((a, b) => a - b);
    const p80 = sorted[Math.floor(sorted.length * 0.8)] || 1;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
    const lines = [];
    for (let i = 0; i < n; i++) {
      const v = counts[i];
      if (!v) continue;
      const x = (i / (n - 1)) * 1000;  // viewBox width = 1000
      const lit = tintAt ? tintAt[i] : null;
      const col = tintAt ? (lit || TINT_DIM) : (v >= p95 ? COL_PEAK : v >= p80 ? COL_HEAVY : COL_ACTIVE);
      lines.push(
        <line key={i} x1={x.toFixed(2)} x2={x.toFixed(2)}
          y1="0" y2={STRIP_H}
          /* strokeOpacity, NOT opacity (2026-12-16). Element opacity makes the browser treat each
             of these ~5,800 lines as its own transparency group: profiled, the barcode view spent
             six times the horizon view's time layerizing and four times rasterising, on every
             hover and scroll. Stroke opacity blends the same way for a single stroke and costs
             nothing of the kind. */
          stroke={col} strokeWidth="0.8" strokeOpacity={tintAt ? (lit ? "0.95" : "0.5") : "0.8"}
          shapeRendering="crispEdges" />
      );
    }
    return lines;
  }, [days, tintAt]);

  // Horizon bars — memoized; adapted from HorizonInner banding, filling STRIP_H.
  const horizonBars = React.useMemo(() => {
    if (!days) return null;
    const counts = days.counts;
    const n = counts.length;
    const max = Math.max(1, ...counts);
    const dx = 1000 / n;
    const bars = [];
    for (let i = 0; i < n; i++) {
      const v = counts[i];
      if (!v) continue;
      const norm = v / max;
      if (tintAt) {
        // under a lens the colour belongs to the lens, so the horizon's folded bands (where colour
        // IS the height) would lie: one plain bar per day, height by volume on a square-root scale
        const barH = Math.max(2, Math.sqrt(norm) * STRIP_H);
        bars.push(
          <rect key={i} x={(i * dx).toFixed(2)} y={(STRIP_H - barH).toFixed(2)}
            width={Math.max(0.8, dx).toFixed(2)} height={barH.toFixed(2)}
            fill={tintAt[i] || TINT_DIM} fillOpacity={tintAt[i] ? "1" : "0.55"} shapeRendering="crispEdges" />
        );
        continue;
      }
      for (let b = CAL_HORIZON_BANDS - 1; b >= 0; b--) {
        const lo = b / CAL_HORIZON_BANDS;
        if (norm > lo) {
          const barH = Math.min(1, (norm - lo) / (1 / CAL_HORIZON_BANDS)) * STRIP_H;
          bars.push(
            <rect key={i} x={(i * dx).toFixed(2)} y={(STRIP_H - barH).toFixed(2)}
              width={Math.max(0.8, dx).toFixed(2)} height={barH.toFixed(2)}
              fill={CAL_HORIZON_COLORS[b]} shapeRendering="crispEdges" />
          );
          break;
        }
      }
    }
    return bars;
  }, [days, tintAt]);

  // Year segments in viewBox-x space AND as fractional widths for the HTML label row.
  const yearSegs = React.useMemo(() => {
    if (!days || !years || !years.length || !meta) return [];
    const { n, msStart } = meta;
    return years.map(y => {
      const yStart = Date.UTC(y, 0, 1);
      const yEnd   = Date.UTC(y + 1, 0, 1);
      const i0 = Math.max(0, Math.round((yStart - msStart) / DAY_MS));
      const i1 = Math.min(n - 1, Math.round((yEnd   - msStart) / DAY_MS) - 1);
      const x0 = (i0 / (n - 1)) * 1000;
      const x1 = (i1 / (n - 1)) * 1000;
      return { y, x0, x1, yStart, yEnd: yEnd - DAY_MS };  // yEnd inclusive-last-day
    }).filter(s => s.x1 >= s.x0);
  }, [days, years, meta]);

  // ── px ↔ ms mapping for drag. Reads the live strip width each drag start. ──
  const clampMs = (ms) => Math.max(meta.msStart, Math.min(meta.msEnd, ms));
  const dayAlign = (ms) => clampMs(Math.round((ms - meta.msStart) / DAY_MS) * DAY_MS + meta.msStart);
  const msFromClientX = (clientX) => {
    const r = stripRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    return dayAlign(meta.msStart + frac * (meta.msEnd - meta.msStart));
  };
  // ms → viewBox-x (0–1000)
  const xOfMs = (ms) => ((ms - meta.msStart) / (meta.msEnd - meta.msStart)) * 1000;

  // ── Pointer-based dragging (unified mouse + touch via Pointer Events + capture). ──
  // Two drag modes share one move/end path:
  //   • edge drag  — grabbing a handle: the OTHER edge is the fixed anchor.
  //   • fresh drag — pressing empty strip with no range: the press point is the anchor,
  //     and the pointer defines the moving edge (clip a range out of nothing).
  //   • move drag  — grabbing the region BETWEEN the handles: translate the whole [start,end]
  //     window along the axis preserving its width, clamped at both ends (refinement #6).
  const dragRef = React.useRef(null);   // edge/fresh: { anchor: ms } · move: { move:true, grabMs, width }
  const onDragMove = (e) => {
    const d = dragRef.current; if (!d) return;
    if (d.move) {
      // Translate: keep the grabbed offset under the pointer, clamp so the whole window fits.
      const raw = msFromClientX(e.clientX) - d.grabMs;      // desired new start (day-aligned)
      const start = Math.max(meta.msStart, Math.min(meta.msEnd - d.width, raw));
      setCustomRange([start, start + d.width]);
      return;
    }
    const ms = msFromClientX(e.clientX);
    setCustomRange([Math.min(ms, d.anchor), Math.max(ms, d.anchor)]);
  };
  const endDrag = (e) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
    // Commit the range on pointer-up (not per-move) → drives the range overview panel.
    // Skip a zero-width "clip out of nothing" tap that never grew into a range.
    if (onRangeCommit && customRange && customRange[1] > customRange[0]) onRangeCommit(customRange);
  };
  // Grab a handle → anchor is the opposite edge.
  const beginHandle = (edge) => (e) => {
    if (!customRange || !meta) return;
    e.preventDefault(); e.stopPropagation();
    dragRef.current = { anchor: edge === "start" ? customRange[1] : customRange[0] };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  };
  // Grab the region BETWEEN the handles → MOVE the whole window (Premiere clip-slide).
  const beginMove = (e) => {
    if (!customRange || !meta) return;
    e.preventDefault(); e.stopPropagation();
    dragRef.current = { move: true, grabMs: msFromClientX(e.clientX) - customRange[0], width: customRange[1] - customRange[0] };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  };
  // Press bare strip (in a gap between year targets) with no range → begin a fresh clip.
  // With a range active, the between-handles zone is the MOVE target (handled by beginMove), so a
  // fresh select only starts OUTSIDE the current range — guard on the ms falling in [start,end].
  const beginStrip = (e) => {
    if (!meta) return;
    if (e.target.closest && e.target.closest("[data-bc-handle],[data-bc-year],[data-bc-move]")) return;
    if (customRange) {
      const ms = msFromClientX(e.clientX);
      if (ms >= customRange[0] && ms <= customRange[1]) return;  // inside the range → move, not fresh-select
      return;  // a range exists; bare-strip outside it does nothing (clear via the ✕ / handles)
    }
    e.preventDefault();
    const anchor = msFromClientX(e.clientX);
    dragRef.current = { anchor };
    setCustomRange([anchor, anchor]);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  };

  // Hover context (Fuad: "based on cursor's position, make it context aware — highlight what
  // the colored peaks mean"): track the day under the cursor when not dragging; readout shows
  // date · plays · intensity tier, and the svg draws a thin cursor line.
  const onStripMove = (e) => {
    if (dragRef.current) { onDragMove(e); return; }
    if (!meta || !days) return;
    const r = stripRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    setHoverDay(Math.round(frac * ((meta.msEnd - meta.msStart) / DAY_MS)));
  };
  const tiers = React.useMemo(() => {
    if (!days) return null;
    const sorted = days.counts.filter(v => v > 0).slice().sort((a, b) => a - b);
    return { p80: sorted[Math.floor(sorted.length * 0.8)] || 1, p95: sorted[Math.floor(sorted.length * 0.95)] || 1 };
  }, [days]);
  const fDd = (ms) => { const dt = new Date(ms); return dt.getUTCDate() + " " + window.MON[dt.getUTCMonth()] + " '" + String(dt.getUTCFullYear()).slice(2); };
  const hoverInfo = (hoverDay != null && days && meta && tiers) ? (() => {
    const v = days.counts[hoverDay] || 0;
    const tier = v === 0 ? "quiet" : v >= tiers.p95 ? "peak day — top 5%" : v >= tiers.p80 ? "heavy — top 20%" : "active";
    return { ms: meta.msStart + hoverDay * DAY_MS, v, tier };
  })() : null;

  const shell = (children) => <div className="bc-scrubber" ref={scrubRef}>{children}</div>;

  const header = (
    <div className="bc-head">
      <div className="r-seg bc-seg" data-locked={!!customRange}>
        {[["day", "day"], ["week", "week"], ["month", "month"]].map(([k, l]) =>
          <button key={k} data-on={gran === k} disabled={!!customRange}
            title={customRange ? "clear the range to use periods" : undefined}
            onClick={() => { if (customRange) return; setGran(k); setSel(null); }}>{l}</button>)}
      </div>
      <div className="bc-readout">
        {customRange && meta ? (() => {
          const [s, en] = customRange;
          const i0 = Math.round((s - meta.msStart) / DAY_MS);
          const i1 = Math.round((en - meta.msStart) / DAY_MS);
          let plays = 0, active = 0, peak = 0;
          for (let i = i0; i <= i1; i++) {
            const v = days.counts[i] || 0;
            plays += v; if (v) active++; if (v > peak) peak = v;
          }
          const fD = (ms) => { const dt = new Date(ms); return dt.getUTCDate() + " " + window.MON[dt.getUTCMonth()] + " " + String(dt.getUTCFullYear()).slice(2); };
          return <><b>{fD(s)}</b> → <b>{fD(en)}</b> · {fmt(plays)} plays · {active} active days · peak {fmt(peak)}
            {hoverInfo && <span className="bc-hov"> · {fDd(hoverInfo.ms)}: {fmt(hoverInfo.v)}p</span>}
            <button className="bc-clear" onClick={() => setCustomRange(null)} title="clear range">✕</button></>;
        })() : hoverInfo
          ? <span><b>{fDd(hoverInfo.ms)}</b> · {fmt(hoverInfo.v)} plays · <span className="bc-hov">{hoverInfo.tier}</span></span>
          : <span className="bc-hint"><span className="r-fine">click</span><span className="r-coarse">tap</span> a year to clip a range, then drag the edges</span>}
      </div>
      <div className="r-seg bc-seg bc-viewseg">
        {[["barcode", "barcode"], ["horizon", "horizon"]].map(([k, l]) =>
          <button key={k} data-on={view === k} onClick={() => setViewPersist(k)}>{l}</button>)}
      </div>
    </div>
  );

  if (!days || !meta) return shell(
    <>
      {header}
      <div style={{
        height: STRIP_H, display: "flex", alignItems: "center",
        fontFamily: "var(--mono)", fontSize: 10, color: "var(--ink-faint)",
        letterSpacing: ".1em"
      }}>
        loading history…
      </div>
    </>
  );

  const crX0 = customRange ? xOfMs(customRange[0]) : 0;
  const crX1 = customRange ? xOfMs(customRange[1]) : 0;

  return shell(
    <>
      {header}
      <div className="bc-strip" ref={stripRef}
        onPointerDown={beginStrip} onPointerMove={onStripMove}
        onPointerLeave={() => setHoverDay(null)}
        onPointerUp={endDrag} onPointerCancel={endDrag}>
        {/* Main render layer — barcode OR horizon; both memoized. */}
        <svg viewBox={`0 0 1000 ${STRIP_H}`} preserveAspectRatio="none"
          className="bc-svg" aria-label="Listening history — drag to clip a range">
          {/* Year highlight band (selYear). */}
          {yearSegs.map(({ y, x0, x1 }) => y === selYear && (
            <rect key={y + "-bg"} x={x0.toFixed(2)} y="0"
              width={Math.max(0, x1 - x0).toFixed(2)} height={STRIP_H}
              fill="oklch(0.35 0.07 var(--acc-h) / 0.55)" />
          ))}
          {view === "barcode" ? hairlines : horizonBars}
          {/* cursor context line */}
          {hoverInfo && (() => { const x = xOfMs(hoverInfo.ms); return (
            <line x1={x.toFixed(2)} x2={x.toFixed(2)} y1="0" y2={STRIP_H}
              stroke="var(--ink)" strokeWidth="1" opacity="0.55" vectorEffect="non-scaling-stroke" />
          ); })()}
          {/* Year separator ticks. */}
          {yearSegs.map(({ y, x0 }, i) => i > 0 && (
            <line key={y + "-sep"} x1={x0.toFixed(2)} x2={x0.toFixed(2)} y1="0" y2={STRIP_H}
              stroke="var(--rule)" strokeWidth="0.8" opacity="0.4" />
          ))}
        </svg>

        {/* Year click targets — transparent HTML buttons over each segment. */}
        <div className="bc-yearhits">
          {yearSegs.map(({ y, x0, x1, yStart, yEnd }) => (
            <button key={y} className="bc-yearhit" data-bc-year
              style={{ left: (x0 / 10) + "%", width: ((x1 - x0) / 10) + "%" }}
              onClick={(e) => { e.stopPropagation(); onYear(y, [yStart, yEnd]); }}
              title={"select " + y} aria-label={"select " + y} />
          ))}
        </div>

        {/* ── Shared overlay: veils + Premiere-style handles (only when a range is set).
             Move/up are handled on the parent .bc-strip; pointer capture (set in
             beginHandle) routes events there via bubbling. ── */}
        {customRange && (
          <>
            <div className="bc-veil" style={{ left: 0, width: (crX0 / 10) + "%" }} />
            <div className="bc-veil" style={{ left: (crX1 / 10) + "%", right: 0 }} />
            {/* Move zone — grab BETWEEN the handles to slide the whole window (refinement #6).
                Inset by the handle width so edge-grabs still hit the handles first. */}
            <div className="bc-move" data-bc-move
              style={{ left: (crX0 / 10) + "%", width: Math.max(0, (crX1 - crX0) / 10) + "%" }}
              onPointerDown={beginMove}
              title="drag to move the range" />
            <div className="bc-handle bc-handle-l" data-bc-handle
              style={{ left: (crX0 / 10) + "%" }}
              onPointerDown={beginHandle("start")}>
              <span className="bc-grip" />
            </div>
            <div className="bc-handle bc-handle-r" data-bc-handle
              style={{ left: (crX1 / 10) + "%" }}
              onPointerDown={beginHandle("end")}>
              <span className="bc-grip" />
            </div>
          </>
        )}
      </div>

      {/* HTML year label row — mono, one per segment, percentage-positioned (no glyph stretch). */}
      <div className="bc-yearrow">
        {yearSegs.map(({ y, x0, x1 }) => (
          <span key={y} className="bc-yearlbl" data-on={y === selYear}
            style={{ left: (x0 / 10) + "%", width: ((x1 - x0) / 10) + "%" }}>
            {"'" + String(y).slice(2)}
          </span>
        ))}
      </div>
    </>
  );
}

function CalendarView({ go, seed }) {
  const R = window.ROTATION;
  const [cal, setCal] = React.useState(window.ROTATION_CAL || null);
  const [calGone, setCalGone] = React.useState(false);   // calendar.js settled with no data (audit B2 2026-09-22)
  const [detail, setDetail] = React.useState(window.ROTATION_CAL_DETAIL || null);
  const [hover, setHover] = React.useState(null);     // { y, d, count, top }
  // deep link: #calendar/YYYY-MM-DD opens straight onto that day (the Overview mini-cal uses it)
  const seedDay = seed && /^\d{4}-\d{2}-\d{2}$/.test(seed) ? seed : null;
  const [gran, setGran] = React.useState(seedDay ? "day" : "month");    // day | week | month
  const [sel, setSel] = React.useState(seedDay);      // selected period key (string)
  const [selYear, setSelYear] = React.useState(null); // barcode scrubber: highlighted year
  const [customRange, setCustomRange] = React.useState(null); // [startMs,endMs] UTC — Premiere-style clip on the strip
  const heatRef = React.useRef(null);                  // heatmap svg — scrub clicks scroll to the year's row
  const [pane, setPane] = React.useState("artists");  // artists | albums | songs | dna
  const [selHours, setSelHours] = React.useState(() => new Set()); // rhythm hour multi-select
  const [rangeCommit, setRangeCommit] = React.useState(null); // committed [startMs,endMs] → range overview panel
  // Panel page size: 10 | 25 | 50, persisted across sessions.
  const [panelN, setPanelN] = React.useState(() => {
    try { const v = parseInt(localStorage.getItem("rot-cal-panel-n"), 10); if (v === 10 || v === 25 || v === 50) return v; } catch (e) {}
    return 10;
  });
  const setPanelNPersist = (v) => { setPanelN(v); try { localStorage.setItem("rot-cal-panel-n", String(v)); } catch (e) {} };
  // Panel list/grid view toggle, persisted across sessions.
  const [panelView, setPanelView] = React.useState(() => {
    try { const v = localStorage.getItem("rot-cal-panel-view"); if (v === "grid" || v === "list") return v; } catch (e) {}
    return "list";
  });
  const setPanelViewPersist = (v) => { setPanelView(v); try { localStorage.setItem("rot-cal-panel-view", v); } catch (e) {} };
  const [rowCap, setRowCap] = React.useState(panelN); // "show more" gate — starts at panelN, grows by panelN
  React.useEffect(() => { if (seedDay) ensureDetail(); }, []);
  // Clearing the range anywhere (the strip's ✕, or setCustomRange(null)) closes the range panel.
  React.useEffect(() => { if (!customRange && rangeCommit) setRangeCommit(null); }, [customRange]);
  // Reset the "show more" row cap whenever the list identity or page size changes (new pane /
  // period / range / hour filter) so a fresh list starts at the top with only panelN covers loaded.
  React.useEffect(() => { setRowCap(panelN); }, [pane, sel, gran, rangeCommit, selHours, panelN]);

  // ════ LENSES (2026-12-16, Fuad: "options to change the highlight to genres or maybe even
  // subgenres and see how my life changes literally") ═══════════════════════════════════════
  // The heatmap's default colours a day by how MUCH was played; a lens colours it by WHAT.
  //   lens "plays" — the default, untouched: same colours, same cost, no extra file.
  //   lens "theme" — each day takes the hue of the theme its READ songs carried most (the reads'
  //                  hand-argued themes); picking a theme isolates it. See TH below.
  //   lens "genre" — each day takes the hue of its dominant genre family, strength by the day's
  //                  volume. Picking a family isolates it (only that family's plays light up) and
  //                  unfolds its subgenres; picking a subgenre narrows to that.
  // Each lens has its own per-day file (calendar-lens.js, calendar-lens-theme.js), fetched the first
  // time that lens is picked, so a visitor who never touches the bar pays nothing for any of them.
  // PERFORMANCE: the grid is ~6,000 rects and re-renders on every hover. Nothing below is computed
  // per hover — the summary tables and the fill string for every cell are memoised on the lens and
  // the selection, so a hover in a lens costs the same array read the default view's colour() does.
  // Every hook sits here, above the early return (React #310 — see the notes further down).
  const [lens, setLens] = React.useState("plays");
  const [gFam, setGFam] = React.useState(null);     // isolated family (index into R.FAMILIES by .i)
  const [gSub, setGSub] = React.useState(null);     // isolated subgenre (index into R.SUBS), within gFam
  const [gTheme, setGTheme] = React.useState(null);  // isolated theme (index into the theme lens's names)
  const [lensData, setLensData] = React.useState(window.ROTATION_CAL_LENS || null);
  const [themeData, setThemeData] = React.useState(window.ROTATION_CAL_LENS_THEME || null);
  const [themeSongs, setThemeSongs] = React.useState(window.ROTATION_THEME_SONGS || null);
  React.useEffect(() => {
    if (lens === "genre" && !lensData) return window.ensureShard("calendar-lens.js", "ROTATION_CAL_LENS", () => setLensData(window.ROTATION_CAL_LENS || null));
    if (lens === "theme" && !themeData) return window.ensureShard("calendar-lens-theme.js", "ROTATION_CAL_LENS_THEME", () => setThemeData(window.ROTATION_CAL_LENS_THEME || null));
  }, [lens]);
  // the popup's lists can only follow an isolated theme once they know which songs carry it — the
  // same theme-songs.js the Stories theme web stacks with, fetched when a theme is first isolated
  React.useEffect(() => {
    if (lens !== "theme" || gTheme == null || themeSongs) return;
    return window.ensureShard("theme-songs.js", "ROTATION_THEME_SONGS", () => setThemeSongs(window.ROTATION_THEME_SONGS || null));
  }, [lens, gTheme]);
  // FOUR MORE LENSES (2026-12-16, Fuad picked them from a list: "2. 3. 4. 5. sounds great").
  //   "artist" — where one artist lives in the calendar: their days lit, brighter where they led.
  //   "fresh"  — new versus familiar: how much of a day went to artists first heard within 90 days.
  //   "sound"  — the day's energy / mood / danceability / acousticness against your usual.
  //   "age"    — how old the music was when you played it (median release year against the day).
  // Unlike Genre and Themes these are ONE NUMBER per day, so they share one shape (S, below): a
  // fill per cell, a value per year and per month, a sentence, a hover clause, a period line. The
  // year column becomes a single bar and its box twelve monthly bars.
  // Files: fresh / sound / age read calendar-lens-day.js (one fetch for all three); artist reads
  // artist-days.js, the active-day barcodes the artist page already uses.
  const [dayData, setDayData] = React.useState(window.ROTATION_CAL_LENS_DAY || null);
  const [adData, setAdData] = React.useState(window.ROTATION_ARTIST_DAYS || null);
  const [sAxis, setSAxis] = React.useState("e");     // sound axis: e energy · v mood · dn danceable · ac acoustic
  const [lArtist, setLArtist] = React.useState(null); // the looked-up artist's slug (null = the most-played one)
  const [aQuery, setAQuery] = React.useState("");
  React.useEffect(() => {
    if ((lens === "fresh" || lens === "sound" || lens === "age") && !dayData) return window.ensureShard("calendar-lens-day.js", "ROTATION_CAL_LENS_DAY", () => setDayData(window.ROTATION_CAL_LENS_DAY || null));
    if (lens === "artist" && !adData) return window.ensureShard("artist-days.js", "ROTATION_ARTIST_DAYS", () => setAdData(window.ROTATION_ARTIST_DAYS || null));
  }, [lens]);
  // who can be looked up: the artists artist-days.js carries (100+ plays), most-played first
  const aPool = React.useMemo(() => {
    if (!adData) return [];
    return Object.keys(adData.days).map(slug => { const r = R.byId[slug] || (R.expById && R.expById[slug]) || {}; return { slug, name: r.name || slug, plays: r.plays || 0, hue: r.hue != null ? r.hue : 285 }; })
      .sort((a, b) => b.plays - a.plays);
  }, [adData]);
  const curArtist = lArtist || (aPool.length ? aPool[0].slug : null);
  const pickLens = (k) => { if (k === lens) return; setLens(k); setGFam(null); setGSub(null); setGTheme(null); };
  const famBy = React.useMemo(() => new Map((R.FAMILIES || []).map(f => [f.i, f])), []);
  const G = React.useMemo(() => {
    const LD = lensData && lensData.genre;
    if (!cal || !LD) return null;
    const famTot = new Map(), subTot = new Map(), famVals = new Map(), subVals = new Map(), yearFam = {}, dayVals = [];
    const push = (m, k, p) => { const a = m.get(k); if (a) a.push(p); else m.set(k, [p]); };
    for (const y of cal.years) {
      const Y = LD.byYear[y]; if (!Y) continue;
      const yf = new Map();
      for (let d = 0; d < Y.f.length; d++) {
        const f = Y.f[d];
        if (f) for (let i = 0; i < f.length; i += 2) { const k = f[i], p = f[i + 1]; famTot.set(k, (famTot.get(k) || 0) + p); yf.set(k, (yf.get(k) || 0) + p); push(famVals, k, p); }
        const sb = Y.s[d];
        if (sb) for (let i = 0; i < sb.length; i += 2) { const k = sb[i], p = sb[i + 1]; subTot.set(k, (subTot.get(k) || 0) + p); push(subVals, k, p); }
      }
      yearFam[y] = [...yf.entries()].sort((a, b) => b[1] - a[1]);
      for (const c of cal.byYear[y].counts) if (c) dayVals.push(c);
    }
    // THE SCALE IS A PERCENTILE, NOT THE RECORD. One 497-play day would otherwise set full strength
    // and leave every ordinary day in the bottom third of the ramp; the 95th percentile of the days
    // a category actually appears on puts a strong day at full strength and clips the few above it.
    const p95 = (a) => { if (!a || !a.length) return 1; a.sort((x, y) => x - y); return Math.max(1, a[Math.min(a.length - 1, Math.floor(a.length * 0.95))]); };
    const famMax = new Map([...famVals].map(([k, a]) => [k, p95(a)])), subMax = new Map([...subVals].map(([k, a]) => [k, p95(a)])), volRef = p95(dayVals);
    const fams = [...famTot.entries()].sort((a, b) => b[1] - a[1]).map(([i, n]) => { const F = famBy.get(i) || {}; return { i, n, name: F.family || "?", hue: F.hue != null ? F.hue : 265, grey: !!F.grey }; });
    const subsOf = (fi) => [...subTot.entries()].filter(([si]) => R.SUBS[si] && R.SUBS[si].fam === fi).sort((a, b) => b[1] - a[1]).slice(0, 14)
      .map(([i, n]) => ({ i, n, name: R.SUBS[i].name, hue: R.SUBS[i].hue }));
    return { LD, fams, subsOf, famMax, subMax, yearFam, volRef };
  }, [cal, lensData]);
  // THE THEMES LENS (2026-12-16, chunk 2). Themes come from the reads — argued by hand, up to four
  // per song — so three things differ from genre and the page says each of them:
  //   · only a READ song can colour a day. Coverage runs from most of the early years to about a
  //     third of the late ones; brightness in the all-themes view is the day's read plays, and the
  //     legend prints the overall coverage.
  //   · a play counts toward EVERY theme its song carries, so shares sum past 100%.
  //   · there is no second level — the twenty-eight core themes are the whole row.
  //   · an ISOLATED theme is drawn by its SHARE of the day's read plays, not its play count. The
  //     big themes turn up on four days in five, so a count just redraws the volume heatmap in
  //     one colour; the share shows when the theme actually ran the day. A day with only a few
  //     read plays is held back (full weight from eight), or one song would light it fully.
  // Hues are the Stories feed's (ST_THEME_HUE), so a theme is one colour across the site.
  const TH = React.useMemo(() => {
    if (!cal || !themeData) return null;
    const names = themeData.names, T = names.length;
    const hueOf = (i) => (typeof ST_THEME_HUE === "function" ? ST_THEME_HUE(names[i]) : (i * 47) % 360);
    const tot = new Array(T).fill(0), vals = names.map(() => []), readVals = [], yearMix = {}, yearRead = {}, yearAll = {};
    let read = 0, all = 0;
    for (const y of cal.years) {
      const Y = themeData.byYear[y], C = cal.byYear[y].counts; if (!Y) continue;
      const yt = new Array(T).fill(0); let yr = 0, ya = 0;
      for (let d = 0; d < Y.t.length; d++) {
        all += C[d] || 0; ya += C[d] || 0;
        const t = Y.t[d]; if (!t) continue;
        yr += Y.r[d]; readVals.push(Y.r[d]);
        for (let i = 0; i < t.length; i += 2) { tot[t[i]] += t[i + 1]; yt[t[i]] += t[i + 1]; if (Y.r[d] >= 8) vals[t[i]].push(t[i + 1] / Y.r[d]); }
      }
      read += yr; yearRead[y] = yr; yearAll[y] = ya;
      yearMix[y] = yt.map((n, i) => [i, n]).filter(r => r[1]).sort((a, b) => b[1] - a[1]);
    }
    const p95 = (a, floor) => { if (!a.length) return floor; a.sort((x, y) => x - y); return Math.max(floor, a[Math.min(a.length - 1, Math.floor(a.length * 0.95))]); };
    const themes = names.map((name, i) => ({ i, name, n: tot[i], hue: hueOf(i) })).sort((a, b) => b.n - a.n);
    return { D: themeData, names, hueOf, themes, shareRef: vals.map(a => p95(a, 0.05)), readRef: p95(readVals, 1), yearMix, yearRead, yearAll, cov: all ? Math.round(read / all * 100) : 0 };
  }, [cal, themeData]);
  // which songs, and which artists, carry the isolated theme — for the popup's lists
  const themeKeep = React.useMemo(() => {
    if (lens !== "theme" || gTheme == null || !themeSongs) return null;
    const bit = 1 << gTheme, songs = new Set(), artists = new Set();
    for (const sg of themeSongs.songs) if (sg[3] & bit) { const a = R.slug(themeSongs.artists[sg[0]]); artists.add(a); songs.add(a + "~" + R.slug(sg[1])); }
    return { songs, artists };
  }, [lens, gTheme, themeSongs]);
  // one fill string per cell for the active lens + selection; null in the default lens
  // S — everything a one-number-a-day lens needs, computed once per lens + selection.
  const S = React.useMemo(() => {
    if (!cal) return null;
    const isDay = lens === "fresh" || lens === "sound" || lens === "age";
    if (!isDay && lens !== "artist") return null;
    if (isDay && !dayData) return null;
    if (lens === "artist" && (!adData || !curArtist || !adData.days[curArtist])) return null;
    const MONS = window.MON, years = cal.years, DAYMS = 86400e3;
    const q = (a, p) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
    const fd = (ms) => { const dt = new Date(ms); return dt.getUTCDate() + " " + MONS[dt.getUTCMonth()] + " " + dt.getUTCFullYear(); };
    const moOf = {};
    for (const y of years) { const N = cal.byYear[y].counts.length, j = Date.UTC(y, 0, 1), m = new Array(N); for (let d = 0; d < N; d++) m[d] = new Date(j + d * DAYMS).getUTCMonth(); moOf[y] = m; }
    // sums a per-day [numerator, denominator] by year and by month
    const agg = (contrib) => {
      const yN = {}, yD = {}, mN = {}, mD = {}; let tN = 0, tD = 0;
      for (const y of years) {
        const N = cal.byYear[y].counts.length, mo = moOf[y], a = new Array(12).fill(0), b = new Array(12).fill(0); let n = 0, dn = 0;
        for (let d = 0; d < N; d++) { const r = contrib(y, d); if (!r) continue; n += r[0]; dn += r[1]; a[mo[d]] += r[0]; b[mo[d]] += r[1]; }
        yN[y] = n; yD[y] = dn; mN[y] = a; mD[y] = b; tN += n; tD += dn;
      }
      return { yN, yD, mN, mD, tN, tD };
    };
    const over = (ms0, ms1, contrib) => {
      let n = 0, dn = 0;
      for (let ms = ms0; ms <= ms1; ms += DAYMS) { const y = new Date(ms).getUTCFullYear(); if (!cal.byYear[y]) continue; const r = contrib(y, Math.round((ms - Date.UTC(y, 0, 1)) / DAYMS)); if (r) { n += r[0]; dn += r[1]; } }
      return [n, dn];
    };
    // the highest and lowest year, and month, of a table that has enough behind it (nulls are skipped)
    const ends = (yv, mv) => {
      let hiY = null, loY = null, hiM = null, loM = null;
      for (const y of years) {
        const v = yv[y]; if (v != null) { if (hiY == null || v > yv[hiY]) hiY = y; if (loY == null || v < yv[loY]) loY = y; }
        (mv[y] || []).forEach((m, i) => { if (m == null) return; if (!hiM || m > hiM.v) hiM = { y, m: i, v: m }; if (!loM || m < loM.v) loM = { y, m: i, v: m }; });
      }
      return { hiY, loY, hiM, loM };
    };
    const ratios = (A, minY, minM) => {
      const yv = {}, mv = {};
      for (const y of years) { yv[y] = A.yD[y] >= minY ? A.yN[y] / A.yD[y] : null; mv[y] = A.mN[y].map((n, i) => (A.mD[y][i] >= minM ? n / A.mD[y][i] : null)); }
      return { yv, mv };
    };
    const B = (v) => <b>{v}</b>;
    const mLabel = (m) => MONS[m.m] + " " + m.y;

    if (lens === "fresh") {
      const L = dayData.byYear, HUE = 150, pct = (v) => Math.round(v * 100) + "%";
      const contrib = (y, d) => { const n = L[y].n[d], c = cal.byYear[y].counts[d]; return n >= 0 && c > 0 ? [n, c] : null; };
      const A = agg(contrib), { yv, mv } = ratios(A, 200, 80), E = ends(yv, mv), all = A.tD ? A.tN / A.tD : 0;
      const sh = []; for (const y of years) { const C = cal.byYear[y].counts, n = L[y].n; for (let d = 0; d < C.length; d++) if (n[d] >= 0 && C[d] >= 5) sh.push(n[d] / C[d]); }
      const ref = Math.max(0.1, q(sh, 0.95)), fill = {};
      for (const y of years) {
        const C = cal.byYear[y].counts, n = L[y].n, arr = new Array(C.length);
        for (let d = 0; d < C.length; d++) {
          if (!C[d] || n[d] < 0) { arr[d] = null; continue; }
          const t = Math.sqrt(Math.min(1, (n[d] / C[d]) / ref));
          arr[d] = "oklch(" + (0.31 + 0.53 * t).toFixed(3) + " " + (0.03 + 0.15 * t).toFixed(3) + " " + HUE + ")";
        }
        fill[y] = arr;
      }
      const yMax = Math.max(0.01, ...years.map(y => yv[y] || 0)), mMax = Math.max(0.01, E.hiM ? E.hiM.v : 0);
      return { kind: "fresh", title: "new versus familiar", hue: HUE, fill, yv, mv, yNorm: (v) => v / yMax, mNorm: (v) => v / mMax, barHue: () => HUE,
        fmtV: (v) => pct(v) + " new", fmtD: (a, b) => (a >= b ? "up " : "down ") + Math.abs(Math.round((a - b) * 100)) + " points", peakWord: "Most exploratory",
        unit: "share of plays by artists first heard within the previous 90 days · months under 80 plays are left out",
        legend: "brighter = more of the day went to artists first heard in the previous 90 days · days before " + fd(Date.parse(dayData.base + "T00:00:00Z")) + " are left dark: in the first year everything was new",
        note: (y, d) => {
          const n = L[y].n[d], c = cal.byYear[y].counts[d]; if (n < 0) return { hue: null, txt: "the first year — everything was new" };
          const who = L[y].nt[d] >= 0 ? dayData.names[L[y].nt[d]] : null;
          return { hue: HUE, txt: n ? n + " of " + c + " by artists new in the last 90 days" + (who ? " — mostly " + who : "") : "nothing new: all familiar" };
        },
        period: (a, b) => {
          const [n, dn] = over(a, b, contrib); if (!dn) return null;
          const who = new Map();
          for (let ms = a; ms <= b; ms += DAYMS) { const y = new Date(ms).getUTCFullYear(), Y = L[y]; if (!Y) continue; const ix = Y.nt[Math.round((ms - Date.UTC(y, 0, 1)) / DAYMS)]; if (ix >= 0) who.set(ix, (who.get(ix) || 0) + 1); }
          const top = [...who.entries()].sort((x, z) => z[1] - x[1]).slice(0, 3).map(([ix]) => dayData.names[ix]);
          return { txt: pct(n / dn) + " new", sub: "your usual " + pct(all) + (top.length ? " · new then: " + top.join(", ") : "") };
        },
        claim: <>{B(pct(all))} of your plays went to artists you had first heard within the previous 90 days.
          {E.hiM ? <> The most exploratory month was {B(mLabel(E.hiM))} ({B(pct(E.hiM.v))})</> : null}
          {E.loY != null ? <>; the most settled year, {B(E.loY)} ({B(pct(yv[E.loY]))})</> : null}.</> };
    }

    if (lens === "sound") {
      const AX = { e: ["energy", 240, 30, "loudest", "calmest"], v: ["mood", 290, 95, "brightest", "darkest"], dn: ["danceability", 220, 330, "most danceable", "least danceable"], ac: ["acousticness", 15, 140, "most acoustic", "most electric"] };
      const k = AX[sAxis] ? sAxis : "e", [label, hLo, hHi, wHi, wLo] = AX[k], L = dayData.byYear;
      const contrib = (y, d) => { const v = L[y][k][d], c = cal.byYear[y].counts[d]; return v >= 0 && c > 0 ? [v * c, c] : null; };
      const A = agg(contrib), { yv, mv } = ratios(A, 200, 80), E = ends(yv, mv), all = A.tD ? A.tN / A.tD : 0;
      const vs = []; for (const y of years) { const C = cal.byYear[y].counts, a = L[y][k]; for (let d = 0; d < C.length; d++) if (a[d] >= 0 && C[d] >= 5) vs.push(a[d]); }
      const med = q(vs, 0.5), lo = q(vs, 0.05), hi = q(vs, 0.95), fill = {};
      const tOf = (v) => (v >= med ? Math.min(1, (v - med) / Math.max(1, hi - med)) : -Math.min(1, (med - v) / Math.max(1, med - lo)));
      for (const y of years) {
        const C = cal.byYear[y].counts, a = L[y][k], arr = new Array(C.length);
        for (let d = 0; d < C.length; d++) {
          if (!C[d] || a[d] < 0) { arr[d] = null; continue; }
          const t = tOf(a[d]), m = Math.abs(t);
          arr[d] = "oklch(" + (0.36 + 0.44 * m).toFixed(3) + " " + (0.025 + 0.15 * m).toFixed(3) + " " + (t >= 0 ? hHi : hLo) + ")";
        }
        fill[y] = arr;
      }
      const yvs = years.map(y => yv[y]).filter(v => v != null), yLo = Math.min(...yvs), yHi = Math.max(...yvs);
      const mLo = E.loM ? E.loM.v : 0, mHi = E.hiM ? E.hiM.v : 1;
      return { kind: "sound", title: label, hue: hHi, fill, yv, mv, yNorm: (v) => 0.15 + 0.85 * (v - yLo) / Math.max(1, yHi - yLo), mNorm: (v) => 0.12 + 0.88 * (v - mLo) / Math.max(1, mHi - mLo), barHue: (v) => (v >= all ? hHi : hLo),
        fmtV: (v) => label + " " + Math.round(v), fmtD: (a, b) => (a >= b ? "up " : "down ") + Math.abs(a - b).toFixed(1) + " points", peakWord: "Highest",
        unit: label + " of the plays, 0–100 (a track's own features where known, otherwise its artist's) · bars run from the lowest month on record to the highest",
        legend: "warm = more " + label + " than your usual " + Math.round(med) + ", cool = less, dim = about usual · a track's own features where known, otherwise its artist's",
        note: (y, d) => { const v = L[y][k][d]; if (v < 0) return null; const df = v - Math.round(med); return { hue: df >= 0 ? hHi : hLo, txt: label + " " + v + (df ? " — " + Math.abs(df) + (df > 0 ? " above" : " below") + " your usual" : " — your usual") }; },
        period: (a, b) => { const [n, dn] = over(a, b, contrib); return dn ? { txt: label + " " + Math.round(n / dn), sub: "your usual " + Math.round(all) + " · scale 0–100" } : null; },
        claim: <>Your usual {label} sits at {B(Math.round(all))} of 100.
          {E.hiY != null && E.loY != null ? <> The {wHi} year was {B(E.hiY)} ({B(Math.round(yv[E.hiY]))}), the {wLo} {B(E.loY)} ({B(Math.round(yv[E.loY]))})</> : null}
          {E.hiM && E.loM ? <>; the {wHi} month {B(mLabel(E.hiM))}, the {wLo} {B(mLabel(E.loM))}</> : null}.</> };
    }

    if (lens === "age") {
      const L = dayData.byYear, yrs1 = (v) => v.toFixed(1) + (Math.abs(v - 1) < 0.05 ? " year" : " years");
      const contrib = (y, d) => { const a = L[y].a[d], c = cal.byYear[y].counts[d]; return a > 0 && c > 0 ? [Math.max(0, y - a) * c, c] : null; };
      const A = agg(contrib), { yv, mv } = ratios(A, 200, 80), E = ends(yv, mv), all = A.tD ? A.tN / A.tD : 0;
      const ag = []; for (const y of years) { const C = cal.byYear[y].counts, a = L[y].a; for (let d = 0; d < C.length; d++) if (a[d] > 0 && C[d] >= 5) ag.push(Math.max(0, y - a[d])); }
      const hi = Math.max(3, q(ag, 0.95)), hueOf = (v) => Math.round(200 - 150 * Math.min(1, v / hi)), fill = {};
      for (const y of years) {
        const C = cal.byYear[y].counts, a = L[y].a, arr = new Array(C.length);
        for (let d = 0; d < C.length; d++) {
          if (!C[d] || !(a[d] > 0)) { arr[d] = null; continue; }
          const t = Math.min(1, Math.max(0, y - a[d]) / hi);
          arr[d] = "oklch(" + (0.78 - 0.14 * t).toFixed(3) + " 0.135 " + Math.round(200 - 150 * t) + ")";
        }
        fill[y] = arr;
      }
      const yMax = Math.max(0.5, ...years.map(y => yv[y] || 0)), mMax = Math.max(0.5, E.hiM ? E.hiM.v : 0);
      return { kind: "age", title: "age of the music", hue: 200, fill, yv, mv, yNorm: (v) => Math.max(0.04, v / yMax), mNorm: (v) => Math.max(0.04, v / mMax), barHue: hueOf,
        fmtV: (v) => yrs1(v) + " old", fmtD: (a, b) => Math.abs(a - b).toFixed(1) + (a >= b ? " older" : " newer") + " than", fmtDJoin: " ", peakWord: "Furthest back",
        unit: "years between a play and its album's release, averaged over the plays · months under 80 dated plays are left out",
        legend: "cyan = music released that same year, through green to amber = " + Math.round(hi) + " years old or more · from album release years",
        note: (y, d) => { const a = L[y].a[d]; if (!(a > 0)) return null; const g = Math.max(0, y - a); return { hue: hueOf(g), txt: "typical release " + a + (g === 0 ? " — that year's music" : " — " + g + (g === 1 ? " year" : " years") + " old") }; },
        period: (a, b) => { const [n, dn] = over(a, b, contrib); return dn ? { txt: "music " + yrs1(n / dn) + " old", sub: "your usual " + yrs1(all) } : null; },
        claim: <>The music you played was typically {B(yrs1(all))} old.
          {E.loY != null && E.hiY != null ? <> The freshest year was {B(E.loY)} ({B(yrs1(yv[E.loY]))}); you reached furthest back in {B(E.hiY)} ({B(yrs1(yv[E.hiY]))})</> : null}.</> };
    }

    // artist — active days from the delta-base36 barcode; a day they LED (the calendar's top artist) burns brighter
    const slug = curArtist, rec = R.byId[slug] || (R.expById && R.expById[slug]) || {}, name = rec.name || slug, HUE = rec.hue != null ? rec.hue : 285;
    const start = Date.parse(adData.start + "T00:00:00Z"), offs = [];
    let acc = 0; adData.days[slug].split(",").forEach((tok, i) => { const v = parseInt(tok, 36); acc = i === 0 ? v : acc + v; offs.push(acc); });
    const act = {}; for (const y of years) act[y] = new Uint8Array(cal.byYear[y].counts.length);
    let led = 0, gap = 0, gapAt = 0;
    offs.forEach((o, i) => {
      const ms = start + o * DAYMS, y = new Date(ms).getUTCFullYear(); if (!act[y]) return;
      const d = Math.round((ms - Date.UTC(y, 0, 1)) / DAYMS), tp = cal.byYear[y].tops[d], lead = tp && R.slug(tp[0]) === slug;
      act[y][d] = lead ? 2 : 1; if (lead) led++;
      if (i && o - offs[i - 1] > gap) { gap = o - offs[i - 1]; gapAt = i; }
    });
    const contrib = (y, d) => (act[y][d] ? [1, 1] : null);
    const A = agg(contrib), yv = {}, mv = {}, fill = {};
    for (const y of years) {
      yv[y] = A.yN[y]; mv[y] = A.mN[y];
      const a = act[y], arr = new Array(a.length);
      for (let d = 0; d < a.length; d++) arr[d] = a[d] === 2 ? "oklch(0.86 0.17 " + HUE + ")" : a[d] ? "oklch(0.55 0.11 " + HUE + ")" : null;
      fill[y] = arr;
    }
    const E = ends(yv, mv), yMax = Math.max(1, ...years.map(y => yv[y] || 0)), mMax = Math.max(1, E.hiM ? E.hiM.v : 0);
    const long = (n) => (n < 60 ? n + " days" : n < 730 ? Math.round(n / 30.4) + " months" : (n / 365.25).toFixed(1) + " years");
    const lastMs = start + offs[offs.length - 1] * DAYMS, quiet = Math.round((Date.now() - lastMs) / DAYMS);
    return { kind: "artist", slug, name, title: name, hue: HUE, fill, yv, mv, yNorm: (v) => v / yMax, mNorm: (v) => v / mMax, barHue: () => HUE,
      fmtV: (v) => v + (v === 1 ? " day" : " days"), fmtD: (a, b) => (a >= b ? "up " : "down ") + Math.abs(a - b) + " days", peakWord: "Busiest",
      unit: "days with at least one play of " + name,
      legend: "lit = a day with " + name + " · bright = they led the day",
      note: (y, d) => { const a = act[y][d], tp = cal.byYear[y].tops[d]; return a === 2 ? { hue: HUE, txt: name + " led the day" + (tp ? " (" + tp[1] + " plays)" : "") } : a ? { hue: HUE, txt: name + " played" } : { hue: null, txt: "no " + name }; },
      period: (a, b) => { const [n] = over(a, b, contrib); const days = Math.round((b - a) / DAYMS) + 1; return { txt: name + " on " + n + " of " + days + (days === 1 ? " day" : " days"), sub: "" }; },
      claim: <>{B(name)} — first played {B(fd(start + offs[0] * DAYMS))}, on {B(fmt(offs.length))} days since, leading {B(fmt(led))} of them.
        {E.hiM && E.hiM.v > 1 ? <> Busiest month {B(mLabel(E.hiM))} ({B(E.hiM.v)} days)</> : null}
        {gap > 30 ? <>; longest silence {B(long(gap))}, from {fd(start + offs[gapAt - 1] * DAYMS)}</> : null}
        {quiet > 60 ? <>. Last played {B(fd(lastMs))}</> : null}.</> };
  }, [cal, lens, dayData, adData, sAxis, curArtist]);
  const lensFills = React.useMemo(() => {
    if (S) return S.fill;
    if (!cal || (lens !== "genre" && lens !== "theme") || (lens === "genre" && !G) || (lens === "theme" && !TH)) return null;
    const out = {};
    // sqrt, not linear: on the default's linear ramp an ordinary 50-play day sits at a tenth of the
    // record day and would carry almost no chroma — fine for one hue, useless for telling hues apart
    const tone = (hue, k, grey) => { const q = Math.sqrt(Math.max(0, Math.min(1, k))); return "oklch(" + (0.30 + q * 0.48).toFixed(3) + " " + (grey ? 0.015 : 0.045 + q * 0.14).toFixed(3) + " " + hue + ")"; };
    const pairVal = (arr, key) => { if (arr) for (let i = 0; i < arr.length; i += 2) if (arr[i] === key) return arr[i + 1]; return 0; };
    if (lens === "theme") {
      for (const y of cal.years) {
        const Y = TH.D.byYear[y], N = cal.byYear[y].counts.length, arr = new Array(N);
        for (let d = 0; d < N; d++) {
          const t = Y && Y.t[d];
          if (!t) arr[d] = null;
          else if (gTheme != null) { const v = pairVal(t, gTheme), r = Y.r[d] || 1; const k = Math.min(1, (v / r) / TH.shareRef[gTheme]) * Math.min(1, r / 8); arr[d] = v ? tone(TH.hueOf(gTheme), k * k) : null; }   // k squared: tone() takes a square root, and a share wants the straight ramp
          else arr[d] = tone(TH.hueOf(t[0]), Y.r[d] / TH.readRef);
        }
        out[y] = arr;
      }
      return out;
    }
    for (const y of cal.years) {
      const Y = G.LD.byYear[y], C = cal.byYear[y].counts, arr = new Array(C.length);
      for (let d = 0; d < C.length; d++) {
        const f = Y && Y.f[d];
        if (gSub != null) { const v = pairVal(Y && Y.s[d], gSub); arr[d] = v ? tone(R.SUBS[gSub].hue, v / (G.subMax.get(gSub) || 1)) : null; }
        else if (gFam != null) { const v = pairVal(f, gFam), F = famBy.get(gFam) || {}; arr[d] = v ? tone(F.hue, v / (G.famMax.get(gFam) || 1), F.grey) : null; }
        else if (f) { const F = famBy.get(f[0]) || {}; arr[d] = tone(F.hue != null ? F.hue : 265, C[d] / G.volRef, F.grey); }
        else arr[d] = null;
      }
      out[y] = arr;
    }
    return out;
  }, [lens, G, TH, S, cal, gFam, gSub, gTheme]);

  // ════ OVERLAYS (2026-12-16, chunk 3; Fuad: "Gigs overlay and Culture may be good as toggleable
  // options") ═══════════════════════════════════════════════════════════════════════════════
  // A lens changes what a day's COLOUR means. An overlay puts a MARK on top of whatever the colour
  // is — so it works over Plays, Genre or Themes alike — and both are off until asked for.
  //   Gigs    — a ring round each night a show was seen. From R.GIGS (already in the core payload),
  //             so it costs no fetch.
  //   Culture — a dot on each day Culture logged something (film, series, game, book), from the
  //             lazy calendar-culture.js. Its kinds can be switched off one by one. Days where a
  //             backlog was logged in one sitting are not in the file (see build-data.js).
  // Marks are drawn as a second pass over only the marked days (a few hundred elements, no pointer
  // events), so the 6,000-cell loop is untouched and the default view renders exactly as before.
  const [markGigs, setMarkGigs] = React.useState(false);
  const [markCult, setMarkCult] = React.useState(false);
  const [cultOff, setCultOff] = React.useState([]);      // kind indexes switched off
  const [alsoAll, setAlsoAll] = React.useState(false);   // the popup's "also that period" list, opened
  const [cultScore, setCultScore] = React.useState(false); // Culture: only entries whose soundtrack has been played
  const [mixHover, setMixHover] = React.useState(null);  // the year column under the pointer: { y, left, top }
  const [cultData, setCultData] = React.useState(window.ROTATION_CAL_CULTURE || null);
  React.useEffect(() => {
    if (!markCult || cultData) return;
    return window.ensureShard("calendar-culture.js", "ROTATION_CAL_CULTURE", () => setCultData(window.ROTATION_CAL_CULTURE || null));
  }, [markCult]);
  // show nights: date → { date, venues, acts (most-played first) }. A show known only to its month
  // (date "2025-05") has no day to ring and is left out — Date.parse would happily call it the 1st.
  const gigDays = React.useMemo(() => {
    const m = new Map();
    for (const g of ((R.GIGS && R.GIGS.gigs) || [])) {
      if (!g.date || g.date.length !== 10) continue;
      let e = m.get(g.date); if (!e) m.set(g.date, e = { date: g.date, venues: [], acts: [] });
      e.acts.push(g);
      if (g.venue && !e.venues.includes(g.venue)) e.venues.push(g.venue);
    }
    for (const e of m.values()) e.acts.sort((a, b) => (b.plays || 0) - (a.plays || 0));
    return m;
  }, []);
  const cultDays = React.useMemo(() => {
    const m = new Map(); if (!markCult || !cultData) return m;
    const sc = cultData.sc || {};
    for (const it of cultData.items) {
      if (cultOff.includes(it[1]) || (cultScore && !(sc[it[4]] && sc[it[4]].p))) continue;
      const a = m.get(it[0]); if (a) a.push(it); else m.set(it[0], [it]);
    }
    return m;
  }, [markCult, cultData, cultOff, cultScore]);
  // year → [[dayIndex, { g, c }]…] for the marked days only
  const marks = React.useMemo(() => {
    if (!cal || (!markGigs && !cultDays.size)) return null;
    const out = {};
    const put = (date, k, v) => {
      const y = +date.slice(0, 4), Y = cal.byYear[y]; if (!Y) return;
      const d = Math.round((Date.parse(date + "T00:00:00Z") - Date.UTC(y, 0, 1)) / 86400e3); if (!(d >= 0 && d < Y.counts.length)) return;
      const M = out[y] || (out[y] = new Map()), e = M.get(d) || {}; e[k] = v; M.set(d, e);
    };
    if (markGigs) for (const date of gigDays.keys()) put(date, "g", 1);
    const sc = (cultData && cultData.sc) || {};
    for (const [date, a] of cultDays) { put(date, "c", a.length); if (a.some(it => sc[it[4]] && sc[it[4]].p)) put(date, "s", 1); }
    const res = {}; for (const y in out) res[y] = [...out[y].entries()];
    return res;
  }, [cal, markGigs, gigDays, cultDays, cultData]);
  // WHAT THE OVERLAYS FOUND (2026-12-16, Fuad: "it's deprived of insights… soundtracks linked, or
  // what I was listening to after I watched or played something"). A mark says something happened;
  // these say what it did to the listening. One sentence per overlay, counted from the same rows
  // the marks are drawn from, so a claim can never outrun what is on the grid.
  //   gigs    — acts with enough plays either side of the show to tell (10+, window closed): how
  //             many got more plays the month after than the month before; how many were seen
  //             before they were ever played.
  //   culture — entries with a soundtrack that has been played: first played after watching, or
  //             already in rotation; and how many more were scored by someone in the library.
  const overlayFacts = React.useMemo(() => {
    const out = {};
    if (markGigs) {
      let m = 0, up = 0, pre = 0;
      for (const g of gigDays.values()) for (const a of g.acts) {
        if (a.preFan) pre++;
        if (a.b30 === undefined || a.wo || a.b30 + a.a30 < 10) continue;
        m++; if (a.a30 > a.b30) up++;
      }
      out.gig = { m, up, pre };
    }
    if (markCult && cultData && cultData.sc) {
      let n = 0, after = 0, soon = 0, before = 0, un = 0;
      for (const it of cultData.items) {
        const e = cultData.sc[it[4]]; if (!e) continue;
        if (!e.p) { un++; continue; }
        n++; if (e.g === undefined) continue;
        if (e.g >= 0) { after++; if (e.g <= 30) soon++; } else before++;
      }
      out.cult = { n, after, soon, before, un };
    }
    return out;
  }, [markGigs, markCult, gigDays, cultData]);
  // THE DAY TIP (2026-12-16, Fuad: the readout "does show when you're scrolled at the top but not
  // when you scroll down towards the bottom, it might be worth having a popup… when hovering over
  // the squares"). The grid is seventeen years tall and the readout line sits above it, so most
  // hovers were answered off screen. The tip says the same things as that line — the date, the
  // plays, who led, what the lens and the overlays have to say — beside the cell itself. It is
  // fixed-positioned from the cell's rect captured on pointerenter (mouse only), ignores the
  // pointer, and FOLLOWS ITS CELL THROUGH A SCROLL.
  // (First version captured the cell's rect on pointerenter and dropped the tip on scroll. Driven
  // with a real wheel that failed at the one thing it was for: scroll down while pointing at the
  // grid and the tip vanished, and it did not come back until the pointer crossed into another
  // cell — a browser sends no new pointerenter for the cell it is already on. Fuad, same day:
  // "the day tip on hover does not seem to really work".)
  // So the tip keeps the cell ELEMENT, not a rect, and is positioned straight on the DOM from that
  // element's live rect: after every render (layout effect, before paint) and on every scroll,
  // with no state change — a scroll costs one getBoundingClientRect, not a re-render of the grid.
  const hoverEl = React.useRef(null), tipRef = React.useRef(null);
  const tipOn = !!(hover && hover.tip);
  const placeTip = () => {
    const el = hoverEl.current, t = tipRef.current; if (!el || !t) return;
    const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, below = r.top < 200;
    t.style.left = Math.max(160, Math.min(r.left + r.width / 2, vw - 160)) + "px";
    t.style.top = (below ? r.bottom + 9 : r.top - 9) + "px";
    if (below) t.setAttribute("data-below", "true"); else t.removeAttribute("data-below");
    // a cell scrolled under the header or off the bottom takes its tip with it
    t.style.visibility = r.bottom < 70 || r.top > vh - 20 ? "hidden" : "visible";
  };
  React.useLayoutEffect(() => { if (tipOn) placeTip(); });
  React.useEffect(() => {
    if (!tipOn) return;
    window.addEventListener("scroll", placeTip, true); window.addEventListener("resize", placeTip);
    return () => { window.removeEventListener("scroll", placeTip, true); window.removeEventListener("resize", placeTip); };
  }, [tipOn]);
  // the year box follows the pointer's column and must not outlive it: a scroll, or a tap anywhere
  // off the column on a touch screen (where nothing ever "leaves"), puts it away
  React.useEffect(() => {
    if (!mixHover) return;
    const off = (e) => { if (e.type === "pointerdown" && e.target && e.target.closest && e.target.closest(".tl-yr")) return; setMixHover(null); };
    window.addEventListener("scroll", off, true); window.addEventListener("pointerdown", off, true);
    return () => { window.removeEventListener("scroll", off, true); window.removeEventListener("pointerdown", off, true); };
  }, [!!mixHover]);

  // audit B2 2026-09-22 (4.4): calendar.js was injected with no onerror, so a 404 left this view
  // on "loading the calendar…" forever. ensureShard settles either way and calGone turns the
  // spinner into an honest empty state.
  React.useEffect(() => window.ensureShard("calendar.js", "ROTATION_CAL", () => {
    const C = window.ROTATION_CAL; if (C) setCal(C); else setCalGone(true);
  }), []);
  // audit B2 2026-09-22: one canonical tag shared with the Overview rail. It also closes a real
  // hole — when the tag already existed the old code attached nothing at all, so a second caller
  // arriving after the load event had fired waited forever; ensureShard replays the outcome.
  const ensureDetail = () => { window.ensureShard("calendar-detail.js", "ROTATION_CAL_DETAIL", () => setDetail(window.ROTATION_CAL_DETAIL || null)); };
  const avg = React.useMemo(() => { const ks = ["energy", "valence", "acoustic", "tempo", "dance", "instr"]; return ks.map(k => R.ARTISTS.reduce((s, x) => s + x.audio[k], 0) / R.ARTISTS.length); }, []);
  // selected period → ms range, for highlighting cells cheaply. MUST be above the early return
  // below (otherwise the hook count changes once the calendar loads → React crash).
  const selRange = React.useMemo(() => {
    // A custom clip from the barcode strip wins — same [startMs,endMs] inclusive contract
    // the heatmap consumes below (cms >= selRange[0] && cms <= selRange[1]).
    if (customRange) return customRange;
    if (!sel) return null;
    if (gran === "month") { const [y, m] = sel.split("-").map(Number); return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1) - 86400e3]; }
    const start = new Date(sel + "T00:00:00Z").getTime();
    return gran === "week" ? [start, start + 6 * 86400e3] : [start, start];
  }, [sel, gran, customRange]);

  // aggregateDays — merge detail.day entries for every day inside [startMs,endMs] inclusive into
  // ONE pseudo-period (top artists/albums/songs id-joined + summed, DNA weight-averaged by each
  // day's t). This is the DEEP construction: the stored month/week periods cap their lists (6
  // artists / 5 albums / 10 songs), but the union of a period's days runs far deeper (a real month
  // → ~70 artists / ~130 songs). Used by BOTH the scrubbed range overview AND — for depth parity —
  // a picked day/week/month (see periodDeep below). Returns null if day data isn't loaded yet.
  const aggregateDays = React.useCallback((startMs, endMs) => {
    if (!detail || !detail.day) return null;
    const entries = [];
    for (let ms = startMs; ms <= endMs; ms += 86400e3) {
      const key = new Date(ms).toISOString().slice(0, 10);
      const p = detail.day[key];
      if (p) entries.push(p);
    }
    if (!entries.length) return { t: 0, n: 0, a: [], al: [], s: [], d: [0, 0, 0, 0, 0, 0] };
    return { ...mergeBreakdowns(entries), n: entries.length };
  }, [detail]);

  // Range overview: aggregate the committed range's days. Re-runs when rangeCommit changes (commit
  // fires on pointer-up / year-click, not per-move) or when detail finishes loading.
  const rangePeriod = React.useMemo(() => {
    if (!rangeCommit) return null;
    return aggregateDays(rangeCommit[0], rangeCommit[1]);
  }, [rangeCommit, aggregateDays]);

  // Depth parity with the scrub path: a picked day/week/month is treated as a programmatic range
  // over that period, aggregated from detail.day the SAME way the barcode scrub aggregates a
  // clipped range (aggregateDays) — so "show more" runs the same distance for a picked month as for
  // that month scrubbed (stored periods cap at 6/5/10; the day-union runs ~10× deeper). Mirrors the
  // earlier selRange unification for the Rhythm rail. Consumed by `P` below (where hour-filtering,
  // month-only, still uses the stored period's per-hour sub-breakdowns). These MUST be hooks and
  // live ABOVE the `if (!cal)` early return — otherwise the hook count shifts when calendar.js
  // lazy-loads (React #310, the crash this file's other notes warn about).
  const periodRange = React.useMemo(() => {
    if (!sel) return null;
    if (gran === "month") { const [y, m] = sel.split("-").map(Number); return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1) - 86400e3]; }
    const start = new Date(sel + "T00:00:00Z").getTime();
    return gran === "week" ? [start, start + 6 * 86400e3] : [start, start];
  }, [sel, gran]);
  const periodDeep = React.useMemo(() => {
    if (!periodRange) return null;
    return aggregateDays(periodRange[0], periodRange[1]);
  }, [periodRange, aggregateDays]);

  const MON = window.MON;
  const MONF = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dateOf = (y, d) => new Date(Date.UTC(y, 0, 1) + d * 86400e3);
  const fmtDate = (dt) => dt.getUTCDate() + " " + MON[dt.getUTCMonth()] + " " + dt.getUTCFullYear();
  const keyFor = (g, dt) => { const iso = dt.toISOString().slice(0, 10); if (g === "day") return iso; if (g === "month") return iso.slice(0, 7); const dow = (dt.getUTCDay() + 6) % 7; return new Date(dt.getTime() - dow * 86400e3).toISOString().slice(0, 10); };

  // song→album cover lookup (media-index, lazy). These hooks MUST sit above the `if (!cal)`
  // early return below — hooks after it change the hook count when calendar.js lazy-loads,
  // which is exactly React error #310 (crashed the view on first visit until 2026-07-17).
  const [mediaReady, setMediaReady] = React.useState(!!window.ROTATION_MEDIA);
  // audit B2 2026-09-22 — media-index.js was injected from ten sites under four ids; this was
  // "media-index-js". One tag now, so a Calendar visit during the Overview map's in-flight fetch
  // piggybacks instead of re-parsing ~8 MB.
  React.useEffect(() => window.ensureShard("media-index.js", "ROTATION_MEDIA", () => setMediaReady(true)), []);
  const songAlbumCover = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.tracks || !M.albums || !M.artists) return {};
    const out = {};
    for (const t of M.tracks) {
      const cover = M.albums[t[3]] && M.albums[t[3]][6];
      if (cover) out[t[0] + "\x00" + M.artists[t[1]]] = cover;
    }
    return out;
  }, [detail, mediaReady]);
  const albumCoverMap = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.albums || !M.artists) return {};
    const out = {};
    for (const al of M.albums) if (al[6]) out[al[0] + "\x00" + M.artists[al[1]]] = al[6];
    return out;
  }, [detail, mediaReady]);

  if (!cal) return (
    <div className="r-view">
      <div className="r-viewhead r-headbare"><div><div className="r-kicker">Time</div>{/* <h1 className="r-title">Every <em>day</em><span className="dot">.</span></h1> */}</div></div>
      <div style={{ padding: 40, color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 12 }}>{calGone ? "the calendar data isn’t available right now." : "loading the calendar…"}</div>
    </div>
  );

  const cell = 9, gap = 2, step = cell + gap, leftPad = 40, topPad = 26, yearGap = 12, rowH = 7 * step;
  const max = cal.max || 1;
  const color = (c) => c <= 0 ? "var(--bg-3)" : `oklch(${(0.3 + (c / max) * 0.5).toFixed(3)} ${(0.04 + (c / max) * 0.13).toFixed(3)} var(--acc-h))`;
  const years = cal.years;
  const mixW = (lens === "genre" && G) || (lens === "theme" && TH) || S ? 16 : 0;   // the per-year mix column a lens adds at the row's end
  const W = leftPad + 53 * step + 6 + mixW;
  const H = topPad + years.length * (rowH + yearGap);

  // clicking a calendar cell EXITS any scrolling-timeline range (customRange/rangeCommit) and selects
  // that specific day/week/month at the current granularity — so a range no longer traps you (Fuad
  // 2026-07-15: previously only the ✕ could clear it). Keep the current pane (track DNA across days).
  const pick = (y, d) => { setCustomRange(null); setRangeCommit(null); const k = keyFor(gran, dateOf(y, d)); setSel(k); ensureDetail(); };

  const hov = hover ? { date: fmtDate(dateOf(hover.y, hover.d)), count: hover.count, top: hover.top } : null;
  // ── lens helpers ──
  const kfmt = (n) => (n >= 10000 ? Math.round(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n));
  const genreOn = lens === "genre" && !!G, themeOn = lens === "theme" && !!TH, lensOn = genreOn || themeOn || !!S;
  // what the active lens has to say about one day — appended to the hover readout
  const lensNote = (y, d) => {
    if (S) return S.note(y, d);
    if (themeOn) {
      const Y = TH.D.byYear[y], t = Y && Y.t[d]; if (!t) return { hue: null, txt: "none of it read" };
      if (gTheme != null) { let v = 0; for (let i = 0; i < t.length; i += 2) if (t[i] === gTheme) v = t[i + 1]; return { hue: TH.hueOf(gTheme), txt: v ? TH.names[gTheme] + " on " + v + " of " + Y.r[d] + " read plays (" + Math.round(v / (Y.r[d] || 1) * 100) + "%)" : "no " + TH.names[gTheme] }; }
      return { hue: TH.hueOf(t[0]), txt: TH.names[t[0]] + " leads · " + Y.r[d] + " of " + cal.byYear[y].counts[d] + " read" };
    }
    if (!genreOn) return null;
    const Y = G.LD.byYear[y]; const f = Y && Y.f[d]; if (!f) return null;
    let tot = 0; for (let i = 1; i < f.length; i += 2) tot += f[i];
    if (gSub != null) { const sb = Y.s[d]; let v = 0; if (sb) for (let i = 0; i < sb.length; i += 2) if (sb[i] === gSub) v = sb[i + 1]; return { hue: R.SUBS[gSub].hue, txt: v ? v + " " + R.SUBS[gSub].name : "no " + R.SUBS[gSub].name }; }
    if (gFam != null) { let v = 0; for (let i = 0; i < f.length; i += 2) if (f[i] === gFam) v = f[i + 1]; const F = famBy.get(gFam) || {}; return { hue: F.hue, txt: v ? v + " " + F.family + " (" + Math.round(v / tot * 100) + "%)" : "no " + F.family }; }
    const F = famBy.get(f[0]) || {}; const sb = Y.s[d];
    return { hue: F.hue, txt: Math.round(f[1] / tot * 100) + "% " + F.family + (sb && R.SUBS[sb[0]] ? " · " + R.SUBS[sb[0]].name : "") };
  };
  // ── overlay helpers ──
  const CULT_VERB = ["watched", "watched", "played", "read"];
  const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);
  const span3 = (days) => { const n = Math.abs(days); return n < 60 ? n + " days" : n < 730 ? Math.round(n / 30.4) + " months" : (n / 365.25).toFixed(n < 3650 ? 1 : 0).replace(/\.0$/, "") + " years"; };
  // an entry's soundtrack, as one clause: who, how much, and WHEN against the day it was watched
  const scLine = (e, verb) => {
    if (!e) return null;
    if (!e.p) return "scored by " + e.a + ", " + fmt(e.ap) + " plays in your library — this soundtrack " + (e.sp ? "only " + (e.sp === 1 ? "once" : "twice") : "never") + " among them";
    const head = "its soundtrack, " + e.a + ": " + fmt(e.p) + " plays";
    if (e.g === undefined) return head;
    if (e.g < -30) return head + " — first played " + span3(e.g) + " before you " + verb + " it";
    if (e.g < 0) return head + " — already playing it the month before (" + e.b + ")";
    if (e.g <= 30) return head + " — first played " + (e.g === 0 ? "the same day" : e.g === 1 ? "the next day" : e.g + " days later") + ", " + e.f + " in the month after";
    return head + " — first played " + span3(e.g) + " later";
  };
  // what was playing that day and the two after: [total, artist, plays, firstHeard, …]
  const thenRows = (iso) => { const t = cultData && cultData.then && cultData.then[iso]; if (!t) return null; const r = []; for (let i = 1; i < t.length; i += 3) r.push({ name: t[i], n: t[i + 1], fresh: !!t[i + 2] }); return r; };
  // one act's show, as a clause: plays the month before → after, and what of the set was known
  const gigLine = (a) => {
    const bits = [];
    if (a.b30 !== undefined && (a.b30 + a.a30 > 0 || a.plays > 0)) bits.push(a.wo ? a.b30 + " plays the month before, " + a.a30 + " since" : a.b30 + " plays the month before → " + a.a30 + " the month after");
    if (a.songCount && a.knownCount) bits.push("knew " + a.knownCount + " of the " + a.songCount + " songs played");
    if (a.preFan) bits.push("seen before you ever played them");
    return bits.length ? bits.join(" · ") : null;
  };
  // what the overlays have to say about one day — appended to the hover readout
  const markNote = (y, d, block) => {
    if (!markGigs && !markCult) return null;
    const iso = isoOf(Date.UTC(y, 0, 1) + d * 86400e3), g = markGigs ? gigDays.get(iso) : null, c = markCult ? cultDays.get(iso) : null;
    if (!g && !c) return null;
    return <>
      {g ? <span className="tl-note-gig">{block ? <span className="tl-ring" /> : " · "}saw {g.acts.slice(0, 2).map(a => a.artist).join(", ")}{g.acts.length > 2 ? " +" + (g.acts.length - 2) : ""}{g.venues[0] ? " at " + g.venues[0] : ""}
        {(() => { const a = g.acts.find(x => x.b30 !== undefined && x.b30 + x.a30 >= 5); return a ? <i> — {a.artist}: {a.b30} plays the month before, {a.a30} {a.wo ? "since" : "after"}</i> : null; })()}</span> : null}
      {c ? <span className="tl-note-cult">{block ? <span className="tl-dot" /> : " · "}{CULT_VERB[c[0][1]]} {c[0][2]}{c.length > 1 ? " +" + (c.length - 1) : ""}
        {(() => {
          const hit = c.find(it => cultData.sc && cultData.sc[it[4]] && cultData.sc[it[4]].p);
          if (hit) return <i> — {c.length > 1 ? hit[2] + ": " : ""}{scLine(cultData.sc[hit[4]], CULT_VERB[hit[1]])}</i>;
          const t = thenRows(iso);
          return t ? <i> — then mostly {t.slice(0, 2).map(r => r.name + (r.fresh ? " (first heard)" : "")).join(", ")}</i> : null;
        })()}</span> : null}
    </>;
  };
  // gigs and Culture entries inside a [startMs, endMs] window, in date order — the popup's list
  const marksIn = (startMs, endMs) => {
    const a = isoOf(startMs), b = isoOf(endMs), rows = [];
    if (markGigs) for (const [date, g] of gigDays) if (date >= a && date <= b) rows.push({ date, gig: g });
    if (markCult) for (const [date, list] of cultDays) if (date >= a && date <= b) for (const it of list) rows.push({ date, it });
    return rows.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.gig ? -1 : 1)));
  };
  const dayLabel = (iso) => +iso.slice(8, 10) + " " + MON[+iso.slice(5, 7) - 1];
  // the family mix of any [startMs, endMs] window, heaviest first — the popup's strip
  const mixOf = (startMs, endMs) => {
    if (S) { const p = S.period(startMs, endMs); return p ? { scalar: true, txt: p.txt, sub: p.sub, hue: S.hue } : null; }
    if (themeOn) {
      // widths share out the theme plays; the percentages are of READ plays, so they sum past 100
      const m = new Map(); let tot = 0, read = 0;
      for (let ms = startMs; ms <= endMs; ms += 86400e3) {
        const dt = new Date(ms), y = dt.getUTCFullYear(), Y = TH.D.byYear[y]; if (!Y) continue;
        const d = Math.round((ms - Date.UTC(y, 0, 1)) / 86400e3), t = Y.t[d]; if (!t) continue;
        read += Y.r[d];
        for (let i = 0; i < t.length; i += 2) { m.set(t[i], (m.get(t[i]) || 0) + t[i + 1]); tot += t[i + 1]; }
      }
      return tot ? { tot, den: read, sel: gTheme, pick: (i) => setGTheme(gTheme === i ? null : i), read,
        rows: [...m.entries()].sort((a, b) => b[1] - a[1]).map(([i, n]) => ({ i, n, family: TH.names[i], hue: TH.hueOf(i) })) } : null;
    }
    if (!genreOn) return null;
    const m = new Map(); let tot = 0;
    for (let ms = startMs; ms <= endMs; ms += 86400e3) {
      const dt = new Date(ms), y = dt.getUTCFullYear(), Y = G.LD.byYear[y]; if (!Y) continue;
      const f = Y.f[Math.round((ms - Date.UTC(y, 0, 1)) / 86400e3)]; if (!f) continue;
      for (let i = 0; i < f.length; i += 2) { m.set(f[i], (m.get(f[i]) || 0) + f[i + 1]); tot += f[i + 1]; }
    }
    return tot ? { tot, den: tot, sel: gFam, pick: (i) => { setGSub(null); setGFam(gFam === i ? null : i); },
      rows: [...m.entries()].sort((a, b) => b[1] - a[1]).map(([i, n]) => ({ ...(famBy.get(i) || {}), i, n })) } : null;
  };
  // does this row belong to what is isolated? (always true with nothing isolated)
  //   genre — the artist's primary family / subgenre.
  //   theme — a SONG row (title given) must itself carry the theme; an artist or album row is kept
  //           when that artist has any song that does. Until theme-songs.js lands nothing is hidden.
  const lensKeep = (name, title) => {
    if (S) return S.kind === "artist" ? R.slug(name) === S.slug : true;
    if (themeOn) {
      if (gTheme == null || !themeKeep) return true;
      const a = R.slug(name);
      return title != null ? themeKeep.songs.has(a + "~" + R.slug(title)) : themeKeep.artists.has(a);
    }
    if (!genreOn || (gFam == null && gSub == null)) return true;
    const id = R.slug(name), rec = (R.expById && R.expById[id]) || R.byId[id]; if (!rec) return !R.expById;   // before the deferred payload lands nothing can be judged, so nothing is hidden
    if (gSub != null) return !!(rec.s && rec.s[0] === gSub);
    return (rec.fm && rec.fm.length ? rec.fm[0] : rec.fam) === gFam;
  };
  const lensFilterLabel = S ? (S.kind === "artist" ? S.name : null) : themeOn ? (gTheme != null ? TH.names[gTheme] : null)
    : genreOn && (gFam != null || gSub != null) ? (gSub != null ? R.SUBS[gSub].name : (famBy.get(gFam) || {}).family) : null;
  const NM = detail && detail.names;
  const selArr = selHours.size ? [...selHours].sort((a, b) => a - b) : null;
  const period = (detail && sel) ? (detail[gran] || {})[sel] : null;
  const P = (gran === "month" && selArr && period && period.h)
    ? mergeHours(period, selArr)
    // Deep lists from the day-union, but keep the stored period's headline t/n (true period totals;
    // the day-union can undercount days that fell below the detail threshold) when we have them.
    : ((periodDeep && periodDeep.t) ? (period ? { ...periodDeep, t: period.t, n: period.n } : periodDeep) : period);
  const selLabel = sel ? (gran === "day" ? fmtDate(new Date(sel + "T00:00:00Z")) : gran === "week" ? "Week of " + fmtDate(new Date(sel + "T00:00:00Z")) : MONF[+sel.split("-")[1] - 1] + " " + sel.split("-")[0]) : "";
  const aRow = ([i, p]) => ({ name: NM[i], plays: p });
  const iRow = ([t, a, p]) => ({ title: NM[t], artist: NM[a], plays: p });
  // (song→album cover hooks live ABOVE the `if (!cal)` early return — see note there)

  // Unified panel state: a committed range takes priority over a period `sel`. Both feed the same
  // DraggablePanel markup. `panelKind` labels the overview; `panelP` is the merged pseudo-period.
  const rangeOpen = !!rangeCommit;
  const panelOpen = rangeOpen || !!sel;
  const panelKind = rangeOpen ? "range" : gran;
  const panelP = rangeOpen ? rangePeriod : P;
  const rangeLbl = rangeCommit ? fmtDate(new Date(rangeCommit[0])) + " → " + fmtDate(new Date(rangeCommit[1])) : "";
  const panelLabel = rangeOpen ? rangeLbl : selLabel;
  const panelTitle = rangeOpen ? ("range overview · " + rangeLbl) : (gran + " overview" + (selLabel ? " · " + selLabel : ""));
  // closing the panel clears the range too (✕ on the pane); a plain period close just clears sel.
  const closePanel = () => { if (rangeOpen) { setRangeCommit(null); setCustomRange(null); setSelYear(null); } else setSel(null); };

  return (
    <div className="r-view tv-page">
      {/* title hidden (Fuad 2026-08-20); .r-headbare closes the gap it leaves. */}
      <div className="r-viewhead r-headbare">
        <div>
          <div className="r-kicker">Time · {years[0]}—{years[years.length - 1]} · {fmt(max)} in a single day</div>
          {/* <h1 className="r-title">Every <em>day</em><span className="dot">.</span></h1> */}
        </div>
      </div>

      {/* LENS BAR (2026-12-16) — pills in the Gigs genre-filter idiom, squared: a small hue swatch,
          a name, a count. First row picks the lens; in Genre the second row is the families
          (heaviest first) and picking one unfolds its subgenres underneath, the way a genre pick
          unfolds on Gigs. The default lens is first and is what the page opens on. */}
      <div className="tl-lens">
        <div className="tl-pills tl-lensrow">
          <span className="tl-cap">colour the days by</span>
          {[["plays", "Plays", "var(--acc-h)"], ["genre", "Genre", 285], ["theme", "Themes", 35], ["artist", "Artist", 330], ["fresh", "New", 150], ["sound", "Sound", 30], ["age", "Age", 200]].map(([k, l, h]) => (
            <button key={k} className="tl-pill" data-on={lens === k} onClick={() => pickLens(k)} style={{ "--th": h }}>
              <span className="tl-sq" />{l}
            </button>
          ))}
          <span className="tl-cap tl-cap-2">mark</span>
          <button className="tl-pill tl-mark" data-on={markGigs} onClick={() => setMarkGigs(v => !v)} style={{ "--th": 95 }}
            title="ring the nights a show was seen">
            <span className="tl-ring" />Gigs<span className="tl-n">{gigDays.size}</span>
          </button>
          <button className="tl-pill tl-mark" data-on={markCult} onClick={() => setMarkCult(v => !v)} style={{ "--th": 215 }}
            title="dot the days Culture logged a film, series, game or book">
            <span className="tl-dot" />Culture{cultData ? <span className="tl-n">{kfmt(cultData.items.length)}</span> : null}
          </button>
          {(lens === "genre" && !lensData) || (lens === "theme" && !themeData) || ((lens === "fresh" || lens === "sound" || lens === "age") && !dayData) || (lens === "artist" && !adData) || (markCult && !cultData) ? <span className="tl-cap">loading…</span> : null}
          {lensFilterLabel && !S ? <button className="tl-clear" onClick={() => { setGFam(null); setGSub(null); setGTheme(null); }}>{themeOn ? "show all themes" : "show all genres"}</button> : null}
        </div>
        {lens === "sound" && S ? (
          <div className="tl-pills tl-cats">
            {[["e", "energy", 30], ["v", "mood", 95], ["dn", "danceable", 330], ["ac", "acoustic", 140]].map(([k, l, h]) => (
              <button key={k} className="tl-pill" data-on={sAxis === k} onClick={() => setSAxis(k)} style={{ "--th": h }}><span className="tl-sq" />{l}</button>
            ))}
          </div>
        ) : null}
        {lens === "artist" && adData ? (
          <div className="tl-pills tl-cats tl-artist">
            <input className="tl-in" type="search" value={aQuery} placeholder="type an artist…" aria-label="look up an artist" onChange={(e) => setAQuery(e.target.value)} />
            {(() => {
              const qq = aQuery.trim().toLowerCase();
              const hits = (qq ? aPool.filter(a => a.name.toLowerCase().includes(qq)) : aPool).slice(0, 10);
              // the looked-up artist always stays on the row, so the selection is never invisible
              const cur = aPool.find(a => a.slug === curArtist), list = cur && !hits.some(a => a.slug === cur.slug) ? [cur, ...hits.slice(0, 9)] : hits;
              return list.length ? list.map(a => (
                <button key={a.slug} className="tl-pill" data-on={curArtist === a.slug} onClick={() => setLArtist(a.slug)} style={{ "--th": a.hue }}>
                  <span className="tl-sq" />{a.name}<span className="tl-n">{kfmt(a.plays)}</span>
                </button>
              )) : <span className="tl-cap">no artist with 100+ plays matches</span>;
            })()}
            <span className="tl-cap">{aPool.length} artists with 100+ plays</span>
          </div>
        ) : null}
        {S ? <p className="tl-claim"><span className="tl-sq" style={{ background: "oklch(0.70 0.14 " + S.hue + ")" }} />{S.claim}</p> : null}
        {themeOn && (
          <div className="tl-pills tl-cats">
            {TH.themes.map(t => (
              <button key={t.i} className="tl-pill" data-on={gTheme === t.i} data-dim={gTheme != null && gTheme !== t.i}
                onClick={() => setGTheme(gTheme === t.i ? null : t.i)} style={{ "--th": t.hue }}
                title={fmt(t.n) + " plays of songs that carry it"}>
                <span className="tl-sq" />{t.name}<span className="tl-n">{kfmt(t.n)}</span>
              </button>
            ))}
          </div>
        )}
        {genreOn && (
          <>
            <div className="tl-pills tl-cats">
              {G.fams.map(f => (
                <button key={f.i} className="tl-pill" data-on={gFam === f.i} data-dim={gFam != null && gFam !== f.i} data-grey={f.grey || undefined}
                  onClick={() => { setGSub(null); setGFam(gFam === f.i ? null : f.i); }} style={{ "--th": f.hue }}
                  title={fmt(f.n) + " plays across the calendar"}>
                  <span className="tl-sq" />{f.name}<span className="tl-n">{kfmt(f.n)}</span>
                </button>
              ))}
            </div>
            <div className="tl-subwrap" data-open={gFam != null || undefined} aria-hidden={gFam == null}>
              <div className="tl-pills tl-subs">
                {(gFam != null ? G.subsOf(gFam) : []).map(sb => (
                  <button key={sb.i} className="tl-pill" data-sm="true" data-on={gSub === sb.i} data-dim={gSub != null && gSub !== sb.i}
                    onClick={() => setGSub(gSub === sb.i ? null : sb.i)} style={{ "--th": sb.hue }} title={fmt(sb.n) + " plays"}>
                    <span className="tl-sq" />{sb.name}<span className="tl-n">{kfmt(sb.n)}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {markCult && cultData && (
          <div className="tl-pills tl-kinds">
            <span className="tl-cap">culture</span>
            {cultData.kinds.map((k, i) => {
              const n = cultData.items.reduce((a, it) => a + (it[1] === i ? 1 : 0), 0), on = !cultOff.includes(i);
              return (
                <button key={k} className="tl-pill" data-sm="true" data-on={on} data-dim={!on} style={{ "--th": 215 }}
                  onClick={() => setCultOff(on ? [...cultOff, i] : cultOff.filter(x => x !== i))}>
                  <span className="tl-dot" />{k === "series" ? "series" : k + "s"}<span className="tl-n">{kfmt(n)}</span>
                </button>
              );
            })}
            {overlayFacts.cult && overlayFacts.cult.n ? (
              <button className="tl-pill" data-sm="true" data-on={cultScore} style={{ "--th": "var(--acc-h)" }} onClick={() => setCultScore(v => !v)}
                title="only the entries whose soundtrack you have played">
                <span className="tl-dot tl-dot-s" />soundtrack played<span className="tl-n">{overlayFacts.cult.n}</span>
              </button>
            ) : null}
            {cultData.bulkDays ? <span className="tl-cap" title={fmt(cultData.bulkItems) + " entries logged on those days"}>{cultData.bulkDays} backlog-logging days left unmarked</span> : null}
          </div>
        )}
        {/* what the overlays found — one sentence each, counted from the rows the marks are drawn from */}
        {overlayFacts.gig && overlayFacts.gig.m >= 5 ? (
          <p className="tl-claim"><span className="tl-ring" />
            After <b>{overlayFacts.gig.up}</b> of the <b>{overlayFacts.gig.m}</b> shows where the plays are there to tell, the act got more of them in the month after than the month before
            {overlayFacts.gig.pre ? <> — and <b>{overlayFacts.gig.pre}</b> {overlayFacts.gig.pre === 1 ? "act was" : "acts were"} seen before you had ever played them</> : null}.
          </p>
        ) : null}
        {overlayFacts.cult && overlayFacts.cult.n ? (
          <p className="tl-claim"><span className="tl-dot tl-dot-s" />
            <b>{overlayFacts.cult.n}</b> of these have a soundtrack you have played: <b>{overlayFacts.cult.after}</b> you first played after watching
            {overlayFacts.cult.soon ? <> (<b>{overlayFacts.cult.soon}</b> within a month)</> : null}, <b>{overlayFacts.cult.before}</b> were already in rotation
            {overlayFacts.cult.un ? <>. Another <b>{overlayFacts.cult.un}</b> were scored by someone in your library, the soundtrack itself barely or never played</> : null}.
            <span className="tl-claim-x"> Hover a dot for what you played in the days after.</span>
          </p>
        ) : null}
      </div>

      <div className="cal-detail">
        {hov
          ? <><b style={{ color: "var(--ink)" }}>{hov.date}</b>{hov.count ? <> · {fmt(hov.count)} plays{hov.top ? <> — mostly <span className="cal-art" onClick={() => go("artist", R.slug(hov.top[0]))}>{hov.top[0]}</span> ({hov.top[1]})</> : null}{(() => { const n = hover ? lensNote(hover.y, hover.d) : null; return n ? <span style={{ color: "oklch(0.80 0.12 " + (n.hue != null ? n.hue : 265) + ")" }}> · {n.txt}</span> : null; })()}</> : <span style={{ color: "var(--ink-faint)" }}> · quiet</span>}{hover ? markNote(hover.y, hover.d) : null}</>
          : <span style={{ color: "var(--ink-faint)" }}>
              {/* the gesture this reader actually has (audit B6, 2026-09-22) — on a phone there is
                  no hover, and tapping a day now fills this same line in. */}
              <span className="r-fine">hover a day, or click to open the {gran} overview below…</span>
              <span className="r-coarse">tap a day to read it — and to open the {gran} overview below…</span>
            </span>}
      </div>

      {/* THE YEAR BOX (2026-12-16, Fuad: "a hover popup when hovered over the vertical bar showing
          the breakdown of genres or themes"). The column says a year's mix in 77 pixels; the box
          says it in words and numbers: who led, who moved most against the year before, then every
          block with its share and its change. Fixed-positioned beside the column, pointer-events
          none, so it can never sit between the pointer and the thing it describes. */}
      {tipOn ? (() => {
        const ln = hover.count ? lensNote(hover.y, hover.d) : null;
        return (
          <div className="tl-tip" ref={tipRef}>
            <div className="tl-tip-h"><b>{fmtDate(dateOf(hover.y, hover.d))}</b><span>{hover.count ? fmt(hover.count) + (hover.count === 1 ? " play" : " plays") : "quiet"}</span></div>
            {hover.count && hover.top ? <div className="tl-tip-l">mostly <b>{hover.top[0]}</b>{hover.top[1] ? " (" + hover.top[1] + ")" : ""}</div> : null}
            {ln ? <div className="tl-tip-l" style={{ color: "oklch(0.82 0.12 " + (ln.hue != null ? ln.hue : 265) + ")" }}>{ln.txt}</div> : null}
            {markNote(hover.y, hover.d, true)}
          </div>
        );
      })() : null}
      {mixHover && mixW ? (() => {
        if (S) {
          const y = mixHover.y, v = S.yv[y], pv = S.yv[y - 1], ms = S.mv[y] || [], M = window.MON;
          let pk = -1; ms.forEach((m, i) => { if (m != null && m > 0 && (pk < 0 || m > ms[pk])) pk = i; });
          const vw = window.innerWidth, vh = window.innerHeight, BW = Math.min(300, vw - 16), fitsRight = mixHover.right + 14 + BW <= vw - 8;
          const left = fitsRight ? mixHover.right + 14 : Math.max(8, Math.min(mixHover.left - BW - 14, vw - BW - 8)), topPx = Math.max(64, Math.min(mixHover.top - 24, vh - (vw < 700 ? 200 : 110) - 250));
          const col = (x) => "oklch(0.70 0.14 " + S.barHue(x) + ")";
          return (
            <div className="tl-yrbox" data-side={fitsRight ? "right" : "left"} style={{ left, top: topPx, width: BW }}>
              <div className="tl-yrbox-h">{y} · {S.title}</div>
              <p className="tl-yrbox-c">
                {v == null || (S.kind === "artist" && !v) ? "Nothing to go on this year." : <>
                  <em style={{ color: "oklch(0.84 0.12 " + S.barHue(v) + ")" }}>{S.fmtV(v)}</em>
                  {pv != null && (S.kind !== "artist" || pv > 0) ? <> — {S.fmtD(v, pv)}{S.fmtDJoin || " on "}{y - 1}</> : null}.
                  {pk >= 0 ? <> {S.peakWord} in {M[pk]} ({S.fmtV(ms[pk])}).</> : null}</>}
              </p>
              <div className="tl-yrbox-m">
                {ms.map((m, i) => (
                  <span key={i} data-on={i === pk || undefined}>
                    <i style={m == null || !m ? { height: 0, border: 0 } : { height: Math.max(5, S.mNorm(m) * 100) + "%", borderColor: col(m), background: i === pk ? col(m) : "oklch(0.70 0.14 " + S.barHue(m) + " / .14)" }} />
                    <b>{M[i][0]}</b>
                  </span>
                ))}
              </div>
              <div className="tl-yrbox-f">{S.unit}</div>
            </div>
          );
        }
        const y = mixHover.y, src = themeOn ? TH.yearMix : G.yearFam, rows = src[y]; if (!rows) return null;
        const prev = src[y - 1], sum = (a) => a.reduce((t, r) => t + r[1], 0) || 1;
        const den = themeOn ? (TH.yearRead[y] || 1) : sum(rows), pden = prev ? (themeOn ? (TH.yearRead[y - 1] || 1) : sum(prev)) : 0, pm = new Map(prev || []);
        const list = rows.map(([i, n]) => {
          const F = themeOn ? { family: TH.names[i], hue: TH.hueOf(i) } : (famBy.get(i) || {});
          return { i, n, pct: n / den * 100, d: prev ? n / den * 100 - (pm.get(i) || 0) / pden * 100 : null, name: F.family || "?", hue: F.hue != null ? F.hue : 265, grey: !!F.grey };
        });
        const lead = list[0], moved = prev ? list.slice().sort((a, b) => b.d - a.d) : [], up = moved[0], dn = moved[moved.length - 1];
        const vw = window.innerWidth, vh = window.innerHeight, small = vw < 700, BW = Math.min(344, vw - 16);
        const cur = themeOn ? gTheme : gFam, top = list.slice(0, small ? 7 : 10), mx = top[0].pct || 1;
        // the box is about 170px of text plus 21 per row; the bottom dock (scrubber, and on a phone the
        // peeked popup) takes the last 110 / 200px of the screen
        // to the RIGHT of the column when the screen has the room (Fuad 2026-12-16), so the box never covers
        // the year it describes; on a narrow screen, where it cannot fit there, to the left
        const fitsRight = mixHover.right + 14 + BW <= vw - 8;
        const left = fitsRight ? mixHover.right + 14 : Math.max(8, Math.min(mixHover.left - BW - 14, vw - BW - 8)), topPx = Math.max(64, Math.min(mixHover.top - 24, vh - (small ? 200 : 110) - 170 - top.length * 21));
        const pt = (v) => (v >= 10 ? Math.round(v) : v.toFixed(1));
        return (
          <div className="tl-yrbox" data-side={fitsRight ? "right" : "left"} style={{ left, top: topPx, width: BW }}>
            <div className="tl-yrbox-h">{y} · {themeOn ? "themes" : "genres"}</div>
            <p className="tl-yrbox-c">
              <em style={{ color: "oklch(0.84 0.12 " + lead.hue + ")" }}>{lead.name}</em> {themeOn ? "ran through" : "led with"} {pt(lead.pct)}%{themeOn ? " of the read plays" : ""}.
              {up && up.d >= 1 ? <> <em style={{ color: "oklch(0.84 0.12 " + up.hue + ")" }}>{up.name}</em> rose most on {y - 1}, +{pt(up.d)} pts</> : null}
              {dn && dn.d <= -1 ? <>{up && up.d >= 1 ? ";" : ""} <em style={{ color: "oklch(0.84 0.12 " + dn.hue + ")" }}>{dn.name}</em> fell {pt(-dn.d)}</> : null}
              {(up && up.d >= 1) || (dn && dn.d <= -1) ? "." : null}
            </p>
            {top.map(r => (
              <div key={r.i} className="tl-yrbox-r" data-on={cur === r.i || undefined}>
                <span className="tl-sq" style={{ background: r.grey ? "var(--ink-faint)" : "oklch(0.70 0.14 " + r.hue + ")" }} />
                <span className="tl-yrbox-n">{r.name}</span>
                <span className="tl-yrbox-b"><i style={{ width: Math.max(2, r.pct / mx * 100) + "%", borderColor: "oklch(0.70 0.14 " + r.hue + ")", background: "oklch(0.70 0.14 " + r.hue + " / .12)" }} /></span>
                <span className="tl-yrbox-p">{pt(r.pct)}%</span>
                <span className="tl-yrbox-d" data-dir={r.d == null || Math.abs(r.d) < 0.5 ? "flat" : r.d > 0 ? "up" : "down"}>{r.d == null ? "" : Math.abs(r.d) < 0.5 ? "·" : (r.d > 0 ? "+" : "−") + pt(Math.abs(r.d))}</span>
              </div>
            ))}
            <div className="tl-yrbox-f">
              {list.length > top.length ? (list.length - top.length) + " smaller ones not listed · " : ""}
              {themeOn ? "share of " + fmt(den) + " read plays (" + Math.round(den / (TH.yearAll[y] || 1) * 100) + "% of the year has a read) · a song carries several themes, so shares overlap"
                : "share of " + fmt(den) + " tagged plays"}{prev ? " · change is in points on " + (y - 1) : ""}
            </div>
          </div>
        );
      })() : null}

      <div className="cal-heatwrap">
      <div className="cal-heatleft" style={{ minWidth: 0 }}>
      <div className="r-card cal-heatcard" style={{ padding: "12px 10px", overflowX: "auto" }}>
        <svg ref={heatRef} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxWidth: W, minWidth: 660, height: "auto", display: "block" }} onMouseLeave={() => setHover(null)}>
          {(() => { const y = years[0], jd = new Date(Date.UTC(y, 0, 1)).getUTCDay();
            return MON.map((m, mi) => { const fom = Math.round((Date.UTC(y, mi, 1) - Date.UTC(y, 0, 1)) / 86400e3); const col = Math.floor((fom + jd) / 7);
              return <text key={m} x={leftPad + col * step} y={topPad - 12} fontFamily="var(--mono)" fontSize="9" fill="var(--ink-faint)">{m}</text>; });
          })()}
          {years.map((y, yi) => {
            const Y = cal.byYear[y], jd = new Date(Date.UTC(y, 0, 1)).getUTCDay(), gy = topPad + yi * (rowH + yearGap), jan1 = Date.UTC(y, 0, 1);
            return (
              <g key={y}>
                <text x={leftPad - 8} y={gy + rowH / 2 + 3} textAnchor="end" fontFamily="var(--mono)" fontSize="10" fill={selYear === y ? "var(--accent)" : "var(--ink-soft)"}>{"'" + String(y).slice(2)}</text>
                {Y.counts.map((c, d) => {
                  const col = Math.floor((d + jd) / 7), row = (d + jd) % 7;
                  const cv = selArr ? sumHours(Y.hours && Y.hours[d], selArr) : c;
                  const cms = jan1 + d * 86400e3, onSel = selRange && cms >= selRange[0] && cms <= selRange[1];
                  const onHov = hover && hover.y === y && hover.d === d;
                  return <rect key={d} x={leftPad + col * step} y={gy + row * step} width={cell} height={cell} rx={1.5}
                    fill={lensFills ? (lensFills[y][d] || "var(--bg-3)") : color(cv)} stroke={onSel ? "var(--accent)" : onHov ? "var(--ink)" : "none"} strokeWidth={onSel ? 1.4 : onHov ? 1 : 0}
                    style={{ cursor: "pointer" }}
                    /* onMouseEnter -> onPointerEnter (audit B6, 2026-09-22). Identical for a mouse
                       (React synthesises both from the same over/out pair), but a FINGER also
                       raises pointerover on the cell it lands on — so the day readout above the
                       grid, which a touch device could never reach, now fills in on tap. The svg
                       still clears on mouseleave only, so a tapped day stays read until the next
                       tap: pinned, not flickering. Touch's implicit pointer capture keeps a
                       sideways scroll of the grid from re-reading every cell it slides over. */
                    onPointerEnter={(e) => {
                      // a mouse also gets the day tip, anchored to this cell; a finger does not (its tap
                      // opens the overview, and a tip would sit under the thumb)
                      const mouse = e.pointerType === "mouse";
                      hoverEl.current = mouse ? e.currentTarget : null;
                      setHover({ y, d, count: cv, top: selArr ? null : (Y.tops[d] || null), tip: mouse });
                    }}
                    onClick={() => pick(y, d)} />;
                })}
                {/* OVERLAY MARKS — a ring for a gig night, a dot for a Culture day (two or more
                    entries: a larger dot). Drawn after the cells so they sit on top, with no
                    pointer events so the cell underneath still takes the hover and the click. */}
                {marks && marks[y] ? marks[y].map(([d, m]) => {
                  const x = leftPad + Math.floor((d + jd) / 7) * step, yy = gy + ((d + jd) % 7) * step;
                  return (
                    <g key={"mk" + d} pointerEvents="none">
                      {m.g ? <rect className="tl-m-gig" x={x - 0.6} y={yy - 0.6} width={cell + 1.2} height={cell + 1.2} rx={2.2} fill="none" stroke="oklch(0.92 0.17 95)" strokeWidth={1.4} /> : null}
                      {m.c ? <circle className="tl-m-cult" data-s={m.s ? "1" : undefined} cx={x + cell / 2} cy={yy + cell / 2} r={m.s ? 2.6 : m.c > 1 ? 2.4 : 1.7} fill={m.s ? "var(--accent)" : "oklch(0.97 0.01 90)"} stroke="oklch(0.16 0.01 270)" strokeWidth={0.7} /> : null}
                    </g>
                  );
                }) : null}
                {/* the year's family mix as one column at the row's end (lens only): the change from
                    year to year is readable down this column without hovering a single day */}
                {mixW && S ? (() => {
                  const v = S.yv[y], x0 = leftPad + 53 * step + 6, h = v == null || !v ? 0 : Math.max(2.5, S.yNorm(v) * rowH);
                  return <g className="tl-yr" onPointerEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMixHover({ y, left: r.left, right: r.right, top: r.top }); }}
                    onPointerLeave={(e) => { if (e.pointerType !== "touch") setMixHover(null); }}>
                    <rect className="tl-yr-hit" x={x0 - 4} y={gy} width={17} height={rowH} fill="transparent" />
                    <rect x={x0 + 0.3} y={gy + 0.3} width={8.4} height={rowH - 1.2} rx={1} fill="none" stroke="var(--rule-2)" strokeWidth={0.6} />
                    {h ? <rect className="tl-yr-seg" x={x0} y={gy + rowH - h} width={9} height={Math.max(0.5, h - 0.6)} rx={1} fill={"oklch(0.70 0.15 " + S.barHue(v) + ")"} opacity={0.92} /> : null}
                  </g>;
                })() : null}
                {mixW && !S && (themeOn ? TH.yearMix[y] : G.yearFam[y]) ? (() => {
                  const rows = themeOn ? TH.yearMix[y] : G.yearFam[y], tot = rows.reduce((a, r) => a + r[1], 0) || 1;
                  let acc = 0; const x0 = leftPad + 53 * step + 6;
                  /* the column is one hover target (a 9px strip is no target at all, so a clear
                     rect widens it); the breakdown box reads from mixHover. Each block still
                     takes its own click. */
                  return <g className="tl-yr" onPointerEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMixHover({ y, left: r.left, right: r.right, top: r.top }); }}
                    onPointerLeave={(e) => { if (e.pointerType !== "touch") setMixHover(null); }}>
                    <rect className="tl-yr-hit" x={x0 - 4} y={gy} width={17} height={rowH} fill="transparent" />
                    {rows.map(([fi, n]) => {
                    const F = themeOn ? { family: TH.names[fi], hue: TH.hueOf(fi) } : (famBy.get(fi) || {}), h = n / tot * rowH, y0 = gy + acc; acc += h;
                    const cur = themeOn ? gTheme : gFam, dim = cur != null && cur !== fi;
                    return <rect key={fi} className="tl-yr-seg" x={x0} y={y0} width={9} height={Math.max(0.5, h - 0.6)} rx={1}
                      fill={F.grey ? "var(--ink-faint)" : "oklch(0.68 0.15 " + (F.hue != null ? F.hue : 265) + ")"} opacity={dim ? 0.18 : 0.9}
                      style={{ cursor: "pointer" }} onClick={() => { if (themeOn) setGTheme(gTheme === fi ? null : fi); else { setGSub(null); setGFam(gFam === fi ? null : fi); } }} />;
                    })}
                  </g>;
                })() : null}
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 12, fontFamily: "var(--mono)", fontSize: 10, color: "var(--ink-faint)" }}>
        {lensOn
          ? (S ? <span>{S.legend}</span> : themeOn
            ? <span>hue = {lensFilterLabel ? lensFilterLabel + " only" : "the theme the day's read songs carried most"} · brighter = {lensFilterLabel ? "a larger share of the day's read plays" : "more read plays"} · themes come from the reads, which cover {TH.cov}% of these plays</span>
            : <span>hue = {lensFilterLabel ? lensFilterLabel + " only" : "the day's leading genre"} · brighter = more plays{mixW ? " · the column at each row's end is that year's mix" : ""}</span>)
          : <>less{[0, 0.18, 0.4, 0.68, 1].map((f, i) => <span key={i} style={{ width: 11, height: 11, borderRadius: 2, background: f === 0 ? "var(--bg-3)" : color(f * max) }} />)}more</>}
        <span style={{ marginLeft: "auto" }}><span className="r-fine">click</span><span className="r-coarse">tap</span> the grid to open a {gran} ↓</span>
      </div>
      </div>
      {/* rhythm — the vertical hour clock (moved from Explore), sitting to the right of the calendar.
          Feed it the EFFECTIVE window (selRange), not the raw scrub customRange: a scrub sets
          customRange, but a day/week/month period pick sets sel+gran — selRange unifies both to the
          same [start,end], so the Rhythm rail follows a period selection exactly as it follows a
          scrub (null → all-time). */}
      <ClockCard R={R} selHours={selHours} setSelHours={setSelHours} customRange={selRange} />
      </div>

      {/* period / range overview — a committed range takes priority over a day/week/month sel */}
      {panelOpen && (
        <DraggablePanel storageKey="rot-cal-panel" title={panelTitle} onClose={closePanel}>
          {!detail ? <div style={{ color: "var(--ink-faint)", fontFamily: "var(--mono)", fontSize: 12, padding: "10px 0" }}>loading the detail…</div>
            : !panelP || !panelP.t ? <div style={{ color: "var(--ink-soft)" }}><b>{panelLabel}</b> — too quiet for a full breakdown{!rangeOpen && hov && hov.top ? <> (mostly {hov.top[0]})</> : ""}.</div>
              : <>
                <div className="cal-ov-head">
                  <div>
                    <div className="r-mono" style={{ fontSize: 9.5, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 4 }}>{panelKind} overview</div>
                    <div style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 24 }}>{panelLabel}</div>
                  </div>
                  <div style={{ display: "flex", gap: 22, alignItems: "baseline" }}>
                    <div><div className="r-stat-n" style={{ fontSize: 26 }}>{fmt(panelP.t)}</div><div className="r-mono" style={{ fontSize: 8.5, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--ink-faint)" }}>plays</div></div>
                    {(rangeOpen || gran !== "day") && <div><div className="r-stat-n" style={{ fontSize: 26 }}>{panelP.n}</div><div className="r-mono" style={{ fontSize: 8.5, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--ink-faint)" }}>active days</div></div>}
                  </div>
                </div>

                {/* LENS IN THE POPUP (2026-12-16). In the genre lens the period shows its own family mix as a
                    strip — the same hues as the grid, clickable to isolate — and while a family or
                    subgenre is isolated the three lists below keep only the artists that belong to
                    it. The plays figure above stays the period's true total; the note says so. */}
                {(() => {
                  const pr = rangeCommit || periodRange, mix = pr ? mixOf(pr[0], pr[1]) : null;
                  if (!mix) return null;
                  // a one-number lens has no mix to draw: the period's figure, against the usual
                  if (mix.scalar) return (
                    <div className="tl-mix">
                      <div className="tl-mix-key tl-mix-one">
                        <span><i style={{ background: "oklch(0.70 0.14 " + mix.hue + ")" }} /><strong>{mix.txt}</strong></span>
                        {mix.sub ? <em>{mix.sub}</em> : null}
                        {lensFilterLabel ? <b>lists filtered to {lensFilterLabel}</b> : null}
                      </div>
                    </div>
                  );
                  return (
                    <div className="tl-mix">
                      <div className="tl-mix-bar">
                        {mix.rows.map(r => (
                          <i key={r.i} title={(r.family || "?") + " — " + Math.round(r.n / mix.den * 100) + "%"}
                            onClick={() => mix.pick(r.i)}
                            style={{ width: (r.n / mix.tot * 100) + "%", background: r.grey ? "var(--ink-faint)" : "oklch(0.68 0.15 " + (r.hue != null ? r.hue : 265) + ")",
                              opacity: mix.sel != null && mix.sel !== r.i ? 0.2 : 0.9 }} />
                        ))}
                      </div>
                      <div className="tl-mix-key">
                        {mix.rows.slice(0, 4).map(r => (
                          <span key={r.i}><i style={{ background: r.grey ? "var(--ink-faint)" : "oklch(0.68 0.15 " + (r.hue != null ? r.hue : 265) + ")" }} />{r.family} {Math.round(r.n / mix.den * 100)}%</span>
                        ))}
                        {themeOn ? <em>of {fmt(mix.read)} read plays</em> : null}
                        {lensFilterLabel ? <b>lists filtered to {lensFilterLabel}</b> : null}
                      </div>
                    </div>
                  );
                })()}

                {/* OVERLAYS IN THE POPUP — with Gigs or Culture switched on, the period lists the shows
                    seen and the things logged inside it, in date order: four at rest, the rest
                    behind a toggle. A gig's leading act opens its artist page; a Culture entry
                    opens in Culture. */}
                {(() => {
                  const pr = rangeCommit || periodRange; if (!pr || (!markGigs && !markCult)) return null;
                  const rows = marksIn(pr[0], pr[1]); if (!rows.length) return null;
                  const shown = alsoAll ? rows : rows.slice(0, 4);
                  return (
                    <div className="tl-also">
                      <div className="tl-also-h">also in this period · {rows.filter(r => r.gig).length ? rows.filter(r => r.gig).length + " gig" + (rows.filter(r => r.gig).length > 1 ? "s" : "") : ""}{rows.some(r => r.gig) && rows.some(r => r.it) ? " · " : ""}{rows.filter(r => r.it).length ? rows.filter(r => r.it).length + " in Culture" : ""}</div>
                      {shown.map((r, i) => r.gig ? (
                        <div key={"g" + r.date} className="tl-also-row" data-kind="gig">
                          <span className="tl-also-d">{dayLabel(r.date)}</span><span className="tl-ring" />
                          <span className="tl-also-t">
                            {r.gig.acts.slice(0, 3).map((a, j) => (
                              <React.Fragment key={a.artistId + j}>{j ? ", " : ""}{R.byId[a.artistId] || (R.expById && R.expById[a.artistId])
                                ? <span className="cal-art" onClick={() => go("artist", a.artistId)}>{a.artist}</span> : a.artist}</React.Fragment>
                            ))}{r.gig.acts.length > 3 ? " +" + (r.gig.acts.length - 3) : ""}
                            {r.gig.venues[0] ? <em> — {r.gig.venues[0]}</em> : null}
                            {r.gig.acts.filter(a => gigLine(a)).slice(0, 3).map(a => <span key={"x" + a.artistId} className="tl-also-x"><b>{a.artist}</b> — {gigLine(a)}</span>)}
                          </span>
                        </div>
                      ) : (
                        <a key={r.it[4] + i} className="tl-also-row" data-kind="cult" href={"/culture/#/library?open=" + encodeURIComponent(r.it[4])}>
                          <span className="tl-also-d">{dayLabel(r.date)}</span><span className="tl-dot" />
                          <span className="tl-also-t">{r.it[2]}{r.it[3] ? <em> ({r.it[3]})</em> : null}<em> · {cultData.kinds[r.it[1]]}{r.it[5] ? " · " + r.it[5] + "/10" : ""}</em>
                            {cultData.sc && cultData.sc[r.it[4]] ? <span className="tl-also-x" data-s={cultData.sc[r.it[4]].p ? "1" : undefined}>{scLine(cultData.sc[r.it[4]], CULT_VERB[r.it[1]])}</span> : null}
                            {(() => { const t = thenRows(r.date); return t ? <span className="tl-also-x">that day and the two after: {t.map((x, j) => (j ? ", " : "") + x.name + " (" + x.n + (x.fresh ? ", first heard" : "") + ")").join("")}</span> : null; })()}
                          </span>
                        </a>
                      ))}
                      {rows.length > 4 ? <button className="tl-clear" onClick={() => setAlsoAll(v => !v)}>{alsoAll ? "show fewer" : "show all " + rows.length}</button> : null}
                    </div>
                  );
                })()}

                {/* Tab row: pane selector + list/grid toggle (albums, songs, artists).
                    cal-pseg = the panel's control size — the flowmap's genres/bands segment
                    (.r-seg-sm), not the full-size .r-seg (Fuad 2026-08-24). */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "12px 0 10px", flexWrap: "wrap" }}>
                  <div className="r-seg r-seg-sm cal-pseg" style={{ flex: 1, minWidth: 0 }}>
                    {[["artists", "artists"], ["albums", "albums"], ["songs", "songs"], ["dna", "sound dna"]].map(([k, l]) =>
                      <button key={k} data-on={pane === k} onClick={() => setPane(k)}>{l}</button>)}
                  </div>
                  {pane !== "dna" && (
                    <div className="r-seg r-seg-sm cal-pseg cal-view-seg" title="list / grid view">
                      <button data-on={panelView === "list"} onClick={() => setPanelViewPersist("list")} title="list view">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <line x1="4" y1="2" x2="12" y2="2"/><line x1="4" y1="6" x2="12" y2="6"/><line x1="4" y1="10" x2="12" y2="10"/>
                          <rect x="0" y="0.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="4.5" width="2.5" height="2.5" rx="0.5"/><rect x="0" y="8.5" width="2.5" height="2.5" rx="0.5"/>
                        </svg>
                      </button>
                      <button data-on={panelView === "grid"} onClick={() => setPanelViewPersist("grid")} title="grid view">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                          <rect x="0" y="0" width="5" height="5" rx="1"/><rect x="7" y="0" width="5" height="5" rx="1"/>
                          <rect x="0" y="7" width="5" height="5" rx="1"/><rect x="7" y="7" width="5" height="5" rx="1"/>
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
                {!rangeOpen && selArr && (gran === "month"
                  ? <div className="r-mono" style={{ fontSize: 9.5, color: "var(--accent)", marginBottom: 12 }}>filtered to {selHours.size} selected hour{selHours.size > 1 ? "s" : ""} · {fmt(panelP.t)} plays</div>
                  : <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginBottom: 12 }}>hour filter shows on the heatmap · switch to <b>month</b> to filter this list</div>)}

                {pane === "artists" && (() => {
                  const rows = panelP.a.map(aRow).filter(r => lensKeep(r.name));
                  const shown = rows.slice(0, rowCap);
                  const remaining = rows.length - rowCap;
                  if (panelView === "grid") return (
                    <>
                      <div className="cal-grid">
                        {shown.map((r, i) => {
                          const rec = R.byId[R.slug(r.name)] || {};
                          return (
                            <div key={r.name} className="cal-gtile" data-link={!!R.byId[R.slug(r.name)]} onClick={() => R.byId[R.slug(r.name)] && go("artist", R.slug(r.name))}>
                              <GenCover hue={rec.hue || 210} name={r.name} size="100%" style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                              <div className="cal-gtile-title">{r.name}</div>
                              <div className="cal-gtile-plays">{fmt(r.plays)}</div>
                            </div>
                          );
                        })}
                      </div>
                      {remaining > 0 && (
                        <div className="cal-more-row">
                          <button className="cal-more" onClick={() => setRowCap(c => c + panelN)}>
                            show {Math.min(panelN, remaining)} more · {remaining} left
                          </button>
                          <div className="cal-n-seg r-seg r-seg-sm cal-pseg">
                            {[10, 25, 50].map(n => <button key={n} data-on={panelN === n} onClick={() => setPanelNPersist(n)}>{n}</button>)}
                          </div>
                        </div>
                      )}
                    </>
                  );
                  return (
                  <div className="cal-rows">
                    {shown.map((r, i) => (
                      <div key={r.name} className="cal-row" data-link={!!R.byId[R.slug(r.name)]} onClick={() => R.byId[R.slug(r.name)] && go("artist", R.slug(r.name))}>
                        <span className="cal-rk">{String(i + 1).padStart(2, "0")}</span>
                        <GenCover hue={(R.byId[R.slug(r.name)] || {}).hue || 210} name={r.name} size={34} radius={3} />
                        <span className="cal-nm">{r.name}</span>
                        <span className="cal-pl">{fmt(r.plays)}</span>
                      </div>
                    ))}
                    {remaining > 0 && (
                      <div className="cal-more-row">
                        <button className="cal-more" onClick={() => setRowCap(c => c + panelN)}>
                          show {Math.min(panelN, remaining)} more · {remaining} left
                        </button>
                        <div className="cal-n-seg r-seg r-seg-sm cal-pseg">
                          {[10, 25, 50].map(n => <button key={n} data-on={panelN === n} onClick={() => setPanelNPersist(n)}>{n}</button>)}
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })()}
                {(pane === "albums" || pane === "songs") && (() => {
                  const isSongs = pane === "songs";
                  const rows = (isSongs ? panelP.s : panelP.al).map(iRow).filter(r => lensKeep(r.artist, isSongs ? r.title : null));
                  const shown = rows.slice(0, rowCap);
                  const remaining = rows.length - rowCap;
                  if (panelView === "grid") return (
                    <>
                      <div className="cal-grid">
                        {shown.map((r, i) => {
                          const hue = (R.byId[R.slug(r.artist)] || {}).hue || 210;
                          // songs: use album cover from media-index if loaded; albums: use artist hue (no cover in al rows)
                          const ck2 = r.title + "\x00" + r.artist;
                          const albumCover = isSongs ? (songAlbumCover[ck2] || "") : (albumCoverMap[ck2] || "");
                          return (
                            <div key={r.title + i} className="cal-gtile" data-link={true}
                              onClick={() => go(isSongs ? "track" : "album", R.slug(r.artist) + "~" + R.slug(r.title))}>
                              <GenCover hue={hue} name={r.title} image={albumCover} thumb={albumCover} size="100%" style={{ aspectRatio: "1", width: "100%", height: "auto" }} radius={3} />
                              <div className="cal-gtile-title">{r.title}</div>
                              <div className="cal-gtile-plays">{r.artist} · {fmt(r.plays)}</div>
                            </div>
                          );
                        })}
                      </div>
                      {remaining > 0 && (
                        <div className="cal-more-row">
                          <button className="cal-more" onClick={() => setRowCap(c => c + panelN)}>
                            show {Math.min(panelN, remaining)} more · {remaining} left
                          </button>
                          <div className="cal-n-seg r-seg r-seg-sm cal-pseg">
                            {[10, 25, 50].map(n => <button key={n} data-on={panelN === n} onClick={() => setPanelNPersist(n)}>{n}</button>)}
                          </div>
                        </div>
                      )}
                    </>
                  );
                  return (
                  <div className="cal-rows">
                    {shown.map((r, i) => {
                      const hue = (R.byId[R.slug(r.artist)] || {}).hue || 210;
                      const ck2 = r.title + "\x00" + r.artist;
                      const albumCover = isSongs ? (songAlbumCover[ck2] || "") : (albumCoverMap[ck2] || "");
                      return (
                        <div key={r.title + i} className="cal-row" data-link={true}
                          onClick={() => go(isSongs ? "track" : "album", R.slug(r.artist) + "~" + R.slug(r.title))}>
                          <span className="cal-rk">{String(i + 1).padStart(2, "0")}</span>
                          <GenCover hue={hue} name={r.title} image={albumCover} thumb={albumCover} size={34} radius={3} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="cal-nm" style={{ fontStyle: "italic" }}>{r.title}</div>
                            <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.artist}</div>
                          </div>
                          <span className="cal-pl">{fmt(r.plays)}</span>
                        </div>
                      );
                    })}
                    {remaining > 0 && (
                      <div className="cal-more-row">
                        <button className="cal-more" onClick={() => setRowCap(c => c + panelN)}>
                          show {Math.min(panelN, remaining)} more · {remaining} left
                        </button>
                        <div className="cal-n-seg r-seg r-seg-sm cal-pseg">
                          {[10, 25, 50].map(n => <button key={n} data-on={panelN === n} onClick={() => setPanelNPersist(n)}>{n}</button>)}
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })()}
                {pane === "dna" && (
                  <div style={{ display: "flex", justifyContent: "center", padding: "6px 0" }}>
                    <div style={{ maxWidth: 360, width: "100%" }}>
                      {/* SOUND DNA is a 6-axis Radar (SVG polygon), NOT bars. The polygon `points`
                          are the value-driven attribute; Radar already animates them via
                          transition:all .9s on the <polygon>. A STABLE key ("cal-dna") keeps the
                          same Radar instance mounted across period ↔ range ↔ hour-filter switches
                          so the polygon tweens to new values instead of React remounting it. */}
                      <Radar key="cal-dna" axes={["NRG", "MOOD", "ACOU", "BPM", "DANCE", "INSTR"]} values={panelP.d} values2={avg} run={true} size={300} />
                      <div className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", textAlign: "center", marginTop: 6 }}>solid = this {panelKind} · dashed = your all-time average</div>
                    </div>
                  </div>
                )}
              </>}
        </DraggablePanel>
      )}

      {/* barcode / horizon time-control — sticky-bottom, LAST in the view flow so it
          docks and reveals the footer at the page bottom instead of covering it. */}
      {cal && (
        <BarcodeScrubber
          tint={lensFills}
          years={years} selYear={selYear}
          gran={gran} setGran={setGran} setSel={setSel}
          customRange={customRange} setCustomRange={setCustomRange}
          // committed on pointer-up (handle/strip drag) → open + aggregate the range overview panel
          onRangeCommit={(range) => { ensureDetail(); setRangeCommit(range); }}
          onYear={(y, range) => {
            setSelYear(y);
            setCustomRange(range);  // year click also clips the heatmap to that whole year
            ensureDetail(); setRangeCommit(range);  // year is a committed range → range overview
            // jump the page to that year's heatmap row (the calendar shows all years stacked)
            const el = heatRef.current;
            if (y != null && el) {
              const r = el.getBoundingClientRect();
              const frac = (topPad + years.indexOf(y) * (rowH + yearGap)) / H;
              window.scrollTo({ top: window.scrollY + r.top + frac * r.height - 110, behavior: "smooth" });
            }
          }}
        />
      )}

      <style>{`
        .cal-heatwrap { display: grid; grid-template-columns: minmax(0,1fr) 210px; gap: var(--gap); align-items: start; }
        /* Rhythm rail follows the scroll — sticky below the header. Sticky only works here since
           .r-app moved to overflow-x: CLIP (hidden made it a scroll container, which silently
           defeated sticky for every view — the barcode scrubber's fixed-position workaround
           exists for the same reason). self-max-height + own scroll caps a tall clock. */
        /* .cal-heatwrap > child selector outguns core's .r-card { position: relative } (equal
           class specificity otherwise, and core's sheet lands later — sticky silently lost) */
        .cal-heatwrap > .cal-clock { position: sticky; top: 76px; align-self: start; max-height: calc(100vh - 88px); overflow-y: auto; }
        @media (max-width: 900px) { .cal-heatwrap { grid-template-columns: 1fr; } .cal-heatwrap > .cal-clock { position: static; max-height: none; overflow-y: visible; } }
        /* lens bar (2026-12-16) — the Gigs genre pill, squared: swatch, name, count */
        .tl-lens { margin-bottom: 12px; }
        .tl-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
        .tl-cats { margin-top: 8px; }
        .tl-cap { font-family: var(--mono); font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); margin-right: 2px; }
        .tl-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; background: none; border: 1px solid var(--rule);
          border-radius: 5px; color: var(--ink-soft); font-family: var(--mono); font-size: 10px; letter-spacing: .04em; cursor: pointer;
          white-space: nowrap; transition: color .15s, border-color .15s, background .15s, opacity .15s; }
        .tl-pill:hover { color: var(--ink); border-color: var(--rule-2); }
        .tl-pill[data-on="true"] { color: oklch(0.90 0.08 var(--th)); border-color: oklch(0.70 0.14 var(--th)); background: oklch(0.70 0.14 var(--th) / .15); }
        .tl-pill[data-dim="true"] { opacity: .42; }
        .tl-pill[data-sm="true"] { padding: 3px 8px; font-size: 9.5px; }
        .tl-sq { width: 9px; height: 9px; border-radius: 2px; background: oklch(0.70 0.14 var(--th)); flex: none; }
        .tl-pill[data-grey] .tl-sq { background: var(--ink-faint); }
        .tl-n { color: var(--ink-faint); font-size: 9px; }
        .tl-clear { background: none; border: 0; padding: 2px 4px; cursor: pointer; font-family: var(--mono); font-size: 9px; letter-spacing: .08em;
          text-transform: uppercase; color: var(--ink-faint); text-decoration: underline; text-underline-offset: 3px; }
        .tl-clear:hover { color: var(--accent); }
        .tl-subwrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .34s cubic-bezier(.22,.61,.36,1); }
        .tl-subwrap[data-open] { grid-template-rows: 1fr; }
        .tl-subwrap > .tl-subs { overflow: hidden; min-height: 0; min-width: 0; }
        .tl-subwrap[data-open] > .tl-subs { margin-top: 7px; }
        .tl-subwrap[aria-hidden="true"] { pointer-events: none; }
        /* overlays (2026-12-16): the pill's swatch IS the mark it puts on the grid */
        .tl-cap-2 { margin-left: 10px; }
        .tl-ring { width: 9px; height: 9px; border-radius: 2.5px; border: 1.5px solid oklch(0.92 0.17 95); box-sizing: border-box; flex: none; }
        .tl-dot { width: 7px; height: 7px; border-radius: 50%; background: oklch(0.97 0.01 90); box-shadow: 0 0 0 1px oklch(0.16 0.01 270); flex: none; margin: 0 1px; }
        .tl-kinds { margin-top: 8px; }
        /* the artist look-up */
        .tl-in { flex: none; width: 168px; height: 25px; box-sizing: border-box; padding: 0 9px; background: var(--bg-2, transparent); border: 1px solid var(--rule-2, var(--rule)); border-radius: 5px;
          color: var(--ink); font-family: var(--mono); font-size: 10.5px; letter-spacing: .03em; outline: none; }
        .tl-in::placeholder { color: var(--ink-faint); }
        .tl-in:focus { border-color: var(--accent); }
        .tl-claim > .tl-sq { display: inline-block; vertical-align: 0; margin-right: 8px; }
        .tl-mix-one strong { font-weight: 500; color: var(--ink); }
        /* twelve months in the year box */
        .tl-yrbox-m { display: flex; align-items: flex-end; gap: 4px; height: 74px; margin: 2px 0 0; }
        .tl-yrbox-m span { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px; }
        .tl-yrbox-m i { display: block; width: 100%; box-sizing: border-box; border: 1px solid; border-radius: 2px 2px 0 0; }
        .tl-yrbox-m b { height: 10px; font-family: var(--mono); font-size: 8.5px; font-weight: 400; color: var(--ink-faint); }
        .tl-yrbox-m span[data-on] b { color: var(--ink); }
        .tl-dot-s { background: var(--accent); }
        .tl-claim { margin: 10px 0 0; max-width: 760px; font-family: var(--serif); font-style: italic; font-size: 14.5px; line-height: 1.45; color: var(--ink-soft); }
        .tl-claim b { font-style: normal; font-weight: 500; color: var(--ink); }
        .tl-claim > .tl-ring, .tl-claim > .tl-dot { display: inline-block; vertical-align: 1px; margin-right: 8px; }
        .tl-claim-x { font-family: var(--mono); font-style: normal; font-size: 9.5px; letter-spacing: .04em; color: var(--ink-faint); white-space: nowrap; }
        .tl-note-gig i, .tl-note-cult i { font-style: italic; opacity: .82; }
        .tl-also-x { display: block; margin-top: 2px; font-family: var(--mono); font-size: 9.5px; line-height: 1.5; letter-spacing: .02em; color: var(--ink-faint); }
        .tl-also-x b { font-weight: 400; color: var(--ink-soft); }
        .tl-also-x[data-s] { color: var(--accent); }
        .tl-also-row { align-items: flex-start; }
        .tl-also-row > .tl-ring, .tl-also-row > .tl-dot { margin-top: 5px; }
        .tl-also-d { padding-top: 3px; }
        /* the day tip */
        .tl-tip { position: fixed; left: 0; top: 0; visibility: hidden; z-index: 61; pointer-events: none; width: max-content; max-width: 300px; box-sizing: border-box; transform: translate(-50%, -100%);
          padding: 9px 12px 10px; background: var(--bg-2, var(--bg)); border: 1px solid var(--rule-2, var(--rule)); border-radius: 9px;
          box-shadow: 0 12px 34px oklch(0 0 0 / .55); font-size: 12px; line-height: 1.45; color: var(--ink-soft); }
        .tl-tip[data-below] { transform: translate(-50%, 0); }
        .tl-tip-h { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
        .tl-tip-h b { font-family: var(--serif); font-size: 14.5px; font-weight: 500; color: var(--ink); white-space: nowrap; }
        .tl-tip-h span { font-family: var(--mono); font-size: 10px; color: var(--ink-soft); white-space: nowrap; }
        .tl-tip-l { margin-top: 3px; }
        .tl-tip-l b { color: var(--ink); font-weight: 600; }
        .tl-tip .tl-note-gig, .tl-tip .tl-note-cult { display: block; margin-top: 5px; padding-top: 5px; border-top: 1px solid var(--rule); }
        .tl-tip .tl-note-gig > .tl-ring, .tl-tip .tl-note-cult > .tl-dot { display: inline-block; margin-right: 7px; vertical-align: 0; }
        /* the year box */
        .tl-yr-seg { transition: opacity .15s; }
        .tl-yrbox { position: fixed; z-index: 60; pointer-events: none; box-sizing: border-box; padding: 12px 14px 11px; background: var(--bg-2, var(--bg)); border: 1px solid var(--rule-2, var(--rule));
          border-radius: 10px; box-shadow: 0 14px 40px oklch(0 0 0 / .5); }
        .tl-yrbox-h { font-family: var(--mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-faint); }
        .tl-yrbox-c { margin: 6px 0 10px; font-family: var(--serif); font-style: italic; font-size: 14px; line-height: 1.4; color: var(--ink-soft); }
        .tl-yrbox-c em { font-style: italic; }
        .tl-yrbox-r { display: grid; grid-template-columns: 9px minmax(0, 1.9fr) minmax(0, 1fr) 38px 34px; align-items: center; gap: 7px; height: 21px;
          font-family: var(--mono); font-size: 10px; color: var(--ink-soft); }
        .tl-yrbox-r[data-on] { color: var(--ink); }
        .tl-yrbox-n { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tl-yrbox-b { display: block; height: 9px; }
        .tl-yrbox-b i { display: block; height: 100%; box-sizing: border-box; border: 1px solid; border-radius: 2px; }
        .tl-yrbox-p { text-align: right; color: var(--ink); font-variant-numeric: tabular-nums; }
        .tl-yrbox-d { text-align: right; font-size: 9px; font-variant-numeric: tabular-nums; color: var(--ink-faint); }
        .tl-yrbox-d[data-dir="up"] { color: oklch(0.82 0.14 150); }
        .tl-yrbox-d[data-dir="down"] { color: oklch(0.76 0.13 25); }
        .tl-yrbox-f { margin-top: 9px; padding-top: 8px; border-top: 1px solid var(--rule); font-family: var(--mono); font-size: 8.5px; line-height: 1.5; letter-spacing: .03em; color: var(--ink-faint); }
        .tl-note-gig { color: oklch(0.90 0.14 95); }
        .tl-note-cult { color: oklch(0.86 0.07 215); }
        .tl-also { margin: 12px 0 2px; padding-top: 10px; border-top: 1px solid var(--rule); }
        .tl-also-h { font-family: var(--mono); font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); margin-bottom: 6px; }
        .tl-also-row { display: flex; align-items: center; gap: 8px; padding: 3px 0; font-family: var(--sans, inherit); font-size: 12.5px; color: var(--ink); text-decoration: none; }
        a.tl-also-row:hover .tl-also-t { color: var(--accent); }
        .tl-also-d { flex: none; width: 44px; font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); }
        .tl-also-t { min-width: 0; overflow-wrap: anywhere; transition: color .15s; }
        .tl-also-t em { font-style: normal; color: var(--ink-faint); font-size: 11px; }
        .tl-mix { margin: 12px 0 2px; }
        .tl-mix-bar { display: flex; height: 9px; gap: 1px; border-radius: 2px; overflow: hidden; }
        .tl-mix-bar i { display: block; min-width: 2px; cursor: pointer; transition: opacity .15s; }
        .tl-mix-key { display: flex; flex-wrap: wrap; gap: 3px 14px; margin-top: 6px; font-family: var(--mono); font-size: 9.5px; color: var(--ink-soft); }
        .tl-mix-key i { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 6px; }
        .tl-mix-key b { font-weight: 400; color: var(--accent); }
        .tl-mix-key em { font-style: normal; color: var(--ink-faint); }
        @media (max-width: 700px) {
          .tl-in { width: 132px; font-size: 16px; height: 30px; }
          .tl-cats, .tl-kinds, .tl-subwrap > .tl-subs { flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; padding-bottom: 2px;
            -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain; }
          .tl-cats::-webkit-scrollbar, .tl-kinds::-webkit-scrollbar, .tl-subs::-webkit-scrollbar { display: none; }
          .tl-kinds .tl-cap { flex: none; }
          /* ONE lens rail (Fuad 2026-12-17: "Plays to Age … then another row opens with Gigs and Culture,
             these should collapse together into one row"): the seven lenses and the two marks share a
             sideways-scrolling row, the .tl-cats idiom, with the .lk-buckets right-edge fade as the hint.
             Both captions stay inline: "colour the days by" opens the rail, "mark" divides it. The clear
             button pins to the rail's right edge (sticky) so a filter can always be undone without
             scrolling; while it is there the fade comes off, or it would fade the button with it. */
          .tl-lensrow { flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; padding-bottom: 2px;
            -webkit-overflow-scrolling: touch; overscroll-behavior-x: contain;
            -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
                    mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%); }
          .tl-lensrow::-webkit-scrollbar { display: none; }
          .tl-lensrow:has(.tl-clear) { -webkit-mask-image: none; mask-image: none; }
          .tl-lensrow > * { flex: none; }
          .tl-lensrow > .tl-clear { position: sticky; right: 0; z-index: 1; align-self: stretch; padding: 2px 4px 2px 22px;
            background: linear-gradient(to right, transparent, var(--bg) 18px); }
          .tl-pill { flex: none; }
        }
        @media (prefers-reduced-motion: reduce) { .tl-subwrap, .tl-pill, .tl-mix-bar i { transition: none; } }
        .cal-detail { font-family: var(--serif); font-size: 15px; color: var(--ink-soft); margin-bottom: 12px; min-height: 22px; }
        /* THE ROW MUST NOT RESIZE WHEN IT SWAPS (audit B6, 2026-09-22). On a phone the help copy
           wraps to two lines and a day readout is usually one, so filling this line in shrank it by
           20px and pulled the whole grid up under the finger — measured: a tap whose pointerover
           read 2 Apr 2011 had moved the grid 32px by the time the click landed, and the panel
           opened on April 2012. One tap, two different days. Freezing the height on coarse (two
           lines, clamped) makes the grid stand still, which is the same guarantee .mp-hint gives
           the Overview map. Fine pointers keep min-height: both states are one line there. */
        @media (pointer: coarse) {
          .cal-detail { height: 42px; min-height: 0; line-height: 21px; overflow: hidden;
            display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
        }
        .cal-art { color: var(--accent); cursor: pointer; border-bottom: 1px solid currentColor; }
        .cal-art:hover { opacity: .8; }
        .cal-ov-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
        /* min-width:0 on the GRID and the ROW, not only on the name (Fuad 2026-08-20: a long
           artist, album or song name pushed the play count past the edge of a phone screen).
           A grid track and a flex item both refuse to shrink below their content unless told they
           may — so however well .cal-nm clamps inside the row, the row itself could still widen
           and carry .cal-pl off the viewport. overflow:hidden is the belt to that braces. */
        .cal-rows { display: grid; gap: 2px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
        .cal-row { display: flex; align-items: center; gap: 11px; padding: 6px 6px; border-radius: 6px; transition: background .12s; min-width: 0; overflow: hidden; }
        .cal-row[data-link="true"] { cursor: pointer; }
        .cal-row[data-link="true"]:hover { background: var(--bg-3); }
        .cal-rk { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); width: 18px; flex-shrink: 0; }
        .cal-nm { font-size: 13.5px; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cal-pl { font-family: var(--mono); font-size: 11px; color: var(--ink-soft); flex-shrink: 0; text-align: right; margin-left: auto; }
        .cal-float { position: fixed; right: 24px; bottom: 82px; z-index: 60; width: min(560px, 92vw);
          max-height: 82vh; display: flex; flex-direction: column; background: var(--panel);
          border: 1px solid var(--rule-2); border-radius: 12px; box-shadow: 0 24px 60px -20px rgba(0,0,0,.7); overflow: hidden; }
        .cal-float-bar { display: flex; align-items: center; gap: 8px; padding: 9px 12px; cursor: grab;
          background: var(--bg-3); border-bottom: 1px solid var(--rule); user-select: none; }
        .cal-float-bar:active { cursor: grabbing; }
        .cal-float-grip { color: var(--ink-faint); font-size: 12px; }
        .cal-float-title { font-family: var(--mono); font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-soft); flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cal-float-x { background: none; border: none; color: var(--ink-faint); cursor: pointer; font-size: 12px; line-height: 1; }
        .cal-float-x:hover { color: var(--ink); }
        .cal-float-peek-btn { background: none; border: none; color: var(--ink-faint); cursor: pointer; font-size: 11px; line-height: 1; display: none; }
        .cal-float-peek-btn:hover { color: var(--ink-soft); }
        /* Full-size peek expand target (mobile only — enabled in the ≤760px block). Hidden on desktop
           so it never covers the resizable panel. */
        .cal-float-peek-hit { display: none; }
        .cal-float-body { padding: 18px 20px; overflow-y: auto; overflow-x: hidden; min-width: 0; }
        /* No horizontal scroll (refinement #5): the overview head + hour-filter notes can wrap,
           the DNA radar is centered/max-width, and the list rows already ellipsis their titles. */
        .cal-ov-head { max-width: 100%; }
        /* "show more" button that gates the panel list length (refinement #2 — lazy cover requests) */
        .cal-more { display: block; flex: 1; margin-top: 0; padding: 7px 0;
          background: var(--bg-3); border: 1px solid var(--rule); border-radius: 6px;
          color: var(--ink-soft); font-family: var(--mono); font-size: 10px; letter-spacing: .06em;
          cursor: pointer; }
        .cal-more:hover { color: var(--ink); border-color: var(--rule-2); }
        /* "show more" row: the button fills the left, the 10/25/50 size selector sits on the right */
        .cal-more-row { display: flex; align-items: stretch; gap: 6px; margin-top: 4px; }
        /* PANEL CONTROL SIZE (Fuad 2026-08-24). Every segmented control in the results panel —
           artists/albums/songs/sound dna, list/grid, 10/25/50 — carries r-seg-sm in the markup:
           the SAME variant class as the flowmap's genres/bands segment, so they match by
           construction. The pixel-copy rule that lived here (9px/3px-7px on .cal-pseg) is gone
           on purpose — a local copy of core's numbers is exactly what drifts, and its comment's
           inline code-quote characters broke this <style> template literal and killed three
           deploys (smoke: "stray backticks"). cal-pseg stays as the panel-segment marker. */
        /* list/grid toggle: the 12px svgs need the line-box collapsed. NOT scoped to .cal-pseg —
           the Overview results module reuses .cal-view-seg (rotation-worldmap.jsx) and takes its
           padding from .mp-resctl, but still needs this. */
        .cal-view-seg button { line-height: 1; }
        /* grid view — auto-fill cover tiles */
        .cal-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 10px; margin-bottom: 4px; }
        .cal-gtile { min-width: 0; cursor: default; }
        .cal-gtile[data-link="true"] { cursor: pointer; }
        .cal-gtile-title { font-size: 10px; margin-top: 5px; line-height: 1.2;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .cal-gtile-plays { font-family: var(--mono); font-size: 8.5px; color: var(--ink-faint);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        /* Desktop resize affordances (refinement #3). Hidden on the mobile sheet (≤760px below). */
        .cal-float-rz { position: absolute; touch-action: none; z-index: 4; }
        .cal-float-rz-e { top: 0; bottom: 12px; right: 0; width: 6px; cursor: ew-resize; }
        .cal-float-rz-s { left: 0; right: 12px; bottom: 0; height: 6px; cursor: ns-resize; }
        .cal-float-rz-se { right: 0; bottom: 0; width: 24px; height: 24px; cursor: nwse-resize;
          display: flex; align-items: flex-end; justify-content: flex-end; padding: 3px;
          color: var(--ink-faint); }
        .cal-float-rz-se:hover { color: var(--ink-soft); }
        /* ── Barcode / horizon time-control — FIXED to the viewport bottom, docked above the
           footer. .r-app has overflow-x:hidden which defeats position:sticky in real browsers, so
           we pin with position:fixed and set bottom from JS (footer-aware, rAF-throttled): 0px
           while scrolling, rising to the footer's height at page end so the footer stays visible.
           left/right:0 span the viewport edge-to-edge (no full-bleed margin trick needed now). */
        .bc-scrubber {
          position: fixed; left: 0; right: 0; bottom: 0; z-index: 50;
          background: color-mix(in oklab, var(--bg) 90%, transparent);
          -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
          border-top: 1px solid var(--rule);
          padding: 6px 12px;
          padding-bottom: calc(6px + env(safe-area-inset-bottom));
          box-sizing: border-box;
        }
        /* reserve space at the view bottom so page content clears the fixed bar (strip 40 + header
           + label rows + padding ≈ 118px). Matches the fixed bar's rendered height. */
        .tv-page { padding-bottom: 130px; }
        /* Slim header row: granularity · readout · view toggle */
        .bc-head { display: flex; align-items: center; gap: 12px; margin-bottom: 5px; flex-wrap: wrap; }
        .bc-seg { flex-shrink: 0; }
        .bc-seg button { font-size: 10px; padding: 2px 8px; }
        /* range takes priority — the Day/Week/Month buttons dim + go non-interactive while a
           customRange is active (clear the range to re-enable them). */
        .bc-seg[data-locked="true"] { opacity: .4; }
        .bc-seg[data-locked="true"] button { cursor: not-allowed; pointer-events: none; }
        .bc-viewseg { margin-left: auto; }
        .bc-readout { font-family: var(--mono); font-size: 10.5px; color: var(--ink-soft);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
        .bc-readout b { color: var(--ink); }
        .bc-hint { color: var(--ink-faint); }
        .bc-hov { color: oklch(0.74 0.18 340); }
        .bc-clear { background: none; border: none; color: var(--ink-faint); cursor: pointer;
          font-size: 11px; line-height: 1; margin-left: 8px; padding: 0 2px; }
        .bc-clear:hover { color: var(--accent); }
        /* The interactive strip — the render layer + the shared overlay stack here. */
        .bc-strip { position: relative; width: 100%; height: 40px; touch-action: pan-y; cursor: crosshair; }
        .bc-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
        /* Year click targets */
        .bc-yearhits { position: absolute; inset: 0; }
        .bc-yearhit { position: absolute; top: 0; bottom: 0; padding: 0; margin: 0;
          background: transparent; border: none; cursor: pointer; }
        .bc-yearhit:hover { background: color-mix(in oklab, var(--accent) 10%, transparent); }
        /* Translucent veil over the clipped-out region */
        .bc-veil { position: absolute; top: 0; bottom: 0;
          background: color-mix(in oklab, var(--bg) 62%, transparent); pointer-events: none; }
        /* Move zone between the handles — grab to slide the whole range (refinement #6).
           z-index below the handles (3) so edge-grabs still resize; touch-action:none for pointer
           capture on touch. */
        .bc-move { position: absolute; top: 0; bottom: 0; z-index: 2;
          cursor: grab; touch-action: none; }
        .bc-move:active { cursor: grabbing; }
        /* Premiere-style range handles — slim accent grips, ≥14px invisible touch pad. */
        .bc-handle { position: absolute; top: -2px; bottom: -2px; width: 16px;
          transform: translateX(-8px); cursor: ew-resize; touch-action: none;
          display: flex; align-items: center; justify-content: center; z-index: 3; }
        .bc-grip { display: block; width: 4px; height: 100%;
          background: var(--accent); border-radius: 2px;
          box-shadow: 0 0 0 1px color-mix(in oklab, var(--bg) 50%, transparent); }
        .bc-handle:hover .bc-grip { filter: brightness(1.15); width: 5px; }
        /* ── Touch ergonomics (Fuad 2026-08-12: "dragging the window on mobile is cumbersome").
           On coarse pointers ONLY, widen each handle's hit box to a 44px effective band (centred on
           the edge via translateX(-22px)) and overflow it ±8px vertically, so a fingertip can grab
           an edge without pixel-hunting. The VISIBLE grip stays slim (the box is transparent apart
           from the centred 5px .bc-grip line); desktop/mouse rendering is untouched. The move-zone
           between the handles already fills the strip, so only the edges needed help. */
        @media (pointer: coarse) {
          .bc-handle { width: 44px; transform: translateX(-22px); top: -8px; bottom: -8px; }
          .bc-grip { width: 5px; }
          .bc-handle:active .bc-grip { width: 7px; filter: brightness(1.2); }
          /* the move-zone's grab cursor is meaningless on touch; keep it but ensure the whole
             range band stays comfortably tappable (already top:0/bottom:0 full strip height). */
          .bc-move { top: -6px; bottom: -6px; }
        }
        /* HTML year label row (no SVG glyph stretch) */
        .bc-yearrow { position: relative; height: 12px; margin-top: 2px; }
        .bc-yearlbl { position: absolute; top: 0; text-align: center;
          font-family: var(--mono); font-size: 8px; line-height: 12px;
          color: var(--ink-faint); overflow: hidden; white-space: nowrap;
          pointer-events: none; user-select: none; }
        .bc-yearlbl[data-on="true"] { color: var(--accent); }
        @media (max-width: 520px) {
          .bc-readout { flex-basis: 100%; order: 3; }
          .bc-viewseg { margin-left: auto; }
        }
        /* mobile: bottom sheet — full width, finger-resizable via the bar (see onBarTouchStart).
           !important defeats any stored PC drag position. Default 40vh = calendar stays visible. */
        @media (max-width: 760px) {
          /* Expanded sheet: its bottom sits on the scrubber's LIVE top edge (--scrub-top, set from
             JS every scroll/resize/visualViewport change — bug #3), never overlapping the strip.
             max-height also subtracts that gap so a tall sheet still clears the scrubber. */
          .cal-float { left: 0 !important; right: 0 !important; bottom: var(--scrub-top, 0px) !important; top: auto !important;
            width: 100% !important; height: var(--sheet-h, 40vh) !important;
            max-height: calc(96vh - var(--scrub-top, 0px)) !important;
            border-radius: 14px 14px 0 0; border-left: none; border-right: none; border-bottom: none; }
          /* the desktop resize grips are meaningless in the CSS-driven sheet — remove them */
          .cal-float-rz { display: none !important; }
          .cal-float-bar { padding: 12px; touch-action: none; justify-content: center; position: relative; }
          .cal-float-bar::before { content: ""; position: absolute; top: 5px; left: 50%; transform: translateX(-50%);
            width: 44px; height: 4px; border-radius: 999px; background: var(--rule-2); }
          .cal-float-body { flex: 1; }
          /* peek-btn visible on mobile only */
          .cal-float-peek-btn { display: block; }
          /* PEEK STATE: slim pill docked so its bottom sits on the scrubber's live top edge
             (--scrub-top — bug #2). The pill shows only the bar (44px); body is hidden.
             The full-size .cal-float-peek-hit overlay is the ONLY tap target (bug #1). */
          .cal-float[data-peek="true"] {
            bottom: var(--scrub-top, 92px) !important;
            height: 44px !important;
            max-height: 44px !important;
            border-radius: 22px !important;
            border: 1px solid var(--rule-2) !important;
            box-shadow: 0 4px 20px -8px rgba(0,0,0,.6) !important;
            cursor: pointer;
            overflow: hidden;
          }
          .cal-float[data-peek="true"] .cal-float-bar {
            padding: 0 14px;
            height: 44px;
            border-bottom: none;
            background: var(--panel);
          }
          .cal-float[data-peek="true"] .cal-float-bar::before { display: none; }
          .cal-float[data-peek="true"] .cal-float-grip { display: none; }
          .cal-float[data-peek="true"] .cal-float-body { display: none; }
          /* In peek, the bar's contents don't receive taps — the overlay button does. The ✕ stays
             tappable (higher stacking) so the user can still close from the pill. */
          .cal-float[data-peek="true"] .cal-float-bar { pointer-events: none; }
          .cal-float[data-peek="true"] .cal-float-x { pointer-events: auto; position: relative; z-index: 3; }
          .cal-float[data-peek="true"] .cal-float-peek-hit {
            display: block; position: absolute; inset: 0; z-index: 2;
            width: 100%; height: 100%; margin: 0; padding: 0;
            background: transparent; border: none; border-radius: 22px;
            cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
          }
        }
      `}</style>
    </div>
  );
}

// shared with the Overview map, which unions day records the same way (see mergeBreakdowns above).
Object.assign(window, { mergeBreakdowns });
