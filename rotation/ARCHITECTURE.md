> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Rotation — Architecture & Feature Inventory

> **The single source of truth for what this project is, how it works, and what it already has.**
> Read this before changing anything. When you ship a feature, update §8 (features) and, if data
> shapes changed, §6 (data model). Companion docs:
> - **ROADMAP.md** — audit findings, API catalogue, and the modular plan for what's next.
> - **CSV-OVERRIDES.md** — manual data corrections (gitignored, local only).
>
> Last full audit of this document: **2026-07-18**. Phase 0 platform work (precompile,
> self-hosted React, music-core/rest split, TourMap fix) folded in **2026-07-07** — see §2, §6.
> PWA shell, boot path, attributes-lens dot fixes, and Gigs pagers updated **2026-07-18**.
> **Documentation sweep 2026-09-21** — the pin architecture + answerless-body law (§4), the
> songs-anchor identity law + mb-lineups as primary source (§5), THEMES matrix/exemplarsAll +
> `mc` + the lineup shard (§6), the nine-chapter Stories re-cut + the Overview stat strip + PWA
> offline v1 (§8), and three new conventions (§10 items 12-14).
> **Documentation sweep 2026-12-16** — the Stories overhaul of 2026-12-15/16: the accuracy pass,
> offset doubles, the CROSS-REFERENCES block and its payloads (§6 "Cross-reference payloads"), the
> rendered audit and `tools/render-audit/`, the info-vis pass and its chart rules, the three reads
> modules and theme stacking (§8 Stories), the artist page's On screen card (§8 Artist page), and
> four new conventions (§10 items 15-18). Stale line-number references in the Stories section were
> replaced with symbol names — the file moved several thousand lines in two days.

---

> Visual-language contracts (hue wheel, badge tones, glyphs, control idioms) live in
> **DESIGN.md** — the design system of record since 2026-08-13. Structure and data live here.

## 1. What this is

**Rotation** (fuad.au) is a personal listening-history observatory built on Fuad's real last.fm
scrobbles (**~319,000 plays, 2006 → today**, user `fuadex`). It is *not* a last.fm chart mirror —
the design brief is **derived narrative insight**: correlations, patterns, portraits, and stories
the raw data doesn't state directly. Mobile-first. The site doubles as a design playground
(tweakable accents/typography) and is a companion piece to *Culture* (`Culture v2.html`).

- **Hosting:** GitHub Pages (repo `Fuadex/fuad.au`, custom domain `fuad.au` via CNAME).
- **Philosophy:** buildless, no bundler, no server. Everything the browser runs is static files.
- **Testing:** in production. Push to `main` is the deploy pipeline. This is deliberate.

## 2. Runtime architecture

Buildless **authoring**, precompiled **deploy** (Phase 0, 2026-07-07). React 18.3.1 UMD is
**self-hosted** (`react(-dom).production.min.js` in `rotation/`, byte-identical to unpkg,
SRI-pinned) — production has **no third-party runtime dependency**. Locally, every `.jsx` still
loads as `<script type="text/babel">` and compiles in-browser via `@babel/standalone` (dev-only,
still from unpkg); the CI staging step (`stage-site.js`, gated on `apps.json` `"precompile":true`)
**Babel-transforms each `.jsx` → `.js` in the staged `_site/` only** and rewrites `index.html`
to drop the Babel tag and load `defer` compiled scripts. So prod ships finished JS — no ~700 KB
Babel download, no per-load compile — while the local workflow stays 100% buildless. No router
library — hash routing (`#view/id`) in `rotation-app.jsx` with `pushState` +
`popstate`/`hashchange` sync. Components communicate via `window` globals
(`Object.assign(window, {...})` at the bottom of each file).

### Script tiers

**Tier 0 — eager (in `index.html`, with `defer`; first paint is the boot placeholder):**
| File | Role |
|---|---|
| `react(-dom).production.min.js` | runtime — **self-hosted** (Phase 0); Babel is dev-only + CI-only, absent from prod |
| `music-core.js` (~2.1 MB raw) | `window.ROTATION` — light ARTISTS records + everything first paint reads; loaded with `defer` |
| `music-rest.js` | EXPLORE, ALBUMS, AUDIO, ARTIST_CLOCK, SUB_ARTISTS, CLOCK_BY_YEAR, THUMBS_HI — **injected by `rotation-app` after first mount**, merges into `window.ROTATION`, rebuilds `expById`, flips `_restLoaded` |
| `artist-x.js` | the 12 heavy per-artist fields (bio, wd, members, mc, topTracks, topAlbums, similar, similarNames, styles, discogsGenres, spotGenres, origin) in an id-keyed map — **LAZY, injected on demand by the artist page and the map band** (audit 2026-09-22, B1: 879 KB gz that every route used to pay inside `music-rest`). Folds the fields back onto the same ARTISTS record objects via `Object.assign`, flips `_artistXLoaded`, calls `window.__rotArtistX`. `rotation-core.jsx`'s `ensureArtistX(cb)` is the one loader |
| `live-data.js` (~4 KB) | `window.ROTATION_LIVE` — daily live snapshot; loaded with `defer` |
| `rotation-live.jsx` | `useLiveNow()` — now-playing from the snapshot (no client API calls, ever) |
| `tweaks-panel.jsx` | design-tweaks drawer (accent hue, font, chart style, layout, density) |
| `rotation-core.jsx` | CSS + shared primitives: `GenCover`, `Spark`, `Bars`, `Radar`, hooks, `fmt` |
| `rotation-insights.jsx` | insight-engine (PROVIDERS array) + `InsightRow` |
| `rotation-views1.jsx` | `OverviewView`, `Popover`, `WallGrid`/`BubbleField` |
| `rotation-views2.jsx` | `ArtistView`, `AlbumView`, `TrackView`, `LiveView`, shared audio widgets |
| `rotation-worldmap.jsx` | `MapView` + `MapFlow` |
| `rotation-views3.jsx` | `StoriesView`, `SearchOverlay` |
| `rotation-explore.jsx` | `ExploreView` + filter machinery |
| `rotation-journey.jsx` | `StreamGraph` (shared by MapFlow / ArtistFlow) |
| `rotation-calendar.jsx` | `CalendarView` |
| `rotation-app.jsx` | shell: nav, routing, popover/search layers, tweaks wiring |

**Tier 1 — lazy (injected `<script>` on first need):**
| File | Global | Size | Loaded when |
|---|---|---|---|
| `day-series.js` | `ROTATION_DAYS` | ~18 KB / 7 KB gz | Overview mount — flat per-day play counts; powers the filter-reactive stat strip |
| `search-index.js` | `ROTATION_SEARCH` | ~360 KB | search overlay opens (`/`) |
| `media-index.js` | `ROTATION_MEDIA` | ~6.8 MB | Explore albums/tracks tab or its Sort / Era / Themes module coming into use (see "Explore loads its indexes on intent"), Album/Track view, song search |
| `track-audio.js` | `ROTATION_TRACKAUDIO` | ~2.7 MB | TrackView; Explore mount (the default chart plots it) |
| `track-previews.js` | `ROTATION_PREVIEWS` | ~2.4 MB | TrackView (30-s Spotify preview hashes; `PreviewBtn` rebuilds `p.scdn.co/mp3-preview/<hash>?cid=…`, constant cid) |
| `artist-flow.js` | `ROTATION_FLOW` | ~2.8 MB | first artist page ("How they played out") |
| `artist-detail.js` | `ROTATION_ADETAIL` | ~1.9 MB | long-tail mini artist page, Map lists |
| `world-map.js` | (topology + centroids) | ~98 KB | Map view |
| `geo-detail.js` | `ROTATION_GEO` | ~480 KB | first country/city selection on Map |
| `calendar.js` | `ROTATION_CAL` | ~128 KB | Calendar view |
| `calendar-detail.js` | `ROTATION_CAL_DETAIL` | ~2.1 MB | first day/week/month click |
| `calendar-lens.js` | `ROTATION_CAL_LENS` | ~310 KB | first time the Time page's Genre lens is picked |
| `calendar-lens-theme.js` | `ROTATION_CAL_LENS_THEME` | ~420 KB | first time the Time page's Themes lens is picked |
| `calendar-lens-day.js` | `ROTATION_CAL_LENS_DAY` | ~170 KB | first time the Time page's New, Sound or Age lens is picked (one fetch serves all three) |
| `calendar-culture.js` | `ROTATION_CAL_CULTURE` | ~195 KB | first time the Time page's Culture overlay is switched on |

Every routed view is wrapped in a `<Boundary>` (rotation-core) — a crash inside one page renders
a fallback card instead of blanking the site. Unknown hashes render a not-found card. The
`spotify-liked`/`spotify-engagement` overlays are **not** in `<head>` — `rotation-app` lazy-injects
them post-mount via `<script>` tags with `onerror` fail-opens (absent files just mean no hearts/bars).
The book vendor (`vendor-page-flip.js`) failure shows a message instead of crashing.

**Deploys are CI-built (since 2026-07-03):** Pages source = "GitHub Actions". The workflow builds
the dataset and uploads an explicit `_site/` staging list — generated data files are **not in
git** (`.gitignore`d; only `fuadex.csv`, caches, code, and the static `world-map.js` are
committed). `_config.yml` is a leftover from the Jekyll era, kept only as a rollback path.

**`stage-site.js` hard-fails on any missing file** (always, not only in CI — a local stage with
gaps is a broken bundle). `build-data.js` prints a readable `FATAL` if `fuadex.csv` is absent.
Hub root `index.html` is content-hash stamped (including `hub.css`) by `stage-site`'s `stampHashes`.

## 3. Data pipeline

```
last.fm API ──sync-csv.js──▶ fuadex.csv (20 MB, one row per scrobble, durable overrides applied)
                                   │
   enrichment caches (*.json) ─────┤
                                   ▼
                            build-data.js  (~11 s, local Node or GitHub Action)
                                   │
        ┌──────────────────────────┼─────────────────────────────┐
        ▼                          ▼                             ▼
  music-core.js +          9 lazy data files              console stats
  music-rest.js       (media-index, track-audio, …)
 (window.ROTATION)

last.fm API ──sync-live.js──▶ live-data.js (now playing, week/month windows, mood-lately, 72h clock)
```

- **Daily automation:** `.github/workflows/sync.yml` (cron 06:17 UTC + every push to main),
  three jobs: **build** (`sync-csv` → `build-data` → `sync-live` → `smoke.js` gate → stage
  `_site/`) → **deploy** (`deploy-pages`) → **persist** (commits the CSV delta *after* deploy —
  committing mid-build advanced HEAD and made Pages reject the deployment; fixed 2026-07-03).
  Secrets: `LASTFM_API_KEY`.
- **Weekly enrichment:** `.github/workflows/enrich.yml` (Mondays 07:40 UTC) incrementally
  refreshes last.fm tags/stats/bios + MusicBrainz origins/aliases for artists new to the
  library, committing the caches. Archive-based and Discogs enrichment stay local.
- **`sync-csv.js` `fixRow()`** applies durable manual corrections on every pull (see
  CSV-OVERRIDES.md): `<Unknown>`-artist recovery, Linkin Park "Mój Album" remap, bracket-tag /
  disc-number album merging.
- Local rebuild: `node build-data.js` from the repo root. No npm dependencies (stdlib only).

## 4. Enrichment layer

Each `enrich-*.js` is a standalone Node script that fills a JSON cache; `build-data.js` reads
whatever caches exist (all optional, graceful fallback). Keys live in env vars — **never in code,
never committed** (last.fm + Spotify keys live in `culture/.env`).

| Script | Source | Output cache | What it holds |
|---|---|---|---|
| `enrich-tags.js` | last.fm | `tag-cache.json` | artist → weighted tags (drives GENRES/families) |
| `enrich-stats.js` | last.fm | `artist-stats.json` | global listeners/playcount (underground index) |
| `enrich-bios.js` | last.fm | `artist-bios.json` | bios + **real** similar-artists lists |
| `enrich-mb.js` | MusicBrainz | `artist-mb.json` | mbid, relations (member-of), release-groups |
| `enrich-aliases.js` | MusicBrainz | `artist-aliases.json` | aliases (cross-script: ミドリ ↔ Midori) |
| `enrich-origins.js` | MusicBrainz | `artist-origins.json` | origin country/city, type Group/Person, **gender** (928), **life-span/ended** (358 disbanded) — 4,764 artists |
| — (manual) | — | `city-coords.json` | city → lat/lng for the map |
| `enrich-discogs.js` | Discogs | `discogs-cache.json` | weighted styles/genres per artist |
| `enrich-discogs-artist.js` | Discogs | `discogs-artist.json` | profile, members, URLs, images |
| `enrich-images.js` | Discogs | `artist-images.json` | primary artist images |
| `enrich-spotify.js` | Spotify API | `spotify-cache.json` | artist id/img/genres (post-2026 API gives little more) |
| `enrich-spotify-archive.js` | **local catalogue dataset** (`archive.zip`, local-only) | `spotify-albumart.json` (17,726 covers), `spotify-albummeta.json`, `spotify-artist-img.json`, `spotify-genres.json` | album covers, release year/type/label, artist imgs, genres |
| `.sptmp/cover-audit.js` + `caa-probe.js` (local) | dump raw join + MusicBrainz/CAA | `spotify-albumart-extra.json`, `spotify-albummeta-extra.json` | conservative fuzzy + Cover-Art-Archive cover fills; merged additively (base wins), safe from `--rematch` |
| `.sptmp/stage1-query.js` + `stage2-query.js` (local, archive pass 2) | dump parquets | `spotify-ids-derived.json` (462 name+title-corroborated artist ids), `spotify-albtracks.json` (total_tracks → media `[9]`), `spotify-genres-extra.json`, `spotify-track-links.json` (**39k ISRCs** + preview hashes + disc), `spotify-track-extra.json`, `spotify-collabs.json` (5,730 credit edges, unfiltered — play-filter at build when the feature ships) |
| `enrich-coverage.js` | (local caches + CSV) | console report | per-cache coverage by play-band + head-gap offenders — run before deciding any enrichment expansion |
| `enrich-spotify-tracks.js` | local catalogue dataset | `spotify-track-data.json` | per-track audio features (36.9k tracks; §6) |
| `extract-audio.js` | (aggregates track data) | `audio-features.json` | artist-level Sound DNA |
| `enrich-concerts.js` | Ticketmaster Discovery | `concerts-cache.json` | upcoming events, top-200 artists — **cache currently absent → Live tab hidden** |

**Archive workflow (heavy, local-only):** parquets are streamed out of `archive.zip` one at a time
into `../../.sptmp` (outside the repo), queried with DuckDB (`../../.dtmp/node_modules`, via NODE_PATH,
`PRAGMA memory_limit='48GB'`), then deleted. `archive.zip` + `*.parquet` are gitignored.
⚠ `node_modules` is **NOT** gitignored in this repo — never `npm install` here; use `../../.dtmp` /
`../../.sptmp` / `../../.babelcheck` at the GitHub root.

