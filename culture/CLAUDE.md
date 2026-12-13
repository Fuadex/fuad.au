> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Culture_2 — architecture & working notes

A single-page, in-browser React app (Babel-in-the-browser, no build step) that renders
Fuad's personal media library — films, TV, games, animation, books — as browsable
"stacks" (cover art) and "spines", with a Reader detail view, stats, and a wishlist.

**If you only read one thing:** data lives in a few hand-authored `.js` files; everything
else (`*_data.js`, `badges.js`, `notes_en.js`, …) is a **generated overlay keyed by item
`id`**, merged at runtime. After ANY data change, **bump `?v=` in `index.html`** or the
browser serves stale files. See `docs/DATA_PIPELINE.md` for the update runbook and
`docs/SCRIPTS.md` for what every Python script does.

**PWA (2026-07-18):** `manifest.webmanifest` + `sw.js` (tiered cache, epoch-stamped at
deploy) + icons — the app is installable. `index.html` has description/favicon/OG/Twitter
meta; title is "Culture · fuad.au".

## Data model

Three **hand-authored** datasets (you edit these directly):

| File | `window.` global | Role | Renders as |
|---|---|---|---|
| `data.js` | `CULTURE.ITEMS` (+ `REGION_NAMES/COLORS`, `HIGHLIGHTS`, `MEDIA`, …) | curated canon | **stacks** (covers) |
| `imports.js` | `CULTURE_IMPORTS` | bulk Filmweb "seen" history | **spines** |
| `wishlist.js` | `CULTURE_WISHLIST` | unseen / to-watch | wishlist view |

An item is a flat object: `{ id, title, year, medium, region, rating, director, runtime,
highlights:[…], favorite, watchedDate, poster?, note?, … }`. `id` is the join key for
every overlay. `medium ∈ {Movies, TV, Games, Animated Series, Feature Animation, Books,
Shorts}` drives shelf grouping.

### Generated overlays (DO NOT hand-edit — regenerate)

All keyed by `id`, all merged at runtime. See the table in `docs/DATA_PIPELINE.md` for
which script + API produces each.

`cast_data.js` · `wishlist_cast.js` · `omdb_data.js` · `tmdb_data.js` · `books_data.js`
· `game_imdb.js` · `filmweb_notes.js` · `notes_en.js` · `badges.js` · `script_mood.js`

`script_mood.js` (`item.scriptMood = {v,e,m}`) = per-film **dialogue** mood from the local
transcript dataset, NRC-scored. Built by `build_script_mood.py` (reads the gitignored local
`archive_transcripts.zip` + `.film-index.json` from `node dump_films.js`; needs the NRC lexicon
in `../../.sptmp/nrc/`). Local-only build, committed output. `v` = valence 0–100 (low = reads
dark); it measures what characters *say*, not the film's tone (Requiem reads ~60), so label it
"dialogue reads", not "how dark the film is".

Two of these compile from **hand-edited source JSON**: `badges.js ← badges_source.json`
(via `build_badges.py`) and `notes_en.js ← notes_en_source.json` (via `build_notes_en.py`).

## Lazy loading (2026-07-18 — major architecture change)

`index.html` now eagerly loads **only** `data.js`, `imports.js`, and `badges.js` (~830 KB).
The heavy id-keyed overlays are split into two lazy sets and injected at runtime by
`loadLazySet()` in `culture-v2.jsx`:

- **reader set** (`cast_data`, `omdb_data`, `books_data`, `game_imdb`, `filmweb_notes`,
  `notes_en`, `tmdb_data`, `script_mood`, `interpretations`) — loaded on first Reader open.
- **wishlist set** (`wishlist`, `wishlist_cast`, `wishlist_pred`, `wishlist_blurbs`) —
  loaded on first Wishlist or Tonight entry, **and on any Reader open** (see below).

**Corrected 2026-09-21 — a Reader open demands BOTH sets** (`culture-v2.jsx:2991`). The
Reader's "On your wishlist — similar" row scores the open item against the **opposite** pool,
so opening a Reader from the Library with only the reader set resident left
`window.CULTURE_WISHLIST` empty and the row rendered blank — it only appeared after hopping to
the Wishlist tab and back. The `dataTick` re-render machinery was already correct; the *request*
was the missing piece.

