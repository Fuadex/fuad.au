// rotation-lab.jsx — hidden visualisation testbed (#lab)
// Ugly-but-honest novel chart forms on real data.
// Route: #lab — reachable but NOT in NAV. No library deps.

// ─────────────────────────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────────────────────────
const LAB_PANEL = "#110f17";
const LAB_RULE  = "#272235";
const LAB_DIM   = "#a09bb0";
const LAB_FAINT = "#665f78";
const LAB_ACC   = "oklch(0.74 0.13 330)";

function labHue(h) { return `oklch(0.68 0.15 ${h})`; }

const labCard = (title, caption, children, extra) => (
  <div style={{
    background: LAB_PANEL, border: `1px solid ${LAB_RULE}`, borderRadius: 8,
    marginBottom: 28, overflow: "hidden"
  }}>
    <div style={{ padding: "16px 20px 10px", borderBottom: `1px solid ${LAB_RULE}` }}>
      <div style={{ fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".2em",
        textTransform: "uppercase", color: LAB_ACC, marginBottom: 5 }}>{title}</div>
      <div style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 13,
        color: LAB_DIM, lineHeight: 1.5 }}>{caption}</div>
      {extra}
    </div>
    <div style={{ padding: "18px 20px 20px" }}>{children}</div>
  </div>
);

function StubCard({ title, caption, needs }) {
  return labCard(title, caption,
    <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: LAB_FAINT,
      padding: "14px 0", letterSpacing: ".06em" }}>
      ⚠ stub — needs: <b style={{ color: LAB_DIM }}>{needs}</b>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  1. BUMP CHART — top-10 artist rank per year
