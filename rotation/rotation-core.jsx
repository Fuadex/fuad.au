// rotation-core.jsx — design system + shared primitives for Rotation.
// Exports to window: cssRotation, fmt, GenCover, Spark, TweenNum, Bars, Radar,
//   Donut, RisoTexture, useInView, useCountUp, hashInt.

// ─────────────────────────────────────────────────────────────────
//  THE SYSTEM (sibling of Culture, own identity)
//  · Warm-charcoal archive ground, paper popovers — shared DNA.
//  · Signature accent is COOL by default (sodium-cyan) to set music
//    apart from Culture's coral; fully tweakable.
//  · Type: editorial serif display + grotesk/mono labels.
//  · Covers are generative duotone "sleeves" — waveform / concentric /
//    strata / split — deterministic per artist hue.
// ─────────────────────────────────────────────────────────────────

const cssRotation = `
:root {
  --bg:       #0b0a0f;
  --bg-2:     #131119;
  --bg-3:     #1b1824;
  --panel:    #110f17;
  --ink:      #f1eef6;
  --ink-soft: #a09bb0;
  --ink-faint:#665f78;
  --rule:     #272235;
  --rule-2:   #37314a;
  --paper:    #f4f1ea;
  --paper-ink:#16131c;
  --paper-rule:#cbc4ba;

  /* accent — overridden by tweak */
  --acc-h: 330;
  --accent:    oklch(0.74 0.13 var(--acc-h));
  --accent-dim:oklch(0.62 0.11 var(--acc-h));
  --accent-ink:oklch(0.92 0.05 var(--acc-h));
  --accent-bg: oklch(0.74 0.13 var(--acc-h) / 0.14);

  --serif: 'Source Serif 4','Source Serif Pro',Georgia,serif;
  --sans:  'Space Grotesk','Inter',-apple-system,system-ui,sans-serif;
  --mono:  'JetBrains Mono',ui-monospace,Menlo,monospace;

  --pad: 34px;       /* density-controlled outer gutter */
  --gap: 20px;
  --row: 1;          /* density scalar */
}
[data-density="compact"] { --pad: 26px; --gap: 13px; --row: .9; }
[data-density="comfy"]   { --pad: 48px; --gap: 28px; --row: 1.12; }
[data-font="editorial"]  { --sans: 'Inter',-apple-system,system-ui,sans-serif; }

* { box-sizing: border-box; }
html, body { margin: 0; background: var(--bg); color: var(--ink); }
body { font-family: var(--sans); -webkit-font-smoothing: antialiased; }
::selection { background: var(--accent-bg); }

/* overflow-x: clip, NOT hidden — hidden makes .r-app a scroll container, which silently breaks
   position:sticky for EVERY descendant (sticky then resolves against .r-app's never-scrolling
   scrollport instead of the viewport). clip clips identically without that side effect. */
.r-app { min-height: 100vh; position: relative; overflow-x: clip; }

/* ——— .r-rail: one horizontally scrolling row of controls, for phones (Fuad 2026-08-21) ———
   Chip rows that wrap on a desktop turn into four- and five-line blocks on a phone and push the
   thing you came to look at below the fold. A rail keeps them one line deep and scrollable.
   Three details that are all load-bearing:
   · min-width:0 — without it a rail inside a grid or flex parent refuses to shrink below its
     content width, so it overflows the phone instead of scrolling. This is the actual cause of
     the Explore time pills running off-screen.
   · The children need flex:none or the row simply squashes them to fit and never scrolls.
   · The trailing mask says there is more. A hidden scrollbar plus a hard cut-off reads as the end
     of the list, which is how a row of year pills loses half its years silently.
   .r-app is overflow-x:clip, not a scroll container, so a rail scrolls independently inside it —
   the 2026-07-18 note about clipped, unreachable chips was a row that was NOT scrolling. */
.r-rail {
  flex-wrap: nowrap !important; overflow-x: auto; overflow-y: hidden; min-width: 0;
  scrollbar-width: none; -webkit-overflow-scrolling: touch; padding-bottom: 3px;
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
          mask-image: linear-gradient(to right, #000 calc(100% - 30px), transparent 100%);
}
.r-rail::-webkit-scrollbar { display: none; }
.r-rail > * { flex: none; }

/* scrollbar */
.r-app *::-webkit-scrollbar { height: 8px; width: 8px; }
.r-app *::-webkit-scrollbar-thumb { background: var(--rule-2); border-radius: 4px; }
.r-app *::-webkit-scrollbar-track { background: transparent; }

/* ───── shell header ───── */
.r-head {
  position: sticky; top: 0; z-index: 40;
  display: flex; align-items: center; gap: 22px;
  padding: 0 var(--pad); height: 64px;
  background: color-mix(in oklab, var(--bg) 86%, transparent);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--rule);
}
.r-wordmark { font-family: var(--serif); font-style: italic; font-weight: 600;
  font-size: 26px; letter-spacing: -.02em; line-height: 1; white-space: nowrap; }
.r-wordmark .dot { font-style: normal; color: var(--accent); }
.r-sub { font-family: var(--mono); font-size: 9.5px; letter-spacing: .2em;
  text-transform: uppercase; color: var(--ink-faint); }

.r-nav { display: flex; gap: 2px; margin-left: 8px; align-items: center; flex-wrap: wrap; }
.r-nav button {
  font-family: var(--mono); font-size: 10.5px; letter-spacing: .14em; text-transform: uppercase;
  background: transparent; border: 0; color: var(--ink-faint);
  padding: 9px 13px; border-radius: 999px; cursor: pointer; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 7px;
  transition: color .16s, background .16s;
}
.r-nav button:hover { color: var(--ink); }
.r-nav button[data-on="true"] { color: var(--bg); background: var(--ink); }
.r-nav button .gl { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: .5; }
.r-nav button[data-on="true"] .gl { background: var(--accent); opacity: 1; }

.r-head .right { margin-left: auto; display: flex; align-items: center; gap: 14px; }
.r-live { font-family: var(--mono); font-size: 10px; letter-spacing: .1em; color: var(--ink-soft);
  display: flex; align-items: center; gap: 8px; }
/* THE PULSE IS A SCALED RING, NOT A BOX-SHADOW (2026-12-16). Animating box-shadow is painted on the
   main thread: this 7px dot made the whole page repaint and re-layer sixty times a second, for as
   long as any Rotation page was open — about a fifth of the main thread on Records, idle, where
   the page is 13,000 nodes in one layer. A ring that only scales and fades runs on the compositor
   and costs the page nothing. Same look: a 7px ring growing to 21px while it fades. */
.r-live .dot { position: relative; isolation: isolate; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); }
.r-live .dot::after { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: 50%; background: var(--accent-bg);
  will-change: transform, opacity; animation: rpulse 2.4s infinite; }
@keyframes rpulse { 0%{transform:scale(1);opacity:1} 70%{transform:scale(3);opacity:0} 100%{transform:scale(3);opacity:0} }
.r-live b { color: var(--ink); font-weight: 600; }
/* keyboard focus on click-only rows and tiles (window.rKb) */
.r-app [role="button"]:focus-visible { outline: 1.5px solid var(--accent-dim); outline-offset: 2px; border-radius: 3px; }

/* ───── view scaffolding ───── */
.r-view { padding: calc(var(--pad) * 1.1) var(--pad) 120px; animation: rViewIn .5s cubic-bezier(.2,.7,.3,1); }
@keyframes rViewIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
/* Accessibility: honour the OS "reduce motion" setting — neutralises the infinite animations
   (boot pulse, live-dot pulse, spinning vinyl needle-drop) and long transitions for users who
   opted out. useCountUp already snaps to the final value under this preference. */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .001ms !important; animation-iteration-count: 1 !important;
    transition-duration: .001ms !important; scroll-behavior: auto !important; }
}
.r-viewhead { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px 40px;
  flex-wrap: wrap; margin-bottom: calc(var(--pad)*1.35); }
.r-viewhead > div:first-child { flex: 1 1 auto; min-width: 0; }
.r-kicker { font-family: var(--mono); font-size: 10px; letter-spacing: .22em; text-transform: uppercase;
  color: var(--accent); margin-bottom: 12px; }
.r-title { font-family: var(--serif); font-weight: 400; font-size: clamp(34px, 4.4vw, 58px);
  letter-spacing: -.025em; line-height: 1.02; margin: 0; }
/* Kicker-only header (Fuad 2026-08-20, several pages): with the title hidden, two margins are left
   holding space for nothing — .r-kicker's 12px, which exists to stand it off the title, and
   .r-viewhead's own pad*1.35 below the pair. Add this class wherever a title is commented out, and
   remove it in the same edit that brings the title back. */
.r-headbare { margin-bottom: calc(var(--pad) * 0.5) !important; }
.r-headbare .r-kicker { margin-bottom: 0; }
.r-title em { font-style: italic; }
.r-title .dot { color: var(--accent); }
.r-lede { font-family: var(--serif); font-style: italic; color: var(--ink-soft);
  font-size: 16px; line-height: 1.5; max-width: 460px; }
.r-lede b { color: var(--ink); font-style: normal; }

/* segmented control */
.r-seg { display: inline-flex; border: 1px solid var(--rule); border-radius: 999px; padding: 3px;
  background: rgba(255,255,255,.02); }
.r-seg button { font-family: var(--mono); font-size: 9.5px; letter-spacing: .12em; text-transform: uppercase;
  background: transparent; border: 0; color: var(--ink-soft); padding: 7px 12px; border-radius: 999px;
  cursor: pointer; transition: .15s; white-space: nowrap; }
.r-seg button:hover { color: var(--ink); }
.r-seg button[data-on="true"] { background: var(--accent); color: #0c0a08; }
.r-seg-sm button { font-size: 9px; padding: 3px 7px; }

/* card */
.r-card { background: var(--panel); border: 1px solid var(--rule); border-radius: 6px; position: relative; }
.r-card-h { display: flex; align-items: baseline; gap: 10px; padding: 16px 18px 0; }
.r-card-h .lbl { font-family: var(--mono); font-size: 10px; letter-spacing: .16em; text-transform: uppercase;
  color: var(--ink-soft); }
.r-card-h .lbl b { color: var(--ink); font-weight: 600; }
.r-card-h .meta { margin-left: auto; font-family: var(--mono); font-size: 10px; color: var(--ink-faint);
  letter-spacing: .1em; }

/* stat numerals */
/* Fluid, not fixed (Fuad 2026-08-24: the plays count "overpowering" on a 1536px CSS viewport -
   a 4K panel at 250%). The clamp CEILING is the size this already rendered at, so wide screens
   are unchanged by construction rather than by a second rule that could drift. */
.r-stat-n { font-family: var(--serif); font-weight: 400; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1;
  font-size: clamp(26px, 2.2vw, 44px); }
/* Insight-card figures keep the serif face and drop a size instead (Fuad 2026-08-20). Swapping them
   to var(--sans) was tried and REVERTED the same day: it fixed the weight but made them read as a
   different typeface from the two bespoke cards beside them, which is worse than being loud. The
   heaviness was never the family — it was 27px of accent pink next to a 12px name and a 9px
   footnote. Only .ov-pulseslot forces 27px, so the fix belongs there; see rotation-views1.jsx. */
.r-mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }

/* ───── pointer-dependent copy (2026-09-22, audit B6) ─────
   Every flagship chart tells you how to work it — "hover a day", "click to pick it", "scroll to
   zoom" — and on a phone all three name a device that isn't there. Write BOTH wordings into the
   same sentence, mark the mouse half .r-fine and the touch half .r-coarse, and the media query
   picks one. CSS rather than a matchMedia hook on purpose: no state, no re-render, nothing to
   re-run when a 2-in-1 is folded from laptop to tablet mid-session, and it cannot desync from
   the styling that already keys off (pointer: coarse) elsewhere (.bc-handle's 44px grips in
   rotation-calendar.jsx; .mp-hint, .cal-detail and .xp-scat-read joined it in the same pass).
   .r-coarse is the one that hides by default, so a renderer that ignores the query still shows a
   complete sentence rather than a blank hint. Keep the two halves SHORT — a coarse viewport is a
   360px one, and these lines live in fixed-height rows. */
.r-coarse { display: none; }
@media (pointer: coarse) {
  .r-fine { display: none; }
  .r-coarse { display: inline; }
}

/* ───── generative cover ───── */
.gc { position: relative; overflow: hidden; border-radius: 3px; background: #0c0a08;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.05), 0 2px 10px rgba(0,0,0,.4); flex: none; }
.gc .gc-fill { position: absolute; inset: 0; }
.gc .gc-grain { position: absolute; inset: 0; mix-blend-mode: overlay; opacity: .5;
  background-image: repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0 1px, transparent 1px 3px); pointer-events: none; }
.gc .gc-wave { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 6%; padding: 22% 12%; }
.gc .gc-wave i { flex: 1; background: currentColor; border-radius: 1px; opacity: .85; }
.gc .gc-rings { position: absolute; inset: -20%; }
.gc .gc-init { position: absolute; left: 8%; bottom: 7%; font-family: var(--mono); font-weight: 600;
  letter-spacing: .02em; color: rgba(255,255,255,.92); text-shadow: 0 1px 3px rgba(0,0,0,.5);
  line-height: .9; }
.gc .gc-tag { position: absolute; right: 7%; top: 7%; width: 18%; aspect-ratio: 1; border-radius: 50%;
  border: 1.5px solid rgba(255,255,255,.6); }

/* ───── popover (paper, like Culture) ───── */
.r-pop { position: fixed; z-index: 1000; width: 252px; background: var(--paper); color: var(--paper-ink);
  border-radius: 5px; padding: 14px 15px 15px; pointer-events: none;
  box-shadow: 0 24px 60px rgba(0,0,0,.5), 0 0 0 1px rgba(0,0,0,.08);
  transform: translate(-50%, -100%) translateY(-12px) scale(1); opacity: 0;
  transition: opacity .16s, transform .2s cubic-bezier(.2,.7,.3,1); transform-origin: bottom center; }
.r-pop.on { opacity: 1; transform: translate(-50%,-100%) translateY(-16px) scale(1); }
.r-pop::after { content:''; position:absolute; bottom:-6px; left:50%; transform:translateX(-50%) rotate(45deg);
  width:12px; height:12px; background: var(--paper); }
.r-pop .pm { font-family: var(--mono); font-size: 9px; letter-spacing: .16em; text-transform: uppercase;
  color: #8a8175; display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
.r-pop .pm .pip { width: 6px; height: 6px; border-radius: 50%; }
.r-pop .pt { font-family: var(--serif); font-style: italic; font-size: 19px; line-height: 1.04; }
.r-pop .pr { margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--paper-rule);
  font-family: var(--mono); font-size: 10px; color: #4a443c; display: grid; gap: 5px; }
.r-pop .pr .kv { display: flex; justify-content: space-between; gap: 12px; }
.r-pop .pr .kv b { color: var(--paper-ink); }
.r-pop .phint { margin-top: 10px; font-family: var(--mono); font-size: 8.5px; letter-spacing: .16em;
  text-transform: uppercase; color: var(--accent-dim); }

/* generic chips */
.r-chip { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: lowercase;
  color: var(--ink-soft); border: 1px solid var(--rule-2); border-radius: 999px; padding: 4px 9px;
  white-space: nowrap; transition: .15s; cursor: default; }
.r-chip:hover { color: var(--ink); border-color: var(--accent-dim); }
.r-chip.solid { background: var(--accent-bg); color: var(--accent-ink); border-color: transparent; }
.r-chip.link { cursor: pointer; }
.r-chip.link:hover { color: var(--accent-ink); background: var(--accent-bg); border-color: transparent; }

/* liked-view dual-thumb range slider — two overlaid transparent range inputs; only the thumbs take events */
.lt-range { position: absolute; top: 0; left: 0; width: 100%; height: 20px; margin: 0; background: none;
  -webkit-appearance: none; appearance: none; pointer-events: none; }
.lt-range::-webkit-slider-runnable-track { background: none; height: 20px; }
.lt-range::-moz-range-track { background: none; height: 20px; }
.lt-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; pointer-events: auto;
  width: 15px; height: 15px; border-radius: 50%; background: var(--accent); border: 2px solid var(--bg);
  box-shadow: 0 1px 3px rgba(0,0,0,.35); cursor: pointer; margin-top: 3px; }
.lt-range::-moz-range-thumb { pointer-events: auto; width: 15px; height: 15px; border-radius: 50%;
  background: var(--accent); border: 2px solid var(--bg); box-shadow: 0 1px 3px rgba(0,0,0,.35); cursor: pointer; }

/* back button + external links — shared across artist / album / mini pages */
.r-back { font-family: var(--mono); font-size: 10.5px; letter-spacing: .12em; text-transform: uppercase;
  background: transparent; border: 1px solid var(--rule-2); color: var(--ink-soft); padding: 8px 14px;
  border-radius: 999px; cursor: pointer; margin-bottom: 22px; transition: .15s; }
.r-back:hover { color: var(--ink); border-color: var(--accent-dim); }
.r-extlink { display: inline-flex; align-items: center; gap: 5px; font-family: var(--mono); font-size: 10px; letter-spacing: .08em;
  text-transform: uppercase; padding: 6px 11px; border-radius: 999px; border: 1px solid var(--rule); color: var(--ink-soft);
  text-decoration: none; transition: .15s; }
.r-extlink:hover { color: var(--ink); border-color: var(--ink-faint); }
.r-extlink-sp:hover { color: oklch(0.72 0.17 150); border-color: oklch(0.72 0.17 150); }
.r-extlink-lf:hover { color: oklch(0.62 0.21 25); border-color: oklch(0.62 0.21 25); }
/* "seen live" pill on TrackView (song is in a setlist from a show Fuad attended) */
.tv-seen { display: inline-flex; align-items: center; gap: 5px; font-family: var(--mono); font-size: 10px; letter-spacing: .08em;
  text-transform: uppercase; padding: 6px 11px; border-radius: 999px; border: 1px solid var(--accent-dim);
  color: var(--accent); background: var(--accent-bg); }
/* per-row "seen live" marker in track lists (🎤) — small, inline, doesn't shift layout */
.r-livemark { font-size: 11px; line-height: 1; flex: none; cursor: help; filter: saturate(.9); }
/* per-row "liked on Spotify" heart — sibling to the 🎤 marker */
.r-likemark { font-size: 11px; line-height: 1; flex: none; cursor: help; color: oklch(0.66 0.2 15); }
/* per-track Spotify engagement bar (share of plays listened through, not skipped) */
.r-engbar { display: inline-block; width: 30px; height: 4px; border-radius: 2px; background: var(--bg-3); flex: none; overflow: hidden; cursor: help; }
.r-engbar-fill { display: block; height: 100%; background: oklch(0.68 0.13 150); }
/* blurb + mood row on TrackView: description left, sounds/reads right (stacks < 860px) */
.tv-subrow { margin: 0 0 var(--gap); }
.tv-subrow[data-both="true"] { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: var(--gap); align-items: start; }
.tv-subrow .tv-about, .tv-subrow .tv-mood, .tv-subrow .tv-taste { margin: 0; max-width: none; }
@media (max-width: 860px) { .tv-subrow[data-both="true"] { grid-template-columns: 1fr; } }
/* "In your rotation, this track is…" — audio-feature outliers vs YOUR library (percentiles) */
.tv-taste { max-width: 680px; margin: 0 0 var(--gap); padding: 14px 18px; border-left: 2px solid var(--rule-2); background: var(--panel); border-radius: 0 8px 8px 0; }
.tv-taste-h { font-family: var(--mono); font-size: 9.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink-faint); margin-bottom: 12px; }
.tv-taste-list { display: grid; gap: 9px; }
.tv-taste-row { display: grid; grid-template-columns: 76px 1fr 84px; gap: 10px; align-items: center; }
.tv-taste-adj { font-size: 13.5px; color: var(--ink); text-transform: capitalize; white-space: nowrap; }
.tv-taste-bar { height: 5px; background: var(--bg-3); border-radius: 3px; overflow: hidden; }
.tv-taste-bar i { display: block; height: 100%; border-radius: 3px; }
.tv-taste-pct { font-family: var(--mono); font-size: 10px; color: var(--ink-soft); text-align: right; }
/* "what it's about" blurb on TrackView — Genius About excerpt, community-written */
.tv-about { max-width: 680px; margin: 0 0 var(--gap); padding: 14px 18px; border-left: 2px solid var(--accent-dim);
  background: var(--panel); border-radius: 0 8px 8px 0; }
.tv-about-txt { font-family: var(--serif); font-size: 14.5px; line-height: 1.6; color: var(--ink-soft); }
.tv-about-src { display: inline-block; margin-left: 10px; font-family: var(--mono); font-size: 9px;
  letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); text-decoration: none; white-space: nowrap; }
.tv-about-src:hover { color: var(--accent); }
/* Header links on ALBUM and SONG pages — the artist name, and the album name beside it on a song
   page. Both were bare pointers with no feedback.
   These belong in the GLOBAL sheet, not in a view's own <style>. They started life inside
   AlbumView's block, which only mounts on album pages, so on a song page the classes were applied
   with no rules behind them: no hover, and the album name lost its resting colour too. */
.alb-artlink { cursor: pointer; color: var(--ink); border-bottom: 1px solid transparent;
  transition: color .15s ease, border-color .15s ease; }
.alb-artlink:hover { color: var(--accent); border-bottom-color: var(--accent-dim); }
/* Album name on a song page: rests at ink-soft, goes WHITE on hover. Fuad asked for white
   specifically — #fff, not var(--ink) (#f1eef6), which is the near-white the rest of the page
   uses. Keeping them distinct is the point: the album lifts clear of the body text it sits in. */
.tv-alblink { cursor: pointer; color: var(--ink-soft); transition: color .15s ease; }
.tv-alblink:hover { color: #fff; }
/* mood strip: how it SOUNDS (Spotify valence) vs how it READS (NRC lyric sentiment) */
.tv-mood { display: grid; gap: 8px; max-width: 520px; margin: 0 0 var(--gap); padding: 14px 16px;
  border: 1px solid var(--rule); border-radius: 8px; }
.tv-mood-axis { display: grid; grid-template-columns: 58px 1fr 30px; gap: 12px; align-items: center; }
/* the calibrated/cathartic provenance chip — quiet meta, no accent (Fuad 2026-08-27: the
   warm dark-orange differentiated it too much); both chips inherit this one rule */
.tv-mood-src { display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 999px;
  font-family: var(--mono); font-size: 8.5px; letter-spacing: .1em; text-transform: uppercase;
  color: var(--ink-faint); border: 1px solid var(--rule); background: transparent; cursor: help; }
.tv-mood-k { font-family: var(--mono); font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-soft); }
.tv-mood-bar { height: 7px; background: var(--bg-3); border-radius: 4px; overflow: hidden; }
.tv-mood-bar i { display: block; height: 100%; border-radius: 4px; }
.tv-mood-v { font-family: var(--mono); font-size: 11px; color: var(--ink-faint); text-align: right; }
.tv-mood-note { font-size: 12px; color: var(--ink-soft); margin-top: 2px; display: flex; align-items: center; gap: 8px; }
/* vertical rule between the DNA radar and its bar column (Fuad 2026-09-01). align-self:stretch so
   it tracks whichever column is taller — the bar list grows with Sounds/Reads and shrinks without
   it — rather than a fixed height that would under- or overshoot. Hidden below 600px, where
   .tv-dna-row stacks and a vertical rule would cut across the flow. */
.tv-dna-rule { flex: 0 0 1px; align-self: stretch; background: var(--rule); border-radius: 1px; }
.tv-mood-note b { color: var(--ink); }
.tv-mood-note .txt { flex: 1; }
/* theme chips under the bars — indented to the same 58px key gutter as Sounds/Reads so they
   hang off the axis labels. Inert for now; the Explore theme filter turns them into buttons.
   The "?" help rides at the end of this row when themes are shown, so the card doesn't carry an
   otherwise-empty caption row beneath the chips. */
.tv-themes { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin: 2px 0 -4px 70px; }
.tv-theme { font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em; color: var(--ink-soft);
  border: 1px solid var(--rule); border-radius: 999px; padding: 3px 8px; white-space: nowrap; }
.tv-themes .tv-mood-help { margin-left: 2px; }
@media (max-width: 620px) { .tv-themes { margin-left: 0; } }
/* hover-? explaining the two axes (Fuad 2026-07-05) — works on tap too via tabIndex focus */
.tv-mood-help { position: relative; flex: none; }
.tv-mood-help > i { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px;
  border-radius: 50%; border: 1px solid var(--rule); font-family: var(--mono); font-style: normal; font-size: 9.5px;
  color: var(--ink-faint); cursor: help; user-select: none; }
.tv-mood-help:hover > i, .tv-mood-help:focus-within > i { color: var(--accent); border-color: var(--accent-dim); }
.tv-mood-tip { position: absolute; bottom: calc(100% + 9px); right: -6px; width: 252px; padding: 11px 13px;
  background: var(--panel); border: 1px solid var(--rule); border-radius: 8px; font-size: 11.5px; line-height: 1.55;
  color: var(--ink-soft); box-shadow: 0 8px 24px rgba(0,0,0,.4); opacity: 0; pointer-events: none;
  transform: translateY(3px); transition: opacity .12s ease, transform .12s ease; z-index: 30; }
.tv-mood-help:hover .tv-mood-tip, .tv-mood-help:focus-within .tv-mood-tip { opacity: 1; pointer-events: auto; transform: none; }
.tv-mood-tip b { color: var(--ink); }

/* skinny scroller utility */
.r-xscroll { display: flex; gap: var(--gap); overflow-x: auto; scrollbar-width: none; padding-bottom: 6px; }
.r-xscroll::-webkit-scrollbar { display: none; }

a.r-link { color: var(--accent); text-decoration: none; }
a.r-link:hover { color: var(--ink); }

/* entrance animations — resting state is ALWAYS the visible base style.
   No fill-mode: if timers are frozen (preview capture / print / export)
   the element simply shows its base (visible) style. */
@media (prefers-reduced-motion: no-preference) {
  .r-grow { transform-origin: left center; animation: rGrowX .85s cubic-bezier(.3,.8,.3,1); }
  .r-spark-line { animation: rDash 1.15s cubic-bezier(.4,0,.2,1); }
  .r-spark-fill { animation: rFade .8s ease; }
}
@keyframes rGrowX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes rDash  { from { stroke-dashoffset: var(--len, 1200); } to { stroke-dashoffset: 0; } }
@keyframes rFade  { from { opacity: 0; } to { opacity: 1; } }

@media (max-width: 760px) {
  /* reclaim the gutter — 34px eats ~19% of a 360px screen */
  :root, [data-density="compact"], [data-density="comfy"] { --pad: 16px; --gap: 12px; }

  .r-head { height: auto; flex-wrap: wrap; padding: 9px var(--pad); gap: 9px; }
  .r-nav { order: 3; width: 100%; overflow-x: auto; flex-wrap: nowrap;
    margin-left: 0; -webkit-overflow-scrolling: touch;
    -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 12px, #000 calc(100% - 18px), transparent 100%);
            mask-image: linear-gradient(90deg, transparent 0, #000 12px, #000 calc(100% - 18px), transparent 100%); }
  .r-nav button { padding: 9px 11px; }
  .r-head .right { flex: 1; justify-content: flex-end; min-width: 0; }
  .r-head .r-live { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .r-wordmark { font-size: 22px; }

  .r-view { padding-top: 22px; padding-bottom: 88px; }
  .r-viewhead { margin-bottom: 22px; gap: 12px 20px; align-items: flex-start; }
  .r-title { font-size: clamp(30px, 8.5vw, 42px); }
  .r-lede { font-size: 14.5px; max-width: none; }
  .r-seg button { padding: 7px 10px; }
}

/* Liked DNA range-band grid: exactly 2 rows × 5 columns on desktop (10 axes), falling back to the
   auto-fill wrap on narrower screens. Kept a class (not inline) so the ≥900px breakpoint can apply. */
.lk-dna-sliders { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 16px 24px; }
@media (min-width: 900px) { .lk-dna-sliders { grid-template-columns: repeat(5, 1fr); } }

/* mobile grid utilities — inline grid styles win over plain rules, so !important */
@media (max-width: 860px) {
  /* minmax(0,1fr) (not a bare 1fr, whose implicit min is auto) so a wide child — an SVG map,
     a flex row, the map band's own grid — can't push its track past the viewport (Fuad 2026-07-16) */
  /* display + min-width need !important too: an inline display:flex (e.g. the artist page's
     av-endrow) otherwise wins and the row never collapses, and a child min-width:300px (same
     card) survives to overflow a folded-phone width (~344px). Fuad 2026-07-18 (Fold Z5). */
  .m-stack { display: grid !important; grid-template-columns: minmax(0, 1fr) !important; }
  .m-stack > * { grid-column: auto !important; grid-row: auto !important; min-width: 0 !important; }
  .m-2col { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important; }
  .m-2col > * { grid-column: auto !important; min-width: 0; }
}

/* Album/Track page rules — GLOBAL (these pages are deep-linkable; component-scoped styles in
   Explore never load unless Explore mounts, which made the sidebar column clip on mobile). */
.tv-page { max-width: 1150px; margin: 0 auto; }   /* detail pages read as a sheet, not a smear, on wide screens */
.av-page { max-width: 1540px; }                   /* artist pages: +⅓ wider — 3-col composition needs the room (Fuad) */
/* DEMO — multi-model "what it's about" switcher on TrackView */
.tv-switch { margin: 0 0 var(--gap); padding: 14px 16px; border: 1px solid var(--rule); border-radius: 10px; background: var(--panel); }
.tv-switch-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.tv-switch-lbl { font-family: var(--mono); font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: var(--ink-faint); }
.tv-switch-btns { display: flex; gap: 6px; flex-wrap: wrap; }
.tv-switch-btns button { font-family: var(--mono); font-size: 10px; letter-spacing: .06em; padding: 4px 11px; border-radius: 999px; border: 1px solid var(--rule); background: none; color: var(--ink-soft); cursor: pointer; transition: color .12s, border-color .12s; }
.tv-switch-btns button:hover { border-color: var(--rule-2); color: var(--ink); }
.tv-switch-btns button[data-on="true"] { border-color: currentColor; }
.tv-switch-btns button[data-m="genius"][data-on="true"] { color: oklch(0.74 0.13 330); }
.tv-switch-btns button[data-m="haiku"][data-on="true"] { color: oklch(0.75 0.14 145); }
.tv-switch-btns button[data-m="sonnet"][data-on="true"] { color: oklch(0.72 0.15 235); }
.tv-switch-btns button[data-m="opus"][data-on="true"] { color: oklch(0.73 0.16 295); }
.tv-switch-btns button[data-m="fable"][data-on="true"] { color: oklch(0.78 0.14 60); }
.tv-switch-btns button[data-m="web"][data-on="true"] { color: oklch(0.72 0.06 200); }
.tv-switch-btns[data-dim="true"] button { opacity: .45; }
.tv-switch-mode { display: flex; gap: 6px; margin-left: auto; }
.tv-switch-mode button { font-family: var(--mono); font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; border: 1px solid var(--rule); background: none; color: var(--ink-faint); cursor: pointer; transition: color .12s, border-color .12s; }
.tv-switch-mode button:hover { border-color: var(--rule-2); color: var(--ink); }
.tv-switch-mode button[data-on="true"] { border-color: currentColor; color: var(--ink-soft); }
.tv-switch-mode button[data-m="fable"][data-on="true"] { color: oklch(0.78 0.14 60); }
.tv-switch-body { position: relative; }
/* the read block owns the absolute brand credit, so Means/Built can follow it in flow */
.tv-switch-read { position: relative; padding-bottom: 20px; }
/* ORPHAN CONTROL (Fuad 2026-09-13: a few words spilling onto a last line "looks a bit meh").
   Measured across all 29 nubs at four real column widths before choosing:
       width   lines     ragged last line (<30% full)    same, balanced
       1048    2-3       4 of 29                         0
        798    3         9 of 29                         0
        498    4-5       7 of 29                         0
        298    6-9       9 of 29                         9   <- balance cannot help here
   text-wrap:balance evens the lines so no stub is left, and it clears the problem entirely down to
   about 500px. It does nothing at phone width because the engine only balances blocks of SIX LINES
   OR FEWER and the nubs run 6-9 there, so that breakpoint falls back to text-wrap:pretty — which
   only repairs the last line, but is the best available. The long read is never balanced: it is far
   over the six-line cap, so it takes pretty throughout.
   A fixed LINE COUNT is not enforceable in CSS. The count is a function of column width, and the
   table above is the proof: the same 29 texts run 2 lines wide and 9 lines narrow. What IS
   enforceable, and what was actually being complained about, is the ragged stub. */
.tv-switch-txt { font-family: var(--serif); font-size: 15.5px; line-height: 1.6; color: var(--ink-soft); text-wrap: pretty; }
.tv-switch-txt[data-nub="true"] { text-wrap: balance; }
@media (max-width: 620px) { .tv-switch-txt[data-nub="true"] { text-wrap: pretty; } }
/* fableAlt flick (Fuad 2026-08-11) — the "Take / Alt take" swap under a folded twin's Fable read.
   Reuses the tv-switch-mode pill idiom; sits inline under the read (no margin-auto push right). */
.tv-switch-alt { margin: 9px 0 0; }
.tv-switch-alt button[data-on="true"] { color: oklch(0.78 0.14 60); }
/* flick chip on song reads (Fuad 2026-11-04) — the Portrait card's pv-flick grammar brought to
   tracks: pill bottom-right, names the version + drafting model it flicks/reverts to. */
.tv-flickrow { display: flex; justify-content: flex-end; margin-top: 10px; }
.tv-flick { background: none; border: 1px solid var(--rule); border-radius: 999px; padding: 3px 10px;
    cursor: pointer; font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
.tv-flick:hover { color: var(--accent); border-color: var(--accent-dim); }
/* MEANS + BUILT — the craft register, below the read and its credit, behind a hairline
   (Fuad 2026-08-08). Keys share one column so the two lines align. */
.tv-craft { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--rule); display: grid; gap: 6px; }
.tv-craft-row { display: grid; grid-template-columns: 46px 1fr; gap: 10px; align-items: baseline; }
.tv-craft-k { font-family: var(--mono); font-size: 9px; letter-spacing: .12em;
  text-transform: uppercase; color: var(--accent); }
.tv-craft-v { font-family: var(--serif); font-size: 13.5px; line-height: 1.5; color: var(--ink-soft); }
@media (max-width: 620px) { .tv-craft-row { grid-template-columns: 1fr; gap: 1px; } }
.tv-switch-brand { position: absolute; right: 0; bottom: 0; font-family: var(--mono); font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: var(--ink-faint); }
.tv-switch-brand[data-m="genius"] { color: oklch(0.7 0.12 330); }
.tv-switch-brand[data-m="haiku"] { color: oklch(0.66 0.11 145); }
.tv-switch-brand[data-m="sonnet"] { color: oklch(0.64 0.12 235); }
.tv-switch-brand[data-m="opus"] { color: oklch(0.66 0.13 295); }
.tv-switch-brand[data-m="fable"] { color: oklch(0.73 0.12 60); }
.tv-switch-brand[data-m="web"] { color: oklch(0.62 0.05 200); }
.tv-switch-note { font-size: 8.5px; color: var(--ink-faint); margin-top: 8px; letter-spacing: .05em; }
/* CLICKABLE TILE AFFORDANCE (Fuad 2026-08-20). Album covers, similar-artist tiles and family-tree
   band chips were all clickable with nothing to say so. The last.fm tiles DID have something — an
   inline translateY(-3px) nudge — which Fuad singled out as the one he does not want: a tile that
   moves is a tile you have to re-aim at.
   So: no transform anywhere. A ring in the accent colour plus a touch of brightness on the art,
   and the label warms to full ink. Global here rather than per-view so the three surfaces cannot
   drift apart. */
/* Grids of hover tiles need room for the ring to render into. The affordance is a 2px box-shadow
   drawn OUTSIDE the tile's box, so the top row and the left column had nothing to spill into and
   the ring came out clipped or crowded against whatever contains the grid (Fuad 2026-08-20, on the
   artist page's albums and sounds-like). 3px is the 2px ring plus a hair. Only top and left: the
   other two edges already have the card's own padding to breathe into. */
.r-hovgrid { padding-top: 3px; padding-left: 3px; }
.r-hovtile { cursor: pointer; }
.r-hovtile .r-hovtile-art { border-radius: 4px; transition: box-shadow .18s ease, filter .18s ease; }
.r-hovtile:hover .r-hovtile-art { box-shadow: 0 0 0 2px var(--accent-dim); filter: brightness(1.07); }
.r-hovtile .r-hovtile-lbl { transition: color .18s ease; }
.r-hovtile:hover .r-hovtile-lbl { color: var(--ink); }
/* band chips in the family tree: a pill, so the ring reads better as a border tint + wash */
.r-hovchip { transition: border-color .18s ease, background .18s ease, color .18s ease; }
.r-hovchip[data-open="true"] { cursor: pointer; }
.r-hovchip[data-open="true"]:hover { border-color: var(--accent-dim); background: var(--bg-3); color: var(--ink); }
/* needle-drop preview button (Shelves + Album pages) — global so it's styled off the Shelves view too */
.sh-needle { padding: 7px 12px; border-radius: 999px; cursor: pointer; font-family: var(--mono); font-size: 10px;
  letter-spacing: .1em; text-transform: uppercase; text-align: center; border: 1px solid var(--rule-2);
  background: none; color: var(--ink-soft); white-space: nowrap; }
.sh-needle:hover { color: var(--ink); }
.sh-needle[data-on="true"] { color: oklch(0.82 0.12 var(--h)); border-color: oklch(0.6 0.14 var(--h) / .7); background: oklch(0.6 0.14 var(--h) / .13); }
.clk-scroll > div { min-width: 0; }
@media (max-width: 560px) {
  .clk-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; padding-bottom: 4px; }
  .clk-scroll::-webkit-scrollbar { display: none; }
  .clk-scroll > div { min-width: 430px; }
}
.r-track-row { transition: background .15s; } .r-track-row:hover { background: var(--bg-3); }
/* One column below 760px — but minmax(0,1fr), NOT a bare 1fr. A bare 1fr is minmax(auto,1fr),
   so the track can never shrink below the widest card's min-content, and a grid item spanning
   an auto-min track keeps its own content-based minimum too. The album page's "Where it sits"
   card carries the one-line theme rail (.alb-chipscroll, chips set to nowrap), whose min-content
   is the WHOLE chip run — that dragged the single column to ~850px on a 460px phone and pushed
   the Audio DNA card sharing it straight off the page (.r-app clips, so it read as a cut-off
   card). Song pages wrap their theme chips, which is why only albums showed it. minmax(0,1fr)
   matches what both detail pages already declare inline for the two-column layout. */
@media (max-width: 760px) { .tv-grid { grid-template-columns: minmax(0, 1fr) !important; } }
@media (max-width: 600px) {
  .tv-head { gap: 16px !important; }
  .tv-head .r-stat-n { font-size: 26px !important; }
  .tv-head > div:last-child { gap: 16px !important; width: 100%; }
  /* radar above, bars below — the side-by-side row clips at phone width */
  .tv-dna-row { flex-direction: column; align-items: stretch !important; }
  .tv-dna-row > div:first-child { margin: 0 auto; }
  .tv-dna-row > div:last-child { min-width: 0 !important; }
  /* the vertical rule divides two COLUMNS; once they stack it would lie across the flow */
  .tv-dna-rule { display: none; }
  /* card-header meta labels ("8 more you've played") ellipsise instead of clipping */
  .r-card-h .meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 45%; }
}
`;