**`mb-lineups.json`** (crawl script local; see §5 "Lineups") — **1,061 bands / 4,919 member
entries** as of 2026-09-21, `{mbid, fetched, members:[{name, mbid, gender, roles[], begin, end,
current}]}`. It is the **primary** lineup/gender source (§5). *(The in-code comments quoting
1,001 / 4,633 predate the 2026-09-21 crawl extension — measure the file, don't quote them.)*

### The pin architecture (2026-09-21) — read this before touching any enricher

Known enrichment fragility: name-ambiguous artists cache the **wrong entity**, and because
every downstream store is fetched *under an mbid*, one poisoned id quietly poisons a whole
column of the payload. The durable fix is a three-layer model:

```
  artist-stats.json  ← the RAW last.fm layer. Whatever last.fm resolved. Never corrected in place.
        ↓ (beaten by)
  pins.json          ← the DURABLE CORRECTION LEDGER. Hand-audited, songs-verified, tracked.
        ↓ (both read by)
  every enricher + build-data's two mbid-as-identity sites
```

- **`enrich-stats.js` stays the raw layer *by design*** — it never fetches under an mbid, so it
  has nothing to correct; its write site says so in a comment (`enrich-stats.js:39`) and points
  at pins as the layer that wins downstream. **Do not "fix" a wrong id there.** A future last.fm
  scrape is expected to rewrite it, and that must not be able to re-poison anything.
- **Every enricher that FETCHES OR JOINS under an artist mbid takes the pin first**, via one
  identical helper — `const mbidFor = (stats, name) => (PINS[name] && PINS[name].mbid) ||
  (stats[name] && stats[name].mbid) || ""`. Six scripts carry it: `enrich-mb.js:62`,
  `enrich-origins.js:54`, `enrich-members.js:71`, `enrich-aliases.js:31`,
  `enrich-wikidata.js:55` (the Wikidata P434 MBID→entity join), `enrich-tm.js:60` (the `byMbid`
  Ticketmaster join). A **pinned name is also never blind name-searched again**
  (`enrich-origins.js:111`). That set is the complete re-poisoning surface — if you add an
  enricher that touches an mbid, it joins this list.
- **`build-data.js` consults pins at read time** (`:357`, `pinOf` at `:358`, 17 consumption
  sites) and, critically, at its **two mbid-as-identity sites**: the **CANON grouping key**
  (`:1164` — `mb ? "mb:"+mb : "nm:"+normName`, which decides which scrobble spellings are one
  artist; it uses raw `PINS[name]` rather than `pinOf` because ALIAS_NAMES isn't built yet at
  that point) and **`mbidOf`** in the CONNECTIONS block (`:3462`, used at `:3470` to collapse
  name variants into one graph node). **That first guard is what makes an un-merge permanent** —
  see the Eville/Evile case in §5.

**Ledger state 2026-09-21: 126 artist entries (plus a `_doc` key), 93 of them carrying an
`mbid`.** Every entry carries a `note` saying what was verified and what the stats-side id had
resolved to. Field inventory (counts measured 2026-09-21; the 2026-08-12 semantics below still
hold):

`note` 126 · `mbid` 93 · `clearImage` 25 · `origin` 20 · `clearStyles` 16 · `spotify` 15 ·
`tags` 15 · `bio` 14 · `react` 5 · `life` 5 · `died` 4 · `dropTags` 3 · `fam` 2 · `clearLife` 2 ·
`gender` 2 · `tmExclude` 1.

Pins field semantics (2026-08-12): `mbid`/`spotify`/`discogs` canonical ids ·
`clearStyles`/`clearLife` drop a wrong joined dataset · `origin`/`life`/`gender` hard overrides ·
`react` force the Reactivated badge (hand-curated ledger) · `tmExclude` skip a wrong-entity
Ticketmaster name-match (Bleach vs. an Italian tribute act) · `bio`/`tags`/`dropTags` override the
shipped bio/tag chips (Bleach multi-band last.fm text; LiSA collision tags) · `clearImage` skip a
wrong-entity Discogs/last.fm image and fall through to Spotify, whose cache entry can itself be
repointed by pinned id (the LiSA case: Discogs held an American Lisa, Spotify held BLACKPINK's —
cache repointed to the real LiSA by JP-market exact-casing search). *(No entry currently uses `discogs`.)*

### The answerless-body law (2026-09-21) — a parseable body is not proof of an answer

MusicBrainz returns **parseable JSON for its own failures** (`{"error":"Not Found"}` on a dead
mbid, the 503 rate-limit body, maintenance pages). The old guards accepted those and wrote an
**all-empty record**, which then **blocked its own retry** — `todo` skips cached names, so a
transient failure froze as permanent. That is the origin of the ~10.7% blank-stub class in both
`artist-mb.json` and `artist-origins.json` (the 594 + 661 entries).

The rule now: **an artist document without its own `id` is a FAILURE.** `enrich-mb.js:67-72` and
`enrich-origins.js:73-78` return `null` on `!json || !json.id`; every caller skips the write,
leaves the name **uncached** so the next run retries it, and **never clobbers a good record with
a blank** (`enrich-mb.js:124`; `enrich-origins.js:122/136/171`). Repair run: 1,328 rate-limited
refetches reclaimed 317 + 359 records with real data.

**`checkedEmpty: true` is a DATA-ONLY provenance tag, not a mechanism.** It marks records a
repair pass re-checked against MusicBrainz and confirmed genuinely empty at source — "this blank
is real, not a transient-failure stub". It currently sits on **262 rows in `artist-origins.json`
and 222 in `artist-mb.json`**, and **no code writes or reads it** (it entered via an ad-hoc
repair pass). It gates nothing; those records are skipped simply because they are in cache. It
was safe to add because every consumer reads named fields defensively — which was verified
before the marker went in. Treat it as a note to the next human, and don't build logic on it
without writing that logic first.

## 5. Identity & cross-cutting systems

- **THE slug contract (load-bearing — read this before writing any keying script).** Every
  dataset in Rotation joins on `slug()` from **`lib-slug.js`** (extracted 2026-07-11; build-data
  requires it, the frontend mirror is `R.slug` in rotation-core.jsx, and `smoke-test.js` freezes
  the contract in CI — e.g. `slug("ミドリ") === "a-2yw9ix"`). The empty→`"a-"+hash` fallback is
  what keeps CJK/non-Latin names apart: a plain ascii slug maps ALL of them to `""` and every
  key collides (this exact bug broke Spotify hearts/engagement for ミドリ in 2026-07). Rule:
  **never re-type the slug into a new script — `require("./lib-slug")`** (workshop scripts under
  `.sptmp/` included). Track/album keys are `artistSlug~titleSlug`; both halves must be non-empty
  (smoke-tested).
- **Artist id** = `slug(name)`: lowercase, non-alphanumerics → `-`; hash fallback `a-XXXXXXX` for
  fully non-Latin names. Same function at build time and runtime.
- **Album id** = `slug(artist)~slug(title)`; **Track id** = `slug(artist)~slug(track)` (routes
  `#album/…`, `#track/…` — mirrors media-index / track-audio keys).
- **Alias resolution:** `R.idForName(name)` — direct slug, then `ALIAS_TO_ID` (MusicBrainz
  aliases), then the **`CANON_MK` fuzzy tier** (2026-08-12): a `matchKey`-keyed map seeded from
  kept artists + their MB aliases + all HAND_MERGE folds (kept artists registered first so a fold
  can never shadow a real artist), plus leading-"the"-stripped keys. Catches source renames
  ("Wargasm (UK)") and spelling drift ("The Smashing Pumpkins") that the exact tiers miss — the
  New This Month ghost-new/dead-redirect fix. `R.played(name)` checks the ≥3-plays set through
  the same tiers.
- **Resolution layer (raw scrobbles → what you see).** One intermediary bridge sits between the
  raw last.fm rows and every display, so views never re-invent matching per card. Four stages,
  earliest to latest:
  1. **`folds.json` (identity, build-time merge).** Hand-auditable ledger of known artist/album/
     track spelling variants (`build-data.js` folds them at ingest — HAND_MERGE / ALBUM_FOLD /
     TRACK_MERGE). The variant name never survives into any Map; it's genuinely the same entity.
  2. **absorb / variant sidecars (aggregation links, rows preserved).** `album-absorb.js`
     (`ROTATION_ALBUM_ABSORB`, single→LP) and `variant-of.js` (`ROTATION_VARIANT_OF`). LINK not
     MERGE — the single/variant keeps its own browsable row; only aggregations + track→album nav
     resolve *through* the link. `R.resolveAlbum(key)` follows the absorb map (identity if unlinked
     or the sidecar hasn't loaded).
  3. **display-time match keys (`R.matchKey` / `R.matchKeyLoose`).** The last mile: when two data
     sources spell the same title differently at *render* time (a play row vs. an MB spine or an
     MB-kinds map), these give the shared normal form. `R.matchKey` = entity-decode (`R.decEnt`) +
     lowercase-alnum squash — the strict join key. `R.matchKeyLoose` additionally strips bracketed
     `feat.`/`ft.`/`featuring`/`with`/`w/` credits, `[Explicit]`/`(Explicit)`, and a trailing
     `- Single`, for when a play row carries a credit the canonical title omits (e.g. spine
     "Kingslayer" ↔ media "Kingslayer (feat. BABYMETAL)"). Defined in **build-data.js's emitted core
     IIFE** next to `slug()` (so it rides on `ROTATION` exactly like `R.slug`) — **never re-inline a
     `.toLowerCase().replace(/[^a-z0-9]+/g…)` title matcher in a view; call `R.matchKey`.**

  **Where new work belongs:** a new duplicate-spelling *class* → `folds.json` (identity). A new
  single that should feed its LP → an `absorb` entry (aggregation link, row kept). A view that needs
  to match a title from one source against another → `R.matchKey`/`matchKeyLoose` (the core API),
  never a fresh inline regex. **Auditing the ledger:** `../../.sptmp/fold-audit/audit-folds.js`
  (2026-08-12) mechanically ranks suspect spelling folds — title-core dissimilarity + interleaved
  independent play histories + local MB release-group evidence — born from the inverted NIN
  "Home" fold (a bulk-wave entry that renamed the canonical title INTO its bonus-track variant).
  Run it after any bulk fold wave; its only standing high scorers are the two deliberate
  LP-under-song-name exceptions (Nutronic, Daedric).
- **THE SONGS-ANCHOR IDENTITY LAW (hard, 2026-09-21 — Fuad: *"we should include a song-based
  test to follow-through"*).** Before **any** per-artist factual verdict — gender, vocals,
  origin, lifespan, lineup, mbid, similar — you must first establish **which real-world act the
  library artist IS**, by matching the owner's **scrobbled titles/albums** against the candidate
  entity's MusicBrainz catalogue. The bar: **≥2 title matches, or 1 plus strong corroboration.**
  Only then research that entity. A verdict whose identity step is missing is PLAUSIBLE at best,
  never CONFIRMED, and must not be applied.

  This is not a style preference; it is the lesson of a measured failure. The 2026-09 gender/vx
  audit confirmed its verdicts against whatever entity the **stored** mbid named — and when the
  songs test was applied retroactively, **9 of 12 applied vocals flips had to be reverted**: the
  library's *Eville* is a Brighton band, not UK-thrash *Evile*; *Bish* is the Japanese idol group
  BiSH (3 of 4 scrobbled titles), not a male UK DJ; *Aviana* is the metalcore band (12 of 16
  titles), not a female US Person. **Short and common artist names routinely resolve to the wrong
  real act, and research about the wrong act is worse than no research.**

  **The canonical case — EVILLE/EVILE, un-merged.** The poisoned id on the library's Eville was
  the *real Evile's* mbid, so CANON's `mb:` grouping key had been folding **two genuinely
  different bands into one row**. The songs test named it, the pin fixed it, and the pin-first
  guard at the CANON grouping site (§4) is what makes the split **permanent** against any future
  scrape. Note also what the law *saves*: in the lineup crawl, the name-must-match rule refused
  to attribute the Trent Reznor & Atticus Ross duo to solo Reznor, reporting no-match instead of
  an attractive wrong answer. Verified corrections land in `pins.json` with a `note` recording
  both the evidence and what the bad id had pointed at.

- **Lineups — `mb-lineups.json` is the PRIMARY lineup/gender source (2026-09-21).** Loaded at
  `build-data.js:405`; resolver ladder `mblOf` (`:421`): exact name → fold-alias → slug → a
  **last-resort normalised hop** (`_mblNorm`, `:419` — NFKD fold + strip combining marks, drop a
  trailing parenthetical, strip leading `the-`, both sides, tried **only** after the exact/alias
  misses). That last arm is what lifts dump matching to 999/1,001; the residual misses are
  correct rejections, not gaps. It feeds four things, each **ahead of** Wikidata / Discogs /
  `artist-members`:
  - the **LINEUPS insight** (`:3377-3431`; MB wins over Wikidata when it has ≥2 gendered members
    or simply more — `useMb`, `:3399`). Now **670 bands judged, 156 with women, women-band share
    0.31**, up from 223 / 43 / 0.21 before the integration.
  - **artist `members`, current lineup first** (`mblMembersOf`, `:424-429`; emitted `:2105` core
    and `:5451` long-tail). 318 lists reordered, none shortened.
  - the **`vx` vocals fallback** (`mblVoxCode`, `:461-467`) — verified `vocals.json` still wins.
  - **`genderOf`'s lead-vocalist rule** (`:470-477`), with `mblVoxGender` (`:469`) inserted
    between the artist's own MB gender and the legacy `mb-artists` path.

  **The vocalist ladder breaks ties by TENURE, not array order** (`_mblVox`, `:448-458`): four
  credit tiers (current+lead vocals → any lead vocals → current+vocals → any vocals), and within
  a tier the longest stint wins (an open-ended stint counts to this year). That one change flips
  the Cranberries' glyph to Female with **no data edit** — two "lead vocals" members, neither
  current, and array position had been picking Niall Quinn (one year) over Dolores O'Riordan
  (28). The legacy `mb-artists` path (`:371-392`) still has no tiebreak; it is the fallback, and
  fixing it is only worth doing if something still falls through to it.

- **Colour system 1 — artist hue:** each artist inherits its genre **family** hue from the
  v2 wheel (15 families, 2026-08-13 — the full hue + Sound-Map position table is DESIGN.md
  §1.3; anchors: Thrash 4 red, Heavy/Doom 24, Hip-Hop 46, Alt/Indie 60, Jazz 40, Punk 96,
  Classical 150, Electronic 190, Industrial 214, Shoegaze 252, Prog 282, Score 308, Pop 332,
  Metalcore/Nu 346, Other grey), falling back to a name-hash hue. Consistent everywhere
  (bars, covers, radars).
- ~~Colour system 2 — track mood dots~~ removed 2026-07-04 (hue-as-scale unreadable; Fuad:
  "bloated"). Track mood now lives only in tooltips + the track page's quadrant.
- **`GenCover`:** generative cover art from name+hue, auto-upgrading to Discogs thumb (`THUMBS`)
  or Spotify image (`SPOTIMG`) when available. Real album covers exist only where the archive had
  them (`spotify-albumart.json`); otherwise generative.
- **`imgProxied` (core export, 2026-08-22):** rewrites Discogs/coverartarchive/Deezer/Wikimedia
  image urls through the img.fuad.au Cloudflare edge proxy (source `/img-proxy.worker.js`, rules
  in `/HUB.md`). Always pair it with a fallback step to the DIRECT url — GenCover's chain and the
  shelves covers do this — so proxy failure degrades to pre-proxy behaviour. `i.scdn.co` is
  deliberately NOT proxied; don't add it.
- **Taste percentiles:** `AUDIO_DIST` = play-weighted CDF (permille) per audio axis over the whole
  library — powers "more energetic than 87% of what you play" phrasing and the dashed
  "your average" overlay on DNA radars.

## 6. Data model (compact formats — check before consuming)

> **2026-08-13 additions:** `liked-meta.js` now also ships `ROTATION_LIKED_AUDIO_X`
> (liked-key → TA-shaped extended audio row, parquet-derived — the Liked tuner's fallback for
> unscrobbled saves) and `ROTATION_LIKED_VX` (liked artist slug → vocals code — liked-only
> artists have no byId/expById record, so vx must ride here). `portraits.js` field model:
> `gist`/`by`/`liner`/`arc` are the FRONTAL read (Fable syntheses where approved);
> `linerPrev`/`arcPrev` hold a superseded read for the flick face; `note2` is a footnote
> rendered under the open full read. `liner2`/`arc2` are retired. Scrobble ingest drops
> `NON_ARTISTS` (build-data.js) — news domains / trailers / video noise — before any counting.

> **2026-09-21 additions.**
>
> **`INSIGHTS.THEMES`** (built `build-data.js:3291-3375`) now ships the full grid, additively —
> existing consumers are untouched:
> `{ names[18], covered, coveredPlays, totalPlays, shares[], exemplars, exemplarsAll, arc,
> matrix, artists[14] }`.
> - **`matrix` = `{ years[], plays[], rows[] }`**, parallel arrays: `rows[i][j]` is year
>   `years[i]`'s **per-mille** share (an int — no float dance) of `names[j]`, for **every**
>   theme, under the same `tot >= 400` year filter as the arc and folded into the arc's own walk
>   (no extra pass). On the 2026-09-21 build: **17 qualifying years × 18 themes.** The arc stays
>   the top-6 view; the matrix exists because the Lyrical diet must let the audience stack **any**
>   theme across years, and a top-6 arc cannot feed that.
> - **`exemplarsAll`** = the same row shape as `exemplars` (top-3 played tracks per theme) but
>   for **every theme that has at least one** — 18 of 18 currently, against `exemplars`' top-8 —
>   so a stacked year can be clicked through to real tracks whichever theme it names.
> - Cost, measured on a real build: **+9.5 KB raw / +1.5 KB gzip** on `music-core.js` (most of
>   the raw bytes are repeated key names and artist strings, which gzip already eats).
> - **`covered` / `coveredPlays` / `totalPlays` are the honesty line** — 28,253 tracks carrying
>   236,194 of 322,927 plays (**73.1%**) on that build. Any "what the words are about" copy that
>   states a share must divide through these, not through the whole library.
>
> **Artist field `mc`** (`mcOf`, `build-data.js:441`; emitted `:2106` core and `:5452` long-tail;
> in `ARTIST_HEAVY` `:6540`, so it rides the **deferred** shards — +0 bytes on first paint,
> ~6.6 KB raw across rest/detail). It is the length of the **leading run** of `members[]` whose
> names are in mb-lineups' `current:true` set — a prefix count rather than `cur.length`, so it
> survives the Set de-dupe with the other member sources and the slice cap, and stays honest when
> one person holds both a current and an ended membership row. **Absent = the dump has never
> heard of this artist (unknown); `mc: 0` = the dump knows the band and says none of these are
> current.** ⚠ Emitted but **not yet read by any client** — the artist card decides currency from
> the lineup shard's per-member `c` flag instead (`rotation-artist.jsx:788`, `:2073`:
> `m.c == null ? !m.t : !!m.c`).
>
> **`mb-lineup.js` shard** (built `build-data.js:4728-4803`; a **gitignored CI artifact**, so
> never census it for counts you intend to publish). Key = canonical artist slug →
> `{type, area, from, to, aka?, members:[{ n, g:"M"|"F"|"X"|"", i:[roles ≤4], f, t, c:1|0 }]}`.
> Sourced **mb-lineups first, mb-artists as fallback** — a strict **superset** of the old shape
> (adds `c` and the `X` gender), deliberately, so a stale cached shard renders exactly as before.
> Roles are filtered of MB relationship *attributes* (`additional`/`original`/`eponymous`/…),
> ranked vocals-first, backing/other vocals dropped when `lead vocals` is present, capped at the
> card's own 4 chips. As of the local build: 927 artists, 849 with a roster.
>
> **`INSIGHTS.ROLLING_12M`** — top artist + top track over the 365 days ending at the **newest
> dated scrobble** (data-relative on purpose, so a stale build stays honest). Feeds the Overview
> card that used to say "2026 so far".

**Core/rest split (Phase 0, 2026-07-07; artist-field split 2026-07-18):** `window.ROTATION` is
assembled from **`music-core.js`** (loaded with `defer`, ~2.1 MB raw) + **`music-rest.js`**
(injected by `rotation-app` after first mount). Core carries light ARTISTS records (without the 12
heavy prose/relationship fields) plus everything the Overview first paint reads (TOTALS, NOW,
RECENT, TREND, INSIGHTS, YEARS, THUMBS, SPOTIMG, GIGS, TOUR, SUBS, GENRE_FLOW, FAMILIES, helpers)
and **`EXPLORE_N`**. Rest carries: **EXPLORE, ALBUMS, AUDIO, ARTIST_CLOCK, SUB_ARTISTS,
CLOCK_BY_YEAR, THUMBS_HI**. Core stubs deferred keys empty and sets `_restLoaded=false`; rest
merges them, rebuilds `expById`, flips `_restLoaded=true`, and calls `window.__rotRest`.

**Third tier — `artist-x.js` (audit 2026-09-22, B1).** The 12 heavy fields (bio, wd, members, mc,
topTracks, topAlbums, similar, similarNames, styles, discogsGenres, spotGenres, origin) rode
`music-rest` until this audit: 879 KB gz — 43% of that file, 23% of the entire every-route
baseline — for data only the ARTIST page and the map band read. They now ship in their own lazy
file, injected on demand by `rotation-core.jsx`'s `ensureArtistX(cb)` (the artist page asks at
mount; the map band asks when a slice/period goes active or the albums/songs pane opens). Its tail
does the same `Object.assign` onto the same records `R.byId` holds, then flips `_artistXLoaded`
(core stubs it false) and calls `window.__rotArtistX`. **Until it lands a kept record simply LACKS
those keys** — the shape every reader already guards (`a.topAlbums || []`) and the same shape a
long-tail artist has before `artist-detail.js` arrives. Bare filename, no `?v=`: unlike EXPLORE
(whose `s` indexes join a fresh SUBS table, hence `REST_V`), this payload is id-keyed prose and
lists with no cross-table join, so a stale pairing degrades rather than corrupts. **Guard rule:** every non-Overview view reads a
deferred key, so `rotation-app` gates them behind `restReady` (a "loading your library…" card) and
mounts them FRESH once rest lands — so their `useMemo`s never cache empty. The Overview map band is
gated the same way. Node consumers (smoke, sync-live, extract-audio, enrich-spotify) evaluate both
files in one context to reconstitute the whole object.

**`window.ROTATION`** (music-core.js + music-rest.js) keys:
`ARTISTS` (kept = **top 400 by plays** (~100-play cutoff, raised from 200 on 2026-07-04:
206→3.5 MB, 400→4.4 MB, 1000→6.5 MB — 400 chosen) + per-year top-10 union; full records:
name/id/plays/hue/tags/country/members/bio/similar/…, `vx` = ordered vocalist genders from
`vocals.json` ("fm" = female+male in lineup order, "" = instrumental, absent = unknown),
`life` = {type, ended, end, react} with `react` from the pins Reactivated ledger),
`ALBUMS` (top 120 + 4/kept-artist ≈ 1,572), `TRACKS` (top 50), `GENRES`, `FAMILIES`, `SUBS` + `SUB_ARTISTS` + `EXPLORE`
(~6,000-artist universe: `{id, name, plays, hue, s:[subIdx], co, ci, g, vx, ty, yp:{year:plays}(top 3k)}`),
`CLOCK` + `CLOCK_BY_YEAR` + `ARTIST_CLOCK`, `YEARS` (per-year top artists/albums/tracks),
`ERAS`, `TREND` (26 wk), `TOTALS` (incl. `exactHours`, `explicitPct`, `avgTrackSec`,
`discoveryRate`, `perDay`, `streak`, `topDay`), `NOW`/`RECENT`, `INSIGHTS` (see below),
`CONCERTS`/`CITIES` (empty unless concerts cache exists), `GENRE_FLOW`, `THUMBS`, `SPOTIMG`,
`AUDIO`, `AUDIO_DIST`, plus runtime helpers `slug`, `byId`, `expById`, `idForName`, `played`.

**`INSIGHTS`** sub-keys: `MILESTONES`, `OBSESSIONS`, `ALBUM_OBSESSIONS`, `FLAMEOUTS`,
`LIFETIME_TRACKS`, `ARTIST_ERAS`, `INCUBATION`, `COMEBACKS`, `WONDERS`, `NIGHT_OWLS`,
`DISCOVERIES`, `YEAR_PEAKS`, `ON_THIS_DAY`, `UNDERGROUND`, `GEOGRAPHY`, `STYLE_ATLAS`,
`ADOPTION`, `CONNECTIONS`, `RECOMMENDATIONS`, `REVISIT`, `LIFESPAN` (MB life-spans × your
timeline: ended-while-listening, graves, elders, median band life, worst year), plus the
**Phase 3 (2026-07-07) sessions layer**: `SESSIONS` (total/median/longest sittings/bingeShare +
`sittings`{top,byAlbum} album front-to-back + `segues` X→Y), `SEASONALITY` (monthly + top
seasonal artists), `TASTE_ERAS` (auto-segmented chapters w/ topFams + shift diffs),
`LIFECYCLE` (flameout/perennial/slow-burn classes + `burningNow` w/ flare%).
**Missing from the list above and shipping since (audited 2026-09-21, `build-data.js:3924-3930`):**
`LANGUAGE`, `MOTHER_TONGUE`, `MOOD`, `THEMES`, `LINEUPS`, `AUDIO_DRIFT`, `HOUR_SOUND`,
`CONCERT_EFFECT`, `ALBUM_DECAY`, `ROLLING_12M`, `STREAK`.

**Artist audio row** — `R.AUDIO[artistId]` =
`[energy, valence, acoustic, tempo, dance, instr (0–1), major, popularity 0–100, followers, loudness dB, speechiness, liveness, avgTrackSec]`.
**Two popularity signals coexist — don't conflate them (clarified 2026-08-18):** the Explore
*attributes axis* named "popularity" plots **last.fm listeners** (`row.listeners`, log scale —
wide dynamic range, all-time reach), while the Explore *sort chip* "popularity" and the artist
pane read **the 0–100 index at `AUDIO[7]`** (recency-weighted, catalogue-snapshot, quantized —
the deep tail all sits 0–20). `pop === 0` can be a source null coerced to 0, not a real score
(26 artists affected as of 2026-08-18; the one confirmed-wrong case is a split-entity fragment,
fixed by an artist fold — see Novelists in folds.json — not by touching the axis).

**Track audio row** — `ROTATION_TRACKAUDIO["art~track"]` =
`[durSec, popularity, explicit, trackNo]` + when features exist
`[energy, valence, acoustic, tempo, dance, instr (0–100), loud dB×10, live, speech, key 0–11|-1, mode 1maj/0min/-1, timeSig]`
(tempo remapped: `(bpm−50)/140` clamped).

**Media index** — `ROTATION_MEDIA`:
`albums = [title, artistIdx, plays, firstYear, lastYear, yearTail, coverUrl, [relYear,typeChar,label], dna?]`
(dna `[8]` = play-weighted `[energy, valence, dance, acoustic, instr, tempo]` 0–100);
`tracks = [title, artistIdx, plays, albumIdx, yearTail, trackNo?, energy?, valence?]`.
`yearTail`: single year number, or flat `[year, plays, …]`.
`vof = { variantTrackRowIdx: canonicalTrackRowIdx }` (2026-11-26): curated track `variant` folds
(folds.json) keep their own rows (LINK not MERGE), and this map is the consumable link — search
resolves hits through it so folded titles land on the canonical, deduped. Built in build-data.js
from `VARIANT_TRACK_TO`, chain-followed with a loop guard; sweep tool: `tools/fold-search-sweep.js`
(re-run after fold-ledger changes).

### Cross-reference payloads (2026-12-15/16)

Everything below is produced by the **CROSS-REFERENCES block** at the end of `build-data.js`
(just above `const CORE`), except the first three rows, which their own builders now emit. All of
it is optional to a reader: a missing input at build means the field is absent, and the page
renders what it rendered before.

| shape | where | notes |
|---|---|---|
| `YEARS[].months` = `[plays, topArtist, topArtistPlays, hue]` × 12 | core | `[0]` for a silent month. `YEARS[].peakDay` is re-derived after the offset-double block, so it never crowns a doubled day |
| `THEMES.artists[].mix` | core | per-mille share per theme, aligned to `THEMES.names` |
| `ON_THIS_DAY[mm-dd].song` = `{artist, title, plays, hue, artistId, id, means?}` | core | the date's most-played track across all years (≥3 plays); `id` and `means` are attached in CROSS-REFERENCES |
| `TOTALS.topDay.setAside`, `YEAR_PEAKS[].aside` | core | how many doubled days outranked the record shown |
| row fields `means` · `saw` · `gig` · `next` · `react`/`reactYear`/`saw` · `seasons` · `nights` | core, on existing INSIGHTS rows | see the cross-reference table in §8 Stories |
| `INSIGHTS.READ_COVERAGE` = `{ "<era span>": pct }` | core | keyed by the span strings in `reading.js` |
| `INSIGHTS.SCORES` = `{works, plays, top[≤24], lifted, measurable, spike}` | core | rows `{t, k, y, c, r?, f?, d?, plays, artist, artistId, hue, album, before?, after?}` |
| `INSIGHTS.THEME_WEB` = `{songs, themes[{t, n, plays, songs[4]}], pairs[[i, j, shared, lift]], apart[3]}` | core | 28 core themes (30+ read songs), ~25 KB |
| `INSIGHTS.THEME_YEARS` = `{years, cov, themes[{t, v[], d, pk, song?}]}` | core | `v` per-mille of that year's read plays; `d` per-mille points, last three years minus first three; `pk` index into `years` |
| `INSIGHTS.DEVICES` = `{songs, named, devices[{k, d, n, artists[≤5], songs[4]}]}` | core | a census of the reads' `built` notes by their own wording — see §8 |
| `ROTATION.SCREEN` = `{works[{t, k, y, c?, r?, f?, w?, d?}], by{artistSlug: [[workIdx, role, plays, track?]]}}` | **deferred** (`music-rest.js`; stubbed `null` in core) | role `"s"` score / `"g"` song |
| `window.ROTATION_THEME_YEARS` = `{songs[[artist, title, id, means]], cells[theme][year] = [nSongs, songIdx, plays, …]}` | **lazy** `theme-years.js` (~135 KB) | the songs behind each cell of Themes through the years: how many carried the theme that year, then its four most-played as indexes into `songs`; themes and years in `THEME_YEARS` order; fetched the first time the grid is touched; untracked build output in the rotation deploy list |
| `window.ROTATION_THEME_SONGS` = `{artists[], songs[[artistIdx, title, plays, mask, means]]}` | **lazy** `theme-songs.js` (~680 KB) | `mask` = one bit per `THEME_WEB.themes` index; pre-sorted by plays; untracked build output in the rotation deploy list |
| `window.CULTURE_ROTATION` = `{cultureId: [artist, artistSlug, plays]}` | **written into `../culture/rotation_links.js`** | Culture's Reader reads it; untracked build output in the *culture* deploy list |

**Build inputs the block reads:** `llm-about.js` (reads: `means`, `built`, `themes`), `reading.js`,
the assembled `GIGS`, the tour next-date maps the tour block leaves on `globalThis`, `../culture/`
`data.js` · `imports.js` · `wishlist.js` · `cast_data.js` · `wishlist_cast.js`, and the hand ledger
**`screen-links.json`** (`aliases`: composer credit → library artist; `links`: placements no album
title or composer credit can show). The build prints one line per product (`screen:`, `theme web:`,
`theme years:`, `devices:`, `on this day:`, `cross-references:`) — read them after any change here.

**`window.ROTATION_LIVE`** (live-data.js): `total`, `now`, `recent[20]`, `week`
(plays7/weekAvg/topArtists/topTracks/newArtistsThisWeek), `month` (newArtists/deepest), `mood`
(energy/valence vs base), `clock72` (72 hourly bins), `updated`.

## 7. Views & navigation

Nav: **Overview · Stories · Explore · Shelves · Calendar · (Live)** — Live auto-hides when
`R.CITIES` is empty (it currently is). The **Spotify** tab is hidden from the nav but routable
at `#spotify` (hidden again 2026-07-18 by Fuad). The Map page was **ported wholesale into Overview**
(2026-07-05, `OvMapBand` lazy-mounts the full `MapView embedded` on scroll; `#map`/`#journey`
legacy-route to Overview). Two more hidden routes are prototypes, linked from nowhere: **`#lab`**
(`rotation-lab.jsx`) holds chart forms that have not found a home — the book of Stories
(`rotation-book.jsx`), a bump chart of artist rank by year, a spiral of weeks and a month-of-year
ridgeline. A prototype leaves the lab when a view takes it: the fingerprint, lyrical diet and
genealogy went to Stories on 2026-09-21, and the adoption beeswarm, the shared-members arc diagram
and the year-on-year slope graph were removed on 2026-12-16 because Stories already tells them
("Music age", "Connected by blood", "Who rose, who fell"). **`#lab2`** (`rotation-lab2.jsx`) is the
Overview fact-card prototype. `#calendar/YYYY-MM-DD` deep-opens a specific day. Detail routes: `#artist/id`, `#album/id`, `#track/id`,
`#explore/tag` (seeds a genre filter). **Explore also serializes its full active slice into the
hash** (`#explore/y=2019;s=Industrial;m=dark-intense;c=1.5.9;k=albums`) — bookmarkable and
refresh-proof; `;`-separated because parseHash url-decodes once. Legacy routes
(charts/clock/sound/eras/mood → explore, journey → map) still resolve. **The Overview date +
map genre/mode filter (`#overview/y=2019`, `p=month~2019-06`, `f=Japanese`, `s=<subgenre>`,
`md=country`) and the Shelves mode/lens (`#shelves/l=mood`, `m=wrap`) also serialize into the
hash** (Phase 1) — genre by NAME (reorder-proof, matches Explore). (Map place-selection isn't
serialized yet.)
Global: `/` opens search;
popover layer; tweaks drawer.

## 8. Feature inventory (what is SHIPPED today)

### Overview (the command centre — bento + full Map, redesigned 2026-07-04)
- ≥981px pulse (ONE row): **scrobbles(3) · streak(2) · Recently played (3, capped scroll
  well, 6/12/18 selector) · now-playing(4, top-right)** — streak+recent squeezed centrally.
  Fixed the 981–1099px break (the old `.ov-calslot` had no base grid-column and collapsed
  to a 1/12 sliver; slot removed).
- **Top artists** module is dissolved — lives on as the map Results' grid display.
  (`TopArtistsPeek` in rotation-views1 is currently dead code.)
- **THE MAP BAND** (`OvMapBand`, lazy-mounts on scroll): the **full MapView** as a
  **3:3:2 height-matched row — map | taste-flow | Results**; **row 2 = deepest places
  stretched under map+flow, calendar rail (`OvCalRail`, slotted via `calSlot`) squeezed to
  its right under the Results**. Results is a flexed scroll well (can't inflate the row;
  list default, list⇄grid toggle, 2-col cover grid) with a **"✕ place" clear chip** in its
  header; clicking a selected city bubble again also deselects. MapFlow's interactive legend
  is the only genre legend (static FAMILIES strip removed 2026-07-04; metric gradient still
  shows for by-sound colouring). Global "clear filters" button stays in the band head.
  MapView reports filtered totals up (`fStats`, incl. a `slice` flag) so the **stat strip
  reacts to the active filter**: hours + distinct artists, and **avg/day + share-of-history
  follow the place/genre slice as well as the date filter** (Phase 1 — `fStats.plays` folded
  with `day-series.js`); **heaviest-day** recomputes for a date window but stays lifetime under
  a place/genre-only filter (per-slice heaviest needs a heavier export); the "Right now" insight
  feed runs full-width below, 4 cards across. Calendar year-scrub still drives the map;
  day/week click filters Results via calendar-detail. ⚠ day-level map *dots* filtering
  still needs a per-day geography export.
- **"Where to dig"** chip strip · **"Your portrait"** prose verdict.

**What the 2026-12-16 audit changed on this page.** *Decades* counts plays by the decade each artist
debuted (`INSIGHTS.ADOPTION` unfiltered, `fStats.debutYears` under a filter) and now says so everywhere;
it never was a release-decade card. *Of plays* (`resShare`) divides a place / genre / year slice by
`resUniverse` (the plays of `R.EXPLORE`, artists with 3+) and a calendar pick by the day series total,
so it is 100% unfiltered. *Since* and the anniversary provider read `TOTALS.fdAnchor` (first dated
play), never `TOTALS.since` (the assumed start of the undated span); the tile is also clamped to it,
because the map's year aggregate includes the undated years. *Blind spots* rows print the reader's own
plays. The insight providers get `_localNow()` — the local wall clock re-expressed as a UTC instant, so
their `getUTC*` reads are the reader's date. Below 760px the pulse cards stay in page order, after the stat strip (the
2026-12-16 `order: -1` was reverted the next day). The map's year slider keeps a 30px tap area on phones
through `.map-years .map-slider` (content-box clip — the selector must outrank the base `.map-slider` rule,
whose background shorthand resets the clip and paints the whole tap area). On Time, below 700px the seven lens pills and the
Gigs / Culture marks share one sideways-scrolling row (`.tl-lensrow`, right-edge fade; "show all genres / themes"
pins sticky at its right end) and the less→more scale stays under the grid; on Gigs, a tour row's countdown
("in 7 mo") stacks under its date below 700px (`.gv-tour-dw`, `display: contents` on desktop); on Liked, the genre chips are one sideways-scrolling row below 760px. Click-only rows and tiles spread `window.rKb(fn)`. `rotation-app` restores scroll on Back itself
(`_scrollMemo`, `_restoreScroll`; `history.scrollRestoration = "manual"`).
*Map band:* `periodData` carries the period's true plays `t` and `byYear`; `fStats` gained `artistsExact`, `listedPlays`, and `albums` / `songs` are null until artist-detail has loaded. Place rides the URL as `c` / `ci`. The three heavy shards load on first need through `ensureShard`. `StreamGraph` takes an optional `labelPx` (minimum on-screen font size, from the measured width; the map band passes 7). The taste-flow has no hover popup, by Fuad's word. On touch EVERY tap is picked in `onMapTap` (run on the click that follows pointerleave; bubbles carry `data-key`, and a bubble's own `onClick` stands aside for touch). The pick is made from the POINTERDOWN point (`tapPt`), never the click's coordinates: phone browsers move a tap onto the nearest small clickable element before dispatching the click, and small bubbles are drawn over big ones (a finger on the United Kingdom arrived as a click on Ireland). Under the finger, the bubble whose centre is nearest in its own radii wins; outside all bubbles, the nearest edge within `TAP_REACH`; the bubble already read keeps the second tap only if the tap is on it or within `HOLD_REACH` with nothing else under the finger. Zoomed in, a one-finger pan starts only after `TAP_SLOP` screen px of travel, so a tap that drifts is still a tap. The hint line names a hovered or tapped city inside an opened country too. `tools/render-audit/maptap.js` taps like a thumb (land, drift, lift) and checks all of this.

**THE STAT STRIP — every tile follows every filter (2026-09-21).** The strip is `statSlot`,
passed into `OvMapBand` from `rotation-views1.jsx:786-866`. Ten tiles in source order: hours ·
artists · albums · **since** · songs · seen live · avg/day · **plays / artist** · **peak year** ·
of plays. Three rules it now obeys:

1. **No time-only impostors.** "days played" and "peak day" read the *day-series* time window
   only — and day-series carries no place and no genre, so under a place/genre filter they
   silently kept showing unsliced lifetime numbers next to sliced ones. They are now **SINCE**
   (the earliest year the current slice has plays in, `:825`) and **PEAK YEAR** (the slice's
   heaviest year, exact count in the tooltip, `:857-858`). Both come off a `year → plays`
   aggregate the worldmap's `onStats` pass builds from each Results row's already-resident `yp`
   (`rotation-worldmap.jsx:642-657`), **clamped to the picked window** under a year or calendar
   pick (`calWindowYears`, `:415-421`) — so a 2013 pick can never report a lifetime 2017 peak.
   `peakYear`/`sinceYear` ride the payload in all three report branches (`:661`, `:666`, `:669`).
2. **One slot, one quantity.** The tile that used to shape-shift between depth / share% /
   of-history is always **PLAYS / ARTIST** now (`:830-832`, `:847-849`). Unfiltered it reads
   **lifetime over lifetime** (`T.scrobbles / T.artists`) on purpose — so the number is
   rebuildable from the ARTISTS tile two cells over, which shows the whole library rather than
   the Explore-eligible set; filtered it reads the slice over the slice's own artist count. The
   caption is fitted (`.ov-stat-fit`) rather than amputated. *(Note: the tile the code's own
   comment calls the "Tenth stat" is a different one — "of plays", the Results-list share at
   `:859-864`.)*
3. **Years are strings, and they cross-fade.** A year deliberately never tweens — counting
   through intermediate years reads as a date glitch — but a hard swap snapped while every
   numeric neighbour eased. `Stat` (`:535`) takes the non-numeric branch for a `String(...)`
   value and remounts a keyed `.ov-yrswap` span with a ~.28s fade; reduced-motion turns it off.

Albums and songs genuinely filter too (the Results machinery already computes the slice's
albums/songs via `resultMedia`, so those counts ride the `onStats` payload), and "7 / sitting"
became active **days** in the current slice.

**The strip never actually tweened until 2026-09-21.** `Stat` was declared *inside*
`OverviewView`, so every render minted a new component type, React remounted the whole strip,
and a remounted `TweenNum` starts at its target — measured over CDP as a one-frame 7,800 → 23
swap. Hoisting it to module scope is what finally delivered what the earlier TweenNum migration
was for. `TweenNum`'s rAF step also gained a zero clamp (a first frame timestamped before the
effect's `performance.now()` extrapolated backwards into negative millions).

**Scrobbles card — pace + milestone ETA (2026-09-21).** Under the live total, one
Streak-grammar line: `'26 pace 20.5k · 325k in ~54d` (memo `rotation-views1.jsx:707-721`,
render `:883-886`, exact figures in the title tooltip). Year-to-date is summed off the baked
day-series with the live delta added on top; **day-of-year clamps to 7** so early January
can't project one wild afternoon into a 60k year; the ETA targets the **next round
five-thousand via `ceil()` from the live total**, so it can never name a milestone already
crossed. It looks *forward* — which is the whole point, because the milestone **progress bar**
and the backward-looking "last crossing" line are both gone (`:890-894`; `INSIGHTS.MILESTONES`
still ships and Stories' record book still reads it). The artist page's own milestone progress
bar went the same way for the same objection (`rotation-artist.jsx:1736-1742`).

**Other 2026-09-21 Overview rulings:** On this day dropped its "Biggest:" line and This week
dropped the NEW row (both were stretching their pulse row, 161px → 126px, four cards level
again); On-this-day year rows wear the eased `.ov-hovrow` wash like every sibling module's
clickable rank, and compressed 3 rows → 2 in In-season's row grammar (22px cover, `.ov-tx` name
over an `.ov-mi` "YYYY — on this day" sub, trailing count) so the pulse row reads as one family;
"2026 so far" became **LAST 12 MONTHS** off a small `ROLLING_12M` insight (the 365 days ending
at the newest dated scrobble — data-relative, so a stale build stays honest), rendering top
artist *and* top track in the Recent/On-repeat row convention; `.xp-carditem` in Explore
finally answers hover (a cover tile has no background box to wash, so a 2px lift plus a gentle
sleeve brightness stands in).

### Insight engine (rotation-insights.jsx)
Providers (score-ranked, de-duped, day-jittered): first-scrobble anniversary countdown, next
round-total milestone, artist about to tip a round play count, distinct-artist milestone, week in
review (vs weekly average), new-this-month + deepest dive, mood lately vs baseline (quadrant),
top of current year, last-72h histogram, on-this-day through the years (±3-day fallback),
comeback of the day, top-artist share, discovery rate, daily intake. Failures are swallowed
per-provider.

### Stories — the long-read feed, RESTRUCTURED into nine chapters 2026-09-21

The 2026-07 flat feed (and the four-chapter re-cut after it) is history: chapter IV had
swallowed 29 of 43 sections and 60% of the feed under a title about geography. The feed now
rides a **story** — what the library is made of, when it happened, what burned, what lasted,
the habits, the people, the sound, the words, the verdict. **45 sections** (`rotation-views3.jsx`,
`StoriesView`; the nine dividers are inline `.st-chapter` literals, not a list — find them by
`st-chapter`, each with a dated comment; line numbers drift with every edit and are no longer
quoted here).

| | chapter | sections |
|---|---|---|
| — | *(hero)* | On this day *(the date's artist, and since 2026-12-15 its most-played song with the line its read gives it)* |
| I | **Depth & discovery** | How deep it goes · When the taste turned · Music age · The songs you own twice · Blind spots |
| II | **Years & seasons** | Chapters · A year in review · Who rose, who fell · Music for a season · After midnight |
| III | **The burn** | Right now · The incubation · Their era · Obsessions · Album weeks · Flameouts · One-day wonders |
| IV | **What lasted** | Gathering dust · Comebacks · The constants · The streak |
| V | **Habits & landmarks** | How you listen · The unfinished records · What follows what · Heaviest days *(record book: year peaks + Milestones as its second facet)* |
| VI | **People & places** | First contact · Who brought you here · Connected by blood · Lineups · The ones that ended · The concert effect · **The scores you lived in** *(2026-12-15)* · Origins |
| VII | **Sound & style** | Style atlas · Sound drift · The comfort zone |
| VIII | **Words & moods** | Languages *(Language drift folded in)* · Mother tongues · Sounds happy, reads dark |
| IX | **The verdict** | Lyrical diet · **Themes through the years** · **What travels together** · **How the songs are built** *(the three reads modules, 2026-12-15)* · **The Reading** |

The order is the argument: everything above chapter IX is the evidence — sound, years, words,
places — and **The Reading is the verdict, so it reads last.**

**The rail draws no freshness dot (2026-12-16).** It used to mark a chapter whose data "changed
recently" (`fresh` in `StoriesView`), but the tests behind it — a discovery in the last thirty days,
a streak of thirty — hold almost every day, so two chapters wore a permanent unexplained dot. The
tooltip still says "changed recently"; nothing is drawn. If a marker comes back it needs a test
that is false most of the time.

**The TOC rail is DOM-derived, not declared** (the registration effect in `StoriesView`, search
`PASS 1`): it walks
`feed.querySelectorAll("section")`, takes each `.st-label`'s text, cuts at `·` and slugifies to
`st-<slug>`. So the crumb list is *whatever actually rendered* — nearly every section sits
behind a data guard, and the rail only mounts at all above three crumbs. Two consequences that
are load-bearing: **a retired module's crumb disappears by construction** (delete the label,
the crumb goes), and **a lazily-mounted section must be an effect dependency** or it never
registers — which is why `reading` is one.

**Merged / retired 2026-09-21** (each carries a tombstone comment at its old site):
- **Milestones → a facet of Heaviest days** — one record book. Not interleaved,
  because the units don't align (one row per year vs one row per 50,000th scrobble).
- **Language drift → folded into Languages**, the wave-C Origins precedent verbatim.
- **Lyric themes → absorbed by Lyrical diet** (tombstone at the old site, receiving note in the diet).
  Everything duplicated was *deleted with verification*, not repeated: the shares bar list (the
  chips already say it), the hard-wired exemplars (`exemplarsAll` is a superset), the arc-only
  riser/faller (the matrix computes them better — an off-arc riser was invisible to the old
  code). What survived is the card's one unique asset, upgraded: all 14 artist theme-profiles.
- **Top of each scene + Bridge artists → retired** — bridges measured Discogs tag
  co-occurrence, not connection (a big catalogue spans styles trivially), and the scene boxes
  were a directory Explore already provides.
- **Carried alone → retired in full** — the surviving set was four broad-style solo
  carriers, which is a tagging artifact rather than a biography. `sc.solo` still ships in the
  build should a better home appear; Style atlas is the rarest rows alone again.

Stale deep links (`#stories/milestones`, `/language-drift`) degrade to a silent no-scroll.

**THE READING** (chapter IX, the feed's last section; search `st-reading`) is the one **authored** module in the
feed: a 115-word listening portrait plus four fixed editorial era digests (2006-2012, 2012-2015,
2015-2018, 2018-2026), each expanded body closing on its own read-coverage margin. Its content
lives in **`reading.js`** — a tracked, hand-edited content file (`window.ROTATION_READING =
{portrait, eras[]}`), **not** a build artifact: edit it and the change ships with no rebuild.
It is lazy-loaded on Stories mount via the house `ensureShard` idiom (`rotation-core.jsx`; the
call sits with the other hooks at the top of `StoriesView`), so `index.html` carries
nothing. It is deliberately its own section rather than rows grafted onto `TASTE_ERAS` — those
re-cut on every rebuild; these four cuts are fixed. **`reading.js` is in `apps.json`'s rotation
`deploy` list** — committed is not shipped without it — and in the SW prime list in `index.html`.
Since 2026-12-15 each era also prints today's read share beside the margin it was written from
(`INSIGHTS.READ_COVERAGE`), when the two differ by three points or more.

**Digest collapse idiom:** bodies are **always mounted** inside a `0fr → 1fr` grid track so
opening eases (~.34s) instead of popping — `height:auto` cannot transition and a mount/unmount
has nothing to ease. Vertical space rides the text's own margins, never padding on the clipped
div (padding pokes out of a 0fr track as a sliver); `aria-hidden` keeps closed text out of the
accessibility tree.

#### The 2026-12-15 accuracy pass — a section may only claim what its data shows

An audit read every section against the live payload and found six whose sentence outran their
numbers. The rule that came out of it, for any future module: **the headline is a claim, so the
builder has to test the claim, not just rank the rows.** What changed, all in `build-data.js`
unless noted:

- **Music for a season** — a window must *recur*: ≥2 season-instances, each holding ≥15% of the
  window's plays and ≥10 plays (an instance is one pass of the window, so Dec–Feb spans the year
  boundary). The old "plays in ≥2 distinct years" guard was satisfied by a single stray play, and
  shipped one-off binges as seasons. Rows carry `seasons`.
- **After midnight** — night plays must be spread over ≥8 separate nights (`nights` ships).
- **Right now** — `burningNow` is ranked by plays in the last 120 days, so it mixes new fires
  with old habits; the copy now says so, and the headline counts the four months (it used to print
  that count against the first-heard month).
- **The ones that ended** — a row carries `react` (the reactivated pin, or an attended show dated
  after the end year), `reactYear`, and `saw`; the card says *stopped … came back … seen live*.
  MB keeps the old end date on a band that reformed, so "disbanded" was wrong for exactly the
  bands most likely to be in the feed.
- **Lineups** — MB stand-ins leave the judged lineup: a member who is no longer current AND
  either carries the `additional` role or began and ended inside one calendar year.
- **The record books** — see *Offset doubles* below.
- **The streak** is deliberately unchanged: its "current run" counts back from the newest scrobble
  and is only stale while the sync is.

**Offset doubles.** Two clients scrobbling one stream land the same track twice, a minute or
three apart; the exact-dupe fold at ingest only sees identical minutes. The block above `TOTALS`
marks a repeat as an offset double when it arrives sooner than the track's own length minus the
60s that minute-granular timestamps can hide. **Nothing is removed from any play count.** A day is
set aside from the records when ≥25% of it is doubles or it logs more than 22 hours of audio; a
sitting when ≥25% is doubles or it logs half again more audio than the clock it ran on. `topDay`,
`YEAR_PEAKS` (which carries `aside`) and `SESSIONS.longest` read the filtered set.

#### Cross-references (2026-12-15) — one block, optional fields

`build-data.js` ends with a **CROSS-REFERENCES** block (just above `const CORE`). It runs last,
when every store is loaded, and hangs small *optional* fields on rows that already ship. A reader
renders the extra line when the field is present and nothing when it is not, so a missing input
(no reads file, no gig list, no Culture checkout) degrades to exactly the old page.

| field | on | source | renders as |
|---|---|---|---|
| `means` | The constants · First contact · Flameouts · Milestones · Sounds happy, reads dark | `llm-about.js` (`means`, only where a `fable` read exists) | serif italic line under the song (`.st-means`) |
| `saw` | Right now rows | published gig list, a show inside the last year | `seen live · date` |
| `gig` | Comebacks rows | first show after the artist went quiet | `you saw them live first` / `then you saw them live` |
| `next` | Gathering dust · Blind spots | tour data, home market first (`[date, city, home]`) | `plays Osaka · 22 Feb 2027`; never a date already past (tested at render) |
| `INSIGHTS.READ_COVERAGE` | The Reading | plays under artists with any read, per era span in `reading.js` | printed beside the baked margin when they differ by ≥3 points |
| `INSIGHTS.SCORES` | **The scores you lived in** | `SCREEN` below, rated works with plays | the section |
| `R.SCREEN` | artist pages — **On screen** | see below; rides the deferred payload | `ArtistScreenCard` (`rotation-artist.jsx`), last card after the concerts |

Gig notes print dates only and read the *published* gig list, so they can never show more than
that list already does.

**SCREEN — films, series and games per artist.** `{ works: [{t, k, y, c, r, f, w, d}],
by: { artistSlug: [[workIndex, role, plays, track?]] } }` — `k` kind (film/series/game, blank when
unknown), `c` Culture id, `r` your rating, `f` favourite, `w` wishlist, `d` watched date; role
`"s"` score, `"g"` song. Three sources, in this order:

1. **Soundtrack albums in the library.** `parseAlbum` reads the work out of the album title
   (`… (Original Motion Picture Soundtrack)`, `The Music of X, Vol. 1: Original Music`,
   `Song (From "Film")`, and the closed shape `Record Name (Official <Work> Soundtrack)`), then
   joins it to Culture **by whole title only** — a title cut at its colon or dash matched
   *TRON: Ares* to the 1982 *TRON*. An undecorated album joins only when its title *is* a Culture
   title and the artist is credited as that work's composer or has ≥3 unmistakable soundtrack
   albums; every such join is printed in the build log. A work Culture has never heard of is
   still listed when the wording is unmistakable and the album has ≥3 plays.
2. **Culture's composer credits** (`culture/cast_data.js`, `wishlist_cast.js`) for any library
   artist with ≥5 plays — which is what fills a composer's page with films you have rated even
   when you never played the score.
3. **`screen-links.json`** — the hand ledger, for what neither can show: `aliases` (composer
   credit name → library artist, e.g. Tom Holkenborg → Junkie XL) and `links` (a song placed in
   a game or film). A link whose title matches a Culture item picks up its rating by itself.

`SCORES` adds the *play-through effect*: plays of a work's albums in the 30 days before and after
the date Culture says you watched or played it.

**Two idioms from the same pass** (reusable anywhere in the feed):
- `StHold` — a wrapper that keeps the tallest height its child has had as a min-height, so a
  sentence that swaps between one line and three stops moving what is under it (first use: Who
  rose, who fell). The ratchet resets when the width changes.
- `st-more` — the expand toggle; a card shows its strongest rows at rest and the rest on demand.

**Narrow rail squeeze.** At ≤480px the 34px lane the feed opens for the chapter rail shows in full
for ~1.8s on mount and on a rail tap, then `data-squeeze` on the view root halves it.

#### The rendered audit (2026-12-15) — `tools/render-audit/`

The accuracy pass read the code; this one **looked at the page**. `tools/render-audit/` drives a
headless Chrome over the DevTools protocol (no dependencies): `checks.js` for objective faults,
`shots.js` for one PNG per section, `interact.js` for layout shift and hover response. Its README
has the run steps and the three traps the client handles. Re-run it after any change to the feed's
charts or tiles — none of what it found is visible in the JSX.

What it found and what the feed now guarantees:

- **Drift charts fit their data.** `Spark` gained `fit` (`rotation-core.jsx`): the default y-axis
  floors at 0 and ceils at 1, right for a share that runs 2%→73% and a ruled line for anything
  moving six points around 40. Sound drift, both *How it moved* arcs, the Sounds/Reads arc and the
  lag-over-time line pass `fit`; When the taste turned keeps the absolute scale, taller.
- **An axis rides its chart's column.** The turn family and the arc family both drew their year
  axis as a full-width row with a left pad, so the last year sat under the value column. Turn
  charts carry the axis as a row of the same grid (`.st-turn-axisrow`); arc charts pad both sides.
  Lines stretch to the column (`svg { width: 100% }` with `minmax(0, 1fr)`).
- **Tiles wrap, they do not cut.** A tile's sub-line was nowrap + ellipsis and the end of the line
  is where the fact lives; 85 rows were clipping on desktop. `.st-ug-cut` and `.st-obs` lines clamp
  at two; on phones every `.st-row-sub` does. Clipped rows: 85 → 1 desktop, 166 → the few that
  carry inline nowrap.
- **Who rose, who fell has two canvases** chosen from the viewport width (held in state so a fold
  or rotation re-lays it): 760 wide with 30-character names, or 300 wide drawn at the phone's own
  scale. One 520 viewBox had served both — cut names beside empty margins on desktop, 5px type
  and clipped right-hand names on a phone.
- **After midnight draws flat when it says flat**: below a 5-point swing the hour bars use the
  real 0–100 scale instead of stretching min–max into a skyline.
- **Origins' arc starts at the first dated year**, like Sound drift (the undated remap had it
  claiming "2006 was 100% American"); the gateway grid no longer forces a 300px track on a 344px
  phone.