// ─────────────────────────────────────────────────────────────────
function BumpChart() {
  const R = window.ROTATION;
  if (!R || !R.ERAS || !R.ERAS.length) return <StubCard title="Bump Chart" caption="Top-10 artist rank per year" needs="ROTATION.ERAS" />;

  const eras = R.ERAS.slice().sort((a, b) => a.year - b.year);
  const years = eras.map(e => e.year);

  // collect every artist who appears in any year's top-10
  const artistSet = new Set();
  for (const e of eras) for (const a of (e.top || [])) artistSet.add(a.name);
  const artists = [...artistSet];

  // build rank matrix: ranks[artistName][yearIdx] = rank (1-based) or null
  const ranks = {};
  for (const name of artists) {
    ranks[name] = years.map((y, yi) => {
      const e = eras[yi];
      const idx = (e.top || []).findIndex(a => a.name === name);
      return idx >= 0 ? idx + 1 : null;
    });
  }

  // only keep artists who appear in ≥2 years and were ever in top 5
  const featured = artists.filter(name => {
    const r = ranks[name];
    const present = r.filter(x => x !== null).length;
    const topFive = r.some(x => x !== null && x <= 5);
    return present >= 2 && topFive;
  }).slice(0, 14);

  const W = 680, H = 360;
  const PAD_L = 110, PAD_R = 110, PAD_T = 24, PAD_B = 24;
  const W2 = W - PAD_L - PAD_R;
  const H2 = H - PAD_T - PAD_B;
  const N = 10; // rank slots 1–10

  const xOf = (yi) => PAD_L + (yi / Math.max(years.length - 1, 1)) * W2;
  const yOf = (rank) => PAD_T + ((rank - 1) / (N - 1)) * H2;

  const hueOf = (name) => {
    const a = R.byId && R.byId[R.slug ? R.slug(name) : name];
    return a ? a.hue : window.hashInt(name, 0) % 360;   // core's hash (dedup 2026-07-18)
  };

  return labCard(
    "Bump Chart",
    "Top-10 artist rank per year — rank crossings show obsessions that a streamgraph area buries.",
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", overflow: "visible" }}>
      {/* grid lines */}
      {[1,2,3,4,5,6,7,8,9,10].map(r => (
        <line key={r} x1={PAD_L} x2={W - PAD_R} y1={yOf(r)} y2={yOf(r)}
          stroke={LAB_RULE} strokeWidth="1" />
      ))}
      {/* year labels */}
      {years.map((y, yi) => (
        <text key={y} x={xOf(yi)} y={PAD_T - 8} fill={LAB_FAINT} fontSize="9"
          fontFamily="var(--mono)" textAnchor="middle">{y}</text>
      ))}
      {/* rank labels left */}
      {[1,3,5,7,10].map(r => (
        <text key={r} x={PAD_L - 8} y={yOf(r) + 3.5} fill={LAB_FAINT} fontSize="8"
          fontFamily="var(--mono)" textAnchor="end">#{r}</text>
      ))}
      {/* lines per artist */}
      {featured.map(name => {
        const r = ranks[name];
        const hue = hueOf(name);
        const col = labHue(hue);
        // build segments between consecutive non-null points
        const segs = [];
        let prev = null;
        for (let i = 0; i < years.length; i++) {
          if (r[i] !== null) {
            if (prev !== null) segs.push([prev, i]);
            prev = i;
          } else { prev = null; }
        }
        return (
          <g key={name}>
            {segs.map(([a, b], si) => (
              <line key={si} x1={xOf(a)} y1={yOf(r[a])} x2={xOf(b)} y2={yOf(r[b])}
                stroke={col} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
            ))}
            {r.map((rank, yi) => rank !== null
              ? <circle key={yi} cx={xOf(yi)} cy={yOf(rank)} r="3.5" fill={col} />
              : null
            )}
            {/* label at first and last occurrence */}
            {(() => {
              const first = r.findIndex(x => x !== null);
              const last = r.reduce((acc, x, i) => x !== null ? i : acc, -1);
              const nodes = [];
              if (first >= 0 && first === 0) {
                nodes.push(
                  <text key="lf" x={PAD_L - 12} y={yOf(r[first]) + 3.5}
                    fill={col} fontSize="9" fontFamily="var(--mono)" textAnchor="end">
                    {name.length > 16 ? name.slice(0, 15) + "…" : name}
                  </text>
                );
              }
              if (last >= 0 && last === years.length - 1) {
                nodes.push(
                  <text key="ll" x={W - PAD_R + 10} y={yOf(r[last]) + 3.5}
                    fill={col} fontSize="9" fontFamily="var(--mono)" textAnchor="start">
                    {name.length > 16 ? name.slice(0, 15) + "…" : name}
                  </text>
                );
              }
              return nodes;
            })()}
          </g>
        );
      })}
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────
//  2. SPIRAL TIME PLOT — one ring per year, weeks as angle
// ─────────────────────────────────────────────────────────────────
function SpiralPlot() {
  const D = window.ROTATION_DAYS;
  if (!D) return (
    <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: LAB_FAINT, letterSpacing: ".06em" }}>
      Loading day-series…
    </div>
  );

  // aggregate days → weeks (7-day buckets from day 0 = Mon of start week)
  const startDate = new Date(D.start + "T00:00:00Z");
  const counts = D.counts;

  // build weeks: group days into ISO weeks by year
  // dayIdx 0 = D.start
  const weeks = {}; // year → array of 52+ weekly sums
  for (let i = 0; i < counts.length; i++) {
    const d = new Date(startDate.getTime() + i * 86400000);
    const y = d.getUTCFullYear();
    // week of year 0-51
    const jan1 = Date.UTC(y, 0, 1);
    const dow = new Date(jan1).getUTCDay();
    const w = Math.floor((d.getTime() - jan1) / 86400000 + ((dow + 6) % 7)) / 7 | 0;
    const wk = Math.min(w, 51);
    if (!weeks[y]) weeks[y] = new Array(52).fill(0);
    weeks[y][wk] += counts[i];
  }

  const years = Object.keys(weeks).map(Number).sort();
  const allVals = Object.values(weeks).flatMap(arr => arr);
  const globalMax = Math.max(...allVals, 1);

  const SIZE = 500;
  const CX = SIZE / 2, CY = SIZE / 2;
  const INNER = 36, RING = 14, GAP = 2;

  const angleOf = (wk) => (wk / 52) * Math.PI * 2 - Math.PI / 2;

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width="100%" style={{ display: "block", maxWidth: 500, margin: "0 auto" }}>
      {years.map((y, yi) => {
        const r0 = INNER + yi * (RING + GAP);
        const r1 = r0 + RING - 1;
        const arr = weeks[y];
        const hue = 180 + yi * 22;
        return (
          <g key={y}>
            {arr.map((v, wk) => {
              const a0 = angleOf(wk);
              const a1 = angleOf(wk + 1) - 0.01;
              const int = v / globalMax;
              if (int < 0.01) return null;
              const x1a = CX + Math.cos(a0) * r0, y1a = CY + Math.sin(a0) * r0;
              const x1b = CX + Math.cos(a0) * r1, y1b = CY + Math.sin(a0) * r1;
              const x2a = CX + Math.cos(a1) * r1, y2a = CY + Math.sin(a1) * r1;
              const x2b = CX + Math.cos(a1) * r0, y2b = CY + Math.sin(a1) * r0;
              return (
                <path key={wk}
                  d={`M${x1a.toFixed(1)} ${y1a.toFixed(1)} L${x1b.toFixed(1)} ${y1b.toFixed(1)} L${x2a.toFixed(1)} ${y2a.toFixed(1)} L${x2b.toFixed(1)} ${y2b.toFixed(1)} Z`}
                  fill={`oklch(${0.3 + int * 0.52} 0.18 ${hue})`}
                  opacity={0.55 + int * 0.45}
                />
              );
            })}
            {/* year label at 9-o'clock */}
            {(() => {
              const rm = r0 + RING / 2;
              return (
                <text x={CX - rm - 2} y={CY + 3.5} fill={`oklch(0.62 0.12 ${hue})`}
                  fontSize="7.5" fontFamily="var(--mono)" textAnchor="end">{y}</text>
              );
            })()}
          </g>
        );
      })}
      {/* month spokes */}
      {[0,1,2,3,4,5,6,7,8,9,10,11].map(m => {
        const frac = m / 12;
        const a = frac * Math.PI * 2 - Math.PI / 2;
        const outerR = INNER + years.length * (RING + GAP) + 6;
        const months = window.MON;
        return (
          <g key={m}>
            <line x1={CX + Math.cos(a) * INNER} y1={CY + Math.sin(a) * INNER}
              x2={CX + Math.cos(a) * outerR} y2={CY + Math.sin(a) * outerR}
              stroke={LAB_RULE} strokeWidth="0.7" />
            <text x={CX + Math.cos(a) * (outerR + 11)} y={CY + Math.sin(a) * (outerR + 11) + 3}
              fill={LAB_FAINT} fontSize="8" fontFamily="var(--mono)" textAnchor="middle">{months[m]}</text>
          </g>
        );
      })}
    </svg>
  );
}