// ─────────── helpers ───────────
function hashInt(str, seed) {
  let h = (seed || 0) | 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}
const fmt = (n) => n == null ? "—" : n.toLocaleString("en-US");
const fmtK = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M"
  : n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : "" + n;
// the ONE month-name array (audit 2026-07-18: it was re-typed in 12+ scopes) and the one
// "8 Mar 2026" formatter. Local aliases like `const MON = window.MON;` are fine.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (s) => { const [y, m, d] = String(s).split("-"); return `${+d} ${MON[+m - 1]} ${y}`; };
// Short family labels for TIGHT surfaces (Fuad 2026-08-20): the Explore legend, and the filter
// labels that get concatenated into a stat caption. Full names wrap the legend over several rows on
// a phone, and "hrs · Industrial/Noise/Hyperpop" blows the Overview stat strip apart. Nothing is
// renamed — the flow bands, the families grid and every title attribute keep the full name. This is
// a truncation with a chosen break point rather than an ellipsis landing mid-word. It lives in core
// because Explore and the world map both need it. Families not listed (Prog, Score, Pop,
// Classical, Other) are short enough and fall through.
const FAM_SHORT = {
  "Thrash/Death": "Thrash",
  "Heavy/Doom": "Heavy",
  "Metalcore/Nu": "Metalcore",
  "Punk/Hardcore": "Punk",
  "Shoegaze/Grunge": "Grunge",
  "Alternative/Indie": "Alternative",
  "Industrial/Noise/Hyperpop": "Industrial",
  "Electronic/DnB": "Electro",
  "Hip-Hop/Rap": "Rap",
  "Jazz/Funk": "Jazz",
  "Roots/Classic": "Roots",
};
const famShort = (name) => FAM_SHORT[name] || name;
// FAM_TINY — the PHONE labels (Fuad 2026-08-21, his wording). Deliberately a SECOND map rather than
// a tightening of FAM_SHORT above: that one is a desktop truncation that still reads as the genre
// ("Metalcore", "Electronic", "Hip-Hop"), while these go as short as a chip can before it stops
// being a word ("Nu", "DnB", "Rap"). Merging them would either bloat the phone chips or shrink the
// desktop labels past what they need. Families with no entry fall through to the full name, which
// is why Prog, Pop, Classical, Score and Other are absent — they are already short enough.
const FAM_TINY = {
  "Thrash/Death": "Thrash", "Heavy/Doom": "Heavy", "Metalcore/Nu": "Nu",
  "Punk/Hardcore": "Punk/H", "Shoegaze/Grunge": "Shoe/G", "Alternative/Indie": "Alt",
  "Industrial/Noise/Hyperpop": "Ind/Noise", "Electronic/DnB": "DnB",
  "Hip-Hop/Rap": "Rap", "Jazz/Funk": "Jazz/F",
};
const famTiny = (name) => FAM_TINY[name] || name;
// ── THE ONE LAZY-SHARD LOADER ────────────────────────────────────────────────
// (2026-09-22, audit B2 §4.3/§4.4. The 2026-07-18 loadScript fixed half of this and is kept
// below as a shim; the audit found the other half still hand-rolled ~55×. media-index.js alone
// was injected from 10 sites under FOUR different element ids with five more id-less, so the id
// guard never held ACROSS routes and a route hop could re-parse ~8 MB mid-flight — and EIGHT
// views hung on their loader forever when a shard 404'd, because the injection carried no
// onerror at all.)
//
//   ensureShard(src, globalName, cb) → unsubscribe()
//
//   rung 1 · GLOBAL   window[globalName] already set → cb(true) synchronously, nothing injected.
//   rung 2 · ELEMENT  ONE canonical id per FILE, derived from the path, so a second caller from
//                     any route piggybacks on the in-flight tag — or on its recorded outcome,
//                     which a bare addEventListener("load") could not see once it had fired.
//   rung 3 · INJECT   load AND error both settle. FAIL-OPEN is the point: the callback fires
//                     either way, so the view proceeds with the shard absent and shows its own
//                     no-data state instead of spinning. The callback's `ok` argument says which
//                     happened; a caller that cares about DATA should test window[globalName]
//                     instead — a 200 that defines nothing looks identical to a 404 downstream.
//
// The return value unsubscribes THIS caller (the shared tag is never removed), so a React effect
// hands it straight back — `return window.ensureShard(...)` — and an unmounted view never sets
// state. Query strings are ignored when deriving the id: "music-rest.js?v=abc" and
// "music-rest.js" are one shard, one tag, one guard.
const _shardOutcome = Object.create(null);   // canonical id → "ok" | "err", once the load settled
function shardId(src) {
  const p = String(src || "").split("?")[0].split("#")[0].replace(/^\.?\//, "");
  return "rot-shard-" + (p.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase() || "x");
}
function ensureShard(src, globalName, cb) {
  const done = typeof cb === "function" ? cb : null;
  const noop = () => {};
  if (typeof document === "undefined") { if (done) done(false); return noop; }
  if (globalName && window[globalName]) { if (done) done(true); return noop; }
  const id = shardId(src);
  const seen = _shardOutcome[id];
  if (seen) { if (done) done(seen === "ok"); return noop; }
  let s = document.getElementById(id);
  const fresh = !s;
  // content-addressed URL (index.html's shardUrl, 2026-10-04): file.js → file.js?v=<staged md5>
  // so a redeployed shard is never served from the 4h edge/browser cache; the id ignores the query.
  if (fresh) { s = document.createElement("script"); s.id = id; s.src = window.shardUrl ? window.shardUrl(src) : src; }
  let live = true;
  const settle = (ok) => { _shardOutcome[id] = ok ? "ok" : "err"; if (live && done) done(ok); };
  const onOk = () => settle(true), onErr = () => settle(false);
  s.addEventListener("load", onOk); s.addEventListener("error", onErr);
  if (fresh) document.head.appendChild(s);
  return () => { live = false; s.removeEventListener("load", onOk); s.removeEventListener("error", onErr); };
}
// loadScript(src, id, onLoad, onFail) — the 2026-07-18 spelling, kept so any caller outside the
// adopted set (a hidden lab page, a probe) keeps working. `id` is now IGNORED: ensureShard
// derives one canonical id per file, which is the whole point of B2 — four ids for media-index.js
// are four guards that never see each other. Returns the unsubscribe function rather than the
// element; no caller ever read the element. NOTE it is NOT fail-open: onFail fires on a 404 and
// nothing else does, which is exactly why the view code calls ensureShard directly instead.
function loadScript(src, id, onLoad, onFail) {
  return ensureShard(src, null, (ok) => { if (ok) { if (onLoad) onLoad(); } else if (onFail) onFail(); });
}

// ── romaji transliteration so Latin typing finds kana names (e.g. "midori" → ミドリ) ──
// Hepburn-ish; katakana is folded to hiragana first (codepoint −0x60). Handles yōon (small や/ゆ/よ),
// foreign small-vowel combos (フ＋ァ→fa), sokuon (っ → doubled consonant) and the long mark ー.
// Kanji can't be romanised without a dictionary, so kanji names stay Latin-unsearchable (honest gap).
const KANA_RE = /[぀-ヿｦ-ﾟ]/;
const _KMAP = {
  "あ": "a", "い": "i", "う": "u", "え": "e", "お": "o",
  "か": "ka", "き": "ki", "く": "ku", "け": "ke", "こ": "ko", "が": "ga", "ぎ": "gi", "ぐ": "gu", "げ": "ge", "ご": "go",
  "さ": "sa", "し": "shi", "す": "su", "せ": "se", "そ": "so", "ざ": "za", "じ": "ji", "ず": "zu", "ぜ": "ze", "ぞ": "zo",
  "た": "ta", "ち": "chi", "つ": "tsu", "て": "te", "と": "to", "だ": "da", "ぢ": "ji", "づ": "zu", "で": "de", "ど": "do",
  "な": "na", "に": "ni", "ぬ": "nu", "ね": "ne", "の": "no",
  "は": "ha", "ひ": "hi", "ふ": "fu", "へ": "he", "ほ": "ho", "ば": "ba", "び": "bi", "ぶ": "bu", "べ": "be", "ぼ": "bo",
  "ぱ": "pa", "ぴ": "pi", "ぷ": "pu", "ぺ": "pe", "ぽ": "po",
  "ま": "ma", "み": "mi", "む": "mu", "め": "me", "も": "mo", "や": "ya", "ゆ": "yu", "よ": "yo",
  "ら": "ra", "り": "ri", "る": "ru", "れ": "re", "ろ": "ro", "わ": "wa", "ゐ": "wi", "ゑ": "we", "を": "wo", "ん": "n",
  "ゔ": "vu", "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o", "ゃ": "ya", "ゅ": "yu", "ょ": "yo",
};
const _smallY = { "ゃ": "ya", "ゅ": "yu", "ょ": "yo" };
const _smallV = { "ぁ": "a", "ぃ": "i", "ぅ": "u", "ぇ": "e", "ぉ": "o" };
function kanaToRomaji(str) {
  const toH = (ch) => { const c = ch.codePointAt(0); return (c >= 0x30A1 && c <= 0x30FA) ? String.fromCodePoint(c - 0x60) : ch; };
  const chars = [...str];
  let out = "", lastVowel = "", sokuon = false;
  const emit = (rom) => { if (sokuon && rom && /^[a-z]/.test(rom)) { out += rom[0]; sokuon = false; } out += rom; if (rom) lastVowel = rom.slice(-1); };
  for (let i = 0; i < chars.length; i++) {
    const raw = chars[i];
    if (raw === "ー" || raw === "ｰ") { out += lastVowel; continue; }
    const h = toH(raw);
    if (h === "っ") { sokuon = true; continue; }
    const next = chars[i + 1] ? toH(chars[i + 1]) : "";
    const base = _KMAP[h];
    if (base && _smallY[next] && /i$/.test(base)) {            // yōon: きゃ→kya, しゃ→sha …
      const y = _smallY[next], cons = base.slice(0, -1);
      emit(base === "shi" ? "sh" + y.slice(1) : base === "chi" ? "ch" + y.slice(1) : base === "ji" ? "j" + y.slice(1) : cons + y);
      i++; continue;
    }
    if (base && base.length >= 2 && _smallV[next]) {           // foreign combo: フ＋ァ→fa, テ＋ィ→ti …
      emit(base.slice(0, -1) + _smallV[next]); i++; continue;
    }
    emit(base !== undefined ? base : (KANA_RE.test(raw) ? "" : raw.toLowerCase()));
  }
  return out;
}

// Count-up: animates from 0→target via CSS-less rAF in the foreground, but
// the RESTING value is always `target`, so a frozen/hidden iframe (preview
// capture, PDF export, reduced-motion) shows the correct final number.
function useCountUp(target, dur, run) {
  const [v, setV] = React.useState(target);
  React.useEffect(() => {
    if (!run || document.hidden) { setV(target); return; }
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    let raf; const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / (dur || 1100));
      if (p > 0.015) setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick); else setV(target);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return v;
}

// Always-visible resting state. We return seen=true so content is never
// gated to opacity:0; entrance flair is done with CSS keyframes that end
// in the visible base style (robust under frozen timers / print / export).
function useInView() {
  const ref = React.useRef(null);
  return [ref, true];
}

// ─────────── img.fuad.au proxy ───────────
// Cloudflare edge proxy over the slow/throttling image hosts (source: /img-proxy.worker.js +
// HUB.md; canvas → culture → rotation rollout, 2026-08-22). imgProxied() rewrites a known host;
// callers put the proxied url FIRST in an error-stepping chain with the direct url next, so a
// worker failure (or free-tier quota exhaustion) degrades to exactly the pre-proxy behaviour.
// Spotify's i.scdn.co is deliberately absent: their CDN outruns the proxy and it is 35k urls
// of quota burn. Audio hosts are absent too — streams don't belong in an image cache.
const IMG_PROXY = {
  "https://i.discogs.com/": "https://img.fuad.au/discogs/",
  "https://coverartarchive.org/": "https://img.fuad.au/caa/",
  "https://cdn-images.dzcdn.net/": "https://img.fuad.au/dzcdn/",
  "https://upload.wikimedia.org/": "https://img.fuad.au/upload/",
};
function imgProxied(u) {
  if (!u) return u;
  for (const k in IMG_PROXY) if (u.indexOf(k) === 0) return IMG_PROXY[k] + u.slice(k.length);
  return u;
}

// ─────────── sim-img lazy loader ───────────
// window.ROTATION_SIMIMG (sim-img.js) maps matchKey(name) → a Deezer artist-photo HASH for
// "Sounds like" tiles naming a zero-scrobble artist (no byId record, no THUMB). Split into its
// own lazy file (audit 2026-08-17) so it doesn't ride the deferred music-rest bundle every
// session; GenCover fetches it on-demand the FIRST time it would otherwise draw a placeholder.
// Value is hash-only → reconstruct the full 250×250 url; a full "http…" value is used verbatim
// (safety valve for any non-uniform cache url).
let _simImgReady = typeof window !== "undefined" && !!window.ROTATION_SIMIMG;
let _simImgRequested = _simImgReady;
const _simImgSubs = [];                                    // GenCover instances waiting on the file
function _simImgUrl(name) {
  if (typeof window === "undefined") return null;
  const M = window.ROTATION_SIMIMG, R = window.ROTATION;
  if (!M || !R || !R.matchKey) return null;
  const v = M[R.matchKey(name)];
  if (!v) return null;
  return v.indexOf("http") === 0 ? v : "https://cdn-images.dzcdn.net/images/artist/" + v + "/250x250-000000-80-0-0.jpg";
}
function _ensureSimImg() {
  if (_simImgRequested || typeof window === "undefined") return;
  _simImgRequested = true;
  // ensureShard is fail-open by construction (2026-09-22, audit B2), so the old onFail arm is
  // the same arm as the success one: stop asking either way, placeholders stand.
  ensureShard("sim-img.js", "ROTATION_SIMIMG", () => {
    _simImgReady = true;
    const subs = _simImgSubs.splice(0);                   // one-shot: re-render every waiter, then clear
    for (const fn of subs) { try { fn(); } catch (e) {} }
  });
}

// ─────────── artist-x lazy loader (audit 2026-09-22, B1) ───────────
// artist-x.js carries the twelve heavy per-artist fields — bio, wd, members, mc, topTracks,
// topAlbums, similar, similarNames, styles, discogsGenres, spotGenres, origin — and merges them
// onto the SAME records music-core built (R.byId), then flips R._artistXLoaded. They rode
// music-rest.js until this audit: 879 KB gz on EVERY route, 43% of that file, for data ONLY the
// artist page and the map band read. Those two views ask for it now; no other route pays.
// A SUBSCRIPTION, not a one-shot flag (the sim-img pattern above): a caller hands in a re-render
// callback and is called back once the fields have landed — or once the fetch has FAILED, so a
// waiting view is bumped rather than left hanging. Reading a record before then is safe: the keys
// are simply absent, which is the shape every reader already guards (`a.topAlbums || []`).
let _artistXRequested = typeof window !== "undefined" && !!(window.ROTATION && window.ROTATION._artistXLoaded);
let _artistXSettled = _artistXRequested;
const _artistXSubs = [];
function _artistXFlush() {
  _artistXSettled = true;
  const subs = _artistXSubs.splice(0);                 // one-shot: bump every waiter, then clear
  for (const fn of subs) { try { fn(); } catch (e) {} }
}
function ensureArtistX(cb) {
  if (typeof window === "undefined") return false;
  if (_artistXSettled) { if (cb) { try { cb(); } catch (e) {} } return !!(window.ROTATION && window.ROTATION._artistXLoaded); }
  if (cb) _artistXSubs.push(cb);
  if (!_artistXRequested) {
    _artistXRequested = true;
    // fail-open: the same callback on error, so a view that is waiting on the fields renders
    // without them instead of spinning (§4.4's hang class).
    window.loadScript("artist-x.js", "rotation-artist-x-js", _artistXFlush, _artistXFlush);
  }
  return false;
}

// ─────────── generative cover ───────────
function GenCover({ hue, name, size, radius, style, image, thumb }) {
  // sim-img subscription: leaf component with no store, so a would-be placeholder triggers the
  // one-shot lazy fetch and bumps local state on arrival — the tile upgrades from placeholder to
  // photo in place (same UX as THUMBS_HI upgrades), no flicker, no re-fetch (id-guarded loadScript).
  // The ref makes each instance subscribe AT MOST once (a re-render while the file is in-flight
  // won't stack duplicate waiters).
  const _hasReact = typeof React !== "undefined";
  const [, _bumpSim] = _hasReact ? React.useState(0) : [0, () => {}];
  const _simSubbed = _hasReact ? React.useRef(false) : { current: true };
  // Auto-resolve: if no image passed, try looking up the artist in window.ROTATION.
  // This lights up every existing GenCover usage automatically once artist-images.json exists.
  if (!image && name && typeof window !== "undefined" && window.ROTATION) {
    const R = window.ROTATION;
    if (R.byId && R.slug) {
      // resolve through the alias/matchKey fold, not just the raw slug — a live-feed name like
      // "WARGASM (UK)" must land on the kept `wargasm` (and its photo), not the missing `wargasm-uk`
      const id = (R.idForName && R.idForName(name)) || R.slug(name);
      const a = R.byId[id];
      if (a && a.image) { image = a.image; thumb = a.thumb; }
      // explorable (non-kept) artists carry a 150px Discogs thumbnail in R.THUMBS, and — once the
      // deferred rest bundle lands — a full-res (≈600px) image in R.THUMBS_HI. Use the hi-res for
      // the `image` (large) slot so grid cards render crisp on retina; keep the 150px `thumb` for
      // the small ranked rows. Same photo, just the right resolution per render size.
      else if (R.THUMBS && R.THUMBS[id]) { const hi = R.THUMBS_HI && R.THUMBS_HI[id]; image = hi || R.THUMBS[id]; thumb = R.THUMBS[id]; }
      // sim-only names (a "Sounds like" tile with zero scrobbles — no byId record, no THUMB) get a
      // last-resort Deezer photo, keyed by matchKey in the lazy window.ROTATION_SIMIMG (sim-img.js).
      // If the file has loaded, reconstruct the url from its hash; if not, this is a would-be
      // placeholder → kick the one-shot on-demand fetch and subscribe for the re-render, so the
      // tile upgrades from placeholder to photo when the file lands (same UX as THUMBS_HI).
      else if (R.matchKey) {
        if (_simImgReady) { const u = _simImgUrl(name); if (u) { image = u; thumb = u; } }
        else if (typeof window !== "undefined") {
          _ensureSimImg();
          if (!_simImgReady && !_simSubbed.current) {                       // subscribe once per instance
            _simSubbed.current = true;
            _simImgSubs.push(() => _bumpSim(n => n + 1));                    // re-render this tile on arrival
          }
        }
      }
    }
  }
  const h = hashInt(name || "x", 7);
  const variant = h % 4; // 0 wave · 1 rings · 2 strata · 3 split
  const hue2 = (hue + 30 + (h % 40)) % 360;
  const L1 = 0.42, L2 = 0.20;
  const c1 = `oklch(${L1} 0.11 ${hue})`;
  const c2 = `oklch(${L2} 0.07 ${hue2})`;
  const accent = `oklch(0.82 0.13 ${hue})`;
  // only take initials from tokens that start with a letter/digit (after stripping leading
  // punctuation) so "WARGASM (UK)" → "WU" not "W(" and "paradise fell." stays clean
  const initials = (name || "?").split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";

  let fill, extra = null;
  if (variant === 0) {
    fill = { background: `linear-gradient(160deg, ${c1}, ${c2})` };
    const bars = Array.from({ length: 9 }, (_, i) => 28 + ((hashInt(name + i, 3) % 70)));
    extra = (
      <div className="gc-wave" style={{ color: accent }}>
        {bars.map((b, i) => <i key={i} style={{ height: b + "%" }} />)}
      </div>
    );
  } else if (variant === 1) {
    fill = { background: `radial-gradient(circle at 38% 36%, ${c1}, ${c2} 72%)` };
    extra = (
      <div className="gc-rings" style={{
        background: `repeating-radial-gradient(circle at 38% 36%, transparent 0 ${5 + h % 5}%, ${accent}22 ${5 + h % 5}% ${6 + h % 5}%)`
      }} />
    );
  } else if (variant === 2) {
    fill = { background: `repeating-linear-gradient(${20 + h % 90}deg, ${c1} 0 14%, ${c2} 14% 26%)` };
    extra = <div className="gc-fill" style={{ background: `linear-gradient(180deg, transparent, ${c2}cc)` }} />;
  } else {
    fill = { background: `conic-gradient(from ${h % 360}deg at 50% 120%, ${c1}, ${c2}, ${c1})` };
    extra = <div className="gc-tag" />;
  }
  const px = size || 96;
  const npx = typeof px === "number" ? px : 96;
  // A non-numeric size (e.g. "100%") is a RESPONSIVE SQUARE CARD — it fills its grid column and,
  // on retina, its physical pixels far exceed a 150px thumb. Treat those as "large" so they pull
  // the full-res `image`; only small NUMERIC chips (rows, mini avatars ≤100px) keep the 150px thumb.
  const large = typeof px !== "number" || npx > 100;
  // Real image when available: small sizes use the 150x thumb, large use the full uri.
  // The generated gradient stays underneath as a load-fallback (and shows if the img 404s).
  const imgUrl = (large ? (image || thumb) : (thumb || image)) || "";
  // backup image source: the Spotify alternate (R.SPOTIMG) — tried if the primary fails, before falling
  // back to the generated cover. Lets a dead Discogs/last.fm hotlink recover automatically.
  const R0 = (typeof window !== "undefined" && window.ROTATION) || null;
  const spotAlt = (R0 && R0.SPOTIMG && name && R0.slug) ? (R0.SPOTIMG[R0.slug(name)] || "") : "";
  // proxy-first (img.fuad.au rollout, 2026-08-22 — see /img-proxy.worker.js): the existing
  // error-stepping chain makes the fallback free — proxied url first, the direct url next,
  // then the Spotify alternate, then the generated cover. Spotify's own CDN is deliberately
  // not proxied (fast already; 35k urls of quota burn).
  const chain = [imgProxied(imgUrl), imgUrl, spotAlt].filter((u, i, a) => u && a.indexOf(u) === i);
  const [srcIdx, setSrcIdx] = React.useState(0);
  React.useEffect(() => { setSrcIdx(0); }, [imgUrl, spotAlt]);
  const cur = chain[srcIdx] || "";
  const showImg = !!cur;
  return (
    <div className="gc" style={{ width: px, height: px, borderRadius: radius != null ? radius : 3, ...style }}>
      <div className="gc-fill" style={fill} />
      {extra}
      <div className="gc-grain" />
      {!showImg && <span className="gc-init" style={{ fontSize: Math.max(9, npx * 0.16) }}>{initials}</span>}
      {showImg && (
        <img src={cur} alt="" loading="lazy" onError={() => setSrcIdx(i => i + 1)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
            objectFit: "cover", borderRadius: "inherit", display: "block" }} />
      )}
    </div>
  );
}

