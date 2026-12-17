// rotation-views3.jsx — Stories (mined insights) + artist Search overlay
// exports: StoriesView, SearchOverlay

// fmtDate comes from core (top-level lexical binding shared across scripts — redeclaring it
// here would throw; audit-2026-07-18 dedup)
const yearsOf = (days) => (days / 365.25).toFixed(1);
// an artist id is navigable if it has EITHER a kept full page (byId) OR an EXPLORE record
// (rendered via MiniArtistView). Use this for every artist click-gate so the long tail is
// reachable from Stories/gigs too — not just the kept top-400 (matches the map fix).
const artistHasPage = (id) => { const R = window.ROTATION; return !!(id && R && (R.byId[id] || (R.expById && R.expById[id]))); };
const hueOfName = (name) => (window.ROTATION.byId[window.ROTATION.slug(name)] || {}).hue != null
  ? window.ROTATION.byId[window.ROTATION.slug(name)].hue
  : hashInt(name, 0) % 360;

// ── The comfort zone: audio-axis display names + the R.AUDIO column each one lives in ─────────
// Came from the #lab TasteFingerprint prototype this module graduated from on 2026-09-21; the
// prototype itself left the lab on 2026-12-16, so this is the only copy now.
// The ORDER TRAP is real and worth repeating: R.AUDIO rows are
// [energy, valence, acoustic, tempo, dance, instr, …] while AUDIO_DIST.axes is
// [energy, valence, dance, acoustic, instr, tempo]. Map by NAME through ST_FP_COL, never by
// position — the two disagree on four of six slots.
const ST_FP_LABEL = { energy: "Energy", valence: "Positivity", dance: "Danceability", acoustic: "Acoustic", instr: "Instrumental", tempo: "Tempo" };
const ST_FP_COL = { energy: 0, valence: 1, acoustic: 2, tempo: 3, dance: 4, instr: 5 };
// ── Lyrical diet: the semantic colour wheel ──────────────────────────────────────────────────
// Fuad 2026-09-21: "since we have so many colors, we can figure out a way to sort it more nicely
// to make a gradient or/and associate colors with themes." BOTH, and they are the same table.
// What this replaces: ST_DIET_HUE(i) = i x 137.508 mod 360, a golden-angle spin on the theme's
// INDEX in THEMES.names. Maximally distinct and maximally arbitrary — grief came out gold, party
// came out blue, and eighteen index-neighbours stacked as confetti. Hue is now hand-assigned by
// MEANING (reds for the violent themes, golds for the appetites, greens for the outdoors and the
// exits, blues for the cold city, indigo and violet for the dead and the damaged, rose for the
// heart) and the STACK IS SORTED BY IT, so every year's bar climbs the same wheel: blood at the
// foot, rose at the crown.
// Listed IN WHEEL ORDER, which is exactly the stack order — keep the numbers monotonic and the
// table keeps reading as its own documentation. Neighbours sit 12-34 degrees apart; the tightest
// run is the violet-to-rose tail, where six themes share a quarter of the wheel, which is the
// price of honouring the semantic grouping over even spacing. Keyed by NAME, not index, so the
// degraded top-6 arc payload colours identically to the full matrix; a theme the classifier adds
// later falls through to a hashed hue rather than going colourless.
const ST_DIET_HUES = {
  "violence & murder": 12,             // blood
  "anger & defiance": 30,              // red
  "war & battle": 48,                  // ember
  "nostalgia & memory": 70,            // amber
  "money & the street": 88,            // old gold
  "party & hedonism": 104,             // bright gold
  "nature & the elements": 138,        // green
  "freedom & escape": 162,             // spring green
  "identity & becoming": 186,          // teal
  "politics & society": 212,           // steel
  "night & the city": 240,             // deep blue
  "alienation & emptiness": 262,       // cold blue
  "death & grief": 282,                // indigo
  "faith & the occult": 300,           // deep purple
  "madness & the mind": 318,           // violet
  "addiction & self-destruction": 332, // violet-magenta
  "heartbreak & loss": 346,            // rose
  "love & desire": 358,                // pink
};
const ST_DIET_HUE = (th) => (ST_DIET_HUES[th] != null ? ST_DIET_HUES[th] : hashInt(String(th), 7) % 360);


// ── StHold: a block that never gets shorter ──────────────────────────────────────────────────
// (2026-12-15, Fuad: "Who rose, who fell gets jumpy when toggling".) Content that swaps in place
// — a sentence that is one line for this year-pair and three for the next — moves everything under
// it on every toggle. StHold measures its child after each render and keeps the tallest height it
// has seen as a min-height, so the block can grow once and then holds still. The ratchet resets
// when the window width changes, because a height earned at one width is wrong at another.
function StHold({ children, className }) {
  const ref = React.useRef(null);
  const max = React.useRef({ h: 0, w: 0 });
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const w = el.offsetWidth;
    if (w !== max.current.w) max.current = { h: 0, w };
    el.style.minHeight = "";
    const h = el.offsetHeight;
    if (h > max.current.h) max.current.h = h;
    el.style.minHeight = max.current.h + "px";
  });
  return <div ref={ref} className={className}>{children}</div>;
}

// ── StCuts: a list that folds on a phone ─────────────────────────────────────────────────────
// (2026-12-15.) At 344px the feed was ~37,000px tall, most of it tile grids that sit three-across
// on a desktop and one-per-row on a phone. StCuts renders its children into the same container
// it replaces; on a narrow viewport it shows the first few and puts the rest behind the feed's
// own st-more toggle. On a wide viewport it is exactly the div it replaced.
// `max` (2026-12-16, Fuad: "sections that list a few artists [should have] an option to expand"):
// the build ships more rows than most cards show — fifteen first contacts, twelve blind spots, ten
// flameouts — and the card used to slice them off for good. With `max` the card still rests at
// its old length, and the rest of what shipped is one press away. No new data is involved.
function StCuts({ children, className, style, narrow, rest, max }) {
  const [open, setOpen] = React.useState(false);
  const kids = React.Children.toArray(children);
  const cap = narrow ? Math.min(rest || 4, max || Infinity) : (max || kids.length);
  return (
    <>
      <div className={className} style={style}>{open ? kids : kids.slice(0, cap)}</div>
      {kids.length > cap && (
        <button className="st-more" onClick={() => setOpen(v => !v)} aria-expanded={open}>
          {open ? "show fewer" : "show all " + kids.length}
        </button>
      )}
    </>
  );
}

// ── TurnChart: When the taste turned, as one chart ───────────────────────────────────────────
// (2026-12-15, Fuad: "more insightful and better info vis".) The module used to be two thin
// sparklines with a number beside each. The claim it makes is about a CROSSING — the year more
// than half of what you found sat under 50k listeners — so the chart now draws the line being
// crossed: both shares on one 0–100% frame, a dashed rule at half, the turn year marked where
// the upper line goes through it, and the year you found the most sub-10k artists ringed.
// Hover or drag across it and the readout names the year in counts, not only percentages.
// Two canvases by viewport (see Who rose, who fell): text is drawn at its real size on a phone.
function TurnChart({ D, turn, narrow }) {
  const [hi, setHi] = React.useState(null);
  const W = narrow ? 320 : 720, H = narrow ? 176 : 196;
  const L = narrow ? 30 : 40, R = 12, T = 24, B = 24;
  const n = D.length;
  const x = (i) => L + (n > 1 ? i / (n - 1) : 0) * (W - L - R);
  const y = (v) => T + (1 - v) * (H - T - B);
  const s50 = D.map(d => d.under50k / d.withStats), s10 = D.map(d => d.under10k / d.withStats);
  const line = (sr) => sr.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" ");
  const area = (sr) => line(sr) + " L" + x(n - 1).toFixed(1) + " " + y(0).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(0).toFixed(1) + " Z";
  const C50 = "var(--accent)", C10 = "oklch(0.78 0.12 200)";
  const ti = turn ? D.findIndex(d => d.year === turn.year) : -1;
  let pk = 0; for (let i = 1; i < n; i++) if (D[i].under10k > D[pk].under10k) pk = i;
  const pick = (clientX, el) => {
    const r = el.getBoundingClientRect();
    const px = (clientX - r.left) / Math.max(r.width, 1) * W;
    setHi(Math.max(0, Math.min(n - 1, Math.round((px - L) / Math.max(W - L - R, 1) * (n - 1)))));
  };
  const step = narrow ? 4 : 2;
  const d = hi !== null ? D[hi] : D[n - 1];
  const pct = (a, b) => Math.round(a / b * 100);
  const anchor = (i) => (i > n * 0.75 ? "end" : i < n * 0.2 ? "start" : "middle");
  return (
    <div className="st-tc">
      <div className="st-tc-legend">
        <span><i style={{ background: C50 }} />under 50k listeners <b>{pct(D[n - 1].under50k, D[n - 1].withStats)}%</b></span>
        <span><i style={{ background: C10 }} />under 10k <b>{pct(D[n - 1].under10k, D[n - 1].withStats)}%</b></span>
      </div>
      <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ display: "block", overflow: "visible", touchAction: "pan-y" }}
        onMouseMove={(e) => pick(e.clientX, e.currentTarget)} onMouseLeave={() => setHi(null)}
        onTouchStart={(e) => pick(e.touches[0].clientX, e.currentTarget)} onTouchMove={(e) => pick(e.touches[0].clientX, e.currentTarget)}>
        {[0, 0.5, 1].map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--rule)" strokeWidth="1" strokeDasharray={v === 0.5 ? "3 4" : undefined} />
            <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fontFamily="var(--mono)" fill="var(--ink-faint)">{v === 0.5 ? "half" : (v * 100) + "%"}</text>
          </g>
        ))}
        {D.map((dd, i) => (i % step === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= step * 0.6) ? (
          <text key={dd.year} x={x(i)} y={H - 7} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="9"
            fontFamily="var(--mono)" fill="var(--ink-faint)" letterSpacing=".06em">{dd.year}</text>
        ) : null)}
        <path d={area(s50)} fill={C50} opacity="0.10" />
        <path d={area(s10)} fill={C10} opacity="0.12" />
        <path d={line(s50)} fill="none" stroke={C50} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        <path d={line(s10)} fill="none" stroke={C10} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        {ti >= 0 && (
          <g>
            <line x1={x(ti)} x2={x(ti)} y1={T - 4} y2={y(0)} stroke="var(--ink-soft)" strokeWidth="1" strokeDasharray="2 3" />
            <circle cx={x(ti)} cy={y(s50[ti])} r="3.4" fill="var(--bg)" stroke={C50} strokeWidth="1.8" />
            <text x={x(ti)} y={T - 9} textAnchor={anchor(ti)} fontSize="9.5" fontFamily="var(--mono)" fill="var(--ink)" letterSpacing=".06em">
              {D[ti].year} · past half
            </text>
          </g>
        )}
        <g>
          <circle cx={x(pk)} cy={y(s10[pk])} r="3.4" fill="var(--bg)" stroke={C10} strokeWidth="1.8" />
          <text x={x(pk)} y={y(s10[pk]) - 9} textAnchor={anchor(pk)} fontSize="9.5" fontFamily="var(--mono)" fill={C10} letterSpacing=".04em">
            {D[pk].under10k} found
          </text>
        </g>
        {hi !== null && (
          <g style={{ pointerEvents: "none" }}>
            <line x1={x(hi)} x2={x(hi)} y1={T} y2={y(0)} stroke="var(--ink)" strokeWidth="1" opacity="0.5" />
            <circle cx={x(hi)} cy={y(s50[hi])} r="3" fill={C50} />
            <circle cx={x(hi)} cy={y(s10[hi])} r="3" fill={C10} />
          </g>
        )}
        <circle cx={x(n - 1)} cy={y(s50[n - 1])} r="2.6" fill={C50} />
        <circle cx={x(n - 1)} cy={y(s10[n - 1])} r="2.6" fill={C10} />
      </svg>
      <div className="st-tc-read">
        <b>{d.year}</b> — of {d.withStats} new artists, <span style={{ color: C50 }}>{d.under50k} under 50k ({pct(d.under50k, d.withStats)}%)</span>
        {" "}· <span style={{ color: C10 }}>{d.under10k} under 10k ({pct(d.under10k, d.withStats)}%)</span>
        {hi === null ? <i> · {narrow ? "drag" : "hover"} the chart for any year</i> : null}
      </div>
    </div>
  );
}

// ── ChaptersChart: the era bars, labelled and linked ─────────────────────────────────────────
// (2026-12-15.) The eras were three unlabelled strokes over a line of names: which bar was which
// family took counting, and nothing answered a pointer. Each segment now carries its share when it
// is wide enough to hold one, the remainder of the bar is drawn as the everything-else it is, and
// pointing at a family — a segment or its name — lifts that family in EVERY era and dims the rest,
// so a genre's rise and retreat across the four chapters can be read straight down the column.
function ChaptersChart({ eras, yr }) {
  const [hot, setHot] = React.useState(null);
  const R = window.ROTATION;
  const k = (n) => (n >= 1000 ? Math.round(n / 1000) + "k" : n);
  return (
    <div className="st-chap" onMouseLeave={() => setHot(null)}>
      {eras.map((e, i) => (
        <div key={i} className="st-chap-row">
          <div className="st-chap-yr">
            <span className="r-mono">{yr(e.start)}–{yr(e.end)}</span>
            {e.plays ? <small>{k(e.plays)} plays</small> : null}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="st-chap-bar">
              {e.topFams.map((f, j) => (
                <div key={j} className="st-chap-seg" title={f.fam + " — " + f.share + "% of " + yr(e.start) + "–" + yr(e.end)}
                  onMouseEnter={() => setHot(f.fam)} onClick={() => setHot(hot === f.fam ? null : f.fam)}
                  style={{ width: f.share + "%", borderColor: "oklch(0.70 0.14 " + f.hue + " / " + (hot === f.fam ? 1 : 0.65) + ")",
                    background: "oklch(0.70 0.14 " + f.hue + " / " + (hot === f.fam ? 0.36 : 0.12) + ")",
                    opacity: hot && hot !== f.fam ? 0.28 : 1 }}>
                  {f.share >= 11 ? <span style={{ color: "oklch(0.86 0.10 " + f.hue + ")" }}>{f.share}%</span> : null}
                </div>
              ))}
              <div className="st-chap-rest" title="every other family" style={{ opacity: hot ? 0.3 : 1 }} />
            </div>
            <div className="st-chap-names">
              {e.topFams.map((f, j) => (
                <span key={j} onMouseEnter={() => setHot(f.fam)} onClick={() => setHot(hot === f.fam ? null : f.fam)}
                  style={{ opacity: hot && hot !== f.fam ? 0.4 : 1, color: hot === f.fam ? "oklch(0.86 0.12 " + f.hue + ")" : undefined }}>
                  <i style={{ background: "oklch(0.70 0.14 " + f.hue + ")" }} />{f.fam}
                </span>
              ))}
              {e.shift && e.shift.up && (
                <span className="st-chap-up" onMouseEnter={() => setHot(e.shift.up.fam)} style={{ color: "oklch(0.8 0.13 " + e.shift.up.hue + ")" }}>
                  ↑ {e.shift.up.fam}{e.shift.up.d ? " +" + e.shift.up.d : ""}
                </span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── theme hues beyond the diet's eighteen ────────────────────────────────────────────────────
// The reads name themes the classifier has no bucket for. They take a seat on the SAME wheel as
// ST_DIET_HUES, beside their nearest relative, so a theme is one colour wherever it appears.
const ST_READ_HUES = {
  "family & blood": 20,                 // beside violence — kin and its damage
  "comedy & wordplay": 96,              // between the golds
  "exile & diaspora": 126,              // toward the greens
  "friendship & loyalty": 150,
  "transcendence & consciousness": 174, // beside freedom & escape
  "artifice & performance": 198,        // between identity and politics
  "surveillance & control": 226,
  "dissociation & numbness": 252,       // beside alienation
  "shame & repression": 272,
  "suicide": 292,                       // beside death & grief
};
const ST_THEME_HUE = (th) => (ST_DIET_HUES[th] != null ? ST_DIET_HUES[th] : ST_READ_HUES[th] != null ? ST_READ_HUES[th] : hashInt(String(th), 7) % 360);

// ── OriginStrip: where it all comes from, as one ranked bar ──────────────────────────────────
// (2026-12-15, Fuad: "Origins as a ranked bar strip".) Twelve tiles said the numbers one country
// at a time. One strip says the SHAPE: the United States is nearly half of it, and the eleven
// next countries together are barely more. Segments are ranked, sized by share and drawn in the
// hues the "How it moved" lines below already use; the dashed tail is every other country.
// Pointing at a segment or its row lights both.
function OriginStrip({ countries, total, narrow }) {
  const [hot, setHot] = React.useState(null);
  const top = countries.slice(0, 12);
  const KNOWN = { US: 30, GB: 240, AU: 50, CA: 0, DE: 110, JP: 340, PL: 320, SE: 200, FR: 270, IT: 140, IE: 160, FI: 185 };
  const hueOf = (c) => (KNOWN[c.code] != null ? KNOWN[c.code] : hashInt(String(c.code), 3) % 360);
  const rest = Math.max(0, 1 - top.reduce((sum, c) => sum + c.share, 0));
  const pct = (v) => (v >= 0.095 ? Math.round(v * 100) : Math.round(v * 1000) / 10);
  return (
    <div className="st-os" onMouseLeave={() => setHot(null)}>
      <div className="st-os-strip">
        {top.map(c => (
          <div key={c.code} className="st-os-seg" title={c.name + " — " + pct(c.share) + "% · " + fmt(c.plays) + " plays"}
            onMouseEnter={() => setHot(c.code)} onClick={() => setHot(hot === c.code ? null : c.code)}
            style={{ width: (c.share * 100) + "%", borderColor: "oklch(0.70 0.14 " + hueOf(c) + " / " + (hot === c.code ? 1 : 0.65) + ")",
              background: "oklch(0.70 0.14 " + hueOf(c) + " / " + (hot === c.code ? 0.38 : 0.13) + ")", opacity: hot && hot !== c.code ? 0.35 : 1 }}>
            {c.share >= (narrow ? 0.12 : 0.062) ? <span style={{ color: "oklch(0.87 0.09 " + hueOf(c) + ")" }}>{c.code} {pct(c.share)}%</span> : null}
          </div>
        ))}
        {rest > 0.002 ? <div className="st-os-rest" title={"every other country — " + pct(rest) + "%"} style={{ opacity: hot ? 0.35 : 1 }} /> : null}
      </div>
      <StCuts narrow={narrow} rest={5} className="st-os-rows">
        {top.map((c, i) => (
          <div key={c.code} className="st-os-row" data-on={hot === c.code ? "true" : undefined} onMouseEnter={() => setHot(c.code)}>
            <span className="st-os-rank">{String(i + 1).padStart(2, "0")}</span>
            <i style={{ background: "oklch(0.70 0.14 " + hueOf(c) + ")" }} />
            <span className="st-os-name">{c.flag ? c.flag + " " : ""}{c.name}</span>
            <b>{pct(c.share)}%</b>
            <small>{fmt(c.plays)} plays · {fmt(c.artists)} artists</small>
          </div>
        ))}
      </StCuts>
      {total > top.length ? <div className="st-os-tail">…and {total - top.length} more countries share the last {pct(rest)}%.</div> : null}
    </div>
  );
}

// ── YearMonths: a year in review, month by month ─────────────────────────────────────────────
// (2026-12-15, Fuad: "a year in review but with years that change".) Twelve bars for the year on
// the nav. Each bar takes the hue of the artist who led that month, so a year reads as a run of
// colours — one long obsession or a new name every few weeks — and the dashed mark on each
// column is the same month the year before. The component sits OUTSIDE the card's keyed swap on
// purpose: the bars are the same twelve nodes for every year, so stepping the nav makes them
// travel to their new heights instead of blinking out and back.
function YearMonths({ yr, prev, goIf, clickable }) {
  const [hi, setHi] = React.useState(null);
  const M = yr.months || [];
  if (M.length !== 12 || !M.some(m => m[0] > 0)) return null;
  const P = prev && prev.months && prev.months.length === 12 ? prev.months : null;
  const max = Math.max(1, ...M.map(m => m[0]), ...(P ? P.map(m => m[0]) : []));
  const H = 92, MON = window.MON, FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  let best = 0; for (let i = 1; i < 12; i++) if (M[i][0] > M[best][0]) best = i;
  const i = hi !== null ? hi : best, m = M[i];
  const delta = P && P[i][0] > 0 && m[0] > 0 ? Math.round((m[0] - P[i][0]) / P[i][0] * 100) : null;
  return (
    <div className="st-ym" onMouseLeave={() => setHi(null)}>
      <div className="st-ym-bars" style={{ height: H }}>
        {M.map((mm, k) => (
          <div key={k} className="st-ym-col" onMouseEnter={() => setHi(k)} onClick={() => setHi(k)}>
            {P && P[k][0] > 0 ? <i className="st-ym-ghost" style={{ bottom: Math.max(1, P[k][0] / max * (H - 6)) }} /> : null}
            <div className="st-ym-bar" style={{ height: mm[0] ? Math.max(3, mm[0] / max * (H - 6)) : 2,
              borderColor: mm[1] ? "oklch(0.70 0.14 " + mm[3] + " / " + (i === k ? 1 : 0.65) + ")" : "var(--rule)",
              background: mm[1] ? "oklch(0.70 0.14 " + mm[3] + " / " + (i === k ? 0.42 : 0.14) + ")" : "transparent" }} />
          </div>
        ))}
      </div>
      <div className="st-ym-axis">{MON.map((l, k) => <span key={k} data-on={i === k ? "true" : undefined}>{l[0]}</span>)}</div>
      <div className="st-ym-read">
        {m[0] > 0 ? (
          <>
            <b>{FULL[i]} {yr.year}</b> — {fmt(m[0])} plays{hi === null ? ", the year's busiest month" : ""}, led by{" "}
            <b className="st-inline-link" data-link={clickable(m[1])} style={{ color: "oklch(0.82 0.13 " + m[3] + ")" }}
              onClick={() => goIf(m[1])}>{m[1]}</b> ({fmt(m[2])})
            {delta !== null ? <span> · {delta >= 0 ? "+" : ""}{delta}% on {MON[i]} {prev.year}</span> : null}
          </>
        ) : <><b>{FULL[i]} {yr.year}</b> — nothing logged.</>}
        <i> · each bar wears the colour of the artist who led the month{P ? "; the dashed mark is " + prev.year : ""}</i>
      </div>
    </div>
  );
}

// ── ThemeWeb: which themes keep the same company ─────────────────────────────────────────────
// (2026-12-15, Fuad: "we should also consider doing something with the themes, fable reads".)
// The reads name up to four themes a song, by argument. Lyrical diet counts how MUCH of each
// theme is played; this asks what the diet cannot — which themes turn up in the same song, and
// which never do. INSIGHTS.THEME_WEB carries the core themes, every pair with a dozen shared
// songs and its LIFT (how many times more often than chance the two meet), and each theme's
// most-played songs with their one-line reading.
//   Wide: an arc diagram. Themes sit on the colour wheel's own order; the selected theme throws an
// arc to every theme it meets more often than chance, heavier for more shared songs.
//   Narrow: the same selection through chips — arcs with rotated labels do not survive 300px.
// Below either: who it keeps company with, as bars on one lift scale, and what the theme sounds
// like here — its four most-played songs, each with the line the read gives it.
function ThemeWeb({ W, narrow, go }) {
  const names = W.themes.map(t => t.t);
  const start = W.pairs.length ? W.pairs[0][0] : 0;
  // THE STACK (Fuad 2026-12-15: "choose multiple themes and see which songs combine them"). The
  // selection is a list, up to four. Its FIRST theme is the lead: it throws the arcs and owns the
  // companion bars. Clicking a theme adds it to the stack or takes it back out; with two or more
  // stacked, the right-hand column stops showing the lead's own songs and lists the songs that
  // carry ALL of them. That list needs every read song's theme set, which lives in the lazy
  // theme-songs.js and is fetched the first time a second theme goes on.
  const [stack, setStack] = React.useState([start]);
  const sel = stack[0];
  const setSel = (i) => setStack(st => (st.indexOf(i) >= 0 ? (st.length > 1 ? st.filter(x => x !== i) : st) : st.length >= 4 ? [...st.slice(0, 3), i] : [...st, i]));
  const [hot, setHot] = React.useState(null);
  const act = hot !== null ? hot : sel;
  const [TS, setTS] = React.useState(window.ROTATION_THEME_SONGS || null);
  const many = stack.length > 1;
  React.useEffect(() => {
    if (!many || TS) return;
    return window.ensureShard("theme-songs.js", "ROTATION_THEME_SONGS", () => setTS(window.ROTATION_THEME_SONGS || null));
  }, [many]);
  const [comboAll, setComboAll] = React.useState(false);
  const combo = React.useMemo(() => {
    if (!many || !TS) return null;
    let mask = 0; for (const i of stack) mask |= (1 << i);
    return TS.songs.filter(sg => (sg[3] & mask) === mask);
  }, [many, TS, stack.join(",")]);
  const R0 = window.ROTATION;
  const artistHue = (name) => { const r = R0.byId[R0.slug(name)] || (R0.expById && R0.expById[R0.slug(name)]); return r && r.hue != null ? r.hue : hashInt(String(name), 0) % 360; };
  const hue = (i) => ST_THEME_HUE(names[i]);
  const order = React.useMemo(() => names.map((_, i) => i).sort((a, b) => hue(a) - hue(b)), [W]);
  const comps = (a) => W.pairs.filter(p => p[0] === a || p[1] === a)
    .map(p => ({ j: p[0] === a ? p[1] : p[0], n: p[2], lift: p[3] })).sort((x, y) => y.lift - x.lift);
  const C = comps(act), near = C.filter(c => c.lift >= 1).slice(0, 6);
  const maxLift = Math.max(1.5, ...near.map(c => c.lift));
  const T = W.themes[act];
  const col = (i, l, c) => "oklch(" + (l || 0.72) + " " + (c || 0.14) + " " + hue(i) + ")";
  // arc diagram geometry
  const VW = 760, BASE = 138, L = 26, R = 108, n = order.length;   // R leaves room for the last labels, which run down-right
  const xOf = (i) => L + (order.indexOf(i) / (n - 1)) * (VW - L - R);
  const maxPlays = Math.max(...W.themes.map(t => t.plays));
  // phone: 28 wrapped chips were a screen and a half of buttons. One swipeable line instead, most-read
  // themes first (W.themes is already in that order), with the selected chip brought into view on mount.
  const chipsRef = React.useRef(null);
  React.useEffect(() => {
    const el = chipsRef.current; if (!el) return;
    const on = el.querySelector('[data-on="true"]'); if (on) el.scrollLeft = Math.max(0, on.offsetLeft - 16);
  }, [narrow]);
  return (
    <div className="st-tw">
      {narrow ? (
        <div className="st-tw-chips" ref={chipsRef}>
          {names.map((_, i) => (
            <button key={i} className="st-tw-chip" data-on={stack.indexOf(i) >= 0 ? "true" : undefined} onClick={() => setSel(i)}
              style={stack.indexOf(i) >= 0 ? { borderColor: col(i), color: col(i, 0.86, 0.11) } : undefined}>
              <i style={{ background: col(i) }} />{names[i]}
            </button>
          ))}
        </div>
      ) : (
        <svg viewBox={"0 0 " + VW + " 284"} width="100%" style={{ display: "block", overflow: "visible" }} onMouseLeave={() => setHot(null)}>
          <line x1={L} x2={VW - R} y1={BASE} y2={BASE} stroke="var(--rule)" strokeWidth="1" />
          {C.filter(c => c.lift >= 1).map(c => {
            const x1 = Math.min(xOf(act), xOf(c.j)), x2 = Math.max(xOf(act), xOf(c.j)), rx = (x2 - x1) / 2, ry = Math.min(rx, 112);
            return <path key={c.j} d={"M" + x1.toFixed(1) + " " + BASE + " A" + rx.toFixed(1) + " " + ry.toFixed(1) + " 0 0 1 " + x2.toFixed(1) + " " + BASE}
              fill="none" stroke={col(c.j)} strokeWidth={Math.max(1, Math.min(6, Math.sqrt(c.n) / 2.6)).toFixed(1)}
              strokeLinecap="round" opacity={Math.min(1, 0.28 + (c.lift - 1) * 0.5).toFixed(2)} />;
          })}
          {order.map(i => {
            const on = i === act || stack.indexOf(i) >= 0, linked = C.some(c => c.j === i && c.lift >= 1);
            const r = 2.6 + Math.sqrt(W.themes[i].plays / maxPlays) * 4.2;
            return (
              <g key={i} style={{ cursor: "pointer" }} onMouseEnter={() => setHot(i)} onClick={() => setSel(i)}
                opacity={on || linked ? 1 : 0.42}>
                {/* HIT AREAS FOLLOW THE LABEL. Each theme used to own an upright 26px column under its dot,
                    but the labels run down and to the right at 52 degrees — so a label lay under the
                    columns of the next four themes, and pointing at it lit one of those instead. The
                    target is now a disc on the dot plus a strip rotated with the text; neighbouring
                    strips sit 18px apart across their length, so they cannot overlap. */}
                <circle cx={xOf(i)} cy={BASE} r="10" fill="transparent" />
                <rect x={xOf(i) - 4} y={BASE + 3} width={names[i].length * 6 + 14} height="15" fill="transparent"
                  transform={"rotate(52 " + xOf(i) + " " + (BASE + 13) + ")"} />
                <circle cx={xOf(i)} cy={BASE} r={on ? r + 1.6 : r} fill={on ? col(i) : "var(--bg)"} stroke={col(i)} strokeWidth="1.6" />
                <text x={xOf(i)} y={BASE + 13} transform={"rotate(52 " + xOf(i) + " " + (BASE + 13) + ")"} textAnchor="start" fontSize="9.5"
                  fontFamily="var(--mono)" letterSpacing=".04em" fill={on ? col(i, 0.86, 0.11) : "var(--ink-soft)"}>{names[i]}</text>
              </g>
            );
          })}
        </svg>
      )}
      <div className="st-tw-stack">
        <span className="st-tw-stack-l">{many ? "stacked" : "selected"}</span>
        {stack.map((i, k) => (
          <button key={i} className="st-tw-chip" data-on="true" onClick={() => setSel(i)} disabled={stack.length === 1}
            style={{ borderColor: col(i), color: col(i, 0.86, 0.11) }} title={stack.length > 1 ? "take " + names[i] + " off the stack" : names[i]}>
            <i style={{ background: col(i) }} />{names[i]}{stack.length > 1 ? <b>×</b> : null}
          </button>
        ))}
        <span className="st-tw-stack-h">{stack.length >= 4 ? "four is the limit — a new pick replaces the last" : "pick another theme to stack it"}</span>
      </div>
      <div className="st-tw-detail">
        <div>
          <div className="st-yir-h"><span style={{ color: col(act, 0.84, 0.12) }}>{T.t}</span> · {fmt(T.n)} songs · keeps company with</div>
          {near.length ? near.map(c => (
            <div key={c.j} className="st-tw-comp" onMouseEnter={() => setHot(null)} onClick={() => setSel(c.j)} title={(stack.indexOf(c.j) >= 0 ? "take off the stack: " : "stack with: ") + names[c.j]}>
              <span className="st-tw-cn"><i style={{ background: col(c.j) }} />{names[c.j]}</span>
              <div className="st-tw-track"><div style={{ width: (c.lift / maxLift * 100) + "%", borderColor: col(c.j), background: "oklch(0.70 0.14 " + hue(c.j) + " / 0.16)" }} /></div>
              <span className="st-tw-num"><b>{c.lift.toFixed(1)}×</b> {c.n} songs · {Math.round(c.n / T.n * 100)}%</span>
            </div>
          )) : <div className="st-sub" style={{ marginTop: 4 }}>Nothing meets it more often than chance — it mostly travels alone.</div>}
          <div className="st-tw-key">bar = how many times more often than chance the two share a song · % = share of this theme's songs</div>
        </div>
        {many ? (
          <div>
            <div className="st-yir-h">Songs that carry all {stack.length}{combo ? " · " + fmt(combo.length) : ""}</div>
            {!combo ? <div className="st-sub" style={{ marginTop: 4 }}>Reading the theme sets…</div>
              : !combo.length ? <div className="st-sub" style={{ marginTop: 4 }}>No read song carries all of these. Take one off the stack.</div>
              : (comboAll ? combo.slice(0, 40) : combo.slice(0, 6)).map((sg, k) => {
                const an = TS.artists[sg[0]];
                return (
                  <div key={k} className="st-row" data-link={true} onClick={() => go("track", R0.slug(an) + "~" + R0.slug(sg[1]))}>
                    <GenCover hue={artistHue(an)} name={an} size={34} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name" style={{ fontStyle: "italic" }}>{sg[1]}</div>
                      <div className="st-row-sub">{an} · {fmt(sg[2])} plays</div>
                      {sg[4] ? <div className="st-means">{sg[4]}</div> : null}
                    </div>
                  </div>
                );
              })}
            {combo && combo.length > 6 ? (
              <button className="st-more" onClick={() => setComboAll(v => !v)} aria-expanded={comboAll}>
                {comboAll ? "show fewer" : "show " + Math.min(40, combo.length) + (combo.length > 40 ? " of " + fmt(combo.length) : "")}
              </button>
            ) : null}
          </div>
        ) : (
        <div>
          <div className="st-yir-h">What it sounds like here</div>
          {T.songs.map(sg => (
            <div key={sg.id} className="st-row" data-link={true} onClick={() => go("track", sg.id)}>
              <GenCover hue={sg.hue} name={sg.artist} size={34} radius={4} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="st-row-name" style={{ fontStyle: "italic" }}>{sg.title}</div>
                <div className="st-row-sub">{sg.artist} · {fmt(sg.plays)} plays</div>
                {sg.means ? <div className="st-means">{sg.means}</div> : null}
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}

// ── ThemeYears: the reads' themes through time ───────────────────────────────────────────────
// (2026-12-15.) Lyrical diet stacks a classifier's eighteen buckets by year. This is the same
// question asked of the READS: for each year, how much of that year's read listening fell on a
// song carrying each theme. Drawn as a grid — a theme per row, a year per column, the cell's
// depth the theme's share that year measured against the theme's own best year — and the rows
// are ordered by WHEN each theme weighed most, so the colour drifts from the top-left to the
// bottom-right and the eye gets the whole migration at once. The strip above the columns is the
// honesty row: how much of each year has a read at all. The outlined cell is the theme's peak.
function ThemeYears({ TY, narrow, go }) {
  // INTERACTION (2026-12-16, Fuad: "hovers do not seem to show anything… hovering and/or clicking
  // on it [should show] something more that made sense, perhaps under the visualization").
  // The grid always answered a hover — in one line under twenty-eight rows, off the bottom of the
  // screen for anyone pointing at the top of it. Two changes:
  //   · the readout STICKS to the bottom of the viewport for as long as the grid is on screen, and
  //     the hovered cell's row, column and year light up, so a hover is answered where it is seen;
  //   · a CLICK pins the cell and opens a panel under the grid: that theme across every year (bars
  //     you can click to walk the years) and the songs that carried it in the pinned year, each
  //     with its one-line reading. The songs come from the lazy theme-years.js, fetched the first
  //     time the grid is touched.
  const [hi, setHi] = React.useState(null);     // hovered cell: [theme index, year index]
  const [pin, setPin] = React.useState(null);   // clicked cell — stays until clicked again or closed
  const [all, setAll] = React.useState(false);
  const [want, setWant] = React.useState(false);
  const [deep, setDeep] = React.useState(window.ROTATION_THEME_YEARS || null);
  React.useEffect(() => {
    if (!want || deep) return;
    return window.ensureShard("theme-years.js", "ROTATION_THEME_YEARS", () => setDeep(window.ROTATION_THEME_YEARS || null));
  }, [want]);
  const Y = TY.years, n = Y.length;
  const rows = React.useMemo(() => TY.themes.map((t, i) => {
    const tot = t.v.reduce((a, b) => a + b, 0) || 1;
    return { ...t, i, com: t.v.reduce((a, b, j) => a + b * j, 0) / tot, max: Math.max(1, ...t.v) };
  }).sort((a, b) => a.com - b.com), [TY]);
  const shown = narrow && !all ? rows.slice(0, 10) : rows;
  const cols = { gridTemplateColumns: "repeat(" + n + ", minmax(0, 1fr))" };
  const cur = hi || pin;                         // what the readout speaks about
  const R = cur ? rows.find(r => r.i === cur[0]) : null;
  const P = pin ? rows.find(r => r.i === pin[0]) : null;
  const touch = (i, j) => { setHi([i, j]); if (!want) setWant(true); };
  const press = (i, j) => { setPin(pin && pin[0] === i && pin[1] === j ? null : [i, j]); if (!want) setWant(true); };
  // the songs behind one cell: { n, songs: [{ artist, title, id, means, plays }] }
  const cellOf = (i, j) => {
    const c = deep && deep.cells[i] && deep.cells[i][j]; if (!c) return null;
    const songs = []; for (let k = 1; k < c.length; k += 2) { const sg = deep.songs[c[k]]; if (sg) songs.push({ artist: sg[0], title: sg[1], id: sg[2], means: sg[3], plays: c[k + 1] }); }
    return { n: c[0], songs };
  };
  const curCell = cur ? cellOf(cur[0], cur[1]) : null, pinCell = pin ? cellOf(pin[0], pin[1]) : null;
  const pct = (v) => (v / 10).toFixed(1);
  return (
    <div className="st-ty" onMouseLeave={() => setHi(null)}>
      <div className="st-ty-row st-ty-head">
        <span className="st-ty-name">how much of the year is read</span>
        <div className="st-ty-cells" style={cols}>
          {Y.map((y, j) => <i key={y} className="st-ty-cov" title={y + " — " + TY.cov[j] + "% of plays have a read"}><b style={{ height: Math.max(2, TY.cov[j] / 100 * 16) }} /></i>)}
        </div>
        <span className="st-ty-now">{TY.cov[0]}% → {TY.cov[n - 1]}%</span>
      </div>
      {shown.map(r => {
        const h = ST_THEME_HUE(r.t);
        return (
          <div key={r.t} className="st-ty-row" data-on={cur && cur[0] === r.i ? "true" : undefined}>
            <span className="st-ty-name"><i style={{ background: "oklch(0.70 0.15 " + h + ")" }} />{r.t}</span>
            <div className="st-ty-cells" style={cols}>
              {r.v.map((v, j) => {
                const isPin = pin && pin[0] === r.i && pin[1] === j, isHi = hi && hi[0] === r.i && hi[1] === j;
                return (
                  <i key={j} onMouseEnter={() => touch(r.i, j)} onClick={() => press(r.i, j)}
                    data-col={cur && cur[1] === j && cur[0] !== r.i ? "true" : undefined}
                    style={{ background: "oklch(0.70 0.15 " + h + " / " + (0.05 + 0.85 * v / r.max).toFixed(2) + ")",
                      boxShadow: isPin ? "inset 0 0 0 1.5px var(--accent)" : isHi ? "inset 0 0 0 1px var(--ink)" : j === r.pk ? "inset 0 0 0 1px oklch(0.88 0.09 " + h + ")" : undefined }} />
                );
              })}
            </div>
            <span className="st-ty-now">{Math.round(r.v[n - 1] / 10)}%
              <small style={{ color: r.d > 0 ? "oklch(0.78 0.13 150)" : r.d < 0 ? "oklch(0.72 0.14 25)" : undefined }}>{r.d > 0 ? "+" : ""}{(r.d / 10).toFixed(1)}</small></span>
          </div>
        );
      })}
      <div className="st-ty-row st-ty-axis">
        <span className="st-ty-name" />
        <div className="st-ty-cells" style={cols}>{Y.map((y, j) => <span key={y} data-on={cur && cur[1] === j ? "true" : undefined}>{(n - 1 - j) % 2 === 0 || (cur && cur[1] === j) ? "’" + String(y).slice(2) : ""}</span>)}</div>
        <span className="st-ty-now">now<small>since</small></span>
      </div>
      {narrow && rows.length > 10 && (
        <button className="st-more" onClick={() => setAll(v => !v)} aria-expanded={all}>{all ? "show fewer" : "show all " + rows.length}</button>
      )}
      {/* the readout — sticks to the bottom of the screen while the grid is in view */}
      <div className="st-ty-read" data-live={R ? "true" : undefined}>
        {R ? (
          <>
            <b>{Y[cur[1]]}</b> · <span style={{ color: "oklch(0.84 0.12 " + ST_THEME_HUE(R.t) + ")" }}>{R.t}</span> — on {pct(R.v[cur[1]])}% of that year's read
            plays{cur[1] === R.pk ? ", its peak" : <> (peak {pct(R.v[R.pk])}% in {Y[R.pk]})</>}
            {curCell && curCell.songs.length ? <>; {curCell.n} {curCell.n === 1 ? "song" : "songs"} carried it, most of all <b>{curCell.songs[0].title}</b> by {curCell.songs[0].artist} ({curCell.songs[0].plays})</> : null}.
            {!pin || pin[0] !== cur[0] || pin[1] !== cur[1] ? <i> {narrow ? "Tap" : "Click"} to keep it open.</i> : null}
          </>
        ) : <i>Each cell is a theme's share of one year, shaded against its own best year; the outlined cell is that peak. {narrow ? "Tap a cell to open it." : "Hover a cell to read it, click to open it."}</i>}
      </div>
      {/* the pinned cell, opened: the theme across the years, and the songs that carried it that year */}
      {P ? (() => {
        const h = ST_THEME_HUE(P.t), j = pin[1];
        return (
          <div className="st-ty-pin" style={{ "--th": h }}>
            <div className="st-ty-pin-h">
              <div>
                <div className="st-ty-pin-t"><em>{P.t}</em> in {Y[j]}</div>
                <div className="st-ty-pin-s">on {pct(P.v[j])}% of that year's read plays{j === P.pk ? " — its peak" : " · peak " + pct(P.v[P.pk]) + "% in " + Y[P.pk]}
                  {pinCell ? " · " + pinCell.n + (pinCell.n === 1 ? " song" : " songs") + " carried it" : ""} · {TY.cov[j]}% of {Y[j]} has a read</div>
              </div>
              <button className="st-ty-pin-x" onClick={() => setPin(null)} aria-label="close">✕</button>
            </div>
            <div className="st-ty-pin-b">
              <div className="st-ty-bars" role="group" aria-label={P.t + " through the years"}>
                {P.v.map((v, k) => (
                  <button key={k} data-on={k === j ? "true" : undefined} onClick={() => setPin([P.i, k])} title={Y[k] + " — " + pct(v) + "%"}>
                    <i style={{ height: Math.max(3, v / P.max * 100) + "%" }} />
                    <span>{k === j || k === 0 || k === n - 1 ? "’" + String(Y[k]).slice(2) : ""}</span>
                  </button>
                ))}
              </div>
              <div className="st-ty-songs">
                {pinCell ? (pinCell.songs.length ? pinCell.songs.map(sg => (
                  <div key={sg.id} className="st-ty-song" data-link={true} onClick={() => go("track", sg.id)}>
                    <div className="st-ty-song-t"><b>{sg.title}</b> <span>{sg.artist}</span><small>{sg.plays} {sg.plays === 1 ? "play" : "plays"} in {Y[j]}</small></div>
                    {sg.means ? <div className="st-ty-song-m">{sg.means}</div> : null}
                  </div>
                )) : <div className="st-ty-song-m">No read song carried it that year.</div>) : <div className="st-ty-song-m">loading the songs…</div>}
              </div>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}

// ── DeviceCensus: how the songs are built ────────────────────────────────────────────────────
// (2026-12-15.) Every read carries a one-line note on the single device that makes the song work.
// INSIGHTS.DEVICES sorts those notes by the words they themselves use (the build comment has the
// rule and its limit: a note that names none of these moves is not counted, and the page says how
// many that is). Ranked bars for the moves; pick one and the two columns under it answer who leans
// on it — artists by LIFT, their share of read songs using it over the library's — and what it
// looks like, in the note's own words, on the most-played songs that use it.
const ST_DEVICE_HUE = { repeat: 300, title: 45, ending: 20, mask: 335, breaks: 5, grammar: 200, borrowed: 100, swap: 170,
  pronoun: 240, sound: 140, question: 270, voices: 62, list: 82, tongue: 220 };
function DeviceCensus({ DV, narrow, go, hasPage }) {
  const [sel, setSel] = React.useState(0);
  const max = Math.max(...DV.devices.map(d => d.n));
  const D = DV.devices[sel] || DV.devices[0];
  const hue = (d) => (ST_DEVICE_HUE[d.k] != null ? ST_DEVICE_HUE[d.k] : hashInt(String(d.k), 5) % 360);
  const maxLift = Math.max(1.5, ...D.artists.map(a => a.lift));
  return (
    <div className="st-dv">
      <div className="st-dv-bars">
        {DV.devices.map((d, i) => (
          <div key={d.k} className="st-dv-row" data-on={i === sel ? "true" : undefined} onClick={() => setSel(i)}
            title={d.n + " of " + DV.songs + " read songs"}>
            <span className="st-dv-name" style={i === sel ? { color: "oklch(0.86 0.11 " + hue(d) + ")" } : undefined}>{d.d}</span>
            <div className="st-dv-track">
              <div style={{ width: (d.n / max * 100) + "%", borderColor: "oklch(0.70 0.14 " + hue(d) + " / " + (i === sel ? 1 : 0.6) + ")",
                background: "oklch(0.70 0.14 " + hue(d) + " / " + (i === sel ? 0.36 : 0.12) + ")" }} />
            </div>
            <span className="st-dv-num"><b>{fmt(d.n)}</b> {(d.n / DV.songs * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
      <div className="st-tw-detail">
        <div>
          <div className="st-yir-h"><span style={{ color: "oklch(0.84 0.12 " + hue(D) + ")" }}>{D.d}</span> · who leans on it</div>
          {D.artists.length ? D.artists.map(a => (
            <div key={a.artistId} className="st-tw-comp" data-link={hasPage(a.artistId)} onClick={() => hasPage(a.artistId) && go("artist", a.artistId)}>
              <span className="st-tw-cn">{a.name}</span>
              <div className="st-tw-track"><div style={{ width: (a.lift / maxLift * 100) + "%", borderColor: "oklch(0.70 0.14 " + a.hue + ")", background: "oklch(0.70 0.14 " + a.hue + " / 0.16)" }} /></div>
              <span className="st-tw-num"><b>{a.lift.toFixed(1)}×</b> {a.n} of {a.of}</span>
            </div>
          )) : <div className="st-sub" style={{ marginTop: 4 }}>No artist with enough read songs leans on it more than the library does.</div>}
          <div className="st-tw-key">bar = the artist's share of read songs using it, against the library's · n of m = their read songs</div>
        </div>
        <div>
          <div className="st-yir-h">For instance</div>
          {D.songs.map(sg => (
            <div key={sg.id} className="st-row" data-link={true} onClick={() => go("track", sg.id)}>
              <GenCover hue={sg.hue} name={sg.artist} size={34} radius={4} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="st-row-name" style={{ fontStyle: "italic" }}>{sg.title}</div>
                <div className="st-row-sub">{sg.artist} · {fmt(sg.plays)} plays</div>
                <div className="st-means">{sg.built}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Who rose, who fell: the artist rows of the slope chart ───────────────────────────────────
// Fuad 2026-09-14: "I only wanted to transition the artist movements, so their texts and bars
// moving, the rest of the new on charts, probably just appearing." The module used to remount
// wholesale on a pair change — one keyed fade over the headline, the caption AND the chart — so
// nothing could travel: every dot was a brand new node at its new height. The rows now live in
// their own component, keyed by artist name, which is what lets React hand the same <g> back on
// the next pair; each artist's two endpoints then ease from where they are to where they belong.
//
// Two deliberate limits. An artist that was not on the previous pair's chart is SEEDED at its
// target, so it appears rather than flying in from an address it never had. And the line weight
// and opacity read from the TARGET ranks, not the in-flight ones, so a line does not thin and
// thicken while it swings.
//
// The easing is a rAF loop rather than a CSS transition because an SVG <line>'s x1/y1/x2/y2 are
// plain attributes, not the CSS geometry properties cx/cy/r/x/y — they cannot be transitioned.
// Fourteen rows re-rendering for about twenty-five frames is cheap. prefers-reduced-motion skips
// the loop and snaps.
function SlopeRows({ rows, X_L, X_R, goIf, isClickable, maxChars }) {
  const [, bump] = React.useReducer((n) => n + 1, 0);
  const [hot, setHot] = React.useState(null);   // hovered artist — their line lifts, others dim
  const posRef = React.useRef(new Map());
  const rafRef = React.useRef(0);
  const calm = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const targets = new Map(rows.map((r) => [r.name, { y1: r.y1, y2: r.y2 }]));
  for (const [name, t] of targets) if (!posRef.current.has(name)) posRef.current.set(name, { y1: t.y1, y2: t.y2 });
  for (const name of Array.from(posRef.current.keys())) if (!targets.has(name)) posRef.current.delete(name);

  const sig = rows.map((r) => r.name + ":" + r.y1 + ":" + r.y2).join("|");
  React.useEffect(() => {
    if (calm) {
      for (const [name, t] of targets) posRef.current.set(name, { y1: t.y1, y2: t.y2 });
      bump();
      return;
    }
    const step = () => {
      let moving = false;
      for (const [name, t] of targets) {
        const p = posRef.current.get(name);
        if (!p) continue;
        for (const k of ["y1", "y2"]) {
          const to = t[k], from = p[k];
          // an endpoint that gains or loses a year has no path to travel — it cuts
          if (to === null || from === null) { if (from !== to) { p[k] = to; moving = true; } continue; }
          const d = to - from;
          if (Math.abs(d) < 0.25) { p[k] = to; } else { p[k] = from + d * 0.22; moving = true; }
        }
      }
      bump();
      if (moving) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [sig]);

  const cap = maxChars || 18;
  const trunc = (n) => (n.length > cap ? n.slice(0, cap - 1) + "\u2026" : n);
  return (
    <>
      {rows.map((r) => {
        const p = posRef.current.get(r.name) || { y1: r.y1, y2: r.y2 };
        const y1 = p.y1, y2 = p.y2;
        const col = "oklch(0.72 0.14 " + r.hue + ")";
        const rising = r.y1 !== null && r.y2 !== null && r.y2 < r.y1;
        const falling = r.y1 !== null && r.y2 !== null && r.y2 > r.y1;
        const strokeW = rising ? 2.0 : 1.3;
        const op = rising ? 0.9 : falling ? 0.55 : 0.78;
        const click = isClickable(r.name);
        const cur = { cursor: click ? "pointer" : "default" };
        return (
          <g key={r.name} onMouseEnter={() => setHot(r.name)} onMouseLeave={() => setHot(null)}
            style={{ opacity: hot && hot !== r.name ? 0.15 : 1, transition: "opacity .18s ease" }}>
            {y1 !== null && y2 !== null && (
              <line x1={X_L} y1={y1.toFixed(1)} x2={X_R} y2={y2.toFixed(1)}
                stroke={col} strokeWidth={strokeW} strokeLinecap="round" opacity={op} />
            )}
            {/* ghost "new" line from the left edge if only in cur */}
            {y1 === null && y2 !== null && (
              <line x1={X_L} y1={y2.toFixed(1)} x2={X_R} y2={y2.toFixed(1)}
                stroke={col} strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
            )}
            {/* ghost "gone" line to the right edge if only in prev */}
            {y1 !== null && y2 === null && (
              <line x1={X_L} y1={y1.toFixed(1)} x2={X_R} y2={y1.toFixed(1)}
                stroke={col} strokeWidth="1" strokeDasharray="3 3" opacity="0.35" />
            )}
            {y1 !== null && (
              <g style={cur} onClick={() => goIf(r.name)}>
                <circle cx={X_L} cy={y1.toFixed(1)} r="3.5" fill={col} opacity={op} />
                <text x={X_L - 8} y={(y1 + 3.8).toFixed(1)} fill={col} fontSize="9.5" opacity={op}
                  fontFamily="var(--mono)" textAnchor="end">
                  {trunc(r.name)}
                  <tspan fill="var(--ink-faint)" fontSize="8.5"> {r.prevP}</tspan>
                </text>
              </g>
            )}
            {y2 !== null && (
              <g style={cur} onClick={() => goIf(r.name)}>
                <circle cx={X_R} cy={y2.toFixed(1)} r="3.5" fill={col} opacity={op} />
                <text x={X_R + 8} y={(y2 + 3.8).toFixed(1)} fill={col} fontSize="9.5" opacity={op}
                  fontFamily="var(--mono)" textAnchor="start">
                  {trunc(r.name)}
                  <tspan fill="var(--ink-faint)" fontSize="8.5"> {r.curP}</tspan>
                </text>
              </g>
            )}
            {y1 === null && y2 !== null && (
              <text x={X_L - 8} y={(y2 + 3.8).toFixed(1)} fill={col} fontSize="8" opacity="0.55"
                fontFamily="var(--mono)" textAnchor="end" fontStyle="italic">new</text>
            )}
            {y1 !== null && y2 === null && (
              <text x={X_R + 8} y={(y1 + 3.8).toFixed(1)} fill={col} fontSize="8" opacity="0.55"
                fontFamily="var(--mono)" textAnchor="start" fontStyle="italic">gone</text>
            )}
          </g>
        );
      })}
    </>
  );
}

// TweenNum LIVES IN rotation-core.jsx NOW (2026-09-19). The Overview took it up for its stat
// strip and Scrobbles counter, and core loads first — two declarations of the same name at
// shared top-level scope is a trap, so the one copy sits beside Spark. Used below, unchanged.

// Swipe (touch) and arrow keys (while hovered) drive a prev/next pair — the year-in-review and
// slope-chart navs only had the two small buttons.
function usePairNav(ref, prev, next) {
  React.useEffect(() => {
    const el = ref.current; if (!el) return;
    let x0 = null, y0 = null, over = false;
    const ts = (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; };
    const te = (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx > 0 ? prev : next)();
      x0 = null;
    };
    const en = () => { over = true; }, lv = () => { over = false; };
    const kd = (e) => {
      if (!over || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowLeft") { prev(); e.preventDefault(); }
      else if (e.key === "ArrowRight") { next(); e.preventDefault(); }
    };
    el.addEventListener("touchstart", ts, { passive: true }); el.addEventListener("touchend", te);
    el.addEventListener("mouseenter", en); el.addEventListener("mouseleave", lv);
    window.addEventListener("keydown", kd);
    return () => {
      el.removeEventListener("touchstart", ts); el.removeEventListener("touchend", te);
      el.removeEventListener("mouseenter", en); el.removeEventListener("mouseleave", lv);
      window.removeEventListener("keydown", kd);
    };
  });
}

// ════════════════════════ STORIES ════════════════════════

// "The songs you own twice" — the cross-library covers graph (mb-covers-story.js, lazy).
// Each entry: {t: title, w: [writers], p: [[artistSlug, artistName, trackSlug|null]]}
function CoversStory({ go }) {
  const [open, setOpen] = React.useState(false);   // 12 at rest; the whole list on demand (2026-12-15)
  const [d, setD] = React.useState(window.ROTATION_COVSTORY || null);
  React.useEffect(() => window.ensureShard("mb-covers-story.js", "ROTATION_COVSTORY", () => setD(window.ROTATION_COVSTORY || null)), []);   // audit B2 2026-09-22
  if (!d || !d.length) return null;
  const top = open ? d : d.slice(0, 12);
  return (
    <section className="st-card st-hero">
      <div className="st-label">The songs you own twice</div>
      <div className="st-big"><em>{d.length}</em> songs live more than once in your library.</div>
      <div className="st-sub">The same composition, recorded by different artists you actually play — found by joining every top track to its MusicBrainz work. The champion: <em>{top[0].t}</em>, held by {top[0].p.length} of your artists.</div>
      <div style={{ display: "grid", gap: 9, marginTop: 14 }}>
        {top.map((g, i) => (
          <div key={i} style={{ fontSize: 13 }}>
            <b>{g.t}</b>{g.w && g.w.length ? <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: 8 }}>written by {g.w.slice(0, 2).join(", ")}</span> : null}
            <div className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-soft)", marginTop: 2 }}>
              {g.p.map(([sl, n, ts], j) => (
                <React.Fragment key={sl + j}>{j > 0 ? " · " : ""}<a className="st-alink" onClick={() => ts ? go("track", sl + "~" + ts) : go("artist", sl)}>{n}</a></React.Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>
      {d.length > 12 && (
        <button className="st-more" onClick={() => setOpen(v => !v)} aria-expanded={open}>
          {open ? "show the top 12" : `show all ${d.length} shared songs`}
        </button>
      )}
    </section>
  );
}

const SHOW_STORIES_LEDE = false;
function StoriesView({ t, go, seed }) {
  const R = window.ROTATION;
  const I = R.INSIGHTS;
  // ── TOC / chapters / deep links ──
  // Sections self-register: after render we read each card's .st-label from the DOM (conditional
  // cards are handled for free) and assign stable ids — that id set is what #stories/<slug> resolves
  // against, for all 41 of them. The RAIL is a level above: the nine .st-chapter dividers, also read
  // out of the DOM in order, scroll-spied by range (2026-09-21 — see the registration effect).
  const feedRef = React.useRef(null);
  const [toc, setToc] = React.useState([]);
  const [active, setActive] = React.useState("");
  // NARROW SQUEEZE (Fuad 2026-12-15, Fold 5 cover screen): below 480px the 34px rail lane is too
  // much of a ~344px viewport. The full tabulation still shows when the rail fires — on mount, and
  // again on a rail tap — but only briefly; then data-squeeze lands on the view root and the lane
  // halves (feed 17px, rail at 2px). CSS-gated to ≤480px, so nothing moves on wider screens.
  // Hooks here with the rest, ABOVE every early return (React #310, same note as The Reading).
  const [scOpen, setScOpen] = React.useState(false);     // The scores you lived in — full list open?
  // viewport width as state (2026-12-15): Who rose, who fell picks its canvas from it, and a Fold
  // opening or a rotation has to re-lay the chart. rAF-throttled; one listener for the whole feed.
  const [vw, setVw] = React.useState(typeof window !== "undefined" ? window.innerWidth : 1200);
  React.useEffect(() => {
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; setVw(window.innerWidth); }); };
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const narrowFeed = vw < 700;   // one phone/desktop switch for the feed's charts and folding lists
  const [squeeze, setSqueeze] = React.useState(false);
  const sqT = React.useRef(null);
  const armSqueeze = React.useCallback(() => {
    setSqueeze(false);
    if (sqT.current) clearTimeout(sqT.current);
    sqT.current = setTimeout(() => setSqueeze(true), 1800);
  }, []);
  React.useEffect(() => { armSqueeze(); return () => { if (sqT.current) clearTimeout(sqT.current); }; }, [armSqueeze]);
  // REAL ALBUM ART FOR "ALBUM WEEKS" (Fuad 2026-09-14: it showed "only placeholders currently").
  // GenCover draws a generated sleeve when it has no image, which is right for an ARTIST — there is
  // no canonical picture of one — but an album has an actual cover, and 19,948 of the media index's
  // 33,018 albums carry one. The index is lazy and not otherwise needed here, so it loads after
  // paint and the sleeves upgrade in place when it lands; the placeholder is the fallback, not the
  // default. Declared with the other hooks, above every early return.
  const [mediaReady, setMediaReady] = React.useState(!!window.ROTATION_MEDIA);
  React.useEffect(() => {
    // audit B2 2026-09-22: this was the fourth id for media-index.js ("rotation-media-js").
    // One tag now, so a Stories→Explore hop can no longer re-parse ~8 MB mid-flight.
    return window.ensureShard("media-index.js", "ROTATION_MEDIA", () => setMediaReady(true));
  }, []);
  // THE READING (2026-09-21) — the listening portrait + four era digests. Authored prose, not a
  // computed insight, so it lives in its own tracked file (reading.js) instead of the rebuilt data
  // shards, and index.html does not carry it: ~5 KB of text nobody needs until they reach this
  // feed. Same lazy idiom as the album index above and day-series on Overview — id-guarded
  // loadScript, state set on arrival, module renders nothing until then (no placeholder: a card
  // that flashes an empty frame is worse than one that simply appears). Declared here with the
  // other hooks, ABOVE every early return — a hook under a conditional return is React #310 at
  // runtime and check-jsx cannot see it.
  const [reading, setReading] = React.useState(window.ROTATION_READING || null);
  React.useEffect(() => {
    // audit B2 2026-09-22 — ensureShard; the module still renders nothing until data lands, and
    // a 404 now resolves to that same nothing instead of an un-fired callback.
    return window.ensureShard("reading.js", "ROTATION_READING", () => setReading(window.ROTATION_READING || null));
  }, []);
  const [readingOpen, setReadingOpen] = React.useState({});   // era index → expanded? (all collapsed at rest, any number may be open)

  // ════ THREE LAB MODULES GRADUATE (2026-09-21) ════════════════════════════════════════════
  // The comfort zone · Lyrical diet · Who brought you here, ported out of rotation-lab.jsx. Each
  // reads as a STORY at rest — claim first, then evidence rows — but KEEPS the prototype's input
  // (Fuad: "interactivity is key, providing power to the audience"), so the reader can aim it.
  // EVERY hook below sits here with the rest, ABOVE every early return: a hook under a
  // conditional is React #310 at runtime and check-jsx cannot see it (same note as The Reading).
  const [czPick, setCzPick] = React.useState("");        // comfort-zone scorer input
  const [dietSel, setDietSel] = React.useState(null);    // lyrical-diet theme PINNED by a chip click — drives the stack AND the exemplar panel
  const [dietHot, setDietHot] = React.useState(null);    // …and the one merely hovered (2026-09-21): previews the stack, NEVER the panel
  const [dietAll, setDietAll] = React.useState(false);   // …and whether the long tail of chips is open
  const [genPick, setGenPick] = React.useState("");      // genealogy tracer input
  // genealogy.js is lazy (slug → [who you heard just before, first play]); the module renders
  // nothing until it lands, exactly like The Reading below. A 404 leaves genReady false forever,
  // which is the intended degrade — the section simply never appears.
  const [genReady, setGenReady] = React.useState(!!window.ROTATION_GENEALOGY);
  React.useEffect(() => {
    if (window.ROTATION_GENEALOGY) { if (!genReady) setGenReady(true); return; }
    // the lab pulls the same file: ensureShard derives one tag from the filename (audit B2
    // 2026-09-22), so whichever route asks first pays and the other piggybacks — no longer a
    // convention two call sites have to agree on. genReady still turns on DATA, so the
    // intended degrade (404 → the section never appears) is unchanged.
    return window.ensureShard("genealogy.js", "ROTATION_GENEALOGY", () => setGenReady(!!window.ROTATION_GENEALOGY));
  }, []);
  // ONE memoised option list under BOTH datalists below. A React element array is an immutable
  // description, so the same array may hang under two parents; what it saves is rebuilding 1,061
  // options on every keystroke in either input.
  const artistOptions = React.useMemo(() => (R.ARTISTS || []).map(a => <option key={a.id} value={a.name} />), []);

  // ── THE COMFORT ZONE ── the six bands, plus the two precomputed story rows.
  // AUDIO_DIST.cdf[axis] is a 101-bucket cumulative curve in per-mille of PLAYS, so p25/p50/p75
  // are quantile reads of every play logged, not an average over artists — which is why the
  // bracket can end up narrower than any single artist sits.
  const comfort = React.useMemo(() => {
    const D = R.AUDIO_DIST;
    if (!D || !D.cdf || !D.axes || !D.axes.length) return null;
    const q = (c, pm) => { for (let v = 0; v <= 100; v++) if (c[v] >= pm) return v; return 100; };
    const bands = D.axes.map((name, i) => {
      const c = D.cdf[i];
      const dens = c.map((v, j) => (j ? v - c[j - 1] : v));   // cumulative → per-bucket mass
      return { name, label: ST_FP_LABEL[name] || name, p25: q(c, 250), p50: q(c, 500), p75: q(c, 750), dens, max: Math.max.apply(null, dens) };
    });
    const byWidth = bands.slice().sort((a, b) => (a.p75 - a.p25) - (b.p75 - b.p25));
    // THE STORY ROWS. Universe: the 100 heaviest artists carrying a measured audio row — small
    // enough that "the outlier you love anyway" means something (a twelve-play curio outside the
    // band on six axes is noise, not a story) and cheap enough to score once at mount.
    const pool = (R.ARTISTS || []).slice().sort((a, b) => b.plays - a.plays)
      .filter(a => R.AUDIO && R.AUDIO[a.id]).slice(0, 100);
    const scored = pool.map(a => {
      const row = R.AUDIO[a.id];
      const miss = []; let hits = 0, dist = 0;
      for (const b of bands) {
        const v = Math.round((row[ST_FP_COL[b.name]] || 0) * 100);
        if (v >= b.p25 && v <= b.p75) hits++;
        else { miss.push({ name: b.name, label: b.label, v: v, p25: b.p25, p75: b.p75 }); dist += v < b.p25 ? b.p25 - v : v - b.p75; }
      }
      return { id: a.id, name: a.name, hue: a.hue, plays: a.plays, hits, dist, miss };
    });
    // Ties break on total distance from the band edges, then on plays. Both tiebreaks earn their
    // keep on today's data: four artists sit 6/6 and distance is 0 for all four, so weight decides.
    const inside = scored.slice().sort((a, b) => (b.hits - a.hits) || (a.dist - b.dist) || (b.plays - a.plays))[0] || null;
    const outside = scored.slice().sort((a, b) => (b.miss.length - a.miss.length) || (b.plays - a.plays) || (b.dist - a.dist))[0] || null;
    return { bands, tight: byWidth[0], loose: byWidth[byWidth.length - 1], inside, outside };
  }, []);
  // The picked artist scored against those bands: null until something is typed, {found:false}
  // when the name resolves to nobody carrying a measured row (below the top ~6,500 artists).
  const czScore = React.useMemo(() => {
    if (!comfort || !czPick.trim()) return null;
    const pid = (R.idForName && R.idForName(czPick)) || R.slug(czPick);
    const row = pid && R.AUDIO ? R.AUDIO[pid] : null;
    if (!row) return { found: false };
    const rec = R.byId[pid] || (R.expById && R.expById[pid]) || null;
    const vals = {};
    for (const b of comfort.bands) vals[b.name] = Math.round((row[ST_FP_COL[b.name]] || 0) * 100);
    const inB = (b) => vals[b.name] >= b.p25 && vals[b.name] <= b.p75;
    return { found: true, id: pid, name: (rec && rec.name) || czPick, vals, hits: comfort.bands.filter(inB), miss: comfort.bands.filter(b => !inB(b)) };
  }, [czPick, comfort]);

  // ── LYRICAL DIET ── one normalised shape for both payload generations.
  // THEMES.matrix carries EVERY theme's per-mille share per year, which is what lets the whole
  // diet stack and the picker reach all eighteen. Older payloads only have THEMES.arc — the top
  // six, as fractions — so the module degrades to that and says so in its sub rather than
  // implying the other twelve do not exist.
  const diet = React.useMemo(() => {
    const T = I.THEMES;
    if (!T) return null;
    const M = T.matrix;
    let full, names, years;
    if (M && M.rows && M.rows.length >= 4 && M.years && T.names && T.names.length) {
      full = true; names = T.names;
      years = M.years.map((y, i) => ({ year: y, plays: (M.plays && M.plays[i]) || 0, v: M.rows[i].map(p => p / 1000) }));
    } else if (T.arc && T.arc.themes && T.arc.years && T.arc.years.length >= 4) {
      full = false; names = T.arc.themes;
      years = T.arc.years.map(y => ({ year: y.year, plays: y.plays || 0, v: names.map(th => y.byTheme[th] || 0) }));
    } else return null;
    const shares = (T.shares || []).filter(s => s.theme);
    // Colour key: the theme's NAME through ST_DIET_HUES (2026-09-21 — it used to be its position
    // in THEMES.names through the golden angle), so a theme keeps its hue whether the stack is
    // the full eighteen or the degraded six, and the degrade path needs no separate mapping.
    // EVERY theme a chip can carry still needs an entry, not only the ones drawn — on a
    // matrix-less payload the chips come from shares and reach past the arc's six, and a theme
    // with no hue falls out of the selectable test and leaves a dead chip.
    const key = ((T.names && T.names.length) ? T.names : names).slice();
    for (const s of shares) if (key.indexOf(s.theme) < 0) key.push(s.theme);
    for (const th of names) if (key.indexOf(th) < 0) key.push(th);
    const hue = {};
    for (const th of key) hue[th] = ST_DIET_HUE(th);
    // STACK ORDER (Fuad 2026-09-21: "sort it more nicely to make a gradient"). ONE hue-sorted
    // order, computed once and used by every year, so the bars agree on where a theme lives and
    // the column reads as a climb up the wheel. `draw` is that order REVERSED: the column is
    // justify-content:flex-end, so the FIRST child sits highest and the LAST drawn lands at the
    // foot — the low hues have to go out last to sit at the bottom.
    const draw = names.map((_, j) => j).sort((a, b) => hue[names[a]] - hue[names[b]]).reverse();
    // The headline: first-three-years average against the last three, in percentage POINTS.
    const n = years.length, w = Math.min(3, n);
    const first = years.slice(0, w), last = years.slice(-w);
    const mean = (arr, j) => arr.reduce((s, y) => s + (y.v[j] || 0), 0) / arr.length;
    const shift = names.map((th, j) => ({ th, j, d: (mean(last, j) - mean(first, j)) * 100 })).sort((a, b) => b.d - a.d);
    return { full, names, years, hue, draw, riser: shift[0], fader: shift[shift.length - 1], chips: shares.slice(0, 8), rest: shares.slice(8) };
  }, []);

  // ── WHO BROUGHT YOU HERE ── gateways ranked by INTRODUCED PLAYS, plus the library's heaviest
  // ancestry chain as a rendered specimen. Ranking by child COUNT (what the lab did) floats
  // artists whose twenty doors all opened onto nothing: one 5,000-play introduction is the bigger
  // event, so the sum of what walked through is the measure (Fuad 2026-09-21).
  const gen = React.useMemo(() => {
    const G = window.ROTATION_GENEALOGY;
    if (!G) return null;
    const recOf = (id) => R.byId[id] || (R.expById && R.expById[id]) || null;
    const nameOf = (id) => { const r = recOf(id); return (r && r.name) || id; };
    const playsOf = (id) => { const r = recOf(id); return (r && r.plays) || 0; };
    const hueOf = (id) => { const r = recOf(id); return r && r.hue != null ? r.hue : hashInt(String(id), 0) % 360; };
    const kids = {};
    for (const k in G) { const p = G[k][0]; if (p) (kids[p] = kids[p] || []).push(k); }
    const gateways = Object.keys(kids).map(g => {
      const ks = kids[g].slice().sort((a, b) => playsOf(b) - playsOf(a));
      return { id: g, name: nameOf(g), hue: hueOf(g), kids: ks, n: ks.length, introduced: ks.reduce((s, k) => s + playsOf(k), 0) };
    }).sort((a, b) => (b.introduced - a.introduced) || (b.n - a.n));
    // THE SPECIMEN. Walk parent links to the root with the lab's cycle guard (a self-referential
    // pair would otherwise spin forever), keep every chain of four or more, take the one whose
    // members carry the most plays — a long chain of strangers is a worse specimen than a short
    // one of records that were actually worn out.
    const walk = (id) => { const out = []; let cur = id, guard = 0; while (cur && guard++ < 24 && out.indexOf(cur) < 0) { out.unshift(cur); cur = G[cur] ? G[cur][0] : null; } return out; };
    let best = null;
    for (const k in G) {
      const ids = walk(k);
      if (ids.length < 4) continue;
      const tot = ids.reduce((s, c) => s + playsOf(c), 0);
      if (!best || tot > best.tot) best = { tot, ids };
    }
    const chain = best ? best.ids.map(id => ({ id, name: nameOf(id), plays: playsOf(id), date: G[id] ? G[id][1] : null })) : null;
    return { G, kids, gateways, chain, chainPlays: best ? best.tot : 0, nameOf, playsOf };
  }, [genReady]);
  const genTrace = React.useMemo(() => {
    if (!gen || !genPick.trim()) return null;
    const G = gen.G;
    const pid = (R.idForName && R.idForName(genPick)) || R.slug(genPick);
    if (!pid || !G[pid]) return { found: false };
    const chain = []; let cur = pid, guard = 0;
    while (cur && guard++ < 24 && !chain.some(c => c.id === cur)) {
      chain.unshift({ id: cur, name: gen.nameOf(cur), date: G[cur] ? G[cur][1] : null });
      cur = G[cur] ? G[cur][0] : null;
    }
    return { found: true, id: pid, name: gen.nameOf(pid), chain, kids: (gen.kids[pid] || []).slice().sort((a, b) => gen.playsOf(b) - gen.playsOf(a)) };
  }, [gen, genPick]);
  // keyed album\x00artist, the same key rotation-calendar builds
  const albumCover = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.albums || !M.artists) return {};
    const out = {};
    for (const al of M.albums) if (al[6]) out[al[0] + "\x00" + M.artists[al[1]]] = al[6];
    return out;
  }, [mediaReady]);
  const _slugify = (s) => (s || "").toLowerCase().split("·")[0].trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  // THE RAIL IS THE NINE CHAPTERS (2026-09-21) — it used to be all 41 module crumbs, which on the
  // horizontal (sub-1420px) bar measured 4,336px of strip at a 360px viewport: twelve screens of
  // sideways scrolling to find anything, and the active crumb usually off-screen. The feed now has
  // nine .st-chapter dividers, so the rail follows THEM and the per-module crumbs are gone from it
  // (option a). The modules keep their ids (pass 1), their deep links, and their names in the
  // row's tooltip.
  //   FIXED AND CENTRED AT EVERY WIDTH (Fuad 2026-09-22: "since the legend collapse to chapters,
  // now these should sit at the middle and not move with scrolling" / "just legend needs to sit at
  // the middle"). That ruling retired BOTH earlier shapes and the machinery under them: the
  // scroll-weighted hover slide (a scroll-progress custom property written by a listener here, so
  // a tall rail's overflow fell where you weren't) and the sub-1420px sticky top strip with its
  // scrollLeft chase. Ten rows never outgrow a viewport, so neither problem exists — one shape now,
  // a fixed column at top:50%, differing only in FACE: dots with hover labels from 900px up,
  // numerals only below it. Nesting the active chapter's modules under it stays refused — a group
  // that grows and shrinks at a boundary re-anchors a centred column, sliding every row under the
  // cursor mid-scroll, which is exactly the movement the ruling is about.
  React.useEffect(() => {
    const feed = feedRef.current; if (!feed) return;
    let seeded = false;
    const register = () => {
      // PASS 1 — every section still self-registers its slug id. The rail no longer lists them, but
      // the ROUTER is a separate path: #stories/<slug> arrives as `seed` and resolves against the
      // ids stamped here, so all 41 module deep links keep working whatever shape the rail takes.
      const labelOf = {};
      for (const sec of feed.querySelectorAll("section")) {
        const lbl = sec.querySelector(".st-label"); if (!lbl) continue;
        const label = lbl.textContent.split("·")[0].trim();
        sec.id = "st-" + _slugify(label);
        labelOf[sec.id] = label;
      }
      // PASS 2 — the rail rows, read off the dividers in DOM order (zero bookkeeping: re-cut the
      // feed and the rail re-cuts itself). Sections before the first divider — the "On this day"
      // hero — get their own row at the top rather than being folded into chapter I: the hero is
      // outside the chapter structure, tapping I must land on I's rule and not on a card above it,
      // and the span from the top of the page down to that rule needs an owner or nothing reads as
      // active there. It is conditional (no entry for today = no card), and being DOM-derived the
      // row simply is not there on those days.
      const rows = []; let cur = null;
      for (const node of feed.querySelectorAll("section, .st-chapter")) {
        if (node.classList.contains("st-chapter")) {
          const num = (node.firstElementChild ? node.firstElementChild.textContent : "").trim();
          const label = node.textContent.slice(num.length).trim();
          cur = { id: "st-ch-" + _slugify(label), num, label, members: [] };
          node.id = cur.id;
          rows.push(cur);
        } else if (node.id) {
          if (!cur) { cur = { id: node.id, num: "", label: labelOf[node.id] || "Today", members: [] }; rows.push(cur); }
          cur.members.push({ id: node.id, label: labelOf[node.id] || node.id });
        }
      }
      setToc(rows);
      if (seed && !seeded) {
        const el = document.getElementById("st-" + _slugify(decodeURIComponent(seed)));
        if (el) { seeded = true; setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 80); }
      }
    };
    register();
    // LAZY SECTIONS MOUNT AFTER THIS EFFECT (2026-09-21, caught by the probe at 41-vs-40 ids): The
    // Reading and "The songs you own twice" arrive on their own scripts, and the covers card is a
    // CHILD component holding its own state — StoriesView never re-renders for it, so whether that
    // section ever got an id came down to which script won the race (a re-render for `reading`
    // happened to re-register it, or it stayed id-less and its deep link was dead). An observer on
    // the feed ends the race for every late module, present and future: it re-registers only while
    // a labelled section is still missing an id, so setToc's own re-render cannot loop it.
    const pending = () => [...feed.querySelectorAll("section:not([id])")].some(s => s.querySelector(".st-label"));
    const mo = new MutationObserver(() => { if (pending()) register(); });
    mo.observe(feed, { childList: true, subtree: true });
    return () => mo.disconnect();
    // `reading` stays a dependency: the observer covers the ids, but a deep link INTO a late module
    // also wants its scroll re-attempted once the target exists, and `seeded` keeps that to once.
  }, [seed, reading]);
  // ACTIVE CHAPTER = the one whose span contains the viewport top. A chapter is a RANGE (divider to
  // next divider), not an element, so this is a scroll read rather than the IntersectionObserver the
  // per-module crumbs used — an observer on the dividers alone would go quiet in the middle of a
  // long chapter and leave the rail showing nothing. rAF-throttled, ten getBoundingClientRects a
  // frame, and setActive with an unchanged string is a React bail-out, not a render.
  React.useEffect(() => {
    if (!toc.length) return;
    let raf = 0;
    const pick = () => {
      raf = 0;
      // The line we test against is exactly where a jump PARKS a row — the scroll-margin the rules
      // and cards already carry (78px at every width since 2026-09-22, declared in the style block)
      // plus a few px of tolerance. Measured rather than hard-coded, because a constant 96 made tapping a
      // chapter land its rule at 112px and leave the PREVIOUS chapter lit: the highlight has to
      // agree with the scroll, or the rail argues with itself on every tap.
      const first = document.getElementById(toc[0].id);
      const y = window.scrollY + (first ? (parseFloat(getComputedStyle(first).scrollMarginTop) || 0) + 4 : 100);
      let id = toc[0].id;
      for (const r of toc) {
        const el = document.getElementById(r.id); if (!el) continue;
        if (el.getBoundingClientRect().top + window.scrollY > y) break;
        id = r.id;
      }
      setActive(id);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(pick); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    pick();
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [toc]);
  const jump = (id) => {
    const el = document.getElementById(id); if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", "#stories/" + id.replace(/^st-/, ""));
    armSqueeze(); // a rail tap re-fires the full lane briefly, then it settles squeezed again
  };
  // freshness — stories whose underlying data changed recently get a pulse dot in the TOC
  const fresh = React.useMemo(() => {
    const now = Date.now(), d30 = 30 * 86400e3, d60 = 60 * 86400e3, cy = new Date().getUTCFullYear();
    const recent = (iso, win) => iso && (now - new Date(iso).getTime()) < win;
    const f = {};
    if ((I.COMEBACKS || []).some(c => recent(c.back, d60))) f["st-comebacks"] = 1;
    if (I.LIFESPAN && (I.LIFESPAN.whileListening || []).some(w => w.end >= cy)) f["st-the-ones-that-ended"] = 1;
    if ((I.DISCOVERIES || []).some(x => recent(x.date, d30))) f["st-first-contact"] = 1;
    if ((I.OBSESSIONS || []).some(o => recent(o.weekStart, d60))) f["st-obsessions"] = 1;
    if ((I.ALBUM_OBSESSIONS || []).some(o => recent(o.weekStart, d60))) f["st-album-weeks"] = 1;
    if ((I.WONDERS || []).some(w => recent(w.date, d60))) f["st-one-day-wonders"] = 1;
    if (I.STREAK && I.STREAK.current >= 30) f["st-the-streak"] = 1;
    return f;
  }, []);
  // Alias-aware: "Midori" resolves through R.idForName → ミドリ's id when applicable.
  // Kept AND explore artists are clickable — non-kept ids get a MiniArtistView, so fully
  // enriched non-top-206 artists (Yoko Kanno) are reachable from every story.
  const resolveId = (name) => (R.idForName && R.idForName(name)) || R.slug(name);
  const hasPage = (id) => !!(R.byId[id] || (R.expById && R.expById[id]));
  const goIf = (name) => { const id = resolveId(name); if (hasPage(id)) go("artist", id); };
  const clickable = (name) => hasPage(resolveId(name));

  // year-in-review state — default to most recent year with real listening volume
  const realYears = (R.YEARS || []).filter(y => y.plays > 500);
  const [yi, setYi] = React.useState(realYears.length - 1);
  const yr = realYears[yi];
  const yirRef = React.useRef(null);
  usePairNav(yirRef, () => setYi((v) => Math.max(0, v - 1)), () => setYi((v) => Math.min(realYears.length - 1, v + 1)));

  const today = new Date();
  const todayKey = String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  const otd = I.ON_THIS_DAY[todayKey];
  const todayLabel = today.getDate() + " " + ["January","February","March","April","May","June","July","August","September","October","November","December"][today.getMonth()];

  // CROSS-REFERENCE LINES (2026-12-15). The build hangs optional fields on rows the feed already
  // draws; each renders as one extra line under the row, and as nothing when the field is absent.
  //   Means — a song row's one-line reading from the reads corpus (the serif italic line)
  //   nextShow — the next tour date on an artist row, never one that has already passed
  const Means = ({ t }) => (t && t.means ? <div className="st-means">{t.means}</div> : null);
  const _todayIso = new Date().toISOString().slice(0, 10);
  const nextShow = (r) => (r && r.next && r.next[0] >= _todayIso
    ? <div className="st-note">{r.next[2] ? "plays " : "on tour — next "}{r.next[1]} · {fmtDate(r.next[0])}</div> : null);
  const ArtistRow = ({ name, hue, children, right, note }) => (
    <div className="st-row" data-link={clickable(name)} onClick={() => goIf(name)}>
      <GenCover hue={hue} name={name} size={44} radius={4} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="st-row-name">{name}</div>
        <div className="st-row-sub">{children}</div>
        {note || null}
      </div>
      {right && <div className="st-row-right">{right}</div>}
    </div>
  );

  return (
    <div className="r-view" data-squeeze={squeeze ? "1" : undefined}>
      <div className="r-viewhead st-head r-headbare">
        <div>
          <div className="r-kicker">Stories · mined from {fmt(R.TOTALS.scrobbles)} scrobbles</div>
          {/* "Things last.fm won’t tell you." retired (Fuad 2026-09-13) — the kicker above already names the page */}
        </div>
        {/* The lede is OFF (Fuad 2026-09-14: "let's hide this text"). Kept rather than deleted: the
            kicker above already names the page, and the chapter rules carry the structure this
            sentence used to announce. Restore by flipping the flag if the framing is wanted back. */}
        {SHOW_STORIES_LEDE && (
          <p className="r-lede" style={{ margin: 0 }}>Not charts — <b>patterns</b>. Obsessions, disappearances, comebacks,
            and the songs that own particular hours of the night.</p>
        )}
      </div>

      {toc.length > 3 && (() => {
        const activeIdx = toc.findIndex(it => it.id === active);
        return (
        <nav className="st-toc" aria-label="story chapters">
          {toc.map((it, idx) => {
            // freshness rolls UP: a chapter pulses when any module inside it changed recently, and
            // the tooltip names that chapter's modules — the one thing the dropped crumbs were
            // still doing for a reader hunting a particular story.
            const hot = it.members.some(m => fresh[m.id]);
            const names = it.members.map(m => m.label).join(" · ");
            return (
              <button key={it.id} data-id={it.id} data-on={active === it.id}
                data-reached={activeIdx >= 0 && idx <= activeIdx ? "true" : undefined}
                onClick={() => jump(it.id)}
                title={(names || it.label) + (hot ? " — changed recently" : "")}>
                <span className="st-node" />
                {/* the narrow face (2026-09-22): below 900px the dot and its hover label are off and
                    this is the whole row — the numeral alone, middot for the hero row, which has
                    none. Its own copy of the freshness dot, because the label carrying the other
                    one is display:none there; exactly one of the two is ever visible. */}
                {/* THE FRESHNESS DOT IS GONE (2026-12-16, Fuad: "weird dots on the legend next to What
                    Lasted and People & Places"). It marked a chapter whose data "changed recently",
                    but the tests behind it — a discovery in the last thirty days, a streak of thirty
                    — are true almost every day of the year, so two chapters wore a permanent,
                    unexplained dot. The tooltip still says "changed recently"; nothing is drawn. */}
                <span className="st-toc-min">{it.num || "·"}</span>
                <span className="st-toc-lbl">{it.num ? <b className="st-toc-num">{it.num}</b> : null}{it.num ? " " : null}{it.label}</span>
              </button>
            );
          })}
        </nav>
        );
      })()}

      <div className="st-feed" ref={feedRef}>

        {/* on this day */}
        {otd && (
          <section className="st-card st-hero">
            <div className="st-label">On this day · {todayLabel}</div>
            <div className="st-big" data-link={clickable(otd.artist)} onClick={() => goIf(otd.artist)}>
              Every {todayLabel} belongs to <em style={{ color: `oklch(0.78 0.14 ${otd.hue})` }}>{otd.artist}</em>.
            </div>
            <div className="st-sub">{otd.plays} of the {fmt(otd.total)} plays you've ever logged on this date —
              more than any other artist.</div>
            {/* the date's single most-played song, with its one-line reading where it has been read
                (2026-12-15) — the hero opens on a name; this gives it something to say */}
            {otd.song ? (
              <div className="st-row st-otd-song" data-link={true} onClick={() => go("track", otd.song.id)}>
                <GenCover hue={otd.song.hue} name={otd.song.artist} size={40} radius={4} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="st-row-name" style={{ fontStyle: "italic" }}>{otd.song.title}</div>
                  <div className="st-row-sub">the song of the date · {otd.song.artist} · {otd.song.plays} plays on a {todayLabel}</div>
                  <Means t={otd.song} />
                </div>
              </div>
            ) : null}
          </section>
        )}

        {/* CHAPTER I (feed re-cut 2026-09-21) — the nine-chapter re-cut lands here: what the library is made of, and how it got that way */}
        <div className="st-chapter"><span>I</span> Depth &amp; discovery</div>

        {/* underground index */}
        {I.UNDERGROUND && I.UNDERGROUND.deepCuts && I.UNDERGROUND.deepCuts.length > 0 && (() => {
          const U = I.UNDERGROUND;
          const deepest = U.deepCuts[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">How deep it goes</div>
              <div className="st-big" data-link={clickable(deepest.artist)} onClick={() => goIf(deepest.artist)}>
                <em style={{ color: `oklch(0.78 0.14 ${deepest.hue})` }}>{deepest.artist}</em> has {fmt(deepest.listeners)} listeners
                in the entire world. You've played them <em>{fmt(deepest.plays)}</em> times.
              </div>
              <div className="st-sub">
                That's volume, not taste — of the {fmt(U.artistsCovered)} artists you actually
                play, <b style={{ color: "var(--ink)" }}>{Math.round(U.artistShare50k * 100)}% sit under 50k listeners</b> and {Math.round(U.artistShare10k * 100)}% under 10k.
              </div>
              <StCuts narrow={narrowFeed} className="st-ug-cuts">
                {U.deepCuts.map(c => (
                  <div key={c.artist} className="st-ug-cut" data-link={clickable(c.artist)} onClick={() => goIf(c.artist)}>
                    <GenCover hue={c.hue} name={c.artist} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{c.artist}</div>
                      <div className="st-row-sub">{fmt(c.listeners)} listeners · {fmt(c.plays)} of yours</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* when the taste turned — share of yearly discoveries that were underground */}
        {I.UNDERGROUND && I.UNDERGROUND.discoveryShape && I.UNDERGROUND.discoveryShape.length >= 10 && (() => {
          const D = I.UNDERGROUND.discoveryShape.filter(y => y.withStats >= 10);
          // headline year: max under-10k count
          const peak = D.slice().sort((a, b) => b.under10k - a.under10k)[0];
          // turning year: first year where ≥ 50% of new discoveries were under 50k
          const turn = D.find(y => y.under50k / y.withStats >= 0.5);
          const series50 = D.map(y => y.under50k / y.withStats);
          const series10 = D.map(y => y.under10k / y.withStats);
          const last = D[D.length - 1];
          return (
            <section className="st-card st-hero">
              <div className="st-label">When the taste turned</div>
              <div className="st-big">
                In <em>{peak.year}</em> you discovered <em>{peak.under10k}</em> artists with
                under <em>10k listeners</em> worldwide.
              </div>
              <div className="st-sub">
                <em>{turn ? turn.year : "—"}</em> was the first year more than half your new artists were under 50k
                listeners — {last.year} sits at <em>{Math.round(last.under50k / last.withStats * 100)}%</em>.
              </div>
              <TurnChart D={D} turn={turn} narrow={narrowFeed} />
            </section>
          );
        })()}

        {/* adoption lag — how old the music was when you found it */}
        {I.ADOPTION && I.ADOPTION.decades && I.ADOPTION.decades.length > 0 && (() => {
          const A = I.ADOPTION;
          const peakDec = A.decades.slice().sort((a, b) => b.share - a.share)[0];
          const dig = A.digs[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">Music age</div>
              <div className="st-big">
                The median artist you found was <em>{A.medianLag} years</em> past their debut when you pressed play.
              </div>
              <div className="st-sub">
                Most of what you play was made in the
                <b style={{ color: "var(--ink)" }}> {peakDec.decade}s</b> ({Math.round(peakDec.share * 100)}% of plays){dig ? <>, and you went {dig.lag} years deep into <em>{dig.name}</em>'s back-catalogue</> : null}.
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 96, margin: "18px 0 6px" }}>
                {A.decades.filter(d => d.share >= 0.005).map(d => (
                  <div key={d.decade} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                    <div className="st-mi">{Math.round(d.share * 100)}%</div>
                    <div style={{ width: "100%", maxWidth: 40, height: Math.max(3, d.share / peakDec.share * 64), borderRadius: "3px 3px 0 0",
                      background: d.decade === peakDec.decade ? "var(--accent)" : "var(--rule-2)" }} />
                    <div className="st-mi st-mi-soft">'{String(d.decade).slice(2)}s</div>
                  </div>
                ))}
              </div>
              <StCuts max={6} narrow={narrowFeed} className="st-ug-cuts">
                {A.digs.map(c => (
                  <div key={c.name} className="st-ug-cut" data-link={clickable(c.name)} onClick={() => goIf(c.name)}>
                    <GenCover hue={c.hue} name={c.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{c.name}</div>
                      <div className="st-row-sub">{c.debut} → {c.foundYear} · {c.lag} yrs</div>
                    </div>
                  </div>
                ))}
              </StCuts>
              {/* discovery lag over time (wave F insight 1) — median years back to an artist’s
                  debut, per FOUND-year. Ships once CI rebuilds; hidden until then. */}
              {A.lagArc && A.lagArc.length >= 8 && (() => {
                const LA = A.lagArc;
                const first = LA[0], last2 = LA[LA.length - 1];
                return (
                  <div style={{ marginTop: 18 }}>
                    <div className="st-yir-h">The lag over time</div>
                    <div className="st-sub" style={{ marginBottom: 8 }}>
                      In {first.year} the artists you found were a median <b style={{ color: "var(--ink)" }}>{first.median} years</b> past
                      their debut — {last2.year} runs at <b style={{ color: "var(--ink)" }}>{last2.median}</b>.
                    </div>
                    <Spark data={LA.map(x => x.median)} w={520} h={40} run={true} fit={true}
                      labels={LA.map(x => x.year)} fmtV={(v) => v + " yrs"}
                      stroke="var(--accent)" fill="var(--accent-bg)" />
                  </div>
                );
              })()}
            </section>
          );
        })()}

        {/* the songs you own twice — cross-library shared works (MB works graph) */}
        <CoversStory go={go} />

        {/* blind spots — taste-gap recommendations */}
        {I.RECOMMENDATIONS && I.RECOMMENDATIONS.artists.length > 0 && (() => {
          const RC = I.RECOMMENDATIONS;
          const top = RC.artists[0];
          const fmtL = (n) => n ? ((n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1000 ? Math.round(n / 1000) + "k" : n) + " listeners") : "";
          return (
            <section className="st-card st-hero">
              <div className="st-label">Blind spots</div>
              <div className="st-big" data-link={clickable(top.name)} onClick={() => goIf(top.name)}>
                Your favourites keep pointing to <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.name}</em> — and you've barely pressed play.
              </div>
              <div className="st-sub">
                Artists your most-played acts keep getting compared to — and you've barely touched.
              </div>
              <StCuts max={6} narrow={narrowFeed} className="st-ug-cuts">
                {/* LINKED WHERE A LINK EXISTS (Fuad 2026-09-14: "Blind spots completely are not
                    hyperlinked"). The whole row was cursor:default, which was over-cautious rather
                    than wrong: these are artists you have NOT explored, so most have no page —
                    1 of 6 here. So the row links only when it can, and the VIA names, which are
                    your most-played acts and always have pages, become links in their own right.
                    That is the useful jump anyway: it answers "who sent me here?". */}
                {RC.artists.map(r => (
                  <div key={r.name} className="st-ug-cut" data-link={clickable(r.name)}
                    onClick={() => goIf(r.name)} style={clickable(r.name) ? undefined : { cursor: "default" }}>
                    <GenCover hue={r.hue} name={r.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{r.name}</div>
                      <div className="st-row-sub">via {r.via.map((v, i) => (
                        <React.Fragment key={v.name}>
                          {i > 0 ? ", " : ""}
                          <b className="st-inline-link" data-link={clickable(v.name)}
                            onClick={(e) => { if (clickable(v.name)) { e.stopPropagation(); goIf(v.name); } }}>{v.name}</b>
                        </React.Fragment>
                      ))}{r.listeners ? ` · ${fmtL(r.listeners)}` : ""}</div>
                      {nextShow(r)}
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* CHAPTER II (feed re-cut 2026-09-21) — the same listening zoomed out to the calendar, era spine first then year, season, hour */}
        <div className="st-chapter"><span>II</span> Years &amp; seasons</div>

        {/* taste eras — auto-segmented chapters (Phase 3): where the genre mix actually shifted */}
        {I.TASTE_ERAS && I.TASTE_ERAS.eras && I.TASTE_ERAS.eras.length >= 3 && (() => {
          const eras = I.TASTE_ERAS.eras;
          const yr = (m) => m.slice(0, 4);
          const big = eras.slice(1).filter(e => e.shift && e.shift.up).sort((a, b) => b.shift.up.d - a.shift.up.d)[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">Chapters</div>
              <div className="st-big">
                {big
                  ? <>Around {yr(big.start)}, <em style={{ color: `oklch(0.78 0.14 ${big.shift.up.hue})` }}>{big.shift.up.fam}</em> took over — up {big.shift.up.d} points in one turn.</>
                  : <>Your taste falls into <em>{eras.length} distinct chapters</em>.</>}
              </div>
              <div className="st-sub">
                Found by watching the genre mix month by month and marking where it genuinely shifted. Each bar is one
                chapter's three biggest families — point at one to follow it through all of them.
              </div>
              <ChaptersChart eras={eras} yr={yr} />
            </section>
          );
        })()}

        {/* year in review */}
        {yr && (
          <section className="st-card st-hero" ref={yirRef}>
            <div className="st-yir-head">
              <div className="st-label" style={{ marginBottom: 0 }}>A year in review</div>
              <div className="st-yir-nav">
                <button onClick={() => setYi(Math.max(0, yi - 1))} disabled={yi === 0} aria-label="previous year">‹</button>
                <span className="st-yir-y">{yr.year}</span>
                <button onClick={() => setYi(Math.min(realYears.length - 1, yi + 1))} disabled={yi === realYears.length - 1} aria-label="next year">›</button>
              </div>
            </div>
            {yr.topArtist && (
              <div className="st-big" data-link={clickable(yr.topArtist.name)} onClick={() => goIf(yr.topArtist.name)}>
                <em style={{ color: `oklch(0.78 0.14 ${yr.topArtist.hue})` }}>{yr.topArtist.name}</em>'s year.
              </div>
            )}
            <div className="st-sub">
              {yr.topArtist ? <>You played them <em>{fmt(yr.topArtist.plays)}</em> times in {yr.year} — </> : null}
              {yr.activeDays} active days, roughly <em>{fmt(yr.hours)} hours</em> of music.
            </div>

            {/* ONLY THE FIGURES MOVE (Fuad 2026-09-14: "I only meant the transitions for stuff that
                makes sense: numbers, on rotation and new this year - not everything"). The first
                pass keyed the whole card, so the headline, the caption and the biggest-jump line
                all re-animated on every arrow press — motion on text that is simply being rewritten.
                The key now covers the stat row and the two columns beneath it and stops there; the
                head, the sentence and the jump update in place, silently. */}
            {/* stats sit OUTSIDE the keyed swap so the numbers can TRAVEL between years (wave D);
                the grid and the jump strip below still cross-fade. */}
            <div className="st-yir-stats">
              <div><div className="st-yir-n"><TweenNum v={yr.plays} f={fmt} /></div><div className="st-yir-l">plays</div></div>
              <div><div className="st-yir-n"><TweenNum v={yr.artists} f={fmt} /></div><div className="st-yir-l">artists</div></div>
              <div><div className="st-yir-n"><TweenNum v={yr.distinctTracks || 0} f={fmt} /></div><div className="st-yir-l">tracks</div></div>
              {yr.peakDay && <div><div className="st-yir-n"><TweenNum v={yr.peakDay.plays} /></div><div className="st-yir-l">peak · {fmtDate(yr.peakDay.date)}</div></div>}
            </div>
            <YearMonths yr={yr} prev={yi > 0 ? realYears[yi - 1] : null} goIf={goIf} clickable={clickable} />
            <div className="st-swap" key={yr.year}>

            <div className="st-yir-grid">
              <div>
                <div className="st-yir-h">On rotation</div>
                {yr.topTrack && (
                  <div className="st-row" data-link={clickable(yr.topTrack.artist)} onClick={() => goIf(yr.topTrack.artist)} style={{ marginBottom: 8 }}>
                    <GenCover hue={yr.topTrack.hue} name={yr.topTrack.artist} size={40} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name">{yr.topTrack.title}</div>
                      <div className="st-row-sub">{yr.topTrack.artist} · {yr.topTrack.plays} plays · top track</div>
                    </div>
                  </div>
                )}
                {yr.topAlbum && (
                  <div className="st-row" data-link={clickable(yr.topAlbum.artist)} onClick={() => goIf(yr.topAlbum.artist)}>
                    <GenCover hue={yr.topAlbum.hue} name={yr.topAlbum.artist} size={40} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name">{yr.topAlbum.title}</div>
                      <div className="st-row-sub">{yr.topAlbum.artist} · {yr.topAlbum.plays} plays · top album</div>
                    </div>
                  </div>
                )}
                {/* A THIRD ROW (Fuad 2026-09-14: "carries only two artists on Rotation, let's have
                    three"). The runner-up track, so the column keeps one album and gains depth on
                    the side that has it — `tracks` already ships 18 per year, this reads index 1.
                    Skipped when it would repeat the top track's own row. */}
                {yr.tracks && yr.tracks[1] && (!yr.topTrack || yr.tracks[1].title !== yr.topTrack.title) && (
                  <div className="st-row" data-link={clickable(yr.tracks[1].artist)} onClick={() => goIf(yr.tracks[1].artist)} style={{ marginTop: 8 }}>
                    <GenCover hue={yr.tracks[1].hue} name={yr.tracks[1].artist} size={40} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name">{yr.tracks[1].title}</div>
                      <div className="st-row-sub">{yr.tracks[1].artist} · {yr.tracks[1].plays} plays · 2nd track</div>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <div className="st-yir-h">New that year</div>
                {yr.discoveries.length === 0 && <div className="st-row-sub">No new artists ranked this year.</div>}
                {yr.discoveries.map(d => (
                  <div key={d.name} className="st-row" data-link={clickable(d.name)} onClick={() => goIf(d.name)} style={{ marginBottom: 6 }}>
                    <GenCover hue={d.hue} name={d.name} size={36} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name">{d.name}</div>
                      <div className="st-row-sub">{d.plays} plays — first heard this year</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {yr.gainer && yr.gainer.delta > 50 && (
              <div className="st-yir-jump" data-link={clickable(yr.gainer.name)} onClick={() => goIf(yr.gainer.name)}>
                <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", letterSpacing: ".12em", textTransform: "uppercase" }}>Biggest jump</span>
                &nbsp;&nbsp;
                <b style={{ color: `oklch(0.78 0.14 ${yr.gainer.hue})` }}>{yr.gainer.name}</b>
                <span style={{ color: "var(--ink-soft)" }}> · {yr.gainer.prev} → <em>{yr.gainer.plays}</em> plays (+{yr.gainer.delta} YoY)</span>
              </div>
            )}
            </div>

          </section>
        )}

        {/* ── Slope graph: rank crossings year over year ── */}
        {R.ERAS && R.ERAS.length >= 2 && (() => {
          const sortedEras = R.ERAS.slice().sort((a, b) => a.year - b.year);
          // build list of valid pairs (consecutive years with real data)
          const pairs = [];
          for (let i = 1; i < sortedEras.length; i++) {
            const prev = sortedEras[i - 1], cur = sortedEras[i];
            if ((prev.top || []).length >= 3 || (cur.top || []).length >= 3) {
              pairs.push({ prev, cur });
            }
          }
          if (!pairs.length) return null;

          const [pairIdx, setPairIdx] = React.useState(pairs.length - 1);
          const sgRef = React.useRef(null);
          usePairNav(sgRef, () => setPairIdx((v) => Math.max(0, v - 1)), () => setPairIdx((v) => Math.min(pairs.length - 1, v + 1)));
          const pair = pairs[pairIdx];
          const prevEra = pair.prev, curEra = pair.cur;
          const prevYear = prevEra.year, curYear = curEra.year;

          // union of both years' top 15
          const nameSet = new Set();
          for (const a of (prevEra.top || []).slice(0, 15)) nameSet.add(a.name);
          for (const a of (curEra.top || []).slice(0, 15)) nameSet.add(a.name);

          // plays from ARTISTS[].yp
          const byName = {};
          for (const a of R.ARTISTS) byName[a.name] = a;

          const rows = [...nameSet].map(name => {
            const a = byName[name];
            const prevP = (a && a.yp && a.yp[prevYear]) || 0;
            const curP = (a && a.yp && a.yp[curYear]) || 0;
            return { name, prevP, curP, hue: a ? a.hue : (hueOfName ? hueOfName(name) : 200) };
          }).filter(r => r.prevP > 0 || r.curP > 0);

          // rank by plays in each column
          const prevRanked = rows.slice().filter(r => r.prevP > 0).sort((a, b) => b.prevP - a.prevP);
          const curRanked = rows.slice().filter(r => r.curP > 0).sort((a, b) => b.curP - a.curP);

          // cap displayed artists — top 12 from union, prefer those present in both
          const both = rows.filter(r => r.prevP > 0 && r.curP > 0);
          const prevOnly = rows.filter(r => r.prevP > 0 && r.curP === 0);
          const curOnly = rows.filter(r => r.prevP === 0 && r.curP > 0);
          // sort each group by max plays descending, then assemble up to 14
          const sortByMax = arr => arr.slice().sort((a, b) => Math.max(b.prevP, b.curP) - Math.max(a.prevP, a.curP));
          const displayed = [
            ...sortByMax(both),
            ...sortByMax(prevOnly),
            ...sortByMax(curOnly),
          ].slice(0, 14);

          const prevRankMap = new Map(prevRanked.map((r, i) => [r.name, i]));
          const curRankMap = new Map(curRanked.map((r, i) => [r.name, i]));

          // SVG layout
          const N = displayed.length;
          // TWO CANVASES (rendered audit 2026-12-15). One 520-wide viewBox served every width: on a
          // desktop card it sat in the middle third with names cut at 18 characters beside empty margins,
          // and on a phone it scaled to half size (5px type) while a 320px min-width pushed the right-hand
          // names out of the card. The wide canvas now gives names room; the narrow one is drawn at the
          // phone's own scale, so 9.5px type is 9.5px, with names capped to what its margins hold.
          const narrowSg = vw < 700;
          const W = narrowSg ? 300 : 760, PAD_L = narrowSg ? 112 : 230, PAD_R = PAD_L, PAD_T = 38, PAD_B = 16;
          // Canvas height is FIXED across pairs (Fuad 2026-09-14). It used to grow and shrink with
          // the row count, so the whole viewBox jumped underneath the dots the moment they started
          // travelling. Rows spread across whatever height they are given, so a sparse pair simply
          // breathes wider instead of shortening the card.
          const H = 350;
          const X_L = PAD_L - 6, X_R = W - PAD_R + 6;

          // y position by rank index within the displayed set
          // for each side, position by their rank within the full per-year ranking
          // but constrain to displayed set positions to avoid overlap
          const prevDisplayed = displayed.filter(r => r.prevP > 0).sort((a, b) => (prevRankMap.get(a.name) ?? 999) - (prevRankMap.get(b.name) ?? 999));
          const curDisplayed = displayed.filter(r => r.curP > 0).sort((a, b) => (curRankMap.get(a.name) ?? 999) - (curRankMap.get(b.name) ?? 999));

          const prevPosMap = new Map(prevDisplayed.map((r, i) => [r.name, i]));
          const curPosMap = new Map(curDisplayed.map((r, i) => [r.name, i]));
          const prevCount = prevDisplayed.length, curCount = curDisplayed.length;

          const yOf = (posIdx, total) => PAD_T + (total <= 1 ? (H - PAD_T - PAD_B) / 2 : (posIdx / (total - 1)) * (H - PAD_T - PAD_B));

          // geometry resolved here, motion handled in SlopeRows
          const rowData = displayed.map((r) => ({
            name: r.name, hue: r.hue, prevP: r.prevP, curP: r.curP,
            y1: r.prevP > 0 ? yOf(prevPosMap.get(r.name), prevCount) : null,
            y2: r.curP > 0 ? yOf(curPosMap.get(r.name), curCount) : null,
          }));

          const pairLabel = `'${String(prevYear).slice(2)}→'${String(curYear).slice(2)}`;

          return (
            <section className="st-card st-hero" ref={sgRef}>
              <div className="st-sg-head">
                <div className="st-label" style={{ marginBottom: 0 }}>Who rose, who fell</div>
                <div className="st-yir-nav">
                  <button onClick={() => setPairIdx(Math.max(0, pairIdx - 1))} disabled={pairIdx === 0} aria-label="earlier pair">‹</button>
                  <span className="st-yir-y" style={{ fontSize: 16, minWidth: 56 }}>{pairLabel}</span>
                  <button onClick={() => setPairIdx(Math.min(pairs.length - 1, pairIdx + 1))} disabled={pairIdx === pairs.length - 1} aria-label="later pair">›</button>
                </div>
              </div>
              <StHold className="st-sg-hold">
              <div className="st-swap" key={pairLabel}>
              <div className="st-big">
                {(() => {
                  // find biggest riser: in curRanked but higher than in prevRanked (lower rank number = better)
                  const risers = displayed.filter(r => r.prevP > 0 && r.curP > 0 && (prevRankMap.get(r.name) ?? 999) > (curRankMap.get(r.name) ?? 999));
                  const fallers = displayed.filter(r => r.prevP > 0 && r.curP > 0 && (prevRankMap.get(r.name) ?? 999) < (curRankMap.get(r.name) ?? 999));
                  const topRiser = risers.sort((a, b) => ((prevRankMap.get(b.name) ?? 999) - (curRankMap.get(b.name) ?? 999)) - ((prevRankMap.get(a.name) ?? 999) - (curRankMap.get(a.name) ?? 999)))[0];
                  const topFaller = fallers.sort((a, b) => ((prevRankMap.get(b.name) ?? 999) - (curRankMap.get(b.name) ?? 999)) - ((prevRankMap.get(a.name) ?? 999) - (curRankMap.get(a.name) ?? 999)))[0];
                  if (topRiser && topFaller) {
                    return <><em style={{ color: `oklch(0.78 0.16 ${topRiser.hue})`, cursor: clickable(resolveId(topRiser.name)) ? "pointer" : "default" }}
                      onClick={() => goIf(topRiser.name)}>{topRiser.name}</em> climbed. <em style={{ color: `oklch(0.65 0.12 ${topFaller.hue})`, cursor: clickable(resolveId(topFaller.name)) ? "pointer" : "default" }}
                      onClick={() => goIf(topFaller.name)}>{topFaller.name}</em> slipped.</>;
                  }
                  if (topRiser) return <><em style={{ color: `oklch(0.78 0.16 ${topRiser.hue})` }}>{topRiser.name}</em> made the biggest move.</>;
                  return <>The lines that crossed between <em>{prevYear}</em> and <em>{curYear}</em>.</>;
                })()}
              </div>
              <div className="st-sub">
                Each line connects an artist's rank in {prevYear} to their rank in {curYear} — the steeper the cross, the bigger the shift.
              </div>
              </div>{/* /st-swap — the sentence and the caption swap; the chart below travels */}
              </StHold>
              <div className="st-sg-wrap">
                <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxWidth: W, margin: "0 auto", overflow: "visible" }}>
                  {/* column year headers */}
                  <text x={X_L} y={22} fill="var(--ink-soft)" fontSize="10" fontFamily="var(--mono)"
                    textAnchor="end" letterSpacing=".1em">{prevYear}</text>
                  <text x={X_R} y={22} fill="var(--ink-soft)" fontSize="10" fontFamily="var(--mono)"
                    textAnchor="start" letterSpacing=".1em">{curYear}</text>
                  {/* center axis */}
                  <line x1={X_L + 2} x2={X_R - 2} y1={PAD_T - 6} y2={PAD_T - 6} stroke="var(--rule)" strokeWidth="1" />
                  {/* artist rows — own component so each artist keeps its node across a pair change */}
                  <SlopeRows rows={rowData} X_L={X_L} X_R={X_R} goIf={goIf} maxChars={narrowSg ? 11 : 30}
                    isClickable={(n) => clickable(resolveId(n))} />
                </svg>
              </div>
            </section>
          );
        })()}

        {/* seasonality — artists you only reach for at one time of year (Phase 3) */}
        {I.SEASONALITY && I.SEASONALITY.top && I.SEASONALITY.top.length >= 4 && (() => {
          const S = I.SEASONALITY, top = S.top[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">Music for a season</div>
              <div className="st-big" data-link={true} onClick={() => go("artist", top.id)}>
                You play <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.name}</em> {top.share >= 80 ? "almost only" : "mostly"} in {top.window} —
                {" "}<em>{top.share}%</em> of every spin lands in those three months.
              </div>
              {/* 2026-12-15: the build now refuses a window that never came back (one binge plus a
                  stray play used to pass as a season), so "across the years" is finally true of
                  every row — and each row says how many times the window returned. */}
              <div className="st-sub">
                Some artists you reach for at just one time of year. A single binge doesn't count:
                every one of these came back to the same window in at least two separate years.
              </div>
              <StCuts max={9} narrow={narrowFeed} className="st-ug-cuts">
                {/* 9, not 8 (Fuad 2026-09-21: full rows — at the feed's 3-column width, 8 left the
                    last row a tile short; SEASONALITY ships 12 so the 9th is free) */}
                {S.top.map(a => (
                  <div key={a.id} className="st-ug-cut" data-link={true} onClick={() => go("artist", a.id)}>
                    <GenCover hue={a.hue} name={a.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{a.name}</div>
                      <div className="st-row-sub">{a.share}% in {a.window}{a.seasons ? ` · ${a.seasons} seasons` : ""} · {fmt(a.plays)} plays</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* night owls */}
        <section className="st-card">
          <div className="st-label">After midnight</div>
          <div className="st-title-sm">What only the small hours hear.</div>
          <div className="st-list">
            {I.NIGHT_OWLS.slice(0, 6).map(n => (
              <ArtistRow key={n.artist} name={n.artist} hue={n.hue}
                right={<span className="st-num">{Math.round(n.nightShare * 100)}%<small> 12–5am</small></span>}>
                {/* 2026-12-15: "mostly" was never true of a 30–40% share, and the build now requires
                    the night plays to be spread over 8+ nights — so the row counts them instead */}
                {fmt(n.plays)} plays{n.nights ? ` · ${n.nights} separate nights past midnight` : ""}
              </ArtistRow>
            ))}
          </div>
          {/* wave F insight 4 — the sound by hour (UTC, same clock as the module itself). The
              axis with the biggest day swing tells the story; if nothing swings, THAT is the
              story: the clock does not touch this library. */}
          {I.HOUR_SOUND && I.HOUR_SOUND.hours && (() => {
            const HS = I.HOUR_SOUND.hours.filter(Boolean);
            if (HS.length < 18) return null;
            const axes = [["energy", "Energy"], ["tempo", "Tempo"], ["dance", "Danceable"]];
            const pick = axes.map(([k, name]) => {
              const hi = HS.reduce((m, x) => x[k] > m[k] ? x : m, HS[0]);
              const lo = HS.reduce((m, x) => x[k] < m[k] ? x : m, HS[0]);
              return { k, name, hi, lo, swing: hi[k] - lo[k] };
            }).sort((a, b) => b.swing - a.swing)[0];
            const hh = (h) => (h % 24) + ":00";
            const max = Math.max(...HS.map(x => x[pick.k]));
            const min = Math.min(...HS.map(x => x[pick.k]));
            return (
              <div style={{ marginTop: 16 }}>
                <div className="st-sub" style={{ marginBottom: 8 }}>
                  {pick.swing >= 5
                    ? <>The clock moves the sound: <b style={{ color: "var(--ink)" }}>{pick.name.toLowerCase()}</b> peaks
                        at {hh(pick.hi.h)} ({pick.hi[pick.k]}) and bottoms out at {hh(pick.lo.h)} ({pick.lo[pick.k]}).</>
                    : <>The clock barely touches the sound — 3am runs as hard as 3pm
                        ({pick.name.toLowerCase()} swings only {pick.swing} points all day).</>}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 44 }}>
                  {Array.from({ length: 24 }, (_, h) => {
                    const x = I.HOUR_SOUND.hours[h];
                    const v = x ? x[pick.k] : null;
                    const norm = v === null ? 0 : pick.swing >= 5 ? (v - min) / Math.max(max - min, 1) : v / 100;
                    return (
                      <div key={h} title={v === null ? "" : hh(h) + " · " + pick.name.toLowerCase() + " " + v}
                        style={{ flex: 1, height: v === null ? 2 : (8 + norm * 34),
                          background: h < 5 || h >= 23 ? "var(--accent)" : "var(--rule-2)", borderRadius: 2 }} />
                    );
                  })}
                </div>
                <div className="st-arc-axis" style={{ paddingLeft: 0, paddingRight: 0 }}><span>0:00</span><span>12:00</span><span>23:00</span></div>
              </div>
            );
          })()}
        </section>

        {/* CHAPTER III (feed re-cut 2026-09-21) — the anatomy of an obsession, zoomed from the month to the single day */}
        <div className="st-chapter"><span>III</span> The burn</div>

        {/* lifecycle — the shape of an obsession, and the ones burning now (Phase 3) */}
        {I.LIFECYCLE && (I.LIFECYCLE.burningNow.length >= 2 || I.LIFECYCLE.flameout.length >= 2) && (() => {
          const L = I.LIFECYCLE, hot = L.burningNow[0];
          const MO = window.MON;
          const moL = (ym) => { const p = (ym || "").split("-"); return p.length === 2 ? MO[+p[1] - 1] + " " + p[0] : ym; };
          const names = (arr) => arr.slice(0, 4).map(a => a.name).join(", ");
          return (
            <section className="st-card st-hero">
              <div className="st-label">Right now</div>
              <div className="st-big">
                {hot
                  ? <>Right now it's <em style={{ color: `oklch(0.78 0.14 ${hot.hue})` }} onClick={() => go("artist", hot.id)}>{hot.name}</em> — {fmt(hot.recentPlays)} plays in the last four months, <em>{hot.flarePct}%</em> of everything you've ever played by them.</>
                  : <>Every obsession has an arc — some burn fast, some never leave.</>}
              </div>
              {/* 2026-12-15: the list is ranked by plays in the last 120 days, so it mixes new fires
                  with old habits — the headline used to print the four-month count against the
                  FIRST-HEARD month, and the sub claimed "most of these plays landed in the last
                  four months", true of one row in six. The share now does that telling. */}
              <div className="st-sub">
                Ranked by plays over the last four months. The share tells the two kinds apart:
                a high one is a new fire, a low one an old habit flaring up again.
              </div>
              <StCuts narrow={narrowFeed} className="st-ug-cuts">
                {L.burningNow.map(a => (
                  <div key={a.id} className="st-ug-cut" data-link={true} onClick={() => go("artist", a.id)}>
                    <GenCover hue={a.hue} name={a.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{a.name}</div>
                      <div className="st-row-sub">{fmt(a.recentPlays)} in 4 months · {a.flarePct}% of all-time · first heard {moL(a.since)}</div>
                      {a.saw ? <div className="st-note">seen live · {fmtDate(a.saw)}</div> : null}
                    </div>
                  </div>
                ))}
              </StCuts>
              <div className="st-sub" style={{ marginTop: 14 }}>
                {L.flameout.length >= 2 && <>Ones that already burned out: <b style={{ color: "var(--ink)" }}>{names(L.flameout)}</b> — each 55%+ of their plays in a single six-month window, long gone quiet. </>}
                {L.perennial.length >= 2 && <>The constants that never faded: <b style={{ color: "var(--ink)" }}>{names(L.perennial)}</b>, steady across {L.perennial[0].years}+ years.</>}
              </div>
            </section>
          );
        })()}

        {/* incubation — how long from first-play to peak-week, per top artist */}
        {I.INCUBATION && I.INCUBATION.length >= 6 && (() => {
          const N = I.INCUBATION;
          const slow = N.slice(0, 5);
          const fast = N.slice().reverse().slice(0, 5);
          const maxDays = slow[0].incubDays;
          const fmtIncub = (d) => d < 30 ? `${d || 0} day${d === 1 ? "" : "s"}` :
            d < 365 ? `${Math.round(d / 30)} month${Math.round(d / 30) === 1 ? "" : "s"}` : `${(d / 365).toFixed(1)} years`;
          return (
            <section className="st-card st-hero">
              <div className="st-label">The incubation</div>
              <div className="st-big">
                <em>{slow[0].artist}</em> took <em>{(slow[0].incubDays / 365).toFixed(1)} years</em> to peak.
                <em> {fast[0].artist}</em> took <em>{fast[0].incubDays || "zero"} {fast[0].incubDays === 1 ? "day" : "days"}</em>.
              </div>
              <div className="st-sub">
                The gap between first play and peak week — some sat for years, others caught the week you found them.
              </div>
              <div className="st-incub">
                <div>
                  <div className="st-yir-h">Slow burners</div>
                  {slow.map(a => (
                    <div key={a.artist} className="st-incub-row" data-link={artistHasPage(a.artistId)} onClick={() => artistHasPage(a.artistId) && go("artist", a.artistId)}>
                      <GenCover hue={a.hue} name={a.artist} size={32} radius={3} />
                      <div className="st-incub-main">
                        <div className="st-row-name">{a.artist}</div>
                        <div className="st-incub-bar"><i style={{ width: (a.incubDays / maxDays * 100) + "%", background: `oklch(0.62 0.16 ${a.hue})` }} /></div>
                        <div className="st-row-sub">{fmtDate(a.firstHeard)} → {fmtDate(a.peakWeek)}</div>
                      </div>
                      <div className="st-incub-n">{fmtIncub(a.incubDays)}</div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="st-yir-h">Instant addictions</div>
                  {fast.map(a => (
                    <div key={a.artist} className="st-incub-row" data-link={artistHasPage(a.artistId)} onClick={() => artistHasPage(a.artistId) && go("artist", a.artistId)}>
                      <GenCover hue={a.hue} name={a.artist} size={32} radius={3} />
                      <div className="st-incub-main">
                        <div className="st-row-name">{a.artist}</div>
                        <div className="st-incub-bar"><i style={{ width: Math.max(2, a.incubDays / maxDays * 100) + "%", background: `oklch(0.62 0.16 ${a.hue})` }} /></div>
                        <div className="st-row-sub">discovered {fmtDate(a.firstHeard)} · peaked {fmtDate(a.peakWeek)}</div>
                      </div>
                      <div className="st-incub-n">{fmtIncub(a.incubDays)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          );
        })()}

        {/* their era — the calendar month each top artist owned the listening (share %) */}
        {I.ARTIST_ERAS && I.ARTIST_ERAS.length >= 6 && (() => {
          const E = I.ARTIST_ERAS;
          const top = E[0];
          const monthLabel = (mk) => {
            const d = new Date(mk + "-15");
            return window.MON[d.getUTCMonth()] + " " + d.getUTCFullYear();
          };
          return (
            <section className="st-card st-hero">
              <div className="st-label">Their era</div>
              <div className="st-big">
                <em>{monthLabel(top.month)}</em> was <em>{Math.round(top.share * 100)}%</em>
                {" "}<span data-link={artistHasPage(top.artistId)} onClick={() => artistHasPage(top.artistId) && go("artist", top.artistId)}
                  style={{ color: `oklch(0.78 0.14 ${top.hue})`, cursor: R.byId[top.artistId] ? "pointer" : "default", fontStyle: "italic" }}>{top.artist}</span>.
              </div>
              <div className="st-sub">
                The single month each artist owned the highest <em>share</em> of your listening — not the most plays, the most crowding-out.
              </div>
              <StCuts narrow={narrowFeed} max={6} className="st-life">
                {E.map((e, i) => (
                  <div key={e.artist + e.month} className="st-life-row"
                    data-link={artistHasPage(e.artistId)} onClick={() => artistHasPage(e.artistId) && go("artist", e.artistId)}>
                    <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)", width: 24 }}>{String(i + 1).padStart(2, "0")}</span>
                    <GenCover hue={e.hue} name={e.artist} size={36} radius={3} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name">{e.artist}</div>
                      <div className="st-row-sub">{monthLabel(e.month)} · {e.plays} of the {e.total} plays that month</div>
                    </div>
                    <div className="st-flame-pct" style={{ color: `oklch(0.78 0.14 ${e.hue})` }}>{Math.round(e.share * 100)}%</div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* obsessions */}
        <section className="st-card">
          <div className="st-label">Obsessions</div>
          <div className="st-title-sm">Weeks one artist ate everything.</div>
          <StCuts narrow={narrowFeed} className="st-grid">
            {I.OBSESSIONS.map(o => (
              <div key={o.artist + o.weekStart} className="st-obs" data-link={clickable(o.artist)} onClick={() => goIf(o.artist)}>
                <div className="st-obs-top">
                  <GenCover hue={o.hue} name={o.artist} size={38} radius={4} />
                  <div className="st-obs-txt">
                    <div className="st-row-name">{o.artist}</div>
                    <div className="st-row-sub">{o.plays} plays · week of {fmtDate(o.weekStart)}</div>
                  </div>
                  <div className="st-obs-share" style={{ color: `oklch(0.78 0.14 ${o.hue})` }}>{Math.round(o.share * 100)}%</div>
                </div>
                <div className="st-obs-bar"><i style={{ width: (o.share * 100) + "%", background: `oklch(0.62 0.15 ${o.hue})` }} /></div>
              </div>
            ))}
          </StCuts>
        </section>

        {/* album obsessions — the same lens, one album-deep */}
        {I.ALBUM_OBSESSIONS && I.ALBUM_OBSESSIONS.length > 0 && (
          <section className="st-card">
            <div className="st-label">Album weeks</div>
            <div className="st-title-sm">Weeks one record ate everything.</div>
            <StCuts narrow={narrowFeed} className="st-grid">
              {I.ALBUM_OBSESSIONS.map(o => (
                <div key={o.artist + o.album + o.weekStart} className="st-obs"
                  data-link={artistHasPage(o.artistId)} onClick={() => artistHasPage(o.artistId) && go("artist", o.artistId)}>
                  <div className="st-obs-top">
                    <GenCover hue={o.hue} name={o.album} size={38} radius={4}
                      image={albumCover[o.album + "\x00" + o.artist] || ""} thumb={albumCover[o.album + "\x00" + o.artist] || ""} />
                    <div className="st-obs-txt">
                      <div className="st-row-name st-row-name-alb">{o.album}</div>
                      <div className="st-row-sub">{o.artist} · {o.plays} plays · week of {fmtDate(o.weekStart)}</div>
                    </div>
                    <div className="st-obs-share" style={{ color: `oklch(0.78 0.14 ${o.hue})` }}>{Math.round(o.share * 100)}%</div>
                  </div>
                  <div className="st-obs-bar"><i style={{ width: (o.share * 100) + "%", background: `oklch(0.62 0.15 ${o.hue})` }} /></div>
                </div>
              ))}
            </StCuts>
          </section>
        )}

        {/* flameouts — songs that owned a single week and were never replayed (pair with constants) */}
        {I.FLAMEOUTS && I.FLAMEOUTS.length >= 5 && (
          <section className="st-card">
            <div className="st-label">Flameouts</div>
            <div className="st-title-sm">Songs that owned one week, then vanished.</div>
            <div className="st-sub" style={{ marginBottom: 14 }}>
              Tracks where 40%+ of every play came in a single week — a one-off obsession, then silence.
            </div>
            <StCuts narrow={narrowFeed} max={6} className="st-life">
              {I.FLAMEOUTS.map((t, i) => (
                <div key={t.artist + t.title} className="st-life-row"
                  data-link={t.kept} onClick={() => t.kept && go("artist", t.artistId)}>
                  <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)", width: 24 }}>{String(i + 1).padStart(2, "0")}</span>
                  <GenCover hue={t.hue} name={t.artist} size={36} radius={3} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="st-row-name" style={{ fontStyle: "italic" }}>{t.title}</div>
                    <div className="st-row-sub">{t.artist} · {t.peakPlays} of {t.plays} plays in the week of {fmtDate(t.peakWeek)}</div>
                    <Means t={t} />
                  </div>
                  <div className="st-flame-pct" style={{ color: `oklch(0.78 0.14 ${t.hue})` }}>{Math.round(t.peakShare * 100)}%</div>
                </div>
              ))}
            </StCuts>
          </section>
        )}

        {/* one-day wonders */}
        <section className="st-card">
          <div className="st-label">One-day wonders</div>
          <div className="st-title-sm">Burned bright. Once.</div>
          <StCuts narrow={narrowFeed} max={6} className="st-list">
            {I.WONDERS.map(w => (
              <ArtistRow key={w.artist} name={w.artist} hue={w.hue}
                right={<span className="st-num">{w.plays}<small> plays</small></span>}>
                everything on {fmtDate(w.date)} — then never again
              </ArtistRow>
            ))}
          </StCuts>
        </section>

        {/* CHAPTER IV (feed re-cut 2026-09-21) — the counterweight to III: the ones that faded, returned, or never left */}
        <div className="st-chapter"><span>IV</span> What lasted</div>

        {/* revisit — favourites gone quiet */}
        {I.REVISIT && I.REVISIT.artists.length > 0 && (() => {
          const RV = I.REVISIT;
          // 2026-12-15: the six shown were the six by score, and the one dusty artist with a date in
          // the home market sat seventh. Up to two such rows now take the last slots.
          const _homeRows = RV.artists.filter(a => a.next && a.next[2] && a.next[0] >= _todayIso).slice(0, 2);
          const _dust6 = [...RV.artists.filter(a => _homeRows.indexOf(a) < 0).slice(0, 6 - _homeRows.length), ..._homeRows];
          const dustRows = [..._dust6, ...RV.artists.filter(a => _dust6.indexOf(a) < 0)];   // the rest opens behind the toggle
          const top = RV.artists[0];
          const MON = window.MON;
          const monthName = (ym) => { if (!ym) return ""; const [y, m] = ym.split("-"); return MON[+m - 1] + " " + y; };
          const ago = (mo) => mo >= 18 ? Math.round(mo / 12) + " years" : mo >= 11 ? "a year" : mo + " months";
          return (
            <section className="st-card st-hero">
              <div className="st-label">Gathering dust</div>
              <div className="st-big" data-link={clickable(top.name)} onClick={() => goIf(top.name)}>
                You played <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.name}</em> {fmt(top.plays)} times — and haven't pressed play in {ago(top.monthsSince)}.
              </div>
              <div className="st-sub">Artists you once lived in, now gone quiet.</div>
              <StCuts max={6} narrow={narrowFeed} className="st-ug-cuts">
                {dustRows.map(a => (
                  <div key={a.name} className="st-ug-cut" data-link={clickable(a.name)} onClick={() => goIf(a.name)}>
                    <GenCover hue={a.hue} name={a.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{a.name}</div>
                      <div className="st-row-sub">{fmt(a.plays)} plays · peak {monthName(a.peakMonth)} · {ago(a.monthsSince)} ago</div>
                      {nextShow(a)}
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* comebacks */}
        <section className="st-card">
          <div className="st-label">Comebacks</div>
          <div className="st-title-sm">Gone for years. Then suddenly not.</div>
          <StCuts narrow={narrowFeed} max={6} className="st-list">
            {I.COMEBACKS.map(c => (
              <ArtistRow key={c.artist} name={c.artist} hue={c.hue}
                note={c.gig ? <div className="st-note">{c.gig < c.back ? "you saw them live first" : "then you saw them live"} · {fmtDate(c.gig)}</div> : null}
                right={<span className="st-num">{yearsOf(c.gapDays)}<small> yr away</small></span>}>
                silent after {fmtDate(c.left)} — back {fmtDate(c.back)}, {fmt(c.playsAfter)} plays since
              </ArtistRow>
            ))}
          </StCuts>
        </section>

        {/* lifetime tracks — songs that survived every era (year-span first sort, plays tiebreak) */}
        {I.LIFETIME_TRACKS && I.LIFETIME_TRACKS.length >= 5 && (() => {
          const L = I.LIFETIME_TRACKS;
          const hero = L[0];
          return (
            <section className="st-card">
              <div className="st-label">The constants</div>
              <div className="st-title-sm">Songs that survived every era.</div>
              <div className="st-sub" style={{ marginBottom: 14 }}>
                Played across <em>{hero.yearSpan} different years</em> and still in rotation — "<i>{hero.title}</i>"
                leads, {hero.plays} plays from {hero.firstYr} to {hero.lastYr}.
              </div>
              <StCuts narrow={narrowFeed} max={6} className="st-life">
                {L.map((t, i) => (
                  <div key={t.artist + t.title} className="st-life-row"
                    data-link={t.kept} onClick={() => t.kept && go("artist", t.artistId)}>
                    <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-faint)", width: 24 }}>{String(i + 1).padStart(2, "0")}</span>
                    <GenCover hue={t.hue} name={t.artist} size={36} radius={3} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name" style={{ fontStyle: "italic" }}>{t.title}</div>
                      <div className="st-row-sub">{t.artist} · {t.plays} plays across {t.yearSpan} years</div>
                      <Means t={t} />
                    </div>
                    <div className="st-life-span">
                      <span className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-soft)" }}>'{String(t.firstYr).slice(2)}</span>
                      <div className="st-life-bar" style={{ background: `oklch(0.6 0.16 ${t.hue})` }} />
                      <span className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-soft)" }}>'{String(t.lastYr).slice(2)}</span>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* streak */}
        <section className="st-card st-hero">
          <div className="st-label">The streak</div>
          <div className="st-big"><em>{I.STREAK.best} days</em> without missing one.</div>
          <div className="st-sub">From {fmtDate(I.STREAK.start)} to {fmtDate(I.STREAK.end)} you scrobbled
            every single day — nearly a year of unbroken listening. Current run: {I.STREAK.current} days.</div>
        </section>

        {/* CHAPTER V (feed re-cut 2026-09-21) — how the listening physically happens, and what the counter recorded */}
        <div className="st-chapter"><span>V</span> Habits &amp; landmarks</div>

        {/* sessions — how you actually listen (Phase 3): sittings, binge-vs-shuffle, album runs */}
        {I.SESSIONS && (() => {
          const S = I.SESSIONS, L = S.longest[0], topAlb = S.sittings.top[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">How you listen</div>
              <div className="st-big" data-link={L.artistId ? true : undefined} onClick={() => L.artistId && go("artist", L.artistId)}>
                Your longest sitting: <em style={{ color: `oklch(0.78 0.14 ${L.hue})` }}>{fmt(L.tracks)} tracks</em> in one go —
                {" "}{L.hours}h on {fmtDate(L.date)}{L.share >= 55 ? <>, almost all {L.artist}</> : null}.
              </div>
              <div className="st-sub">
                {fmt(S.total)} sessions, a typical one {S.median} tracks — <b style={{ color: "var(--ink)" }}>{S.bingeShare}%</b> lock onto
                a single artist{topAlb ? <>, and you've played <b style={{ color: "var(--ink)" }}>{topAlb.album}</b> front-to-back <b style={{ color: "var(--ink)" }}>{topAlb.count} times</b></> : null}.
              </div>
              <StCuts max={9} narrow={narrowFeed} className="st-ug-cuts">
                {S.sittings.top.map(a => (
                  <div key={a.aid} className="st-ug-cut" data-link={true} onClick={() => go("album", a.aid)}>
                    {/* real sleeves (Fuad 2026-12-15: "album pictures are not present") — the same
                        lazy album index Album weeks upgrades from; the generated cover is the fallback */}
                    <GenCover hue={a.hue} name={a.album} size={40} radius={4}
                      image={albumCover[a.album + "\x00" + a.artist] || ""} thumb={albumCover[a.album + "\x00" + a.artist] || ""} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{a.album}</div>
                      <div className="st-row-sub">{a.artist} · {a.count}× front-to-back</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* the unfinished records (wave F insight 2) — albums whose plays never reach side B,
            the mirror of the front-to-back records above. Ships once CI rebuilds. */}
        {I.ALBUM_DECAY && I.ALBUM_DECAY.albums && I.ALBUM_DECAY.albums.length >= 3 && (() => {
          const AD = I.ALBUM_DECAY;
          const top = AD.albums[0];
          return (
            <section className="st-card">
              <div className="st-label">The unfinished records</div>
              <div className="st-title-sm">Albums you never let reach side B.</div>
              <div className="st-sub" style={{ marginBottom: 12 }}>
                Across {AD.sampled} albums with known tracklists the median album keeps {AD.median}% of its plays
                on the front half — these never recover: <b style={{ color: "var(--ink)" }}>{top.album}</b> is {top.frontShare}% front-loaded.
              </div>
              <StCuts narrow={narrowFeed} className="st-ug-cuts">
                {AD.albums.map(a => (
                  <div key={a.artistId + a.album} className="st-ug-cut" data-link={clickable(a.artist)} onClick={() => goIf(a.artist)}>
                    <GenCover hue={a.hue} name={a.album} size={40} radius={4}
                      image={albumCover[a.album + "\x00" + a.artist] || ""} thumb={albumCover[a.album + "\x00" + a.artist] || ""} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{a.album}</div>
                      <div className="st-row-sub">{a.artist} · {a.frontShare}% front-loaded · {fmt(a.plays)} plays</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* segue graph — what you play right after what (Phase 3) */}
        {I.SESSIONS && I.SESSIONS.segues && I.SESSIONS.segues.length >= 3 && (() => {
          const segs = I.SESSIONS.segues, top = segs[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">What follows what</div>
              <div className="st-big">
                Put on <em style={{ color: `oklch(0.78 0.14 ${top.hue})`, cursor: "pointer" }} onClick={() => go("track", top.fromId)}>{top.fromTrack}</em> and,
                {" "}<em>{top.pct}%</em> of the time{top.n ? <> ({top.n} plays)</> : null}, <span data-link={true} onClick={() => go("track", top.toId)}>{top.toTrack}</span> comes next.
              </div>
              <div className="st-sub">
                One play, then almost always the same next one — your strongest segues, mostly crossing artists entirely.
              </div>
              <StCuts narrow={narrowFeed} max={10} style={{ display: "grid", gap: 9, marginTop: 4 }}>
                {segs.map((s, i) => (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", gap: 12, alignItems: "center" }}>
                    <div style={{ textAlign: "right", minWidth: 0 }} data-link={true} onClick={() => go("track", s.fromId)}>
                      <div className="st-row-name" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.fromTrack}</div>
                      <div className="st-row-sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.fromArtist}</div>
                    </div>
                    <div className="r-mono" style={{ fontSize: 10, color: `oklch(0.74 0.14 ${s.hue})`, whiteSpace: "nowrap", textAlign: "center" }}
                      title={s.n + " times this followed"}>{s.pct}% →{s.n ? <span style={{ display: "block", fontSize: 8.5, color: "var(--ink-faint)" }}>{s.n}×</span> : null}</div>
                    <div style={{ minWidth: 0 }} data-link={true} onClick={() => go("track", s.toId)}>
                      <div className="st-row-name" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.toTrack}</div>
                      <div className="st-row-sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.toArtist}</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* year peaks + milestones — ONE RECORD BOOK (2026-09-21). Milestones was its own card
            440 lines up the feed, asking the same question this one asks — what did the tally
            land on — at a different unit: one row per YEAR here, one row per 50,000th scrobble
            there. They are folded as two blocks rather than interleaved because neither axis
            lines up: a heavy year carries two milestones and a thin one carries none, and the
            rows are different animals (a peak is four text columns, a milestone is a sleeve).
            Wave C's shape applies — one label, one title, two compact facets — and the
            "Milestones" deep-link slug left with its label. */}
        <section className="st-card">
          <div className="st-label">Heaviest days</div>
          <div className="st-title-sm">Annual single-day records — and what the counter landed on.</div>
          <div className="st-sub" style={{ marginBottom: 12 }}>The bar is the day; the denser part is the artist who led it.</div>
          {/* BARS (2026-12-15, Fuad: "more insightful and better info vis"). This was seventeen rows of
              numbers. Each year's heaviest day is now a bar on one shared scale, so the big days
              stand out by length; the denser part of the bar is how much of that day was the one
              artist named on it (hover for the count). The all-time record carries its tag. */}
          {(() => {
            const peaks = I.YEAR_PEAKS, max = Math.max(...peaks.map(p => p.count));
            return (
              <div className="st-peaks st-peakbars">
                {peaks.map(p => (
                  <div key={p.year} className="st-peak" data-link={clickable(p.artist)} onClick={() => goIf(p.artist)}
                    title={p.artistPlays + " of the " + p.count + " plays that day were " + p.artist}>
                    <span className="st-peak-y">{p.year}</span>
                    <div className="st-peak-track">
                      <div className="st-peak-bar" style={{ width: (p.count / max * 100) + "%",
                        borderColor: "oklch(0.70 0.14 " + p.hue + " / " + (p.count === max ? 1 : 0.6) + ")", background: "oklch(0.70 0.14 " + p.hue + " / 0.10)" }}>
                        <i style={{ width: Math.min(100, p.artistPlays / p.count * 100) + "%", background: "oklch(0.70 0.14 " + p.hue + " / 0.30)" }} />
                        <b style={{ color: "oklch(0.86 0.10 " + p.hue + ")" }}>{p.artist}</b>
                      </div>
                    </div>
                    <span className="st-peak-n">{p.count}{p.count === max ? <small>record</small> : null}</span>
                    <span className="st-peak-d">{fmtDate(p.date).slice(0, -5)}</span>
                  </div>
                ))}
              </div>
            );
          })()}
          {/* 2026-12-15: a record has to be a day someone could have heard. The build sets aside
              days where the log holds the same tracks twice (two apps scrobbling one stream) or
              more audio than a day has room for, and each peak carries how many it outranked. */}
          {(() => {
            const n = I.YEAR_PEAKS.reduce((s, p) => s + (p.aside || 0), 0);
            return n ? (
              <div className="st-sub" style={{ marginTop: 10 }}>
                {n === 1 ? "One heavier day is" : n + " heavier days are"} set aside: the log holds every track twice
                there — two apps scrobbling the same stream — so the count isn't a day anyone could have heard.
              </div>
            ) : null;
          })()}
          {I.MILESTONES && I.MILESTONES.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <div className="st-yir-h">Milestones — every 50,000th scrobble</div>
              <div className="st-miles">
                {I.MILESTONES.map(m => (
                  <div key={m.n} className="st-mile" data-link={clickable(m.artist)} onClick={() => goIf(m.artist)}>
                    <span className="st-mile-n">{m.n / 1000}k</span>
                    <GenCover hue={m.hue} name={m.artist} size={38} radius={3} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{m.track}</div>
                      <div className="st-row-sub">{m.artist} · {fmtDate(m.date)}</div>
                      <Means t={m} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* CHAPTER VI (feed re-cut 2026-09-21) — who made these records, who led you to them, and where they are from */}
        <div className="st-chapter"><span>VI</span> People &amp; places</div>

        {/* discoveries */}
        <section className="st-card">
          <div className="st-label">First contact</div>
          <div className="st-title-sm">The track that started each obsession.</div>
          <StCuts narrow={narrowFeed} max={6} className="st-list">
            {I.DISCOVERIES.map(d => (
              <ArtistRow key={d.artist} name={d.artist} hue={d.hue} note={<Means t={d} />}
                right={<span className="st-num">{fmt(d.plays)}<small> since</small></span>}>
                “{d.track}” · {fmtDate(d.date)}
              </ArtistRow>
            ))}
          </StCuts>
        </section>

        {/* WHO BROUGHT YOU HERE (2026-09-21) — the #lab GenealogyLab, graduated and sat beside
            First contact because the two are siblings: first contact is the TRACK that started
            each obsession, this is who led to whom. genealogy.js is lazy (~183 KB of slug → [the
            artist you heard just before, first play]) and the whole module is guarded on it the
            way The Reading is guarded on reading.js — nothing renders until the shard lands, and
            a 404 simply means this section never appears.
            The lab ranked gateways by how many artists they opened; this ranks by how many PLAYS
            walked through (Fuad 2026-09-21), which is a different list — one 5,000-play
            introduction outweighs six twenty-play ones. */}
        {gen && gen.gateways.length > 0 && (() => {
          const top = gen.gateways[0];
          // both the specimen chain and the tracer's ancestry draw with this: the lab's
          // arrow-and-dates line, moved off the prototype's mono into the feed's serif.
          const thread = (nodes) => (
            <div className="st-gen-chain">
              {nodes.map((c, i) => (
                <React.Fragment key={c.id}>
                  {i > 0 && <span className="st-gen-arrow">→</span>}
                  <span className="st-gen-node" data-link={hasPage(c.id)} onClick={() => hasPage(c.id) && go("artist", c.id)}>
                    {c.name}<i>{c.date ? c.date.slice(0, 7) : ""}</i>
                  </span>
                </React.Fragment>
              ))}
            </div>
          );
          return (
            <section className="st-card st-hero">
              <div className="st-label">Who brought you here</div>
              <div className="st-big" data-link={hasPage(top.id)} onClick={() => hasPage(top.id) && go("artist", top.id)}>
                <em>{top.name}</em> opened {top.n} door{top.n === 1 ? "" : "s"} — <em>{fmt(top.introduced)}</em> plays walked through.
              </div>
              <div className="st-sub">
                Reconstructed from listening sessions — the artist heard just before your first play. A guess, not a memory.
              </div>
              {gen.chain && (
                <div style={{ marginTop: 20 }}>
                  <div className="st-yir-h">The heaviest line in the library</div>
                  {thread(gen.chain)}
                  <div className="st-mi" style={{ marginTop: 7 }}>
                    {gen.chain.length} artists · {fmt(gen.chainPlays)} plays along the line
                  </div>
                </div>
              )}
              <div style={{ marginTop: 20 }}>
                <div className="st-yir-h">Your biggest gateways</div>
                <StCuts narrow={narrowFeed} max={3} className="st-list">
                  {gen.gateways.slice(0, 12).map(g => (
                    <ArtistRow key={g.id} name={g.name} hue={g.hue}
                      right={<span className="st-num">{fmt(g.introduced)}<small> plays in</small></span>}>
                      {g.n} artist{g.n === 1 ? "" : "s"} · heaviest: {gen.nameOf(g.kids[0])} ({fmt(gen.playsOf(g.kids[0]))})
                    </ArtistRow>
                  ))}
                </StCuts>
              </div>
              <div style={{ marginTop: 18 }}>
                <input className="st-in" list="st-gen-artists" value={genPick} onChange={e => setGenPick(e.target.value)}
                  aria-label="trace an artist's ancestry" placeholder="trace an artist…" />
                <datalist id="st-gen-artists">{artistOptions}</datalist>
                {genTrace && genTrace.found && (
                  <div style={{ marginTop: 14 }}>
                    <div className="st-yir-h">Ancestry</div>
                    {genTrace.chain.length > 1
                      ? thread(genTrace.chain)
                      : <div className="st-sub" style={{ marginTop: 0 }}>Nobody — <b style={{ color: "var(--ink)" }}>{genTrace.name}</b> is where a thread starts. Their first play opened a session rather than continuing one.</div>}
                    {genTrace.kids.length > 0 && (
                      <>
                        <div className="st-yir-h" style={{ marginTop: 16 }}>
                          {genTrace.name} introduced {genTrace.kids.length} artist{genTrace.kids.length === 1 ? "" : "s"}
                        </div>
                        <div className="st-gen-kids">
                          {genTrace.kids.slice(0, 18).map(k => (
                            <span key={k} className="st-bandchip" data-link={hasPage(k)} onClick={() => hasPage(k) && go("artist", k)}>
                              {gen.nameOf(k)}<i className="st-gen-kidn">{fmt(gen.playsOf(k))}</i>
                            </span>
                          ))}
                          {genTrace.kids.length > 18 && (
                            <span className="st-mi" style={{ alignSelf: "center" }}>+{genTrace.kids.length - 18} more</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
                {genTrace && !genTrace.found && (
                  <div className="st-mi" style={{ marginTop: 8 }}>
                    No entry for that name — the map only reaches dated plays from artists you played at least five times.
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* connections — shared members / side-projects threading the library */}
        {I.CONNECTIONS && I.CONNECTIONS.links && I.CONNECTIONS.links.length > 0 && (() => {
          const C = I.CONNECTIONS;
          const top = C.links[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">Connected by blood</div>
              <div className="st-big" data-link={clickable(top.artists[0].name)} onClick={() => goIf(top.artists[0].name)}>
                <em>{top.person}</em> ties together {top.artists.length} acts you play.
              </div>
              <div className="st-sub">
                {fmt(C.totalLinks)} hidden threads run through the library — shared members, side-projects,
                the same hands on different records.
              </div>
              <StCuts narrow={narrowFeed} max={6} style={{ display: "grid", gap: 12, marginTop: 6 }}>
                {C.links.map(l => (
                  <div key={l.person} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span className="st-person">{l.person}</span>
                    {l.artists.map(a => (
                      <span key={a.name} className="st-bandchip" data-link={clickable(a.name)} onClick={() => goIf(a.name)}>
                        <span className="st-bandchip-dot" style={{ background: `oklch(0.62 0.16 ${a.hue})` }} />
                        {a.name}
                      </span>
                    ))}
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* lineups — Wikidata band-member gender (the layer MB can't give us) */}
        {I.LINEUPS && I.LINEUPS.featured && I.LINEUPS.featured.length >= 4 && (() => {
          const L = I.LINEUPS;
          return (
            <section className="st-card">
              <div className="st-label">Lineups</div>
              <div className="st-big">
                <em>{Math.round(L.womenBandShare * 100)}%</em> of your band-listening has women in the lineup.
              </div>
              <div className="st-sub">
                Of the {L.bandsAnalyzed} groups whose lineups are known by name, <b style={{ color: "var(--ink)" }}>{L.bandsWithWomen}</b> have
                at least one woman in the band proper{L.allWomen.length > 0 ? <> — {L.allWomen.length} all-women</> : null}. Touring
                stand-ins and one-year hires aren't counted.
              </div>
              <StCuts max={6} narrow={narrowFeed} className="st-ug-cuts" style={{ marginTop: 18 }}>
                {L.featured.map(b => (
                  <div key={b.artistId} className="st-ug-cut" data-link={hasPage(b.artistId)}
                    onClick={() => hasPage(b.artistId) && go("artist", b.artistId)}>
                    <GenCover hue={b.hue} name={b.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{b.name}</div>
                      <div className="st-row-sub">{b.women.join(", ")}{b.memberCount > b.women.length ? ` · ${b.women.length}/${b.memberCount}` : ""} · {fmt(b.plays)} plays</div>
                    </div>
                  </div>
                ))}
              </StCuts>
            </section>
          );
        })()}

        {/* lifespan — bands that ended while you were listening, graves you dug up, the elders */}
        {I.LIFESPAN && I.LIFESPAN.whileListening.length > 0 && (() => {
          const L = I.LIFESPAN;
          const top = L.whileListening[0];
          // 2026-12-15: a band that reformed did not "disband" — the record keeps its old end date,
          // so the row says it stopped, that it came back, and (from the gig log) that you saw it.
          const verb = (w) => w.person ? "died" : w.react ? "stopped" : "disbanded";
          return (
            <section className="st-card st-hero">
              <div className="st-label">The ones that ended</div>
              <div className="st-big" data-link={clickable(top.name)} onClick={() => goIf(top.name)}>
                <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.name}</em> {verb(top)} in {top.end} —
                you'd already played them <em>{fmt(top.before)}</em> times.
                {top.react ? <> Then they came back{top.saw ? <>, and in <em>{top.saw}</em> you were in the room</> : null}.</> : null}
              </div>
              <div className="st-sub">
                Of the {fmt(L.known)} artists with a documented life-span, <b style={{ color: "var(--ink)" }}>{L.endedCount} have ended</b> ({Math.round(L.endedShare * 100)}%) —
                and these ended <i>while you were listening</i>{L.cameBack ? <>. {L.cameBack === 1 ? "One has" : L.cameBack + " have"} since come back</> : null}.
              </div>
              <StCuts narrow={narrowFeed} className="st-ug-cuts">
                {L.whileListening.map(w => (
                  <div key={w.name} className="st-ug-cut" data-link={clickable(w.name)} onClick={() => goIf(w.name)}>
                    <GenCover hue={w.hue} name={w.name} size={40} radius={4} />
                    <div style={{ minWidth: 0 }}>
                      <div className="st-row-name">{w.name}</div>
                      <div className="st-row-sub">{verb(w)} {w.end}{w.react ? ` · back${w.reactYear ? " since " + w.reactYear : ""}` : ""} · {fmt(w.before)} plays {w.react ? "before" : "while alive"}{w.after >= 20 ? ` · ${fmt(w.after)} since` : ""}{w.saw ? ` · seen live ${w.saw}` : ""}</div>
                    </div>
                  </div>
                ))}
              </StCuts>
              {L.graves.length > 0 && (
                <div className="st-sub" style={{ marginTop: 18 }}>
                  And the graves you dug up: {L.graves.map((g, i) => (
                    <span key={g.name}>{i > 0 ? " · " : ""}<b className="st-inline-link" data-link={clickable(g.name)} onClick={() => goIf(g.name)}>{g.name}</b> ({g.gap} yrs after the end)</span>
                  ))}.
                  {L.elders.length > 0 && <> Still standing after everything: <b style={{ color: "var(--ink)" }}>{L.elders[0].name}</b>, going since {L.elders[0].begin}.</>}
                </div>
              )}
            </section>
          );
        })()}

        {/* the concert effect (wave F insight 3) — plays in the 30 days before vs after each
            attended show. Ships once CI rebuilds. */}
        {I.CONCERT_EFFECT && I.CONCERT_EFFECT.boosted && I.CONCERT_EFFECT.boosted.length >= 3 && (() => {
          const CE = I.CONCERT_EFFECT;
          const top = CE.boosted[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">The concert effect</div>
              <div className="st-big" data-link={clickable(top.artist)} onClick={() => goIf(top.artist)}>
                <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.artist}</em> went <em>{top.before} → {top.after}</em> plays
                in the month around {top.venue || top.city}.
              </div>
              <div className="st-sub">
                Each attended show, plays in the 30 days before vs after — <b style={{ color: "var(--ink)" }}>{CE.boostShare}%</b> of
                {" "}{CE.gigs} measurable gigs lifted the month that followed.
              </div>
              <div style={{ display: "grid", gap: 7, marginTop: 14 }}>
                {CE.boosted.map(b => (
                  <div key={b.artist + b.date} className="st-row" data-link={clickable(b.artist)} onClick={() => goIf(b.artist)}>
                    <GenCover hue={b.hue} name={b.artist} size={36} radius={4} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name" style={{ fontSize: 13.5 }}>{b.artist}</div>
                      <div className="st-row-sub">{b.city} · {fmtDate(b.date)}</div>
                    </div>
                    <div className="st-row-right"><span className="st-num">{b.before} → {b.after}<small> plays</small></span></div>
                  </div>
                ))}
              </div>
              {CE.faded && CE.faded.length >= 2 && (
                <div className="st-sub" style={{ marginTop: 14 }}>
                  And the ones a show put to rest: {CE.faded.slice(0, 3).map((f, i) => (
                    <React.Fragment key={f.artist + f.date}>{i > 0 ? " · " : ""}
                      <b className="st-inline-link" data-link={clickable(f.artist)} onClick={() => goIf(f.artist)}>{f.artist}</b>
                      {" "}({f.before} → {f.after})</React.Fragment>
                  ))}.
                </div>
              )}
            </section>
          );
        })()}

        {/* THE SCORES YOU LIVED IN (2026-12-15) — the feed's first cross-platform module: soundtrack
            albums in this library joined to what Culture says you watched and played (build-data.js,
            CROSS-REFERENCES block → INSIGHTS.SCORES). It sits beside The concert effect because it
            asks the same question of a screen instead of a stage: what did the thing do to the
            plays. Nine rows at rest, the rest behind the toggle; each row opens the artist and
            carries its own door into Culture. Absent (no Culture checkout at build) = no section. */}
        {I.SCORES && I.SCORES.top && I.SCORES.top.length >= 4 && (() => {
          const SC = I.SCORES, top = SC.top[0], sp = SC.spike;
          const verb = (k) => (k === "game" ? "played" : "watched");
          const cultureHref = (id) => "/culture/#/library?open=" + encodeURIComponent(id);
          const shown = scOpen ? SC.top : SC.top.slice(0, 9);
          return (
            <section className="st-card st-hero">
              <div className="st-label">The scores you lived in</div>
              <div className="st-big" data-link={hasPage(top.artistId)} onClick={() => hasPage(top.artistId) && go("artist", top.artistId)}>
                {top.r
                  ? <>You gave <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.t}</em> a {top.r} — and played its score <em>{fmt(top.plays)}</em> times.</>
                  : <>The score of <em style={{ color: `oklch(0.78 0.14 ${top.hue})` }}>{top.t}</em> has <em>{fmt(top.plays)}</em> plays here.</>}
              </div>
              <div className="st-sub">
                <b style={{ color: "var(--ink)" }}>{SC.works}</b> films, series and games you've rated have their music in this
                library — {fmt(SC.plays)} plays between them.
                {sp && sp.after > sp.before && sp.after >= 10
                  ? <> The sharpest case: <b style={{ color: "var(--ink)" }}>{sp.t}</b> went {sp.before} → {sp.after} plays in the month after you {verb(sp.k)} it.</> : null}
              </div>
              <div style={{ display: "grid", gap: 7, marginTop: 14 }}>
                {shown.map(w => (
                  <div key={w.c} className="st-row" data-link={hasPage(w.artistId)} onClick={() => hasPage(w.artistId) && go("artist", w.artistId)}>
                    <GenCover hue={w.hue} name={w.artist} size={36} radius={4}
                      image={albumCover[w.album + "\x00" + w.artist] || ""} thumb={albumCover[w.album + "\x00" + w.artist] || ""} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="st-row-name" style={{ fontSize: 13.5 }}>{w.t}</div>
                      <div className="st-row-sub">{w.k}{w.y ? " · " + w.y : ""} · {w.artist}{w.r ? " · you rated it " + w.r : ""}{w.f ? " ★" : ""}</div>
                      {w.before !== undefined && (w.before + w.after) >= 5
                        ? <div className="st-note">{w.before} → {w.after} plays in the month after you {verb(w.k)} it</div> : null}
                    </div>
                    <div className="st-row-right" style={{ textAlign: "right" }}>
                      <span className="st-num">{fmt(w.plays)}<small> plays</small></span>
                      <a className="st-xlink" href={cultureHref(w.c)} onClick={(e) => e.stopPropagation()} title="open this in Culture">Culture ↗</a>
                    </div>
                  </div>
                ))}
              </div>
              {SC.top.length > 9 && (
                <button className="st-more" onClick={() => setScOpen(v => !v)} aria-expanded={scOpen}>
                  {scOpen ? "show fewer" : `show all ${SC.top.length}`}
                </button>
              )}
            </section>
          );
        })()}

        {/* taste geography — Origins with Map drift and Gateways folded in (wave C 2026-09-17:
            three adjacent modules cycled the same six countries, each with its own label, headline
            and sub; one label now carries three compact facets — totals, movement, first doors). */}
        {I.GEOGRAPHY && I.GEOGRAPHY.coverage > 0.3 && (() => {
          const G = I.GEOGRAPHY;
          const top = G.countries[0];
          // the arc starts at the first DATED year (rendered audit 2026-12-15): the undated rows are remapped
          // onto 2006–2009 as one flat block, which drew four identical years and let the caption claim
          // "2006 was 100% American" — Sound drift has always skipped those years; this now does too
          const _fdY = +String((R.TOTALS && R.TOTALS.fdAnchor) || "").slice(0, 4) || 0;
          const A = G.arc && G.arc.years ? { ...G.arc, years: G.arc.years.filter(y => y.year >= _fdY) } : G.arc;
          const huesByCC = { US: 30, GB: 240, AU: 50, CA: 0, DE: 110, JP: 340 };
          const GW = (G.gateways || []).slice(0, 10);
          const fmtMonth = (iso) => { const d = new Date(iso); return window.MON[d.getUTCMonth()] + " " + d.getUTCFullYear(); };
          const drift = A && A.years && A.years.length >= 10 ? (() => {
            const firstYears = A.years.slice(0, 3), lastYears = A.years.slice(-3);
            const mover = A.countries.map(c => {
              const before = firstYears.reduce((s, y) => s + (y[c.code] || 0), 0) / firstYears.length;
              const after = lastYears.reduce((s, y) => s + (y[c.code] || 0), 0) / lastYears.length;
              return { ...c, delta: after - before, after };
            }).sort((a, b) => b.delta - a.delta)[0];
            const moverYear = A.years.find(y => (y[mover.code] || 0) >= mover.after * 0.4);
            return { mover, moverYear };
          })() : null;
          return (
            <section className="st-card st-hero">
              <div className="st-label">Origins</div>
              <div className="st-big">
                <em>{Math.round(top.share * 100)}%</em> {top.flag} <em>{top.name}</em>
                <span style={{ color: "var(--ink-soft)", fontSize: ".55em", fontStyle: "normal", marginLeft: 14 }}>
                  · {G.totalCountries} countries on the map
                </span>
              </div>
              <div className="st-sub">
                Of the {Math.round(G.coverage * 100)}% of plays we can place on a map, the rest scatter:&nbsp;
                {G.countries.slice(1, 6).map((c, i) => (
                  <React.Fragment key={c.code}>{i > 0 ? ", " : ""}{c.flag} <b style={{ color: "var(--ink)" }}>{c.name}</b> ({Math.round(c.share * 100)}%)</React.Fragment>
                ))}.
              </div>
              <OriginStrip countries={G.countries} total={G.totalCountries} narrow={narrowFeed} />
              {drift && (
                <div style={{ marginTop: 20 }}>
                  <div className="st-yir-h">How it moved</div>
                  <div className="st-sub" style={{ marginBottom: 10 }}>
                    {drift.mover.flag} <b style={{ color: "var(--ink)" }}>{drift.mover.name}</b> crept in around
                    {" "}{drift.moverYear ? drift.moverYear.year : "—"} — now {Math.round(drift.mover.after * 100)}% of what
                    we can place; {A.years[0].year} was {Math.round(A.years[0].US * 100)}% American.
                  </div>
                  <div className="st-arc st-arc-2">
                    {A.countries.map(c => {
                      const series = A.years.map(y => y[c.code] || 0);
                      const now = series[series.length - 1];
                      const hue = huesByCC[c.code] || 200;
                      return (
                        <div key={c.code} className="st-arc-row">
                          <div className="st-arc-head">
                            <span className="st-arc-flag">{c.flag}</span>
                            <span className="st-arc-name">{c.name}</span>
                            <span className="st-arc-now" style={{ color: `oklch(0.7 0.16 ${hue})` }}>{Math.round(now * 100)}%</span>
                          </div>
                          <Spark data={series} w={420} h={30} run={true} fit={true} labels={A.years.map(y => y.year)} fmtV={(v) => Math.round(v * 100) + "%"}
                            stroke={`oklch(0.7 0.16 ${hue})`} fill={`oklch(0.7 0.16 ${hue} / .12)`} />
                        </div>
                      );
                    })}
                  </div>
                  <div className="st-arc-axis">
                    <span>{A.years[0].year}</span>
                    <span>{A.years[Math.floor(A.years.length / 2)].year}</span>
                    <span>{A.years[A.years.length - 1].year}</span>
                  </div>
                </div>
              )}
              {GW.length >= 5 && (
                <div style={{ marginTop: 20 }}>
                  <div className="st-yir-h">Gateways — the first door into each lane</div>
                  <StCuts narrow={narrowFeed} className="st-gates">
                    {GW.map(g => (
                      <div key={g.code} className="st-gate" data-link={g.kept} onClick={() => g.kept && go("artist", g.artistId)}>
                        <div className="st-gate-stamp">
                          <span className="st-gate-flag">{g.flag}</span>
                          <span className="st-gate-date">{fmtMonth(g.firstHeard)}</span>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="st-gate-country">{g.country}</div>
                          <div className="st-row-name" style={{ fontSize: 14, marginTop: 2 }}>via {g.artist}</div>
                        </div>
                        <div className="st-gate-n">{fmt(g.plays)} <small style={{ color: "var(--ink-faint)" }}>plays since</small></div>
                      </div>
                    ))}
                  </StCuts>
                </div>
              )}
              {G.cities && G.cities.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div className="st-yir-h">Cities you tap into</div>
                  <div className="st-geo-cities">
                    {G.cities.slice(0, 8).map(c => (
                      <span key={c.country + c.city} className="r-chip" style={{ fontSize: 11 }}>
                        {c.flag} {c.city} <span style={{ color: "var(--ink-faint)", fontSize: 10 }}>· {c.artists}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* CHAPTER VII (feed re-cut 2026-09-21) — from where they are from to what they sound like, and how that moved */}
        <div className="st-chapter"><span>VII</span> Sound &amp; style</div>

        {/* TOP OF EACH SCENE + BRIDGE ARTISTS — RETIRED (Fuad 2026-09-21: bridges measure Discogs
            tag co-occurrence, not connection, and the scene boxes are a directory the Explore page
            already provides). Both sections used to render here off I.STYLE_ATLAS.scenes/.bridges.
            The one atom worth keeping — each scene's solo artist, who exists ONLY in that scene for
            this listener — moved into Style atlas below as its opening "Carried alone" rows. */}

        {/* style atlas — discogs styles only you (or 1-2 artists) keep alive in this library */}
        {I.STYLE_ATLAS && I.STYLE_ATLAS.rarest && I.STYLE_ATLAS.rarest.length > 3 && (() => {
          const S = I.STYLE_ATLAS;
          const sole = S.rarest.filter(r => r.artists.length === 1).length;
          // solo salvage from the retired scene boxes (Fuad 2026-09-21) — CI-computed, may be
          // absent on an older payload; when no scene carries one this falls through untouched.
          // CARRIED ALONE — RETIRED IN FULL (Fuad 2026-09-21, second ruling: "Nu Metal, Hardcore,
          // Thrash and Metalcore need a phase-out... it just doesn't work here. Others are fine.")
          // The block was the salvage of the retired Top-of-each-scene module: first the umbrella
          // scenes went (Alternative Rock through Electro — tagging artifacts), and the narrow-scene
          // survivors turned out not to earn the card either. That empties the set, so the whole
          // block and its solos computation are gone; Style atlas is the rarest rows alone again,
          // which was always its good half. sc.solo still ships in the build should a better home
          // ever appear.
          return (
            <section className="st-card">
              <div className="st-label">Style atlas</div>
              <div className="st-title-sm">Only one or two artists hold these for you.</div>
              <div className="st-sub" style={{ marginBottom: 14 }}>
                Of <em>{S.uniqueStyles}</em> distinct styles across {S.artistsCovered} Discogs-indexed artists, these hang
                on the narrowest set of carriers{sole > 0 && <> — <em>{sole}</em> on a single artist</>}.
              </div>
              <div className="st-atlas">
                {S.rarest.map(r => (
                  <div key={r.style} className="st-atlas-row">
                    <div className="st-atlas-style">{r.style}</div>
                    <div className="st-atlas-via">
                      via {r.artists.map((a, i) => (
                        <React.Fragment key={a.name}>
                          {i > 0 ? <span style={{ color: "var(--ink-faint)" }}> + </span> : null}
                          <span data-link={clickable(a.name)} onClick={() => goIf(a.name)}
                            style={{ color: `oklch(0.78 0.14 ${a.hue})`, cursor: clickable(a.name) ? "pointer" : "default", fontWeight: 500 }}>
                            {a.name}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                    <div className="st-atlas-n">{fmt(r.plays)}<small> plays</small></div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* audio DNA drift — how the play-weighted average sound profile shifted year over year */}
        {I.AUDIO_DRIFT && I.AUDIO_DRIFT.years && I.AUDIO_DRIFT.years.length >= 12 && (() => {
          // skip pre-scrobbling synthetic years (undated remapped scrobbles)
          const Y = I.AUDIO_DRIFT.years.filter(y => y.coverage >= 1500);
          if (Y.length < 8) return null;
          const labels = {
            energy: "Energy",
            valence: "Mood",
            acoustic: "Acoustic",
            dance: "Danceable",
            tempo: "Tempo",
            instr: "Instrumental",
          };
          // deltas: last-3-year avg minus first-3-year avg, pick biggest absolute mover
          const first3 = Y.slice(0, 3), last3 = Y.slice(-3);
          const avg = (arr, ax) => arr.reduce((s, y) => s + y[ax], 0) / arr.length;
          const order = Object.keys(labels)
            .map(ax => ({ ax, delta: avg(last3, ax) - avg(first3, ax) }))
            .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
          const hue = { energy: 18, valence: 60, acoustic: 140, dance: 280, tempo: 200, instr: 340 };
          const top = order[0], second = order[1];
          const dir = d => d > 0 ? "climbed" : "dropped";
          return (
            <section className="st-card st-hero">
              <div className="st-label">Sound drift</div>
              <div className="st-big">
                <em>{labels[top.ax]}</em> {dir(top.delta)} {Math.round(Math.abs(top.delta) * 100)} pts.
                {" "}<em>{labels[second.ax]}</em> {dir(second.delta)} {Math.round(Math.abs(second.delta) * 100)}.
              </div>
              <div className="st-sub">
                The play-weighted sound profile per year, {Y[0].year}–{Y[Y.length - 1].year} — only the movers drawn.
              </div>
              <div className="st-turn">
                {order.slice(0, 2).map(({ ax }) => {
                  const series = Y.map(y => y[ax]);
                  return (
                    <div key={ax} className="st-turn-row">
                      <div className="st-turn-label">{labels[ax]}</div>
                      <Spark data={series} w={520} h={44} run={true} fit={true} labels={Y.map(y => y.year)} fmtV={(v) => Math.round(v * 100)}
                        stroke={`oklch(0.7 0.16 ${hue[ax]})`} fill={`oklch(0.7 0.16 ${hue[ax]} / .12)`} />
                      <div className="st-turn-n">{Math.round(Y[Y.length - 1][ax] * 100)}</div>
                    </div>
                  );
                })}
                {/* same axis-in-the-chart-column fix as When the taste turned (2026-12-15) */}
                <div className="st-turn-row st-turn-axisrow">
                  <div />
                  <div className="st-turn-axis">
                    <span>{Y[0].year}</span>
                    <span>{Y[Math.floor(Y.length / 2)].year}</span>
                    <span>{Y[Y.length - 1].year}</span>
                  </div>
                  <div />
                </div>
              </div>
              <div className="st-sub" style={{ marginTop: 10 }}>
                The rest barely moved: {order.slice(2).map((o, i) => (
                  <React.Fragment key={o.ax}>{i > 0 ? " · " : ""}{labels[o.ax]} {Math.round(Y[Y.length - 1][o.ax] * 100)}</React.Fragment>
                ))}.
              </div>
            </section>
          );
        })()}

        {/* THE COMFORT ZONE (2026-09-21) — graduated from the #lab TasteFingerprint prototype and
            parked directly under Sound drift on purpose: drift is how the sound MOVED, this is
            where it lives. The strip is the prototype's one genuinely good graphic and its
            anatomy survives intact — label · density strip · range — restyled off every LAB_*
            constant onto the site's tokens, so the density ramp follows the tweak panel's accent
            hue rather than a hard-coded pink.
            Two precomputed rows carry the story at rest; the scorer under them is the prototype's
            interaction, kept because the reader gets to aim it (Fuad: "interactivity is key,
            providing power to the audience"). */}
        {comfort && (() => {
          const C = comfort, TZ = C.tight;
          // A band pinned against the floor reads as broken in the "sits between X and Y" frame —
          // acoustic is 0–1 here, and "between 0 and 1" looks like a bug rather than a finding.
          // Same fact, phrased as a ceiling.
          const pinned = TZ.p25 === 0 && TZ.p75 <= 3;
          const ramp = (b) => "linear-gradient(90deg," + b.dens.filter((_, j) => j % 2 === 0)
            .map((d, j) => "oklch(0.74 0.13 var(--acc-h) / " + (d / (b.max || 1) * 0.9).toFixed(2) + ") " + (j * 2) + "%").join(",") + ")";
          const P = czScore && czScore.found ? czScore : null;
          return (
            <section className="st-card st-hero">
              <div className="st-label">The comfort zone</div>
              <div className="st-big">
                {pinned
                  ? <>Half of everything you play scores <em>{TZ.p75} or less</em> out of 100 on <em>{TZ.label.toLowerCase()}</em>.</>
                  : <>Half of everything you play sits between <em>{TZ.p25}</em> and <em>{TZ.p75}</em> on <em>{TZ.label.toLowerCase()}</em>.</>}
              </div>
              <div className="st-sub">
                Every play, weighted, poured onto each audio axis — the shaded mass is where they land,
                the bracket is the middle 50% that is your comfort band, and the tick is the median.
              </div>
              <div className="st-cz">
                {C.bands.map(b => {
                  const v = P ? P.vals[b.name] : null;
                  const inB = v !== null && v >= b.p25 && v <= b.p75;
                  return (
                    <div key={b.name} className="st-cz-row">
                      <div className="st-cz-lbl">{b.label}</div>
                      <div className="st-cz-strip" title={`${b.label} · comfort band ${b.p25}–${b.p75} · median ${b.p50}`}>
                        <div className="st-cz-dens" style={{ backgroundImage: ramp(b) }} />
                        <div className="st-cz-band" style={{ left: b.p25 + "%", width: Math.max(1.4, b.p75 - b.p25) + "%" }} />
                        <div className="st-cz-med" style={{ left: `calc(${b.p50}% - 1px)` }} />
                        {v !== null && <i className="st-cz-dot" data-in={inB ? "true" : "false"}
                          style={{ left: `calc(${v}% - 5.5px)` }} title={`${P.name} · ${v}`} />}
                      </div>
                      <div className="st-cz-n">{b.p25}–{b.p75}</div>
                    </div>
                  );
                })}
              </div>
              <div className="st-mi st-mi-soft" style={{ marginTop: 11 }}>
                Tightest: {C.tight.label.toLowerCase()} {C.tight.p25}–{C.tight.p75} · loosest: {C.loose.label.toLowerCase()} {C.loose.p25}–{C.loose.p75}
              </div>
              {C.inside && C.outside && (
                <div className="st-cz-pair">
                  <div style={{ minWidth: 0 }}>
                    <div className="st-yir-h">Squarely your sound</div>
                    <ArtistRow name={C.inside.name} hue={C.inside.hue}
                      right={<span className="st-num">{fmt(C.inside.plays)}<small> plays</small></span>}>
                      inside the band on {C.inside.hits} of {C.bands.length} axes
                    </ArtistRow>
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="st-yir-h">The outlier you love anyway</div>
                    <ArtistRow name={C.outside.name} hue={C.outside.hue}
                      right={<span className="st-num">{fmt(C.outside.plays)}<small> plays</small></span>}>
                      outside the band on {C.outside.miss.length} of {C.bands.length} axes
                    </ArtistRow>
                    <div className="st-mi st-cz-miss">
                      {C.outside.miss.map((m, i) => (
                        <React.Fragment key={m.name}>{i > 0 ? " · " : ""}{m.label.toLowerCase()} {m.v} vs {m.p25}–{m.p75}</React.Fragment>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div style={{ marginTop: 18 }}>
                <input className="st-in" list="st-cz-artists" value={czPick} onChange={e => setCzPick(e.target.value)}
                  aria-label="score an artist against your comfort band"
                  placeholder="score an artist against your fingerprint…" />
                <datalist id="st-cz-artists">{artistOptions}</datalist>
                {P && (
                  <div className="st-sub" style={{ marginTop: 10 }}>
                    <b className="st-inline-link" data-link={hasPage(P.id)} onClick={() => hasPage(P.id) && go("artist", P.id)}>{P.name}</b> sits
                    inside your comfort band on <b style={{ color: "var(--ink)" }}>{P.hits.length} of {C.bands.length}</b> axes
                    {P.miss.length
                      ? <> — the outliers: {P.miss.map((b, i) => (
                          <React.Fragment key={b.name}>{i > 0 ? ", " : ""}{b.label.toLowerCase()} {P.vals[b.name]} vs your {b.p25}–{b.p75}</React.Fragment>
                        ))}.</>
                      : <> — squarely your sound.</>}
                  </div>
                )}
                {czScore && !czScore.found && (
                  <div className="st-mi" style={{ marginTop: 8 }}>
                    No measured audio row for that name — sound ships for the {fmt(Object.keys(R.AUDIO || {}).length)} artists with enough of a catalogue to average.
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* CHAPTER VIII (feed re-cut 2026-09-21) — from the sound to the text; the mood card is the hinge and must be read after both */}
        <div className="st-chapter"><span>VIII</span> Words &amp; moods</div>

        {/* the languages you listen in — from Genius lyrics language detection */}
        {I.LANGUAGE && I.LANGUAGE.shares.length > 1 && (() => {
          const L = I.LANGUAGE;
          const max = L.shares[0].plays;
          const top = L.shares.slice(0, 8);
          const topNon = L.topNonEn[0];
          // LANGUAGE DRIFT, FOLDED IN (2026-09-21) — it lived directly below as its own card:
          // six sparklines off the SAME I.LANGUAGE payload, answering "and how did that move"
          // for a card whose own sub already names the biggest non-English voice. Wave C's shape
          // (Map drift into Origins, Emotional weather into Sounds happy): the arithmetic is
          // unchanged, the section becomes a facet under one label, and its own st-big headline
          // demotes to the facet sub. The "Language drift" deep-link slug left with the label.
          const A = L.arc;
          const huesByLang = { pl: 15, de: 110, ja: 340, sv: 210, es: 40, fr: 260, ko: 300, fi: 190, ru: 350, pt: 60 };
          const drift = A && A.years && A.years.length >= 6 ? (() => {
            // mover: the non-English language that gained the most share, early years → last 3 avg
            const firstYears = A.years.slice(0, 3), lastYears = A.years.slice(-3);
            const mover = A.langs.map(l => {
              const before = firstYears.reduce((s, y) => s + (y.byLang[l.lang] || 0), 0) / firstYears.length;
              const after = lastYears.reduce((s, y) => s + (y.byLang[l.lang] || 0), 0) / lastYears.length;
              return { ...l, delta: after - before, after };
            }).sort((a, b) => b.delta - a.delta)[0];
            const moverYear = A.years.find(y => (y.byLang[mover.lang] || 0) >= mover.after * 0.5);
            const nonEnSeries = A.years.map(y => y.nonEnPct);
            const peakNonEn = A.years[nonEnSeries.indexOf(Math.max(...nonEnSeries))];
            return { mover, moverYear, peakNonEn };
          })() : null;
          return (
            <section className="st-card st-hero">
              <div className="st-label">Languages</div>
              <div className="st-big">
                {L.nonEnPct >= 4
                  ? <><em>{L.nonEnPct}%</em> of your listening isn't in English.</>
                  : <>You listen across <em>{L.langs}</em> languages.</>}
              </div>
              <div className="st-sub">
                Across {fmt(L.covered)} songs with detectable lyrics, {L.shares[1] ? <>the biggest non-English voice is <b style={{ color: "var(--ink)" }}>{L.shares[1].name}</b>{L.shares[2] ? <>, then {L.shares[2].name}</> : null}</> : null}{topNon ? <> — most-played: <b className="st-inline-link" data-link={clickable(topNon.artist)} onClick={() => go("track", topNon.id)}>{topNon.title}</b> ({topNon.langName}, {fmt(topNon.plays)} plays)</> : null}.
              </div>
              <div style={{ display: "grid", gap: 7, marginTop: 18 }}>
                {top.map(s => (
                  <div key={s.lang} style={{ display: "grid", gridTemplateColumns: "84px 1fr 54px", gap: 10, alignItems: "center" }}>
                    <span style={{ fontSize: 12.5, color: s.lang === "en" ? "var(--ink-soft)" : "var(--ink)" }}>{s.name}</span>
                    <div style={{ height: 7, background: "var(--bg-3)", borderRadius: 4, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: (s.plays / max * 100) + "%", background: s.lang === "en" ? "var(--rule-2)" : "var(--accent)", borderRadius: 4 }} />
                    </div>
                    <span className="r-mono st-nr">{fmt(s.plays)}</span>
                  </div>
                ))}
              </div>
              {drift && (
                <div style={{ marginTop: 20 }}>
                  <div className="st-yir-h">How it moved</div>
                  <div className="st-sub" style={{ marginBottom: 10 }}>
                    <b style={{ color: "var(--ink)" }}>{drift.mover.name}</b> crept in around
                    {" "}{drift.moverYear ? drift.moverYear.year : "—"} — now {Math.round(drift.mover.after * 100)}% of a
                    year's lyrics; the most non-English year was {drift.peakNonEn.year} at {Math.round(drift.peakNonEn.nonEnPct * 100)}%.
                  </div>
                  <div className="st-arc">
                    {A.langs.map(l => {
                      const series = A.years.map(y => y.byLang[l.lang] || 0);
                      const now = series[series.length - 1];
                      const peak = Math.max(...series);
                      const peakYr = A.years[series.indexOf(peak)].year;
                      const hue = huesByLang[l.lang] || 200;
                      return (
                        <div key={l.lang} className="st-arc-row">
                          <div className="st-arc-head">
                            <span className="st-arc-name">{l.name}</span>
                            <span className="st-arc-now" style={{ color: `oklch(0.7 0.16 ${hue})` }}>{Math.round(now * 100)}%</span>
                          </div>
                          <Spark data={series} w={420} h={32} run={true} fit={true} labels={A.years.map(y => y.year)} fmtV={(v) => Math.round(v * 100) + "%"}
                            stroke={`oklch(0.7 0.16 ${hue})`} fill={`oklch(0.7 0.16 ${hue} / .12)`} />
                          <div className="st-arc-peak">peak {Math.round(peak * 100)}% in '{String(peakYr).slice(2)}</div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="st-arc-axis">
                    <span>{A.years[0].year}</span>
                    <span>{A.years[Math.floor(A.years.length / 2)].year}</span>
                    <span>{A.years[A.years.length - 1].year}</span>
                  </div>
                </div>
              )}
              {L.topNonEn.length > 1 && (
                <StCuts max={6} narrow={narrowFeed} className="st-ug-cuts" style={{ marginTop: 18 }}>
                  {L.topNonEn.map(t => (
                    <div key={t.id} className="st-ug-cut" data-link={clickable(t.artist)} onClick={() => go("track", t.id)}>
                      <GenCover hue={t.hue} name={t.artist} size={40} radius={4} />
                      <div style={{ minWidth: 0 }}>
                        <div className="st-row-name">{t.title}</div>
                        <div className="st-row-sub">{t.artist} · {t.langName} · {fmt(t.plays)} plays</div>
                      </div>
                    </div>
                  ))}
                </StCuts>
              )}
            </section>
          );
        })()}

        {/* mother tongues (wave F insight 6) — of the artists from non-Anglophone countries,
            who sings their own language and who trades it for English. Ships once CI rebuilds. */}
        {I.MOTHER_TONGUE && I.MOTHER_TONGUE.countries && I.MOTHER_TONGUE.countries.length >= 2 && (() => {
          const MT = I.MOTHER_TONGUE.countries;
          const keeper = MT.slice().sort((a, b) => (b.nK / Math.max(b.nK + b.nT, 1)) - (a.nK / Math.max(a.nK + a.nT, 1)))[0];
          const trader = MT.slice().sort((a, b) => (b.nT / Math.max(b.nK + b.nT, 1)) - (a.nT / Math.max(a.nK + a.nT, 1)))[0];
          const chip = (a) => (
            <b key={a.artistId} className="st-inline-link" data-link={hasPage(a.artistId)}
              onClick={() => hasPage(a.artistId) && go("artist", a.artistId)}>{a.artist}</b>
          );
          const joinChips = (arr) => arr.map((a, i) => <React.Fragment key={a.artistId}>{i > 0 ? ", " : ""}{chip(a)}</React.Fragment>);
          return (
            <section className="st-card st-hero">
              <div className="st-label">Mother tongues</div>
              <div className="st-big">
                Your {keeper.homeLang} bands keep <em>{keeper.homeLang}</em> —
                {" "}your {trader.homeLang} ones switch to <em>English</em>.
              </div>
              <div className="st-sub">
                For each non-Anglophone country, who sings the home language and who trades it away.
              </div>
              <div style={{ display: "grid", gap: 9, marginTop: 14 }}>
                {MT.map(c => (
                  <div key={c.cc} style={{ fontSize: 13 }}>
                    <span style={{ fontSize: 16, marginRight: 6 }}>{c.flag}</span>
                    <b>{c.name}</b>
                    <span className="r-mono" style={{ fontSize: 9.5, color: "var(--ink-faint)", marginLeft: 8 }}>
                      {c.nK} in {c.homeLang} · {c.nT} in English</span>
                    <div className="r-mono" style={{ fontSize: 10.5, color: "var(--ink-soft)", marginTop: 2 }}>
                      {c.keepers.length > 0 && <>{c.homeLang}: {joinChips(c.keepers)}</>}
                      {c.keepers.length > 0 && c.traders.length > 0 && <span style={{ color: "var(--ink-faint)" }}> — </span>}
                      {c.traders.length > 0 && <>English: {joinChips(c.traders)}</>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* mood — Spotify audio valence × NRC lyric valence ("sounds happy / reads dark") */}
        {I.MOOD && (I.MOOD.happyDark.length >= 3 || I.MOOD.darkHappy.length >= 3) && (() => {
          const M = I.MOOD;
          const Cut = ({ t }) => (
            <div className="st-ug-cut" data-link={true} onClick={() => go("track", t.id)}>
              <GenCover hue={t.hue} name={t.artist} size={40} radius={4} />
              <div style={{ minWidth: 0 }}>
                <div className="st-row-name">{t.title}</div>
                <div className="st-row-sub">{t.artist} · <span style={{ color: "oklch(0.72 0.15 145)" }}>sounds {t.aud}</span> · <span style={{ color: "oklch(0.68 0.16 25)" }}>reads {t.lyr}</span></div>
                <Means t={t} />
              </div>
            </div>
          );
          return (
            <section className="st-card st-hero">
              <div className="st-label">Sounds happy, reads dark</div>
              <div className="st-big">
                Your library <em>sounds {M.avgAud}</em> but <em>reads {M.avgLyr}</em>
                <span style={{ color: "var(--ink-soft)", fontSize: ".5em", fontStyle: "normal", display: "block", marginTop: 6 }}>
                  0–100 — how it sounds (Spotify) vs what the words say (NRC lyric sentiment)
                </span>
              </div>
              <div className="st-sub">
                Across {fmt(M.tracks)} tracks scored on both axes, {M.happyDarkCount} are bright melodies wrapped
                around {M.happyDarkReg ? <>mostly <b style={{ color: "var(--ink)" }}>{M.happyDarkReg}</b> words</> : "bleak words"}{M.darkHappyCount ? <>, and {M.darkHappyCount} are the reverse — heavy sound, hopeful text</> : null}.
              </div>
              {M.happyDark.length >= 3 && (
                <>
                  <div className="st-title-sm" style={{ marginTop: 20, marginBottom: 10 }}>Bright sound, bleak words</div>
                  <StCuts max={6} narrow={narrowFeed} rest={3} className="st-ug-cuts" style={{ marginTop: 0 }}>{M.happyDark.map(t => <Cut key={t.id} t={t} />)}</StCuts>
                </>
              )}
              {M.darkHappy.length >= 3 && (
                <>
                  <div className="st-title-sm" style={{ marginTop: 20, marginBottom: 10 }}>Heavy sound, hopeful words</div>
                  <StCuts max={6} narrow={narrowFeed} rest={3} className="st-ug-cuts" style={{ marginTop: 0 }}>{M.darkHappy.map(t => <Cut key={t.id} t={t} />)}</StCuts>
                </>
              )}
              {M.emotions.length > 0 && (
                <div className="st-sub" style={{ marginTop: 18 }}>
                  Dominant lyric emotion across your plays: {M.emotions.slice(0, 4).map((e, i) => (
                    <React.Fragment key={e.emo}>{i > 0 ? ", " : ""}<b style={{ color: "var(--ink)" }}>{e.emo}</b></React.Fragment>
                  ))}.
                </div>
              )}
              {/* year-by-year weather — folded in from the retired Emotional weather module
                  (wave C 2026-09-17): a full card for one flat fact, and its chip row printed the
                  same register seventeen times. Now: one sentence, two compact arcs, and chips
                  ONLY for years whose register deviates from the modal one. */}
              {M.arc && M.arc.length >= 6 && (() => {
                const A = M.arc;
                const yrLabel = (y) => y.reg || y.topEmo;
                const last = A[A.length - 1];
                const modal = M.topRegister || yrLabel(last);
                const darkest = A.reduce((m, y) => (y.aud < m.aud ? y : m), A[0]);
                const dev = A.filter((y) => yrLabel(y) !== modal);
                return (
                  <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--rule)" }}>
                    <div className="st-sub" style={{ marginBottom: 10 }}>
                      Year by year it reads <b style={{ color: "var(--ink)" }}>{modal}</b> — the darkest-sounding
                      year was {darkest.year} ({darkest.aud}){last.aud > darkest.aud + 3 ? <>, brightened to {last.aud} since</> : null}.
                    </div>
                    <div className="st-arc st-arc-2">
                      <div className="st-arc-row">
                        <div className="st-arc-head"><span className="st-arc-name">Sounds</span>
                          <span className="st-arc-now" style={{ color: "oklch(0.72 0.15 145)" }}>{last.aud}</span></div>
                        <Spark data={A.map(y => y.aud)} w={420} h={30} run={true} fit={true} labels={A.map(y => y.year)}
                          stroke="oklch(0.72 0.15 145)" fill="oklch(0.72 0.15 145 / .12)" />
                      </div>
                      <div className="st-arc-row">
                        <div className="st-arc-head"><span className="st-arc-name">Reads</span>
                          <span className="st-arc-now" style={{ color: "oklch(0.68 0.16 25)" }}>{last.lyr}</span></div>
                        <Spark data={A.map(y => y.lyr)} w={420} h={30} run={true} fit={true} labels={A.map(y => y.year)}
                          stroke="oklch(0.68 0.16 25)" fill="oklch(0.68 0.16 25 / .12)" />
                      </div>
                    </div>
                    {dev.length > 0 && dev.length <= 8 && (
                      <div style={{ display: "flex", gap: 4, marginTop: 10, flexWrap: "wrap" }}>
                        {dev.map(y => (
                          <span key={y.year} className="r-mono" style={{ fontSize: 9, padding: "3px 7px", borderRadius: 999,
                            border: "1px solid var(--rule)", color: "var(--accent)" }}>
                            '{String(y.year).slice(2)} {yrLabel(y)}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="st-arc-axis"><span>{A[0].year}</span><span>{last.year}</span></div>
                  </div>
                );
              })()}
            </section>
          );
        })()}

        {/* LYRIC THEMES — MERGED AWAY 2026-09-21 ──────────────────────────────────────────────
            A second theme card lived here: the overall shares as a bar list, the top-3 themes'
            exemplar cuts, a riser/faller Spark pair, and a "Signature obsessions" artist line.
            It answered "what is it about"; Lyrical diet at the foot of the feed answered "what
            changed" off the SAME THEMES payload — two cards on one subject, a thousand lines
            apart, each forced to declare the same coverage caveat (Fuad: "I wonder if we could
            combine Lyrical Diet with Lyric Themes. It'd become a larger story but well").
            What was only here moved there: the overall claim is the merged module's headline, and
            the artist theme-profiles (THEMES.artists — the payload's only answer to WHO feeds a
            theme) are its closing block, now with their share numbers instead of a name and a
            theme in brackets. What was a second copy died here: the bar list (the chips carry the
            same percentages), the exemplar cuts (the pinned panel opens tracks for all eighteen
            themes, not three), and the riser/faller Sparks (the stacked chart IS that turn, drawn
            off the full matrix rather than the arc's six — and the merged riser can be a theme
            the arc does not even carry, which those Sparks would have drawn as a flat zero).
            Section ids self-register off .st-label, so the "Lyric themes" deep link left with it. */}

        {/* CHAPTER IX (feed re-cut 2026-09-21) — the closing couplet, both placements owner-approved: the chart, then the portrait naming it */}
        <div className="st-chapter"><span>IX</span> The verdict</div>

        {/* LYRICAL DIET (2026-09-21) — the feed's last chart, and it sits here rather than up in
            the words chapter (VIII) on purpose: it is the quantitative shadow of the portrait's "the words run
            darker" line. The chart shows the drift, The Reading immediately below names it, and
            the feed closes on the naming.
            Graduated from the #lab prototype with the one thing the lab could not do (Fuad
            2026-09-21: "not just a limited selection") — THEMES.matrix carries every theme's
            per-mille share per year, so the WHOLE diet stacks and the picker reaches all of it
            rather than the arc's top six.
            RESTYLED + REWIRED 2026-09-21 on three rulings. (1) "the bars to not contain fill
            color, only strokes, a la style on overview" — every segment is an outline now, the
            register the Overview strips use, and only the ACTIVE theme takes a fill (18%). (2)
            "make the interaction hoverable" — hovering any band lights that theme across every
            year; a chip click still PINS one, and the pin beats the hover. (3) the colours are
            semantic and the stack is sorted by them (ST_DIET_HUES, top of file).
            MERGED 2026-09-21 (Fuad: "I wonder if we could combine Lyrical Diet with Lyric
            Themes. It'd become a larger story but well"). Chapter III's card read the same
            payload and answered the other half of the question, so this is now the WHOLE theme
            story, told largest first:
              THE CLAIM   the biggest theme's lifetime share — the old card's headline, and the
                          plainest thing the data says;
              THE CHANGE  the riser/fader sentence and the stacks, untouched, because the drift
                          is the half only a chart can carry;
              THE WHO     the artist theme-profiles, which only the old card ever showed, closing
                          the module on the names behind the colours.
            Label kept as "Lyrical diet": a diet is already both halves — what gets eaten and how
            that changes — and it is the label the section's deep-link slug is built from. The tombstone in
            the old words-chapter card lists what was dropped as a duplicate rather than carried across. */}
        {diet && (() => {
          const D = diet, T = I.THEMES, H = 168;
          // TWO SELECTIONS, ONE OF THEM DISPOSABLE. `sel` is PINNED (a chip click) and is the only
          // one the exemplar panel below ever reads — that panel opens tracks and artists, so it
          // must not flicker as the pointer crosses the chart. `hot` is the hover preview and
          // reaches the BARS, the CHIPS and the profile rows only. Pin wins outright: while
          // something is pinned, hot is forced null, so a hover can never move the chart out from
          // under the panel.
          const sel = D.hue[dietSel] != null ? dietSel : null;
          const hot = !sel && dietHot && D.hue[dietHot] != null ? dietHot : null;
          const act = sel || hot;
          const actJ = act ? D.names.indexOf(act) : -1;
          // a theme can be pickable without being drawn (the degraded arc stacks six but the
          // chips reach eight) — then its exemplars still open and the chart simply does not dim.
          const dim = actJ >= 0;
          const pts = (d) => (d > 0 ? "+" : "−") + Math.abs(d).toFixed(1);
          // three skins on one hue, all stroke-first: at rest a 60%-alpha outline over a 10% wash;
          // ACTIVE, a near-solid outline over 18%; QUIET (some other theme is active) a 28%
          // outline over 5%, which keeps the stack legible as a stack without competing.
          const seg = (th, state, px) => {
            const h = D.hue[th];
            if (state === "on") return { height: px, borderColor: `oklch(0.82 0.16 ${h} / 0.95)`, background: `oklch(0.74 0.17 ${h} / 0.18)` };
            if (state === "quiet") return { height: px, borderColor: `oklch(0.62 0.09 ${h} / 0.28)`, background: `oklch(0.62 0.09 ${h} / 0.05)` };
            return { height: px, borderColor: `oklch(0.68 0.13 ${h} / 0.60)`, background: `oklch(0.68 0.13 ${h} / 0.10)` };
          };
          const ex = sel ? ((T.exemplarsAll || T.exemplars || {})[sel] || []) : [];
          // FED BY, WITH THE NUMBER (2026-09-21, out of the merge). The old chapter-III card spent
          // these profiles on a flat "Signature obsessions: name (theme)" line; the share is the
          // half that means something, so the pinned panel carries it now. THEMES.artists is
          // play-ordered, so the slice is the theme's heaviest feeders and not an arbitrary six.
          const fedAll = sel ? (T.artists || []).map(a => {
            const hit = (a.themes || []).find(t => t.theme === sel);
            return hit ? { a: a, share: hit.share } : null;
          }).filter(Boolean) : [];
          const fed = fedAll.slice(0, 6);
          const chip = (s) => (
            <button key={s.theme} type="button" className="st-diet-chip" data-on={sel === s.theme ? "true" : undefined}
              data-hot={hot === s.theme ? "true" : undefined}
              onClick={() => setDietSel(sel === s.theme ? null : s.theme)}
              onMouseEnter={() => setDietHot(s.theme)}
              style={sel === s.theme
                ? { background: `oklch(0.72 0.15 ${D.hue[s.theme]})`, borderColor: `oklch(0.72 0.15 ${D.hue[s.theme]})` }
                : { borderColor: `oklch(${hot === s.theme ? "0.72 0.15" : "0.50 0.08"} ${D.hue[s.theme]})` }}>
              {s.theme} · {Math.round(s.share * 100)}%
            </button>
          );
          // THE HEADLINE, CLAIM FIRST (2026-09-21 merge). The share sentence is the old card's
          // hero; the movement sentence is this module's own, numbers untouched. The two COLLIDE
          // on today's data — the biggest theme is also the fastest riser — and naming it twice in
          // three lines reads as a stutter, so when they are the same theme the claim keeps going
          // instead of restating the name.
          const top = (T.shares && T.shares[0]) || null;
          const same = !!(top && D.riser && top.theme === D.riser.th);
          const turn = same
            ? <>— and still climbing, up <em>{pts(D.riser.d)} points</em> on your first years, while <em>{D.fader.th}</em> is down <em>{pts(D.fader.d)}</em>.</>
            : <><em>{D.riser.th}</em> is up <em>{pts(D.riser.d)} points</em> on your first years, <em>{D.fader.th}</em> down <em>{pts(D.fader.d)}</em>.</>;
          return (
            <section className="st-card st-hero">
              <div className="st-label">Lyrical diet</div>
              <div className="st-big">
                {top ? <><em>{Math.round(top.share * 100)}%</em> of what you play is about <em>{top.theme}</em>{same ? " " : ". "}</> : null}
                {turn}
              </div>
              <div className="st-sub">
                Play-weighted shares of what the words are about, year by year, over {fmt(T.covered)} theme-classified
                tracks ({Math.round(T.coveredPlays / T.totalPlays * 100)}% of plays).
                {D.full ? ` All ${D.names.length} themes stack here` : " Only the six biggest themes are in this payload"}, stacked in colour
                order — blood at the foot of each bar, rose at the crown. Every chip below carries that theme's share of
                everything you play; hover a band to follow one across the years, pick one to pull its songs and its
                feeders out of the mix.
              </div>
              {/* onMouseLeave on the CONTAINER, not on each band: moving between two touching
                  segments fires leave-then-enter, and clearing on the segment's own leave would
                  blink the whole chart between every pair. One clear at the edge of the chart. */}
              <div className="st-diet" style={{ height: H + 26 }} onMouseLeave={() => setDietHot(null)}>
                {D.years.map(y => {
                  const drawn = y.v.reduce((s, x) => s + x, 0);
                  const rem = 1 - drawn;
                  return (
                    <div key={y.year} className="st-diet-col" title={`${y.year} · ${fmt(y.plays)} themed plays`}>
                      {/* an "other" cap only where the stack genuinely leaves room: the matrix rows
                          sum to ~1000 per-mille (rounding puts them at 998–1002), so on today's
                          payload this never draws — it exists for the degraded arc, which really
                          is only six themes deep. */}
                      {rem > 0.005 && <div className="st-diet-seg" style={{ height: Math.round(rem * H), borderColor: "var(--rule)" }} title="every other theme" />}
                      {/* D.draw is the hue order REVERSED (built once in the memo): the column is
                          justify-content:flex-end, so the FIRST child sits highest and the low
                          hues have to go out last to land at the foot. Same order in every year,
                          which is what lets a theme's band be followed across the row. */}
                      {D.draw.map((j) => {
                        const th = D.names[j], v = y.v[j] || 0;
                        if (v <= 0) return null;
                        return <div key={th} className="st-diet-seg" data-on={dim && j === actJ ? "true" : undefined}
                          style={seg(th, dim ? (j === actJ ? "on" : "quiet") : "rest", Math.max(2, Math.round(v * H)))}
                          onMouseEnter={() => setDietHot(th)}
                          title={`${th} · ${(v * 100).toFixed(1)}% of ${y.year}`} />;
                      })}
                      <div className="st-diet-yr">{String(y.year).slice(2)}</div>
                    </div>
                  );
                })}
              </div>
              <div className="st-diet-chips" onMouseLeave={() => setDietHot(null)}>
                {D.chips.map(chip)}
                {D.full && D.rest.length > 0 && (
                  <button type="button" className="st-diet-chip st-diet-more" onClick={() => setDietAll(v => !v)}
                    onMouseEnter={() => setDietHot(null)} aria-expanded={dietAll}>
                    {dietAll ? "fewer" : `all ${D.names.length} themes`}
                  </button>
                )}
                {dietAll && D.rest.map(chip)}
              </div>
              {sel && (
                <div className="st-diet-pick">
                  <div className="st-yir-h">{sel} · the songs that carry it</div>
                  {ex.length > 0 ? (
                    <div className="st-list">
                      {ex.map(x => (
                        <div key={x.id} className="st-row" data-link={true} onClick={() => go("track", x.id)}>
                          <GenCover hue={x.hue} name={x.artist} size={44} radius={4} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="st-row-name">{x.title}</div>
                            <div className="st-row-sub">{x.artist}</div>
                          </div>
                          <div className="st-row-right"><span className="st-num">{fmt(x.plays)}<small> plays</small></span></div>
                        </div>
                      ))}
                    </div>
                  ) : <div className="st-mi">No exemplar tracks shipped for this theme.</div>}
                  {fed.length > 0 && (
                    <div className="st-sub" style={{ marginTop: 10 }}>
                      Fed by, as a share of their own themed plays: {fed.map((f, i) => (
                        <React.Fragment key={f.a.artistId}>{i > 0 ? " · " : ""}
                          <b className="st-inline-link" data-link={hasPage(f.a.artistId)}
                            onClick={() => hasPage(f.a.artistId) && go("artist", f.a.artistId)}>{f.a.name}</b>
                          <span style={{ color: "var(--ink-faint)" }}> {Math.round(f.share * 100)}%</span>
                        </React.Fragment>
                      ))}
                      {fedAll.length > fed.length ? ` and ${fedAll.length - fed.length} more in the list below` : ""}.
                    </div>
                  )}
                </div>
              )}
              {/* THE WHO — absorbed 2026-09-21 from the old Lyric-themes card, where these fourteen were
                  a bare "Signature obsessions: name (theme)" line with no numbers. THEMES.artists
                  is the heaviest theme-classified artists with their top two themes and each
                  theme's grip on that artist's OWN plays, and it is the only place the payload
                  answers who feeds what — which is what earned it the trip across rather than the
                  tombstone. Hovering a row lights that artist's dominant theme in the chart above
                  (the same dietHot a band or a chip sets), so the block doubles as a legend: point
                  at Rammstein and party & hedonism lights up across every year at once. A pin
                  still wins, so a reader who has parked a theme can read down the list without
                  losing it — and the rows answer back instead, every line carrying the active
                  theme brightening while it is held. */}
              {(T.artists || []).length >= 5 && (
                <div className="st-diet-who">
                  <div className="st-yir-h">Who feeds which theme · share of their own themed plays</div>
                  <div className="st-thp" onMouseLeave={() => setDietHot(null)}>
                    {T.artists.map(a => (
                      <div key={a.artistId} className="st-row" data-link={hasPage(a.artistId)}
                        onClick={() => hasPage(a.artistId) && go("artist", a.artistId)}
                        onMouseEnter={() => setDietHot(a.themes && a.themes[0] ? a.themes[0].theme : null)}>
                        <GenCover hue={a.hue} name={a.name} size={34} radius={4} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="st-row-name">{a.name}</div>
                          <div className="st-thp-th">
                            {(a.themes || []).map(t => (
                              <span key={t.theme} className="st-thp-one" data-on={act === t.theme ? "true" : undefined}>
                                <i style={{ background: `oklch(0.70 0.15 ${D.hue[t.theme] != null ? D.hue[t.theme] : 0})` }} />
                                {t.theme} <b>{Math.round(t.share * 100)}%</b>
                              </span>
                            ))}
                          </div>
                          {/* the whole mix, not just the top two (2026-12-15): one bar per artist on the
                              diet's own colour wheel and in its stack order, so the eye can compare a
                              whole row of artists at once; it answers the pinned or hovered theme like
                              the stack above does */}
                          {D.full && a.mix && a.mix.length === D.names.length ? (
                            <div className="st-thp-mix">
                              {D.names.map((_, j) => j).sort((x, y) => D.hue[D.names[x]] - D.hue[D.names[y]]).filter(j => a.mix[j] >= 15).map(j => (
                                <i key={j} title={D.names[j] + " — " + Math.round(a.mix[j] / 10) + "%"}
                                  onMouseEnter={(e) => { e.stopPropagation(); setDietHot(D.names[j]); }}
                                  style={{ width: (a.mix[j] / 10) + "%", borderColor: "oklch(0.70 0.15 " + D.hue[D.names[j]] + " / 0.75)",
                                    background: "oklch(0.70 0.15 " + D.hue[D.names[j]] + " / " + (act === D.names[j] ? 0.6 : 0.16) + ")",
                                    opacity: act && act !== D.names[j] ? 0.3 : 1 }} />
                              ))}
                            </div>
                          ) : null}
                        </div>
                        <div className="st-row-right"><span className="st-mi">{fmt(a.plays)}</span></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* THEMES THROUGH THE YEARS (2026-12-15) — first of the three modules built on the reads. The
            diet above is a classifier's volume by year; this is the reads' themes by year, including
            the ones the classifier has no bucket for. See ThemeYears for the reading of the grid. */}
        {I.THEME_YEARS && I.THEME_YEARS.themes && I.THEME_YEARS.themes.length >= 8 && (() => {
          const TY = I.THEME_YEARS;
          const up = TY.themes.slice().sort((a, b) => b.d - a.d)[0], dn = TY.themes.slice().sort((a, b) => a.d - b.d)[0];
          const n = TY.years.length;
          return (
            <section className="st-card st-hero">
              <div className="st-label">Themes through the years</div>
              <div className="st-big">
                <em style={{ color: "oklch(0.80 0.13 " + ST_THEME_HUE(up.t) + ")" }}>{up.t}</em> is up <em>{(up.d / 10).toFixed(1)}</em> points
                since your first years; <em style={{ color: "oklch(0.80 0.13 " + ST_THEME_HUE(dn.t) + ")" }}>{dn.t}</em> is down <em>{Math.abs(dn.d / 10).toFixed(1)}</em>.
              </div>
              <div className="st-sub">
                The reads again, by year: how much of each year's read listening fell on a song carrying the theme. Rows run from
                the themes that weighed most early down to the ones that weigh most now, so the colour drifts down and to the right.
                The strip on top is the caveat — <b style={{ color: "var(--ink)" }}>{TY.cov[0]}%</b> of {TY.years[0]} has a read,{" "}
                <b style={{ color: "var(--ink)" }}>{TY.cov[n - 1]}%</b> of {TY.years[n - 1]}.
              </div>
              <ThemeYears TY={TY} narrow={narrowFeed} go={go} />
            </section>
          );
        })()}

        {/* WHAT TRAVELS TOGETHER (2026-12-15) — the reads' own module. Lyrical diet above measures
            how much of each theme is played, from a classifier; this is read from the songs that
            carry a full read, each naming up to four themes, and asks which of them keep turning up
            in the same song. It sits last before The Reading because it is the same evidence The
            Reading was written from, shown as data. Absent without the reads file. */}
        {I.THEME_WEB && I.THEME_WEB.pairs && I.THEME_WEB.pairs.length >= 6 && (() => {
          const TW = I.THEME_WEB, nm = TW.themes.map(t => t.t);
          const p = TW.pairs[0], ap = TW.apart && TW.apart[0];
          return (
            <section className="st-card st-hero">
              <div className="st-label">What travels together</div>
              <div className="st-big">
                <em style={{ color: "oklch(0.80 0.13 " + ST_THEME_HUE(nm[p[0]]) + ")" }}>{nm[p[0]]}</em> and{" "}
                <em style={{ color: "oklch(0.80 0.13 " + ST_THEME_HUE(nm[p[1]]) + ")" }}>{nm[p[1]]}</em> share a song <em>{p[3].toFixed(1)}×</em> more
                often than chance.
              </div>
              <div className="st-sub">
                Read from the <b style={{ color: "var(--ink)" }}>{fmt(TW.songs)}</b> songs that carry a full read. Each read names up to four
                themes; this counts which ones keep turning up in the same song — {fmt(p[2])} carry that pair.
                {ap ? <> At the other end, <b style={{ color: "var(--ink)" }}>{nm[ap[0]]}</b> and <b style={{ color: "var(--ink)" }}>{nm[ap[1]]}</b> have
                  met in just {ap[2]}. </> : " "}
                Pick a theme to see its company and what it sounds like here.
              </div>
              <ThemeWeb W={TW} narrow={narrowFeed} go={go} />
            </section>
          );
        })()}

        {/* HOW THE SONGS ARE BUILT (2026-12-15) — the third reads module, and the last evidence
            before The Reading: the devices the songs keep using, sorted from each read's own
            "how it's built" note. See DeviceCensus, and the DEVICES comment in build-data.js for
            the rule and its limit. */}
        {I.DEVICES && I.DEVICES.devices && I.DEVICES.devices.length >= 6 && (() => {
          const DV = I.DEVICES, top = DV.devices[0];
          // the single sharpest lean: the artist furthest above the library on any move, with real support
          let lean = null;
          for (const d of DV.devices) for (const a of d.artists) if (a.n >= 6 && (!lean || a.lift > lean.a.lift)) lean = { d, a };
          return (
            <section className="st-card st-hero">
              <div className="st-label">How the songs are built</div>
              <div className="st-big">
                The commonest move in the songs you've had read: <em>{top.d.toLowerCase()}</em> — <em>{fmt(top.n)}</em> of them.
              </div>
              <div className="st-sub">
                Sorted from the one-line “how it's built” note every read carries, by the words the notes themselves use. A song can
                sit under several moves; <b style={{ color: "var(--ink)" }}>{Math.round((1 - DV.named / DV.songs) * 100)}%</b> of the {fmt(DV.songs)} notes
                name none of these and aren't counted.
                {lean ? <> The sharpest lean: <b style={{ color: "var(--ink)" }}>{lean.a.name}</b> on <b style={{ color: "var(--ink)" }}>{lean.d.d.toLowerCase()}</b> —{" "}
                  {lean.a.n} of {lean.a.of} read songs, {lean.a.lift.toFixed(1)}× the library's rate.</> : null}
              </div>
              <DeviceCensus DV={DV} narrow={narrowFeed} go={go} hasPage={hasPage} />
            </section>
          );
        })()}

        {/* THE READING (2026-09-21) — the feed CLOSES on it (Fuad: "should go to the bottom of the
            page"; it first sat directly after Chapters). Everything above is the evidence — sound,
            years, words, places — and the portrait is the verdict, so it reads last. Deliberately
            its own section rather than rows grafted onto the auto-segmented TASTE_ERAS (those
            RE-CUT on every rebuild; a digest pinned to "era 2" would silently drift spans). The
            four eras are fixed editorial cuts, authored against the fable reads and tracked in
            reading.js; the year spans keep Chapters' 88px mono column so the rhyme still reads
            across the distance. Renders nothing until the lazy script lands. */}
        {reading && reading.portrait && reading.eras && reading.eras.length > 0 && (
          <section className="st-card st-hero st-reading">
            <div className="st-label">The Reading</div>
            <div className="st-big">{reading.portrait.title}</div>
            <div className="st-sub">
              Read across the fable reads — four era digests below, each speaking only for the artists read closely in its years.
            </div>
            <p>{reading.portrait.text}</p>
            <div style={{ display: "grid", gap: 2, marginTop: 16 }}>
              {reading.eras.map((e, i) => {
                const on = !!readingOpen[i];
                return (
                  <div key={i} style={{ minWidth: 0 }}>
                    <button type="button" aria-expanded={on}
                      onClick={() => setReadingOpen(o => ({ ...o, [i]: !o[i] }))}>
                      <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-soft)", paddingTop: 4, whiteSpace: "nowrap" }}>{e.span}</span>
                      {/* no nowrap here — at 360px the title is the one thing that MUST wrap rather
                          than clip, and .st-title-sm's bottom margin is for a standalone heading */}
                      <span className="st-title-sm" style={{ marginBottom: 0, minWidth: 0 }}>{e.title}</span>
                      <i aria-hidden="true">▸</i>
                    </button>
                    {/* ALWAYS MOUNTED so the unravel can ease (Fuad 2026-09-21: "some sort of
                        transition when unraveling a chapter") — .st-rd-body is a 0fr→1fr grid
                        track, the same unfold gv-night uses, because height:auto cannot transition
                        and a mount/unmount has nothing to ease. aria-hidden keeps the closed text
                        out of the accessibility tree; nothing inside is focusable. */}
                    <div className="st-rd-body" data-open={on ? "1" : "0"} aria-hidden={!on}>
                      <div>
                        <p>{e.text}</p>
                        {/* 2026-12-15: the baked margin says what the digest was WRITTEN from; the
                            build's READ_COVERAGE says how much of the era is read today. When the
                            two have drifted three points apart both print, so a digest that the
                            reads have outgrown is visible as exactly that. */}
                        <div className="st-mi" style={{ marginTop: 11, marginBottom: 14 }}>read from {e.coverage}% of this era's plays{(() => {
                          const now = I.READ_COVERAGE && I.READ_COVERAGE[e.span];
                          return now != null && Math.abs(now - e.coverage) >= 3 ? <> when written · {now}% read today</> : null;
                        })()}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      </div>

      <style>{`
        /* The header tracks the FEED's width and centring, not the viewport's (Fuad 2026-08-20:
           the title sat hard left while the content column beneath it was centred, so the page
           read as two different layouts stacked). Every max-width below is mirrored from .st-feed
           at the same breakpoint — if one moves, move both. */
        .st-head { max-width: 820px; margin-left: auto; margin-right: auto; }
        @media (min-width: 1500px) { .st-head { max-width: 900px; } }
        /* ONE COLUMN, BLOCKS STACKED (Fuad 2026-09-14: "instead of having a long list of two
           columns, I'd like to stack one block on top of another to keep things clearer").
           This used to switch to a two-column magazine flow past 1150px (CSS multi-column, cards
           kept whole with break-inside, chapter rules spanning both). Multi-column reads in a
           snake — down the left, back up to the top of the right — so the chapter order the feed
           is built around was only legible if you already knew to read it that way. A single grid
           column keeps the sections in the order they are registered in, which is the point of
           the table of contents beside them.
           Width stays near the reading measure rather than filling the screen; the modest bump at
           1500px keeps a 4K screen from looking empty without stretching the rows inside the
           cards. .st-head mirrors these numbers — if one moves, move both. */
        .st-feed { max-width: 820px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: calc(var(--gap) * .62); }
        @media (min-width: 1500px) { .st-feed { max-width: 900px; } }
        .st-card { background: var(--panel); border: 1px solid var(--rule); border-radius: 8px; padding: 17px 19px; }
        /* THE TOC LANDED SECTIONS UNDER THE HEADER (Fuad 2026-09-14: the breadcrumbs "do not seem to
           target correctly the modules when clicking"). scrollIntoView({block:"start"}) puts the
           section top at the VIEWPORT top, and .r-head is 64px of sticky chrome sitting over it — so
           every jump hid its own label behind the bar. One number at every width since 2026-09-22:
           the 112px narrow override existed only for the sticky top strip the rail used to become
           below 1420px, and a fixed centred rail adds no row of its own. */
        .st-feed > section { scroll-margin-top: 78px; }
        /* the rail targets the chapter RULES now (2026-09-21), and they are dividers, not sections —
           without the same offset every chapter jump parks its rule behind the sticky header. */
        .st-feed > .st-chapter { scroll-margin-top: 78px; }
        /* THE YEAR SWAP. Remounted by its key, so the animation runs on arrival and needs no exit
           state — a year change is a replacement, not a transition between two things on screen at
           once. Short and small: this fires on every arrow press, so anything longer than ~260ms
           makes the arrows feel slow to answer. */
        .st-swap { animation: st-swap-in .26s cubic-bezier(.22,.61,.36,1) both; }
        @keyframes st-swap-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .st-swap { animation: none; } }
        /* the rail is fixed at left:5px below 900px (Fuad 2026-09-22) and the feed is only centred
           while the viewport is wider than its 820px cap — under that the cards would run straight
           under the numerals. A lane, not a margin, so the cap itself is untouched. 34px because
           the widest row is VIII: four JetBrains Mono glyphs at 9px with .08em tracking is ~25px,
           and the chapter rules start at the feed's own left edge — too narrow a lane and the
           rail's numeral lands on the divider's numeral. */
        @media (max-width: 899px) { .st-feed { padding-left: 34px; } }
        .st-hero { padding: 22px 21px; }
        /* SHARED TYPE ROLES (Fuad 2026-09-14: "the text in a lot of the Stories modules varies a bit
           too much font-style-wise ... make sure we have a rather standardized style"). The feed
           carried 31 inline font declarations across nine sizes; these are the three that actually
           REPEAT, lifted out so the same role cannot drift apart in two modules. The rest are
           one-offs and stay inline for now — converting a size that appears once buys nothing and
           risks changing a layout nobody asked me to touch.
             .st-mi  micro mono label   .st-nr  right-aligned count   .st-tx  body value */
        .st-mi { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); }
        .st-mi-soft { color: var(--ink-soft); }
        .st-nr { font-size: 10px; color: var(--ink-faint); text-align: right; }
        .st-tx { font-size: 12.5px; color: var(--ink); }
        /* HOVER TRANSITIONS, EVERYWHERE A ROW REACTS (Fuad 2026-09-14, reported across several
           modules: "The songs you own twice hyperlinks don't have hover transitions, same in The
           ones that ended"). An audit of the feed's hover rules found eight classes that CHANGE on
           hover — background, border or colour — while their base declared no transition, so each
           one snapped. .st-row, .st-obs and .st-ug-cut already had one, which is why some modules
           felt right and others did not. Declared once here rather than edited into eight separate
           grid/flex rules. */
        .st-yir-jump, .st-life-row, .st-gate, .st-incub-row,
        .st-atlas-row, .st-mile, .st-peak {
          transition: background .16s ease, border-color .16s ease, color .16s ease;
        }
        @media (prefers-reduced-motion: reduce) {
          .st-yir-jump, .st-life-row, .st-gate, .st-incub-row,
          .st-atlas-row, .st-mile, .st-peak { transition: none; }
        }
        .st-label { font-family: var(--mono); font-size: 9px; letter-spacing: .13em; text-transform: uppercase;
          color: var(--accent); margin-bottom: 8px; }
        .st-big { font-family: var(--serif); font-size: clamp(19px, 2.2vw, 26px); line-height: 1.16; letter-spacing: -.015em; }
        .st-big em { font-style: italic; }
        .st-big[data-link="true"] { cursor: pointer; }
        /* HOVERS FOR THE LINKS THAT HAD NONE (Fuad 2026-09-14: "a lot of the hyperlinks do not have
           a hover interaction"). Two real gaps, not many: .st-big carried cursor:pointer and nothing
           else — the largest link on every card, silent — and .st-inline-link had no rule at all
           despite being the bold in-sentence link used throughout the prose. Everything else already
           had one. The headline underlines its own <em> rather than recolouring, because that word
           carries an inline artist hue that a colour change would fight. */
        /* FADE, DO NOT WIPE (Fuad 2026-09-14: "the expandable underlines from left to right are too
           distracting, coloring and fading underline on hover would be better and fit how the rest
           of the site behaves"). The wipe was built because text-decoration cannot be animated — but
           text-decoration-COLOR can, so the underline can simply fade up from transparent while the
           text warms to the accent. No travelling edge, and it matches the colour-shift hover the
           rest of the site uses. :first-of-type keeps it on the NAME in headlines that also
           emphasise a play count. */
        .st-big[data-link="true"] em:first-of-type {
          text-decoration: underline; text-decoration-color: transparent;
          text-decoration-thickness: 1px; text-underline-offset: 4px;
          transition: text-decoration-color .2s ease, color .2s ease;
        }
        .st-big[data-link="true"]:hover em:first-of-type { text-decoration-color: currentColor; }
        @media (prefers-reduced-motion: reduce) { .st-big[data-link="true"] em:first-of-type { transition: none; } }
        /* the same treatment for the inline <a> links inside prose, which carried their underline as
           an inline borderBottom and so could never be styled or transitioned from here. */
        .st-alink {
          cursor: pointer; text-decoration: underline; text-decoration-style: dotted;
          text-decoration-color: var(--ink-faint); text-underline-offset: 3px;
          transition: color .18s ease, text-decoration-color .18s ease;
        }
        .st-alink:hover { color: var(--accent); text-decoration-color: var(--accent); }
        @media (prefers-reduced-motion: reduce) { .st-alink { transition: none; } }
        /* Fuad 2026-09-14: "'Creedence Clearwater Revival' and stuff under 'The Ones That Ended'
           do not have translated hover effects yet". The rule here was correct and had been for a
           while — but two of the four call sites (the graves line, where Creedence lives, and
           Signature obsessions) also set color inline, and an inline style beats every selector
           short of !important. The hover fired and repainted nothing. The base colour moves into
           the class where :hover can actually win it, and these links pick up the same fading
           underline as .st-alink so a link in prose reads as one before you touch it. */
        .st-inline-link { color: var(--ink); }
        .st-inline-link[data-link="true"] {
          cursor: pointer; text-decoration: underline; text-decoration-color: transparent;
          text-decoration-thickness: 1px; text-underline-offset: 3px;
          transition: color .18s ease, text-decoration-color .18s ease;
        }
        .st-inline-link[data-link="true"]:hover { color: var(--accent); text-decoration-color: var(--accent); }
        @media (prefers-reduced-motion: reduce) { .st-inline-link[data-link="true"] { transition: none; } }
        /* a catch-all so a NEW clickable is never silent: lowest specificity and declared first, so
           every rule above and below still wins where it is more specific. */
        .st-feed [data-link="true"] { cursor: pointer; }
        /* NO 560px CAP (Fuad 2026-09-14: the text "does not flow all the way to the container which
           is distracting"). A reading measure is right for a column of prose, but these are one- and
           two-line captions sitting under a headline in a 780px card — the cap left a ragged void to
           the right of every one of them, which reads as breakage rather than as rhythm. */
        .st-sub { color: var(--ink-soft); font-size: 13.5px; line-height: 1.5; margin-top: 8px; }
        .st-title-sm { font-family: var(--serif); font-style: italic; font-size: 16.5px; margin-bottom: 11px; }
        .st-list { display: grid; gap: 4px; }
        .st-row { display: flex; gap: 12px; align-items: center; padding: 6px 9px; margin: 0 -9px; border-radius: 6px;
          transition: background .15s; }
        .st-row[data-link="true"] { cursor: pointer; }
        .st-row[data-link="true"]:hover { background: var(--bg-3); }
        .st-row-name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-row-sub { font-size: 12px; color: var(--ink-faint); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-row-right { flex: none; }
        .st-num { font-family: var(--serif); font-size: 18px; font-variant-numeric: tabular-nums; }
        .st-num small { font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase;
          color: var(--ink-faint); margin-left: 5px; }
        .st-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(232px, 1fr)); gap: 9px; }
        /* ONE ROW, NOT A COLUMN WITH A FLOATED CORNER (Fuad 2026-09-14: it "should have artist name
           and plays as well as percentage as part of a rectangular block, rather than this that has
           tons of whitespace, same for albums weeks"). The 56px cover sat as a block with the
           percentage absolutely positioned into the top-right, so the card was as tall as the cover
           plus two stacked lines and carried a dead rectangle beside the artwork. Cover, text and
           percentage now share one baseline-aligned row and the bar spans underneath — the block is
           filled edge to edge and about a third shorter. */
        .st-obs { border: 1px solid var(--rule); border-radius: 6px; padding: 10px 11px; transition: border-color .15s; }
        .st-obs[data-link="true"] { cursor: pointer; }
        .st-obs[data-link="true"]:hover { border-color: var(--rule-2); }
        .st-obs-top { display: flex; align-items: center; gap: 10px; }
        .st-obs-txt { min-width: 0; flex: 1 1 auto; }
        .st-obs-share { flex: none; font-family: var(--serif); font-size: 17px; line-height: 1; }
        .st-obs .st-row-name { margin-top: 0; }
        .st-obs .st-row-name, .st-obs .st-row-sub { white-space: normal; overflow: hidden; text-overflow: clip;
          display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
        .st-obs-top { align-items: flex-start; }
        .st-row-name-alb { font-style: italic; }
        .st-obs-bar { margin-top: 9px; }
        /* BAND CHIPS (Fuad: "do not have a hover effect. Let's keep it subtle"). They were inline
           styles with no class, which is why every earlier hover pass missed them. Subtle means the
           rule warms and the ground lifts a shade — no colour flip, no movement. A chip whose artist
           has no page keeps the flat, uninteractive look it already had. */
        .st-person { font-family: var(--serif); font-style: italic; font-size: 14px; color: var(--ink); min-width: 120px; }
        .st-bandchip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: 999px;
          border: 1px solid var(--rule); font-size: 11.5px; color: var(--ink-soft); cursor: default;
          transition: border-color .16s ease, background .16s ease, color .16s ease; }
        .st-bandchip[data-link="true"] { color: var(--ink); cursor: pointer; }
        .st-bandchip[data-link="true"]:hover { border-color: var(--accent-dim); background: var(--bg-3); }
        .st-bandchip-dot { width: 8px; height: 8px; border-radius: 2px; flex: none; }
        @media (prefers-reduced-motion: reduce) { .st-bandchip { transition: none; } }
        .st-obs-bar { height: 3px; background: var(--bg-3); border-radius: 2px; margin-top: 7px; overflow: hidden; }
        .st-obs-bar i { display: block; height: 100%; border-radius: 2px; }
        .st-ug-cuts { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 7px; margin-top: 12px; }
        .st-ug-cut { display: flex; gap: 11px; align-items: center; padding: 7px 9px; border: 1px solid var(--rule);
          border-radius: 6px; transition: border-color .15s; }
        .st-ug-cut[data-link="true"] { cursor: pointer; }
        .st-ug-cut[data-link="true"]:hover { border-color: var(--accent-dim); }
        /* "and stuff under The Ones That Ended" — the cut cards shifted a 1px border and nothing
           else, which is nearly invisible against a dark ground. The name warms on hover too. */
        .st-ug-cut .st-row-name { transition: color .15s ease; }
        .st-ug-cut[data-link="true"]:hover .st-row-name { color: var(--accent); }
        /* TILES WRAP, THEY DO NOT CUT (rendered audit 2026-12-15). A tile is a third of the feed
           wide and its sub-line was nowrap+ellipsis, so the END of every line was lost — and the
           end is where the fact lives: "480 plays · week of 10 …", "2 seasons · 1…", "stopped
           2017 · back · 5,456 pl…". Twenty sections were clipping. Inside a tile both lines may
           now run to two before they clamp; the grid row takes the tallest tile's height, so a
           wrapped tile never breaks the row. Full-width rows (.st-row) keep the single line. */
        .st-ug-cut { align-items: flex-start; }
        .st-ug-cut .st-row-name, .st-ug-cut .st-row-sub { white-space: normal; overflow: hidden; text-overflow: clip;
          display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; }
        .st-ug-cut .st-row-sub { line-height: 1.34; }
        .st-yir-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
        .st-yir-nav { display: flex; align-items: center; gap: 6px; }
        .st-yir-nav button { width: 28px; height: 28px; border: 1px solid var(--line); background: transparent; color: var(--ink-soft);
          border-radius: 5px; font-size: 16px; line-height: 1; cursor: pointer; transition: .15s; }
        .st-yir-nav button:hover:not(:disabled) { border-color: var(--accent-dim); color: var(--ink); }
        .st-yir-nav button:disabled { opacity: .3; cursor: default; }
        .st-yir-y { font-family: var(--serif); font-style: italic; font-size: 18px; min-width: 64px; text-align: center; white-space: nowrap; }
        /* on a phone a full-width row is as narrow as a desktop tile, so the same wrap law applies
           (rendered audit 2026-12-15: 92 row lines were still losing their ends at 344px) */
        @media (max-width: 700px) {
          .st-feed .st-row-sub { white-space: normal; overflow: hidden; text-overflow: clip;
            display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow-wrap: anywhere; line-height: 1.34; }
        }
        .st-yir-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 14px;
          padding: 11px 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
        .st-yir-n { font-family: var(--serif); font-size: clamp(17px, 1.7vw, 21px); line-height: 1; }
        .st-yir-l { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); letter-spacing: .12em;
          text-transform: uppercase; margin-top: 6px; }
        .st-yir-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 13px; }
        .st-yir-h { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); letter-spacing: .12em;
          text-transform: uppercase; margin-bottom: 10px; }
        /* NO RESTING BOX (Fuad 2026-09-21: "a highlight behind Biggest jump... feels distracting").
           It sat on --bg-3 permanently, and its hover swapped to var(--bg-4, --bg-3) — --bg-4 is
           not defined anywhere, so the hover resolved to the SAME colour: a highlight that never
           moved and a link that never answered. Transparent at rest, the wash arrives ON hover —
           the same grammar as .st-row beside it. */
        .st-yir-jump { margin-top: 11px; padding: 9px 12px; background: transparent; border-radius: 5px; font-size: 13.5px; cursor: default; }
        .st-yir-jump[data-link="true"] { cursor: pointer; }
        .st-yir-jump[data-link="true"]:hover { background: var(--bg-3); }
        .st-geo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 7px; margin-top: 14px; }
        .st-geo-c { display: flex; gap: 11px; align-items: center; padding: 7px 10px; border: 1px solid var(--rule); border-radius: 6px; }
        .st-geo-flag { font-size: 18px; line-height: 1; flex: none; width: 30px; text-align: center; }
        .st-geo-pct { font-family: var(--serif); font-style: italic; font-size: 15.5px; color: var(--accent); margin-left: auto; flex: none; }
        .st-geo-cities { display: flex; gap: 6px; flex-wrap: wrap; }
        .st-flame-pct { font-family: var(--serif); font-style: italic; font-size: 15.5px; flex: none; }
        .st-turn { display: grid; gap: 8px; margin-top: 14px; }
        .st-turn-row { display: grid; grid-template-columns: 160px 1fr 60px; gap: 18px; align-items: center; }
        .st-turn-label { font-family: var(--mono); font-size: 10.5px; color: var(--ink-faint); letter-spacing: .1em; text-transform: uppercase; }
        .st-turn-n { font-family: var(--serif); font-style: italic; font-size: 15px; text-align: right; }
        /* the axis rides the chart's own grid column (2026-12-15) — it used to be a full-width row
           with a 178px left pad, which put the last year under the percent column. The sparks
           stretch to that column too, so line and axis always share one width; minmax(0,1fr)
           lets the column shrink below the svg's 520 intrinsic width instead of overflowing. */
        .st-turn-row { grid-template-columns: 160px minmax(0, 1fr) 60px; }
        .st-turn-row svg { width: 100%; height: auto; }
        .st-turn-axis { display: flex; justify-content: space-between;
          font-family: var(--mono); font-size: 10px; color: var(--ink-faint); letter-spacing: .1em; margin-top: 2px; }
        @media (max-width: 700px) {
          .st-turn-row { grid-template-columns: minmax(0, 1fr); gap: 2px; }
          .st-turn-n { text-align: left; }
          .st-turn-axisrow > div:empty { display: none; }
        }
        /* cross-reference lines (2026-12-15) — one optional line under a row. A reads line is the
           feed's serif italic and may wrap; a note is a mono fact in the accent's dim register. */
        .st-means { font-family: var(--serif); font-style: italic; font-size: 12.5px; line-height: 1.36;
          color: var(--ink-soft); margin-top: 3px; }
        .st-note { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase;
          color: var(--accent-dim); margin-top: 4px; }
        .st-xlink { display: block; margin-top: 3px; font-family: var(--mono); font-size: 9px; letter-spacing: .1em;
          text-transform: uppercase; color: var(--ink-faint); text-decoration: none; transition: color .15s; }
        .st-xlink:hover { color: var(--accent); }
        .st-more { margin-top: 14px; padding: 6px 12px; background: none; border: 1px solid var(--rule); border-radius: 999px;
          color: var(--ink-soft); font-family: var(--mono); font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase;
          cursor: pointer; transition: color .15s, border-color .15s; }
        .st-more:hover { color: var(--accent); border-color: var(--accent-dim); }
        .st-more:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        /* Who rose, who fell (2026-12-15, Fuad: "gets jumpy when toggling"): the canvas was already
           a fixed height, but the sentence above it runs one line for some pairs and two or three
           for others, so the chart rode up and down under the cursor. The sentence now reserves
           its tallest ordinary case; StHold ratchets anything taller so it can only ever grow once. */
        /* ── info-vis pass (2026-12-15) ── */
        .st-tc { margin-top: 14px; }
        .st-tc-legend { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-bottom: 8px; font-family: var(--mono);
          font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); }
        .st-tc-legend i { display: inline-block; width: 14px; height: 2px; border-radius: 1px; margin-right: 7px; vertical-align: 3px; }
        .st-tc-legend b { font-family: var(--serif); font-style: italic; font-weight: 400; font-size: 14px; letter-spacing: 0;
          text-transform: none; color: var(--ink); margin-left: 5px; }
        .st-tc svg { cursor: crosshair; }
        .st-tc-read { margin-top: 6px; min-height: 2.9em; font-size: 12.5px; line-height: 1.45; color: var(--ink-soft); }
        .st-tc-read b { color: var(--ink); }
        .st-tc-read i { font-style: normal; color: var(--ink-faint); }
        .st-chap { display: grid; gap: 14px; margin-top: 10px; }
        .st-chap-row { display: grid; grid-template-columns: 88px minmax(0, 1fr); gap: 14px; align-items: start; }
        .st-chap-yr { display: grid; gap: 3px; padding-top: 3px; font-size: 11px; color: var(--ink-soft); white-space: nowrap; }
        .st-chap-yr small { font-family: var(--mono); font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-faint); }
        .st-chap-bar { display: flex; height: 20px; gap: 2px; margin-bottom: 7px; }
        .st-chap-seg { box-sizing: border-box; border: 1px solid; border-radius: 2px; display: flex; align-items: center;
          padding-left: 6px; overflow: hidden; cursor: pointer; transition: opacity .16s ease, background .16s ease, border-color .16s ease; }
        .st-chap-seg span { font-family: var(--mono); font-size: 9px; letter-spacing: .04em; white-space: nowrap; }
        .st-chap-rest { flex: 1 1 auto; min-width: 0; border: 1px dashed var(--rule); border-radius: 2px; transition: opacity .16s ease; }
        .st-chap-names { display: flex; flex-wrap: wrap; gap: 3px 14px; font-size: 12px; color: var(--ink-soft); }
        .st-chap-names span { cursor: pointer; transition: opacity .16s ease, color .16s ease; white-space: nowrap; }
        .st-chap-names i { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 6px; }
        .st-chap-up { font-weight: 600; }
        .st-peakbars .st-peak { grid-template-columns: 42px minmax(0, 1fr) 58px 52px; align-items: center; padding-top: 3px; padding-bottom: 3px; }
        .st-peak-track { min-width: 0; }
        .st-peak-bar { position: relative; box-sizing: border-box; height: 22px; min-width: 34px; border: 1px solid; border-radius: 3px;
          overflow: hidden; display: flex; align-items: center; transition: filter .15s ease; }
        .st-peak-bar i { position: absolute; left: 0; top: 0; bottom: 0; }
        .st-peak-bar b { position: relative; padding: 0 8px; font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-peakbars .st-peak:hover .st-peak-bar { filter: brightness(1.35); }
        .st-peakbars .st-peak-n { text-align: right; font-size: 16px; line-height: 1; }
        .st-peakbars .st-peak-n small { display: block; font-family: var(--mono); font-size: 8px; letter-spacing: .1em; text-transform: uppercase; color: var(--accent); margin-top: 2px; }
        .st-peakbars .st-peak-d { text-align: right; }
        @media (max-width: 700px) {
          .st-peakbars .st-peak { grid-template-columns: 34px minmax(0, 1fr) 44px; }
          .st-chap-row { grid-template-columns: minmax(0, 1fr); gap: 5px; }
          .st-chap-yr { display: flex; gap: 10px; align-items: baseline; }
        }
        /* a clickable headline says so (the rendered audit found 14 that answered a pointer with a
           hairline of underline): an arrow eases in after the sentence, and any row that carries a
           name warms it on hover whatever container it sits in */
        .st-big[data-link="true"]::after { content: "→"; display: inline-block; margin-left: 8px; font-family: var(--mono); font-style: normal;
          font-size: .62em; color: var(--accent); opacity: 0; transform: translateX(-5px); transition: opacity .16s ease, transform .16s ease; }
        .st-big[data-link="true"]:hover::after { opacity: 1; transform: none; }
        .st-feed [data-link="true"] .st-row-name { transition: color .15s ease; }
        .st-feed [data-link="true"]:hover > .st-row-name, .st-feed [data-link="true"]:hover > div > .st-row-name { color: var(--accent); }
        @media (prefers-reduced-motion: reduce) {
          .st-big[data-link="true"]::after, .st-chap-seg, .st-chap-rest, .st-chap-names span, .st-peak-bar { transition: none; }
        }
        /* ── Origins strip · Year months · artist mixes · theme web (2026-12-15) ── */
        .st-os { margin-top: 14px; }
        .st-os-strip { display: flex; height: 28px; gap: 2px; }
        .st-os-seg { box-sizing: border-box; min-width: 3px; border: 1px solid; border-radius: 2px; display: flex; align-items: center;
          padding-left: 7px; overflow: hidden; cursor: pointer; transition: opacity .16s ease, background .16s ease, border-color .16s ease; }
        .st-os-seg span { font-family: var(--mono); font-size: 9.5px; letter-spacing: .05em; white-space: nowrap; }
        .st-os-rest { flex: 1 1 auto; min-width: 0; border: 1px dashed var(--rule); border-radius: 2px; transition: opacity .16s ease; }
        .st-os-rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 2px 22px; margin-top: 12px; }
        .st-os-row { display: grid; grid-template-columns: 20px 8px minmax(0, 1fr) auto; column-gap: 8px; align-items: baseline;
          padding: 5px 6px; border-radius: 5px; transition: background .15s ease; }
        .st-os-row[data-on="true"] { background: var(--bg-3); }
        .st-os-row i { width: 8px; height: 8px; border-radius: 2px; align-self: center; }
        .st-os-rank { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); }
        .st-os-name { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-os-row b { font-family: var(--serif); font-style: italic; font-weight: 400; font-size: 14.5px; }
        .st-os-row small { grid-column: 3 / -1; font-size: 11.5px; color: var(--ink-faint); }
        .st-os-tail { margin-top: 8px; font-size: 12px; color: var(--ink-faint); }
        .st-ym { margin-top: 16px; }
        .st-ym-bars { display: flex; align-items: flex-end; gap: 5px; }
        .st-ym-col { position: relative; flex: 1 1 0; height: 100%; display: flex; align-items: flex-end; cursor: pointer; }
        .st-ym-bar { box-sizing: border-box; width: 100%; border: 1px solid; border-radius: 3px 3px 0 0;
          transition: height .42s cubic-bezier(.22,.68,.36,1), background .16s ease, border-color .3s ease; }
        .st-ym-ghost { position: absolute; left: -2px; right: -2px; height: 0; border-top: 1px dashed var(--ink-faint); opacity: .75;
          transition: bottom .42s cubic-bezier(.22,.68,.36,1); pointer-events: none; }
        .st-ym-axis { display: flex; gap: 5px; margin-top: 5px; }
        .st-ym-axis span { flex: 1 1 0; text-align: center; font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); transition: color .15s; }
        .st-ym-axis span[data-on="true"] { color: var(--ink); }
        .st-ym-read { margin-top: 8px; min-height: 2.9em; font-size: 12.5px; line-height: 1.45; color: var(--ink-soft); }
        .st-ym-read b { color: var(--ink); font-weight: 600; }
        .st-ym-read i { font-style: normal; color: var(--ink-faint); }
        .st-thp-mix { display: flex; gap: 1px; height: 9px; margin-top: 6px; max-width: 420px; }
        .st-thp-mix i { box-sizing: border-box; min-width: 2px; border: 1px solid; border-radius: 1.5px; transition: opacity .15s ease, background .15s ease; }
        .st-tw { margin-top: 14px; }
        .st-tw-chips { position: relative; display: flex; flex-wrap: nowrap; gap: 6px; overflow-x: auto; padding: 2px 0 8px; scrollbar-width: none;
          -webkit-overflow-scrolling: touch; -webkit-mask-image: linear-gradient(to right, #000 86%, transparent); mask-image: linear-gradient(to right, #000 86%, transparent); }
        .st-tw-chips::-webkit-scrollbar { display: none; }
        .st-tw-chip { flex: none; white-space: nowrap; }
        .st-tw-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; background: none; border: 1px solid var(--rule);
          border-radius: 999px; color: var(--ink-soft); font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em; cursor: pointer; }
        .st-tw-chip i { width: 7px; height: 7px; border-radius: 50%; }
        .st-tw-stack { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 14px; }
        .st-tw-stack-l, .st-tw-stack-h { font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
        .st-tw-stack-h { margin-left: 4px; text-transform: none; letter-spacing: .04em; }
        .st-tw-stack .st-tw-chip b { font-weight: 400; margin-left: 2px; opacity: .7; }
        .st-tw-stack .st-tw-chip:disabled { cursor: default; }
        .st-tw-detail { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 26px; margin-top: 16px; }
        .st-tw-comp { display: grid; grid-template-columns: minmax(0, 150px) minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 4px 6px;
          margin: 0 -6px; border-radius: 5px; cursor: pointer; transition: background .15s ease; }
        .st-tw-comp:hover { background: var(--bg-3); }
        .st-tw-cn { font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-tw-cn i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 7px; }
        .st-tw-track { height: 10px; }
        .st-tw-track div { box-sizing: border-box; height: 100%; min-width: 4px; border: 1px solid; border-radius: 2px; transition: width .35s cubic-bezier(.22,.68,.36,1); }
        .st-tw-num { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); white-space: nowrap; }
        .st-tw-num b { font-family: var(--serif); font-style: italic; font-weight: 400; font-size: 14px; color: var(--ink); margin-right: 5px; }
        .st-tw-key { margin-top: 8px; font-family: var(--mono); font-size: 9px; letter-spacing: .04em; color: var(--ink-faint); line-height: 1.5; }
        @media (max-width: 700px) {
          .st-tw-detail { grid-template-columns: minmax(0, 1fr); gap: 18px; }
          .st-tw-comp { grid-template-columns: minmax(0, 1fr) auto; }
          .st-tw-track { grid-column: 1 / -1; grid-row: 2; }
          .st-ym-bars, .st-ym-axis { gap: 3px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .st-os-seg, .st-os-rest, .st-ym-bar, .st-ym-ghost, .st-thp-mix i, .st-tw-track div { transition: none; }
        }
        /* ── right-edge alignment (2026-12-15) ── every row list runs the full card, so its right-hand
           figures sit on the card's right edge like the rest of the feed; an arc chart with no
           third column gives that column back to its lines */
        .st-arc-2 .st-arc-row { grid-template-columns: 200px minmax(0, 1fr); }
        .st-arc-2 + .st-arc-axis { padding-right: 0; }
        @media (max-width: 760px) { .st-arc-2 .st-arc-row { grid-template-columns: minmax(0, 1fr); } }
        .st-otd-song { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--rule); border-radius: 0; }
        /* ── themes through the years · device census (2026-12-15) ── */
        .st-ty { margin-top: 16px; }
        .st-ty-row { display: grid; grid-template-columns: 196px minmax(0, 1fr) 76px; gap: 12px; align-items: center; padding: 1.5px 0; }
        .st-ty-name { font-size: 12px; color: var(--ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .15s; }
        .st-ty-name i { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 7px; }
        .st-ty-row[data-on="true"] .st-ty-name { color: var(--ink); }
        .st-ty-cells { display: grid; gap: 2px; }
        .st-ty-cells > i { display: block; height: 15px; border-radius: 2px; cursor: crosshair; }
        .st-ty-now { font-family: var(--serif); font-style: italic; font-size: 13.5px; text-align: right; white-space: nowrap; }
        .st-ty-now small { font-family: var(--mono); font-style: normal; font-size: 9px; margin-left: 6px; color: var(--ink-faint); }
        .st-ty-head .st-ty-name, .st-ty-axis .st-ty-now { font-family: var(--mono); font-style: normal; font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-faint); }
        .st-ty-head .st-ty-now { font-family: var(--mono); font-style: normal; font-size: 9.5px; color: var(--ink-faint); }
        .st-ty-head { margin-bottom: 5px; }
        .st-ty-cells > .st-ty-cov { height: 16px; display: flex; align-items: flex-end; cursor: default; background: none; }
        .st-ty-cov b { display: block; width: 100%; border-radius: 1.5px 1.5px 0 0; background: var(--rule-2); }
        .st-ty-axis { margin-top: 3px; }
        .st-ty-axis .st-ty-cells span { text-align: center; font-family: var(--mono); font-size: 9px; color: var(--ink-faint); }
        /* the readout rides the bottom of the viewport while the grid is on screen (sticky inside
           .st-ty), so a hover on the top rows is answered where the reader is looking */
        .st-ty-read { position: sticky; bottom: 10px; z-index: 3; margin-top: 10px; min-height: 2.9em; padding: 8px 12px; box-sizing: border-box;
          font-size: 12.5px; line-height: 1.45; color: var(--ink-soft); background: var(--bg-2); border: 1px solid var(--rule); border-radius: 7px;
          transition: border-color .15s; }
        .st-ty-read[data-live] { border-color: var(--rule-2); box-shadow: 0 8px 26px oklch(0 0 0 / .45); }
        .st-ty-read b { color: var(--ink); }
        .st-ty-read i { font-style: normal; color: var(--ink-faint); }
        .st-ty-cells > i[data-col] { outline: 1px solid var(--rule-2); outline-offset: -1px; }
        .st-ty-axis .st-ty-cells span[data-on] { color: var(--ink); }
        .st-ty-cells > i { cursor: pointer; }
        .st-ty-pin { margin-top: 12px; padding: 14px 16px 15px; border: 1px solid oklch(0.70 0.14 var(--th) / .45); border-radius: 8px; background: oklch(0.70 0.14 var(--th) / .05); }
        .st-ty-pin-h { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
        .st-ty-pin-t { font-family: var(--serif); font-size: 21px; line-height: 1.2; color: var(--ink); }
        .st-ty-pin-t em { font-style: italic; color: oklch(0.86 0.12 var(--th)); }
        .st-ty-pin-s { margin-top: 5px; font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em; line-height: 1.5; color: var(--ink-faint); }
        .st-ty-pin-x { flex: none; background: none; border: 0; padding: 2px 4px; cursor: pointer; color: var(--ink-faint); font-size: 12px; }
        .st-ty-pin-x:hover { color: var(--ink); }
        .st-ty-pin-b { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 24px; margin-top: 14px; align-items: start; }
        .st-ty-bars { display: flex; align-items: flex-end; gap: 3px; height: 96px; }
        .st-ty-bars button { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 4px;
          background: none; border: 0; padding: 0; cursor: pointer; }
        .st-ty-bars i { display: block; width: 100%; box-sizing: border-box; border: 1px solid oklch(0.70 0.14 var(--th) / .7); border-radius: 2px 2px 0 0;
          background: oklch(0.70 0.14 var(--th) / .12); transition: background .15s; }
        .st-ty-bars button:hover i { background: oklch(0.70 0.14 var(--th) / .3); }
        .st-ty-bars button[data-on] i { background: oklch(0.70 0.14 var(--th) / .75); border-color: oklch(0.86 0.12 var(--th)); }
        .st-ty-bars span { height: 10px; font-family: var(--mono); font-size: 8.5px; color: var(--ink-faint); white-space: nowrap; }
        .st-ty-bars button[data-on] span { color: var(--ink); }
        .st-ty-song { padding: 7px 0; border-top: 1px solid var(--rule); cursor: pointer; }
        .st-ty-song:first-child { border-top: 0; padding-top: 0; }
        .st-ty-song-t { font-size: 13px; color: var(--ink-soft); }
        .st-ty-song-t b { color: var(--ink); font-weight: 600; transition: color .15s; }
        .st-ty-song:hover .st-ty-song-t b { color: var(--accent); }
        .st-ty-song-t small { margin-left: 8px; font-family: var(--mono); font-size: 9px; color: var(--ink-faint); white-space: nowrap; }
        .st-ty-song-m { margin-top: 3px; font-family: var(--serif); font-style: italic; font-size: 13.5px; line-height: 1.4; color: var(--ink-soft); }
        @media (max-width: 700px) { .st-ty-pin-b { grid-template-columns: minmax(0, 1fr); gap: 14px; } .st-ty-bars { height: 70px; } .st-ty-pin-t { font-size: 18px; } }
        .st-dv { margin-top: 14px; }
        .st-dv-bars { display: grid; gap: 1px; }
        .st-dv-row { display: grid; grid-template-columns: 210px minmax(0, 1fr) 104px; gap: 12px; align-items: center; padding: 4px 6px; margin: 0 -6px;
          border-radius: 5px; cursor: pointer; transition: background .15s ease; }
        .st-dv-row:hover, .st-dv-row[data-on="true"] { background: var(--bg-3); }
        .st-dv-name { font-size: 13px; color: var(--ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .15s; }
        .st-dv-track { height: 12px; }
        .st-dv-track div { box-sizing: border-box; height: 100%; min-width: 4px; border: 1px solid; border-radius: 2px; transition: background .15s ease, border-color .15s ease; }
        .st-dv-num { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); text-align: right; white-space: nowrap; }
        .st-dv-num b { font-family: var(--serif); font-style: italic; font-weight: 400; font-size: 14px; color: var(--ink); margin-right: 6px; }
        @media (max-width: 700px) {
          .st-ty-row { grid-template-columns: minmax(0, 1fr) 70px; row-gap: 3px; padding: 4px 0; }
          .st-ty-name { grid-column: 1 / -1; }
          .st-ty-cells > i { height: 13px; }
          .st-dv-row { grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; }
          .st-dv-track { grid-column: 1 / -1; grid-row: 2; }
        }
        @media (prefers-reduced-motion: reduce) { .st-dv-track div, .st-dv-row, .st-ty-name { transition: none; } }
        .st-sg-hold { min-height: 96px; }
        @media (max-width: 700px) { .st-sg-hold { min-height: 150px; } }
        .st-life { display: grid; gap: 2px; }
        .st-life-row { display: grid; grid-template-columns: 24px 36px 1fr 110px; gap: 12px; align-items: center;
          padding: 7px 8px; margin: 0 -8px; border-radius: 5px; }
        .st-life-row[data-link="true"] { cursor: pointer; }
        .st-life-row[data-link="true"]:hover { background: var(--bg-3); }
        .st-life-span { display: flex; align-items: center; gap: 6px; }
        .st-life-bar { flex: 1; height: 2px; border-radius: 1px; opacity: .65; }
        @media (max-width: 700px) {
          /* 4 cols on mobile: 4th col is auto so Flameouts %ages still fit. Lifetime's span moves to row 2. */
          .st-life-row { grid-template-columns: 20px 32px 1fr auto; gap: 9px; padding: 6px 6px; }
          .st-life-span { grid-column: 1 / -1; padding-left: 60px; }
          .st-flame-pct { font-size: 15px; }
          .st-row-name { font-size: 13.5px; }
          .st-row-sub { font-size: 11.5px; }
        }
        .st-gates { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 2px 18px; margin-top: 10px; }
        .st-gate { display: grid; grid-template-columns: 96px 1fr auto; gap: 12px; align-items: center; min-width: 0;
          padding: 10px 12px; margin: 0 -12px; border-radius: 5px; }
        .st-gate[data-link="true"] { cursor: pointer; }
        .st-gate[data-link="true"]:hover { background: var(--bg-3); }
        .st-gate-stamp { display: flex; align-items: center; gap: 8px; }
        .st-gate-flag { font-size: 20px; line-height: 1; }
        .st-gate-date { font-family: var(--mono); font-size: 10.5px; color: var(--ink-faint); letter-spacing: .08em; text-transform: uppercase; }
        .st-gate-country { font-family: var(--serif); font-style: italic; font-size: 16px; }
        .st-gate-n { font-family: var(--serif); font-size: 15px; flex: none; }
        @media (max-width: 700px) {
          .st-gate { grid-template-columns: auto 1fr auto; gap: 10px; }
          .st-gate-stamp { flex-direction: column; align-items: flex-start; gap: 2px; }
        }
        .st-incub { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 22px; }
        .st-incub-row { display: grid; grid-template-columns: 32px 1fr auto; gap: 10px; align-items: center;
          padding: 7px 8px; margin: 0 -8px; border-radius: 5px; }
        .st-incub-row[data-link="true"] { cursor: pointer; }
        .st-incub-row[data-link="true"]:hover { background: var(--bg-3); }
        .st-incub-main { min-width: 0; }
        .st-incub-bar { height: 3px; background: var(--bg-3); border-radius: 2px; margin: 4px 0 3px; overflow: hidden; }
        .st-incub-bar i { display: block; height: 100%; border-radius: 2px; transition: width .8s; }
        .st-incub-n { font-family: var(--serif); font-style: italic; font-size: 15px; color: var(--accent);
          white-space: nowrap; flex: none; }
        @media (max-width: 700px) { .st-incub { grid-template-columns: 1fr; gap: 18px; } }
        .st-arc { display: grid; gap: 14px; margin-top: 22px; }
        .st-arc-row { display: grid; grid-template-columns: 200px minmax(0, 1fr) 110px; gap: 18px; align-items: center; }
        .st-arc-row svg { width: 100%; height: auto; }
        .st-arc-head { display: flex; gap: 9px; align-items: baseline; min-width: 0; }
        .st-arc-flag { font-size: 18px; line-height: 1; flex: none; }
        .st-arc-name { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-arc-now { font-family: var(--serif); font-style: italic; font-size: 17px; margin-left: auto; }
        .st-arc-peak { font-family: var(--mono); font-size: 10.5px; color: var(--ink-faint); text-align: right; }
        .st-arc-axis { display: flex; justify-content: space-between; margin: 8px 0 0; padding-left: 218px; padding-right: 128px;
          font-family: var(--mono); font-size: 10px; color: var(--ink-faint); letter-spacing: .1em; }
        @media (max-width: 760px) {
          .st-arc-row { grid-template-columns: minmax(0, 1fr); gap: 4px; }
          .st-arc-peak { text-align: left; }
          .st-arc-axis { padding-left: 0; padding-right: 0; }
        }
        .st-atlas { display: grid; gap: 4px; }
        .st-atlas-row { display: grid; grid-template-columns: minmax(140px, 1fr) 2fr auto; gap: 16px;
          align-items: baseline; padding: 9px 10px; margin: 0 -10px; border-radius: 5px; font-size: 13px; }
        .st-atlas-row:hover { background: var(--bg-3); }
        .st-atlas-style { font-family: var(--serif); font-style: italic; font-size: 17px; }
        .st-atlas-via { font-size: 12.5px; color: var(--ink-soft); }
        .st-atlas-n { font-family: var(--mono); font-size: 11px; color: var(--ink-faint); }
        .st-atlas-n small { font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase; opacity: .7; }
        @media (max-width: 700px) {
          .st-atlas-row { grid-template-columns: 1fr auto; gap: 6px 12px; }
          .st-atlas-via { grid-column: 1 / -1; font-size: 12px; }
        }
        @media (max-width: 700px) {
          .st-yir-stats { grid-template-columns: repeat(2, 1fr); gap: 14px 18px; }
          .st-yir-grid { grid-template-columns: 1fr; gap: 18px; }
        }
        .st-miles { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 4px 16px; }
        .st-mile { display: flex; gap: 13px; align-items: center; padding: 6px 8px; margin: 0 -8px; border-radius: 6px; }
        .st-mile[data-link="true"] { cursor: pointer; }
        .st-mile[data-link="true"]:hover { background: var(--bg-3); }
        .st-mile-n { font-family: var(--serif); font-style: italic; font-size: 19px; width: 52px; flex: none;
          color: var(--accent); }
        .st-peaks { display: grid; gap: 2px; }
        .st-peak { display: grid; grid-template-columns: 48px 52px 1fr auto; gap: 12px; align-items: baseline;
          padding: 7px 10px; margin: 0 -10px; border-radius: 5px; font-size: 13px; }
        .st-peak[data-link="true"] { cursor: pointer; }
        .st-peak[data-link="true"]:hover { background: var(--bg-3); }
        .st-peak-y { font-family: var(--mono); font-size: 11px; color: var(--ink-faint); }
        .st-peak-n { font-family: var(--serif); font-size: 18px; }
        .st-peak-a { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .st-peak-d { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); }
        @media (max-width: 700px) {
          .st-card { padding: 14px 13px; }
          .st-hero { padding: 24px 20px; }
          .st-grid { grid-template-columns: 1fr 1fr; }
          .st-peak { grid-template-columns: 42px 44px 1fr; }
          .st-peak-d { display: none; }
        }

        /* ── TOC + chapters (Stories overhaul v1) ── */
        /* ONE SHAPE, FIXED AND CENTRED (Fuad 2026-09-22: "since the legend collapse to chapters, now
           these should sit at the middle and not move with scrolling"). What is gone: the sticky
           top strip this rail used to be below 1420px (stuck to the top, scrolling sideways, its
           own row of chrome — which is why the feed carried a second scroll-margin number), and
           the scroll-weighted hover slide above it, which rode a custom property set from JS. Ten
           rows are ~240px at most, so a centred column never spills off a viewport and neither
           mechanism has anything left to solve. Below sits the face split at 900px — dots with
           hover labels above it, numerals only under it — and nothing in either moves with scroll.
           The underbar (::after) went with the strip: it was the horizontal bar's active marker. */
        .st-toc { position: fixed; left: 16px; top: 50%; transform: translateY(-50%); z-index: 40;
          display: flex; flex-direction: column; gap: 0; overflow: visible;
          width: auto; max-height: none; margin: 0; padding: 0; background: none; }
        /* plain text rows — no pills/ellipsoids (Fuad 2026-07-05); active = accent */
        .st-toc button { position: relative; flex: none; display: flex; align-items: center; gap: 11px;
          min-height: 24px; padding: 6px 0; border: none; border-radius: 0; background: none;
          color: var(--ink-faint); font-family: var(--mono); font-size: 9.5px; letter-spacing: .1em;
          text-transform: uppercase; cursor: pointer; white-space: nowrap; text-align: left;
          transition: color .15s; }
        .st-toc button:hover { color: var(--ink); }
        .st-toc button[data-on="true"] { color: var(--accent); }
        /* the label chip is CLOSED here rather than inside the dot-face query: a viewport can land
           between two integer breakpoints (Windows display scaling reports fractional CSS px), and
           an unreserved label opens permanently in that sliver instead of merely losing its dot. */
        .st-toc-lbl { max-width: 0; overflow: hidden; opacity: 0; border-radius: 5px;
          transition: max-width .3s ease, opacity .2s ease, padding .3s ease; }
        /* the roman numeral inside a rail row (2026-09-21) — the same mono-accent glyph the chapter
           rule itself carries, so the row and the divider it points at read as one label. No size or
           spacing of its own: it inherits the crumb's face and is separated by a word space. */
        .st-toc-num { color: var(--accent-dim); font-weight: 400; margin-right: 4px; }
        .st-toc button[data-on="true"] .st-toc-num { color: var(--accent); }
        .st-chapter { display: flex; align-items: baseline; gap: 10px; margin: 14px 2px 0;
          font-family: var(--serif); font-style: italic; font-size: 18px; color: var(--ink); }
        .st-chapter span { font-family: var(--mono); font-style: normal; font-size: 9.5px;
          letter-spacing: .13em; color: var(--accent); }
        .st-chapter::after { content: ""; flex: 1; height: 1px; background: var(--rule); align-self: center; }

        /* ── The Reading (2026-09-21) ── the feed's only long-form prose, and the one type role it
           did not already have: .st-sub is a caption face (13.5/1.5) that goes soupy past ~150
           words, .st-tx is a table value. So ONE scoped class — a step up from .st-sub in size and
           leading, with a hard 64ch measure, because the card runs 780–900px on desktop and an
           uncapped paragraph there is a 100-character line. Everything else in the module rides
           roles that already exist (.st-big, .st-sub, .st-title-sm, .st-mi, .r-mono) plus inline
           grid, exactly as the Chapters card above does; the rules below are element selectors
           under that one class rather than five more names in the .st-* space. */
        .st-reading p { max-width: 64ch; margin: 13px 0 0; color: var(--ink); font-size: 14.5px; line-height: 1.66; }
        /* era rows: a real <button>, so keyboard, Enter/Space and aria-expanded come for free, then
           reset until it looks like the Chapters rows it rhymes with — same 88px mono column, and
           the negative margin lets the hover wash bleed out to the card's padding edge the way
           .st-row's already does. minmax(0,1fr) on the title track is the 360px fix: a grid item's
           min-width is auto, so without it a long era title pushes the row past the viewport. */
        .st-reading button { display: grid; grid-template-columns: 88px minmax(0, 1fr) auto; gap: 14px;
          align-items: start; width: calc(100% + 18px); margin: 0 -9px; padding: 9px; border: 0;
          border-radius: 6px; background: transparent; color: var(--ink); font: inherit; text-align: left;
          cursor: pointer; transition: background .16s ease; }
        .st-reading button:hover { background: var(--bg-3); }
        .st-reading button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
        /* a caret, not a plus: ▸/▾ is already this file's expander glyph (the genre cascade uses it),
           and ONE rotating triangle can be eased where swapping two characters cannot. */
        .st-reading i { font-style: normal; font-size: 12px; line-height: 1; color: var(--ink-soft);
          padding-top: 5px; transition: transform .18s ease, color .18s ease; }
        .st-reading button[aria-expanded="true"] i { transform: rotate(90deg); color: var(--accent); }
        /* the open body indents to the title column so an era reads as one block rather than as a
           second row — but only where there is room for it; at phone widths the indent is the
           measure. The body is a 0fr-to-1fr grid track (2026-09-21, Fuad: a transition for the
           unravel): height:auto cannot transition, a fraction track can, and the inner div's
           overflow:hidden clips the text while the track grows. Vertical space rides the text's
           own margins, NOT padding on the clipped div — vertical padding there pokes out of a
           0fr track as a visible sliver. NO BACKTICKS in these comments, ever: this whole style
           block is one template literal and a nested backtick closes it early (see the views1
           "stat is not defined" crash, same day). */
        .st-rd-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .34s ease; }
        .st-rd-body[data-open="1"] { grid-template-rows: 1fr; }
        /* NO INDENT (Fuad 2026-09-21: "keep the same tabulation for all text and let it go from
           left to right instead of mid-way") — the 102px title-column indent made a digest start
           mid-card while the portrait above ran from the left edge; all prose now shares one left
           margin and only the row HEADERS keep the two-column rhyme. */
        .st-rd-body > div { overflow: hidden; min-height: 0; }
        @media (prefers-reduced-motion: reduce) {
          .st-reading button, .st-reading i, .st-rd-body { transition: none; }
        }

        /* THE DOT FACE — the rail's wide shape: dots at rest so it never sits over content, labels
           revealed on hover only. The breakpoint came down 1420 → 900 (Fuad 2026-09-22) with the
           horizontal strip it used to fall back to. 1420 was set when the labels were a bare hover
           overlay and Windows-scaled laptops (a P16 at 200% is ~1280 CSS px) rendered them
           illegibly; they have been solid-surface chips with a real border since, and the geometry
           is what decides now — the feed is 820px capped, so from 900px up there is a ~40px gutter
           beside it for a column of 8px dots. Under that, see the numerals face below. */
        @media (min-width: 900px) {
          .st-toc button::before { content: ""; position: absolute; left: 3.25px; top: -50%; height: 100%;
            width: 1.5px; background: var(--rule); z-index: 0; }
          .st-toc button:first-child::before { display: none; }
          .st-toc button[data-reached="true"]::before { background: var(--accent-dim); }
          .st-node { position: relative; z-index: 1; width: 8px; height: 8px; flex: none; border-radius: 50%;
            border: 1.5px solid var(--rule-2); background: #0b0a0f;
            transition: transform .2s, background .2s, border-color .2s, box-shadow .2s; }
          .st-toc button[data-reached="true"] .st-node { border-color: var(--accent-dim); }
          .st-toc button[data-on="true"] .st-node { background: var(--accent); border-color: var(--accent);
            transform: scale(1.25); box-shadow: 0 0 0 4px var(--accent-bg); }
          /* label chip: closed in the base rules, revealed only while the rail is hovered, then it
             floats over content readably. SOLID surface + real border (no rgba/backdrop tricks) so
             Dark Reader doesn't render it as a boxy table, and text stays legible at any zoom. */
          .st-toc:hover .st-toc-lbl { max-width: 260px; opacity: 1; padding: 4px 10px;
            background: var(--panel); border: 1px solid var(--rule-2); font-size: 10px; }
          .st-toc button[data-on="true"] .st-toc-lbl { color: var(--accent); }
          .st-toc-min { display: none; }
        }
        /* THE NUMERALS FACE — under 900px there is no gutter, so the rail gives up the dots, the
           connectors (dot geometry, nothing to join without them) and the hover labels, which a
           touch screen cannot reveal anyway, and keeps the one glyph that names a chapter: its
           roman numeral, a middot for the hero row above chapter I. It reads as position — where
           you are in a book of nine — rather than as a label, and it fits the 34px lane the feed
           opens above. Freshness survives as a tightened dot after the numeral (the 6px trailing
           margin it carries in the label chip would spend a quarter of the lane); the tooltip
           still names the modules for anything with a pointer. Rows stay 22px tall so a thumb has
           something to hit. */
        @media (max-width: 899px) {
          .st-toc { left: 5px; }
          .st-toc button { gap: 0; min-height: 22px; padding: 4px 0; }
          .st-node, .st-toc-lbl { display: none; }
          .st-toc-min { font-family: var(--mono); font-size: 9px; letter-spacing: .08em; color: var(--ink-faint); }
          .st-toc button[data-reached="true"] .st-toc-min { color: var(--accent-dim); }
          .st-toc button[data-on="true"] .st-toc-min { color: var(--accent); }
        }
        /* the narrow squeeze (Fuad 2026-12-15, Fold 5 cover screen ~344px): the 34px lane shows in
           full while the rail fires — on mount and on a rail tap, ~1.8s — then the view root gets
           data-squeeze and the lane halves. Only the lane widths ease; nothing else moves, and the
           block is gated to ≤480px so regular phones in the 481-899px face keep the full lane. */
        @media (max-width: 480px) {
          .st-feed { transition: padding-left .3s ease; }
          .st-toc { transition: left .3s ease; }
          .r-view[data-squeeze="1"] .st-feed { padding-left: 17px; }
          .r-view[data-squeeze="1"] .st-toc { left: 2px; }
          @media (prefers-reduced-motion: reduce) {
            .st-feed, .st-toc { transition: none; }
          }
        }

        /* ── mobile pass ── */
        /* the feed is capped + centred, but several rows are grids whose 1fr/2fr tracks carry an
           implicit auto min — a long name/tag can then push the track (and the card) past a ~344px
           screen. Pin every story grid + its cells to a 0 min so content ellipsises instead of
           overflowing, and hard-cap the feed to the viewport (Fuad 2026-07-16). The feed
           cap is scoped to mobile only now — desktop widths use the tiered max-widths above
           (Fuad 2026-07-17). */
        .st-feed > section { max-width: 100%; min-width: 0; overflow-wrap: anywhere; }
        @media (max-width: 700px) { .st-feed { max-width: 100%; } }
        .st-list, .st-life, .st-atlas, .st-peaks, .st-gates, .st-turn, .st-arc,
        .st-incub, .st-grid, .st-ug-cuts, .st-geo-grid { min-width: 0; }
        .st-life-row, .st-atlas-row, .st-peak, .st-gate, .st-turn-row, .st-arc-row,
        .st-incub-row, .st-life-row > *, .st-atlas-row > *, .st-peak > *, .st-gate > * { min-width: 0; }
        /* measured at 360px (probe 2026-09-17): these grid items grew to their nowrap content
           (.st-ug-cut 473px, .st-row 435px, .st-obs 398px) and clipped at the viewport edge.
           A grid item's min-width is AUTO unless pinned — the inner ellipsis rules can only
           work once the item itself is allowed to shrink. */
        .st-row, .st-ug-cut, .st-obs, .st-obs-top, .st-obs-txt, .st-mile { min-width: 0; }
        @media (max-width: 700px) {
          .st-yir-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .st-ug-cuts { grid-template-columns: 1fr 1fr; gap: 6px; }
          .st-ug-cut { padding: 8px; }
          .st-big { font-size: 19px; line-height: 1.45; }
          .st-chapter { font-size: 20px; margin-top: 18px; }
          .st-row-right { font-size: 12px; }
        }
        @media (max-width: 420px) {
          .st-ug-cuts { grid-template-columns: 1fr; }
          .st-grid { grid-template-columns: 1fr; }
        }

        /* ── slope graph ── */
        .st-sg-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
        .st-sg-wrap { margin-top: 18px; overflow-x: auto; -webkit-overflow-scrolling: touch; }
        @media (max-width: 700px) {
          /* on narrow screens allow horizontal scroll so nothing overflows */
          .st-sg-wrap svg { min-width: 0; }
        }

        /* ── THREE LAB MODULES, RESTYLED (2026-09-21) ────────────────────────────────────────
           The comfort zone / Lyrical diet / Who brought you here arrived from rotation-lab.jsx,
           where every colour and face was a LAB_* constant on a private palette. Nothing of that
           survives below: the strips ramp on the accent via --acc-h so they follow the tweak
           panel, prose is the feed's serif, micro-labels are .st-mi's mono, and the rows reuse
           .st-row / .st-bandchip / .st-yir-h rather than minting parallel names.
           NO BACKTICKS ANYWHERE IN HERE, comments included — this whole style block is one
           template literal, a nested backtick closes it early, and the residue parses as live JS
           that only fails at runtime (the views1 "stat is not defined" crash, 2026-09-21). */

        /* the feed's only two text inputs — the comfort-zone scorer and the genealogy tracer.
           Quiet until focused; mono, because what you type is matched against data, not read. */
        .st-in { background: var(--bg-3); border: 1px solid var(--rule); color: var(--ink);
          border-radius: 6px; padding: 8px 11px; font-family: var(--mono); font-size: 11px;
          width: min(340px, 100%); outline: none; transition: border-color .16s ease; }
        .st-in::placeholder { color: var(--ink-faint); }
        .st-in:focus { border-color: var(--accent-dim); }
        @media (prefers-reduced-motion: reduce) { .st-in { transition: none; } }

        /* ── the comfort zone ── label · strip · range, the prototype's anatomy kept whole. The
           strip is a stack of absolutely positioned layers inside one clipped box: density ramp,
           middle-50% bracket, median tick, and the picked artist's dot on top. */
        .st-cz { display: grid; gap: 9px; margin-top: 18px; }
        .st-cz-row { display: grid; grid-template-columns: 96px minmax(0, 1fr) 56px; gap: 12px; align-items: center; }
        .st-cz-lbl { font-family: var(--mono); font-size: 10px; letter-spacing: .06em; color: var(--ink-soft); text-align: right; }
        .st-cz-strip { position: relative; height: 22px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
        .st-cz-dens { position: absolute; inset: 0; }
        .st-cz-band { position: absolute; top: 0; bottom: 0; border: 1px solid var(--ink); border-radius: 3px; opacity: .5; }
        .st-cz-med { position: absolute; top: 2px; bottom: 2px; width: 2px; background: var(--ink); opacity: .85; }
        /* in-band reads as a filled accent dot, out-of-band as a dark disc with a bright ring —
           the site has no semantic pass/fail colour, and inventing a green here would be the only
           green on the page. */
        .st-cz-dot { position: absolute; top: 5px; width: 11px; height: 11px; border-radius: 50%;
          background: var(--accent); border: 1.5px solid var(--bg); }
        .st-cz-dot[data-in="false"] { background: var(--bg-2); border-color: var(--ink); }
        .st-cz-n { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); font-variant-numeric: tabular-nums; }
        .st-cz-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 20px; }
        /* .st-row-sub is nowrap-with-ellipsis by design, so the outlier's four missed axes get
           their own wrapping line under the row instead of being clipped to the first one. */
        .st-cz-miss { margin-top: 5px; line-height: 1.75; }
        @media (max-width: 700px) {
          .st-cz-row { grid-template-columns: 72px minmax(0, 1fr) 46px; gap: 8px; }
          .st-cz-lbl { font-size: 9px; }
          .st-cz-n { font-size: 9px; }
          .st-cz-pair { grid-template-columns: 1fr; gap: 16px; }
        }

        /* ── lyrical diet ── seventeen stacked year bars that must survive a 360px screen.
           Measured, not guessed: at 360 the gutter is 2 x 16px and the card 2 x 13px, so the row
           has 302px; seventeen bars at a 3px gap are 14.9px each and the two-digit year beneath
           (8px mono, about 9.6px wide) clears it. Gaps tighten to 2px under 420px. flex:1 1 0 with
           an explicit min-width:0 — a flex item's automatic minimum is its content, which is what
           pushed earlier story rows past the viewport edge. */
        .st-diet { display: flex; gap: 3px; margin-top: 18px; }
        .st-diet-col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; }
        /* OUTLINED, NOT FILLED (Fuad 2026-09-21: "the bars to not contain fill color, only
           strokes, a la style on overview"). Every segment is a 1px stroke in its theme's hue over
           a ~10% wash of the same colour — the register the Overview strips keep — and the stack
           still reads as a stack because those strokes double up at every boundary. The ACTIVE
           theme (pinned by a chip, or previewed by hovering any of its bands) fills to 18% and
           brightens its stroke; every other theme drops to a whisper. All three skins are inline,
           because the hue is the theme's and comes from ST_DIET_HUES at the top of this file.
           box-sizing:border-box so the stroke rides INSIDE the height the share bought and the
           stack still sums to H. min-height:2px because a border-box shorter than its own two
           borders gets snapped up to them anyway — the JS clamps to the same 2, so the layout and
           the arithmetic agree instead of drifting a pixel per thin theme.
           flex:none on both — a column flex item shrinks by default, and these carry explicit
           pixel heights that must not be negotiated away if a stack ever rounds past the box. */
        .st-diet-seg { flex: none; box-sizing: border-box; min-height: 2px; border: 1px solid transparent;
          border-radius: 1.5px; background: transparent; transition: background .2s ease, border-color .2s ease; }
        .st-diet-yr { flex: none; font-family: var(--mono); font-size: 8px; color: var(--ink-faint); text-align: center; margin-top: 5px; }
        .st-diet-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 15px; }
        /* chip grammar borrowed from .se-modes in the search overlay — outline at rest, filled
           when on. The hue is inline (the theme's own, from ST_DIET_HUES), the geometry is here;
           the chips stay SHARE-RANKED while the bars run in hue order, because this row is a
           legend and a menu, and a reader looks up the big themes here, not the red ones. */
        .st-diet-chip { font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em; padding: 5px 11px;
          border-radius: 999px; border: 1px solid var(--rule); background: transparent; color: var(--ink-soft);
          cursor: pointer; transition: color .14s ease, border-color .14s ease, background .14s ease; }
        .st-diet-chip:hover { color: var(--ink); }
        /* data-hot = the hover preview (2026-09-21), set from EITHER a chip or a band in the
           chart, so hovering a stripe in the bars also names itself down here. Only a ring and a
           brighter word: the filled state below stays the exclusive mark of a PINNED theme. */
        .st-diet-chip[data-hot="true"] { color: var(--ink); }
        .st-diet-chip[data-on="true"] { color: var(--bg); font-weight: 600; }
        .st-diet-more { border-style: dashed; border-color: var(--rule-2); color: var(--ink-faint); }
        .st-diet-pick { margin-top: 15px; border-top: 1px solid var(--rule); padding-top: 13px; }
        @media (prefers-reduced-motion: reduce) { .st-diet-seg, .st-diet-chip { transition: none; } }
        @media (max-width: 420px) { .st-diet { gap: 2px; } }

        /* ── who feeds which theme ── the artist profiles, merged in from chapter III's "Lyric
           themes" card on 2026-09-21. Fourteen rows, and .st-row already owns the cover, the
           name, the hover wash and the pointer, so the only new geometry is the pair of theme
           lines under the name and the two-column grid they sit in.
           minmax(min(320px, 100%), 1fr) is measured against the card's ~750px interior: two
           columns, and one the moment the card is narrower than about 674px — no media query
           needed, auto-fill does it. The min() is not decoration: a bare minmax(320px, 1fr) track
           REFUSES to shrink under its floor, so at 360px the 313px card grew a 320px track, and
           the rows (which bleed 9px each side for their hover wash) crossed the viewport edge by
           six. Measured at w=360 before and after.
           The play count goes away under 560px rather than the theme name: measured at 360, the
           longest label ("addiction & self-destruction 14%") was the only thing being ellipsised,
           and the count is a reading aid for an order the list already carries top to bottom.
           The rows do NOT carry their own colour beyond a 6px dot in the theme's hue: fourteen
           rows fully tinted would out-shout the chart they are a legend for. */
        /* the column gutter is wide on purpose: each row ends in a right-aligned play count, and
           at a narrow gap that number sits against the next column's cover and reads as if it
           belonged to the artist on its right. */
        .st-thp { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr)); gap: 0 34px; }
        .st-thp-th { display: grid; gap: 2px; margin-top: 4px; }
        .st-thp-one { font-family: var(--mono); font-size: 9px; letter-spacing: .03em; color: var(--ink-faint);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .16s ease; }
        .st-thp-one i { display: inline-block; width: 6px; height: 6px; border-radius: 50%;
          margin-right: 5px; vertical-align: middle; }
        .st-thp-one b { color: var(--ink-soft); font-weight: 600; margin-left: 3px; }
        /* lit while that theme is the one pinned or hovered in the chart above — the profile rows
           answer the stack rather than repeating it. */
        .st-thp-one[data-on="true"], .st-thp-one[data-on="true"] b { color: var(--ink); }
        .st-diet-who { margin-top: 22px; border-top: 1px solid var(--rule); padding-top: 14px; }
        @media (prefers-reduced-motion: reduce) { .st-thp-one { transition: none; } }
        @media (max-width: 560px) { .st-thp .st-row-right { display: none; } }

        /* ── who brought you here ── the chain wraps rather than scrolls: a seven-name line runs
           to four rows at 360px, which reads fine, where a horizontal scroller inside a vertical
           feed does not. Dates ride each name in mono, as in the prototype. */
        .st-gen-chain { font-family: var(--serif); font-size: 15px; line-height: 2.05; margin-top: 4px; color: var(--ink-soft); }
        .st-gen-node { color: var(--ink); }
        .st-gen-node[data-link="true"] { cursor: pointer; text-decoration: underline;
          text-decoration-color: transparent; text-decoration-thickness: 1px; text-underline-offset: 4px;
          transition: color .18s ease, text-decoration-color .18s ease; }
        .st-gen-node[data-link="true"]:hover { color: var(--accent); text-decoration-color: var(--accent); }
        .st-gen-node i { font-family: var(--mono); font-style: normal; font-size: 9px; color: var(--ink-faint); margin-left: 5px; }
        .st-gen-arrow { color: var(--ink-faint); margin: 0 7px; }
        .st-gen-kids { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
        .st-gen-kidn { font-family: var(--mono); font-style: normal; font-size: 9px; color: var(--ink-faint); margin-left: 6px; }
        @media (prefers-reduced-motion: reduce) { .st-gen-node[data-link="true"] { transition: none; } }
          .st-sg-wrap svg { min-width: 0; }
        }
      `}</style>
    </div>
  );
}

// ════════════════════════ GIGS ════════════════════════
// Attended concerts (setlist.fm → ROTATION.GIGS), joined to the listening data.
// ── "On tour now": cross-filtered explorer (Fuad 2026-07-06) ────────────────────────────
// Three filters over the weekly Ticketmaster pull, all composing: a GENRE CASCADE (families
// as a proportional bar; picking one unfolds its subgenres beneath), an equirectangular
// event MAP (dots = cities, sized by event count; hovering an artist row traces their tour
// path), and a D/W/M CALENDAR strip. Each vis shows the distribution within the OTHER two
// filters; the artist list underneath honours all three.

// Genre filter as legible PILLS (was a cramped proportional bar). Each artist carries a resolved
// gkey: a real library family ("f"+i, expandable to subgenres) or — when we can't place them from
// our own tags — a Ticketmaster-classification pseudo-genre ("t:Metal"), so "unplaced" shrinks to
// only the truly untagged. Picking a real family unfolds its subgenres beneath.
function GenreCascade({ R, arts, gkey, sub, setGkey, setSub }) {
  const gens = React.useMemo(() => {
    const m = new Map();
    for (const a of arts) {
      if (!m.has(a.gkey)) m.set(a.gkey, { key: a.gkey, name: a.gname, hue: a.ghue, real: a.famI >= 0, n: 0 });
      m.get(a.gkey).n++;
    }
    return [...m.values()].sort((x, y) => (x.key === "?") - (y.key === "?") || y.n - x.n);
  }, [arts]);
  const subs = React.useMemo(() => {
    if (!gkey || gkey[0] !== "f") return [];
    const fi = +gkey.slice(1);
    const m = new Map();
    for (const a of arts) {
      if (a.famI !== fi || a.prim < 0) continue;
      const s = R.SUBS[a.prim];
      if (!m.has(a.prim)) m.set(a.prim, { i: a.prim, name: s ? s.name : "?", hue: s ? s.hue : null, n: 0 });
      m.get(a.prim).n++;
    }
    return [...m.values()].sort((x, y) => y.n - x.n);
  }, [arts, gkey]);
  const Pill = ({ name, hue, n, on, dim, pick, small }) => (
    <button className="gv-gpill" data-on={on} data-dim={dim} data-sm={small} onClick={pick} style={{ "--gh": hue != null ? hue : 265 }}>
      <span className="gv-gpill-dot" />{name}<span className="gv-gpill-n">{n}</span>
    </button>
  );
  // collapsible so the pill wall doesn't shove the results down — starts open on desktop, folded
  // on phones where it's the longest thing between the map and the list (Fuad 2026-07-18). An
  // active pick is kept visible by force-opening.
  const [open, setOpen] = React.useState(() => {
    try { return !window.matchMedia("(max-width: 760px)").matches; } catch (e) { return true; }
  });
  const shown = open || gkey != null;
  if (!gens.length) return null;
  return (
    <div className="gv-casc">
      <button className="gv-casc-cap" data-open={shown} onClick={() => setOpen(o => !o)} aria-expanded={shown}>
        <span className="gv-casc-caret">{shown ? "▾" : "▸"}</span>
        Genre — {gens.length} in this slice{shown && gkey && gkey[0] === "f" ? " · pick unfolds subgenres" : gkey ? " · 1 active" : ""}
      </button>
      {shown && <>
      <div className="gv-gpills">
        {gens.map(g => <Pill key={g.key} name={g.name} hue={g.hue} n={g.n} on={gkey === g.key} dim={gkey != null && gkey !== g.key}
          pick={() => { setSub(null); setGkey(gkey === g.key ? null : g.key); }} />)}
      </div>
      {/* UNFOLDS RATHER THAN APPEARS (Fuad 2026-09-14: picking a genre "shows subgenres to filter
          through which is nice but when it does so, there is no transition"). Same idiom as the
          festival nights: the wrapper stays mounted and animates grid-template-rows 0fr -> 1fr, so
          it opens to whatever height the pills actually need — the row wraps to two lines for a
          wide family and one for a narrow one, and neither has to be measured or guessed. */}
      <div className="gv-subwrap" data-open={subs.length > 1 || undefined} aria-hidden={subs.length <= 1}>
        <div className="gv-gpills gv-gpills-sub">
          {subs.map(s => <Pill key={s.i} small name={s.name} hue={s.hue} n={s.n} on={sub === s.i} dim={sub != null && sub !== s.i}
            pick={() => setSub(sub === s.i ? null : s.i)} />)}
        </div>
      </div>
      </>}
    </div>
  );
}

function TourCal({ events, gran, setGran, selKey, setSelKey, keyOf, radiusSeg }) {
  const MONS = window.MON;
  const buckets = React.useMemo(() => {
    const counts = new Map();
    let min = null, max = null;
    for (const x of events) {
      const k = keyOf(x.e.d);
      counts.set(k, (counts.get(k) || 0) + 1);
      if (!min || x.e.d < min) min = x.e.d;
      if (!max || x.e.d > max) max = x.e.d;
    }
    if (!min) return [];
    const out = []; const t = new Date(min + "T00:00:00Z"), end = new Date(max + "T00:00:00Z");
    let guard = 0;
    while (t <= end && guard++ < 800) {   // step by day, dedupe by bucket key → gaps stay visible
      const k = keyOf(t.toISOString().slice(0, 10));
      if (!out.length || out[out.length - 1].k !== k) out.push({ k, n: counts.get(k) || 0 });
      t.setUTCDate(t.getUTCDate() + 1);
    }
    return out;
  }, [events, gran]);
  const mx = Math.max(1, ...buckets.map(b => b.n));
  const lblOf = (k, i, arr) => {
    const mo = +k.slice(5, 7);
    if (i > 0 && k.slice(0, 7) === arr[i - 1].k.slice(0, 7)) return null;
    return (mo === 1 || i === 0) ? `${MONS[mo - 1]} '${k.slice(2, 4)}` : MONS[mo - 1];
  };
  // KEYBOARD (Gigs audit 10). A tab stop per bar would be four hundred of them in the day view, so
  // the strip is ONE stop: the arrows walk the bars that hold dates, Enter picks, Escape clears.
  const [cur, setCur] = React.useState(-1);
  const stripRef = React.useRef(null);
  React.useEffect(() => { setCur(-1); }, [gran, buckets.length]);
  React.useEffect(() => {
    const el = cur >= 0 && stripRef.current ? stripRef.current.children[cur] : null;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cur]);
  const onStripKey = (e) => {
    const k = e.key;
    if (k !== "ArrowLeft" && k !== "ArrowRight" && k !== "Enter" && k !== " " && k !== "Escape") return;
    e.preventDefault();
    if (k === "Escape") { setSelKey(null); return; }
    if (k === "Enter" || k === " ") { const b = buckets[cur]; if (b && b.n) setSelKey(selKey === b.k ? null : b.k); return; }
    const step = k === "ArrowRight" ? 1 : -1;
    let i = cur < 0 ? (step > 0 ? -1 : buckets.length) : cur;
    do { i += step; } while (i >= 0 && i < buckets.length && !buckets[i].n);
    if (i >= 0 && i < buckets.length) setCur(i);
  };
  const onStripFocus = () => {
    if (cur >= 0) return;
    const at = selKey ? buckets.findIndex(b => b.k === selKey) : -1;
    setCur(at >= 0 ? at : buckets.findIndex(b => b.n > 0));
  };
  const unit = gran === "d" ? "day" : gran === "w" ? "week" : "month";
  return (
    <div className="gv-tcal">
      <div className="gv-tcal-head">
        <span className="r-mono gv-tcal-hint">
          {cur >= 0 && buckets[cur] ? <><b>{buckets[cur].k}</b> · {buckets[cur].n} event{buckets[cur].n !== 1 ? "s" : ""} — ← → move · enter {selKey === buckets[cur].k ? "clears" : "picks"} this {unit}</>
            : selKey ? <>filtering <b>{selKey}</b> · <em onClick={() => setSelKey(null)} {...gvKb(() => setSelKey(null))}>clear ✕</em></>
            : <>when — <span className="r-fine">click</span><span className="r-coarse">tap</span> a {unit} to filter</>}
        </span>
        {radiusSeg}
        <div className="r-seg r-seg-sm">
          {["d", "w", "m"].map(k => <button key={k} data-on={gran === k} onClick={() => { setGran(k); setSelKey(null); }}>{k}</button>)}
        </div>
      </div>
      <div className="gv-tcal-strip" ref={stripRef} tabIndex={0} role="group"
        aria-label={"upcoming dates by " + unit + " — arrow keys move, Enter filters to one, Escape clears"}
        onKeyDown={onStripKey} onFocus={onStripFocus} onBlur={() => setCur(-1)}>
        {buckets.map((b, i) => (
          <div key={b.k} className="gv-tcal-col" data-on={selKey === b.k} data-cur={i === cur || undefined}
            onClick={() => b.n && setSelKey(selKey === b.k ? null : b.k)}
            title={`${b.k} · ${b.n} event${b.n !== 1 ? "s" : ""}`}>
            <i style={{ height: Math.max(b.n ? 3 : 1, Math.round(b.n / mx * 40)) }} data-z={!b.n} />
            <span className="gv-tcal-lbl">{lblOf(b.k, i, buckets)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Shared map-navigation + fisheye engine, factored so TourMap owns exactly one coherent gesture
// model. All navigation is a <g transform="translate(x,y) scale(k)"> driven imperatively (the <g>
// attribute is written directly during a gesture — no 60 Hz setState re-rendering ~150 paths);
// state (tf) is committed only on release. The engine also owns: fit() — an eased ANIMATION of the
// transform to frame a set of dots' bounding box (the exact fit/clamp/ease math ported from the old
// GigsMap, adapted from viewBox to transform units); a cursor FISHEYE that grows the nearest dots by
// writing each circle's r attribute; and a hover readout. VB is the static viewBox this projection
// lives in ("0 70 1000 315"). MINK/MAXK bound the zoom.
const TMAP_VB = { x: 0, y: 70, w: 1000, h: 315 };
// A PHONE'S BOX (Gigs audit 5). At 344px the 1000×315 box drew a map 286×90px — a strip too short
// to aim at. The same width in a 1000×620 box is 286×177px: the region the map opens on gets twice
// the height, and at full zoom-out the world sits in the middle of it with sea above and below.
const TMAP_VB_TALL = { x: 0, y: -82, w: 1000, h: 620 };
// MAXK 14 -> 60 (Fuad 2026-09-13). The projection puts 360 degrees of longitude across the 1000-unit
// viewBox, so k is directly a scale on that: 14 showed ~26 degrees, about 1,800km at European
// latitude, which is continental — two cities 100km apart sat 5% of the width from each other and a
// cluster could never be separated. 60 shows ~6 degrees, about 430km, which resolves a metro area.
// Safe at that depth because every drawn thing already counter-scales by rk: dot radii, route stroke
// widths and the selection ring are all divided by it, so nothing balloons as you go in.
const TMAP_MINK = 1, TMAP_MAXK = 60;
function useTourMapNav(svgRef, gRef, dotSel, ready, vb) {
  // the viewBox the svg is drawn in. A ref, not the constant: fit() and the listeners below are
  // created once, and a phone's map uses a taller box than a desktop's (see TourMap).
  const vbRef = React.useRef(vb || TMAP_VB); vbRef.current = vb || TMAP_VB;
  const VB = () => vbRef.current;
  const [tf, setTf] = React.useState({ k: 1, x: 0, y: 0 });   // committed g transform
  const tfRef = React.useRef(tf);
  React.useEffect(() => { tfRef.current = tf; }, [tf]);
  const pending = React.useRef(null);   // last transform mid-gesture, committed to state on release
  const drag = React.useRef(null);      // {x,y,tx,ty,tk} anchor at pointerdown for a 1-pointer pan
  const moved = React.useRef(false);    // true once a gesture panned/pinched — suppresses the dot click
  const ptrs = React.useRef(new Map()); // active pointerId → {x,y} client coords (enables pinch)
  const pinch = React.useRef(null);     // last two-finger distance while pinching
  const rafRef = React.useRef(0);       // rAF handle for the fit() animation
  const fishRef = React.useRef(0);      // rAF handle for the pointermove fisheye
  const fitTf = React.useRef({ k: 1, x: 0, y: 0 });   // the transform the last fit() aimed at
  const hovRef = React.useRef(null);    // imperative hover readout element
  const [drifted, setDrifted] = React.useState(false); // panned/zoomed away from the fit target?
  React.useEffect(() => () => { cancelAnimationFrame(rafRef.current); cancelAnimationFrame(fishRef.current); cancelAnimationFrame(easeRef.current); }, []);

  const clampK = (k) => Math.min(TMAP_MAXK, Math.max(TMAP_MINK, k));
  // write the transform to the <g> attribute (imperative) and flag drift vs the last fit target
  const writeTf = (t) => {
    if (gRef.current) gRef.current.setAttribute("transform", "translate(" + t.x + " " + t.y + ") scale(" + t.k + ")");
    const f = fitTf.current;
    const same = Math.abs(t.k - f.k) < 1e-3 && Math.abs(t.x - f.x) < 0.5 && Math.abs(t.y - f.y) < 0.5;
    setDrifted(d => d === !same ? d : !same);
  };
  // zoom around a view-space point (vx,vy) so that point stays put; k clamped to [MINK,MAXK]
  const zoomAround = (vx, vy, factor, from) => {
    const t = from || tfRef.current, k1 = clampK(t.k * factor);
    if (k1 === TMAP_MINK) return { k: 1, x: 0, y: 0 };
    const px = (vx - t.x) / t.k, py = (vy - t.y) / t.k;
    return { k: k1, x: vx - px * k1, y: vy - py * k1 };
  };

  // FIT — frame a set of dots (each {x,y,r}) by easing the transform. Ported from GigsMap.fit():
  // same bbox+radius accumulation, 0.18/40 padding, aspect preservation, min-size guard, and the
  // 420 ms easeOutCubic ramp — expressed as a transform (k,x,y) instead of a viewBox.
  const fit = React.useCallback((targetDots, allDots) => {
    const ds = (targetDots && targetDots.length) ? targetDots : allDots;
    if (!ds || !ds.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    // r may be absent (region-box corner points {x,y} passed by the initial Europe fit + the market
    // chips) — treat as 0, else d.x - undefined = NaN poisons the whole transform (Fuad 2026-07-15:
    // this was the "translate(NaN NaN)" that killed pan/zoom and the Sydney/Berlin buttons).
    for (const d of ds) { const r = d.r || 0; x0 = Math.min(x0, d.x - r); y0 = Math.min(y0, d.y - r); x1 = Math.max(x1, d.x + r); y1 = Math.max(y1, d.y + r); }
    let w = x1 - x0, h = y1 - y0;
    const padX = Math.max(w * 0.18, 40), padY = Math.max(h * 0.18, 40);
    x0 -= padX; y0 -= padY; w += padX * 2; h += padY * 2;
    const aspect = VB().w / VB().h;
    if (w / h < aspect) { const nw = h * aspect; x0 -= (nw - w) / 2; w = nw; }
    else { const nh = w / aspect; y0 -= (nh - h) / 2; h = nh; }
    w = Math.max(w, 120); h = Math.max(h, 120 / aspect);   // don't over-zoom a single city
    // the transform that maps that bbox onto the whole viewBox: k frames the box, translate centers it
    const k1 = clampK(VB().w / w);
    const bcx = x0 + w / 2, bcy = y0 + h / 2;
    const target = k1 === TMAP_MINK ? { k: 1, x: 0, y: 0 }
      : { k: k1, x: (VB().x + VB().w / 2) - bcx * k1, y: (VB().y + VB().h / 2) - bcy * k1 };
    fitTf.current = target; setDrifted(false);
    cancelAnimationFrame(rafRef.current);
    const from = pending.current || tfRef.current, t0 = performance.now(), dur = 420;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);   // easeOutCubic
      const t = { k: from.k + (target.k - from.k) * e, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e };
      pending.current = t;
      if (gRef.current) gRef.current.setAttribute("transform", "translate(" + t.x + " " + t.y + ") scale(" + t.k + ")");
      if (p < 1) rafRef.current = requestAnimationFrame(step);
      else { pending.current = null; setTf(target); }
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);
  const resetView = React.useCallback((allDots) => { cancelAnimationFrame(rafRef.current); fitTf.current = { k: 1, x: 0, y: 0 }; setDrifted(false); pending.current = null; setTf({ k: 1, x: 0, y: 0 }); if (gRef.current) gRef.current.setAttribute("transform", "translate(0 0) scale(1)"); }, []);

  // client (cx,cy) → viewBox coords for this svg's static viewBox
  const toVB = (cx, cy) => { const r = svgRef.current.getBoundingClientRect(); return [VB().x + (cx - r.left) / r.width * VB().w, VB().y + (cy - r.top) / r.height * VB().h]; };

  // FISHEYE — grow the dots nearest the cursor by writing each circle's r attribute (transforms on
  // SVG <g> proved unreliable across browsers). Tuned SUBTLE (Fuad 2026-07-12): small radius,
  // gentle growth. Each hit-<g> carries data-cx/cy + data-r0 (the UNSCALED base radius); the
  // rendered r = r0/k so dots stay constant on screen — setK recomputes from r0 each time, so
  // zoom-driven re-renders never leave a stale cache.
  // Fuad 2026-07-13: (a) the bubble actually under the cursor gets a clear HOVER boost, so you
  // can always tell which one you're on despite the proximity growth around it; (b) radii EASE
  // toward their targets (lerp per frame) instead of snapping — he'll assess how it feels.
  const R_PX = 55, FISH_MAXK = 1.35, HOVER_K = 1.8, EASE = 0.28;
  const easeRef = React.useRef(0);      // rAF handle for the easing loop
  const writeR = (g, k, tk) => {
    const c = g.querySelector(".gv-tmap-dot") || g.querySelector("circle"); if (!c) return;
    const r0 = +g.dataset.r0 || +c.getAttribute("r");
    c.setAttribute("r", ((r0 / (tk || 1)) * k).toFixed(2));
  };
  const easeTick = () => {
    easeRef.current = 0;
    const svg = svgRef.current; if (!svg) return;
    const t = pending.current || tfRef.current;
    let live = false;
    for (const g of svg.querySelectorAll(dotSel)) {
      const kt = +g.dataset.kt || 1;
      let kc = +g.dataset.kc || 1;
      kc += (kt - kc) * EASE;
      if (Math.abs(kt - kc) > 0.004) live = true; else kc = kt;
      g.dataset.kc = kc;
      writeR(g, kc, t.k);
    }
    if (live) easeRef.current = requestAnimationFrame(easeTick);
  };
  const ensureEase = () => { if (!easeRef.current) easeRef.current = requestAnimationFrame(easeTick); };
  const resetAll = (svg) => { for (const g of svg.querySelectorAll(dotSel)) g.dataset.kt = 1; ensureEase(); };
  const runFisheye = (cx, cy) => {
    const svg = svgRef.current; if (!svg) return;
    if (fishRef.current) return;
    fishRef.current = requestAnimationFrame(() => {
      fishRef.current = 0;
      const rect = svg.getBoundingClientRect();
      if (cx < rect.left || cx > rect.right || cy < rect.top || cy > rect.bottom) { resetAll(svg); return; }
      const t = pending.current || tfRef.current;
      // px → viewBox units, then ÷k for model (pre-transform) units the dots' data-cx/cy live in
      const pxToVx = VB().w / rect.width, pxToVy = VB().h / rect.height;
      const vx = VB().x + (cx - rect.left) * pxToVx, vy = VB().y + (cy - rect.top) * pxToVy;
      const mvx = (vx - t.x) / t.k, mvy = (vy - t.y) / t.k;
      const rx = R_PX * pxToVx / t.k, ry = R_PX * pxToVy / t.k;   // fisheye radius stays ~constant on screen
      // pass 1: find the dot the cursor is actually ON (screen-space hit against rendered radius)
      // A dot explicitly sized to ZERO is filtered out of the current view and still mounted only so
      // it can animate back (see dotCities). It must not be a hover or fisheye target — without this
      // the `|| 4` fallback below would treat it as a radius-4 bubble and the fisheye would pop an
      // invisible city into view under the cursor. Tested for r0 PRESENT-and-zero, never for absent,
      // because maps that set no data-r0 at all rely on that fallback.
      const hidden = (g) => g.dataset.r0 !== undefined && +g.dataset.r0 === 0;
      let hoverG = null, hoverD = Infinity;
      for (const g of svg.querySelectorAll(dotSel)) {
        if (hidden(g) || g.dataset.under === "true") continue;   // a dot under a bigger one is not a hover target
        const bx = +g.dataset.cx, by = +g.dataset.cy;
        const sx = rect.left + ((bx * t.k + t.x) - VB().x) / pxToVx;
        const sy = rect.top + ((by * t.k + t.y) - VB().y) / pxToVy;
        const rScreen = ((+g.dataset.r0 || 4) / t.k) / pxToVx * t.k; // r0/t.k model units → screen px
        const d = Math.hypot(sx - cx, sy - cy);
        if (d <= Math.max(rScreen + 4, 11) && d < hoverD) { hoverD = d; hoverG = g; }
      }
      // pass 2: fisheye targets, hovered dot boosted above its neighbours
      for (const g of svg.querySelectorAll(dotSel)) {
        if (hidden(g)) { g.dataset.kt = 1; continue; }   // stays at r=0; never grows under the lens
        const bx = +g.dataset.cx, by = +g.dataset.cy;
        const dnorm = Math.hypot((bx - mvx) / rx, (by - mvy) / ry);   // 0 at cursor, 1 at edge
        let k = dnorm >= 1 ? 1 : 1 + (FISH_MAXK - 1) * (1 - dnorm) * (1 - dnorm);
        if (g === hoverG) k = HOVER_K;
        g.dataset.kt = k;
      }
      ensureEase();
      // (hover readout removed — Fuad: "I don't want the full cities printed")
    });
  };

  // wheel is attached natively (React's onWheel is passive so its preventDefault no-ops and the page
  // scrolls); pan/pinch listen on window so a genuine tap still reaches the dots' onClick.
  React.useEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const onWheel = (e) => {
      e.preventDefault(); cancelAnimationFrame(rafRef.current); pending.current = null;
      const [vx, vy] = toVB(e.clientX, e.clientY);
      setTf(writeAndReturn(zoomAround(vx, vy, e.deltaY < 0 ? 1.22 : 1 / 1.22)));
    };
    const onMove = (e) => {
      if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...ptrs.current.values()];
      if (pts.length >= 2) {                    // two-finger pinch-zoom (touch)
        if (e.cancelable) e.preventDefault();
        cancelAnimationFrame(rafRef.current);
        const [a, b] = pts, dist = Math.hypot(a.x - b.x, a.y - b.y);
        const [vx, vy] = toVB((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (pinch.current) {
          const t = zoomAround(vx, vy, dist / pinch.current, pending.current || tfRef.current);
          pending.current = t; moved.current = true; writeTf(t);
        }
        pinch.current = dist; drag.current = null; return;
      }
      pinch.current = null;
      const d = drag.current;
      if (!d) { runFisheye(e.clientX, e.clientY); return; }   // no drag → fisheye owns the move
      const r = svg.getBoundingClientRect();
      const dx = (e.clientX - d.x) / r.width * VB().w, dy = (e.clientY - d.y) / r.height * VB().h;
      // tap slop is pointer-aware (Fuad 2026-11-05): a finger wobbles well past the mouse's
      // 5px Manhattan budget during an honest tap, which marked it "moved" and swallowed the
      // dot's onClick — the "takes a few taps" bug. 14 Manhattan ≈ a 10px-diagonal finger slip.
      const slop = e.pointerType === "touch" ? 14 : 5;
      if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > slop) { if (!moved.current) resetAll(svg); moved.current = true; }
      if (!moved.current) return;   // under the slop threshold: still a potential dot CLICK
      cancelAnimationFrame(rafRef.current);
      const t = { k: d.tk, x: d.tx + dx, y: d.ty + dy };
      pending.current = t; writeTf(t);
    };
    const onUp = (e) => {
      if (e && e.pointerId != null) ptrs.current.delete(e.pointerId);
      if (ptrs.current.size < 2) pinch.current = null;
      if (ptrs.current.size === 0) { if (pending.current) { setTf(pending.current); pending.current = null; } drag.current = null; }
    };
    const writeAndReturn = (t) => { writeTf(t); return t; };
    svg.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => { svg.removeEventListener("wheel", onWheel); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); };
  }, [ready]);   // must re-run once the map actually renders — on first mount the svg isn't in the DOM
                 // isn't in the DOM, the effect early-returns, and the wheel/pan listeners never attach
                 // (the +/- buttons worked because they're React onClick handlers). Fuad 2026-07-15.
  const onDown = (e) => {
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved.current = false;
    const t = pending.current || tfRef.current;
    if (ptrs.current.size === 1) drag.current = { x: e.clientX, y: e.clientY, tx: t.x, ty: t.y, tk: t.k };
    else drag.current = null;   // a second finger landed → switch from pan to pinch
  };
  const onLeave = () => { const svg = svgRef.current; if (svg) resetAll(svg); };
  const zoom = (f) => { cancelAnimationFrame(rafRef.current); pending.current = null; const nt = zoomAround(VB().x + VB().w / 2, VB().y + VB().h / 2, f, tfRef.current); writeTf(nt); setTf(nt); };
  return { tf, moved, hovRef, drifted, fit, resetView, zoom, onDown, onLeave };
}

// Equirectangular event map — pan/zoom, dots colored by the dominant genre in each city,
// sized by event count. Hovering an artist row below traces their tour path as a numbered route.
// City CHIPS toggle a city's bubble out and refit the view to what remains; a cursor fisheye grows
// the nearest event bubbles; a hover readout names the bubble under the cursor. All of that lives in
// useTourMapNav; this component supplies the dots and keeps its own city-select highlight/routes.
// map-region boxes in map coords (x = (lon+180)/360*1000, y = (90-lat)/180*500)
const TMAP_REGIONS = {
  europe: { x0: 455, y0: 75, x1: 605, y1: 160 },
  sydney: { x0: 880, y0: 320, x1: 945, y1: 365 },
  berlin: { x0: 455, y0: 75, x1: 605, y1: 160 },
  warsaw: { x0: 455, y0: 75, x1: 605, y1: 160 },
  tokyo:  { x0: 855, y0: 130, x1: 920, y1: 175 },
};
function TourMap({ events, allEvents, city, setCity, hiPath, hiHue, routes, focus, radius, narrow }) {
  const vb = narrow ? TMAP_VB_TALL : TMAP_VB;
  // dots are sized in viewBox units, and a phone shows a third as many pixels per unit: a
  // one-date city drew 1.8px across. Scaled up there so the smallest is about 4px.
  const ds = narrow ? 2.2 : 1;
  const [world, setWorld] = React.useState(window.ROTATION_WORLD || null);
  const [worldGone, setWorldGone] = React.useState(false);   // world-map.js settled with no data (audit B2 2026-09-22)
  const [off, setOff] = React.useState(() => new Set());   // "cc|city" keys toggled OFF via a chip
  const svgRef = React.useRef(null);
  const gRef = React.useRef(null);       // the transformed <g>
  // audit B2 2026-09-22: world-map.js had TWO ids — "wm-lazy" here, "rotation-world-js" on the
  // Geography page — so the guard never held across the two routes. One tag now, and the settle
  // fires on a 404 so the empty state below is reachable.
  React.useEffect(() => window.ensureShard("world-map.js", "ROTATION_WORLD", () => {
    const G = window.ROTATION_WORLD; if (G) setWorld(G); else setWorldGone(true);
  }), []);
  const cities = React.useMemo(() => {
    const m = new Map();
    for (const x of events) {
      if (!x.e.ll) continue;
      const k = x.e.cc + "|" + x.e.city;
      if (!m.has(k)) m.set(k, { k, x: (x.e.ll[1] + 180) / 360 * 1000, y: (90 - x.e.ll[0]) / 180 * 500, n: 0, city: x.e.city, cc: x.e.cc, hues: new Map() });
      const c = m.get(k); c.n++;
      if (x.a.ghue != null) c.hues.set(x.a.ghue, (c.hues.get(x.a.ghue) || 0) + 1);
    }
    const arr = [...m.values()];
    for (const c of arr) { c.hue = c.hues.size ? [...c.hues.entries()].sort((a, b) => b[1] - a[1])[0][0] : null; c.r = 2 + Math.sqrt(c.n) * 1.15; }
    return arr.sort((a, b) => b.n - a.n);
  }, [events]);
  const nav = useTourMapNav(svgRef, gRef, ".gv-tmap-hit", !!world, vb);
  const { tf } = nav;
  // start zoomed on TOKYO (Fuad 2026-11-04: living in Japan now — supersedes the 2026-07-14
  // Berlin default), and fly to a market region whenever a market chip above the map is
  // clicked (`focus` prop).
  const didInit = React.useRef(false);
  React.useEffect(() => {
    if (didInit.current || !world || !cities.length) return;
    didInit.current = true;
    // a market read from the URL opens the map on that market instead (focus is set before the
    // world outline has loaded, so the effect below cannot do it)
    const b = (focus && TMAP_REGIONS[focus.id]) || TMAP_REGIONS.tokyo;
    regionRef.current = b;
    nav.fit([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }], cities);
  }, [world, cities]);
  const regionRef = React.useRef(TMAP_REGIONS.tokyo);
  React.useEffect(() => {
    if (!focus || !world) return;
    const b = TMAP_REGIONS[focus.id];
    if (b) { regionRef.current = b; nav.fit([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }], cities); }
  }, [focus]);
  // the box changed shape (a rotation, a resized window): frame the same region again
  const vbWas = React.useRef(vb);
  React.useEffect(() => {
    if (vbWas.current === vb) return;
    vbWas.current = vb;
    if (!didInit.current || !world) return;
    const b = regionRef.current;
    nav.fit([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }], cities);
  }, [vb]);
  // WHICH CITY A CLICK MEANS (Gigs audit 5). At the zoom the map opens on, Tokyo's dot (141 dates,
  // 25px) has nineteen one- and two-date cities drawn ON it — Kawagoe, Sagamihara, Yokohama — and
  // each of those also carried an invisible touch pad nine units across: 80% of the big dot answered
  // for another city and its centre selected Kawagoe. Two rules now:
  //   1. a dot whose CENTRE lies inside a bigger dot is "under" it at this zoom (see `under` in
  //      dotEls): drawn fainter, takes no pointer, so the big dot's tooltip, hover and click are all
  //      the big dot's. Zoom in and the centres part — radii are constant on screen — and it is its
  //      own target again. The radius control (50 km) is the other way to take the neighbours in.
  //   2. one handler on the map decides from what is drawn: the click belongs to the dot it is
  //      inside (the smallest, if two overlap — the one painted on top); a click on no dot goes to
  //      the nearest within a short reach, longer for a finger than a mouse; further is the sea.
  const ptrKind = React.useRef("mouse");
  const onMapClick = (e) => {
    if (nav.moved.current) return;
    const svg = svgRef.current; if (!svg) return;
    const px = e.clientX, py = e.clientY;
    let inside = null, near = null;
    for (const el of svg.querySelectorAll(".gv-tmap-dot")) {
      if (el.dataset.empty === "true" || el.dataset.off === "true" || el.dataset.under === "true") continue;
      const b = el.getBoundingClientRect(); if (!b.width) continue;
      const r = b.width / 2, d = Math.hypot(px - (b.left + r), py - (b.top + r));
      if (d <= r) { if (!inside || r < inside.r) inside = { k: el.dataset.key, r }; }
      else if (!near || d - r < near.edge) near = { k: el.dataset.key, edge: d - r };
    }
    const reach = ptrKind.current === "touch" ? 22 : 7;
    const hit = inside ? inside.k : (near && near.edge <= reach ? near.k : null);
    if (hit) setCity(city === hit ? null : hit);
  };
  // toggling a chip excludes that city AND animates the view to fit the remaining ones (reusing the
  // exact fit/clamp/ease code). Never allow ALL off — keep the last city on.
  const toggle = (k) => setOff(s => {
    const n = new Set(s);
    n.has(k) ? n.delete(k) : n.add(k);
    if (n.size >= cities.length) n.delete(k);
    nav.fit(cities.filter(c => !n.has(c.k)), cities);
    return n;
  });
  // when the underlying event set changes (genre/time filter), drop chips for cities that vanished
  React.useEffect(() => { setOff(s => { const keys = new Set(cities.map(c => c.k)); let ch = false; const n = new Set(); for (const k of s) if (keys.has(k)) n.add(k); else ch = true; return ch ? n : s; }); }, [cities]);
  const rk = tf.k, base = 2;
  // Memoize the three layers so a pan/zoom re-render only updates the <g> transform, not the
  // ~150 land paths + dots + routes as vnodes. Land never changes; dots/routes depend on zoom
  // (rk) and selection, NOT on pan (x/y) — so dragging rebuilds nothing. (Hooks stay above the
  // early return below to satisfy the rules of hooks.)
  const landEls = React.useMemo(() => world ? world.land.map((d, i) => <path key={i} d={d} fill="var(--bg-3)" />) : null, [world]);
  const routeEls = React.useMemo(() => routes ? routes.map(r => (
    <polyline key={r.id} points={r.pts.map(p => p.join(",")).join(" ")} fill="none"
      stroke={`oklch(0.66 0.15 ${r.hue})`} strokeWidth={1 / rk} strokeLinejoin="round" opacity={hiPath ? 0.2 : 0.6} />
  )) : null, [routes, rk, hiPath]);
  // Each dot is a hit-<g> carrying the data-attrs the fisheye reads (data-cx/cy/city/count); the
  // inner circle has a FIXED r (the <g> transform handles zoom) so the fisheye's data-r cache — set
  // once on first hover — never goes stale. A chip-toggled-off city dims to 0.14 and stops filtering.
  // STABLE KEY SET FOR THE DOTS (Fuad 2026-09-14: transitions "similar to what we have on overview's
  // map when clicking other genres"). rotation-worldmap already records why this is necessary: it
  // swapped bubble arrays on a mode change, "an unmounted circle cannot transition", and the fix was
  // to keep the same keys and only move r. Same thing here — `cities` is built from the GENRE-FILTERED
  // events, so clicking a genre unmounted one set of circles and mounted another and nothing could
  // animate. Geometry now comes from the whole pool so every key survives every filter; the count and
  // hue come from the live set, and a city with nothing under the current genre stays mounted and
  // animates down to r=0 instead of disappearing between frames.
  const dotCities = React.useMemo(() => {
    const live = new Map(cities.map(c => [c.k, c]));
    const src = (allEvents && allEvents.length) ? allEvents : events;
    const m = new Map();
    for (const x of src) {
      if (!x.e.ll) continue;
      const k = x.e.cc + "|" + x.e.city;
      if (m.has(k)) continue;
      const l = live.get(k);
      m.set(k, { k, x: (x.e.ll[1] + 180) / 360 * 1000, y: (90 - x.e.ll[0]) / 180 * 500,
        city: x.e.city, cc: x.e.cc, n: l ? l.n : 0, hue: l ? l.hue : null });
    }
    // draw the small ones last so a big bubble never sits on top of a small neighbour
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [cities, events, allEvents]);
  const dotEls = React.useMemo(() => {
    // dotCities runs biggest first. A dot is "under" a bigger one when its centre is inside that
    // one's drawn radius (r0 / rk in map units). Only a dot that is itself on top can cover another,
    // so a chain (A on B on C) never strands A with nothing answering for it.
    const r0Of = (c) => c.n > 0 ? (base + Math.sqrt(c.n) * 1.15) * ds : 0;
    const tops = [], under = new Map();
    for (const c of dotCities) {
      if (!c.n || off.has(c.k)) continue;
      let cover = null;
      for (const t of tops) if (Math.hypot(c.x - t.x, c.y - t.y) * rk < t.r0) { cover = t; break; }
      if (cover) { under.set(c.k, cover); cover.n1++; } else tops.push({ x: c.x, y: c.y, r0: r0Of(c), k: c.k, city: c.city, n1: 0 });
    }
    const topOf = new Map(tops.map(t => [t.k, t]));
    return dotCities.map(c => {
    const on = !off.has(c.k) && c.n > 0;
    const col = c.hue != null ? `oklch(0.63 0.17 ${c.hue})` : "var(--accent)";
    const r0 = r0Of(c);
    const cov = under.get(c.k), top = topOf.get(c.k);
    return (
      <g key={c.k} className="gv-tmap-hit" data-cx={c.x} data-cy={c.y} data-r0={r0.toFixed(2)} data-under={cov ? "true" : undefined}
        style={{ opacity: c.n === 0 ? 0 : on ? 1 : 0.14 }}>
        {/* Overview map convention (rotation-worldmap mp-bub): family hue at oklch(0.63 0.17), a
            stroke in the SAME colour rather than an ink ring, .34 fill lifting to .72 when hovered or
            selected, stroke thickening with it. Stroke widths ride CSS vars so they counter-scale with
            zoom the way the radius does, and hover stays in CSS so panning never re-renders the dots.
            (Fuad 2026-09-13: "match Overview’s map style".) */}
        {/* no click handler and no touch pad here: the map's own onMapClick picks the city, from
            the drawn circles (the per-dot pads of 2026-11-05 buried the big dots — see there) */}
        <circle className="gv-tmap-dot" data-key={c.k} data-on={city === c.k} data-empty={c.n === 0} data-off={!on && c.n > 0 ? "true" : undefined}
          data-under={cov ? "true" : undefined}
          cx={c.x} cy={c.y} r={r0 / rk}
          fill={col} stroke={col}
          style={{ "--sw0": (0.7 / rk).toFixed(3), "--sw1": (1.6 / rk).toFixed(3) }}>
          <title>{c.city} ({c.cc}) · {c.n} event{c.n !== 1 ? "s" : ""} — click to filter{top && top.n1 > 0 ? ` · ${top.n1} smaller ${top.n1 === 1 ? "city sits" : "cities sit"} on this dot: zoom in to pick one, or pick this and widen the radius` : ""}</title>
        </circle>
      </g>
    );
    });
  }, [dotCities, city, off, rk, ds]);
  const hiEls = React.useMemo(() => {
    if (!hiPath) return null;
    return (<React.Fragment>
      {hiPath.length > 1 && <polyline points={hiPath.map(p => p.join(",")).join(" ")} fill="none"
        stroke={`oklch(0.8 0.16 ${hiHue})`} strokeWidth={1.6 / rk} strokeDasharray={`${5 / rk} ${3 / rk}`} opacity="0.95" />}
      {hiPath.map((p, i) => (
        <g key={"hp" + i}>
          <circle cx={p[0]} cy={p[1]} r={3.6 / rk} fill={`oklch(0.8 0.16 ${hiHue})`} stroke="#0e0c13" strokeWidth={0.9 / rk} />
          {rk >= 2 && <text x={p[0]} y={p[1] + 1.2 / rk} textAnchor="middle" fontSize={4 / rk} fill="#0e0c13" style={{ pointerEvents: "none", fontWeight: 700 }}>{i + 1}</text>}
        </g>
      ))}
    </React.Fragment>);
  }, [hiPath, hiHue, rk]);
  if (!world) return <div className="gv-tmap-empty r-mono">{worldGone ? "map unavailable" : "the map loads…"}</div>;
  const anyDrift = off.size > 0 || nav.drifted || tf.k > 1;
  return (
    <div className="gv-tmap-wrap">
      <div className="gv-tmap-svgwrap">
        {/* touch-action: none -> pan-y (audit B6, 2026-09-22). This map opens ALREADY zoomed (the
            Europe fit, k~1.9) and sits mid-page above the gig list, so "none" meant a finger that
            landed anywhere on it panned the map and the page under it would not move — the one
            gesture a phone reader needs most, from the one element in the way. pan-y hands a
            vertical swipe back to the document and keeps the sideways one for the pan; the pan is
            still free in both axes once the gesture has started horizontally, two-finger pinch is
            untouched, and the +/−/⟲ buttons remain the precise path. (Same three-way as the shelf
            scrubber, audit B5.) */}
        <svg ref={svgRef} className="gv-tmap" viewBox={vb.x + " " + vb.y + " " + vb.w + " " + vb.h} role="img" aria-label="upcoming events map — pinch or scroll to zoom, drag to pan, tap a city to filter"
          onPointerDown={(e) => { ptrKind.current = e.pointerType || "mouse"; nav.onDown(e); }} onPointerLeave={nav.onLeave} onClick={onMapClick}
          style={{ cursor: "grab", touchAction: "pan-y" }}>
          <g ref={gRef} transform={`translate(${tf.x} ${tf.y}) scale(${tf.k})`}>
            {landEls}
            {/* radius ring (Fuad 2026-12-11) — the dashed extent of the city-radius filter. An
                ellipse, not a circle: the equirect projection stretches east–west by 1/cos(lat),
                so a true-km ring must too. Geometry comes in from TourSection; stroke counter-
                scales with zoom like every other overlay. */}
            {radius && <ellipse cx={radius.x} cy={radius.y} rx={radius.rx} ry={radius.ry}
              fill="var(--accent)" fillOpacity="0.05" stroke="var(--accent)" strokeOpacity="0.45"
              strokeWidth={0.8 / rk} strokeDasharray={`${3 / rk} ${2.2 / rk}`} style={{ pointerEvents: "none" }} />}
            {/* routes for the selected city's bands — links the clicked circle to their other dates */}
            {routeEls}
            {dotEls}
            {hiEls}
          </g>
        </svg>
        <div className="gv-tmap-zoom">
          <button onClick={() => nav.zoom(1.4)} title="zoom in">+</button>
          <button onClick={() => nav.zoom(1 / 1.4)} title="zoom out">−</button>
          {tf.k > 1 && <button onClick={() => { setOff(new Set()); nav.resetView(cities); }} title="reset view">⟲</button>}
        </div>
      </div>
      {/* city chips removed (Fuad 2026-07-12) — fisheye + map reset button remain */}
    </div>
  );
}

// THE TOUR FILTERS IN THE URL (2026-12-16, Gigs audit 6). "#gigs/mk=tokyo;g=f3;k=2027-03;o=next":
// market, genre key, subgenre, calendar bucket (+ its d/w/m grain), city (+ radius), not-seen, the
// sort, the countdown chip and how far the list was paged. Only what differs from the default is
// written, so the bare page stays "#gigs". parseHash has already URI-decoded the whole id.
const gvParseSeed = (seed) => {
  const o = {};
  for (const p of String(seed || "").split(";")) { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }
  return o;
};
// Enter / Space on a click-only element, like window.rKb — but it also stops the key at this
// element, because Gigs nests clickable things (a song inside a set row, an act inside a night's
// head) and the key would otherwise fire the row underneath as well.
const gvKb = (fn, on) => on === false ? {} : ({ role: "button", tabIndex: 0,
  onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fn(e); } } });
// phone-width flag that follows a resize or a rotation
function useGvNarrow(px) {
  const q = "(max-width: " + px + "px)";
  const [n, setN] = React.useState(() => { try { return window.matchMedia(q).matches; } catch (e) { return false; } });
  React.useEffect(() => {
    let m; try { m = window.matchMedia(q); } catch (e) { return; }
    const on = () => setN(m.matches);
    if (m.addEventListener) m.addEventListener("change", on); else m.addListener(on);
    return () => { if (m.removeEventListener) m.removeEventListener("change", on); else m.removeListener(on); };
  }, []);
  return n;
}
function TourSection({ go, gigDate, seed, narrow }) {
  const R = window.ROTATION;
  const sd = React.useMemo(() => gvParseSeed(seed), []);
  const baseLimit = narrow ? 10 : 20;   // a phone row is 86–140px tall; twenty of them is 2,500px before the next section
  const [tour, setTour] = React.useState(window.ROTATION_TOUR || null);
  const [limit, setLimit] = React.useState(+sd.n > 0 ? +sd.n : baseLimit);   // expand by +40 per click (Fuad 2026-07-18)
  const [gran, setGran] = React.useState(sd.gr === "d" || sd.gr === "w" ? sd.gr : "m");
  const [selKey, setSelKey] = React.useState(sd.k || null);   // calendar bucket ("2026-08" / week-start / day)
  const [city, setCity] = React.useState(sd.c || null);       // "CC|City" from a map dot
  const [gkey, setGkey] = React.useState(sd.g || null);       // genre-cascade key ("f"+famI | "t:Metal" | "?")
  const [sub, setSub] = React.useState(sd.s != null && isFinite(+sd.s) ? +sd.s : null);   // genre-cascade subgenre index
  // today, on the reader's clock (UTC would hold yesterday "upcoming" until 9am in Japan). Every
  // count and row below is taken from dates that are today or later: the tour file is built once
  // a day, so between builds it still carries dates that have gone (Gigs audit 7).
  const todayStr = (() => { const n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + String(n.getDate()).padStart(2, "0"); })();
  const [hi, setHi] = React.useState(null);           // hovered artist id → tour path on the map
  const [checked, setChecked] = React.useState(() => new Set());  // artists whose routes are mapped
  const toggleCheck = (id) => setChecked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  React.useEffect(() => {
    if (!R.TOUR) return;   // unchanged: no tour layer in this build, so the file is never wanted
    // audit B2 2026-09-22 — ensureShard; same fail-open outcome as before (a 404 leaves
    // ROTATION_TOUR undefined → empty {artists: []} rather than "loading tour dates…" forever).
    return window.ensureShard("tm-tour-lazy.js", "ROTATION_TOUR", () => setTour(window.ROTATION_TOUR || { artists: [] }));
  }, []);
  const hueOf = (s) => { let h = 0; for (const c of (s || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
  const wkOf = (d) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
  const keyOf = (d) => gran === "m" ? d.slice(0, 7) : gran === "w" ? wkOf(d) : d;
  // flat [artist, event] pairs; genre resolved once. Real library family → "f"+i (has subgenres);
  // else fall back to the Ticketmaster classification → "t:<genre>"; else truly unplaced → "?".
  const flat = React.useMemo(() => {
    const out = [];
    for (const a of ((tour && tour.artists) || [])) {
      const rec = R.byId[a.id] || (R.expById && R.expById[a.id]) || null;
      const prim = rec && rec.s && rec.s.length ? rec.s[0] : -1;
      // Family by the site’s own convention. `fm` is the record’s family MEMBERSHIP array and is what
      // rotation-explore’s recInFam tests FIRST, so an artist carrying no display subgenres is still
      // placed by us instead of dropping to a Ticketmaster bucket. That fallback was sending 209 of 689
      // gig artists — Megadeth, Korn, Muse, Pendulum among them — to generic "Rock"/"Metal" pills with
      // hash-derived hues, and since the map tints each city by its dominant genre hue it was colouring
      // the map from those hashes too (Fuad 2026-09-13).
      let famI = prim >= 0 && R.SUBS[prim] ? R.SUBS[prim].fam : -1;
      if (famI < 0 && rec && rec.sq && rec.sq.length && R.SUBS[rec.sq[0]]) famI = R.SUBS[rec.sq[0]].fam;
      if (famI < 0 && rec && rec.fm && rec.fm.length) famI = rec.fm[0];
      let gkey, gname, ghue;
      if (famI >= 0) { const f = R.FAMILIES.find(x => x.i === famI); gkey = "f" + famI; gname = f ? f.family : "—"; ghue = f ? f.hue : null; }
      else if (a.tmGenre) { gkey = "t:" + a.tmGenre; gname = a.tmGenre; ghue = hueOf("tm" + a.tmGenre); }
      else { gkey = "?"; gname = "genre unknown"; ghue = null; }
      const aug = { ...a, prim, famI, gkey, gname, ghue, hue: rec ? rec.hue : hueOf(a.name) };
      // e.u = last day of a run that spans several (the Japan lane); it is live until that day
      for (const e of a.events) if ((e.u || e.d) >= todayStr) out.push({ a: aug, e });
    }
    return out;
  }, [tour, todayStr]);
  // the headline's count: artists with a date still ahead — counted here, not read from the build
  const liveCount = React.useMemo(() => new Set(flat.map(x => x.a.id)).size, [flat]);
  // SEEN FILTER (Fuad 2026-09-13): "all" or only artists never caught live. Applied to `flat`
  // itself rather than to each view, so the map, the calendar, the genre cascade and the list all
  // narrow together — a genre pill counting acts the list will not show would be its own bug.
  // R.GIGS.gigs is the attended-concert log; 182 distinct artistIds across 185 shows.
  const [seenFilt, setSeenFilt] = React.useState(sd.u ? "unseen" : "all");   // all | unseen
  const seenIds = React.useMemo(() => {
    const s = new Set();
    for (const g of ((R.GIGS && R.GIGS.gigs) || [])) if (g.artistId) s.add(g.artistId);
    return s;
  }, [R]);
  // MARKET FILTER (Fuad 2026-11-05): a market chip is a toggle — click Sydney/Tokyo/Berlin to
  // narrow everything to that market's events, click again to clear. Applied to `pool` itself,
  // like the seen filter above, so the map, calendar, cascade and list all narrow together.
  const [mkt, setMkt] = React.useState(sd.mk || null);    // market id, or null = all markets
  const pool = React.useMemo(() => flat.filter(x =>
    (seenFilt !== "unseen" || !seenIds.has(x.a.id)) && (mkt == null || x.e.mkt === mkt)),
    [flat, seenFilt, seenIds, mkt]);
  const byGenre = (x) => sub != null ? x.a.prim === sub : gkey != null ? x.a.gkey === gkey : true;
  const [mktFocus, setMktFocus] = React.useState(sd.mk ? { id: sd.mk, t: 0 } : null);   // market chip clicked → TourMap flies there
  // MARKS: Japan-lane events carry their concerts-tokyo.json row id + mark (e.id / e.st). The
  // want / skip / undo buttons were phased out (Fuad 2026-11-05); rows already marked "want" keep
  // their star, and wantDates still flags nights where two want-shows collide.
  const wantDates = React.useMemo(() => {
    const m = new Map();
    for (const x of flat) if (x.e.st === "want") m.set(x.e.d, (m.get(x.e.d) || 0) + 1);
    return m;
  }, [flat]);
  // RADIUS FILTER (Fuad 2026-12-11) — Live Nation-style: a selected city can widen to a radius,
  // so Milan takes in Rho's fairground halls and Tokyo its Yokohama/Saitama arenas. 0 = the city
  // alone. byCity feeds the calendar, the cascade and the list, so they all widen together, and
  // the map draws the ring. Steps: 50 (metro), 150 (regional), 400 km (an intercity trip).
  const [radKm, setRadKm] = React.useState([50, 150, 400].indexOf(+sd.r) >= 0 && sd.c ? +sd.r : 0);
  const cityLL = React.useMemo(() => {
    if (!city) return null;
    for (const x of flat) if ((x.e.cc + "|" + x.e.city) === city && x.e.ll) return x.e.ll;
    return null;
  }, [flat, city]);
  const distKm = (a, b) => {   // haversine, km
    const r = Math.PI / 180, sa = Math.sin((b[0] - a[0]) * r / 2), so = Math.sin((b[1] - a[1]) * r / 2);
    const s = sa * sa + Math.cos(a[0] * r) * Math.cos(b[0] * r) * so * so;
    return 12742 * Math.asin(Math.sqrt(s));
  };
  const byCity = (x) => city == null || (x.e.cc + "|" + x.e.city) === city
    || (radKm > 0 && cityLL != null && x.e.ll != null && distKm(cityLL, x.e.ll) <= radKm);
  const byTime = (x) => selKey == null || keyOf(x.e.d) === selKey;
  // each vis sees the OTHER two filters; the list sees all three
  const calEvents = React.useMemo(() => pool.filter(x => byGenre(x) && byCity(x)), [pool, gkey, sub, city, radKm]);
  const mapEvents = React.useMemo(() => pool.filter(x => byGenre(x) && byTime(x)), [pool, gkey, sub, selKey, gran]);
  const cascArts = React.useMemo(() => {
    const seen = new Map();
    for (const x of pool) if (byCity(x) && byTime(x) && !seen.has(x.a.id)) seen.set(x.a.id, x.a);
    return [...seen.values()];
  }, [pool, city, radKm, selKey, gran]);
  // (a by-name city <select> lived here 2026-12-11 → 2026-12-11; removed on Fuad's call — the
  // map dot IS the city picker.)
  // LIST SORT (Fuad 2026-12-11): most played (the standing order) vs soonest — who of this slice
  // is on a stage next. Soonest ranks each artist by their first upcoming date WITHIN the current
  // filters (events[] is already date-sorted); ties go to the bigger act.
  const [sortBy, setSortBy] = React.useState(sd.o === "next" ? "next" : "plays");
  const [until, setUntil] = React.useState(sd.cd !== "0");   // the "today / in N days" chip — toggleable (Fuad 2026-12-11)
  const artists = React.useMemo(() => {
    const m = new Map();
    for (const x of pool) {
      if (!byGenre(x) || !byCity(x) || !byTime(x)) continue;
      if (!m.has(x.a.id)) m.set(x.a.id, Object.assign({}, x.a, { events: [] }));
      m.get(x.a.id).events.push(x.e);
    }
    const arr = [...m.values()];
    for (const r of arr) r.events.sort((p, q) => (p.d < q.d ? -1 : 1));
    if (sortBy === "next") {
      // rank by the first date from TODAY forward, not events[0] — the weekly feed keeps rows
      // that have already happened, and a bare events[0] sort surfaced a month-old show at #1.
      // Local date, not toISOString (UTC would hold yesterday "upcoming" until 9am JST). An
      // artist with only past dates sinks ("~" > any digit), plays breaking ties throughout.
      // a run that is already under way (e.d before today, e.u not) counts as today
      for (const r of arr) { r.next = "~"; for (const e of r.events) if ((e.u || e.d) >= todayStr) { r.next = e.d < todayStr ? todayStr : e.d; break; } }
      return arr.sort((p, q) => p.next < q.next ? -1 : p.next > q.next ? 1 : q.plays - p.plays);
    }
    return arr.sort((p, q) => q.plays - p.plays);
  }, [pool, gkey, sub, city, radKm, selKey, gran, sortBy]);
  // WHAT A MARKET CHIP WOULD LIST (Gigs audit 3). The chips used to print the scan's "matched"
  // figure — Sydney 298, Tokyo 553, Berlin 1665 — a count of raw event rows before the VIP-package
  // tiers were merged and the past dates dropped, which matched neither the artists nor the dates
  // on the page (pressing Tokyo listed 117). A chip now carries the number of artists pressing it
  // will list, with every other filter that is on still applied; the dates ride its tooltip.
  const mktCount = React.useMemo(() => {
    const m = new Map();
    for (const x of flat) {
      if (seenFilt === "unseen" && seenIds.has(x.a.id)) continue;
      if (!byGenre(x) || !byCity(x) || !byTime(x)) continue;
      let r = m.get(x.e.mkt); if (!r) m.set(x.e.mkt, r = { a: new Set(), n: 0 });
      r.a.add(x.a.id); r.n++;
    }
    return m;
  }, [flat, seenFilt, seenIds, gkey, sub, city, radKm, cityLL, selKey, gran]);
  // routes are opt-in per artist via the row checkboxes (drawing every band at once was a mess —
  // Fuad). Each checked artist's FULL itinerary (within the genre/time filter, all cities) is drawn.
  // HOISTED ABOVE THE EARLY RETURN (2026-09-22): this memo and the page-reset effect below sat
  // under `if (!T) return null` — the latent React #310 the B6 recon flagged. If TOUR data ever
  // transitioned absent→present across renders the hook count would change and the view would
  // crash; check-jsx cannot see it (house rule 14).
  const checkedRoutes = React.useMemo(() => {
    if (!checked.size) return null;
    const byA = new Map();
    for (const x of mapEvents) {
      if (!x.e.ll || !checked.has(x.a.id)) continue;
      if (!byA.has(x.a.id)) byA.set(x.a.id, { id: x.a.id, hue: x.a.hue, pts: [] });
      byA.get(x.a.id).pts.push([(x.e.ll[1] + 180) / 360 * 1000, (90 - x.e.ll[0]) / 180 * 500]);
    }
    return [...byA.values()].filter(r => r.pts.length >= 2);
  }, [mapEvents, checked]);
  // fresh slice or order → back to the first page. Not on mount: a page count read from the URL
  // has to survive it, or Back from an artist lands above where the reader was.
  const limSig = [gkey, sub, city, radKm, selKey, gran, mkt, sortBy, seenFilt].join("|");
  const _limSig = React.useRef(limSig);
  React.useEffect(() => {
    if (_limSig.current === limSig) return;
    _limSig.current = limSig; setLimit(baseLimit);
  }, [limSig]);
  // mirror the filters into the URL (replaceState — no history spam), as Explore and Records do
  const _urlMounted = React.useRef(false);
  const _urlWrote = React.useRef(seed || "");
  React.useEffect(() => {
    if (!_urlMounted.current) { _urlMounted.current = true; if (seed) return; }
    if (!(window.location.hash || "").startsWith("#gigs")) return;
    const p = [];
    if (mkt) p.push("mk=" + encodeURIComponent(mkt));
    if (gkey != null) p.push("g=" + encodeURIComponent(gkey));
    if (sub != null) p.push("s=" + sub);
    if (selKey) p.push("k=" + encodeURIComponent(selKey));
    if (gran !== "m") p.push("gr=" + gran);
    if (city) p.push("c=" + encodeURIComponent(city));
    if (city && radKm) p.push("r=" + radKm);
    if (seenFilt === "unseen") p.push("u=1");
    if (sortBy === "next") p.push("o=next");
    if (!until) p.push("cd=0");
    if (limit > baseLimit) p.push("n=" + limit);
    const target = "#gigs" + (p.length ? "/" + p.join(";") : "");
    try { _urlWrote.current = decodeURIComponent(target.slice(6)); } catch (e) { _urlWrote.current = target.slice(6); }
    if ((window.location.hash || "") !== target) window.history.replaceState(null, "", target);
  }, [mkt, gkey, sub, selKey, gran, city, radKm, seenFilt, sortBy, until, limit]);
  // the hash changed under a mounted page (the Gigs tab pressed again, Back onto another slice, a
  // hand-edited link): take the filters from it. A seed this page wrote itself is not news.
  React.useEffect(() => {
    if ((seed || "") === _urlWrote.current) return;
    const o = gvParseSeed(seed);
    _urlWrote.current = seed || "";
    const n = { mk: o.mk || null, g: o.g || null, s: o.s != null && isFinite(+o.s) ? +o.s : null, k: o.k || null,
      gr: o.gr === "d" || o.gr === "w" ? o.gr : "m", c: o.c || null,
      r: [50, 150, 400].indexOf(+o.r) >= 0 && o.c ? +o.r : 0, u: o.u ? "unseen" : "all", o: o.o === "next" ? "next" : "plays" };
    setMkt(n.mk); setGkey(n.g); setSub(n.s); setSelKey(n.k); setGran(n.gr); setCity(n.c); setRadKm(n.r);
    setSeenFilt(n.u); setSortBy(n.o); setUntil(o.cd !== "0");
    if (n.mk) setMktFocus({ id: n.mk, t: Date.now() });
    // the page count is the link's: mark this slice as already paged so the reset above leaves it
    _limSig.current = [n.g, n.s, n.c, n.r, n.k, n.gr, n.mk, n.o, n.u].join("|");
    setLimit(+o.n > 0 ? +o.n : baseLimit);
  }, [seed]);
  const T = R.TOUR;
  if (!T) return null;
  const hiArt = hi ? artists.find(a => a.id === hi) : null;
  const hiPath = hiArt ? hiArt.events.filter(e => e.ll).map(e => [(e.ll[1] + 180) / 360 * 1000, (90 - e.ll[0]) / 180 * 500]) : null;
  const anyFilt = gkey != null || sub != null || city != null || selKey != null || seenFilt !== "all" || mkt != null;
  const shown = artists.slice(0, limit);
  // days-until chip (trial, Fuad 2026-12-11) — rides the first date from today forward on every
  // row, both sorts. Same local-date framing as the soonest sort above (UTC is wrong until 9am JST).
  const daysTo = (d) => {
    const a = todayStr.split("-"), b = d.split("-");
    return Math.round((new Date(+b[0], +b[1] - 1, +b[2]) - new Date(+a[0], +a[1] - 1, +a[2])) / 864e5);
  };
  const untilTxt = (n) => n < 0 ? "on now" : n === 0 ? "today" : n === 1 ? "tomorrow" : n <= 60 ? `in ${n} days` : `in ${Math.round(n / 30.44)} mo`;
  // 2026-09-22 (audit B6) — the map's per-stop readout. Every dot carries a <title> ("London (GB)
  // · 391 events") and a native tooltip is a HOVER, so a phone could select a city and never read
  // the count it just selected. The foot line under the map already swaps by state, so the selected
  // stop goes there — the same words the tooltip has, in a slot that exists on every device. Not a
  // cursor readout: the 2026-07-12 call against printing cities under the pointer stands; this only
  // names the one stop you deliberately picked, and nothing prints until you pick.
  // Deliberately NOT a useMemo: the nearest hook site is below this component's `if (!T) return
  // null`, and nothing goes under an early return (house rule). It is a single guarded pass over
  // mapEvents that only runs while a stop is actually selected.
  const cityRead = (() => {
    if (!city) return null;
    const i = city.indexOf("|"), cc = city.slice(0, i), name = city.slice(i + 1);
    // byCity, not an exact match, so the readout honours the radius: events AND distinct cities
    // inside the ring, the same slice every other view is showing.
    let n = 0; const within = new Set();
    for (const x of mapEvents) if (byCity(x)) { n++; within.add(x.e.cc + "|" + x.e.city); }
    return { cc, name, n, m: within.size };
  })();
  // the radius ring's map geometry — true km on the equirect projection (both axes are
  // 1000/360 px per degree; east–west stretches by 1/cos(lat), clamped near the poles)
  const radGeo = (city && radKm > 0 && cityLL) ? {
    x: (cityLL[1] + 180) / 360 * 1000, y: (90 - cityLL[0]) / 180 * 500,
    rx: radKm / (111.32 * Math.max(0.2, Math.cos(cityLL[0] * Math.PI / 180))) * (1000 / 360),
    ry: radKm / 110.574 * (500 / 180),
  } : null;
  const chips = [];
  if (selKey) chips.push([selKey, () => setSelKey(null)]);
  if (city) chips.push([city.split("|")[1], () => setCity(null)]);
  if (sub != null) chips.push([(R.SUBS[sub] || {}).name, () => setSub(null)]);
  else if (gkey != null) { const g = cascArts.find(a => a.gkey === gkey); chips.push([g ? g.gname : gkey, () => { setGkey(null); setSub(null); }]); }
  return (
    <section className="gv-sec">
      <div className="gv-label">On tour now · Ticketmaster</div>
      {/* the freshness stamp rides THIS line, pushed right (Fuad 2026-09-14) — it used to sit in
          the market-chip row under the map, where it read as one more chip among the filters. It is
          not a filter, it is provenance for everything below it, so it belongs beside the headline
          count and out of the chip flow. */}
      <div className="gv-title gv-title-split">
        <span>{anyFilt ? <>{artists.length} of {liveCount} artists match.</> : <>{liveCount} artists from your rotation have upcoming dates.</>}</span>
        <span className="gv-tour-fetched">{T.warn ? <>checked {T.checked} · data from {T.fetched}</> : <>checked {T.fetched} · refreshed weekly</>}</span>
      </div>
      {T.warn && (
        <div className="gv-tour-warn" role="status">
          <b>⚠ Tour data may be stale.</b> The last pull ({T.warn.at || T.checked}) looked wrong — {T.warn.reason} Showing the last good data from {T.fetched}.
        </div>
      )}
      <div className="gv-tour-meta">
        {T.markets.map(m => {
          const mc = mktCount.get(m.id), na = mc ? mc.a.size : 0, nd = mc ? mc.n : 0;
          const pick = () => { if (mkt === m.id) { setMkt(null); } else { setMkt(m.id); setMktFocus({ id: m.id, t: Date.now() }); } };
          return (
            <span key={m.id} className="gv-tour-mkt" data-stale={!!m.stale} data-on={mkt === m.id}
              aria-pressed={mkt === m.id} style={{ cursor: "pointer" }} onClick={pick} {...gvKb(pick)}
              title={`${na} artist${na !== 1 ? "s" : ""} with ${nd} date${nd !== 1 ? "s" : ""} within ${m.radiusKm} km of ${m.label}${anyFilt ? ", in the slice picked" : ""} — ${mkt === m.id ? "click to clear" : "click to list them (flies the map there)"}${m.stale ? " · this market returned nothing on the last pull; showing last good data" : ""}${m.id === "tokyo" ? " · Japan dates come from the daily e+/Creativeman concert agent, not Ticketmaster (no Japan inventory there)" : ` · picked from ${fmt(m.scanned)} events scanned`}`}>
              {m.label} <b>{na}</b>{mkt === m.id ? " ✕" : ""}{m.stale ? " ⚠" : ""}
            </span>
          );
        })}
        {chips.map(([lbl, clear], i) => (
          <span key={lbl + i} className="gv-tour-chip" onClick={clear} {...gvKb(clear)}>{lbl} ✕</span>
        ))}
        {anyFilt && (() => {
          const clearAll = () => { setGkey(null); setSub(null); setCity(null); setRadKm(0); setSelKey(null); setSeenFilt("all"); setMkt(null); };
          return <span className="gv-tour-chip gv-tour-chip-all" onClick={clearAll} {...gvKb(clearAll)}>clear all</span>;
        })()}
        {/* pinned right on this row; margin-left:auto rather than a wrapper so it still wraps with
            the rest when the market chips run long */}
        <div className="r-seg r-seg-sm gv-tour-seen">
          {[["all", "all"], ["unseen", "not seen"]].map(([k, l]) => (
            <button key={k} data-on={seenFilt === k} onClick={() => setSeenFilt(k)}
              title={k === "unseen" ? "only artists you have never caught live" : "every artist with upcoming dates"}>{l}</button>
          ))}
        </div>
        {/* list order (Fuad 2026-12-11) — a sort, not a filter: the map, calendar and pills
            ignore it. "Soonest" = each artist's next date in this slice, nearest first. */}
        <div className="r-seg r-seg-sm gv-tour-sortseg">
          {[["plays", "most played"], ["next", "soonest"]].map(([k, l]) => (
            <button key={k} data-on={sortBy === k} onClick={() => setSortBy(k)}
              title={k === "next" ? "order the list by each artist's next upcoming date — whoever takes a stage first, first" : "order the list by your lifetime plays"}>{l}</button>
          ))}
        </div>
        <div className="r-seg r-seg-sm gv-tour-untilseg">
          <button data-on={until} onClick={() => setUntil(u => !u)}
            title="show a 'today / tomorrow / in N days' chip on each artist's next upcoming date">countdown</button>
        </div>
      </div>
      {!tour && <div className="r-mono" style={{ color: "var(--ink-faint)", padding: 16 }}>loading tour dates…</div>}
      {tour && <>
        <div className="r-card gv-tmap-card">
          {/* allEvents is the UNFILTERED pool — the map builds its dot key set from it so a genre
              click moves radii instead of unmounting circles. See the note above dotCities. */}
          <TourMap events={mapEvents} allEvents={pool} city={city} setCity={setCity} hiPath={hiPath} hiHue={hiArt ? hiArt.hue : 40} routes={checkedRoutes} focus={mktFocus} radius={radGeo} narrow={narrow} />
          <div className="gv-tmap-foot">
            <span className="r-mono gv-tmap-hint">{hiArt ? <>tracing <b>{hiArt.name}</b>'s route — dots numbered in date order</>
              : checked.size ? <>mapping <b>{(checkedRoutes || []).length}</b> route{(checkedRoutes || []).length !== 1 ? "s" : ""} — tick artists below to add · <em style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => setChecked(new Set())} {...gvKb(() => setChecked(new Set()))}>clear ✕</em></>
              : cityRead ? <><b>{cityRead.name}</b> ({cityRead.cc}){radKm > 0 ? <> +{radKm} km</> : null} — {cityRead.n} event{cityRead.n !== 1 ? "s" : ""}{radKm > 0 && cityRead.m > 1 ? <> across {cityRead.m} cities</> : null} in this slice · <em style={{ cursor: "pointer", color: "var(--accent)" }} onClick={() => setCity(null)} {...gvKb(() => setCity(null))}>clear ✕</em></>
              : <>where — <span className="r-fine">scroll to zoom · drag to pan · click a city to filter</span><span className="r-coarse">pinch to zoom · drag sideways to pan · tap a city to filter</span> · tick artists below to draw their tour routes</>}</span>
          </div>
          {/* the radius control rides the calendar's head row, in line with the d/w/m seg —
              putting it in the map foot inflated that line whenever a city was picked
              (Fuad 2026-12-11). Still appears only while a city is selected. */}
          <TourCal events={calEvents} gran={gran} setGran={setGran} selKey={selKey} setSelKey={setSelKey} keyOf={keyOf}
            radiusSeg={city ? (
              <div className="r-seg r-seg-sm gv-tour-rad"
                title="widen the city filter to a radius — neighbouring towns' shows count too (the dashed ring on the map)">
                {[[0, "city"], [50, "50 km"], [150, "150 km"], [400, "400 km"]].map(([km, l]) => (
                  <button key={km} data-on={radKm === km} onClick={() => setRadKm(km)}>{l}</button>
                ))}
              </div>
            ) : null} />
        </div>
        <GenreCascade R={R} arts={cascArts} gkey={gkey} sub={sub} setGkey={setGkey} setSub={setSub} />
        <div className="gv-tour">
          {shown.map(a => {
            const known = !!R.byId[a.id];
            const multi = a.events.filter(e => e.ll).length >= 2;   // has a route to draw
            // the row's first-from-today date (identity, not e.d — duplicate dates exist). Under
            // the soonest sort the visible three START here, else the ranking date could hide
            // behind stale rows the weekly feed keeps; stale-only rows keep their full list.
            const upIdx = a.events.findIndex(e => (e.u || e.d) >= todayStr);
            const up = upIdx >= 0 ? a.events[upIdx] : null;
            const evs = sortBy === "next" && upIdx > 0 ? a.events.slice(upIdx) : a.events;
            return (
              <div key={a.id + a.name} className="gv-tour-row" data-hi={hi === a.id} data-checked={checked.has(a.id)}
                onMouseEnter={() => setHi(a.id)} onMouseLeave={() => setHi(null)}>
                <label className="gv-check" title={multi ? "map this artist's tour route on the map above" : "only one mapped date — no route to draw"} onClick={(e) => e.stopPropagation()}>
                  {multi ? <input type="checkbox" checked={checked.has(a.id)} onChange={() => toggleCheck(a.id)} /> : <span className="gv-check-dot" />}
                </label>
                <div className="gv-tour-a" data-link={known} onClick={() => known && go("artist", a.id)} {...gvKb(() => go("artist", a.id), known)}>
                  <GenCover hue={a.hue} name={a.name} size={40} radius={4} />
                  <div style={{ minWidth: 0 }}>
                    {/* the microphone rides with the NAME (Fuad 2026-08-19), not down in the
                        stats line — "have I seen them" is a fact about the artist, and next to
                        the name it can be read straight down the column instead of hunting for
                        it mid-sentence. The count stays in the tooltip; the glyph says the rest. */}
                    <div className={"gv-tile-name" + (a.seen ? " has-mic" : "")}>
                      <span className="gv-tile-nametext">{a.name}</span>
                      {a.seen ? <span className="gv-seen-mic" title={a.seen === 1 ? "seen live once" : `seen live ${a.seen} times`}>🎤</span> : null}
                    </div>
                    <div className="gv-tile-sub">
                      {a.plays > 0 ? `${fmt(a.plays)} plays` : "on your radar"}
                    </div>
                  </div>
                  {a.react ? <span className="gv-react" title="listed as disbanded on MusicBrainz/Wikidata — yet here they are with fresh dates">reactivated</span> : null}
                </div>
                <div className="gv-tour-ev">
                  {evs.slice(0, 3).map((e, i) => (
                    <a key={(e.url || e.d) + i} href={e.url || undefined} target="_blank" rel="noopener noreferrer"
                      onClick={(ev) => ev.stopPropagation()} data-dead={!e.url}
                      data-next={sortBy === "next" && e === up ? "true" : undefined}>
                      {/* date + countdown in one box: display:contents above 700px (the row reads as before); on a
                         phone it stacks, so "in 7 mo" sits under the date instead of taking a column (Fuad 2026-12-17) */}
                      <span className="gv-tour-dw">
                        <span className="gv-tour-d">{gigDate(e.d, false)}</span>
                        {until && e === up ? <span className="gv-tour-until">{untilTxt(daysTo(e.d))}</span> : null}
                      </span>
                      {/* 199 of 3,080 dates carry no venue: the line then starts at the city, not at a comma */}
                      <span className="gv-tour-w">{[e.v, e.city].filter(Boolean).join(", ")}{e.cc ? ` (${e.cc})` : ""}{e.ev && e.ev.toLowerCase().indexOf(a.name.toLowerCase()) < 0 ? ` — ${e.ev}` : ""}</span>
                      {e.st === "want" && <span className="gv-mark-star" title={wantDates.get(e.d) > 1 ? "marked want — but it clashes with another want-show this night" : "marked want"}>{wantDates.get(e.d) > 1 ? "⚡" : "★"}</span>}
                      {e.url ? <span className="gv-tour-out">↗</span> : null}
                    </a>
                  ))}
                  {evs.length > 3 && <div className="gv-tour-more">+{evs.length - 3} more dates</div>}
                </div>
              </div>
            );
          })}
          {!artists.length && <div className="r-mono" style={{ color: "var(--ink-faint)", padding: 18, textAlign: "center" }}>nothing matches this slice — clear a filter.</div>}
        </div>
        {artists.length > baseLimit && (
          <button className="gv-tour-all" onClick={() => setLimit(l => l >= artists.length ? baseLimit : l + 40)}>
            {limit >= artists.length ? "show fewer" : `show ${Math.min(40, artists.length - limit)} more · ${limit} of ${artists.length}`}
          </button>
        )}
        {/* ("Worth a look" — the discover.py co-billing shelf — lived here until 2026-12-11;
            phased out on Fuad's call. tour.discover still rides the payload, unused.) */}
      </>}
    </section>
  );
}

function GigsView({ go, seed }) {
  const R = window.ROTATION, G = R.GIGS;
  // phone width: the long lists page in shorter steps there (Gigs audit 9 — the page was 17,411px
  // tall at 344px, half of it the timeline). Declared above the guard below: it is a hook.
  const narrow = useGvNarrow(700);
  const PG = narrow ? 6 : 12;          // first page of the tile sections
  const NIGHTS_PG = 10;                // nights per page of the timeline, on a phone
  if (!G || !G.gigs || !G.gigs.length) return (
    <div style={{ maxWidth: 720, margin: "60px auto", textAlign: "center", color: "var(--ink-soft)" }}>No attended concerts yet.</div>
  );
  // manual entries can be month-precision ("2026-03", approx:1) → "≈ Mar" instead of a fake day
  const MONS = window.MON;
  const gigDate = (d, noYear) => d.length === 7
    ? "≈ " + MONS[+d.slice(5, 7) - 1] + (noYear ? "" : " " + d.slice(0, 4))
    : noYear ? fmtDate(d).replace(/ (\d{4})$/, "") : fmtDate(d);
  const openArtist = (id) => artistHasPage(id) && go("artist", id);
  const years = [...new Set(G.gigs.map(g => g.year))].sort((a, b) => b - a);
  const span = G.firstGig.slice(0, 4) + "–" + G.lastGig.slice(0, 4);

  // the set of artistIds Fuad has actually STOOD in the crowd for — factored cleanly so a later
  // iteration can hand it to the map filters. Bucket list = his most-played artists NOT in it.
  const seenIds = React.useMemo(() => new Set(G.gigs.map(g => g.artistId)), []);
  // keep each artist's REAL rank in the overall top-artists order (index+1 in R.ARTISTS),
  // not their position within this filtered queue — TON is #5 overall even if 3rd here.
  // all vs ACTIVE (default — no point queueing for Type O Negative, Fuad 2026-07-14)
  const [bucketMode, setBucketMode] = React.useState("active");
  const [bucketShown, setBucketShown] = React.useState(PG);   // expand by +12 per click (Fuad 2026-07-18)
  // YEAR SCRUB (Fuad 2026-08-06) — same control as the Overview map's year slider. null = all
  // time (rank = overall top-artists rank); a year re-ranks the queue by THAT year's plays
  // (a.yp is the sparse per-year map), so "who owned my 2013 and I still never caught them".
  const bucketYears = React.useMemo(() => (R.YEARS || []).map(y => y.year).sort((a, b) => a - b), []);
  const [yrIdx, setYrIdx] = React.useState(null);
  const [yrPlay, setYrPlay] = React.useState(false);
  const bucketYear = yrIdx == null ? null : bucketYears[yrIdx];
  React.useEffect(() => { setBucketShown(PG); }, [bucketMode, bucketYear]);
  React.useEffect(() => {
    if (!yrPlay || !bucketYears.length) return;
    const t = setInterval(() => setYrIdx(i => {
      const n = i == null ? 0 : i + 1;
      if (n >= bucketYears.length) { setYrPlay(false); return bucketYears.length - 1; }
      return n;
    }), 1100);
    return () => clearInterval(t);
  }, [yrPlay, bucketYears]);
  const bucketList = React.useMemo(() => {
    const pool = (R.ARTISTS || [])
      .map((a, idx) => ({ a, rank: idx + 1, plays: a.plays }))
      .filter(e => !seenIds.has(e.a.id))
      .filter(e => bucketMode === "all" || !(e.a.life && e.a.life.ended));
    if (bucketYear == null) return pool;
    // rank within the year is the artist's place among EVERYONE played that year (seen or not) —
    // an unseen act sitting at #3 of 2013 is the point; renumbering 1..n would erase it.
    const y = String(bucketYear);
    const yrRank = new Map();
    (R.ARTISTS || []).filter(a => (a.yp || {})[y] > 0)
      .sort((a, b) => b.yp[y] - a.yp[y])
      .forEach((a, i) => yrRank.set(a.id, i + 1));
    return pool
      .filter(e => (e.a.yp || {})[y] > 0)
      .map(e => ({ a: e.a, rank: yrRank.get(e.a.id), plays: e.a.yp[y] }))
      .sort((x, z) => z.plays - x.plays);
  }, [seenIds, bucketMode, bucketYear]);

  const [seenShown, setSeenShown] = React.useState(PG);   // Seen & loved: expand by +12 per click (Fuad 2026-07-18)
  const [strangeShown, setStrangeShown] = React.useState(PG);   // Passed through: same +12 pager (Fuad 2026-08-20)
  const [nightsShown, setNightsShown] = React.useState(NIGHTS_PG);   // the timeline's pager (phone only)
  // TIME AT CONCERTS — an honest back-of-envelope: songs heard live × ~4.2 min a song.
  const SONG_MIN = 4.2;
  const crowdHours = Math.round(G.songsSeen * SONG_MIN / 60);
  // both are FLOORS (Gigs audit 2): only the sets with a setlist on record have songs to count
  const withSetlist = React.useMemo(() => G.gigs.filter(g => g.songCount > 0).length, []);
  const noSetlist = G.total - withSetlist;
  // ── THE TIMELINE, grouped by night ─────────────────────────────────────────────
  // Acts within a night are ordered by how much you actually play them (lifetime scrobbles),
  // falling back to set length — that's what makes Tool rather than Maple's Pet Dinosaur the
  // face of a 14-act festival day. `place` collapses the venue: one venue → its name, several
  // (stage names on one festival site) → "N stages", plus the city when it's shared.
  const [expandAll, setExpandAll] = React.useState(false);
  const [openDays, setOpenDays] = React.useState({});   // date → open?
  const nights = React.useMemo(() => {
    const m = new Map();
    for (const g of G.gigs) { if (!m.has(g.date)) m.set(g.date, []); m.get(g.date).push(g); }
    return [...m.entries()].map(([date, list]) => {
      const acts = list.slice().sort((a, b) => (b.plays - a.plays) || (b.songCount - a.songCount));
      const venues = [...new Set(acts.map(a => a.venue).filter(Boolean))];
      const cities = [...new Set(acts.map(a => a.city).filter(Boolean))];
      const where = venues.length === 1 ? venues[0] : venues.length > 1 ? `${venues.length} stages` : "";
      return {
        date, year: acts[0].year, acts,
        place: [where, cities.join(" · ")].filter(Boolean).join(" · "),
        songCount: acts.reduce((s, a) => s + a.songCount, 0),
      };
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, []);
  // NIGHTS, NOT SETS (Gigs audit 1). setlist.fm files one row per ACT, so a festival day is a dozen
  // rows; the page called every row a "show" — "235 shows" for 53 nights out, and a festival city
  // reading 43. The night is the unit a person counts in; sets ride beside it wherever they differ.
  const nightsByYear = React.useMemo(() => { const m = {}; for (const n of nights) m[n.year] = (m[n.year] || 0) + 1; return m; }, [nights]);
  const cityRows = React.useMemo(() => {
    const dates = new Map();
    for (const g of G.gigs) { if (!g.city) continue; const k = g.countryCode + "|" + g.city; if (!dates.has(k)) dates.set(k, new Set()); dates.get(k).add(g.date); }
    return G.cityList.map(c => Object.assign({}, c, { nights: (dates.get(c.countryCode + "|" + c.city) || new Set()).size }))
      .sort((a, b) => (b.nights - a.nights) || (b.count - a.count));
  }, []);
  const maxCityNights = Math.max(1, ...cityRows.map(c => c.nights));
  const plural = (n, w) => fmt(n) + " " + w + (n === 1 ? "" : "s");
  // tab: false keeps a row out of the tab order while its night is folded shut
  const GigRow = ({ g, noDate, tab }) => (
    <div className="gv-gig" data-link={artistHasPage(g.artistId)} onClick={() => openArtist(g.artistId)}
      {...gvKb(() => openArtist(g.artistId), artistHasPage(g.artistId) && tab !== false)}>
      <div className="gv-gig-date" title={g.approx ? "approximate — exact day unknown" : undefined}>{noDate ? "" : gigDate(g.date, true)}</div>
      <span className="gv-gig-dot" style={{ background: `oklch(0.68 0.16 ${g.hue})` }} />
      <div className="gv-gig-main">
        <div className="gv-gig-artist">{g.artist}{g.tour ? <span className="gv-gig-tour"> · {g.tour}</span> : null}</div>
        <div className="gv-gig-venue">{g.venue}{g.city ? ` · ${g.city}` : ""}</div>
        {g.knownSongs.length > 0 && (
          // Songs link to their track page exactly as the festival-night row does. knownSongs is
          // built from plays>0 only, so every title here HAS a page (id = artistId~trackSlug).
          // stopPropagation keeps the click off the row's open-artist handler.
          <div className="gv-gig-songs" onClick={(e) => e.stopPropagation()}>
            heard live, in your rotation: {g.knownSongs.map((s, j) => (
              <React.Fragment key={s.title}>{j > 0 ? ", " : ""}
                <b data-link={true} onClick={() => go("track", g.artistId + "~" + R.slug(s.title))}
                  {...gvKb(() => go("track", g.artistId + "~" + R.slug(s.title)), tab !== false)}>{s.title}</b>
              </React.Fragment>
            ))}{g.knownCount > g.knownSongs.length ? ` +${g.knownCount - g.knownSongs.length}` : ""}
          </div>
        )}
      </div>
      <div className="gv-gig-meta">
        {g.plays > 0 ? <span className="gv-gig-plays">{fmt(g.plays)}<small>plays</small></span> : null}
        {g.songCount > 0 ? <span className="gv-gig-set">{g.songCount}<small>songs</small></span> : null}
      </div>
    </div>
  );
  const Tile = ({ a, sub }) => (
    <div className="gv-tile" data-link={artistHasPage(a.artistId)} onClick={() => openArtist(a.artistId)}
      {...gvKb(() => openArtist(a.artistId), artistHasPage(a.artistId))}>
      <GenCover hue={a.hue} name={a.artist} size={40} radius={4} />
      <div style={{ minWidth: 0 }}>
        <div className="gv-tile-name">{a.artist}</div>
        <div className="gv-tile-sub">{sub(a)}</div>
      </div>
    </div>
  );
  return (
    <div className="gv">
      <header className="gv-hero">
        <div className="gv-kicker">Attended · setlist.fm</div>
        {/* Short title, count moved down to the lede (Fuad 2026-08-20) — matching every other
            Rotation page: "Dig through.", "The record shop.", "Every day.". This was the only h1 on
            the site that was a full sentence carrying a number, which is also why its type still read
            as wrong after .gv-h1 was matched to .r-title's metrics in bfaa719. The metrics were half
            of it; the shape of the line was the rest. */}
        {/* "In the crowd." retired (Fuad 2026-09-13) — the kicker above already names the page */}
        <p className="gv-lead">
          <b>{nights.length}</b> nights out — <b>{G.total}</b> sets by {G.artists} artists across {G.cities} cities in {G.countries} countries, {span}.
          {" "}At least {fmt(G.songsSeen)} songs played to you live; <b>{G.inLibrary}</b> of these acts are in your rotation.
        </p>
        <div className="gv-stats">
          {[["nights out", fmt(nights.length)], ["sets", fmt(G.total)], ["artists", fmt(G.artists)], ["songs, at least", fmt(G.songsSeen)]].map(([l, n]) => (
            <div key={l} className="gv-stat"><div className="gv-stat-n">{n}</div><div className="gv-stat-l">{l}</div></div>
          ))}
        </div>
        <div className="gv-crowd-cap">
          {fmt(G.songsSeen)} songs are the {fmt(withSetlist)} sets with a setlist on record · ≈ {fmt(crowdHours)} h of music at ~4 min a song
          {noSetlist > 0 ? <> · the other {fmt(noSetlist)} sets have no setlist, so both figures are floors</> : null}
        </div>
      </header>

      <TourSection go={go} gigDate={gigDate} seed={seed} narrow={narrow} />

      {/* LIVE BUCKET LIST — your most-played artists you've never stood in a crowd for. A queue,
          not a chart: numbered, plays shown, each tile opens the artist page. (seenIds is factored
          so a later pass can dim/route these on the map.) */}
      {/* guarded on ARTISTS, not bucketList — a year with nothing left to catch must still render
          the slider, or the scrub strands you on an empty page with no way back. */}
      {(R.ARTISTS || []).length > 0 && (
        <section className="gv-sec">
          <div className="gv-label">Still to catch</div>
          <div className="gv-title" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <span>{bucketYear == null
              ? "The rotation regulars you've never seen live."
              : `Who owned your ${bucketYear} — and still got away.`}</span>
            <div className="r-seg" style={{ flex: "0 0 auto" }}>
              <button data-on={bucketMode === "active"} onClick={() => setBucketMode("active")}>active</button>
              <button data-on={bucketMode === "all"} onClick={() => setBucketMode("all")}>all</button>
            </div>
          </div>
          <div className="gv-years">
            <button className="gv-play" data-on={yrPlay}
              onClick={() => { if (!yrPlay && (yrIdx == null || yrIdx >= bucketYears.length - 1)) setYrIdx(0); setYrPlay(p => !p); }}>
              {yrPlay ? "❚❚" : "▶"}
            </button>
            <input className="gv-slider" type="range" min="0" max={bucketYears.length} value={yrIdx == null ? 0 : yrIdx + 1}
              onChange={(e) => { setYrPlay(false); const v = +e.target.value; setYrIdx(v === 0 ? null : v - 1); }} />
            <span className="gv-yrlabel">{bucketYear == null ? "all years" : bucketYear}</span>
          </div>
          <div className="gv-bucket">
            {bucketList.slice(0, bucketShown).map(({ a, rank, plays }) => (
              <div key={a.id} className="gv-bucket-row" data-link={artistHasPage(a.id)} onClick={() => openArtist(a.id)}
                {...gvKb(() => openArtist(a.id), artistHasPage(a.id))}>
                <span className="gv-bucket-n">{rank}</span>
                <GenCover hue={a.hue} name={a.name} size={34} radius={4} image={a.thumb || a.image} />
                <div style={{ minWidth: 0 }}>
                  <div className="gv-tile-name">{a.name}</div>
                  <div className="gv-tile-sub">{fmt(plays)} plays{bucketYear == null ? "" : " in " + bucketYear} · never caught</div>
                </div>
              </div>
            ))}
          </div>
          {bucketList.length === 0 && (
            <div className="gv-tile-sub" style={{ padding: "8px 2px" }}>
              You caught everyone you played in {bucketYear}.
            </div>
          )}
          {bucketList.length > PG && (
            <button className="gv-tour-all" onClick={() => setBucketShown(n => n >= bucketList.length ? PG : n + 12)}>
              {bucketShown >= bucketList.length ? "show fewer" : `show 12 more · ${Math.min(bucketShown, bucketList.length)} of ${bucketList.length}`}
            </button>
          )}
        </section>
      )}

      {/* the ledger — of your kept artists: seen · still possible · gone for good · second
          chances (disbanded groups back with dates). caught = seen before they ended. */}
      {G.coverage && (() => {
        const c = G.coverage;
        const openArt = (id) => artistHasPage(id) && go("artist", id);
        const Chip = ({ e, sub, accent }) => (
          <span className="gv-led-chip" data-link={artistHasPage(e[1])} onClick={() => openArt(e[1])} title={`${fmt(e[2])} plays`}
            {...gvKb(() => openArt(e[1]), artistHasPage(e[1]))}>
            {e[0]}{sub ? <small style={accent ? { color: accent } : undefined}> {sub}</small> : null}
          </span>
        );
        // "'19" from a 4-char year. Reactivated chips read "back since 'YY" ONLY when the real comeback
        // year is known; otherwise the honest fallback "split 'YY · back" (the split year explicitly
        // labelled, so it never reads as a years-long reactivation). No known year at all → "reactivated".
        const yy = (y) => (y && String(y).length >= 4) ? `'${String(y).slice(2, 4)}` : "";
        const backSub = (comeback, split) => yy(comeback) ? `back since ${yy(comeback)}`
          : (yy(split) ? `split ${yy(split)} · back` : "reactivated");
        // † for deceased Persons (kind 1) AND bands ended by a member's death (kind 2); year labels it.
        const crossSub = (kind, year) => kind ? (year ? `† ${year}` : (kind === 1 ? "deceased" : "†")) : null;
        return (
          <section className="gv-sec">
            <div className="gv-label">The ledger</div>
            <div className="gv-title">Of your {c.total} rotation artists — who you've caught, and who got away.</div>
            <div className="gv-stats" style={{ maxWidth: 700, gridTemplateColumns: "repeat(4, 1fr)" }}>
              {[["seen live", c.seen, "you stood in their crowd"],
                ["still possible", c.open, "active, or at least not on record as ended"],
                ["gone for good", c.gone, "disbanded or deceased"],
                ["second chances", c.chance, "on record as done — yet back: touring now, or reformed after a breakup"]].map(([l, n, tip]) => (
                <div key={l} className="gv-stat" title={tip}><div className="gv-stat-n">{n}</div><div className="gv-stat-l">{l}</div></div>
              ))}
            </div>
            <div className="gv-led-cols">
              {c.goneList.length > 0 && (
                <div className="gv-led-col gv-led-gone">
                  <div className="gv-led-h">The ones that got away</div>
                  {c.goneList.map(e => <Chip key={e[1]} e={e} sub={e[4] ? crossSub(e[4], e[5] || e[3]) : (e[3] ? `ended ${e[3]}` : "ended")} />)}
                </div>
              )}
              {c.caughtList.length > 0 && (
                <div className="gv-led-col gv-led-caught">
                  <div className="gv-led-h" style={{ color: "oklch(0.72 0.15 150)" }}>Caught them in time</div>
                  {c.caughtList.map(e => (e[5] || e[6])
                    ? <Chip key={e[1]} e={e} accent="oklch(0.72 0.15 150)" sub={backSub(e[5], e[6])} />
                    : <Chip key={e[1]} e={e} sub={e[4] ? crossSub(e[4], e[7] || e[3]) : (e[3] ? `ended ${e[3]}` : "since ended")} />)}
                </div>
              )}
              {c.chanceList.length > 0 && (
                <div className="gv-led-col gv-led-chance">
                  <div className="gv-led-h" style={{ color: "oklch(0.75 0.16 45)" }}>Second chances — the door reopened</div>
                  {c.chanceList.map(e => <Chip key={e[1]} e={e} accent="oklch(0.75 0.16 45)"
                    sub={e[3] ? `next ${e[3]}` : backSub(e[4], e[5])} />)}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {G.seenTop.length > 0 && (
        <section className="gv-sec">
          <div className="gv-label">Seen &amp; loved</div>
          <div className="gv-title">The acts you play the most, live in the room.</div>
          <div className="gv-tiles">
            {G.seenTop.slice(0, seenShown).map(a => <Tile key={a.artistId} a={a} sub={(x) => `${fmt(x.plays)} plays`} />)}
          </div>
          {G.seenTop.length > PG && (
            <button className="gv-tour-all" onClick={() => setSeenShown(n => n >= G.seenTop.length ? PG : n + 12)}>
              {seenShown >= G.seenTop.length ? "show fewer" : `show 12 more · ${Math.min(seenShown, G.seenTop.length)} of ${G.seenTop.length}`}
            </button>
          )}
        </section>
      )}

      {G.preFans.length > 0 && (
        <section className="gv-sec">
          <div className="gv-label">Before you were a fan</div>
          <div className="gv-title">You saw them first — the obsession came later.</div>
          <div className="gv-tiles">
            {G.preFans.map(a => <Tile key={a.artistId} a={a} sub={(x) => `saw ${gigDate(x.date)} · now ${fmt(x.plays)} plays`} />)}
          </div>
        </section>
      )}

      {G.strangers.length > 0 && (
        <section className="gv-sec">
          <div className="gv-label">Passed through</div>
          <div className="gv-title">Caught live — festival stages, support slots — but never in rotation.</div>
          <div className="gv-tiles">
            {G.strangers.slice(0, strangeShown).map(a => (
              <div key={a.artistId} className="gv-tile" style={{ cursor: "default" }}>
                <GenCover hue={a.hue} name={a.artist} size={40} radius={4} />
                <div style={{ minWidth: 0 }}>
                  <div className="gv-tile-name">{a.artist}</div>
                  <div className="gv-tile-sub">{a.city} · {a.songCount} songs</div>
                </div>
              </div>
            ))}
          </div>
          {G.strangers.length > PG && (
            <button className="gv-tour-all" onClick={() => setStrangeShown(n => n >= G.strangers.length ? PG : n + 12)}>
              {strangeShown >= G.strangers.length ? "show fewer" : `show 12 more · ${Math.min(strangeShown, G.strangers.length)} of ${G.strangers.length}`}
            </button>
          )}
        </section>
      )}

      {G.cityList.length > 1 && (
        <section className="gv-sec">
          <div className="gv-label">Where</div>
          <div className="gv-title">The cities that put you in a crowd.</div>
          <div className="gv-cities">
            {cityRows.map(c => (
              <div key={c.countryCode + c.city} id={"gv-city-" + (c.countryCode + "|" + c.city).replace(/[^a-z0-9]/gi, "")} className="gv-city">
                <span className="gv-city-name">{c.city} <small>{c.country}</small></span>
                <div className="gv-city-bar"><i style={{ width: (c.nights / maxCityNights * 100) + "%" }} /></div>
                <span className="gv-city-n">{plural(c.nights, "night")}{c.count > c.nights ? <small> · {plural(c.count, "set")}</small> : null}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* THE TIMELINE — grouped by NIGHT, not by show. 109 shows land on 34 dates; the festival
          days (14 acts across 5 stages, 11 at Saitama, the Open'er and Porto runs) were drowning
          the ordinary gigs. A multi-act night collapses to one card headlining its three
          most-played acts, the rest a click away. Single-act nights render exactly as before. */}
      <section className="gv-sec">
        <div className="gv-label">The timeline</div>
        <div className="gv-title" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span>Every night, newest first.</span>
          <div className="r-seg" style={{ flex: "0 0 auto" }}>
            <button data-on={!expandAll} onClick={() => { setExpandAll(false); setOpenDays({}); }}>compact</button>
            <button data-on={expandAll} onClick={() => setExpandAll(true)}>everything</button>
          </div>
        </div>
        {(() => { const vis = narrow ? nights.slice(0, nightsShown) : nights; return years.filter(y => vis.some(n => n.year === y)).map(y => (
          <div key={y} className="gv-year-block">
            <div className="gv-year">{y}<span>{plural(nightsByYear[y], "night")}{G.byYear[y] > nightsByYear[y] ? " · " + plural(G.byYear[y], "set") : ""}</span></div>
            <div className="gv-gigs">
              {vis.filter(n => n.year === y).map(n => {
                const open = expandAll || !!openDays[n.date];
                // one act that night → the original row, songs and all. Nothing to compact.
                if (n.acts.length === 1) return <GigRow key={n.date} g={n.acts[0]} />;
                const top = n.acts.slice(0, 4), rest = n.acts.length - top.length;
                return (
                  <div key={n.date} className="gv-night" data-open={open}>
                    <div className="gv-gig gv-night-head" data-link={true} aria-expanded={open} onClick={() => setOpenDays(o => ({ ...o, [n.date]: !open }))}
                      {...gvKb(() => setOpenDays(o => ({ ...o, [n.date]: !open })))}>
                      <div className="gv-gig-date" title={n.acts[0].approx ? "approximate — exact day unknown" : undefined}>{gigDate(n.date, true)}</div>
                      <span className="gv-night-dots">
                        {n.acts.slice(0, 4).map((a, i) => <i key={i} style={{ background: `oklch(0.68 0.16 ${a.hue})` }} />)}
                      </span>
                      <div className="gv-gig-main">
                        <div className="gv-gig-artist">
                          {top.map((a, i) => (
                            <React.Fragment key={a.artist + i}>
                              {i > 0 ? <span className="gv-night-sep"> · </span> : null}
                              <span className="gv-night-act" data-link={artistHasPage(a.artistId)}
                                onClick={(e) => { if (artistHasPage(a.artistId)) { e.stopPropagation(); openArtist(a.artistId); } }}
                                {...gvKb(() => openArtist(a.artistId), artistHasPage(a.artistId))}>{a.artist}</span>
                            </React.Fragment>
                          ))}
                          {rest > 0 ? <span className="gv-night-more"> + {rest} more</span> : null}
                        </div>
                        <div className="gv-gig-venue">{n.place}</div>
                        {(() => {
                          // across the day's acts, the songs you most live with (build-side precompute,
                          // plays≥8, top 5). No setlist-level "heard the whole festival" data exists, so
                          // this is your rotation crossed with who you stood in front of. Clicking a
                          // song jumps to its track page (artistSlug~trackSlug, the site convention).
                          const tl = G.topLiveByDate && G.topLiveByDate[n.date];
                          if (!tl || !tl.length) return null;
                          return (
                            <div className="gv-gig-songs gv-night-live" onClick={(e) => e.stopPropagation()}>
                              {/* same-artist songs stack under ONE attribution ("Narcosynthesis,
                                  Beyond Within · Nevermore") — grouped by artist in first-appearance
                                  order, since the plays-sorted list can interleave acts (Fuad 2026-08-16) */}
                              heard live, in your rotation: {(() => {
                                const order = [], byAid = {};
                                for (const row of tl) { if (!byAid[row[2]]) { byAid[row[2]] = []; order.push(row[2]); } byAid[row[2]].push(row); }
                                return order.map((aid, gi) => (
                                  <React.Fragment key={aid}>
                                    {gi > 0 ? ", " : ""}
                                    {byAid[aid].map(([title], j) => (
                                      <React.Fragment key={title}>
                                        {j > 0 ? ", " : ""}
                                        <b data-link={true} onClick={() => go("track", aid + "~" + R.slug(title))} {...gvKb(() => go("track", aid + "~" + R.slug(title)))}>{title}</b>
                                      </React.Fragment>
                                    ))}
                                    <span className="gv-night-live-by"> · {byAid[aid][0][1]}</span>
                                  </React.Fragment>
                                ));
                              })()}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="gv-gig-meta">
                        <span className="gv-gig-plays">{n.acts.length}<small>acts</small></span>
                        {n.songCount > 0 ? <span className="gv-gig-set">{n.songCount}<small>songs</small></span> : null}
                      </div>
                    </div>
                    {/* UNRAVEL (Fuad 2026-09-14: "a transition that unravels to all the individual
                        concerts ... right now it's a bit abrupt"). The list used to be mounted and
                        unmounted on `open`, so a 14-act festival day appeared and vanished in one
                        frame. It now stays mounted and the WRAPPER animates grid-template-rows
                        0fr -> 1fr, which transitions to the content's real height without anyone
                        having to measure it or hard-code a max-height that clips a long day.
                        Each act then fades and slides in on its own small delay, so the day unrolls
                        top to bottom instead of arriving whole. Closing plays it straight back. */}
                    <div className="gv-night-unravel" aria-hidden={!open}>
                      <div className="gv-night-acts">
                        {n.acts.map((g, i) => (
                          <div key={g.artist + i} className="gv-night-act-row" style={{ "--i": Math.min(i, 11) }}>
                            <GigRow g={g} noDate tab={open} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )); })()}
        {narrow && nights.length > NIGHTS_PG && (
          <button className="gv-tour-all" onClick={() => setNightsShown(n => n >= nights.length ? NIGHTS_PG : n + NIGHTS_PG)}>
            {nightsShown >= nights.length ? "show fewer" : `show ${Math.min(NIGHTS_PG, nights.length - nightsShown)} more nights · ${Math.min(nightsShown, nights.length)} of ${nights.length}`}
          </button>
        )}
      </section>

      {/* the pull date alone read as "nothing since": shows after it are entered by hand
          (gigs-manual.json), so the newest night is named too (Gigs audit 8) */}
      <div className="gv-foot">
        Attended shows from your setlist.fm profile, pulled {G.fetched}
        {G.manual > 0 ? <> · {plural(G.manual, "set")} added by hand</> : G.lastGig > G.fetched ? <> · later nights added by hand</> : null}
        {" "}· newest night {gigDate(G.lastGig)}
      </div>

      <style>{`
        /* GigsView renders its own root (not inside .r-view), so it carries the app gutter itself
           — otherwise the page bleeds to the screen edges on mobile (Fuad 2026-07-18). */
        .gv { max-width: 900px; margin: 0 auto; padding: 0 var(--pad); }
        /* hero bottom padding + the first section margin were stacking to ~66px under the crowd caption
           (Fuad 2026-08-20). 26 -> 10 here, and the adjacent-sibling rule below trims only the FIRST
           section so the rhythm between later sections is untouched. */
        /* top padding 12 -> var(--pad): GigsView renders its own root rather than .r-view, so it was
           missing the standard view inset and the Attended kicker sat tight under the header. Matches
           the breathing room above “On tour now” below, and scales down with --pad on mobile.
           (Fuad 2026-09-13) */
        .gv-hero { padding: var(--pad) 2px 10px; }
        .gv-hero + .gv-sec { margin-top: 18px; }
        /* margin-bottom 14px -> 0: that space stood the kicker off the h1, which is retired. The lede
           carries its own 14px top margin, so the pair still breathes. (Fuad 2026-09-13) */
        .gv-kicker { font-family: var(--mono); font-size: 9.5px; letter-spacing: .22em; text-transform: uppercase; color: var(--accent); margin-bottom: 0; }
        /* Metrics copied from .r-title, not approximated (Fuad 2026-08-20: this line read as a
           different font from the rest of Gigs). It was: an h1 with no font-weight declared
           inherits bold, and the serif's bold cut is a visibly different face — .r-title sets
           400. The size/tracking/leading were all slightly off too, so match those as well. */
        .gv-h1 { font-family: var(--serif); font-weight: 400; font-size: clamp(34px, 4.4vw, 58px);
          line-height: 1.02; letter-spacing: -.025em; margin: 0; }
        .gv-h1 em { font-style: italic; }
        /* the accent full stop is styled as .r-title .dot in core, so it needs restating here —
           .gv-h1 is Gigs' own class and inherits none of that. No backticks in this block. */
        .gv-h1 .dot { color: var(--accent); }
        .gv-lead { color: var(--ink-soft); font-size: 15px; line-height: 1.6; margin: 14px 0 0; max-width: 620px; }
        .gv-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 24px; max-width: 560px; }
        .gv-stat { border: 1px solid var(--rule); border-radius: 8px; padding: 14px 12px; }
        .gv-stat-n { font-family: var(--serif); font-size: 26px; font-variant-numeric: tabular-nums; }
        .gv-stat-l { font-family: var(--mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-faint); margin-top: 4px; }
        .gv-sec { margin-top: 40px; }
        .gv-label { font-family: var(--mono); font-size: 9.5px; letter-spacing: .22em; text-transform: uppercase; color: var(--accent); margin-bottom: 8px; }
        .gv-title { font-family: var(--serif); font-style: italic; font-size: 21px; margin-bottom: 16px; }
        /* headline left, freshness stamp hard right on the same baseline. A modifier rather than a
           change to .gv-title, which four other sections share. Wraps rather than crushes on narrow
           screens, and the stamp keeps its mono voice against the serif headline. */
        .gv-title-split { display: flex; align-items: baseline; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; }
        .gv-title-split > .gv-tour-fetched { margin-left: auto; font-style: normal; white-space: nowrap; }
        .gv-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px; }
        .gv-tile { display: flex; gap: 12px; align-items: center; padding: 8px 10px; border: 1px solid var(--rule); border-radius: 6px; transition: border-color .15s; }
        .gv-tile[data-link="true"] { cursor: pointer; }
        .gv-tile[data-link="true"]:hover { border-color: var(--rule-2); }
        .gv-tile-name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        /* a tile has no page of its own to read a cut name on ("Passed through"), so its name wraps */
        .gv-tile > div > .gv-tile-name { white-space: normal; overflow-wrap: anywhere; line-height: 1.25; }
        /* Only the row carrying a mic becomes a flex row. Three other views use .gv-tile-name with
           bare text and rely on the truncation above, so the flex treatment is opt-in rather than
           applied to the class: with ellipsis on the container the glyph sits inside the clipped
           region and disappears on long names — exactly the rows worth marking. */
        .gv-tile-name.has-mic { display: flex; align-items: baseline; gap: 6px; min-width: 0; overflow: visible; }
        .gv-tile-name.has-mic .gv-tile-nametext { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
        .gv-seen-mic { font-size: 11px; flex: none; opacity: .9; cursor: default; }
        .gv-tile-sub { font-size: 11.5px; color: var(--ink-faint); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .gv-cities { display: grid; gap: 8px; max-width: 560px; }
        .gv-city { display: grid; grid-template-columns: 150px 1fr 128px; gap: 12px; align-items: center; }
        .gv-city-name { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .gv-city-name small { color: var(--ink-faint); font-size: 11px; }
        .gv-city-bar { height: 7px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
        .gv-city-bar i { display: block; height: 100%; background: var(--accent); border-radius: 4px; }
        .gv-city-n { font-family: var(--mono); font-size: 10.5px; color: var(--ink-soft); text-align: right; white-space: nowrap; }
        .gv-city-n small { font-size: 9.5px; color: var(--ink-faint); }
        .gv-year-block { margin-bottom: 6px; }
        .gv-year { display: flex; align-items: baseline; gap: 12px; font-family: var(--serif); font-size: 24px; margin: 22px 2px 8px; }
        .gv-year span { font-family: var(--mono); font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-faint); }
        .gv-year::after { content: ""; flex: 1; height: 1px; background: var(--rule); align-self: center; }
        .gv-gigs { display: grid; gap: 2px; }
        .gv-gig { display: grid; grid-template-columns: 88px 10px 1fr auto; gap: 12px; align-items: start; padding: 10px; margin: 0 -10px; border-radius: 6px; transition: background .15s; }
        .gv-gig[data-link="true"] { cursor: pointer; }
        .gv-gig[data-link="true"]:hover { background: var(--bg-3); }
        .gv-gig-date { font-family: var(--mono); font-size: 11px; color: var(--ink-faint); padding-top: 3px; white-space: nowrap; }
        .gv-gig-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 5px; }
        .gv-gig-artist { font-size: 14.5px; font-weight: 600; }
        .gv-gig-tour { font-weight: 400; font-style: italic; color: var(--ink-faint); font-size: 12.5px; }
        .gv-gig-venue { font-size: 12px; color: var(--ink-soft); margin-top: 1px; }
        .gv-gig-songs { font-size: 11.5px; color: var(--ink-faint); margin-top: 5px; line-height: 1.5; }
        .gv-gig-songs b { color: var(--ink-soft); font-weight: 500; }
        /* the clickable affordance keys off data-link, NOT off the festival-night container
           (Fuad 2026-08-19): it used to live on .gv-night-live b, so when single-act rows and
           expanded cluster acts got their track links the titles were clickable but looked
           completely inert — no cursor, no underline, no hover. Both paths share it now. */
        .gv-gig-songs b[data-link] { cursor: pointer; border-bottom: 1px dotted var(--ink-faint); }
        .gv-gig-songs b[data-link]:hover { color: var(--accent); border-bottom-color: var(--accent); }
        .gv-gig-meta { display: flex; gap: 12px; align-items: baseline; text-align: right; }
        .gv-gig-plays, .gv-gig-set { font-family: var(--serif); font-size: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .gv-gig-set { color: var(--ink-soft); }
        .gv-gig-meta small { font-family: var(--mono); font-size: 8px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); margin-left: 4px; }
        /* multi-act night: the collapsed head reads like a gig row, the expanded list nests under
           a rule so a festival stays visibly ONE night rather than dissolving back into the flow */
        .gv-night[data-open="true"] { border-left: 1px solid var(--rule); margin-left: -1px; border-radius: 0; }
        .gv-night-head { cursor: pointer; }
        .gv-night-dots { display: flex; flex-direction: column; gap: 2px; margin-top: 5px; }
        .gv-night-dots i { width: 8px; height: 8px; border-radius: 50%; display: block; }
        .gv-night-act[data-link="true"]:hover { color: var(--accent); }
        .gv-night-sep { color: var(--ink-faint); font-weight: 400; }
        .gv-night-more { font-family: var(--mono); font-size: 10.5px; letter-spacing: .06em; color: var(--accent); font-weight: 400; margin-left: 6px; }
        /* THE UNRAVEL. grid-template-rows 0fr -> 1fr animates to the content's OWN height, so a
           2-act night and a 14-act festival day both open correctly with no measuring and no
           max-height guess that would clip the long ones. The inner element must carry the
           overflow:hidden for the 0fr row to actually clip. */
        .gv-night-unravel { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .42s cubic-bezier(.22,.61,.36,1); }
        .gv-night[data-open="true"] .gv-night-unravel { grid-template-rows: 1fr; }
        .gv-night-unravel > .gv-night-acts { overflow: hidden; min-height: 0; }
        /* closed rows must not be clickable or tab-reachable while they sit at zero height */
        .gv-night-unravel[aria-hidden="true"] { pointer-events: none; }
        /* each act arrives on its own beat — that stagger is what reads as unravelling rather than
           as one block appearing. Index is capped at 11 in the JSX so a long festival day cannot
           run the tail out past the container's own transition. */
        .gv-night-act-row { opacity: 0; transform: translateY(-6px); transition: opacity .3s ease, transform .3s cubic-bezier(.22,.61,.36,1); }
        .gv-night[data-open="true"] .gv-night-act-row { opacity: 1; transform: none; transition-delay: calc(var(--i, 0) * 34ms); }
        @media (prefers-reduced-motion: reduce) {
          .gv-night-unravel, .gv-night-act-row { transition: none; }
          .gv-night[data-open="true"] .gv-night-act-row { transition-delay: 0s; }
        }
        .gv-night-acts { padding-left: 14px; margin-top: 2px; display: grid; gap: 2px; }
        .gv-night-acts .gv-gig-date { display: none; }
        .gv-night-acts .gv-gig { grid-template-columns: 10px 1fr auto; }
        /* festival day: top cross-artist songs you play — the label hedges (no setlist-wide data),
           each song clicks through to its track page */
        .gv-night-live { margin-top: 6px; }   /* link styling now shared, see .gv-gig-songs b[data-link] */
        .gv-night-live-by { color: var(--ink-faint); font-weight: 400; }
        /* year scrub on Still to catch — same control as the Overview map's year slider */
        .gv-years { display: flex; gap: 10px; align-items: center; max-width: 340px; margin: 0 0 12px; }
        .gv-play { font-family: var(--mono); font-size: 11px; letter-spacing: .08em; padding: 5px 11px; border-radius: 999px; border: 1px solid var(--accent); color: var(--accent); background: transparent; cursor: pointer; flex: none; }
        .gv-play[data-on="true"] { background: var(--accent); color: #0c0a08; }
        .gv-slider { flex: 1; min-width: 90px; height: 4px; -webkit-appearance: none; appearance: none; background: var(--bg-3); border-radius: 3px; outline: none; cursor: pointer; }
        .gv-slider::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 15px; height: 15px; border-radius: 50%; background: var(--accent); cursor: pointer; border: 2px solid var(--bg-2); }
        .gv-slider::-moz-range-thumb { width: 15px; height: 15px; border-radius: 50%; background: var(--accent); cursor: pointer; border: 2px solid var(--bg-2); }
        .gv-yrlabel { font-family: var(--mono); font-size: 10px; color: var(--ink-soft); flex: none; min-width: 56px; text-align: right; }
        .gv-foot { margin: 40px 0 20px; font-family: var(--mono); font-size: 10px; color: var(--ink-faint); text-align: center; letter-spacing: .05em; }
        .gv-tour-meta { display: flex; gap: 10px; flex-wrap: wrap; align-items: baseline; margin: -6px 0 14px; }
        /* the row aligns on the baseline, which a segmented control has none worth sharing */
        .gv-tour-seen { margin-left: auto; align-self: center; flex: none; }
        .gv-tour-mkt { font-family: var(--mono); font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--ink-soft); border: 1px solid var(--rule); border-radius: 999px; padding: 3px 10px; cursor: help; }
        .gv-tour-mkt b { color: var(--accent); }
        .gv-tour-mkt[data-stale="true"] { border-color: oklch(0.62 0.16 45 / .6); color: oklch(0.78 0.14 55); }
        .gv-tour-mkt[data-on="true"] { border-color: var(--accent); color: var(--accent); }
        .gv-mark-star { margin-left: 6px; flex: none; }
        .gv-tour-warn { margin: 2px 0 12px; padding: 10px 14px; border-radius: 8px; font-size: 12.5px; line-height: 1.5;
          color: oklch(0.85 0.06 60); background: oklch(0.6 0.13 55 / .12); border: 1px solid oklch(0.62 0.16 55 / .4); }
        .gv-tour-warn b { color: oklch(0.82 0.15 60); }
        .gv-tour-fetched { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); letter-spacing: .05em; }
        .gv-tour { display: grid; gap: 8px; }
        .gv-tour-row { display: grid; grid-template-columns: 22px minmax(190px, 260px) 1fr; gap: 6px 16px; padding: 10px 12px; border: 1px solid var(--rule); border-radius: 8px; align-items: start; }
        .gv-tour-row[data-checked="true"] { border-color: var(--accent-dim); background: var(--accent-bg); }
        .gv-check { display: flex; align-items: center; justify-content: center; padding-top: 3px; cursor: pointer; }
        .gv-check input { width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; }
        .gv-check-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--rule-2); }
        .gv-tour-a { display: flex; gap: 12px; align-items: center; min-width: 0; }
        .gv-tour-a[data-link="true"] { cursor: pointer; }
        .gv-tour-a[data-link="true"]:hover .gv-tile-name { color: var(--accent); }
        .gv-react { font-family: var(--mono); font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase; color: oklch(0.75 0.16 45); border: 1px solid oklch(0.62 0.16 45 / .5); border-radius: 999px; padding: 2px 7px; margin-left: 6px; flex: none; cursor: help; }
        .gv-tour-ev { display: grid; gap: 3px; min-width: 0; padding-top: 2px; }
        .gv-tour-ev a { display: flex; gap: 10px; align-items: baseline; font-size: 12px; color: var(--ink-soft); text-decoration: none; min-width: 0; }
        .gv-tour-ev a:hover { color: var(--accent); }
        .gv-tour-ev a[data-dead="true"] { pointer-events: none; }
        .gv-tour-d { font-family: var(--mono); font-size: 10.5px; color: var(--ink-faint); white-space: nowrap; flex: none; }
        /* wraps instead of ending in an ellipsis nothing could open (Gigs audit 9: 7 rows cut at
           1440px, 41 at 344px) — a long festival billing takes a second line */
        .gv-tour-w { min-width: 0; overflow-wrap: anywhere; }
        .gv-tour-ev a[data-next="true"] .gv-tour-d { color: var(--ink); font-weight: 700; }
        .gv-tour-until { flex: none; font-family: var(--mono); font-size: 9.5px; color: var(--accent); white-space: nowrap; letter-spacing: .04em; }
        .gv-tour-dw { display: contents; }
        .gv-tour-out { flex: none; font-size: 10px; color: var(--ink-faint); }
        .gv-tour-more { font-family: var(--mono); font-size: 9.5px; color: var(--ink-faint); letter-spacing: .06em; }
        .gv-tour-all { margin-top: 12px; font-family: var(--mono); font-size: 10px; letter-spacing: .1em; text-transform: uppercase; background: none; border: 1px solid var(--rule); color: var(--ink-soft); border-radius: 999px; padding: 7px 16px; cursor: pointer; }
        .gv-tour-all:hover { border-color: var(--accent-dim); color: var(--accent); }
        .gv-tour-chip { font-family: var(--mono); font-size: 10px; letter-spacing: .06em; color: var(--accent); border: 1px solid var(--accent-dim); border-radius: 999px; padding: 3px 10px; cursor: pointer; }
        .gv-tour-chip-all { color: var(--ink-faint); border-color: var(--rule); }
        /* city-by-name picker + the radius and sort segs (Fuad 2026-12-11) — picker dressed as a
           chip so the row reads as one family; segs centre themselves off the baseline row the
           same way gv-tour-seen does */
        .gv-tour-rad, .gv-tour-sortseg, .gv-tour-untilseg { align-self: center; flex: none; }
        .gv-tour-row[data-hi="true"] { border-color: var(--rule-2); background: var(--bg-2); }
        /* genre filter — legible pills (sits UNDER the map); a real family unfolds its subgenres */
        .gv-casc { margin: 2px 0 12px; }
        .gv-casc-cap { display: inline-flex; align-items: center; gap: 6px; font-family: var(--mono); font-size: 8.5px;
          color: var(--ink-faint); letter-spacing: .1em; text-transform: uppercase; margin-bottom: 7px;
          background: none; border: 0; padding: 2px 0; cursor: pointer; transition: color .15s; }
        .gv-casc-cap:hover { color: var(--ink-soft); }
        .gv-casc-caret { font-size: 9px; line-height: 1; }
        .gv-gpills { display: flex; flex-wrap: wrap; gap: 6px; }
        .gv-gpills-sub { margin-top: 6px; padding-top: 8px; border-top: 1px dashed var(--rule); }
        .gv-subwrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .34s cubic-bezier(.22,.61,.36,1); }
        .gv-subwrap[data-open] { grid-template-rows: 1fr; }
        .gv-subwrap > .gv-gpills-sub { overflow: hidden; min-height: 0; }
        .gv-subwrap[aria-hidden="true"] { pointer-events: none; }
        /* the pills arrive in sequence — the stagger is what makes it read as unfolding rather than
           as a block being revealed. nth-child rather than a CSS var so Pill needs no new prop; past
           the tenth they share the last delay instead of trailing off the end of the container's own
           transition. */
        .gv-subwrap .gv-gpill { opacity: 0; transform: translateY(-4px);
          transition: opacity .24s ease, transform .24s cubic-bezier(.22,.61,.36,1); }
        .gv-subwrap[data-open] .gv-gpill { opacity: 1; transform: none; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(1) { transition-delay: 0ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(2) { transition-delay: 26ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(3) { transition-delay: 52ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(4) { transition-delay: 78ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(5) { transition-delay: 104ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(6) { transition-delay: 130ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(7) { transition-delay: 156ms; }
        .gv-subwrap[data-open] .gv-gpill:nth-child(n+8) { transition-delay: 182ms; }
        @media (prefers-reduced-motion: reduce) {
          .gv-subwrap, .gv-subwrap .gv-gpill { transition: none; }
          .gv-subwrap[data-open] .gv-gpill { transition-delay: 0s; }
        }
        .gv-gpill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
          border: 1px solid var(--rule); background: none; color: var(--ink-soft); cursor: pointer;
          font-size: 11.5px; transition: border-color .15s, opacity .15s, background .15s; }
        .gv-gpill-dot { width: 8px; height: 8px; border-radius: 2px; background: oklch(0.62 0.15 var(--gh)); flex: none; }
        .gv-gpill-n { font-family: var(--mono); font-size: 9px; color: var(--ink-faint); }
        .gv-gpill[data-sm="true"] { font-size: 10.5px; padding: 3px 9px; }
        .gv-gpill[data-dim="true"] { opacity: .42; }
        .gv-gpill:hover { opacity: 1; border-color: var(--rule-2); }
        .gv-gpill[data-on="true"] { border-color: oklch(0.6 0.14 var(--gh)); background: oklch(0.6 0.14 var(--gh) / .14); color: var(--ink); }
        .gv-gpill[data-on="true"] .gv-gpill-n { color: var(--ink-soft); }
        /* event map + calendar card */
        .gv-tmap-card { padding: 10px 12px 8px; margin-bottom: 10px; }
        .gv-tmap-wrap { position: relative; }
        .gv-tmap-svgwrap { position: relative; }
        .gv-tmap { display: block; width: 100%; height: auto; }
        .gv-tmap-zoom { position: absolute; top: 8px; right: 8px; display: flex; flex-direction: column; gap: 4px; }
        .gv-tmap-zoom button { width: 26px; height: 26px; border-radius: 6px; border: 1px solid var(--rule-2);
          background: var(--panel); color: var(--ink-soft); cursor: pointer; font-size: 15px; line-height: 1;
          display: flex; align-items: center; justify-content: center; }
        .gv-tmap-zoom button:hover { color: var(--accent); border-color: var(--accent-dim); }
        .gv-tmap-empty { padding: 60px 0; text-align: center; color: var(--ink-faint); font-size: 11px; }
        /* NB: no fill here — a CSS fill would override the per-dot genre color set inline */
        /* r and the group opacity join the transition (Fuad 2026-09-14). The r curve is the overview
           map's own IDLE_TR — r .6s cubic-bezier(.3,.8,.3,1) — so a genre click reads the same on
           both maps: bubbles swell and shrink to the new counts instead of cutting. The fisheye in
           useTourMapNav overrides transition inline while the cursor is engaged and restores it on
           reset, so this only governs the idle state. */
        .gv-tmap-hit { transition: opacity .42s cubic-bezier(.3,.8,.3,1); }
        .gv-tmap-dot { fill-opacity: .34; stroke-width: var(--sw0); cursor: pointer; transition: r .6s cubic-bezier(.3,.8,.3,1), fill .5s, fill-opacity .12s, stroke-width .12s; }
        .gv-tmap-dot:hover, .gv-tmap-dot[data-on="true"] { fill-opacity: .72; stroke-width: var(--sw1); }
        /* a city with nothing under the current filter stays mounted at r=0 so it can grow back */
        .gv-tmap-dot[data-empty="true"] { pointer-events: none; }
        /* sits on a bigger dot at this zoom: the big one answers (see onMapClick) */
        .gv-tmap-dot[data-under="true"] { pointer-events: none; fill-opacity: .16; stroke-opacity: .55; }
        @media (prefers-reduced-motion: reduce) {
          .gv-tmap-hit, .gv-tmap-dot { transition: none; }
        }
        .gv-tmap-foot { display: flex; align-items: center; gap: 10px; margin: 4px 2px 10px; flex-wrap: wrap; }
        .gv-tmap-hint { font-size: 8.5px; color: var(--ink-faint); letter-spacing: .05em; flex: 1; min-width: 160px; }
        .gv-routes-btn { flex: none; font-family: var(--mono); font-size: 9.5px; letter-spacing: .06em; padding: 4px 10px;
          border-radius: 999px; border: 1px solid var(--rule); background: none; color: var(--ink-soft); cursor: pointer; }
        .gv-routes-btn:hover { border-color: var(--accent-dim); color: var(--accent); }
        .gv-routes-btn[data-on="true"] { border-color: var(--accent-dim); color: var(--accent); background: var(--accent-bg); }
        .gv-tmap-hint b { color: var(--ink-soft); }
        /* calendar strip — D/W/M buckets, bottom-aligned bars */
        .gv-tcal-head { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
        .gv-tcal-hint { flex: 1; font-size: 8.5px; color: var(--ink-faint); letter-spacing: .05em; }
        .gv-tcal-hint em { font-style: normal; color: var(--accent); cursor: pointer; }
        .gv-tcal-hint b { color: var(--ink-soft); }
        /* columns stretch to the strip's height, so a month with three dates is as easy to hit as
           the tallest one (its bar still stands on the floor: the column is a bottom-aligned flex) */
        .gv-tcal-strip { display: flex; align-items: stretch; gap: 1px; overflow-x: auto; scrollbar-width: thin; padding-bottom: 2px; min-height: 56px; border-radius: 3px; }
        .gv-tcal-strip:focus-visible { outline: 1.5px solid var(--accent-dim); outline-offset: 3px; }
        .gv-tcal-col[data-cur] i { opacity: 1; outline: 1.5px solid var(--accent); outline-offset: 1px; }
        .gv-tcal-hint em[role="button"], .gv-tmap-hint em[role="button"] { border-radius: 3px; }
        .gv-tcal-col { flex: 1 0 8px; min-width: 8px; display: flex; flex-direction: column; align-items: stretch; justify-content: flex-end; cursor: pointer; }
        .gv-tcal-col i { display: block; background: var(--accent); opacity: .55; border-radius: 2px 2px 0 0; transition: opacity .15s; }
        .gv-tcal-col i[data-z="true"] { background: var(--bg-3); opacity: 1; }
        .gv-tcal-col:hover i { opacity: 1; }
        .gv-tcal-col[data-on="true"] i { opacity: 1; outline: 1px solid var(--ink); }
        .gv-tcal-lbl { font-family: var(--mono); font-size: 7.5px; color: var(--ink-faint); white-space: nowrap; height: 12px; overflow: visible; margin-top: 2px; }
        /* the ledger */
        .gv-led-cols { display: grid; grid-template-columns: 1fr 1fr; grid-template-areas: "gone caught" "chance chance"; gap: var(--gap); margin-top: 18px; }
        .gv-led-col.gv-led-gone { grid-area: gone; }
        .gv-led-col.gv-led-caught { grid-area: caught; }
        .gv-led-col.gv-led-chance { grid-area: chance; }
        @media (max-width: 560px) { .gv-led-cols { grid-template-columns: 1fr; grid-template-areas: "gone" "caught" "chance"; } }
        .gv-led-h { font-family: var(--mono); font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-faint); margin-bottom: 10px; }
        .gv-led-chip { display: inline-flex; align-items: baseline; gap: 5px; margin: 0 6px 7px 0; padding: 4px 10px; border: 1px solid var(--rule); border-radius: 999px; font-size: 11.5px; color: var(--ink-soft); }
        .gv-led-chip[data-link="true"] { cursor: pointer; }
        .gv-led-chip[data-link="true"]:hover { color: var(--accent); border-color: var(--accent-dim); }
        .gv-led-chip small { font-family: var(--mono); font-size: 8.5px; color: var(--ink-faint); }
        /* time-at-concerts caption */
        .gv-crowd-cap { margin-top: 10px; font-family: var(--mono); font-size: 9.5px; letter-spacing: .05em; color: var(--ink-faint); }
        /* live bucket list — a numbered queue */
        .gv-bucket { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 8px; }
        .gv-bucket-row { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--rule); border-radius: 6px; transition: border-color .15s; }
        .gv-bucket-row[data-link="true"] { cursor: pointer; }
        .gv-bucket-row[data-link="true"]:hover { border-color: var(--rule-2); }
        .gv-bucket-n { font-family: var(--serif); font-size: 15px; color: var(--ink-faint); width: 20px; flex: none; text-align: right; font-variant-numeric: tabular-nums; }
        /* concert map — city bubbles on the shared equirectangular projection */
        .gv-cmap-wrap { margin: 2px 0 16px; }
        .gv-cmap { display: block; width: 100%; height: auto; border: 1px solid var(--rule); border-radius: 8px; background: var(--panel); overflow: hidden; }
        .gv-cmap-empty { padding: 50px 0; text-align: center; color: var(--ink-faint); font-size: 11px; border: 1px solid var(--rule); border-radius: 8px; }
        .gv-cmap-dot { transition: opacity .2s; }  /* no transform transition — attr-driven transforms + transitions lag/no-op across browsers; rAF already paces it */
        .gv-cmap { cursor: crosshair; }
        .gv-cmap-c { fill-opacity: .78; transition: fill-opacity .15s; }
        .gv-cmap-c:hover { fill-opacity: 1; }
        .gv-cmap-hoverline { font-size: 9.5px; color: var(--ink-faint); letter-spacing: .08em; margin-bottom: 5px; min-height: 13px; }
        .gv-cmap-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
        .gv-cmap-chip { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 10px; border-radius: 999px;
          border: 1px solid var(--rule); background: none; color: var(--ink-soft); cursor: pointer; font-size: 11.5px; transition: border-color .15s, opacity .15s, background .15s; }
        .gv-cmap-chip span { font-family: var(--mono); font-size: 9px; color: var(--ink-faint); }
        .gv-cmap-chip:hover { border-color: var(--rule-2); }
        .gv-cmap-chip[data-on="false"] { opacity: .45; text-decoration: line-through; }
        .gv-cmap-chip[data-on="true"] { border-color: var(--accent-dim); background: var(--accent-bg); color: var(--ink); }
        .gv-cmap-reset { color: var(--accent); border-color: var(--accent-dim); }
        @media (max-width: 700px) {
          .gv-stats { grid-template-columns: 1fr 1fr; }
          .gv-tiles { grid-template-columns: 1fr; }
          .gv-city { grid-template-columns: 96px 1fr 62px; gap: 8px; }
          .gv-city-n small { display: block; }
          /* fingers: a date line, a route tick and a calendar bar were 15–18px targets */
          .gv-tour-ev { gap: 0; }
          .gv-tour-ev a { padding: 7px 0; min-height: 30px; box-sizing: border-box; }
          .gv-check { min-width: 30px; min-height: 30px; padding-top: 0; margin: -4px 0 0 -6px; }
          .gv-check input { width: 18px; height: 18px; }
          .gv-tour-row { grid-template-columns: 26px 1fr; }
          .gv-tcal-col { flex-basis: 24px; min-width: 24px; }   /* fourteen months no longer fit: the strip scrolls sideways, as the week and day views always have */
          .gv-tcal-strip { min-height: 64px; }
          .gv-casc-cap { padding: 9px 0; margin-bottom: 2px; }
          /* with a city picked the head holds the hint, the radius steps and d/w/m: 344px is not
             wide enough for the three in a row (the hint was squeezed to one word a line and the
             d/w/m seg ran off the card) */
          .gv-tcal-head { flex-wrap: wrap; }
          .gv-tcal-hint { flex: 1 0 100%; }
          /* a 4px track with a 28px band around it that takes the finger */
          .gv-slider { box-sizing: content-box; padding: 12px 0; background-clip: content-box; }
          .gv-tour-mkt, .gv-tour-chip { padding: 7px 12px; }
          .gv-gpill { padding: 7px 12px; }
          .gv-led-chip { padding: 7px 11px; }
          .gv-tmap-zoom button { width: 32px; height: 32px; }
          .gv-gig { grid-template-columns: 64px 8px 1fr; }
          .gv-tour-row .gv-tour-ev { grid-column: 2; }
          .gv-tour-dw { display: flex; flex-direction: column; flex: none; gap: 2px; }   /* the countdown under the date, not a column of its own */
          .gv-gig-meta { grid-column: 3; justify-content: flex-start; margin-top: 4px; }
          .gv-gig-date { font-size: 10px; }
          /* nested night rows drop the (hidden) date column, so their meta wraps under col 2 */
          .gv-night-acts .gv-gig { grid-template-columns: 8px 1fr; }
          .gv-night-acts .gv-gig-meta { grid-column: 2; }
          .gv-night-acts { padding-left: 8px; }
        }
      `}</style>
    </div>
  );
}

// ════════════════════════ SEARCH ════════════════════════

// ── THEMES-MODE SEMANTIC LAYER (contract .sptmp/searchbar/CONTRACT.md, ruled by Fuad 2026-11-26) ──
// Lexical theme search measured poor (the "escape" bucket: 36 of its 40 top songs never surfaced),
// so free text is re-ranked by meaning: a quantized MiniLM embeds the QUERY in the browser and we
// take the cosine against build-side vectors of every read (about/sem-vecs.bin).
//
// HARD CONSTRAINT (Fuad): nothing here is eager. semStart() is called from ONE place — the overlay's
// effect on entering Themes mode — and is idempotent, so the ~23 MB model, the ~6.5 MB vectors,
// the vocab and onnxruntime-web are fetched on the first Themes entry of the page's life and then
// live in this module state for the session. Repeat visits hit the HTTP/SW cache (the model fetch
// asks for force-cache; ort + wasm are a pinned, immutable cdnjs path).
//
// PROGRESSIVE ENHANCEMENT: any failure (offline, a 404, a blocked CDN, wasm unsupported) flips
// status to "off" and the overlay simply keeps its lexical results. Nothing awaits this layer.
const SEM_ORT_BASE = "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.31.1/";
const SEM_ORT_SRI = "sha384-tNxIwEqSlcdvKtUte98AsccPbDKM958LBXB/+3BLS42TTihXHKTWgdqPqXI/lot8";   // ort.wasm.min.js 1.31.1
const SEM_MODEL_URL = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/main/onnx/model_quantized.onnx";
// RANK-TIME CALIBRATION (search audit 2026-12-16, tools/render-audit/search.js). Cosine alone
// ranked a long Fable read below a one-line blurb against EVERY query (mean 0.18 vs 0.23), so the
// semantic tier scores each row against its own source class (z-score over the candidate pool),
// adds plays and a step for a theme the query names, and gates on the BEST raw cosine:
//   SEM_NONE   best cosine below it = nothing in the library is close → no rows (nonsense tops out
//              at 0.31–0.35, the weakest real queries in the audit battery sit at 0.41–0.44)
//   SEM_MARGIN a row stays only within this much raw cosine of the best (0.18 was tried first: it
//              gutted the lists — "being a father" 6 rows, a theme word 12 of 40 in its theme;
//              0.28 keeps 40 rows for every battery query and cuts the off-subject tail)
//   SEM_PLAYS  × log10(1 + plays) · SEM_NAMED step for a row filed under a theme the query names
//   SEM_WB_BONUS lexical whole-word bonus, in COSINE units — converted to the z scale by dividing
//              by the row's class spread, so it still weighs what 0.05 of cosine weighs
//   SEM_FLOOR  kept for the scoped (Meaning/Device) tier, where the lexical hit is the gate
const SEM_FLOOR = 0.25, SEM_WB_BONUS = 0.05, SEM_TOP = 40;
const SEM_NONE = 0.38, SEM_MARGIN = 0.28, SEM_PLAYS = 0.6, SEM_NAMED = 1.0, SEM_NAMED_MIN = 20, SEM_CLASS_MIN = 30;
const SEM = { status: "idle", session: null, vocab: null, keys: null, row: null, i8: null, factor: null, dims: 384,
  subs: new Set(), qcache: new Map(), chain: Promise.resolve() };
const semEmit = () => SEM.subs.forEach(f => { try { f(); } catch (e) {} });

// the pure tokenizer rides on ROTATION for testing (sem-wordpiece.js is a plain script loaded
// before the jsx bundles; node's parity check requires the same file).
if (window.ROTATION && window.SEM_WORDPIECE) window.ROTATION.semWordPiece = window.SEM_WORDPIECE.tokenize;

function semEnsureOrt() {
  if (window.ort && window.ort.InferenceSession) return Promise.resolve(window.ort);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = SEM_ORT_BASE + "ort.wasm.min.js";
    s.integrity = SEM_ORT_SRI; s.crossOrigin = "anonymous";
    s.onload = () => (window.ort && window.ort.InferenceSession) ? res(window.ort) : rej(new Error("ort global missing"));
    s.onerror = () => rej(new Error("ort script failed"));
    document.head.appendChild(s);
  });
}
// about/* files get no stage-site ?v= stamp (it stamps top-level .js only), so bust per build the
// way R.loadAboutIndex does: ?v=R.BUILT. The bin's URL inside the meta carries its own md5.
const semBuiltQ = () => { const R = window.ROTATION; return R && R.BUILT ? "?v=" + R.BUILT : ""; };
function semEnsureMeta() {
  return new Promise((res, rej) => {
    const ok = () => window.ROTATION_SEM && window.ROTATION_SEM.keys ? res(window.ROTATION_SEM) : rej(new Error("sem-meta missing"));
    if (window.ROTATION_SEM) return ok();
    const s = document.createElement("script");
    s.src = "about/sem-meta.js" + semBuiltQ();
    s.onload = ok; s.onerror = () => rej(new Error("sem-meta 404"));
    document.head.appendChild(s);
  });
}
// int8 rows stay int8 (6.5 MB, not 26 MB of floats). Dequantize-then-L2-normalize collapses to one
// per-row factor: row_f = q·scale/127, and cos uses row_f/‖row_f‖ = q·(scale/127)/‖q·scale/127‖ —
// so factor[r] = (scale/127)/‖deq row r‖, and cos(query, r) = factor[r]·Σ q_d·query_d. Exact.
function semLoadVecs(meta) {
  return fetch(new URL("about/" + meta.bin, location.href).href).then(r => { if (!r.ok) throw new Error("sem-vecs " + r.status); return r.arrayBuffer(); })
    .then(buf => {
      const dims = meta.dims || 384, n = meta.n || meta.keys.length;
      const i8 = new Int8Array(buf);
      if (i8.length !== n * dims || meta.keys.length !== n) throw new Error("sem-vecs shape mismatch");
      const k = (meta.scale || 1) / 127, factor = new Float32Array(n);
      for (let r = 0; r < n; r++) {
        let ss = 0; const o = r * dims;
        for (let d = 0; d < dims; d++) { const v = i8[o + d] * k; ss += v * v; }
        factor[r] = ss > 0 ? k / Math.sqrt(ss) : 0;
      }
      const row = new Map(); meta.keys.forEach((key, i) => row.set(key, i));
      Object.assign(SEM, { i8, factor, row, keys: meta.keys, dims });
    });
}
function semLoadVocab() {
  return fetch("about/sem-vocab.json" + semBuiltQ()).then(r => { if (!r.ok) throw new Error("sem-vocab " + r.status); return r.json(); })
    .then(v => {
      if (!v || !v.vocab || !window.SEM_WORDPIECE) throw new Error("sem-vocab/tokenizer missing");
      SEM.vocab = v;
      if (window.ROTATION) window.ROTATION.semTokenize = (text) => window.SEM_WORDPIECE.tokenize(text, v, { maxLen: 256 });
    });
}
function semLoadModel() {
  return fetch(SEM_MODEL_URL, { cache: "force-cache", mode: "cors", credentials: "omit" })
    .then(r => { if (!r.ok) throw new Error("model " + r.status); return r.arrayBuffer(); });
}
function semStart() {
  if (SEM.status !== "idle") return;
  SEM.status = "loading"; semEmit();
  const ortP = semEnsureOrt().then(ort => {
    ort.env.wasm.wasmPaths = SEM_ORT_BASE;   // .mjs glue + .wasm from the same pinned directory
    ort.env.wasm.numThreads = 1;             // Pages isn't cross-origin-isolated: no SharedArrayBuffer
    ort.env.wasm.proxy = false;
    return ort;
  });
  const sessP = Promise.all([ortP, semLoadModel()])
    .then(([ort, buf]) => ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ["wasm"], graphOptimizationLevel: "all" }));
  Promise.all([sessP, semEnsureMeta().then(semLoadVecs), semLoadVocab()])
    .then(([session]) => { SEM.session = session; SEM.status = "ready"; semEmit(); })
    .catch(err => { SEM.status = "off"; try { console.warn("[themes] semantic search off — lexical only:", err && err.message); } catch (e) {} semEmit(); });
}
// query → L2-normalized mean-pooled embedding (attention mask is all ones for one unpadded
// sequence, so the masked mean is the plain mean over tokens). Runs are serialized: a wasm
// session does not take concurrent run() calls. Cached per query string for the session.
function semEmbed(text) {
  if (SEM.status !== "ready") return Promise.reject(new Error("semantic not ready"));
  const key = String(text).trim();
  if (SEM.qcache.has(key)) return SEM.qcache.get(key);
  const ort = window.ort;
  const ids = window.SEM_WORDPIECE.tokenize(key, SEM.vocab, { maxLen: 256 }), L = ids.length;
  const T = (fill) => new ort.Tensor("int64", BigInt64Array.from(ids, (v) => BigInt(fill == null ? v : fill)), [1, L]);
  const all = { input_ids: T(), attention_mask: T(1), token_type_ids: T(0) };
  const names = SEM.session.inputNames || Object.keys(all), feeds = {};
  names.forEach(n => { if (all[n]) feeds[n] = all[n]; });
  const p = SEM.chain.then(() => SEM.session.run(feeds)).then(out => {
    const h = (out.last_hidden_state || out[SEM.session.outputNames[0]]).data, D = SEM.dims;
    const v = new Float32Array(D);
    for (let t = 0; t < L; t++) for (let d = 0; d < D; d++) v[d] += h[t * D + d];
    let ss = 0; for (let d = 0; d < D; d++) { v[d] /= L; ss += v[d] * v[d]; }
    const inv = ss > 0 ? 1 / Math.sqrt(ss) : 0; for (let d = 0; d < D; d++) v[d] *= inv;
    return v;
  });
  SEM.chain = p.catch(() => {});
  SEM.qcache.set(key, p);
  p.catch(() => SEM.qcache.delete(key));
  return p;
}
const semCos = (r, qv) => {
  const D = SEM.dims, o = r * D, a = SEM.i8; let s = 0;
  for (let d = 0; d < D; d++) s += a[o + d] * qv[d];
  return s * SEM.factor[r];
};

// index postings: v2+ = delta+base36 strings ("c,9x,2"), v1 = plain int arrays (stale caches).
function semPostings(p) {
  if (Array.isArray(p)) return p;
  if (p == null || p === "") return [];
  const parts = String(p).split(","), out = new Array(parts.length);
  let acc = 0; for (let i = 0; i < parts.length; i++) { acc += parseInt(parts[i], 36); out[i] = acc; }
  return out;
}
// lexical match over an inverted token map (tok, or tokT = means+built only). Every query word
// (len ≥ 3) unions the ids of all index tokens CONTAINING it (substring/prefix typing keeps
// working); words AND together. An id reached through a token EQUAL to a word is a whole-word hit.
function semLexical(T, needle) {
  const words = needle.split(/[^a-z0-9]+/).filter(w => w.length >= 3);
  const wb = new Set();
  if (!words.length || !T) return { ids: new Set(), wb, words };
  let acc = null;
  for (const w of words) {
    const hit = new Set();
    for (const tok in T) {
      if (tok.indexOf(w) < 0) continue;
      const exact = tok === w;
      for (const id of semPostings(T[tok])) { hit.add(id); if (exact) wb.add(id); }
    }
    acc = acc === null ? hit : new Set([...acc].filter(id => hit.has(id)));
    if (!acc.size) break;
  }
  return { ids: acc || new Set(), wb, words };
}

// per-index caches (a reloaded index is a new object, so a WeakMap keyed by it never serves a
// stale list): Fable ids, theme id sets, theme name words + sizes, token frequencies by length.
const SEM_IDXC = new WeakMap();
function semIdxCache(IDX) {
  let c = SEM_IDXC.get(IDX);
  if (!c) { c = { th: new Map() }; SEM_IDXC.set(IDX, c); }
  return c;
}
// a posting list's length without decoding it (delta+base36 string: commas + 1)
const semCount = (p) => {
  if (Array.isArray(p)) return p.length;
  if (!p) return 0;
  const s = String(p); let n = 1;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 44) n++;
  return n;
};
const SEM_STOP = new Set(["the", "and", "for", "with", "from", "self", "into", "about", "that", "this", "song", "songs"]);
function semFableIds(IDX) { const c = semIdxCache(IDX); if (!c.fv) c.fv = new Set(IDX.fv ? semPostings(IDX.fv) : []); return c.fv; }
function semThemeIds(IDX, label) { const c = semIdxCache(IDX); if (!c.th.has(label)) c.th.set(label, new Set(semPostings(IDX.th[label]))); return c.th.get(label); }
// A NAMED THEME: a query word EQUALS a word of a theme label holding ≥ SEM_NAMED_MIN songs
// ("grief" → death & grief, "escape" → freedom & escape, "war" → war & battle). Words of three
// letters count so "war" does; stop-words never ("faith & the occult" is not named by "the").
function semNamedThemes(IDX, needle) {
  if (!IDX || !IDX.th || !needle) return [];
  const c = semIdxCache(IDX);
  if (!c.names) c.names = Object.keys(IDX.th).map(label => ({ label, n: semCount(IDX.th[label]),
    words: label.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !SEM_STOP.has(w)) })).filter(t => t.n >= SEM_NAMED_MIN);
  const qw = new Set(needle.split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !SEM_STOP.has(w)));
  if (!qw.size) return [];
  return c.names.filter(t => t.words.some(w => qw.has(w))).map(t => ({ label: t.label, n: t.n })).sort((a, b) => b.n - a.n);
}
// ONE SONG, ONE ROW: a title with its bracketed / parenthesised parts, a " - …" suffix and its
// punctuation stripped ("Jetpacks Was Yes! (v2.0)" → "jetpacks was yes"). Letters beyond Latin are
// kept, and a title that strips to nothing keeps its folded self (a kana title is not "").
function semTitleFold(fold, title) {
  const t = fold(String(title || ""));
  const s = t.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+-\s.*$/, "").replace(/[^a-z0-9À- ⁰-￿]+/g, " ").trim();
  return s || t;
}
// bounded edit distance (insert / delete / substitute / swap two neighbours = 1 each); anything
// over `max` comes back as max + 1 as soon as a whole row exceeds it.
function semEditDist(a, b, max) {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  let p2 = null, p = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) p[j] = j;
  for (let i = 1; i <= la; i++) {
    const cur = new Array(lb + 1); cur[0] = i; let lo = i;
    for (let j = 1; j <= lb; j++) {
      let v = Math.min(p[j] + 1, cur[j - 1] + 1, p[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      if (p2 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, p2[j - 2] + 1);
      cur[j] = v; if (v < lo) lo = v;
    }
    if (lo > max) return max + 1;
    p2 = p; p = cur;
  }
  return p[lb];
}
// A TYPO STILL FINDS THE SUBJECT: a query word of 5+ letters that is not a token of the lexical
// index is corrected to the most frequent index token within edit distance 1 (2 for 8+ letters),
// only when that candidate clearly dominates (≥ 3× the runner-up's reads, at least 5 reads). A
// word that IS a token is never touched; a query holding an unknown word that cannot be corrected
// is left whole (it reads as not English — "xyzzy plugh" must not be steered onto a real word).
// Pure over (needle, IDX) → { text, fixes: [[from, to]…] } or null.
function semCorrect(needle, IDX) {
  if (!IDX || !IDX.tok || !needle) return null;
  const c = semIdxCache(IDX);
  if (!c.byLen) {
    c.byLen = [];
    for (const tok in IDX.tok) { const L = tok.length; (c.byLen[L] = c.byLen[L] || []).push([tok, semCount(IDX.tok[tok])]); }
  }
  const fixes = [];
  for (const w of needle.split(/[^a-z0-9]+/).filter(Boolean)) {
    if (w.length < 5 || Object.prototype.hasOwnProperty.call(IDX.tok, w) || /[0-9]/.test(w)) continue;
    const maxD = w.length >= 8 ? 2 : 1;
    let pick = null;
    for (let d = 1; d <= maxD && !pick; d++) {
      const cands = [];
      for (let L = w.length - d; L <= w.length + d; L++)
        for (const tf of (c.byLen[L] || [])) if (semEditDist(w, tf[0], d) === d) cands.push(tf);
      if (!cands.length) continue;
      cands.sort((a, b) => b[1] - a[1]);
      if (cands[0][1] >= 5 && (cands.length === 1 || cands[0][1] >= 3 * cands[1][1])) pick = cands[0][0];
      else break;   // several near words and none dominant: do not guess
    }
    if (!pick) return null;
    fixes.push([w, pick]);
  }
  if (!fixes.length) return null;
  let text = needle;
  for (const [a, b] of fixes) text = text.replace(new RegExp("\\b" + a + "\\b"), b);
  return { text, fixes };
}

// THE RESULT PIPELINE (contract §Result pipeline) — pure over its inputs, so the overlay and a
// probe battery run the identical code (exposed as ROTATION.semThemeRank).
//   candidates = all entries → [Fable only] → [bucket] → vof dedupe (by canonical key)
//   · empty query: bucket → by plays; no bucket → nothing (tier "idle")
//   · query, no query vector yet: LEXICAL — tok (or tokT when Meaning/Device is on), whole-word
//     > substring > plays
//   · query + vector: SEMANTIC (reworked 2026-12-16 from the search audit) — cosine over the
//     candidates; best cosine < SEM_NONE → no rows (out.nothing); else rows within SEM_MARGIN of
//     the best, scored z-within-source (Fable / the rest) + 0.6·log10(1+plays) + 1 for a theme
//     the query names (out.named) + the whole-word bonus in z units; Meaning/Device on = the tokT
//     lexical set is a hard filter (floor 0.25 instead of the gate), the same score orders it
//   → canonical dedupe, then one row per artist + stripped title → top 40.
// The query text should already be typo-corrected (semCorrect) — the overlay passes the fixed text.
// Meaning/Device are verified against the entry's own means/built text once its gist shard is
// here (tokT pools both fields, so the index alone can't tell a Meaning hit from a Device hit).
// Fable-only uses the index's `fv` posting list when the build ships one; until then it is read
// off the gist (`has` contains "f" — a Fable read exists; 7,405 of those 7,420 are fv 2). Either
// gist-gated row waits (key returned in `want`) rather than guessing.
// o = { q, fold, src:"all"|"fable", bucket, meaning, device, qVec, slugMap, canonKey:Map, gist(key), IDX?, LLM? }
function semThemeRank(o) {
  const out = { rows: [], tier: "idle", want: [], total: 0, pending: 0, named: [], best: null, nothing: false };
  const IDX = o.IDX !== undefined ? o.IDX : window.ROTATION_ABOUT_INDEX;
  const LLM = o.LLM !== undefined ? o.LLM : window.ROTATION_LLM_ABOUT;
  const slugMap = o.slugMap, gist = o.gist || (() => null), fold = o.fold || (s => s.toLowerCase());
  if (!slugMap || (!IDX && !LLM)) return out;
  const q = (o.q || "").trim(), needle = fold(q);
  const bucket = o.bucket ? String(o.bucket).toLowerCase() : "";
  if (!q && !bucket) return out;
  if (q && needle.length < 3) { out.tier = "short"; return out; }

  let scored = [];   // { key, score, cos?, wb }
  let fableByGist = false, scoped = false, words = [];
  const canon = (k) => (o.canonKey && o.canonKey.get(k)) || k;
  const playsOf = (k) => { const t = slugMap[canon(k)] || slugMap[k]; return t ? t.plays : -1; };
  if (IDX && IDX.keys) {
    scoped = !!(IDX.tokT && (o.meaning || o.device));
    // 1 · filters → candidate ids (null = every entry)
    let cand = null;
    const narrow = (ids) => { const s = new Set(ids); cand = cand ? new Set([...cand].filter(i => s.has(i))) : s; };
    if (o.src === "fable") { if (IDX.fv) narrow(semPostings(IDX.fv)); else fableByGist = true; }
    if (bucket && IDX.th) narrow(semPostings(IDX.th[bucket]));
    // 2 · lexical match
    const lex = q ? semLexical(scoped ? IDX.tokT : IDX.tok, needle) : null;
    if (lex) words = lex.words;
    const keyOf = (id) => IDX.keys[id];
    if (!q) {
      out.tier = "bucket";
      for (const id of (cand || [])) { const k = keyOf(id); if (k) scored.push({ key: k, score: 0, wb: false }); }
    } else if (o.qVec && SEM.status === "ready" && SEM.row) {
      out.tier = "semantic";
      let pool = cand;
      if (scoped) pool = pool ? new Set([...pool].filter(i => lex.ids.has(i))) : lex.ids;
      // a · cosine over every candidate that can be shown (it resolves to a played track)
      const items = [];   // { key, id, cos, wb, plays }
      const visit = (k, id, r) => {
        const p = playsOf(k); if (p < 0) return;
        items.push({ key: k, id, cos: semCos(r, o.qVec), wb: id != null && lex.wb.has(id), plays: p });
      };
      if (pool) { for (const id of pool) { const k = keyOf(id); const r = k ? SEM.row.get(k) : null; if (r != null) visit(k, id, r); } }
      else {
        // no filter: walk the vector rows; whole-word bonus looked up by key → id
        const idOf = o._idOf || new Map(IDX.keys.map((k, i) => [k, i]));
        for (let r = 0; r < SEM.keys.length; r++) { const k = SEM.keys[r]; visit(k, idOf.get(k), r); }
      }
      // b · the gate: the best raw cosine says whether anything is close at all; then only rows
      // within SEM_MARGIN of it stay. The scoped tier keeps the old floor (its lexical hit gates).
      let best = -1; for (const it of items) if (it.cos > best) best = it.cos;
      out.best = best;
      const keepAt = scoped ? SEM_FLOOR : best - SEM_MARGIN;
      if (!scoped && best < SEM_NONE) out.nothing = true;
      else {
        // c · per-source calibration: z-score within the Fable class and within the rest (a
        // class under SEM_CLASS_MIN members, or with no spread, uses the pooled mean and spread)
        const fv = semFableIds(IDX);
        const stat = (l) => { let s = 0; for (const it of l) s += it.cos; const m = l.length ? s / l.length : 0; let v = 0; for (const it of l) v += (it.cos - m) * (it.cos - m); return { m, sd: l.length ? Math.sqrt(v / l.length) : 0, n: l.length }; };
        const fl = [], ol = []; for (const it of items) (it.id != null && fv.has(it.id) ? fl : ol).push(it);
        const all = stat(items), sf = stat(fl), so = stat(ol);
        const okC = (s) => s.n >= SEM_CLASS_MIN && s.sd > 1e-6 ? s : all;
        const cf = okC(sf), co = okC(so);
        // d · a theme the query names: one step for the songs filed under it
        const named = semNamedThemes(IDX, needle); out.named = named;
        const nsets = named.map(t => semThemeIds(IDX, t.label));
        for (const it of items) {
          if (it.cos < keepAt) continue;
          const C = it.id != null && fv.has(it.id) ? cf : co, sd = C.sd > 1e-6 ? C.sd : 1;
          const inNamed = it.id != null && nsets.some(s => s.has(it.id));
          const score = (it.cos - C.m) / sd + SEM_PLAYS * Math.log10(1 + it.plays) + (inNamed ? SEM_NAMED : 0) + (it.wb ? SEM_WB_BONUS / sd : 0);
          scored.push({ key: it.key, score, cos: it.cos, wb: it.wb, named: inNamed });
        }
      }
    } else {
      out.tier = "lexical";
      for (const id of lex.ids) {
        if (cand && !cand.has(id)) continue;
        const k = keyOf(id); if (k) scored.push({ key: k, score: lex.wb.has(id) ? 1 : 0, wb: lex.wb.has(id) });
      }
    }
  } else {
    // dev fallback — no index built, the whole llm-about blob is loaded: scan it (lexical only).
    out.tier = q ? "lexical" : "bucket";
    const wbRe = q ? new RegExp("\\b" + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : null;
    for (const key in LLM) {
      const e = LLM[key];
      if (o.src === "fable" && e.fv !== 2) continue;
      if (bucket && !(e.themes || []).some(t => String(t).toLowerCase() === bucket)) continue;
      if (!q) { scored.push({ key, score: 0, wb: false }); continue; }
      const text = fold([e.haiku, e.sonnet, e.opus, e.fable, e.web].filter(Boolean).join(" · "));
      if (!text.includes(needle)) continue;
      const wb = wbRe.test(text); scored.push({ key, score: wb ? 1 : 0, wb });
    }
  }

  // 3 · order: score, then plays (canonical row's plays)
  scored.forEach(s => { s.plays = playsOf(s.key); });
  scored.sort((a, b) => (b.score - a.score) || (b.plays - a.plays));

  // 4 · walk: vof dedupe (first = best per canonical), gist gates, top 40
  const scopeText = (g) => fold([o.meaning ? g.means : "", o.device ? g.built : ""].filter(Boolean).join(" · "));
  // ONE SONG, ONE ROW: after the canonical-key dedupe, a row whose artist and stripped title
  // (semTitleFold) match an earlier row folds into it — the earlier row keeps its place and its
  // read, and takes the title + plays of whichever version was played most (that is what opens).
  const seen = new Set(), byFold = new Map(), WANT_CAP = 160;
  for (const s of scored) {
    if (out.rows.length >= SEM_TOP) break;
    const ck = canon(s.key);
    if (seen.has(ck)) continue;
    const disp = slugMap[ck] || slugMap[s.key];
    if (!disp) continue;
    const fk = fold(String(disp.artist || "")) + "|" + semTitleFold(fold, disp.title);
    if (byFold.has(fk)) {
      seen.add(ck);
      const j = byFold.get(fk), prev = out.rows[j];
      if (disp.plays > prev.plays) out.rows[j] = Object.assign({}, prev, { title: disp.title, artist: disp.artist, plays: disp.plays });
      continue;
    }
    const g = gist(s.key);
    if (fableByGist || scoped) {
      if (!g) { out.pending++; if (out.want.length < WANT_CAP) out.want.push(s.key); else break; continue; }
      if (fableByGist && String(g.has || "").indexOf("f") < 0) continue;
      if (scoped) { const t = scopeText(g); if (!words.every(w => t.includes(w))) continue; }
    } else if (!g && out.want.length < WANT_CAP) out.want.push(s.key);   // blurb + chips arrive with the shard
    seen.add(ck); byFold.set(fk, out.rows.length);
    out.rows.push({ key: s.key, ck, title: disp.title, artist: disp.artist, plays: disp.plays,
      blurb: (g && (g.haiku || g.web)) || "", themes: (g && g.themes) || [], score: s.score, cos: s.cos, wb: s.wb });
  }
  out.total = scored.length;
  return out;
}

if (window.ROTATION) Object.assign(window.ROTATION, {
  semThemeRank, semEmbed, semStart, semCorrect, semNamedThemes, semStatus: () => SEM.status,
});

function SearchOverlay({ open, onClose, go }) {
  const R = window.ROTATION;
  const [q, setQ] = React.useState("");
  const [ready, setReady] = React.useState(!!window.ROTATION_SEARCH);
  const [mediaReady, setMediaReady] = React.useState(!!window.ROTATION_MEDIA);
  const [sel, setSel] = React.useState(null);
  // mode: "names" (artists/songs/albums by title) | "theme" (songs by what they're ABOUT,
  // over the llm-about blurbs). A toggle keeps the two intents from muddling (Fuad, 2026-07-08).
  const [mode, setMode] = React.useState("names");
  // theme search no longer pulls the whole llm-about blob: it loads the inverted theme index
  // (about/index.js), matches tokens → entry keys, then lazy-loads only the GIST shards holding
  // the matched keys. `indexReady` gates the index; `shardTick` bumps as matched shards land.
  const [indexReady, setIndexReady] = React.useState(!!window.ROTATION_ABOUT_INDEX);
  const [shardTick, bumpShards] = React.useReducer(x => x + 1, 0);
  // Themes-mode controls (contract 2026-11-26): source (all | fable), theme bucket (index `th`
  // label, "" = all), and the Meaning / Device tell scopes (multi-select; index `tokT`).
  const [src, setSrc] = React.useState("all");
  const [bucket, setBucket] = React.useState("");
  const [scopeM, setScopeM] = React.useState(false);
  const [scopeD, setScopeD] = React.useState(false);
  // semantic layer: module state (SEM) + a tick so this overlay re-renders as it loads; qVec is
  // the embedding of the CURRENT query (stale vectors are ignored by comparing qVec.q).
  const [semTick, bumpSem] = React.useReducer(x => x + 1, 0);
  const [qVec, setQVec] = React.useState(null);
  const inputRef = React.useRef(null);

  React.useEffect(() => {
    if (!open) return;
    setQ(""); setSel(null); setMode("names");
    // NB: still fire `done` when the script is ALREADY loaded — another view (the Overview map,
    // calendar, track pages…) may have pulled media-index.js in first, and if we skip the callback
    // the ready flag never flips, leaving slugMap null and Theme search stuck on "reading your
    // library…" forever (Fuad 2026-07-19).
    // audit B2 2026-09-22 (4.3 + 4.4): the local loader honoured the NB above but still had no
    // onerror, so a 404 on either file left the overlay on "reading your library…" forever.
    // ensureShard keeps the NB true by construction — an already-settled shard replays its
    // outcome — and adds the missing half.
    const offs = [
      window.ensureShard("search-index.js", "ROTATION_SEARCH", () => setReady(true)),
      window.ensureShard("media-index.js", "ROTATION_MEDIA", () => setMediaReady(true)),   // albums + songs (big, lazy)
    ];
    setTimeout(() => inputRef.current && inputRef.current.focus(), 40);
    return () => offs.forEach(off => off());
  }, [open]);

  // theme mode pulls in the inverted theme INDEX (about/index.js) on demand — small, not the
  // whole reads blob. Dev fallback (index 404s) loads llm-about.js whole and R.loadAboutIndex's
  // onerror synthesises the blob; either way ROTATION_ABOUT_INDEX or ROTATION_LLM_ABOUT is present.
  React.useEffect(() => {
    if (mode !== "theme") return;
    const R = window.ROTATION;
    // THE LAZY GATE: the semantic assets start loading here — first Themes entry only, once per
    // page life (semStart is a no-op after the first call). Never awaited: lexical stands alone.
    semStart();
    if (window.ROTATION_ABOUT_INDEX) { setIndexReady(true); return; }
    if (R && R.loadAboutIndex) R.loadAboutIndex(() => setIndexReady(true));
  }, [mode]);
  React.useEffect(() => {
    if (!open) return;
    SEM.subs.add(bumpSem);
    return () => { SEM.subs.delete(bumpSem); };
  }, [open]);
  const semStatus = SEM.status;

  // slug-keyed track lookup (artistSlug~trackSlug → {title, artist, plays}) so a blurb key can be
  // resolved to a display row. Built ONCE when the media index lands. The blurb keys are ~7k, so
  // we index only what we need to join against.
  const slugMap = React.useMemo(() => {
    // audit B2 2026-09-22 (4.4): once mediaReady has SETTLED, a missing index means an empty map,
    // not "still loading" — null here is what kept Theme search on "reading your library…".
    const M = window.ROTATION_MEDIA; if (!M) return mediaReady ? {} : null;
    const map = {};
    for (const t of M.tracks) {
      const k = R.slug(M.artists[t[1]]) + "~" + R.slug(t[0]);
      if (!(k in map) || t[2] > map[k].plays) map[k] = { title: t[0], artist: M.artists[t[1]], plays: t[2] };
    }
    return map;
  }, [mediaReady]);

  // accent-insensitive so "americain" finds "à l'américaine", "bjork" finds "Björk", etc.
  //
  // NFD ONLY GETS YOU HALF WAY (Fuad 2026-09-01: "rot should be searchable by just using o instead
  // of ø"). Decomposition splits a base letter from a COMBINING mark — ö becomes o + U+0308, so the
  // strip works. But ø, ł, đ, æ, þ and friends are single indivisible codepoints: the stroke or
  // ligature is part of the glyph, not a mark hung off it, so NFD leaves them untouched and they
  // survive the replace. "rot" therefore never matched "røt".
  // 34 artists were affected, and Polish ł mattered more than ø: Sokół, Słoń, Dawid Podsiadło,
  // Michał Wieczorek and Dwa Sławy were all unreachable by their plain-ASCII spelling.
  // Two-character expansions (æ→ae, ß→ss) are correct for search: the needle is folded the same
  // way, so typing either "aether" or "æther" finds Æther Realm.
  const STROKE_FOLD = { "ø": "o", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "æ": "ae", "œ": "oe",
    "ß": "ss", "ħ": "h", "ŧ": "t", "ı": "i", "ĸ": "k", "ŋ": "n", "ſ": "s" };
  const deAccent = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[øłđðþæœßħŧıĸŋſ]/g, (c) => STROKE_FOLD[c] || c);

  // also match the romanised form of kana names, so "midori" finds ミドリ, "boris" finds ボリス
  const romaMatch = (name, needle) => KANA_RE.test(name) && deAccent(kanaToRomaji(name)).includes(needle);

  // Themes: a typo is corrected against the lexical index BEFORE embedding (semCorrect, search
  // audit 2026-12-16: "lonliness" shared 1 of 40 rows with "loneliness"); the header says so.
  // qEff is the text that is embedded AND ranked.
  const fix = React.useMemo(() => {
    if (mode !== "theme") return null;
    const IDX = window.ROTATION_ABOUT_INDEX, text = q.trim();
    return text.length >= 5 && IDX ? semCorrect(deAccent(text), IDX) : null;
  }, [mode, q, indexReady]);
  const qEff = fix ? fix.text : q.trim();

  // embed the query once semantic is ready (debounced; cached per string in semEmbed). A failed
  // embed just leaves qVec stale → the pipeline stays on the lexical tier for that query.
  React.useEffect(() => {
    if (mode !== "theme" || semStatus !== "ready") return;
    const text = qEff;
    if (text.length < 3) return;
    let live = true;
    const t = setTimeout(() => {
      semEmbed(text).then(v => { if (live) setQVec({ q: text, v }); }).catch(() => {});
    }, 180);
    return () => { live = false; clearTimeout(t); };
  }, [qEff, mode, semStatus]);

  const results = React.useMemo(() => {
    if (!ready || !q.trim()) return [];
    const needle = deAccent(q.trim());
    const starts = [], contains = [];
    for (const row of window.ROTATION_SEARCH) {
      const lo = deAccent(row[0]);
      if (lo.startsWith(needle)) starts.push(row);
      else if (lo.includes(needle) || romaMatch(row[0], needle)) contains.push(row);
      if (starts.length > 60) break;
    }
    return starts.concat(contains).slice(0, 30);
  }, [q, ready]);

  // songs + albums by title (the lazy media index; rows = [title, artistIdx, plays], sorted by plays)
  const media = React.useMemo(() => {
    const M = window.ROTATION_MEDIA;
    if (!q.trim() || !M) return { tracks: [], albums: [] };
    const needle = deAccent(q.trim());
    const scan = (rows) => { const out = []; for (const r of rows) { if (deAccent(r[0]).includes(needle) || romaMatch(r[0], needle)) { out.push(r); if (out.length >= 10) break; } } return out; };
    // Songs resolve THROUGH M.vof (variantRowIdx → canonicalRowIdx, curated `variant` folds in
    // folds.json): a live/remix/caption-title variant keeps its own row for album + track pages,
    // but a search hit on it surfaces — and opens — the canonical, once (2026-11-26: Ocean Grove
    // "Fly Away - Australia's brilliant nu metal band…" listed beside FLY AWAY, opening its own page).
    const vof = M.vof || {};
    const scanTracks = () => {
      const out = [], seen = new Set();
      for (let i = 0; i < M.tracks.length; i++) {
        const r = M.tracks[i];
        if (!(deAccent(r[0]).includes(needle) || romaMatch(r[0], needle))) continue;
        const ci = vof[i] != null ? vof[i] : i;
        if (seen.has(ci)) continue;
        seen.add(ci); out.push(M.tracks[ci]);
        if (out.length >= 10) break;
      }
      return out;
    };
    return { tracks: scanTracks(), albums: scan(M.albums) };
  }, [q, mediaReady]);

  // THEME search — songs by what they're ABOUT (reworked 2026-11-26 to the ruled contract,
  // .sptmp/searchbar/CONTRACT.md). The ranking lives in semThemeRank (module scope, above) so
  // the overlay and a probe battery run one pipeline; this component only feeds it state:
  // the controls, the media join (slugMap + the vof canonical-key map) and the query vector.
  //
  // vof dedupe BY KEY: media-index's `vof` maps variant ROW → canonical ROW (curated `variant`
  // folds), but reads are keyed artistSlug~titleSlug — so lift it to a key → canonical-key map,
  // the same join the names-mode song scan does by row (2026-11-26, Ocean Grove FLY AWAY).
  const canonKey = React.useMemo(() => {
    const M = window.ROTATION_MEDIA; if (!M || !M.vof) return null;
    const kOf = (i) => { const t = M.tracks[i]; return t ? R.slug(M.artists[t[1]]) + "~" + R.slug(t[0]) : null; };
    const m = new Map();
    for (const vi in M.vof) {
      const vk = kOf(+vi), ck = kOf(M.vof[vi]);
      if (vk && ck && vk !== ck) m.set(vk, ck);
    }
    return m;
  }, [mediaReady]);

  // index-derived control data: bucket labels with counts (from `th`), whether the tell scopes
  // exist (`tokT`), and a key → id map for the unfiltered semantic walk. A v2 index has neither
  // th nor tokT → the dropdown and the chips simply don't render.
  const idxInfo = React.useMemo(() => {
    const IDX = window.ROTATION_ABOUT_INDEX;
    if (!IDX || !IDX.keys) return { buckets: [], hasTokT: false, idOf: null };
    const buckets = IDX.th ? Object.keys(IDX.th).map(label => {
      const p = IDX.th[label];
      return { label, n: Array.isArray(p) ? p.length : (p ? String(p).split(",").length : 0) };
    }).filter(b => b.n > 0).sort((a, b) => (b.n - a.n) || a.label.localeCompare(b.label)) : [];
    return { buckets, hasTokT: !!IDX.tokT, idOf: new Map(IDX.keys.map((k, i) => [k, i])) };
  }, [indexReady]);

  const theme = React.useMemo(() => {
    if (mode !== "theme") return null;
    const text = qEff;
    return semThemeRank({
      q: text, fold: deAccent, src, bucket,
      meaning: idxInfo.hasTokT && scopeM, device: idxInfo.hasTokT && scopeD,
      qVec: qVec && qVec.q === text ? qVec.v : null,
      slugMap, canonKey, gist: (k) => (R && R.aboutGist ? R.aboutGist(k) : null), _idOf: idxInfo.idOf,
    });
  }, [mode, qEff, src, bucket, scopeM, scopeD, qVec, slugMap, canonKey, idxInfo, indexReady, shardTick, semTick]);

  // load the gist shards for the keys the walk wants (blurbs, theme chips, and the gist-gated
  // Fable/Meaning/Device checks). shardTick re-runs the pipeline as each shard lands.
  const wantSig = theme && theme.want.length ? theme.want.join("|") : "";
  React.useEffect(() => {
    if (!wantSig || !R || !R.loadAboutFor) return;
    R.loadAboutFor(wantSig.split("|"), bumpShards);
  }, [wantSig]);
  const themeResults = theme ? theme.rows : [];

  // KEYBOARD (both modes): ↓ / ↑ move a selection through the result rows, Enter opens it (the
  // first row when nothing is selected), Escape closes. The selection belongs to one query + mode
  // + controls signature, so any change of those clears it without an effect.
  const navSig = mode + "|" + q + "|" + src + "|" + bucket + "|" + scopeM + "|" + scopeD;
  const [curS, setCurS] = React.useState({ sig: "", i: -1 });
  const cur = curS.sig === navSig ? curS.i : -1;
  const panelRef = React.useRef(null);
  React.useEffect(() => {
    if (cur < 0 || !panelRef.current) return;
    const el = panelRef.current.querySelector('[data-nav="' + cur + '"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  }, [cur, navSig]);

  if (!open) return null;

  const resolveId = (name) => { const s = R.slug(name); if (R.byId[s]) return s; const a = R.idForName && R.idForName(name); if (a) return a; if (R.expById && R.expById[s]) return s; return null; };
  const pick = (row) => {
    const id = resolveId(row[0]);   // kept OR explore (mini) page — only fall back to the blurb if neither
    if (id) { onClose(); go("artist", id); }
    else setSel(sel && sel[0] === row[0] ? null : row);
  };
  // song row → the track's own page (audio DNA + your play history), works for any song
  const pickMedia = (artist, title) => { onClose(); go("track", R.slug(artist) + "~" + R.slug(title)); };
  // album row → the album's own page (works for any album)
  const pickAlbum = (artist, title) => { onClose(); go("album", R.slug(artist) + "~" + R.slug(title)); };

  // theme mode is "ready" once the inverted index is loaded (or, in dev, the whole blob was
  // synthesised as a fallback). Either satisfies the query path.
  const themeReady = indexReady || !!window.ROTATION_ABOUT_INDEX || !!window.ROTATION_LLM_ABOUT;

  // the rows in the order they render: Themes = its rows; Names = Artists → Albums → Songs
  const mArtN = (window.ROTATION_MEDIA && window.ROTATION_MEDIA.artists) || [];
  const nav = mode === "theme"
    ? ((q.trim() || bucket) ? themeResults.map(r => () => pickMedia(r.artist, r.title)) : [])
    : (q.trim() ? [].concat(
        results.map(row => () => pick(row)),
        media.albums.map(row => () => pickAlbum(mArtN[row[1]] || "", row[0])),
        media.tracks.map(row => () => pickMedia(mArtN[row[1]] || "", row[0]))) : []);
  const curI = cur < nav.length ? cur : nav.length - 1;
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!nav.length) return;
      e.preventDefault();
      const i = e.key === "ArrowDown" ? Math.min(nav.length - 1, curI + 1) : Math.max(-1, curI - 1);
      setCurS({ sig: navSig, i });
    } else if (e.key === "Enter" && !e.isComposing) {
      const f = nav[curI >= 0 ? curI : 0];
      if (f) { e.preventDefault(); f(); }
    }
  };
  const navOff = { albums: results.length, tracks: results.length + media.albums.length };

  return (
    <div className="se-veil" onClick={onClose}>
      <div className="se-panel" ref={panelRef} onClick={e => e.stopPropagation()}>
        <div className="se-bar">
          <span className="se-glyph">⌕</span>
          <input ref={inputRef} value={q} onChange={e => { setQ(e.target.value); setSel(null); }} onKeyDown={onKey}
            placeholder={mode === "theme"
              ? (themeReady ? "what are they about — grief, defiance, isolation…" : "loading the reads…")
              : (ready ? "search artists, albums & songs you've played…" : "loading your library…")}
            spellCheck={false} />
          <button className="se-x" onClick={onClose}>esc</button>
        </div>
        <div className="se-modes">
          <button data-on={mode === "names"} onClick={() => { setMode("names"); setSel(null); }}>Names</button>
          <button data-on={mode === "theme"} onClick={() => { setMode("theme"); setSel(null); }}>Themes</button>
          <span className="se-modehint">{mode === "theme"
            ? <>songs by what they're about{semStatus === "loading" && <span className="se-semload" title="fetching the meaning model — word matches show meanwhile"> · loading semantic…</span>}</>
            : "artists · albums · songs"}</span>
        </div>
        {/* THEMES CONTROLS (contract 2026-11-26): [Fable | All] · [theme ▾] · [Meaning] [Device].
            The dropdown needs the index's `th`, the chips its `tokT` — a v2 index renders neither. */}
        {mode === "theme" && (
          <div className="se-ctl">
            <div className="se-seg" role="group" aria-label="read source">
              <button data-on={src === "fable"} onClick={() => setSrc("fable")} title="only songs with a Fable read">Fable</button>
              <button data-on={src === "all"} onClick={() => setSrc("all")} title="every read">All</button>
            </div>
            {/* `th` carries every stored label verbatim (~144, one-off proposals included), so the
                menu lists the established buckets (≥ 5 entries, by count). A rarer label
                is still reachable from a row's theme chip and then shows in the menu while active. */}
            {idxInfo.buckets.length > 0 && (
              <select className="se-sel" data-on={!!bucket} value={bucket} onChange={e => setBucket(e.target.value)} aria-label="theme">
                <option value="">All themes</option>
                {idxInfo.buckets.filter(b => b.n >= 5 || b.label === bucket).map(b => <option key={b.label} value={b.label}>{b.label} · {b.n}</option>)}
              </select>
            )}
            {idxInfo.hasTokT && <>
              <button className="se-chipt" data-on={scopeM} onClick={() => setScopeM(v => !v)} title="match only what the song MEANS (the meaning tell)">Meaning</button>
              <button className="se-chipt" data-on={scopeD} onClick={() => setScopeD(v => !v)} title="match only how the song is BUILT (the device tell)">Device</button>
            </>}
          </div>
        )}
        {mode === "theme" && !q.trim() && !bucket && (
          <div className="se-hint">Pick a theme, or type what a song is about.</div>
        )}
        {mode === "theme" && (q.trim() || bucket) && (
          <div className="se-results" data-tier={theme ? theme.tier : ""} data-q={qEff} data-best={theme && theme.best != null ? theme.best.toFixed(3) : ""}>
            {q.trim() && q.trim().length < 3 && <div className="se-loading">keep typing…</div>}
            {(!themeReady || !slugMap) && (bucket || q.trim().length >= 3) && <div className="se-loading">reading your library…</div>}
            {theme && themeResults.length === 0 && theme.pending === 0 && themeReady && slugMap && (bucket || q.trim().length >= 3) &&
              <div className="se-empty">{q.trim() ? <>No songs read as being about “{q.trim()}”{bucket ? <> under {bucket}</> : null}.</> : <>No songs under {bucket}{src === "fable" ? " with a Fable read" : ""}.</>}</div>}
            {themeResults.length > 0 && (
              <div className="se-group">
                {q.trim() ? <>Songs about “{q.trim()}”</> : <>{bucket} · by plays</>} · {themeResults.length}
                {fix && <span className="se-fix" title={"no read uses the word " + fix.fixes.map(f => "“" + f[0] + "”").join(", ")}> · showing {fix.text}</span>}
                {theme.tier === "semantic" && <span className="se-tier" title="ranked by meaning (semantic match over the reads)">by meaning</span>}
                {theme.tier === "semantic" && theme.named.filter(t => t.label !== bucket).map(t => (
                  <button key={t.label} className="se-named" onClick={() => setBucket(t.label)} title="show only the songs filed under this theme">filed under {t.label} · {fmt(t.n)}</button>
                ))}
              </div>
            )}
            {themeResults.map((r, i) => (
              <div key={"t-" + r.ck} className="se-row se-themerow" data-nav={i} data-cur={i === curI} data-key={r.key} onClick={() => pickMedia(r.artist, r.title)}>
                <GenCover hue={hueOfName(r.artist)} name={r.artist} size={36} radius={3} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="se-name">{r.title} <span className="se-sub" style={{ display: "inline", marginLeft: 4 }}>— {r.artist}</span></div>
                  <div className="se-blurb">{r.blurb}</div>
                  {r.themes.length > 0 && (
                    <div className="se-themes">
                      {r.themes.map(t => {
                        const lo = String(t).toLowerCase();
                        const can = idxInfo.buckets.length > 0;
                        return <span key={t} className="se-theme" data-on={lo === bucket} data-link={can}
                          onClick={can ? (e) => { e.stopPropagation(); setBucket(lo === bucket ? "" : lo); } : undefined}>{t}</span>;
                      })}
                    </div>
                  )}
                </div>
                <span className="se-plays">{fmt(r.plays)}<small>plays</small></span>
              </div>
            ))}
            {theme && theme.pending > 0 && themeResults.length < 40 && <div className="se-loading">reading the tells…</div>}
          </div>
        )}
        {mode === "names" && q.trim() && (() => {
          const mArt = (window.ROTATION_MEDIA && window.ROTATION_MEDIA.artists) || [];
          const nothing = ready && mediaReady && results.length === 0 && media.tracks.length === 0 && media.albums.length === 0;
          return (
          <div className="se-results">
            {nothing && <div className="se-empty">Nothing. You've truly never played “{q.trim()}”.</div>}

            {results.length > 0 && <div className="se-group">Artists</div>}
            {results.map((row, ri) => {
              const [name, plays, first, last, peakYear, peakPlays] = row;
              const inLib = !!R.byId[R.slug(name)];
              const isSel = sel && sel[0] === name;
              return (
                <div key={"a-" + name}>
                  <div className="se-row" data-nav={ri} data-cur={ri === curI} onClick={() => pick(row)}>
                    <GenCover hue={hueOfName(name)} name={name} size={36} radius={3} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="se-name">{name} {inLib && <span className="se-tag">profiled</span>}</div>
                      <div className="se-sub">{first.slice(0, 4)} — {last.slice(0, 4)} · peak {peakYear}</div>
                    </div>
                    <span className="se-plays">{fmt(plays)}<small>plays</small></span>
                  </div>
                  {isSel && (
                    <div className="se-story">
                      You first played <b>{name}</b> on {fmtDate(first)}, last on {fmtDate(last)}.
                      {" "}{fmt(plays)} plays in total — the deepest year was <b>{peakYear}</b> with {fmt(peakPlays)} of them.
                    </div>
                  )}
                </div>
              );
            })}

            {/* section order is Artists → Albums → Songs (Fuad 2026-08-13; songs used to sit second) */}
            {media.albums.length > 0 && <div className="se-group">Albums</div>}
            {media.albums.map((row, i) => { const [title, ai, plays] = row, name = mArt[ai] || "", cover = row[6] || ""; return (
              <div key={"al-" + i} className="se-row" data-nav={navOff.albums + i} data-cur={navOff.albums + i === curI} onClick={() => pickAlbum(name, title)}>
                <GenCover hue={hueOfName(name)} name={title} image={cover} thumb={cover} size={36} radius={3} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="se-name">{title}</div>
                  <div className="se-sub">{name}</div>
                </div>
                <span className="se-plays">{fmt(plays)}<small>plays</small></span>
              </div>); })}

            {media.tracks.length > 0 && <div className="se-group">Songs</div>}
            {media.tracks.map(([title, ai, plays], i) => { const name = mArt[ai] || ""; return (
              <div key={"s-" + i} className="se-row" data-nav={navOff.tracks + i} data-cur={navOff.tracks + i === curI} onClick={() => pickMedia(name, title)}>
                <GenCover hue={hueOfName(name)} name={name} size={36} radius={3} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="se-name">{title}</div>
                  <div className="se-sub">{name}</div>
                </div>
                <span className="se-plays">{fmt(plays)}<small>plays</small></span>
              </div>); })}

            {results.length > 0 && !mediaReady && <div className="se-loading">searching songs & albums…</div>}
          </div>
          );
        })()}
      </div>
      <style>{`
        .se-veil { position: fixed; inset: 0; z-index: 900; background: rgba(8,7,12,.78);
          backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
          display: flex; justify-content: center; align-items: flex-start; padding: 12vh 18px 18px;
          animation: rFade .18s ease; }
        .se-panel { width: 100%; max-width: 600px; background: var(--panel); border: 1px solid var(--rule-2);
          border-radius: 10px; overflow: hidden; box-shadow: 0 30px 80px rgba(0,0,0,.55); }
        .se-bar { display: flex; align-items: center; gap: 12px; padding: 16px 18px; }
        .se-glyph { font-size: 18px; color: var(--ink-faint); }
        .se-bar input { flex: 1; background: transparent; border: 0; outline: 0; color: var(--ink);
          font-family: var(--sans); font-size: 17px; }
        .se-bar input::placeholder { color: var(--ink-faint); }
        .se-modes { display: flex; align-items: center; gap: 6px; padding: 0 18px 12px; }
        .se-modes button { font-family: var(--mono); font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase;
          padding: 5px 12px; border-radius: 999px; border: 1px solid var(--rule); background: transparent;
          color: var(--ink-faint); cursor: pointer; transition: color .12s, border-color .12s; }
        .se-modes button:hover { color: var(--ink); }
        .se-modes button[data-on="true"] { border-color: var(--accent-dim); color: var(--accent); }
        .se-modehint { margin-left: auto; font-family: var(--mono); font-size: 8.5px; letter-spacing: .06em;
          text-transform: uppercase; color: var(--ink-faint); }
        .se-semload { animation: seSemPulse 1.6s ease-in-out infinite; }
        @keyframes seSemPulse { 0%,100% { opacity: .45; } 50% { opacity: 1; } }
        @media (prefers-reduced-motion: reduce) { .se-semload { animation: none; } }
        /* Themes controls row — same pill idiom as .se-modes; wraps to two lines on a phone */
        .se-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 0 18px 12px; }
        .se-seg { display: inline-flex; border: 1px solid var(--rule); border-radius: 999px; overflow: hidden; flex: none; }
        .se-seg button, .se-chipt { font-family: var(--mono); font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase;
          padding: 5px 12px; background: transparent; color: var(--ink-faint); cursor: pointer; transition: color .12s, border-color .12s, background .12s; }
        .se-seg button { border: 0; border-radius: 0; }
        .se-seg button + button { border-left: 1px solid var(--rule); }
        .se-seg button:hover, .se-chipt:hover { color: var(--ink); }
        .se-seg button[data-on="true"] { color: var(--accent); background: var(--accent-bg); }
        .se-chipt { border: 1px solid var(--rule); border-radius: 999px; flex: none; }
        .se-chipt[data-on="true"] { border-color: var(--accent-dim); color: var(--accent); background: var(--accent-bg); }
        .se-sel { font-family: var(--mono); font-size: 9.5px; letter-spacing: .06em; text-transform: uppercase;
          padding: 5px 26px 5px 12px; border-radius: 999px; border: 1px solid var(--rule); background-color: transparent;
          color: var(--ink-faint); cursor: pointer; max-width: 220px; min-width: 0; flex: 0 1 auto; text-overflow: ellipsis;
          -webkit-appearance: none; appearance: none;
          background-image: linear-gradient(45deg, transparent 50%, currentColor 50%), linear-gradient(135deg, currentColor 50%, transparent 50%);
          background-position: right 13px center, right 9px center; background-size: 4px 4px, 4px 4px; background-repeat: no-repeat; }
        .se-sel:hover { color: var(--ink); }
        .se-sel[data-on="true"] { border-color: var(--accent-dim); color: var(--accent); }
        .se-sel option { background: var(--panel); color: var(--ink); text-transform: none; }
        .se-hint { padding: 4px 18px 16px; font-family: var(--serif); font-style: italic; font-size: 13px; color: var(--ink-faint); }
        .se-tier { margin-left: 8px; color: var(--accent); opacity: .8; }
        .se-themes { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
        .se-theme { font-family: var(--mono); font-size: 8.5px; letter-spacing: .04em; color: var(--ink-faint);
          border: 1px solid var(--rule); border-radius: 999px; padding: 1px 7px; white-space: nowrap; }
        .se-theme[data-link="true"] { cursor: pointer; }
        .se-theme[data-link="true"]:hover { color: var(--ink); border-color: var(--rule-2); }
        .se-theme[data-on="true"] { color: var(--accent); border-color: var(--accent-dim); }
        @media (max-width: 520px) { .se-sel { max-width: 100%; flex: 1 1 140px; } .se-modes { flex-wrap: wrap; } }
        .se-blurb { font-family: var(--serif); font-size: 12px; line-height: 1.45; color: var(--ink-soft);
          margin-top: 3px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .se-themerow { align-items: flex-start; }
        .se-themerow .se-plays { margin-top: 2px; }
        .se-x { font-family: var(--mono); font-size: 9px; letter-spacing: .12em; text-transform: uppercase;
          background: var(--bg-3); color: var(--ink-faint); border: 1px solid var(--rule); border-radius: 5px;
          padding: 5px 8px; cursor: pointer; }
        .se-results { max-height: 56vh; overflow-y: auto; border-top: 1px solid var(--rule); padding: 8px; }
        .se-group { font-family: var(--mono); font-size: 8.5px; letter-spacing: .16em; text-transform: uppercase;
          color: var(--ink-faint); padding: 10px 10px 4px; }
        .se-group:first-child { padding-top: 4px; }
        .se-loading { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); padding: 10px; text-align: center; }
        .se-empty { padding: 22px 14px; font-family: var(--serif); font-style: italic; color: var(--ink-soft); }
        .se-row { display: flex; gap: 12px; align-items: center; padding: 9px 10px; border-radius: 6px; cursor: pointer; }
        .se-row:hover { background: var(--bg-3); }
        .se-row[data-cur="true"] { background: var(--bg-3); box-shadow: inset 2px 0 0 var(--accent); }
        .se-fix { text-transform: none; letter-spacing: .04em; color: var(--ink-soft); }
        .se-named { font: inherit; text-transform: none; letter-spacing: .04em; color: var(--ink-soft); background: transparent;
          border: 0; border-bottom: 1px dotted var(--rule-2); padding: 0; margin-left: 8px; cursor: pointer; }
        .se-named:hover { color: var(--accent); border-bottom-color: var(--accent-dim); }
        .se-name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .se-tag { font-family: var(--mono); font-size: 8px; letter-spacing: .12em; text-transform: uppercase;
          color: var(--accent); border: 1px solid var(--accent-dim); border-radius: 4px; padding: 1.5px 5px; margin-left: 7px;
          vertical-align: 2px; }
        .se-sub { font-family: var(--mono); font-size: 10px; color: var(--ink-faint); margin-top: 2px; }
        .se-plays { font-family: var(--serif); font-size: 17px; font-variant-numeric: tabular-nums; flex: none; }
        .se-plays small { font-family: var(--mono); font-size: 8px; letter-spacing: .1em; text-transform: uppercase;
          color: var(--ink-faint); margin-left: 4px; }
        .se-story { margin: 2px 10px 10px 58px; padding: 12px 14px; background: var(--accent-bg);
          border-radius: 6px; font-family: var(--serif); font-size: 13.5px; line-height: 1.55; color: var(--ink-soft); }
        .se-story b { color: var(--ink); font-weight: 600; }
      `}</style>
    </div>
  );
}

Object.assign(window, { StoriesView, SearchOverlay });