Only the **reader** set is idle-preloaded (2.5 s after boot, `culture-v2.jsx:2945`). The
wishlist set (~2.5 MB) is deliberately **not** preloaded — it is demand-loaded by the Reader,
the Wishlist/Tonight entry, or a deep link. A `dataTick` state counter triggers a re-run of
`seenItems`/`wishlistItems` enrichment whenever a lazy set lands. Deep-linked `?open=`
URLs wait for their pool before resolving; the Reader re-resolves its item by id after
each tick.

### Cover prefetch — warming a row's neighbours (2026-09-21)

Lazy loading looked rough on mobile: covers popped in mid-fling because the
IntersectionObserver plus the network could not stay ahead of the reveal. Now, when a cover
reveals, up to **5 neighbours in EACH direction of its row** are warmed with a bare
`new Image()` (`warmNeighbours`, `culture-v2.jsx:83-91`, fired from the observer callback at
`:118`).

Three rules keep it honest:

- **One URL derivation, shared.** `lazyImgUrl` (`:66`) is the single place a raw poster `src`
  becomes the requested URL, returning `{url, prox}`. Warm and render **cannot drift** — a
  warmed URL that differs by one byte from what `LazyImg` later paints is a wasted request, not
  a cache hit. Warming uses the **proxy-first** form, matching the `img`'s own first paint.
- **Deduped module-wide** (a `warmed` Set) and **skipped under Data Saver** (`:71-77`).
- **Degrades to nothing.** A `LazyImg` without row context behaves exactly as before. Wired at
  all five ordered-list call sites (shelf rows, badge walls, halls, wishlist picker,
  deal-three); detail-view heroes still load eagerly.

## Runtime assembly (`culture-v2.jsx`)

```
seenItems     = (data.js + imports.js)
                  ⊕ cast_data.js        (spread in: cast, crew, tmdbPoster, igdb fields)
                  ⊕ enrichExtras(item)  (attaches omdb, books, game_imdb, filmweb note,
                                         notes_en, tmdb synopsis, badges; poster fallback)
wishlistItems = wishlist.js ⊕ wishlist_cast.js ⊕ enrichExtras
```

`enrichExtras()` is the single merge point for the id-keyed overlays.

### Cover / poster resolution (order)
`item.poster` (hand-picked `POSTER('x.jpg')` in data.js) → `item.tmdbPoster` (from
`cast_data.js`, all `image.tmdb.org`) → **OMDb `Poster`** (fallback added in `enrichExtras`
when no hand/cast art) → `igdbCover` / `bookCover`. There is **no** separate omdb-poster
field; OMDb art is folded into `tmdbPoster` at enrich time.

**Posters ride the img.fuad.au edge proxy (2026-08-22)** — `proxied()` in `culture-v2.jsx`
rewrites tmdb/amazon/igdb/openlibrary/wikimedia urls through the Cloudflare worker (source
`/img-proxy.worker.js`, rules in `/HUB.md`); LazyImg and the plain poster `<img>`s all carry a
one-hop `onError` fallback to the direct url, so the worker failing degrades to pre-proxy
behaviour. Keep that pairing if you add a new poster render site.

### Stack vs spine
An item renders as a **cover/stack** iff `favorite === true || item.poster` (see
`coverWorthy`); otherwise it's a **spine**. So data.js favorites are stacks; imports/wishlist
are spines unless promoted with a hand-picked poster. Moving an item between data.js and
imports.js, or toggling `favorite`, changes this.

## Stats filters (2026-07-18)

The Stats modal now includes **animation-director**, **production-company**, and
**composer** histograms as filter pills, wired to the library the same way directors,
actors, and regions are. Clicking a bar or pill narrows the main shelf; a "clear all"
resets all active stat filters.

## A11y / mobile (2026-07-18)

Shelf items and badge-explorer covers are keyboard-reachable (`role=button`, `tabIndex`,
`Enter`/Space handlers). At `<768px`, header controls collapse into a single horizontally-
scrollable strip.

## Conventions

- **Badges/highlights**: base highlights live INLINE in the data files
  (`highlights: ['visuals', …]`); curated ADDITIONS live in `badges_source.json` →
  compiled to `badges.js`, merged additively at runtime. To audit a badge you must UNION
  inline + curated (auditing only `badges_source.json` undercounts). Badge key→{emoji,label}
  is the `HIGHLIGHTS` map in `culture-v2.jsx`.
- **Regions**: `REGION_NAMES` + `REGION_COLORS` in `data.js`/`culture-v2.jsx` (2-letter
  codes, e.g. `jp`, `cn`, `ge`; `eu`/`other` are catch-alls). Add a code in BOTH maps.