function SpiralWrapper() {
  const [ready, setReady] = React.useState(!!window.ROTATION_DAYS);
  // audit B2 2026-09-22: this one was id-LESS while RidgeWrapper below used "lab-day-series-js",
  // and both render in the same pass — a genuine same-render double request for day-series.js.
  // One canonical tag ends it.
  React.useEffect(() => window.ensureShard("day-series.js", "ROTATION_DAYS", () => setReady(true)), []);
  return labCard(
    "Spiral Time Plot",
    "One ring per year, angle = week-of-year, ring thickness = plays that week — seasonal alignment becomes visible as radial spokes.",
    ready ? <SpiralPlot /> : <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: LAB_FAINT, letterSpacing: ".06em" }}>Loading day-series…</div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  3. RIDGELINE / JOYPLOT — play-share per month across years
// ─────────────────────────────────────────────────────────────────
function RidgeLine() {
  const R = window.ROTATION;
  if (!R || !R.ERAS) return <StubCard title="Ridgeline" caption="Month-of-year profile per year" needs="ROTATION.ERAS" />;

  const D = window.ROTATION_DAYS;
  if (!D) return (
    <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: LAB_FAINT }}>Loading day-series…</div>
  );

  // aggregate monthly totals per year from day-series
  const startDate = new Date(D.start + "T00:00:00Z");
  const yearMonths = {}; // year → months[0..11]
  for (let i = 0; i < D.counts.length; i++) {
    const d = new Date(startDate.getTime() + i * 86400000);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    if (!yearMonths[y]) yearMonths[y] = new Array(12).fill(0);
    yearMonths[y][m] += D.counts[i];
  }

  const years = Object.keys(yearMonths).map(Number).sort();
  const MONTHS = ["J","F","M","A","M","J","J","A","S","O","N","D"];
  const W = 620, RIDGE_H = 44, PAD_L = 44, PAD_R = 12, PAD_TOP = 14;
  const totalH = PAD_TOP + years.length * (RIDGE_H * 0.58) + RIDGE_H;

  // normalise each year to its own max (shape comparison not volume)
  const profiles = years.map(y => {
    const arr = yearMonths[y];
    const mx = Math.max(...arr, 1);
    return arr.map(v => v / mx);
  });

  const xOf = (m) => PAD_L + (m / 11) * (W - PAD_L - PAD_R);
  const yBase = (yi) => PAD_TOP + yi * (RIDGE_H * 0.58) + RIDGE_H;
  const OVERLAP = RIDGE_H * 0.85;

  return (
    <svg viewBox={`0 0 ${W} ${totalH}`} width="100%" style={{ display: "block" }}>
      {[...MONTHS.keys()].map(m => (
        <text key={m} x={xOf(m)} y={totalH - 4} fill={LAB_FAINT} fontSize="8"
          fontFamily="var(--mono)" textAnchor="middle">{MONTHS[m]}</text>
      ))}
      {years.map((y, yi) => {
        const vals = profiles[yi];
        const hue = 190 + yi * 14;
        const col = `oklch(0.65 0.15 ${hue % 360})`;
        const colFill = `oklch(0.45 0.12 ${hue % 360} / 0.55)`;
        const yb = yBase(yi);
        const pts = vals.map((v, m) => [xOf(m), yb - v * OVERLAP]);
        const d = pts.map((p, i) => (i === 0 ? `M${p[0].toFixed(1)} ${p[1].toFixed(1)}` : `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`)).join(" ");
        const area = d + ` L${pts[pts.length - 1][0].toFixed(1)} ${yb} L${pts[0][0].toFixed(1)} ${yb} Z`;
        return (
          <g key={y}>
            <path d={area} fill={colFill} />
            <path d={d} fill="none" stroke={col} strokeWidth="1.5" strokeLinejoin="round" />
            <text x={PAD_L - 4} y={yb - 4} fill={col} fontSize="8.5" fontFamily="var(--mono)"
              textAnchor="end">{y}</text>
          </g>
        );
      })}
    </svg>
  );
}