// ─────────── sparkline ───────────
// labels/fmtV (optional): hover readout — nearest point gets a marker and a '2018 · 16%' tag.
// Off unless labels is passed, so the dozens of existing call sites render byte-identical.
// fit (optional, 2026-12-15): scale the y-axis to the data's own range instead of 0..max(1). The
// default floors at 0 and ceils at 1, which is right for a share that genuinely runs 2%→73% and
// flattens anything that moves six points around 40 into a ruled line — Stories' drift charts
// said "climbed 6 pts" over a line that visibly did not. With fit the range gets 18% headroom
// either side (never below zero for non-negative data) and a constant series sits mid-height.
function Spark({ data, w, h, run, stroke, fill, labels, fmtV, fit }) {
  const [hi, setHi] = React.useState(null);
  const W = w || 120, H = h || 32;
  let max = Math.max(...data, 1), min = Math.min(...data, 0);
  if (fit) {
    const lo = Math.min(...data), up = Math.max(...data), pad = (up - lo) * 0.18 || Math.abs(up) * 0.5 || 1;
    min = lo >= 0 ? Math.max(0, lo - pad) : lo - pad; max = up + pad;
  }
  const pts = data.map((d, i) => [
    (i / (data.length - 1)) * W,
    H - ((d - min) / (max - min || 1)) * (H - 4) - 2,
  ]);
  const dPath = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const area = dPath + ` L${W} ${H} L0 ${H} Z`;
  const len = 1200;
  const onMove = labels ? (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / Math.max(r.width, 1)) * (data.length - 1));
    setHi(Math.max(0, Math.min(data.length - 1, i)));
  } : undefined;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}
      onMouseMove={onMove} onMouseLeave={labels ? () => setHi(null) : undefined}
      style={{ display: "block", overflow: "visible", maxWidth: "100%", height: "auto" }}>
      {fill && <path d={area} fill={fill} className="r-spark-fill" />}
      <path d={dPath} fill="none" stroke={stroke || "var(--accent)"} strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" className="r-spark-line"
        style={{ strokeDasharray: len, strokeDashoffset: 0, "--len": len }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.4" fill={stroke || "var(--accent)"} />
      {labels && hi !== null && pts[hi] && (
        <g style={{ pointerEvents: "none" }}>
          <circle cx={pts[hi][0]} cy={pts[hi][1]} r="3" fill={stroke || "var(--accent)"} />
          <text x={pts[hi][0]} y={pts[hi][1] - 6} textAnchor={hi > data.length * 0.7 ? "end" : hi < data.length * 0.3 ? "start" : "middle"}
            fontSize="9" fontFamily="var(--mono)" fill="var(--ink)"
            stroke="var(--bg)" strokeWidth="3" paintOrder="stroke">
            {labels[hi]} · {fmtV ? fmtV(data[hi]) : data[hi]}
          </text>
        </g>
      )}
    </svg>
  );
}