- Data faults caught by eye: a composer's posthumous first release is not a debut (Music age);
  an instrumental cannot enter the lyric-contrast lists; a cover-story slug never prints as a
  name, and a remix filed as its own work is not a second shared song.
- **Expandable lists**: The songs you own twice opens to all of them; segues show their count.

#### The info-vis pass (2026-12-15) — charts that draw the claim

Fuad: *"keep a relatively coherent design system but… more insightful and better info vis tools
(which I think are the page's highlight)."* The house skin stays — hollow bars (1px hue stroke over
a 10–12% wash), serif italic for the claim, mono for labels, the artist's own hue for colour — and
each rebuilt module draws **the thing its sentence asserts**, not just the series behind it.

| module | was | is now |
|---|---|---|
| **When the taste turned** (`TurnChart`) | two thin sparklines, a number beside each | both shares on one 0–100% frame with a dashed rule at *half*, the turn year marked where the upper line crosses it, the peak sub-10k year ringed, and a readout that names any hovered or dragged year in counts |
| **Chapters** (`ChaptersChart`) | three unlabelled strokes over a line of names | each segment carries its share, the rest of the bar is drawn as everything-else, and pointing at a family lifts it in **every** era — a genre's rise and retreat reads down the column |
| **Heaviest days** (`.st-peakbars`) | seventeen rows of numbers | one bar per year on a shared scale; the denser part is how much of that day was the artist named on it; the all-time record is tagged |