function RidgeWrapper() {
  const [ready, setReady] = React.useState(!!window.ROTATION_DAYS);
  React.useEffect(() => window.ensureShard("day-series.js", "ROTATION_DAYS", () => setReady(true)), []);   // audit B2 2026-09-22
  return labCard(
    "Ridgeline / Joyplot",
    "Month-of-year listening profile per year (each row normalised) — reveals whether your peak shifts between winter and summer across time.",
    ready ? <RidgeLine /> : <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: LAB_FAINT }}>Loading…</div>
  );
}

// ─────────────────────────────────────────────────────────────────
//  LAB VIEW
// ─────────────────────────────────────────────────────────────────
function LabView() {
  const R = window.ROTATION;
  const totals = R && R.TOTALS;

  return (
    <div className="r-view" style={{ maxWidth: 760, margin: "0 auto" }}>
      <div style={{ marginBottom: 32 }}>
        <div className="r-kicker">Lab</div>
        <h1 className="r-title">Visualisation Testbed</h1>
        <p className="r-lede" style={{ marginTop: 8 }}>
          Chart forms that have not found a home yet. Ugly-but-honest —
          each shows something a bar or line chart hides. What Stories took has left this page.
          {totals && <> {totals.scrobbles ? ` ${totals.scrobbles.toLocaleString("en-US")} scrobbles.` : ""}</>}
        </p>
        <div style={{ fontFamily: "var(--mono)", fontSize: 9, color: LAB_FAINT,
          marginTop: 10, letterSpacing: ".14em", textTransform: "uppercase" }}>
          Hidden route — <a href="#overview" style={{ color: LAB_ACC, textDecoration: "none" }}>← back to overview</a>
        </div>
      </div>

      {/* ── Book v3 — inline section (not an overlay) ── */}
      {(() => {
        const BookSection = window.BookSection;
        if (!BookSection) return null;
        return (
          <div style={{ marginBottom: 28 }}>
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".2em",
                textTransform: "uppercase", color: LAB_ACC, marginBottom: 5 }}>
                Stories as a Book · v3
              </div>
              <div style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 13,
                color: LAB_DIM, lineHeight: 1.5 }}>
                18 pages · 5 chapters · hard covers + soft pages · two-page spread (StPageFlip landscape mode).
                Click the cover to open. ← → or chapter rail to navigate. Margin annotations point at chart features.
                Renders inline — part of this page, not a modal.
              </div>
            </div>
            <BookSection />
          </div>
        );
      })()}

      {/* What is left is what Stories has NOT taken. Graduated and removed from here (2026-12-16):
          Taste Fingerprint → "The comfort zone", Lyrical Diet → "Lyrical diet", Genealogy → "Who
          brought you here", the adoption-lag beeswarm → "Music age", the shared-members arc
          diagram → "Connected by blood", the year-on-year slope graph → "Who rose, who fell". */}
      <BumpChart />
      <SpiralWrapper />
      <RidgeWrapper />
    </div>
  );
}