- **Notes**: Polish inline `note:` is the original; `notes_en_source.json` holds the EN
  redraft (→ `notes_en.js`, shown click-to-translate in the Reader).
- **Wishlist provenance** (2026-08-18, fully branded): every wishlist item is exactly one of
  `source:"fable"` (a Fable/Claude recommendation — ✦ glyph on the shelf tile, chip in the
  Reader, "✦ Fable picks" in the Source filter pill), `source:"own"` (Fuad's hand add),
  `source:"goodreads"` (imported from the Goodreads to-read shelf — 18 items incl. the
  full comics/graphic-novel set, added 2026-08-18; enrich covers via `update_books.py`), or
  no `source` but a filmweb `link` (watchlist import). "My list" in the filter =
  `source !== 'fable'`. The pre-convention mind-bender cluster (54 items, all carrying the
  `cognitive` highlight) was verified absent from the filmweb/Goodreads exports under
  Polish/original titles and branded `fable`. Ground-truth rule: presence in an owner
  export ALWAYS wins over other provenance (The Wind-Up Bird Chronicle was rebranded
  fable→goodreads on this basis). `source` is hand-edit-preserved on re-import.
- **Cache-busting**: every `<script>`/`<link>` in `index.html` has `?v=N`. **Bump N on any
  data/code change** or browsers serve cached files. `build_all.py` automates the bump.
  Epoch went **169 → 170 → 171** across the 2026-09-21 wave (cover prefetch, then the Reader
  dual-set load) — *all four script tags move together, or a returning visitor gets none of it.*
NOT drift, verified 2026-09-21: `culture.css` sits on its own `?v=165` epoch, separate from
  the four script tags (now 171) BY DESIGN - the same commit that last changed the css stamped
  165, so the stylesheet epoch is current. Bump it only when culture.css itself changes.

## Golden rules

1. **Bump `?v=` — but keep the epoch MANUAL and SHARED.** The lazy loader in
   `culture-v2.jsx` reuses the page's manual `?v=` epoch when injecting overlay URLs at
   runtime — per-file auto-hashing would break it. `build_all.py` automates the bump of
   the *shared* epoch across all files in `index.html`. Do not switch to per-file hashes
   here (Canvas uses auto-hashing; Culture must not).
2. Generated overlays are machine-owned — change the SOURCE (script or `*_source.json`)
   and regenerate, never hand-edit `*_data.js` / `badges.js` / `notes_en.js`.
3. **Source-mutator scripts rewrite your hand-authored files in place** — review the diff.
   See the ⚠ list in `docs/SCRIPTS.md`.
4. OMDb/TMDB usually carry the same poster art — "IMDb poster" you see is likely TMDB via
   `cast_data.js`.
5. Push to `main` is fine; safe to test in production.

## Tokyo screens lane (2026-12-13)

`scripts/cinema_agent.py` + `.github/workflows/tokyo-cinema.yml` (06:47 JST Friday; the
Sonnet lane runs from 2026-12-18 — during assembly Fable swept in-session, Fuad 2026-12-13) — the
film sibling of Rotation's concert agent. Claude (web_search/web_fetch) collects what's on
or opening in Tokyo cinemas, triages against the wishlist (authoritative, matched in Python
over `culture.json` incl. `enTitle`) and a taste digest, and digs each candidate's
**English playability** (Fuad needs EN audio or 英語字幕 screenings; unplayable wishlist
hits are kept, flagged ⚠). Rows merge into `screens-tokyo.json` (existing rows/marks never
touched; workshop-only) and render to `screens-upcoming.md`/`.json` (deployed + copied to
`feeds/`). Re-render without an API call: `python3 scripts/cinema_agent.py --culture culture --render`.
New releases only for now (Fuad 2026-12-13); the revival-circuit tier is a known later phase.

## Map of docs
- `docs/DATA_PIPELINE.md` — overlay table, **update runbook** (run order), mutator warnings.
- `docs/SCRIPTS.md` — every Python script: purpose, I/O, status.
- `docs/AUDIT_2026-07.md` — architecture/perf audit + the §6–8 feature roadmap (superseded
  banner explains what already shipped).
- `BADGE_CHARTER.md` / `BADGE_IDEAS.md` / `PREDICT_MODEL.md` — settled badge definitions,
  open badge questions, wishlist predicted-rating model.
- Taxonomy working drafts (badge proposals, funny taxonomy, taste-profile plan, colour-sort
  ideas) and the absorbed backlog live in `culture/notes/` (local-only, gitignored).