Rules the three share, for the next chart built here:
- **Two canvases, not one scaled viewBox.** A chart with text is drawn at 720 (or 760) wide and
  again at 300–320 wide, chosen from `narrowFeed` (`vw < 700`, viewport width held in state). A
  single viewBox scaled to a phone turns 9.5px type into 4px.
- **A readout line under the chart** reserves its height, so hovering never moves the page.
- **Touch is a first-class pointer**: `onTouchStart`/`onTouchMove` drive the same pick as the mouse.
- **Reduced motion** switches off every transition the pass added.

Around them:
- **`StCuts`** is the feed's one list wrapper. It renders its children into the container it
  replaces and shows `max` of them at rest on a wide viewport, `min(rest, max)` on a phone (`rest`
  defaults to four), with the remainder behind `st-more`. Two jobs, one mechanism:
  - **folding on phones** — tile grids that sit three-across on a desktop are one-per-row at 344px;
  - **opening on any screen (2026-12-16, Fuad: "sections that list a few artists [should have] an
    option to expand")** — the build ships more rows than most cards showed (fifteen first
    contacts, twelve blind spots, ten flameouts) and the cards used to slice them off for good.
    The card now rests at its old length and the rest of what shipped is one press away. **No new
    data**: the lists simply stopped calling `.slice()` before mapping. Twenty lists open on a
    desktop, twenty-nine on a phone.
  To make a new list expandable, wrap it in `StCuts` with `max` and map the whole array. A list
  that shares its container with a heading or any other sibling must be given its own container
  first — `StCuts` counts every child.