// ─────────── tweened numeral ───────────
// A number that COUNTS to its new value instead of being swapped (wave D 2026-09-17: the
// year-in-review stats used to remount inside the keyed fade; numbers landing between years
// read better travelling). 420ms ease-out; prefers-reduced-motion snaps.
// MOVED HERE FROM rotation-views3.jsx (2026-09-19): the Overview's stat strip, Scrobbles counter
// and emotional-weather readouts tween on a filter change now, and views1 loads BEFORE views3 —
// a helper two views share belongs beside Spark, not in whichever file happened to need it first.
// Two optional props came with the move:
//   from — a starting value for the FIRST paint, so a figure that used to ramp 0→total under
//          useCountUp still does (useCountUp animated on mount; this only animates on change).
//   dur  — overrides the 420ms default, for those longer mount ramps.
// Intermediate frames round to the TARGET's own decimal places, and the last frame lands on `v`
// exactly — the strip carries 53.9 plays/day and 20.7 yr beside its whole counts.
function TweenNum({ v, f, from, dur }) {
  const v0 = from != null ? from : v;
  const [shown, setShown] = React.useState(v0);
  const ref = React.useRef({ raf: 0 });
  const fromRef = React.useRef(v0);
  React.useEffect(() => {
    const src = fromRef.current;
    if (src === v) return;
    const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) { fromRef.current = v; setShown(v); return; }
    const span = (dur || 420), t0 = performance.now();
    const q = Math.pow(10, Math.min((String(v).split(".")[1] || "").length, 2));
    cancelAnimationFrame(ref.current.raf);
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / span));
      if (p < 1) {
        const e = 1 - Math.pow(1 - p, 3);
        setShown(Math.round((src + (v - src) * e) * q) / q);
        ref.current.raf = requestAnimationFrame(step);
      } else { setShown(v); fromRef.current = v; }
    };
    ref.current.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(ref.current.raf);
  }, [v]);
  return <>{f ? f(shown) : shown}</>;
}