- **A clickable headline says so**: an arrow eases in after the sentence on hover, and any row
  carrying a name warms it, whatever container it sits in.
- **Gathering dust** keeps up to two rows with a date in the home market in its last slots, so the
  one tour date worth acting on can no longer sit seventh in a list of six.
- **The way back**: the CROSS-REFERENCES block also writes `culture/rotation_links.js`, and
  Culture's Reader prints an *In Rotation* line from it (see `culture/README.md`).

**Second round, same day — four more modules** (the feed is now **43 sections**):

| module | what it draws | data |
|---|---|---|
| **Origins** (`OriginStrip`) | one ranked strip, a segment per country sized by share, the dashed tail every other country; a ranked legend under it lights with its segment. Replaced twelve tiles | `GEOGRAPHY.countries` (unchanged) |
| **A year in review** (`YearMonths`) | twelve bars for the year on the nav, each in the hue of the artist who led that month, a dashed mark for the same month a year earlier. Sits **outside** the card's keyed swap so the same twelve nodes travel between years | `YEARS[].months` = `[plays, topArtist, topArtistPlays, hue]` × 12. `YEARS[].peakDay` now also honours the offset-double law |
| **Lyrical diet** — artist rows | each artist's whole theme mix as one bar on the diet's own wheel and stack order; answers the pinned/hovered theme like the stack does | `THEMES.artists[].mix`, per-mille, aligned to `THEMES.names` |
| **What travels together** (`ThemeWeb`) — NEW, chapter IX, between Lyrical diet and The Reading | which themes turn up in the same song. Wide: an arc diagram on the colour wheel's order, the selected theme throwing an arc to every theme it meets more often than chance. Narrow: one swipeable chip row. Under both: its companions as bars on one lift scale, and its four most-played songs with the line each read gives them | `INSIGHTS.THEME_WEB` |

**`THEME_WEB` — the reads' own module.** Lyrical diet is a classifier scoring every song against
eighteen buckets; the reads name up to four themes per song by argument. So the reads can answer
what the diet cannot: what travels *together*. Built in the CROSS-REFERENCES block from every
read that carries `themes` and has plays: `{ songs, themes: [{t, n, plays, songs: [{id, artist,
title, plays, hue, means}]}], pairs: [[i, j, shared, lift]], apart: [...] }`. Core themes only
(30+ songs — the long tail of one-off theme proposals stays out). **Lift** = shared songs × all
songs ÷ (songs with each): how many times more often than chance the two meet. `pairs` keeps
every pair with 12+ shared songs; `apart` is the three lowest-lift pairs among themes with 300+
songs each. Themes the diet has no bucket for take a seat on the same wheel through
`ST_READ_HUES`, so a theme is one colour wherever it appears (`ST_THEME_HUE`).

**Third round — the reads become three modules** (the feed is now **45 sections**). Chapter IX
reads: the classifier's diet, then the reads' own evidence three ways, then The Reading that was
written from them.

| module | what it draws | data |
|---|---|---|
| **Themes through the years** (`ThemeYears`) | a grid — a theme per row, a year per column, each cell shaded against that theme's own best year, the peak outlined. Rows are ordered by *when* the theme weighed most (centre of mass), so the colour drifts top-left to bottom-right. A strip above the columns shows how much of each year has a read at all. **Interaction (2026-12-16):** the readout line is `position: sticky; bottom` inside `.st-ty`, so it rides the bottom of the screen while the grid is in view (it used to sit under twenty-eight rows, off screen for anyone pointing at the top — which read as "hover does nothing"); the hovered row, column and year light up. A **click pins** the cell and opens a panel under the grid: the theme across every year as hollow bars (click one to walk the years) and the four songs that carried it in the pinned year, each with its one-line reading, linking to the track | `INSIGHTS.THEME_YEARS` = `{ years, cov, themes: [{t, v (per-mille per year), d, pk, song}] }` + the lazy `theme-years.js` |
| **What travels together** (`ThemeWeb`) — now **stackable** | click themes onto a stack of up to four. The first leads (arcs, companion bars); with two or more, the right column lists the songs that carry **all** of them | `INSIGHTS.THEME_WEB` + the lazy `theme-songs.js` |
| **How the songs are built** (`DeviceCensus`) | ranked bars for fourteen recurring devices; pick one for the artists who lean on it (by lift) and its most-played songs with their note | `INSIGHTS.DEVICES` = `{ songs, named, devices: [{k, d, n, artists, songs}] }` |
| **On this day** | the hero gains the date's most-played song across all years, with its one-line reading where it has been read (290 of 366 dates) | `ON_THIS_DAY[mm-dd].song` |

**`theme-songs.js`** — every read song's theme set, for stacking: `window.ROTATION_THEME_SONGS =
{ artists: [...], songs: [[artistIdx, title, plays, mask, means]] }`, `mask` one bit per core theme
in `THEME_WEB.themes` order, songs pre-sorted by plays so a filtered list is already ranked. ~680 KB,
fetched with `ensureShard` the first time a second theme goes on the stack. A build output like
`genealogy.js`: untracked, in the rotation deploy list in `apps.json`.

**`DEVICES` is a census of phrasing, and says so.** Every read carries a one-line `built` note. The
build sorts those notes by the words they use — fourteen families, each a plain regular expression
(`FAM` in the CROSS-REFERENCES block): the title, repetition, the ending, the mask, breaking off,
grammar, borrowed language, a swap, the pronoun, the sound, a question, a second voice, a list, a
second language. A note may sit under several; a note that names none (about four in ten) is not
counted, and the section prints that share. Artist *lift* = the artist's share of read songs using
the device over the library's, for artists with 15+ read songs and 4+ uses. Do not read a device's
count as "songs that use it" — it is "songs whose note names it".

**Two rules this round added to the chart list:**
- **A hit area follows what the eye points at.** The arc diagram gave each theme an upright column
  under its dot while its label ran off at 52°, so pointing at a label lit a neighbour. The target
  is now a disc on the dot plus a strip rotated with the text. Tested by hovering the middle of all
  28 labels and reading back the selected theme (`interact`-style, 28/28).
- **A row list runs the full card.** Several lists carried a `maxWidth`, which left their right-hand
  figures floating mid-card while every other list sat on the card's edge; an arc chart with no
  third column (`.st-arc-2`) gives that column back to its lines.

### Explore (the converged digger; reflowed 2026-07-05)
One filter set — **time** (year chips + "play the decade"), **genre** (families → subgenres),
**mood quadrant** (valence×energy zones) — over one universe (6,864 artists with 3+ plays). Left surface
toggles **texture map** (subgenre scatter) ⇄ **mood lens** (quadrant + facts) ⇄ **attributes
lens** (dot scatter by audio axes). Right: ranked artists/albums/tracks (full-library media-index;
**16/32/64 count buttons, the size of the slice beside them, + a "load more" that reveals rows *beyond* the base** — visible =
base+extra; buttons set the base & reset the expansion, load-more adds +24 and grows the media
pool, works for all three tabs; unified 2026-07-07). PC fixed-height scroll window. **Below the
module**: the by-sound **sort row** (plays → energy/mood/…/most obscure), then the "mood over the
years" arc, then the **genre families as a 6-column grid** (3-col ≤1250px, 1-col ≤760px; each
family's subgenre list capped + scrollable). The Rhythm clock-cell filter was **removed** (clock
moved to Calendar). Subgenre spelling variants (hip hop/hip-hop, nu metal, dnb…) merge via
`SUB_CANON` in build-data. A build-time guard (2026-12-16) warns when two subgenre names are the same
once spaces and punctuation are stripped, which is how nine pairs (folk rock / folk-rock…) had got through.
**What the numbers on the genre cards count (2026-12-16): what a click keeps.** A card's header is the
plays, in the selected years, of the artists whose family membership (`fm`) includes it (`famPlays`, via
`recInFam`) — not the sum of its rows, which counted an artist once per subgenre. A row is the plays of the
artists for whom that subgenre is a main tag (`mapWeights` over `_filtSubs`, the filter's own list) — not of
every artist merely tagged with it. A subgenre reaches past its family, so a row can still outweigh its
card; the line above the grid says so. The same weights size the texture map's bubbles.
**The size of the slice** is shown beside the 16/32/64 buttons; `exploreRank` returns it as `.total` on its
array and `mediaRank` as `total` (it now walks the whole index to count instead of stopping at the limit).
**Media keys are built once** (`_mediaKeys(M, R)` → `M.__keys.t` / `.a`, "artistSlug~titleSlug" per track and
album row). The era bar, the theme/era aggregation and `mediaRank` used to slug per row on every filter
change — 60,506 tracks a click. Anything new that joins the media index to the filter index uses the keys.
**The URL** (`#explore/…`, `;`-separated) carries: `y` years · `s` / `f` subgenres / families · `m` mood zone ·
`c` clock cells · `t` themes · `rg` registers · `rd` / `ry` release decade / year · `k` tab · `ax` / `ay` axes ·
`v` vocals · `so` / `sd` sort and flip · `p` searched artists · `as` a chart selection (`a:id,id…` up to 24
artists, or `s:<subgenre name>`). The chart owns its selection, so a linked one is parsed during the first
render (`attrInit`) and taken by `AttrScatter` once at mount. An artist with an empty `fm` belongs to the grey catch-all family "Other".
**Mood zone:** `moodZone` is applied by all three rank paths. Neither mood chart sets it any more (the
quadrant click was switched off 2026-07-14); it arrives through `#explore/m=…` and is cleared from the chips.
**The artist dots are drawn on a canvas (2026-12-16).** The three charts that plot ARTISTS — `MoodQuadrant`,
`ArtistCloud` and `AttrScatter` (both grains) — used to make one SVG `<circle>` per dot, each with a radius
of `calc(Npx * var(--zk) * var(--fk, 1))`. Every wheel-zoom frame changed `--zk` and the browser recomputed
the style of all ~6,400 dots (90–100 ms a step); the fisheye walked every dot per pointer frame; `AttrScatter`
gave each dot its own CSS transform. `useDotCanvas` now paints them: one canvas per chart between a base
svg (axes, grid, tints) and, in `AttrScatter`, an overlay svg (hover label, brush) that takes the pointer.
What it keeps, and how: constant on-screen dot size under zoom; the fisheye (55 px, ×1.35) computed in the
draw; per-dot fill, opacity and every dim state; the selection stroke and hover ring; opacity changes as
tweens on the CSS `ease` curve; `AttrScatter`'s axis-change glide as a 450 ms tween under the same
`ATTR_ANIM_MAX` rule. Cost model: dots are drawn once per view into an offscreen cache; a pointer frame
repaints only the rows under the magnified dots; full redraws happen on zoom, pan, resize, a data change and
tween frames. Hit-testing is a 20 px grid lookup. `useZoom` gained `{ panRef, onPanEnd }` so a pan moves
the canvas with the svg. The subgenre scatters of the texture and mood lenses (≤ 550 bubbles with labels)
stay in SVG. **Rule for any new chart with thousands of marks: canvas for the marks, SVG for the furniture.**
**Test hook:** `window.__xpDots({ all })` returns the mounted chart's dots as `{ id, x, y, r }` in viewport
CSS px — interactive dots inside the plot by default. The audit tools use it; nothing runs unless it is called.
**Who is plotted (2026-12-16):** all three artist charts show the artists that have sound data. The default
chart places an artist by the mean of YOUR tracks' features when three or more have them (3,646), and
otherwise by the artist-level vector `R.AUDIO` (2,805 more, rows flagged `approx`, named in the readout).
Where both exist they agree to within 4–9 points on a 0–100 axis. `R.AUDIO` is 0–1 fractions with a
normalised tempo; `attrBuildArtists` converts to the track rows' units (tempo through `50 + 140 × v`).
The caption counts against the artists in Explore — not `totalAudioArtists` (11,897: every artist ever
scrobbled with one featured track, most of them under the play floor).
**Pointer mapping:** `AttrScatter.toLocal` uses the svg's uniform scale and centring (xMidYMid meet), so
hover and brush stay on the dot when a max-height letterboxes the plot.
**A chart selection is a filter with a chip (2026-12-16):** clicking a dot or brushing a region adds a
"chart" chip to the Active row. The chart owns that selection, so the chip and "clear all" release it by
bumping `chartClear` (prop `clearSig`), which `AttrScatter` answers by dropping its own state.
**Theme and era filters count what they are about (2026-12-16):** `passAgg` returns `artHit` / `albHit`
(plays of the matching tracks per artist / album); with no year or clock filter on, `exploreRank` and
`mediaRank` use them as the row value, so the list ranks by plays of the era's or theme's tracks. The note
under the module states the 20% rule for an era alone as well as for themes.
**The era bar** sizes blocks with `flex: <plays> 1 0` from a 26px floor, so every decade carries its label.
**Theme chip counts** (`themeCounts`) walk the media index under `decGateIds`, the artist gate the era bar
uses, so a chip's number is the tracks that would remain in the current slice; it is shown on the chip.
**Words:** chart axes say mood / dance / acoustic / listeners (keys stay `valence` / `dance` / `acoustic` /
`popularity`); "popularity" on the page means Spotify's 0–100 only.
**Keyboard:** click-only rows spread `_kb(fn)` — role, tabIndex and Enter / Space.
**Explore loads its indexes on intent (2026-12-16):** `media-index.js` and `filter-index.js` are fetched when
`wantIdx` turns true, not at mount. It starts true if either global is already there or the URL carries
`t`, `rd`, `ry` or `k`; otherwise it flips on the first of: a scroll past 40px, the `.xp-td` module
intersecting the viewport, a tab other than artists, a theme or era being set. The observer is only started
once the page has its shape (8+ rows and a chart at least 200px tall, polled every 400 ms for at most ~10 s)
— before that the page is short, the module sits in the first screen, and an observer started at mount
fires at once. `track-audio.js` still loads at mount: the default attribute chart needs it.
**Albums and tracks sort by sound and release (2026-12-16):** `MEDIA_SORT` maps a sort key to its column in
a `track-audio.js` row; `_sortOk(kind, key)` says which sorts a tab offers (artists: everything but
`rel`; albums and tracks: `rel` plus the `MEDIA_SORT` keys) and a tab switch clears one the new tab lacks.
`mediaRank` takes `sound` and `dir`: tracks read their own row, albums read `_albumFeat(M, TA, R)` — the
play-weighted mean of the album's tracks, summed once and cached on `M.__albFeat` — and `rel` reads the
album's release year (`row[7][0]`) or the track's from the filter index. Rows under 3 plays are left out
of a sorted list. Each item carries `value` (what it is ordered by), `disp` (how that reads: "172 bpm",
"84%", a year) and `plays`. `resort` must be computed after `snd` is final — written above its `let`, the
dev build (which turns `let` into `var`) read undefined and listed values in plays order.
**The filter bar does not move (2026-12-16):** `.xp-frow-main > .xp-chiprow-time { flex-wrap: nowrap }`
outranks the generic `.xp-chiprow { flex-wrap: wrap }` that had been winning at equal specificity, and
under 1600px the year chips take `flex: 1 1 0` so they give way and scroll when the Active group grows.
The "N without data" note is in the markup twice and shown once: `.xp-nodata-a` at the left edge of the
Active group above 1600px, `.xp-nodata-v` at the end of the Vocals line at 1600px and under. At 760px and
under `.xp-active` takes `order: 3`, so its line opens below Vocals.
`.xp-frow-main` carries `min-width: 0`: it is a grid item of `.xp-filters`, and with the chips on one line
its content minimum (~950px) otherwise held it wider than the card between 760 and 1000px.
**Zoomed all the way out is home (2026-12-16):** `useZoom` snaps the origin to 0,0 when the width reaches
full — wheel, the − button and pinch alike. The width always clamped; the origin did not, so zooming in at
a corner and back out left the plot at full size shoved off its frame with no zoom-out left to fix it.
**The axis-change glide is uncapped (2026-12-16):** `ATTR_ANIM_MAX` was 1,200 because each gliding dot was an
SVG element with its own transform. On the canvas a glide frame is one redraw: all 6,451 dots glide at
~18 ms a frame (median 18 ms, worst under 50, with the CPU slowed 4x at 3x pixel density).
**Attributes-lens dot interaction (2026-07-18):** hover shows an overlay ring (a single separate
element outside the memoised dot layer — no per-mousemove full layer rebuild); dots are
**click-to-pick** artists (click again to remove). **Subgenre single-click filter fixed
(2026-07-18):** a click on a subgenre row correctly scopes the scatter; singleSel state is now
separate from the drag-brush path. ⚠ mood-lens first paint is slow (open bug).

### Calendar (heatmap + vertical Rhythm clock)
GitHub-style **every-day heatmap** for 20 years (calendar.js), click any day/week/month → lazy
period summary (calendar-detail.js). Beside it (sticky right rail) the **Rhythm clock** — a
**vertical hour-of-day histogram** (all-time or per-year, moved here from Explore 2026-07-05).
Selecting hours on the clock **re-weights the heatmap** to just those hours (from the per-day
`Y.hours` histograms in calendar.js) — the clock↔heatmap tandem is live.

**Lenses (2026-12-16; chunk 1 genre, chunk 2 themes).** A bar above the readout line chooses what a day's colour
means. Fuad's brief: "options to change the highlight to genres or maybe even subgenres and see
how my life changes literally", with the default kept exactly as it was.

- **Plays** — the default, and the lens the page opens on. Same colours, same cost, no extra file.
- **Genre** — each day takes the hue of its leading genre family (`R.FAMILIES` hues, the same ones
  Explore and Gigs use); brightness is the day's volume. A row of family pills follows, heaviest
  first. Picking a family isolates it — only days that carry it stay lit, strength by that
  family's plays — and unfolds its subgenres; picking a subgenre narrows again. A thin column at
  the end of each year row is that year's family mix, clickable.
- **Themes** — the reads' hand-argued themes (Fuad: "we'd use reads' hand-argued themes"), the
  twenty-eight core ones, in the Stories feed's hues. Each day takes the hue of the theme its read
  songs carried most; brightness is the day's read plays. Picking a theme isolates it, and an
  isolated theme is drawn by its **share of the day's read plays**, not its count — the big themes
  turn up on four days in five, so a count would only redraw the volume heatmap in one colour.
  Three things the page states because they differ from genre: only a **read** song can colour a
  day (the legend prints the coverage, about half of all plays, far higher in the early years); a
  play counts toward **every** theme its song carries, so shares sum past 100%; there is no second
  level. With a theme isolated the popup's song list keeps the songs that carry it, and its artist
  and album lists keep the artists who have any such song (`theme-songs.js`, the file the Stories
  theme web stacks with, fetched when a theme is first isolated).
- **The readout and the popup follow.** The hover line adds the day's leading family and its share.
  The period popup gains a family-mix strip, and while a family or subgenre is isolated its three
  lists keep only the artists that belong to it (the plays figure stays the period's true total;
  the strip says "lists filtered to …"). The bottom scrubber follows the lens too (below).

**Four one-number lenses (2026-12-16; Fuad picked them from a list).** Genre and Themes say what a
day was made of; these give each day ONE number and colour it against the rest of the listening.