// ─────────── horizontal bar ───────────
function Bars({ items, run, expressive, max, onHover, onClick }) {
  const mx = max || Math.max(...items.map(i => i.value), 1);
  return (
    <div style={{ display: "grid", gap: "calc(9px * var(--row))" }}>
      {items.map((it, i) => {
        const pct = (it.value / mx) * 100;
        const col = expressive ? `oklch(0.66 0.13 ${it.hue})` : "var(--accent)";
        return (
          <div key={it.id || i} className="r-barrow"
            onMouseEnter={onHover ? (e) => onHover(it, e.currentTarget) : undefined}
            onMouseLeave={onHover ? () => onHover(null) : undefined}
            onClick={onClick ? () => onClick(it) : undefined}
            style={{ display: "grid", gridTemplateColumns: "20px 1fr auto", gap: 12, alignItems: "center",
              cursor: onClick ? "pointer" : "default" }}>
            <span className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)" }}>{String(i + 1).padStart(2, "0")}</span>
            <div style={{ position: "relative" }}>
              <div style={{ position: "relative", height: 26, borderRadius: 3, overflow: "hidden",
                background: "var(--bg-3)" }}>
                <div className="r-grow" style={{ position: "absolute", inset: 0, width: pct + "%", background: col, opacity: .9,
                  animationDelay: (i * 0.035) + "s", borderRadius: 3 }} />
                <span style={{ position: "absolute", left: 10, top: 0, height: 26, display: "flex", alignItems: "center",
                  fontSize: 12.5, fontWeight: 600, color: "var(--ink)", letterSpacing: ".005em", mixBlendMode: "normal",
                  textShadow: "0 1px 4px rgba(0,0,0,.5)" }}>{it.label}</span>
              </div>
            </div>
            <span className="r-mono" style={{ fontSize: 11, color: "var(--ink-soft)" }}>{fmt(it.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── radar (sound DNA) ───────────
function Radar({ axes, values, values2, run, size }) {
  const S = size || 200, c = S / 2, r = S / 2 - 26;
  const n = axes.length;
  const pt = (i, v) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v];
  };
  const poly = (vals) => vals.map((v, i) => pt(i, run ? v : 0).map(x => x.toFixed(1)).join(",")).join(" ");
  return (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`}>
      {[0.25, 0.5, 0.75, 1].map((g, i) => (
        <polygon key={i} points={axes.map((_, j) => pt(j, g).join(",")).join(" ")}
          fill="none" stroke="var(--rule-2)" strokeWidth="1" opacity={0.6 - i * 0.1} />
      ))}
      {axes.map((_, j) => { const p = pt(j, 1); return <line key={j} x1={c} y1={c} x2={p[0]} y2={p[1]} stroke="var(--rule)" strokeWidth="1" />; })}
      {values2 && <polygon points={poly(values2)} fill="none" stroke="var(--ink-faint)" strokeWidth="1.3"
        strokeDasharray="3 3" style={{ transition: "all .9s cubic-bezier(.3,.8,.3,1)" }} />}
      <polygon points={poly(values)} fill="var(--accent-bg)" stroke="var(--accent)" strokeWidth="1.8"
        style={{ transition: "all .9s cubic-bezier(.3,.8,.3,1)" }} />
      {axes.map((ax, j) => { const p = pt(j, 1.18);
        return <text key={j} x={p[0]} y={p[1]} fill="var(--ink-soft)" fontSize="8.5" fontFamily="var(--mono)"
          textAnchor="middle" dominantBaseline="middle" style={{ letterSpacing: ".06em", textTransform: "uppercase" }}>{ax}</text>; })}
    </svg>
  );
}

// Boundary — catches a crash inside one routed view so the shell (nav/search/other tabs)
// survives. Essential with test-in-production: a bad record breaks a card, not the site.
class Boundary extends React.Component {
  constructor(props) { super(props); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) { try { console.error("[rotation] view crashed:", err, info); } catch (e) {} }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="r-view" style={{ padding: "60px var(--pad)" }}>
        <div className="r-card" style={{ padding: 26, maxWidth: 560 }}>
          <div className="r-mono" style={{ fontSize: 10, letterSpacing: ".16em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 10 }}>Something broke</div>
          <div style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontSize: 19, lineHeight: 1.45 }}>
            This page hit an error — the rest of the site is fine.
          </div>
          <div className="r-mono" style={{ fontSize: 10, color: "var(--ink-faint)", margin: "12px 0 16px", wordBreak: "break-all" }}>{String(this.state.err && this.state.err.message || this.state.err)}</div>
          <button className="r-search-btn" onClick={() => { this.setState({ err: null }); window.location.hash = ""; }}>← back to overview</button>
        </div>
      </div>
    );
  }
}

Object.assign(window, { cssRotation, fmt, fmtK, hashInt, MON, fmtDate, FAM_SHORT, famShort, FAM_TINY, famTiny, ensureShard, loadScript, useCountUp, useInView, GenCover, Spark, TweenNum, Bars, Radar, kanaToRomaji, KANA_RE, Boundary, imgProxied });

// ─────────────────────────────────────────────────────────────────
//  Singles→LP "absorb" resolver. album-absorb.js (window.ROTATION_ALBUM_ABSORB) maps a single's
//  album key "<artistSlug>~<singleSlug>" → its host LP key "<artistSlug>~<lpSlug>". LINK, NOT
//  MERGE: the single keeps its own browsable album row; only AGGREGATIONS (artist flowmap) and
//  track→album navigation resolve THROUGH this map so a track lands on its LP, not the single.
//  The flowmap's per-album aggregation is folded build-side (build-data.js ARTIST_FLOW), so this
//  runtime resolver serves the nav/chip path; it's also consulted by the flow renderer's song→
//  track hops (defensive). Sidecar is tiny — loaded once at boot, no-op until present.
ensureShard("album-absorb.js", "ROTATION_ALBUM_ABSORB");   // audit B2 2026-09-22: one canonical id
// absorbAlbum(key) → the LP key an absorbed single points at, else the key unchanged.
window.ROTATION_absorbAlbum = (key) =>
  (key && window.ROTATION_ALBUM_ABSORB && window.ROTATION_ALBUM_ABSORB[key]) || key;

// ─────────────────────────────────────────────────────────────────
//  "What it's about" — lazy shard loader (llm-about split into about/g-NN.js gist +
//  about/d-NN.js deep, 16 buckets by _slugHash(artistSlug) % 16; see shard-about.js).
//  A track page loads exactly ONE gist shard for its artist; the deep reads (sonnet/opus/
//  fable) load only when the reader asks for an Interpretation. Gist merges into
//  window.ROTATION_ABOUT_G, deep into window.ROTATION_ABOUT_D (shards Object.assign, so
//  concurrent loads never clobber). LOCAL-DEV FALLBACK: if a shard 404s (developer never ran
//  shard-about.js), fall back to loading the whole committed llm-about.js and synthesise the
//  same lookup — callers can't tell which path served them.
// ─────────────────────────────────────────────────────────────────
(function () {
  const R = window.ROTATION;
  if (!R || R.loadAbout) return;

  const N = 16;
  // reuse the canonical hash emitted onto ROTATION (build-data.js: D._slugHash). Never re-type it.
  const bucket = (artistSlug) => {
    const h = (R._slugHash ? R._slugHash(artistSlug) : artistSlug);   // base-36 string
    let acc = 0;
    for (let i = 0; i < h.length; i++) acc = (acc * 36 + parseInt(h[i], 36)) % N;
    return acc;
  };
  const artistOf = (key) => { const i = key.indexOf("~"); return i < 0 ? key : key.slice(0, i); };
  R.aboutBucket = (key) => bucket(artistOf(key));

  // per-tier state: which buckets are loaded/in-flight, and whether we've fallen back to the blob.
  const state = { g: { loaded: {}, waiting: {} }, d: { loaded: {}, waiting: {} }, blob: 0 };

  // synthesise the shard globals from the whole-file blob (dev fallback). Idempotent.
  function synthFromBlob() {
    const O = window.ROTATION_LLM_ABOUT; if (!O) return false;
    const G = (window.ROTATION_ABOUT_G = window.ROTATION_ABOUT_G || {});
    const D = (window.ROTATION_ABOUT_D = window.ROTATION_ABOUT_D || {});
    for (const k in O) {
      const e = O[k];
      if (G[k] === undefined) {
        const g = {}; for (const f of ["src", "haiku", "web"]) if (e[f] != null) g[f] = e[f];
        let has = ""; if (e.sonnet) has += "s"; if (e.opus) has += "o"; if (e.fable) has += "f"; if (e.fableDeep || e.opusDeep) has += "I";
        if (has) g.has = has;
        G[k] = g;
      }
      if (D[k] === undefined) { const d = {}; for (const f of ["sonnet", "opus", "fable", "fableDeep", "opusDeep"]) if (e[f] != null) d[f] = e[f]; D[k] = d; }
    }
    // every bucket is now satisfied by the blob
    for (let b = 0; b < N; b++) { state.g.loaded[b] = true; state.d.loaded[b] = true; }
    return true;
  }

  // load the whole llm-about.js once, then synthesise + run all queued callbacks.
  const blobWaiters = [];
  function loadBlob(cb) {
    if (window.ROTATION_LLM_ABOUT) { synthFromBlob(); cb && cb(); return; }
    // already failed once (prod: llm-about.js is deliberately not deployed, only about/ shards are) —
    // answer immediately instead of queueing into blobWaiters, which nothing would ever flush again
    if (state.blob === 3) { cb && cb(); return; }
    if (cb) blobWaiters.push(cb);
    if (state.blob) return;   // already in flight
    state.blob = 1;
    const s = document.createElement("script");
    s.src = "llm-about.js";
    s.onload = () => { state.blob = 2; synthFromBlob(); const q = blobWaiters.splice(0); q.forEach(f => f && f()); };
    s.onerror = () => { state.blob = 3; const q = blobWaiters.splice(0); q.forEach(f => f && f()); };   // nothing more we can do
    document.head.appendChild(s);
  }

  // load one bucket's shard for a tier ("g" | "d"), falling back to the blob on 404.
  function loadTier(tier, key, cb) {
    if (state.blob >= 2) { cb && cb(); return; }   // blob already serves everything
    const st = state[tier], b = bucket(artistOf(key));
    if (st.loaded[b]) { cb && cb(); return; }
    (st.waiting[b] = st.waiting[b] || []).push(cb);
    if (st.waiting[b].length > 1) return;   // a load for this bucket is already in flight
    const flush = () => { const q = st.waiting[b]; st.waiting[b] = []; q.forEach(f => f && f()); };
    const bb = String(b).padStart(2, "0");
    const s = document.createElement("script");
    s.src = "about/" + tier + "-" + bb + ".js" + (R.BUILT ? "?v=" + R.BUILT : "");   // bust the 4h edge cache per build
    s.onload = () => { st.loaded[b] = true; flush(); };
    s.onerror = () => { loadBlob(() => flush()); };   // dev fallback: whole file, synthesised
    document.head.appendChild(s);
  }

  // public API — key is "artistSlug~trackSlug" (or a bare artistSlug for prefetch).
  R.loadAbout = (key, cb) => loadTier("g", key, cb);            // light default read (haiku/web/src)
  R.loadAboutDeep = (key, cb) => loadTier("d", key, cb);        // heavy reads (sonnet/opus/fable)
  R.aboutGist = (key) => (window.ROTATION_ABOUT_G && window.ROTATION_ABOUT_G[key]) || null;
  R.aboutDeep = (key) => (window.ROTATION_ABOUT_D && window.ROTATION_ABOUT_D[key]) || null;
  // merged view for a track page (gist + deep fields, whichever are loaded) — mirrors the old
  // ROTATION_LLM_ABOUT[key] shape so display code stays identical.
  R.aboutEntry = (key) => {
    const g = R.aboutGist(key), d = R.aboutDeep(key);
    if (!g && !d) return null;
    return Object.assign({}, g || {}, d || {});
  };
  // theme index (about/index.js) — inverted token→keys; whole-blob fallback for dev.
  R.loadAboutIndex = (cb) => {
    if (window.ROTATION_ABOUT_INDEX) { cb && cb(); return; }
    const s = document.createElement("script");
    s.src = "about/index.js" + (R.BUILT ? "?v=" + R.BUILT : "");
    s.onload = () => cb && cb();
    s.onerror = () => loadBlob(() => cb && cb());   // dev: theme search scans the blob instead
    document.head.appendChild(s);
  };
  // load every gist shard that holds one of `keys` (used by theme search after an index hit).
  R.loadAboutFor = (keys, cb) => {
    if (state.blob >= 2) { cb && cb(); return; }
    const need = new Set();
    for (const k of keys) { const b = bucket(artistOf(k)); if (!state.g.loaded[b]) need.add(b); }
    if (!need.size) { cb && cb(); return; }
    let pending = need.size;
    const done = () => { if (--pending <= 0) cb && cb(); };
    // pick any key per bucket to drive loadTier's bucket resolution
    const repByBucket = {};
    for (const k of keys) { const b = bucket(artistOf(k)); if (!repByBucket[b]) repByBucket[b] = k; }
    need.forEach(b => loadTier("g", repByBucket[b], done));
  };
})();

// ─────────────────────────────────────────────────────────────────────────────
// itunesPreview — the shared runtime resolver for 30-second needle drops.
//
// Lives here because rotation-core loads before both rotation-media (song page, PreviewBtn) and
// rotation-shelves (album/artist needle, ShNeedle), which each carried their own copy of the same
// search and matcher. The copies had drifted, and both were wrong in the same way.
//
// WHAT WENT WRONG (Fuad, 2026-09-01: "Chalk - Tongue is the wrong song when previewing the song.
// On album-level it doesn't have the needle drop but it should."). Both faults were iTunes SEARCH
// RANKING, not missing data — Tongue is track 1 of Crystalpunk and does have a preview:
//
//   SONG PAGE  searched "Chalk Tongue". The album cut is not in the top 12; a "Tongue (Torba
//              Remix)" is. The matcher stripped parentheticals before comparing, so the remix read
//              as an exact title match and played. The old header promised this code "never serves
//              the wrong version (remix/dub/live)" — paren-stripping had quietly broken that.
//   ALBUM PAGE searched "Chalk Crystalpunk Tongue" and got ZERO results — the extra album words
//              made the term too specific for search scoring — so the needle hid itself.
//
// THE FIX is to stop asking search to rank a single track when we know the album. Resolve the
// COLLECTION instead and read the tracklist off it: a tracklist is authoritative where a ranked
// search is a guess. It is also cheaper — two requests give previews for every track on the
// record, rather than one request per track.
//
//   A. album known → search entity=album → exact collection match → lookup entity=song → cache
//      the whole tracklist → answer this track and every later one from memory.
//   B. no album, or A found nothing → the old song search, with the parenthetical hole closed.
//
// Returns a Promise<url|null>. Never throws.
(function () {
  const inflight = new Map();   // "artist~album"       → Promise<Map(track → url)>
  const single = new Map();     // "artist~album~track" → Promise<url|null>

  // Two normalizers, and the difference between them is the whole point. `base` strips
  // parentheticals — needed to see past "(Remastered 2011)". `full` keeps them, so a remix is not
  // silently equal to the album cut. Compare on `full` first; fall back to `base` only when the
  // discarded qualifier is provably harmless.
  const strip = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const full = (s) => strip(s).replace(/[^a-z0-9぀-ヿ一-鿿]/gu, "");
  const base = (s) => full(strip(s).replace(/\(.*?\)|\[.*?\]/g, ""));

  // Qualifiers that denote the SAME recording, merely reissued. Anything absent from this list —
  // remix, live, acoustic, demo, instrumental, edit, session, dub — is treated as a different
  // performance and rejected. An allowlist, not a denylist: an unrecognised qualifier hides the
  // button, which is the safe failure. Serving the wrong audio is not.
  const BENIGN = /^(\d{4} )?(digital |half[- ]speed |analog )?remaster(ed)?( ?\d{4})?$|^mono$|^stereo$|^album version$|^original mix$|^explicit$|^clean$|^bonus track$/;
  const qualifiersOk = (name) => (String(name).match(/\((.*?)\)|\[(.*?)\]/g) || [])
    .every(q => BENIGN.test(q.replace(/[[\]()]/g, "").trim().toLowerCase()));

  const titleOk = (cand, want) =>
    full(cand) === full(want) || (base(cand) === base(want) && qualifiersOk(cand));

  // Artist match: equal, or one name is a leading-token PREFIX of the other, after dropping a
  // leading "the". Prefix rather than substring on purpose — substring let ANDREW CHALK answer for
  // CHALK, which is how a drone musician's portrait, and very nearly his audio, reached this band.
  // Prefix still absorbs the usual iTunes divergence, which is trailing ("X & Y", "X feat. Y").
  const toks = (s) => strip(s).replace(/[^a-z0-9\s]/g, " ").trim().split(/\s+/).filter(t => t && t !== "the");
  const artistOk = (a, b) => {
    const x = toks(a), y = toks(b); if (!x.length || !y.length) return false;
    const s = x.length <= y.length ? x : y, l = x.length <= y.length ? y : x;
    return s.every((t, i) => l[i] === t);
  };

  const get = (u) => fetch(u).then(r => r.json()).catch(() => null);

  // A — resolve the album's tracklist once, then serve every track on it from memory.
  //
  // Discovery goes through entity=SONG, not entity=album, which looks backwards and is not.
  // entity=album is thin for smaller acts: it returns 5 results for "Radiohead OK Computer" and
  // ZERO for both "Chalk Crystalpunk" and "Model/Actriz Dogsbody" — it would have silently
  // disabled this whole path for exactly the artists that need it. A song search for the same
  // term always comes back, and every song result carries its collectionId. So: ask for tracks,
  // read the record they belong to, then fetch that record's authoritative tracklist.
  function tracklist(artist, album) {
    const ck = artist + "~" + album;
    if (inflight.has(ck)) return inflight.get(ck);
    const p = get("https://itunes.apple.com/search?term=" + encodeURIComponent(artist + " " + album) + "&media=music&entity=song&limit=25")
      .then(j => {
        const hit = ((j && j.results) || []).find(r => r.collectionId && full(r.collectionName) === full(album) && artistOk(r.artistName, artist));
        if (!hit) return new Map();
        return get("https://itunes.apple.com/lookup?id=" + hit.collectionId + "&entity=song&limit=100").then(t => {
          const m = new Map();
          for (const r of ((t && t.results) || [])) if (r.wrapperType === "track" && r.previewUrl) m.set(r.trackName, r.previewUrl);
          return m;
        });
      })
      .catch(() => new Map());
    inflight.set(ck, p);
    return p;
  }

  // B — last resort. Same search as before, but a candidate carrying an unvetted parenthetical is
  // now rejected instead of being normalized into a false match.
  function songSearch(artist, track) {
    return get("https://itunes.apple.com/search?term=" + encodeURIComponent(artist + " " + track) + "&media=music&entity=song&limit=12")
      .then(j => {
        const hit = ((j && j.results) || []).find(r => r.previewUrl && titleOk(r.trackName, track) && artistOk(r.artistName, artist));
        return hit ? hit.previewUrl : null;
      })
      .catch(() => null);
  }

  window.itunesPreview = function (o) {
    const artist = o && o.artist, album = o && o.album, track = o && o.track;
    if (!artist || !track) return Promise.resolve(null);
    const ck = artist + "~" + (album || "") + "~" + track;
    if (single.has(ck)) return single.get(ck);
    const p = (album ? tracklist(artist, album) : Promise.resolve(new Map()))
      .then(m => {
        for (const [name, url] of m) if (full(name) === full(track)) return url;
        for (const [name, url] of m) if (titleOk(name, track)) return url;
        return songSearch(artist, track);
      })
      .catch(() => null);
    single.set(ck, p);
    return p;
  };

  // itunesAlbumPreview — a needle drop for a record with NO track of ours to name (the sealed wall:
  // nothing on it has been played, so there is no "top track"). Resolves the collection exactly as
  // path A does — same title on `full`, same artist guard — and answers with the first track on it
  // that has a preview, plus that track's name so the caller can say what is playing.
  // Promise<{ url, track } | null>. Never throws.
  window.itunesAlbumPreview = function (o) {
    const artist = o && o.artist, album = o && o.album;
    if (!artist || !album) return Promise.resolve(null);
    return tracklist(artist, album)
      .then(m => { for (const [name, url] of m) return { url, track: name }; return null; })
      .catch(() => null);
  };
})();

// rKb — make a click-only element reachable from the keyboard: {...window.rKb(fn)} gives it the
// button role, a tab stop, and Enter / Space. Explore has had this as a local _kb since its audit;
// the Overview audit (2026-12-16) found every row, tile and block on that page click-only too, so
// the helper lives here for all views. The focus ring is the one rule in the stylesheet above
// (.r-app [role="button"]:focus-visible). Use it on rows and tiles, not on things there are
// hundreds of (map bubbles, calendar cells): a tab stop per dot is a keyboard trap, not access.
window.rKb = (fn) => ({ role: "button", tabIndex: 0, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(e); } } });