- **Artist** — where one artist lives in the calendar. Their days are lit, brighter where they led
  the day (the calendar's own top artist). A look-up field narrows the pills as you type; the most-
  played artist is shown until one is picked. From `artist-days.js`, the active-day barcodes the
  artist page already uses, so the pool is the 404 artists with 100+ plays and a day is lit or
  not — there is no per-day play count for anyone but the day's leader. The popup's lists are
  filtered to the artist.
- **New** — how much of a day went to artists first heard within the previous 90 days. The first
  year of the history is left dark (`base` in the file): scrobbling began in 2010, so everything
  then is "new" and the number would say nothing. The hover names the day's leading new artist;
  the popup lists who was new in the period.
- **Sound** — energy, mood (valence), danceability or acousticness, on a diverging ramp around your
  own median: warm above, cool below, dim near it. A track's own features where known, otherwise
  its artist's (98% of plays carry one or the other).
- **Age** — how old the music was when it was played: the day's median album release year against
  the day's own year, cyan for that year's music through green to amber for the oldest (86% of
  plays have a release year; it is the one the Explore decades bar uses).

All four are built as one object, **`S`** (a memo in `CalendarView`): `fill` per cell, `yv` / `mv`
(a value per year and per month), `yNorm` / `mNorm`, `fmtV` / `fmtD`, `note(y, d)` for the hover
line and day tip, `period(start, end)` for the popup, `claim` (the serif sentence under the bar)
and `legend`. Everything downstream reads `S` and does not care which lens it is: `lensFills`
returns `S.fill`; the year column draws a single bar; the year box draws twelve monthly bars with
the year's figure, its change on the year before and its peak month; the popup prints the
period's figure against the usual. **A fifth lens of this kind is one more branch in `S` and a
pill** — nothing else changes. Months and years with too little behind them (under 80 / 200
plays) are null and are left out of the sentences.

`calendar-lens-day.js` (the calendar block of `build-data.js`):
`{ base, names, byYear: { <year>: { n, nt, e, v, dn, ac, a } } }`, every array aligned with
`calendar.js` `counts` — `n` plays by new artists (-1 before `base`), `nt` the leading new artist as
an index into `names`, `e v dn ac` the four sound means 0–100 (-1 under three featured plays), `a`
the median release year (0 under three dated plays).

**Overlays (2026-12-16, chunk 3: gigs and Culture).** A lens changes what a day's colour means; an
overlay puts a mark on top of whatever the colour is, so it works over Plays, Genre and Themes
alike. Two toggles sit on the lens bar after a "mark" label, both off at rest, and each pill's
swatch is the mark it draws.

- **Gigs** — a ring round each night a show was seen. From `R.GIGS.gigs`, already in the core
  payload: no fetch. Rows are grouped by date into show nights; a show known only to its month
  (`date: "2025-05"`) has no day to ring and is left out — `Date.parse` would call it the 1st.
- **Culture** — a dot on each day Culture logged a film, series, game or book (a larger dot for
  two or more). A second row lists the four kinds; each can be switched off. From the lazy
  `calendar-culture.js`, written by the CROSS-REFERENCES block from the same Culture stores as
  SCREEN: `{ kinds, bulkDays, bulkItems, items: [[date, kindIdx, title, year, id, rating, fav]], sc, then }`,
  from 2010. An entry with no day in its date (`2021-00-00`) is left out, like the month-only gig. **A day with more than six entries is not in the file**: those are sittings where a
  backlog was logged (199 entries on one day in 2021), not days anything was watched. 38 such
  days hold 997 entries; the page prints the count beside the kinds.
- **Readout and popup.** The hover line adds "saw …" and "watched / played / read …", and does so
  outside the plays/quiet split, so a gig night with no scrobbles still reads. With an overlay on,
  the period popup lists the shows and entries inside it in date order (four at rest, the rest
  behind a toggle); a gig's acts open their artist pages, a Culture entry opens in Culture
  (`/culture/#/library?open=<id>`).
- **What the overlays found (same day, Fuad: "it's deprived of insights… the soundtracks linked or
  what I was listening to after I watched or played something").** A mark says something
  happened; these say what it did to the listening.
  - *The soundtrack of an entry* — `sc[<culture id>]`, from the SCREEN join. Played
    (`{a, s, al, p, b, f, g}`): plays, plays in the 30 days before / after the watch date, and `g`,
    the days from watching to the **first** soundtrack play (negative when the music came first).
    Three plays is the line for "played" — one stray play years earlier is not a soundtrack in
    rotation. Otherwise `{a, s, ap, sp?}`: scored by someone in the library, the soundtrack itself
    never played, or once or twice. A day with a played soundtrack takes an **accent dot**, and
    the kinds row has a "soundtrack played" filter.
  - *What played after* — `then[<date>] = [plays, artist, plays, firstHeard, …]`: the three
    most-played artists on the day of an entry and the two after; `firstHeard` marks an artist
    whose first scrobble ever falls in that window.
  - *The show's effect* — each `GIGS.gigs` row carries `b30` / `a30`, the act's plays in the 30
    days either side of the show, and `wo: 1` while the after-window is still running at build
    time. The popup adds how much of the set was already known and whether the act was seen
    before it was ever played (fields the Gigs page already had).
  - *One sentence per overlay* (`overlayFacts`, serif under the bar), counted from the rows the
    marks are drawn from: how many acts got more plays the month after the show; how many
    soundtracks were first played after watching and how many were already in rotation.
  These appear in the hover line, as a second line under each popup row, and in the sentence.
- **Performance.** Marks are a second pass over only the marked days (about a thousand small
  elements at most, `pointer-events: none`), keyed by year in the memoised `marks`. The cell loop
  is untouched, so with both overlays off the page renders exactly what it did before.

**The year box (2026-12-16, Fuad: "a hover popup when hovered over the vertical bar showing the
breakdown of genres or themes").** Hovering a year's mix column (tapping it, on a phone) opens a
card beside it: one sentence — who led, who rose and who fell most against the year before — then
up to ten blocks (seven on a phone) with a hollow bar, the share, and the change in points on the
previous year. Themes say their share is of read plays and print that year's read coverage.
It opens to the **right** of the column when the screen has room (so it never covers the year it
describes) and to the left when it does not, as on a phone.
`mixHover` holds the column's screen position; the card is `position: fixed` (the heat card
scrolls sideways and would clip it) and `pointer-events: none`, so it cannot sit between the
pointer and its column. It closes on leave, on scroll, and on a tap anywhere off a column. The
column's blocks keep their click (isolate that family or theme).

**The day tip (2026-12-16).** The readout line sits above a grid seventeen years tall, so a hover on
the lower years was answered off screen (Fuad: it shows "when you're scrolled at the top but not when
you scroll down"). A mouse hover now also opens a small card beside the cell — the date and plays,
who led the day, the lens's clause, and the overlays' lines — above the cell, or below it near the
top of the screen. The card keeps the cell **element** (`hoverEl`), not a rect, and `placeTip` sets
its position straight on the DOM from that element's live rect: after every render (layout effect)
and on every scroll, with no state change, so a scroll costs one `getBoundingClientRect` and not a
re-render of the grid. The first version captured a rect on `pointerenter` and dropped the card on
scroll; with a real wheel that lost the card exactly when it was needed, because a browser sends no
new `pointerenter` for the cell the pointer is already on. **Mouse only**: a finger's
tap opens the period overview, and a tip would sit under the thumb. The readout line stays where it
was and still fills in on a tap.

**The scrubber follows the lens (2026-12-16).** `BarcodeScrubber` takes `tint` — the heatmap's own
`lensFills`, `{ year: [fill per day] }`, null in the default lens — and maps its ~6,000 day indexes
onto those fills once (`tintAt`). Both of its views are then drawn in the lens's colours: the
barcode's hairlines take the fill; the horizon view drops its folded bands (there, colour IS the
height, so a lens colour would lie) for one plain bar per day, height by volume on a square-root
scale. A day the lens has nothing to say about stays as a dim mark, so the strip still shows that
something was played. This had been set aside as too heavy; it is not, because the strip adds no
data and no arithmetic of its own — the fills already exist — and its layers are memoised on
`(days, tintAt)`, so nothing runs on hover. Measured in the walk-through: a lens switch repaints
grid and strip together in about 110–130 ms; hover cost is unchanged. **Any new lens gets the strip
for free**, since it only has to produce fills. In the default lens `tint` is null and the strip is
mark-for-mark what it was.

**The barcode view's lines use `strokeOpacity`, never `opacity`.** Fuad asked why barcode was slower
than horizon; `tools/render-audit/profile.js` answered it. Element opacity makes the browser treat
each of the ~5,800 lines as its own transparency group, and the view spent six times horizon's time
layerizing and four times rasterising on every hover and scroll (255 ms against 42 over forty strip
hovers; 64 against 11 over thirty scrolls). Stroke opacity blends identically for a single stroke
and costs none of that: the two views now profile the same. The rule for any many-element SVG
layer here: put the alpha in the paint (`strokeOpacity`, `fillOpacity`, an alpha in the colour),
not on the element.

**What a hover costs.** The same profile: about 8–12 ms of script per grid hover, because a hover
re-renders all ~6,000 cells (the hovered cell's outline is a prop on the cell). A lens is not dearer
than the default — slightly cheaper, since its fills are precomputed strings while the default
builds each colour string again. If hover ever needs to be faster, the lever is to draw the hover
outline as one overlay element and memoise the cell layer, not anything lens-specific.

How it is built, for whoever adds the next lens:

- **Data**: `calendar-lens.js`, written by the calendar block of `build-data.js`.
  `window.ROTATION_CAL_LENS = { genre: { byYear: { <year>: { f, s } } } }`; `f[d]` and `s[d]` line
  up with `calendar.js` `counts[d]` and are flat `index, plays` pairs, heaviest first — `f` over
  `R.FAMILIES` (every family heard that day), `s` over `R.SUBS` (**the day's six heaviest only**,
  so a subgenre that was seventh on a day does not light it). An artist counts toward their primary
  family and subgenre (EXPLORE `fm[0]` / `s[0]`).
  `calendar-lens-theme.js`, written by the CROSS-REFERENCES block beside `theme-songs.js`:
  `window.ROTATION_CAL_LENS_THEME = { names, byYear: { <year>: { t, r } } }`; `names` is
  `THEME_WEB.themes` order (so an index is the same bit as the `theme-songs.js` mask), `t[d]` is
  flat `themeIndex, plays` pairs for **every** core theme heard that day, `r[d]` the day's read
  plays. **One file per lens**, so no lens pays for another; a new lens is a new file, a new
  `ensureShard` line and a branch in `lensFills`. Both are untracked build output in the
  `apps.json` deploy list.
- **Fetched lazily**, each the first time its lens is picked (`ensureShard`). The default view
  requests none of them.
- **Performance**: the grid is ~6,000 rects and re-renders on every hover. Nothing lens-related is
  computed per hover: the summary tables (`G`, `TH`) and one fill string per cell (`lensFills`) are
  memoised on the lens and the selection, so a hover costs an array read. Keep it that way — a
  new lens adds a branch to `lensFills`, never work inside the cell loop of the render.
- **Scale**: strength is measured against the 95th percentile of the days a category appears on,
  not the record day, and runs on a square-root curve — on the default's linear ramp an ordinary
  day would carry too little chroma to tell one hue from another.
- **Hooks**: every lens hook sits above the `if (!cal)` early return, like the rest of the file.
- **The lens colours whole days.** Selecting hours on the Rhythm clock re-weights the default view
  only; a lens ignores the hour selection.
- **Phones**: the family, subgenre, theme and Culture-kind rows are single lines that scroll sideways. The
  subgenre row needs its scroll rule written against `.tl-subwrap > .tl-subs` — the unfold's
  `overflow: hidden` on that selector out-ranks a plain `.tl-subs` rule — and `min-width: 0`,
  or the grid item grows to its content and nothing scrolls.
- **CSS**: `.tl-*` in the calendar's own style block. The pills copy the Gigs genre-filter idiom
  (swatch, name, count; a pick unfolds the row beneath) but squared, and cannot reuse `gv-*`
  because the Gigs styles are only present while Gigs is mounted.
- **Check it by rendering**: `tools/render-audit/lens.js` walks the bar at any width.

### Map (Geography — lives INSIDE Overview since 2026-07-05; defaults to cities)
World map (countries ⇄ city dots) sized by plays; colour by dominant genre / top artist's
genre / **sonic gradient** (energy/mood/debut-era). Year scrubber animates the geography.
**MapFlow**: a streamgraph that doubles as genre filter AND drill-path (families → subgenres →
artists), rescoped by map selection. Click a country/city → detail blob (top artists/albums/
songs + Sound DNA for that place, lazy geo-detail.js). Breakdown list with flags.

### Artist page (kept top-400; PC composition 2026-07-04)
Rank/est/origin header with **gender glyph + active/disbanded/deceased badge** (`ArtistMeta`) +
a **Needle Drop button** (2026-07-07 — plays the artist's most-played track that has a preview
hash, falling through to the next; reuses `ShNeedle` + lazy `track-previews.js`);
on PC: **bio full-width** → **row 2: Sound DNA (narrow 224px — radar with the tempo→followers
list stacked BENEATH at radar width) · Sounds-like (fills the freed slot) · Top tracks ·
Albums** → **bottom row: How-they-played-out + family tree at their ~⅓ widths, CENTERED
(not stretched; `av-endrow` flex)**. **Albums** = covers⇄list toggle (covers default, plays shown,
all ~40 listed). **Sounds-like**: last.fm default 8 (⇄16), by-sound 8/16/24 (SoundSimilar's own
selector). Mobile stacks. **How they played out** = album/song streamgraph (lazy artist-flow.js).
Long-tail artists get **MiniArtistView** (explore record + Sound DNA + similar + lazy detail).

**2026-09-21 — the roster card runs on mb-lineups.** The Family-tree card's lineup shard now
sources `mb-lineups.json` first (`build-data.js:4728-4803`): **395 → 927 artists**, real rosters
316 → 849, 517 artists gaining a roster outright (Judas Priest went from one line to the full
family history). The **current lineup shows by default** under the shares-members-with lines —
chips, gender glyphs and open tenures visible with no click — while **FORMERLY** stays behind an
"N former members" toggle with its 10-cap; a **zero-current band** (disbanded, e.g. Led Zeppelin)
keeps the old fully-collapsed card so a wall of past members never unfolds on load.

The current/past split uses the dump's **`c` flag**, not an inference from end dates: **81
members ended with no end date recorded**, and every one of them rendered as CURRENT under the
old rule — Soundgarden, disbanded 2017, showed a live lineup. Open-arrow tenure is now only for
the genuinely current (`rotation-artist.jsx:788`, `:2073` — `m.c == null ? !m.t : !!m.c`, which
is also the fallback that keeps an mb-artists-only roster rendering). The header's **milestone
progress bar is gone** (`rotation-artist.jsx:1736-1742`), and **On this day** compressed 3 rows
→ 2 into In-season's row grammar so the pulse row reads as one family.

**On screen (2026-12-15)** — `ArtistScreenCard`, the last card in the page's closing row, after
the tour, seen-live and upcoming-shows cards; it also closes the mini dossier of a non-kept
artist. It lists the films, series and games with the artist's music in them, read from
`ROTATION.SCREEN.by[artistId]` (§6): the work, its kind and year, score or song (with the track
where one is named), plays of that music here, and — where Culture knows the work — a door into
Culture that reads *you rated it N* or *on your watchlist*. Eight rows at rest, the rest behind a
toggle. The card carries its own stylesheet because it renders under two different views. It is
absent until the deferred payload lands and absent for good on an artist with no row.

### Album page
Cover (real or generative), release year/type/label (Spotify archive), stats (plays, ~hours,
library rank), **Album Audio DNA** radar (dashed = your average) + bars, **Where it sits**
(mood MiniQuadrant + taste percentiles), **Your history** (year sparkline), tracklist ordered by
real track numbers with ★ standout + play bars (per-track mood dots removed 2026-07-04 —
energy/positivity live in the row tooltip); sibling albums. Stats also show **"N× front-to-back"**
(sessions layer, `SESSIONS.sittings.byAlbum`). The **back button goes UP to the album's artist**
("← <artist>"), not out to Explore (2026-07-07).

### Track page
Header (track no, duration, explicit), **Audio DNA** radar (6 axes + dashed library average) +
bars, 7-attribute grid mirroring the artist pane (tempo/key/loudness/speech/live/popularity/
followers), key + mode spelled out, **Where it sits** (quadrant + percentiles), **Your history**
(sparkline + narrative + #rank within artist and all-time), sibling tracks. Mobile-responsive
grid. Entry points: album tracklists, artist top-tracks, Explore tracks tab, search songs,
Recently-played rows.

### Shelves (the record shop — V1+V2+V3 all live, rotation-shelves.jsx)
Positioning: **Explore is the database, Shelves is the record shop.**
- **Spines**: every release ≥3 plays (11,696: 4,989 albums, 4,474 singles and EPs, 141 compilations,
  2,092 untyped — the kicker says "3+ plays each" and its tooltip counts the kinds; the racks have
  no line under the title, the sealed wall keeps its one) as flat single-tone spines (deeper/richer palette
  after the pastel round was rejected); wear = lighter tone + glow at 25/100/300 plays.
  Collapsed spines are pure divs; hover/first-tap fans open a **progressive cover** (64px CDN
  variant instantly → 300px swap). Rows **drag-to-pan** (Culture-style, hidden scrollbar) with
  a progress line + % underneath; caps 540/+720 per dig; `content-visibility` on rows.
- **What a hover costs (2026-12-16)**: `ShSpine` is `React.memo`; `ShShelf` is memoised on its data
  props only (`SH_SHELF_SAME` — its callbacks are deliberately not compared, so any callback that
  reads page state other than `splitOn` must have that state added there). The page keeps the
  fanned spine as `{ key, shelf }` and gives each shelf only its own (`expFor`), so a hover
  re-renders two shelves and two spines. A split shelf's sub-rows are cached per wall (`subCache`)
  so their arrays keep their identity. Spines render in **chunks of 30** (`SH_CHUNK`, `.sh-chunk`,
  `content-visibility: auto` with an explicit intrinsic width): the browser skips the chunks
  scrolled out of the row instead of laying out, painting and hit-testing all 540.
  `tools/render-audit/rprofile.js` traces the brush, page scroll, shelf pan and lens switch.
  Found on the way, and site-wide: the top bar's live dot (`.r-live .dot`, rotation-core) pulsed by
  animating `box-shadow`, which paints on the main thread — every Rotation page repainted 60 times a
  second at rest. The pulse is now a `::after` ring animated with `transform` and `opacity` only.
  **Rule: a looping animation in the shell animates transform and opacity, nothing else.**
- **Reader** bottom-sheet: big cover, stats (incl. n/N completeness), **needle drop** (vinyl
  slides out *behind* the text and spins while playing; guarded **iTunes fallback** covers
  preview-less records by track, and sealed records by record — `ShNeedle anyTrack` asks
  `window.itunesAlbumPreview` (rotation-core) for the first previewable track of the exact
  title + artist, and names it in the button's tooltip), last.fm/Spotify links, → AlbumView.
- **Lenses** ("shelve by"): genre (subgenre split) · decade (**5-year split**) · when-you-found
  -them · mood quadrant (**depth split**: deepest vs on-the-edge) · completeness ("finished" is
  90%+ of the tracks and says so) · label. Splits animate (staggered reveal). Genre shelves are
  ordered by a period's plays and print that figure in the header (`winNote`, ShShelf `note`).
- **Label lens** (`shGroupLabels`): MusicBrainz (`mb-album-labels.js`, 1,137 albums) first, else the
  media index's label string (`a[7][2]`, 9,595 racked records), cleaned by `shLabelResolver`:
  `shLabelNorm` drops tail words (Records, Music, Inc., a country…) to compare names, the
  spellings in `label-parents.js` win, later variants fold onto the first seen, a major's name
  at the front (`SH_LBL_MAJOR`) is that major, "/"-joined names go to the half with a known
  parent. `SH_LBL_SELF` or the artist's own name → the **self-released** shelf; a label with one
  record → **labels with one record here**; neither source → **no label on record**. Those three
  are `special` and always rendered after the named shelves, which open 8 → +40 → all
  (`labelsMore`). The list carries `.labelOf` (album key → label) for the Reader.
- **Shrinkwrapped mode**: unplayed LPs by 20+-play artists (archive diff of July 2026, 6,565 in
  `spotify-unplayed.json` → lazy `shelves-unplayed.js`), sheen on spines, adapted Reader,
  crate-dig digs the sealed wall. The snapshot is re-tested when the wall is built: a record
  whose exact title now has plays in the media index, or whose artist is under 20 plays, is left
  off (6,477 in December). Sealed spines carry no wear and no play count; a sealed shelf's
  header counts artists (ShShelf `sealed`). Titles are compared exactly — `R.matchKey` reduces
  every non-Latin title to one key.
- Mobile grammar: tap=fan, tap again=Reader. Still open: deep links, tag-source filter, dust
  (REVISIT), artist-page shrinkwrap strip, comp-noise flag.

### Live — RETIRED (Fuad, 2026-08-27)
`LiveView` is deleted. Its data source (`concerts-cache.json`, the pre-tour per-artist
Ticketmaster keyword pull) died long ago, and the weekly location-first `tm-events` pull
strictly supersedes the library-matched half — which the Gigs "On tour now" explorer already
serves with map/calendar/genre. The tab's one differentiator ("also in town", non-library
events) has no data behind it in the current design, so retirement beat repointing.
`ConcertRow` survives inside `rotation-artist.jsx` (the artist page's upcoming-shows list is
its only consumer). `rotation-views2.jsx`'s post-split transition copy was removed in the
same commit (its stale-HTML window had passed).

**Japan lane (2026-11):** `tm-events` has no Japan inventory, so the Gigs explorer's Japan
dates come from `data/concerts-tokyo.json` (daily concert agent + the 2026-11-05
deep-research pass — full tour itineraries, country-wide; recipe in
`scripts/CONCERTS-README.md`), merged into the same TOUR block by build-data with city-anchor
coordinates. The Sydney/Tokyo/Berlin market chips above the map toggle a market filter over
the whole explorer (map, calendar, cascade, list together).

### Search (`/`)
Overlay over search-index (artists: name/plays/span/peak-year) + media-index (songs + albums)
→ artist / album / track pages. Song hits resolve through `ROTATION_MEDIA.vof` (folded variants
land on their canonical, deduped).

**Themes mode (reworked 2026-11-26, e6e6ff43)** — "songs by what they're about":
- Controls: `[Fable | All]` source toggle (index `fv` posting, 7,405 fv==2 entries) · theme-bucket
  dropdown (index `th`, labels with ≥5 entries; rarer labels reachable via result-row theme chips) ·
  `[Meaning] [Device]` tell scopes (index `tokT` = means/built tokens; tells also joined `tok`).
- Pipeline: filters narrow → vof dedupe (by canonical key, best-scoring read wins) → empty query
  lists the selected bucket by plays → lexical tier instantly (tok/tokT, whole-word > substring >
  plays) → SEMANTIC re-rank when ready: query embedded in-browser (quantized MiniLM), cosine over
  int8-384 doc vectors, 0.25 floor, +0.05 whole-word bonus, top 40.
- **Ranking (2026-12-16, after the search audit; all at rank time, same vectors).** Cosine alone
  buried the Fable reads — a long read is one vector and scores lower against every word than a
  one-line blurb (mean 0.18 vs 0.23) — and ignored plays, so "grief" returned 3 of 40 songs filed
  under death & grief. `semThemeRank` now scores each row as a z-score within its own source (Fable
  reads / the rest; a class under 30 or with no spread uses the pooled figures), adds
  `0.6 × log10(1 + plays)`, and adds one step for songs filed under a theme the query names
  (`semNamedThemes`: a query word equal to a word of a theme with 20+ songs; shown in the header
  as a "filed under …" hint that sets the picker). The gate is relative: nothing is returned when
  the best cosine is under 0.38 (nonsense tops out at 0.31–0.35), otherwise rows within 0.28 of the
  best. Versions of one song fold to one row (`semTitleFold`), a word that is not in the index is
  corrected to a dominant token one edit away before embedding (`semCorrect`, header says
  "showing …"), and ↓ ↑ Enter Escape work in both modes. Measured by
  `tools/render-audit/search.js` over eight theme words: in the theme 4.8 → 33.3 of 40, Fable rows
  5.5 → 33.9, median plays 4.6 → 21.4. Not changed: what is embedded, the Meaning / Device tier
  (keeps the 0.25 floor), the lexical tier. Open: queries in Polish (the query model is English).
- Lazy stack (HARD, owner constraint): nothing semantic loads until FIRST Themes entry, then once
  per page life — pinned cdnjs onnxruntime-web 1.31.1 (SRI; `ort.wasm.min.js`, wasmPaths same dir,
  numThreads 1), the HF model (Xenova all-MiniLM-L6-v2 `model_quantized.onnx`, force-cache),
  `about/sem-meta.js` + `sem-vocab.json` (`?v=R.BUILT`) and `sem-vecs.bin` (self-md5-versioned).
  ANY failure degrades silently to lexical; nothing blocks the overlay.
- Tokenizer: in-house WordPiece (`sem-wordpiece.js`, plain script, node-requirable). Parity with
  python `tokenizers` enforced by `tools/sem-token-fixture.json` + `tools/sem-token-check.js` —
  run the check after touching either side. Per-word char cap 100 (tokenizer.json's value).
- Data artifacts (`about/sem-meta.js`, `sem-vecs.bin` int8 n×384, `sem-vocab.json`) are WORKSHOP
  output: `tools/embed-reads.py` (python; model cached at `../../.dtmp/sem-model/`) regenerates
  them after every reads/tells/themes apply; CI cannot (no python/model) — they are COMMITTED
  (about/ is gitignored EXCEPT these three) and shipped via the apps.json deploy list.
  ⚠ Embedding is SINGLE-TEXT only, both sides: the quantized model's activation scaling is
  input-wide, so batching shifts vectors (0.979 worst-case cosine measured).
- Embed recipe: `(fable||opus||sonnet||haiku||web) + means + built + themes labels`, 256-token cap.
  Semantic finds what the SHIPPED read text says — flick-face readings are invisible by design.

### PWA (Progressive Web App)
`rotation/manifest.webmanifest` + `sw.js` (tiered cache strategy, stamped at deploy time by
`stage-site.js` replacing `__BUILD__` with a content-digest epoch) + `icon-192.png`/`icon-512.png`.
Cache tiers: navigations network-first with offline shell fallback → `?v`-hashed assets
cache-first (content-addressed = immutable) → unversioned same-origin shard files
stale-while-revalidate → `live-data.js`/`hub-stats.json`/`pulse.js` network-first → cross-origin
images LRU (cap 300). Responses over 5 MB are never cached. Cache epoch = staged-content
MD5 digest stamped by `stage-site`; every deploy opens a fresh epoch and the `activate`
handler drops the old one. SW registration is HTTPS-only (localhost excluded in browsers).
`?v`-hash stamping of JS/CSS references in `index.html` is automatic via `stage-site.js`'s
`stampHashes`; this covers rotation, canvas (both have `sw.js`), and the hub root.

**Offline v1 (2026-09-21) — the epoch problem, and the two messages that solve it.** The
tiered cache above was never actually offline-capable, for a structural reason: the worker
precached only the shell, so a tab that never opened *this* epoch had nothing offline — and
the epoch rotates on most days, because `VERSION` is a whole-tree content digest and the sync
cron runs daily. Every deploy orphaned yesterday's coverage wholesale. Three pieces fix it:

- **`persist()`** — `index.html` calls `navigator.storage.persist()` right after registration
  (`index.html:133`, inside `swWarm`): best effort, fire-and-forget, never blocks. It asks the
  browser not to evict Cache Storage under general storage pressure.
- **`EPOCH_HANDOFF`** (`sw.js:109-127`) — at idle the page posts the `?v=` asset URLs *this
  document is actually running on* (`index.html:140-157`; it walks `script[src]`/`link[href]`
  and appends `music-rest.js?v=` + `R.REST_V`, which is injected post-mount and not in the DOM
  yet). The worker copies those entries out of the surviving previous epoch into the current
  one, then drops every older epoch. Only **same-origin URLs carrying `?v=`** are carried —
  an unversioned shard's URL doesn't change when its bytes do, so carrying it would let stale
  bytes answer forever. Net effect: a byte-identical bundle stops re-downloading after every
  deploy.
- **`PRIME`** (`sw.js:134-149`) — the page then posts the per-view **route-shard list**
  (`SW_PRIME`, `index.html:115-128`, 27 entries grouped by view — calendar/day-series, the
  world map, filter-index, search-index, `reading.js`, the Records/Liked/Spotify/album/track
  shards). The worker fetches only what this epoch lacks, one at a time at low priority,
  storing (never executing). Idempotent: a second prime in the same epoch fetches nothing.
  **~9.0 MB gzip / ~24.6 MB decompressed once per epoch** (the figure lives in the comment at
  `index.html:111-114`). Skipped on a first-ever visit (`!navigator.serviceWorker.controller`
  — everything is being downloaded anyway) and under Data Saver. Priming runs **in the worker**
  on purpose: right after a deploy the page is still controlled by the *outgoing* worker (no
  `clients.claim()`), so a page-side fetch would land in the cache about to be dropped.

**The two-epoch invariant.** Cache names carry a content digest, so they have **no ordering** —
`install` therefore writes a per-cache timestamp (`__sw-epoch`, `sw.js:25/32`) and `epochs()`
(`sw.js:52-61`) splits the caches into `mine` / `older` / `newer`. `activate` deletes
`older.slice(1)` — it keeps **exactly one** previous epoch rather than sweeping all, because
that survivor is what `EPOCH_HANDOFF` reads from. If the handoff message never arrives, exactly
one stale epoch lingers until the next `activate` bounds it again; it can never grow unbounded.
A `newer` cache means a newer worker has already installed, and is neither ours to read nor to
delete — `prime()` refuses outright when `newer.length` (`sw.js:137`), since warming a
superseded epoch only fills a cache that is about to be thrown away.

**Also load-bearing:** every cache lookup is **scoped by name** (`matchCore`/`matchImg`,
`sw.js:92-93`) and never the origin-wide `caches.match()` — otherwise a surviving previous
epoch could answer for an unversioned shard. The `IMG` cache is **deliberately unversioned**
(`sw.js:18-19`) with a 300-entry LRU, so covers survive every deploy. Responses over 5 MB are
never cached (`sw.js:21/80-81`) — which is also why `llm-about.js` is not in the prime list.
Message handling is serialized through one promise chain (`sw.js:96`) so two messages can't
interleave on the same cache. Every new path fails open to the network. Verified against a
mock-CacheStorage harness driving the real `sw.js` through install/activate/message/fetch:
fresh visit, same-epoch revisit (second prime = 0 fetches), deploy with and without handoff,
superseded worker, offline serving, Data Saver, malformed messages, the 5 MB guard.

**Still cache-on-use, on purpose:** per-artist data (`artist-flow`, `artist-detail`, the
`about/*` buckets, the `mb-*` / `genius-*` stores). An artist page never opened is not
available offline.

### Gigs
The **Gigs** tab (`rotation-views3.jsx`) shows attended shows joined to the listening history,
"on tour now" explorer, and coverage ledger. Incremental pagers (2026-07-18): tour artists
expand in **+40** increments; the "still to catch" and "seen & loved" buckets each expand in
**+12** increments. `seenTop` is built from up to 60 artists. Genre cascade, event map,
D/W/M calendar cross-filters remain as shipped 2026-07-06.

Rules set by the 2026-12-16 audit (`tools/render-audit/gigs.js` tests each):
- **A night is not a set.** setlist.fm files one row per act, so `GIGS.total` counts SETS; the
  page counts nights (distinct dates, `GIGS.nights`) and prints sets beside them wherever the two
  differ — the lead, the tiles, the year headers, the city bars. Songs and hours are floors: only
  sets with a setlist have songs to count, and the caption says how many do.
- **Counts come from the dates still ahead.** `tm-tour-lazy.js` is built once a day; the page
  drops every date before today on the reader's clock (`e.u`, the last day of a multi-day run,
  keeps a run live) and counts the headline and the market chips from what is left. A market chip
  shows the artists pressing it will list, under the other filters that are on.
- **The filters live in the URL** — `#gigs/mk=tokyo;g=f3;s=12;k=2027-03;gr=w;c=JP|Tokyo;r=50;u=1;o=next;cd=0;n=60`
  (`gvParseSeed`; only non-defaults are written, with replaceState). `GigsView` takes the route id
  as `seed`; a seed that changes under a mounted page is re-applied.
- **The map picks the city from what is drawn** (`onMapClick` in `TourMap`). A dot whose centre
  is inside a bigger dot's radius is `data-under` at that zoom — fainter, no pointer events — so
  the big dot answers for its own area; radii are constant on screen, so zooming in parts them.
  A click on no dot goes to the nearest within 7px (22px for touch). There are no per-dot hit
  pads. Under 700px the map uses a taller viewBox (`TMAP_VB_TALL`, read by `useTourMapNav`
  through a ref) and dots 2.2× the size.
- **A dead soloist does not tour.** In the build, a date joined by NAME only to an artist on
  record as a deceased Person is dropped as a namesake (both the Ticketmaster and the Japan
  lane); a join by MusicBrainz id is kept. When the life-span itself is the wrong entity, the fix
  is a `clearLife` pin.
- **Keyboard**: `gvKb(fn, on)` — `window.rKb` plus stopPropagation, because Gigs nests clickable
  things. The calendar strip is one tab stop walked with the arrow keys; map dots are not stops.
- **Phone (≤700px)**: first pages are shorter (10 tour rows, 6 tiles) and the timeline pages ten
  nights at a time; on wider screens it still prints every night.

### 2026-08 wave (vocals · filters · status · reads plumbing)
- **Vocals dimension.** `vocals.json` = ordered multi-value vocalist genders per artist
  (never-guess pipeline: MB lineup extraction → high-confidence knowledge only → web
  verification of the rest; low-confidence ships as ABSENT, not guessed). Ships as `vx`.
  **Glyph-first `VocalsBadge`**: mic + ♀♂⚧ in lineup order (words in the tooltip), MB-gender
  fallback for solo acts — the old standalone gender glyph folded in, not replaced. Explore
  gains a vocals chip row (Any/Male/Female/Mixed/Non-binary/Instrumental; rows without data
  are excluded only while the filter is active). Vocalist selection in build prefers
  lead-vocals in ANY era over current backing credits (the ミドリ fix: departed lead
  Mariko Goto vs. a male backing credit).
  **Research-wave campaign (waves 2-4, 2026-08 → 2,102 artists; without-data 3,814 → 2,531).**
  Recipe per 500-artist wave: batches of 35 carrying each artist's top library track titles
  (the disambiguation unlock for same-named acts), parallel research agents under hard rules
  (null over guess; no gender from first names or band context alone; producer projects with
  guest-only vocals = instrumental; umbrella/OST/brand credits = unknown — EXCEPT stable
  recurring soundtrack ensembles, which count as a lineup; cover-series keys never emitted
  under the covered artist; Vocaloid acts classify by the synth's register, human+synth duets
  get both), then an independent verification pass that resolves flagged rows with evidence
  before anything merges. An **owner-verdicts file** (src `"owner"`) is applied last and
  beats research — Fuad's firsthand calls for acts the pipeline keeps nulling. Arrays are
  one entry per REGULAR vocalist in lineup order; that shape is the contract end-to-end
  (research output → verified file → vocals.json → `vx` code).
- **Explore filters.** 28-theme bitmask chips with AND semantics + release-decade bar with
  year drill-in (Sort module); vocals/theme/decade all ALSO drive the mood/attribute charts
  via `sliceArtists` (fail-open when inactive, exclude-no-data when active); result-count
  segmented control 16/32/64 (default 16); hi-res artist images.
- **Liked songs view.** Derived buckets (fresh/doorway/canon/lived/left/mid) + genre/tempo/
  energy filters + artist/album miniatures; `liked-meta.js` 9-field rows joined truth-first
  via the track's media albIdx (never name-slug).
  Saves come from `spotify-liked-src.json` (newest block prepended by hand when new saves are
  added); real save months in `liked-added.json`; saves with no resolvable Spotify id wait in
  `liked-pending.json` (not read by the build).
  Since the 2026-12-16 audit (`tools/render-audit/liked.js`): the view's state rides the URL
  (`#liked/b=canon&o=plays&q=…&at=30` — `lkReadHash` / `lkHashOf`; families by NAME; `at` is the
  first row in view, so Back from a song lands where it left); chip numbers are faceted (each
  counted with every other filter group applied, in the pass that builds the list); "newest"
  orders by the save month the row shows; "neglect" leads with never-played saves; a range's two
  handles may cross; and `liked-meta.js` rows gain an optional slot 10, `[artist, title]`, on
  saves that were never scrobbled — the media index cannot name those.
- **Artist status.** Reactivated badge = pins ledger (`react:true` — Linkin Park 2017→2024,
  Alice in Chains 2002→2005, Nevermore 2011→2025, Bleach ~2009→performing again) OR the
  derived path (disbanded group + upcoming TM dates); `tmExclude` guards wrong-entity TM
  matches; Deceased Persons keep their badge (tribute billings are not comebacks).
- **Time page.** Day/week/month heatmap selection mirrors timeline scrubbing — both resolve
  to the same `selRange`, so the Rhythm rail follows either. Touch drag handles.
- **Reads plumbing.** `fvr` revision field on fable-tier reads ("2.3" = current methodology
  era; absent = v2.2 — the future depth-revisit target list), surfaced as a tooltip on the
  Fable source button; `fnote2` second footnote slot; needle drops on mini artist pages with
  hash → vetted-fallback → legacy resolution (~220 explore artists gained needles).
- **New This Month** module filters through canonical name resolution (see CANON_MK, §5).

## 9. Dead code & dormant surfaces

**Purged 2026-07-03** (commit `06f9f1e`): `ChartsView`/`ClockView`/`SoundMapView`/`ErasView`
(absorbed into Explore long ago), `rotation-constellation.jsx`, and the unconsumed data keys
`CONSTELLATION`/`CLOCK_CUBE`/`SOUND_BY_YEAR`/`SUB_FLOW` (music-data.js 3.74 → 3.52 MB).

**`blurb-demo.js` retired** — its reads are folded into `llm-about.js` (now 15,018 entries,
one entry per line). `instrumentals.js` is a deployed data file (351 keys); TrackView shows
"Instrumental — no words to read" for entries in `window.ROTATION_INSTRUMENTALS`.

**`genius-mood.json`** (**28,752 rows** as of 2026-09-21, 99.07% of the lyric layer) is the
lyric-mood store behind the Reads bars, the calibrated/cathartic chips, the Explore register row
and the emotional weather; **`genius-themes.json`** (**28,375 rows** + a `_themes` names key,
98.64%) is its sibling behind `INSIGHTS.THEMES` and the Lyrical diet. Schema, the
valence/register taxonomy, provenance flags and the coherence gate are documented end-to-end in
**`MOOD_PIPELINE.md`** — read that before touching anything mood-driven, and
**`tools/README.md`** before *running* anything (both pipelines are tracked tools at
`rotation/tools/` since 2026-09-21; the model, prompt and quantisation are the reproduction of
record and are not a maintenance decision to change).

**Opus reads are lyric-independent (invariant, enforced 2026-07-24):** every `opus` read
must DISTIL the song, never quote or closely paraphrase its lyrics. Detector = shared
content-word bigrams between read and lyric (STOP-filtered); the corpus is held at bigram
overlap ≤3, no quote marks (~4,660 reads rewritten across 3 lyric sources, 99.8% coverage,
independently QC'd). New/edited reads should pass the same gate; workshop tooling lives in
the untracked GitHub-root `.sptmp/` (detector, batch builders, `apply-redrafts.js` which
preserves the one-entry-per-line format). Lyric lookups must join keys back to REAL names
via `media-index.js` + `lib-slug.js` — never de-slug a key to guess a title.

Still around, intentionally: `design-canvas.jsx`, `variant-*.jsx`, `Shader Wallpapers.html`
(design-tool artifacts, not deployed — the CI staging list skips them); `run-spotify-daily.ps1`
(pre-archive local Spotify loop); `_config.yml` (Jekyll-era, rollback path only). The Live tab
remains dormant until a concerts cache exists (ROADMAP M2).

## 10. Conventions & constraints (do not violate)

1. **Secrets:** `LASTFM_API_KEY`, `SPOTIFY`/`SPOTIFY_SECRET` (in `culture/.env`),
   `TICKETMASTER_API_KEY`, `DISCOGS_TOKEN` — env-only. Never print, never commit.
2. **`node_modules` is not gitignored** — never install packages inside the repo. Temp/dep dirs
   live at the GitHub root: `../../.dtmp` (duckdb), `../../.sptmp` (archive extraction), `../../.babelcheck`.
3. **Ship to main.** Production is the test environment; don't block on local verification.
4. **Commit trailer:** `Co-Authored-By: Claude <model> <noreply@anthropic.com>`.
5. **Weight discipline:** new data belongs in *lazy* generated files, not in `music-core.js`,
   unless the Overview needs it at first paint. Heavy per-artist prose goes in `artist-x.js`
   (lazy, artist page + map band only — not `music-rest.js`, which every route pays for).
   Watch generated-file sizes (`build-data.js` prints them).
6. **Insight, not mirrors:** features must derive something last.fm doesn't already show.
7. **Data corrections have three lanes — pick the right one (clarified 2026-09-21).**
   (a) **`folds.json`** = identity: two spellings are the same entity (§5, stage 1). This is
   the fold mechanism; diff it against the spine and re-check `track-merge.json` after any title
   change. (b) **`pins.json`** = entity correction: the right entity was named but the wrong
   *id* was joined — a tracked, durable, hand-audited ledger that every enricher and build-data
   now consult (§4). Not "fragile" any more; it is the answer. (c) **`sync-csv.js`'s
   `ARTIST_ALBUM_REMAP` / `TRACK_REMAP` / `fixRow()`** = **damaged source rows only** — rows
   last.fm recorded wrong at scrobble time, applied on every pull and to the existing CSV via
   `--fixcsv`. The canonical case is alt-J (`sync-csv.js:236-244`): a hyphen split the name at
   scrobble time into ARTIST `"ALT"` / TRACK `"J (deltas) Breezeblocks"`, and the `ALT → Alt.`
   spelling fold then dragged those plays into an unrelated Australian metalcore band as a
   phantom 2013 debut. A remap is only safe when the raw string occurs on exactly the rows you
   mean — check that first. CSV-OVERRIDES.md (local-only) stays the log.
8. `archive.zip` and `spotify-audio-features.parquet` are large local-only inputs;
   never commit, keep them off the repo.
9. **Mobile/visual verification tooling** (local): headless Edge screenshots
   (`msedge --headless --screenshot --window-size=390,H <url>` — beware: this mode reserves
   scrollbar width and produces phantom right-edge clipping) and, authoritative,
   `.sptmp/overflow-audit.js` (puppeteer-core in `../../.dtmp`, real viewport emulation — lists
   every element extending past 390px). Screenshot + audit BEFORE and AFTER design changes.
   **Run it from PowerShell** — the Bash sandbox blocks the browser process and the failure looks
   like a puppeteer config error rather than a permissions one. Reasoning about CSS instead of
   running this cost three attempts on one mobile row (2026-08-21/22); the two ways a horizontal
   rail silently refuses to scroll are written up in DESIGN.md §3.5.
10. **Phone labels are a second map, not a tighter first one.** `FAM_SHORT`/`famShort` in
   rotation-core is a desktop truncation that still reads as the genre ("Metalcore", "Electronic");
   `FAM_TINY`/`famTiny` is the phone form, as short as a chip can go before it stops being a word
   ("Nu", "DnB", "Rap"). Both fall through to the full name for anything unmapped. Merging them
   would either bloat the phone chips or shrink the desktop labels past what they need.
11. **Both labels ship; CSS picks one.** Genre chips, the tune-DNA pill and Canvas's mark filters
   all render the full and short forms and swap with `display` at the breakpoint. Nothing measures
   width in JS, and the full text stays reachable via `title`.
12. **Correct an id in `pins.json`, never in `artist-stats.json`** (§4). Stats is the raw
   last.fm layer; the next scrape is expected to rewrite it. Any new script that fetches or
   joins under an artist mbid must take the pin first via the `mbidFor` pattern, or it becomes a
   fresh re-poisoning vector.
13. **Anchor identity on the songs before any per-artist verdict** (§5). No exceptions for
   "obvious" acts — short and common names are exactly where this fails.
14. **Bare rows resolve through `recOf` — every field, every time.** Calendar-period rows on the
   Overview are the skeletal calendar-detail shape `{id, name, hue}` and carry **no `yp`, no
   `d`, nothing else**. So **every per-row field read in the map band's `onStats` pass must go
   through `recOf()`** (`rotation-worldmap.jsx:411`), never off `e.a` directly. The Decades
   outage (a calendar pick emptied the `debutYears` histogram and unmounted the card) was the
   **third** instance of this exact class — the peak-year aggregate got the resolution at birth,
   `debutYears` had to be retrofitted (`:601-604`). Treat a new read off `e.a` as a bug until
   you have checked it against the bare shape.

15. **A section may only claim what its data shows.** A headline is a claim; the builder must
   test the claim, not merely rank the rows. "Seasonal" has to recur, "right now" cannot be printed
   against a first-heard date, a record has to be a day a person could have heard. When a module's
   sentence and its numbers disagree, fix the builder or soften the sentence — never leave both.
16. **Look at the page before shipping a chart or a tile change.** `tools/render-audit/` loads the
   real feed in headless Chrome: `checks.js` (errors, malformed SVG, overflow, clipped rows),
   `shots.js` (a PNG per section at any width), `interact.js` (layout shift, hover), `toggles.js`
   (every expand toggle opens and closes). A misaligned
   axis, a flattened line and a clipped fact are all invisible in the JSX. Check 1440 and 344.
17. **Charts with text get two canvases, not one scaled viewBox** — chosen from `narrowFeed`. And
   a hit area follows what the eye points at: rotate it with the label, do not column it under
   the dot. A readout line reserves its height so hovering never moves the page.
18. **Write patch scripts to a file.** A bash heredoc on this toolchain collapses `\\` to `\`: a
   regex `/\s*/` written through one arrives as `/s*/` and still parses. It has bitten twice.

**Semantic-search artifacts are workshop-built (2026-11-26).** `about/sem-meta.js`,
`about/sem-vecs.bin`, `about/sem-vocab.json` are generated by `tools/embed-reads.py` (python +
the cached MiniLM at `../../.dtmp/sem-model/`) and COMMITTED — CI cannot regenerate them. After
ANY change to reads/tells/themes in `llm-about.js`, re-run the tool and commit the regenerated
meta+bin with the change, or Themes-mode semantic results go stale. Embedding is single-text
only (quantized-model activation scaling; batching shifts vectors). The in-browser tokenizer
(`sem-wordpiece.js`) must stay fixture-parity with python `tokenizers`
(`tools/sem-token-check.js` after touching either).

## 11. External accounts / identities

last.fm `fuadex` · GitHub `Fuadex` · email fuadex@gmail.com · timezone AEST (UTC+10,
`TZ_OFFSET_HOURS = 10` in build-data.js) · location Sydney (relevant for concerts).
