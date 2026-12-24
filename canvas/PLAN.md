> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Canvas — architecture & plan (draft, 2026-07-07)

> **Status update (2026-08-26).** This doc remains the architecture of record, but the phase
> table below has been overtaken by shipping: **Phase 2 recall decks are LIVE** (grading decks
> incl. the "By Your Artists" deck — the app is its own cataloguing instrument, as designed)
> and **Phase 5 is largely SHIPPED** — IIIF deep zoom via vendored OpenSeadragon, the hi-res
> plate campaign (see `HIRES_SOURCING.md` methodology + `HIRES_GALLERY.md` ranked snapshot),
> palette insights, Portrait, and the reads layer at scale: Info/Interpretation reads
> (`READS_SPEC.md`) and Study tours (`STUDY_SPEC.md`). Live per-work state lives in the
> ledgers: `WORKS_LEDGER.md` (status tally), `QC_LEDGER.md` (closed audit waves),
> `HUNT_LEDGER.md` (image-upgrade hunt), `PLATE_CHANGES.md` (plate changelog). The data
> refresh runbook is `PIPELINE.md`. Current scale: 2,049 works / 80 venues / 807 works with
> reads / 389 Study tours / 1,228 hi-res plates (cross-app snapshot: `/STATUS.md`).
> **Scale on 2026-12-24:** 3,715 works / 1,325 with an Info / 1,101 Study tours / 2,363 hi-res plates.

> The third app of the hub: a **personal gallery** of the art Fuad loves and has stood in
> front of — organized by the museums he's been to, presentation-first, with a learning
> layer (the story of each work, similar artists, where things hang now). The design
> exploration already exists in this folder: `Canvas.dc.html` (three directions: Salon
> wall-hang / dark Observatory / charcoal Artist page) and `Canvas App.dc.html` (turn 2:
> **collage home as the default, Salon as a toggle, warm painterly map**). This doc is the
> data/architecture plan underneath that design.

## 0. North star

A museum wall of your own memory. Two jobs, in priority order:
1. **Presentation** — the artworks themselves, large, unhurried, beautifully typeset;
   a place that feels like a gallery, not a database.
2. **Learning** — every work opens into context: the artist, the movement, what else
   they made, where it hangs today, what to see next and where.

Not jobs: social features, completionism for its own sake, cataloguing every work in
every visited museum (the canon is *what moved you*, not an inventory).

## 1. The core problem — and the workflow that solves it

**Nothing was ever written down.** The record of what Fuad has seen exists only as memory.
That kills any import-based bootstrap (there is no Filmweb/last.fm equivalent) — but memory
science offers the fix: **recognition beats recall by an order of magnitude**. You can't
list what you saw at the Prado; you *can* instantly say "yes, I stood in front of that."

So the seeding workflow is a **recall deck**, built per museum:

1. **List the museums** (Phase 0, a conversation): people remember buildings and trips far
   better than individual works. "Vienna 2018: KHM, Belvedere, Albertina" is recoverable;
   the full contents aren't. Output: `museums.js` with rough visit dates.
2. **For each museum, fetch its highlights** — the permanent-collection masterpieces,
   ranked by fame (Wikidata sitelink count works as a fame proxy; museum APIs have their
   own "highlights" flags). Present as a deck: *did you see this?* → *no / yes / yes-and-
   it-floored-me*. Fifteen minutes per museum reconstructs years.
3. **Seed from artists too** (the reverse direction): "you love Klimt — here is every major
   Klimt and where it hangs; which have you stood in front of?" Catches works whose museum
   you've forgotten.
4. **Embrace fuzzy memory as data.** `seenConfidence: sure | probably | unsure` is a
   first-class field, rendered honestly in the UI (an unsure work hangs slightly faded, or
   carries a pencil-mark chip). Memory is the dataset; pretending it's exact would be false.

Caveat to design around: museums rotate and loan works — the fact that a painting is *in*
a museum's collection doesn't prove it was *on the wall* the year of the visit. The deck
asks "did you see it", never asserts "you saw it". (Display-location volatility also
affects the "where it hangs now" feature — see §4.)

## 2. Data model (culture's overlay-by-id pattern — proven, keep it)

Hand-authored (the canon, edited directly):

| File | Contents |
|---|---|
| `museums.js` | `{ id, name, city, country, lat, lng, qid, visits: ["2018-05", "~2022"], note }` — visited museums; approximate dates are fine and marked as such |
| `artworks.js` | `{ id, title, artist, artistId, qid, year, medium, seenAt: museumId\|null, seenConfidence, favorite, floored, note, poster? }` — the canon: works seen + works loved |
| `pilgrimage.js` | the wishlist: works to see, each resolving to a holding museum → feeds the trip planner |

Generated overlays (machine-owned, keyed by `id`, regenerated never hand-edited —
exactly culture's contract):

| Overlay | Source | Carries |
|---|---|---|
| `art_images.js` | Wikidata P18 → Commons / museum APIs / IIIF | image URLs at grid + reader + zoom sizes |
| `art_data.js` | Wikidata SPARQL | movement, genre, materials, dimensions, current location (P276) + collection (P195), inception |
| `artist_data.js` | Wikidata | life dates, movement, notable works list, where their works hang (museum → count) |
| `similar.js` | Wikidata movement/teacher/student graph + shared-collection co-occurrence | "if this, then…" per artist and per work |
| `museum_data.js` | Wikidata + museum APIs | collection highlights (the recall-deck source), coordinates, official links |

Same overlay golden rule as Culture: generated files are never hand-edited; scripts are
resumable with committed caches so quota/progress survives machine moves. **Cache-busting
is automatic since 2026-07-18**: `index.html` ships refs unversioned; `stage-site.js`
content-hash stamps every local script/CSS ref at deploy. The manual `?v=` golden rule is
retired for Canvas (Culture still needs it — see Culture's CLAUDE.md).

## 3. Data sources — what's actually open (checked July 2026)

The good news: art is the **best-served open-data domain of the three apps** — far better
than music or film — because the core corpus is old enough to be public domain and the
museum world went open-access hard in 2017–2020.

| Source | Key? | What it gives Canvas |
|---|---|---|
| **Wikidata SPARQL** | none | THE backbone. Artworks with artist/collection/location/movement/image; museums with coordinates; artist relation graphs (teacher/student/movement). One query = "every notable work in the Uffizi with images, by fame". |
| **Wikimedia Commons** | none | High-res public-domain images for essentially every pre-1930 masterpiece. Direct URL patterns, no quota worth worrying about. |
| **The Met** | none | CC0 API, 470k+ objects, `isHighlight` flag (recall decks!), open images. |
| **Art Institute of Chicago** | none | Clean JSON API + **IIIF images** (deep zoom). |
| **Cleveland Museum of Art** | none | CC0 open access, similar shape. |
| **Rijksmuseum** | free key | Superb images + collection API (`toppieces` flag). |
| **Harvard Art Museums** | free key | Rich metadata incl. exhibition history. |
| **Europeana** | free key | Aggregator across European institutions — the fallback for museums with no API of their own (incl. Polish institutions via FBC). |
| **National Gallery DC** | none | Full open-data dump on GitHub (images + data). |
| **Louvre** | none (unofficial) | `collections.louvre.fr` serves stable per-work JSON; treat as scrape-lite with a cache. |
| **MoMA / Tate** | none | GitHub metadata dumps — **no images** (copyright), metadata only. |
| **IIIF + OpenSeadragon** | n/a | The presentation superpower: any IIIF-serving museum (AIC, Bodleian, many EU) gives free **deep-zoom** — stand-inches-from-the-brushwork mode. |
| WikiArt | unofficial | Grey area; skip — Wikidata+Commons covers the same ground legitimately. |

**The copyright wall, stated honestly:** public-domain art (roughly pre-1930 — old masters
through Impressionism/early modernism) gets glorious full-bleed images. In-copyright art
(Picasso, Dalí, Rothko, Bacon, most of the 20th century, Beksiński) gets **metadata-only**
from open sources: those works render as **text-forward cards** (title, story, where it
hangs, link out to the museum's own page) — a deliberate design element, not a bug; the
mockups' editorial/charcoal direction suits them. Never hotlink copyrighted images.

**Polish collections:** Wikidata coverage of MNW/MNK (Muzeum Narodowe) is decent
(Malczewski, Matejko, Wyspiański, Chełmoński are all well-represented with Commons
images); Europeana/FBC fills gaps. This matters because the personal canon will not be
Louvre-only.

## 4. Views (mapping the .dc mockup directions onto the data)

- **Collage** *(default home, per mockup 2a)* — favorites packed edge-to-edge, no chrome;
  the wall IS the navigation. Click → Reader.
- **Spectrum / Timeline / Movements** *(wall arrangement toggles, 2026-07-09)* — replaced the
  cosmetic Salon reskin (removed) with three meaningful re-hangs of the same works: Spectrum
  orders by dominant palette hue, Timeline groups into century bands, Movements groups into
  labelled art-movement sections. All client-side from CANVAS_PALETTE + AD movementQids + year.
- **Map / Observatory** *(mockup 2b + 1b)* — the painterly map: each museum a pin sized by
  works seen there, each work pinned to *where it found you*; trip timeline underneath.
  (Rotation's worldmap idiom, re-skinned warm.)
- **Artist pages** *(mockup 1c, charcoal editorial)* — the works you've seen vs their major
  works you haven't (completion, like culture's people dossiers), movement context,
  teacher/student lineage, "who's next" (similar artists you haven't explored).
- **Reader** (per artwork — culture's Reader idiom): the image large (deep-zoom where
  IIIF exists), the story of the work, technique/materials, movement, **where it hangs
  now** (best-effort: P276 with a "location drifts — verify before pilgrimage" note),
  personal note + seen-at + confidence.
- **Pilgrimage** — the wishlist inverted into a trip planner: "a trip to Vienna gets you
  7 works: KHM holds 4, Belvedere 2, Albertina 1." Grouped by city, the single most
  actionable view in the app.
- **Insights** (later, the Rotation muscle): movements over time · your century
  distribution · the palette of your taste (dominant colours across favorites — culture's
  color_sort_ideas machinery applies directly to paintings, where it's even more at home) ·
  geography of where your taste lives vs where you've been.
- **Fable reads** (later): the Rotation llm-about convention ports beautifully — a
  dual-tier "what you're looking at" (Info) / "how the painting works — composition, light,
  what to stand close to" (Interpretation) per artwork. Same Info/Interpretation toggle UI.

## 5. Architecture (hub contract)

- New top-level **`canvas/`** app per HUB.md: self-contained, own `index.html`, relative
  paths, own nested `.gitignore` for caches. Added to `apps.json` (deploy list + launcher
  card) when it first ships — no workflow edits needed.
- **Buildless React** like the siblings, with rotation's **CI precompile** pattern from day
  one (`"precompile": true` in apps.json — the stage-site machinery is already generic).
- Enrichment scripts in Python (culture's pattern): `fetch_wikidata.py`,
  `fetch_images.py`, `fetch_museum_highlights.py`, each cache-backed and resumable;
  a `build_all.py` orchestrator with auto `?v=` bump from the start (learn from culture's
  footgun). Wikidata/Commons/Met/AIC need **no keys** → most enrichment runs on ANY machine.
- Reuse, not rewrite: culture's Reader + overlay merge idiom · rotation's worldmap +
  StreamGraph (movements-over-time) · the generative-cover fallback for imageless works.
- OpenSeadragon vendored (self-host, per the Phase-0 lesson — no CDN SPOF).

## 6. Phases

| Phase | What | Needs |
|---|---|---|
| **0 · Memory seed** ✅ 2026-07-07 | DONE (sessions 1–2, ongoing): 23 museums, 14 works, memory-seed.md log. More trips to mine. | nothing |
| **1 · The wall** ✅ 2026-07-07 | SHIPPED (commit 278c223, live at fuad.au/canvas/): Collage+Salon wall, Reader, Museums view, fetch-art.js (name-resolving, cache-committed), hub pane + precompile. | no keys |
| **2 · Recall decks** | `fetch_museum_highlights.py` → per-museum decks → grow the canon museum by museum. The app becomes the tool that builds its own data. | no keys |
| **3 · Learning layer** | Artist pages, similar artists, movement context, where-it-hangs. | no keys |
| **4 · Map + Pilgrimage** | The painterly map, trips, wishlist → trip planner. | no keys |
| **5 · Deep polish** | IIIF deep zoom, palette insights, movements-over-time, Fable artwork reads, Salon mode refinements. | free keys (Rijks/Harvard/Europeana) at most |

Phase 2 is the special one: unlike rotation/culture, **the app itself is the data-entry
instrument** — the recall deck turns browsing into cataloguing. Every phase through 4 runs
without a single API key.

**Deck v2 (2026-07-07, Fuad: "one of the core functionalities… an amazing tool to discover
new art"):** verdicts are TWO independent axes — SEEN (didn't see / not sure / saw it; the
tap that advances) × FEELING (♡ like / ♥ love, optional toggle). Floored = saw it + ♥.
The key insight: **"didn't see it + ♥" is the discovery answer — it builds the Pilgrimage
list** while the seen answers build the canon. A 0–100 slider was considered and rejected:
it kills dealing rhythm and produces pseudo-precision; two axes × three levels captures
everything actionable. Old string verdicts migrate on load.

### Roadmap — QUALITY SLIDER (parked to consider, Fuad 2026-08-27)

Replace the Wall's discrete quality chips (500MP+/150MP+/50MP+/…) with an adjustable MP
slider for incremental filtering, keeping "tiled · IIIF" as a separate toggle beside it.
Considerations when picked up: the chips carry counts-by-bucket which a slider loses (maybe
a histogram behind the track); log scale (1→2000MP spans 3 orders); the chip row precedent
says controls stay compact. Not scheduled — Fuad: "worth putting into a roadmap to consider
instead" of building now.

### Roadmap — TIER-1 HOLDER EXPANSION (proposed 2026-08-27, Fuad: "put this on the roadmap")

The NGA adoption arc proved the pattern: pull a holder's open catalogue locally, match it
against canon artists, emit a candidates file, let the owner pick by artist block, ingest
with a guarded line-append. **668 works came in this way in one session.** NGA is still the
only Tier-1 holder mined at that scale — see `HIRES_SOURCING.md` "THE PROVIDER LANDSCAPE"
for the full ledger. Next, in value order:

1. **Getty** — measured open (IIIF 3 level2, `maxWidth 30000`). The French 19th century,
   incl. Monet. ⚠ `www.getty.edu/art/collection/search` is CLIENT-RENDERED and returns
   nothing programmatically (probed 2026-08-27) — the machine route is `data.getty.edu`
   (Linked Art), which is where the probe should point.
2. **Yale** — ⚙ LUX (`lux.collections.yale.edu/api/search/item`) confirmed live 2026-08-27:
   Linked Art JSON-LD, paginated via `next`; a free-text "Monet" query returned 830 items,
   but that is UNFILTERED (books and mentions included) — scope by `producedBy` for a real
   holdings count. ⚠ **YCBA is British art only — it will hold no Monet.** Its value is the
   Turner/Constable mass, which now matters because canon holds both.
3. **Rijksmuseum** — deeper than NGA on the Dutch names this session collected (Ruisdael,
   Hobbema, van der Neer, Hals); Rijksstudio serves stitched gigapixel on the star works.

Also open from the same ledger: **Cleveland, SMK Copenhagen, AIC** (all Tier 1, unmined).
⛔ Do NOT re-hunt Orsay (open IIIF, 850 px ceiling — a downgrade on all ~150 of our works).

## 7. Risks & mitigations

- **Memory is incomplete** → recognition decks + confidence field + the canon framing
  ("what moved you", not "everything you saw"). Missing works surface later organically —
  the deck can be re-dealt per museum any time.
- **Copyright for 20th-c+ works** → text-forward cards + link-outs, designed as a
  first-class card type from Phase 1 (not retrofitted).
- **"Where it hangs" drifts** (loans, rotation, storage) → always render as best-effort
  with a fetch date; Pilgrimage links to the museum's own collection page for verification.
- **Fame-ranking bias** (recall decks show the famous; you may have loved something
  obscure) → decks are seeded by fame but the artist-direction path (§1.3) and free-text
  add cover the tail.
- **Scope creep toward inventory** → the north star line: presentation of what you love.
  The deck's "no" answers are never stored as data; only yeses enter the canon.

> 2026-07-07 (later): **Phase 3 artist pages + Artists index SHIPPED** (charcoal header, canon works, majors-you-have-not-met via fame-ranked notable-works fetch, movement labels; Reader artist name links through). **Phase 4b Pilgrimage + wall filters/cap/sorts SHIPPED** the same day (chips x museum x 4 sorts, cap 48 + hang-more; pilgrimage.js hand file seeded with Sanok). Remaining: similar-artists graph, painterly Map + trip timeline (4a), Phase 5 polish (IIIF zoom, palette, Fable reads, Paris Musees depth).

> 2026-07-07 (later still): **Phase 4a painterly Map SHIPPED** (#/map — equirect land from rotation geometry, museum pins sized by canon contribution, trip strip by year from Timeline-matched dates). **Matte fix**: unsure-card dimming moved off the artwork onto the label. Cache-busting initially adopted Culture's manual ?v= convention; replaced 2026-07-18 with automatic content-hash stamping in stage-site.js.

> 2026-07-07: **Multi-venue works** (prints, casts, loans seen at several museums) — fold-deck.js now MERGES a duplicate qid instead of dropping it: appends the new museum to seenAt (array), upgrades confidence (unsure→sure on a firm sighting) and floored, marks multiVenue:true, prints a merge report. Reader shows "Where I saw it — an impression at each". Fixed retroactively: The Great Wave (NGV+Met) and Melencolia I (NGV+NGA-DC+Met). seenAt-as-array was already handled everywhere (wall/museums/map/pilgrimage).

> 2026-07-08: **wikidata_cache.json (54 MB, growing) removed from git tracking** (canvas/.gitignore) — it is rebuildable (keyless SPARQL, ~minutes) and the enriched OUTPUTS the site needs (art_data.js/museum_highlights.js/palette.js) are committed, so nothing is lost. Confirmed NOT in the deploy list (never shipped to visitors). Stays on disk locally so folds here remain fast; a fresh clone rebuilds it on first fetch-art run. Small caches (highlights 116KB, palette 16KB) stay committed. The 54MB already in git HISTORY is inert (repo pack ~60MB, delta-compressed) and stops growing now; a one-time history shrink (git-filter-repo/BFG + force-push) is an OPTION if clone size ever bites — deferred, needs Fuad since it rewrites shared main.

> 2026-07-09: **QoL pass (v6).** Map is now **zoom+pan** (wheel-to-cursor zoom, drag-pan, marker/
> label sizes held constant via a k=vb.w/880 scale, reset-view button). **Pilgrimage folded into
> the Map** — wish works pin to their holding city as ♥ markers (shared venue fans out by a
> golden-angle jitter so they separate on zoom), hover→cursor-following preview card, click→work;
> the grouped "to see" list + Places moved beneath the map; Pilgrimage nav/route removed
> (#/pilgrimage now redirects to the map). **Artists index → circular photo blobs** (cv-artgrid /
> cv-artblob, reusing AD.artists[id].image — 126/133 have photos; hsl-hash monogram fallback,
> ★-count badge). **Reader hero capped at 80vh** (object-fit contain, centered) so detail stays
> visible under tall works. **Cross-site footer nav** (part of fuad.au · Rotation · Canvas ·
> Culture) added to all three apps (`.site-switch`). Version-level write-up started at the repo
> root `CHANGELOG.md` (feature/architecture only; dataset provenance kept local). ?v=6.

> 2026-07-08: **Portrait page SHIPPED** (#/portrait) — Canvas answer to Rotation Stories, all client-side from loaded canon: a generated read paragraph (313 works / 22 museums / 9 countries / fav artist / dominant movement), the palette-of-taste spectrum (every works dominant colour, hue-sorted), movements-by-loved bars (Impressionism 94, Symbolism 34...), a centuries histogram (8th-c Faras to 1900s), and "Who your eye chose" (most-loved artists beyond the named affinity — Morisot/Claudel/Zorn thread). Wall tightened to 6-col earlier same day; ?v=5.

> 2026-07-18: **Full-project audit + polish pass.** PWA shipped: `manifest.webmanifest`,
> `sw.js` (tiered cache, epoch-stamped at deploy), icons — app is installable; full OG/Twitter
> meta. **Automatic cache-busting**: `index.html` ships refs unversioned; `stage-site.js`
> content-hash stamps every local script/CSS at deploy — manual `?v=` retired for Canvas.
> **Museum pages**: index rows span full window; on a museum page the header + museum-read
> module hold a 1200 px band, everything below is full-width. Info/Interpretation buttons have
> clearance from the interior photo. **Search**: `/` or Cmd/Ctrl-K summons the search bar;
> museum results navigate straight to `#/museum/<id>`. Reader hero keyboard-reachable; deck
> grades warn if storage writes fail (quota / private mode); deck cards have a broken-image
> fallback (card hides image element on `onError`, text label stays visible).

> 2026-07-11: **API collection list locked** (keys → fuad.au/.env, never commit).
> KEYS TO OBTAIN: Rijksmuseum (Rijksstudio account → advanced settings; high-res + toppieces) ·
> Harvard Art Museums (instant signup; exhibition history) · Europeana (pro.europeana.eu; Polish
> institutions via FBC — MNW/MNK gap-filler) · Smithsonian api.si.edu (CC0, 4.5M objects).
> KEYLESS TO WIRE: The Met (metmuseum.github.io — isHighlight + full-res primaryImage) · AIC
> (api.artic.edu — IIIF deep zoom source) · Cleveland (openaccess-api.clevelandart.org) ·
> NGA-DC (github open data dump) · Paris Musees (GraphQL, free key) · Getty + ULAN/AAT
> (data.getty.edu — artist authority IDs + accession numbers = the "find the exact work" fix) ·
> Louvre (collections.louvre.fr per-work .json, scrape-lite) · WGA (wga.hu catalogue) ·
> any IIIF institution (iiif.io/guides) once OpenSeadragon is vendored.
> Priorities: image quality → Met primaryImage / AIC IIIF full-size / Rijks high-res replace
> width-640 Commons thumbs; identification → ULAN + accession numbers over title search.

## Map audit (2026-12-16) — 1, 3–14 FIXED the same day; 2 left as it is by Fuad's word

Run with `tools/render-audit/map.js` at 1440px and 344px (real mouse, touch and keys; see the README
beside it). No page errors. What agrees with the data: the list's total (2,232 works not yet seen);
every country, city and venue row against what it opens to; Back from a work in the list returns to the
open rows at the same place; the wheel zooms toward the pointer and keeps up (longest frame 18 ms);
the hover card loads its picture; no sideways scroll; an idle map paints nothing. What it found:

| # | What | The evidence |
|---|---|---|
| 1 | clicking a city often opens an artwork instead | a real click on the middle of the ten biggest city bubbles opens the city for 2 of them (Tokyo, Stockholm); the other eight land on a work dot and leave for its page. On a phone it is 1 of 10. Work dots and neighbouring cities sit on the bubbles — London answers for 30% of its own disc, Paris 33%, Amsterdam 43%; on a phone Tokyo, Melbourne and Cologne for 0% — and the pointer's approach grows the dots |
| 2 | an opened city uses a tenth of the frame, and its names collide | Paris opened is 216×204px of a 1132×489px map (8%), Tokyo 288×192px (10%). Museum names print over each other and over the dots: 5 of Tokyo's 8, 2 of Paris's 8, and "Paris" itself is under two of them |
| 3 | an opened city has one way out and no address | Escape does nothing; a click on the empty map does nothing; only the ← button closes it. The hash stays "#/map", so a reload or a shared link cannot land on a city, and Back from a museum page returns to the whole world with nothing open |
| 4 | the dots change meaning when a city opens | on the world map red and orange dots are works "not yet met". In opened Paris the 149 dots are works already seen (the card reads "seen at Musée d'Orsay"); the legend does not change, and Paris's 180 works still to see are not in that view at all |
| 5 | the legend leaves out most of the dots | 331 light-green and 19 dark-green dots — the works held in cities not yet walked, 57% of the 612 dots — have no entry, nor do the 13 grey bubbles |
| 6 | thirteen grey cities show a hand and do nothing | walked cities with no work logged (Cambridge MA, Frankfurt, Montreal, Los Angeles, Padua, Stuttgart…): cursor "pointer", a click opens nothing |
| 7 | a tooltip counts museums the city does not open to | Paris "9 museums" opens to 8, Tokyo "12 museums" to 8 — museums with no work logged are counted and not drawn |
| 8 | the labels the pointer brings up cannot be read in Europe | pointer near Paris: 36 city names appear, 407 pairs of them printed over each other |
| 9 | the map takes the wheel and the swipe and gives nothing back | fully zoomed out, the wheel over the map neither zooms nor scrolls the page (the map is 54% of the first screen). On a phone a swipe up that starts on the map does not scroll the page; it pans the map |
| 10 | the map can be lost | nothing limits a drag: four long drags leave an empty frame. Zooming in over Paris and out again elsewhere ends on the view "-145 -144 880 380" rather than home ("60 40 880 380") — and the ↺ button has gone by then, because it shows only while the width is under 880 |
| 11 | two buttons say "Reset view" | ↺ and ⌂ sit side by side once the map is zoomed |
| 12 | on a phone the map is a strip | 320×138px; city bubbles 0.7–3.2px across, work dots 1.1px. Tapping a museum inside an opened city did not open it |
| 13 | Munich is on the map twice | "Altstadt-Lehel" (a district 0.9 km from Munich's other museums) has its own bubble and its own entry beside Munich in the 2017 row of the trip strip |
| 14 | keyboard | no city bubble (0 of 198) or work dot (0 of 612) takes focus; the list below reaches the works to see, nothing reaches an opened city |

What the fixes were (`map.js` tests each: 34 ok / 0 findings at 1440px, 28 ok / 0 at 344px). Item 2 —
the opened city's fan and its crowded names — stays: Fuad likes how the museums fan out in the city's
own context (2026-12-16), so the audit reports its measurements as information only.

| # | Fix |
|---|---|
| 1 | one function decides what a click or a tap means (`actAt`), from the circles as drawn. Zoomed out (under about 2.5×, while the dots are still at reduced size) the city owns its cluster: a click in a bubble, on one of its work dots, or just outside it opens the city. Zoomed in, a dot is its work and a bubble its city. In an opened city a museum's disc or name, or a work, is the pick. Reach is 6px for a mouse, 22px for a finger. Marks carry their target as `data-act`, not a handler: 10 of the 10 biggest cities open on a click and on a tap (it was 2 and 1) |
| 3 | an opened city is in the route — `#/map/Paris`, `#/map/far:Dijon|fr` — and the route is what opens and closes it. Escape, a click on open map, the ← button and Back all close it; a reload or a shared link lands on it; Back from a museum page returns to it |
| 4 | an opened walked city has two faces and a switch between them over the map: "seen here · 149" (the default — the works loved or liked there, by museum) and "still to see · 180" (the works that live there and are not yet met, by venue: a walked museum keeps its page, a venue not yet walked is green; the strongest 48 per venue, the rest in the list below). The face is the route's third segment (`#/map/Paris/2`), so a reload and Back keep it. The legend is of what is on the map now — the world, either face, or a city not yet walked |
| 5 | the legend gains the grey bubble ("walked, no work logged") and the green pair ("loved · liked, where you have not walked"). The colours stay: green for the layer not yet walked is the 2026-08-22 ruling |
| 6 | every walked city opens, including the thirteen with no work logged; one of those with something waiting there opens on its "still to see" face |
| 7 | an opened city draws every museum walked — Paris 9, Tokyo 12, as their tooltips count — the ones with no work logged as hollow nodes that still link to their page |
| 8 | names the lens brings up are placed nearest-the-pointer first and a name that would land on one already placed is hidden — near Paris, 3 names instead of 36 on top of each other |
| 9 | the wheel is the page's when the map is fully zoomed out and the wheel turns down. On a phone a finger that lands on the map at its resting view scrolls the page (`touch-action: pan-y` there, and no pan); once zoomed, one finger pans |
| 10 | every gesture's next view passes through `fitVb`: the world covers at least half the frame, full width is home, and zooming out leans toward home from 560 units wide |
| 11 | one button each: ← while a city is open, ⌂ whenever the view is not the whole world, + and − |
| 12 | a phone gets its own frame — the whole height of the world, 320×192px instead of a 138px strip — dots 2.4× (was 1.7×), region chips under the map (World · Europe · North America · Japan · Australia) and the zoom buttons bottom-left, off Japan. A tap on a museum in an opened city opens it |
| 13 | Kunstsalon Franke-Schenk's city is Munich in `museums.js`; the audit keeps the check (two "cities" whose museums are under 3 km apart) |
| 14 | each city in the trip strip that can be opened is a button: Enter opens it on the map, Escape closes it. Bubbles and dots stay out of the tab order on purpose |

Two follow-ups from Fuad the same day, both in the audit now: **the switch never moves the map** —
both faces are built when a city opens and the frame is set once, for whichever reaches further, so
flicking between them (or flicking after a zoom made by hand) leaves the view where it is; and **the
size laws glide** — dots and bubbles going from half to full size, the halo's reach and the labels
used to snap to their new values each time a zoom burst committed (a city bubble changed by 31% and
then 52% in single frames); they now read an eased copy of the zoom (`kz`, 260 ms) and the largest
single-frame change is 8%.

A third, the next day: **nothing moves when a zoom locks in.** While the wheel or a pinch is live the
map is only scaled (one transform on the layer); the real view is committed when the gesture rests.
Marks that keep their size on screen were counter-scaled about their own centres, which is not where
a fanned dot's position comes from: its place is the city centre plus a lead that is itself a
constant number of pixels. So during the preview a halo dot sat 2–5% off its true place and a label
up to 1.6× its offset, and each commit snapped them back — the "jump". Now every constant-size thing
is counter-scaled about the point it hangs from (`kAbout`: the city centre for a fanned dot's lead
and for labels, the leader's elbow for its second leg), so the preview and the commit draw the same
picture: 0.0px on dots, at most 0.6px on a label (the audit's "nothing moves when a zoom locks in").

Worth knowing, not defects: the exhibitions list is 38% of the page (47% on a phone) and sits between
the map and the to-see list; the cities in the trip strip are not links; a city not yet walked opens
too, to venues that have no page to click through to.

## Portrait audit (2026-12-16) — rows 1–6, 8, 11, 12 FIXED the same day; 7, 9, 10, 13 open

Run with `tools/render-audit/portrait.js` at 1440px and 344px (written by an Opus subagent to the same
contract; re-run and confirmed: 28 ok / 13 findings on desktop, 25 ok / 18 on a phone). No page errors.
What agrees with the data: every count in the opening read; the top movement; the palette's count and
colour families; the eight movement bars; the century hover titles; both artist rankings; the 24 motifs
and their scores; every click-through, and Back returning to the same scroll; an idle page paints nothing.

| # | What | The evidence |
|---|---|---|
| 1 | every century label reads a hundred years late | the label is the century's END: "1800s" holds 1703–1800, "1900s" holds 1801–1900 — the column whose own hover title says "19th century" is labelled "1900s" (12 of 18 labels miss their own works) |
| 2 | on a phone the century row is squeezed, not scrolled | columns are 10.6px wide and 17 pairs of labels overlap; the 2026-08-22 ruling was a row that scrolls (a later `flex: 1` rule overrides the phone rule) |
| 3 | Portrait and the Map count the chase's cities differently | Portrait: "2232 waiting in 229 cities"; the Map: "across 213 cities" — 20 of Portrait's names are districts the Map folds into their city (El Raval, City of Edinburgh, Glasgow City) |
| 4 | "the artist you return to most" is ranked by love points, not returns | Monet leads on points (floored 3, marked 1: 136) and is fourth by works met (Hokusai 194, Turner 116, Hiroshige 101) |
| 5 | the motifs are mostly from works not yet seen | 1,495 of the 1,950 marked works feeding "the things depicted in the works you love" (77%) are still to see, and give 45% of the points; 915 of the 1,950 have no motif source at all |
| 6 | "the palette of your taste" is mostly the chase | 2,126 of its 3,379 stripes (63%) are works still to see; its note says "every work" |
| 7 | the green movement bars cannot be compared and are not explained | drawn on the loved scale (French Realism 79% of the track for "+123") with no legend; their comment calls them "invisible in loved-met" but French Realism has 9 loved works met, Baroque 5, Rococo 6 |
| 8 | six of the eight artists "waiting to be met" have been met | Courbet 7 works met, Sisley 5, Manet 5… |
| 9 | keyboard | 0 of 36 clickable things take focus; a Tab walk makes no stop inside Portrait |
| 10 | numbers live only in hover titles | 53 elements; the histogram has no scale; on a phone a tap on a century column shows nothing |
| 11 | the three BCE columns have blank titles | "-800s" reads " century — 0 met, 1 to see" |
| 12 | greys sort first, the code says last | 35 pure greys open the spectrum (hue −1 in an ascending sort) |
| 13 | phone tap targets | eleven bars 16px tall; the three links in the opening paragraph 17px |

What the fixes were (an Opus subagent's work, re-run and confirmed: `portrait.js` 37 ok / 5 findings at
1440px, 38 ok / 7 at 344px — all of them the open rows; `map.js` still 0 findings):

- **A column is labelled by the years it holds** (1): 1801–1900 reads "1800s"; BCE columns say BCE and
  have proper titles (11).
- **On a phone the century row scrolls again** (2): 30px columns, the page does not scroll sideways, and
  the row opens on the recent centuries (the faded edge is on the left, where the hidden ones are).
- **Portrait and the Map count the chase's cities from one function** (3): the Map's city resolution was
  lifted to module level (`mapVisitedCities`, `wishPlace`, `CITY_ALIAS`, `MAP_FOLD_R`) and both call it —
  213 on both, by construction.
- **The favourite-artist sentence says what its ranking is** (4): "The artist whose works have moved you
  most is …".
- **Met and still-chasing are kept apart** (5, 6): the palette is two strips (met on top, "still chasing"
  beneath, each count in the note; greys sort last — 12); the motifs are the top 24 among works met, with
  a smaller green row of the chase's top 12.
- **"Calling from afar" holds only artists with no work met** (8); an artist already met who has more to
  see says so on his chip in "Who your eye chose".

Worth knowing, not defects: 4% of works have no year, 12% of loved works no movement, 9% no palette; "by
far" is printed whatever the margin (it holds today at 2.3×); a movement bar counts loved works met (155)
while the wall it opens shows the whole movement (633).

### Five more modules (2026-12-16, picked by Fuad from a list of nine)

All five are computed in `portraitMore` from the works Portrait already holds, biography only (works
met) unless a line says otherwise, and each states the count it rests on.

- **The palette, by century** — chips over the two strips (All · each century with 8 or more works met
  that have a colour · ▶ play). The strips are a fixed row of slots (480, 200 on a phone); a century's
  hue-sorted colours are spread over the same slots and every slot eases to its new colour, so the
  strip slides instead of cutting. ▶ walks the centuries in order, 1.6 s a step, and stops on the
  last. The note under the strips follows the selection (counts and the three leading colour
  families). Reduced motion: no easing.
- **What converts** — loved ÷ met for museums and movements (15 or more met) and artists (8 or more),
  the six highest of each, and under movements and artists the four lowest among those met 20 times
  or more ("often met, seldom loved"). Every row prints "N of M". A hit-rate module was cut once
  (2026-08-22, "Where love struck hardest"); this one came back by his pick, with the floor and the
  printed counts that one lacked.
- **How old they were** — the artist's age when each loved work was made (median, youngest, oldest,
  a histogram in five-year bins with everything met behind and what moved you in front), from the
  works that carry both a year and a birth year.
- **Lifelines** — the 14 artists whose works have moved you most, birth to death on one line of years, a mark
  for every loved work at the year it was made. 1550–1750, where none of them lived, is cut out and
  marked //. On a phone the chart scrolls sideways inside its own box.
- **The weather of your taste** — the seasons, hours, weather and water the tours name (`art_hunt.js`):
  share of what was seen against share of what is loved, per condition, for conditions in 1 in 25 of
  the works or more. Two spellings of one condition count once (sunlit/sunlight, moonlit/moonlight).
  The lead only claims a pull of 3 points or more — today that is summer alone, 23% of what was seen
  and 26% of what is loved; most works with a tour are loved ones, so the two shares stay close.

## Search audit (2026-12-16) — 1–16 FIXED the same day

Run with `tools/render-audit/search.js` at 1440px and 344px (16 findings at each; no page errors). The bar
is typed into with real input; what Subjects SHOULD return is recounted in the page from the same data.
What works: free descriptions in Subjects ("quiet snow at dusk" leads with Fjæstad's Winter Moonlight and
Monet's Magpie; "loneliness" with Hopper's House by the Railroad); accents in Names (cezanne = cézanne);
arrows and Enter; "/" from anywhere.

| # | What | The evidence |
|---|---|---|
| 1 | Subjects cannot reach half the collection | of 3,715 works 806 have prose the meaning tier reads and 1,629 have Wikidata subjects; 1,892 (51%) have neither, and Subjects never looks at a title — "fuji" lists 11 works in a collection with 194 Hokusais |
| 2 | a work labelled with the thing is often not in its list | over 20 plain nouns, 640 of the 1,353 works Wikidata labels are listed (47%): 360 are dropped because they ALSO have prose and the meaning tier ranked them out of its 40 (a labelled "tree" with a tour text is hidden; one without is shown), 353 fall past the cap — portrait 70 of 385, tree 53 of 232, child 39 of 68 |
| 3 | the labelled works are not put first | 41% of the first ten rows carry the label (still life 0 of 10, cloud 1, tree 2) |
| 4 | a word in the title does not count | 522 of 647 works whose title holds the noun are not listed under it ("Snow at Argenteuil" is not under snow; 30 of 31 moon titles are missing) |
| 5 | singular and plural are different questions | dog 37 rows, dogs 16; ship 80, ships 40; angel and angels share 5 of their first ten |
| 6 | nonsense gets a full list | "xyzzy plugh" → 40 works, "pizza" → 8 (Le Déjeuner sur l'herbe first); the floor is 0.18 where a real match tops out near 0.64 |
| 7 | short nouns match by sound | "cat" ranks three Monet water-lily pictures third to fifth, none with a cat on record |
| 8 | a meaning-tier row never says why it is there | 0 of the first 40 rows for "sea" carry a reason; the 40 Wikidata rows after them all do |
| 9 | the empty message is out of date | "Subjects come from Wikidata… not times of day, weather or mood" — the meaning tier answers all three ("morning" returns 41) |
| 10 | Names: letters that are not accents are not folded | "szal", "chelmonski", "fjaestad" → 0 rows; 78 works have ł ø æ ß or œ in a title or artist (Szał uniesień among them) |
| 11 | Names: two words cannot come from two fields | "van gogh starry" and "monet water lilies" → 0 rows |
| 12 | Names: a city does not find its museums | "tokyo" offers 2 of Tokyo's 12 museums; a museum appears only when one of its works is among the first 20 matches and its name holds the query; 38 of 101 museums have no work and can never appear |
| 13 | Names: a long list does not say how long | "monet" matches 195 works, shows 12, with no count and no way to the rest |
| 14 | Names: twins look identical | 70 works share a title and artist with another (Nymphéas ×5); rows show no year or museum |
| 15 | after a pick the bar goes quiet | it keeps focus but its list stays shut: typing a new query shows nothing until the bar is clicked away from and back |
| 16 | Back from a work loses the search | the query is cleared on every pick |

Worth knowing: the first focus on the bar fetches 8.7 MB (by the 2026-08-26 ruling: only on focus).

What the fixes were (`search.js` tests each: 18 ok / 0 findings at 1440px, 19 ok / 0 at 344px). The rule
behind the Subjects ones is Fuad's of the same day — "the best and most accurate stuff ends up being in our
tours … the labelled works tend to be labelled a bit meh on Wikidata" — so the tours lead and Wikidata is
the last witness, never the first:

- **Subjects weighs four witnesses** (`cvSubjectSearch`): the tour's meaning (cosine against the work's own
  prose), the tour's terms (`art_hunt.js`: motif, setting, weather, water, time, season, figures), the
  title (every query word is a word of the title), and Wikidata's labels. Score = cosine + 0.15 for a tour
  term + 0.15 for the title + 0.05 for Wikidata; a work the meaning tier did not bring is placed by its
  best witness (tour term 0.42, title 0.45, Wikidata alone 0.33 — or 0.20, last, when the work HAS a tour
  that does not connect it to the word). Nothing labelled is dropped any more (1–4): all 1,355 labelled
  works for twenty nouns are listed, 93% of first-ten rows rest on a tour term or the title, and the half
  of the collection with neither tour nor label is reachable by its title ("fuji" 11 → 20).
- **Words are compared in the singular** (`srchStem`), and a single word is embedded in the singular, so
  dog and dogs are one list (5).
- **A meaning-only match must be close**: within 0.10 of the best for one word, 0.20 for a phrase, and never
  when the best is under 0.36 — nonsense tops out near 0.32, so it now gets the empty message (6); "cat"
  leads with six works that show a cat, each saying why (7).
- **Every row says why it is there** — "in its tour: snow", "in the title", "Wikidata: marine", "close in
  meaning" — and the empty message describes the search as it is (8, 9).
- **`fold` maps the letters that are not accents** (ł ø æ œ ß đ ð þ): szal, chelmonski and fjaestad find
  their works, on the Wall's filter too (10).
- **Names matches by the start of a word, in any field** (`cvNameSearch`): "van gogh starry" and "monet
  water lilies" work; works are ordered by how the title answers (the whole title, its opening, all words
  in it, title and artist between them, artist, museum). When nothing starts with the query the old
  substring match still answers (11).
- **Museums and artists are lists of their own**: every museum is searchable by name or city, with or
  without a work ("tokyo" → its museums) (12).
- **The list says how long it is** — "195 works · 1 artist · 1 museum · the first 14" — and "show all"
  gives the rest (13). A work row carries its year, and rows that would still read alike say where the
  work was seen (14).
- **The bar keeps its question**: typing always opens the list, a pick or a click outside closes it
  without wiping the query, and Back from a result reopens the list it was picked from (15, 16). Escape
  and ✕ clear.

### More like this, and the vectors behind the meaning tier (2026-12-16)

- **"≈ More like this"** — first in the links row of a work's page (any work with a tour or a read).
  Each work has one vector: the mean of its passages, with what all tours share taken out. Two works
  are alike when those point the same way, that is, when their tours use the same words about the
  same things. Nothing is encoded in the browser, so the press fetches 0.35 MB (`hunt_near.bin` +
  `hunt_near_ids.json`), not the search's 10 MB.
- **The list is as long as the likeness** (Fuad: "the results seem quite wide"). Ten were shown every
  time, and against an outside witness (Wikidata's subjects) ranks 1–4 were about twice as related as
  ranks 5–10. Uncentred, a work's best match scored 0.87 and its tenth 0.84, so there was nothing to
  cut by; centred they read 0.55 and 0.43. The list now holds the works within 0.07 of the best
  match, 3 at least and 8 at most (5 on average; 520 works show three, 301 show eight). Mixing in the
  tours' mined terms was measured too and did not beat this at the same length — and the terms are
  too loose to print as the reason (an interior with a bather shared "bridge" and "field").
- **The vectors had gone stale.** `hunt_works.bin` and `art_hunt.js` were last built on 2026-08-26:
  807 works had vectors and 631 had tour terms while the tours grew to 984 and were corrected along
  the way (the old text still said three oranges where the tour now says four). 414 tours were
  invisible to the meaning tier. Both are rebuilt: 1,220 works, 13,035 passages; tour terms for 1,117.
- **`build-hunt-vectors.js`** replaces the python builder: same passages (each tour section, each
  stop as "Title. body", each paragraph of the read), encoded with the `hunt-encoder.js` the browser
  uses for queries, plus one mean row per work. It leaves out the tour's `beside`, which describes
  another work. The ids file carries a signature of every passage; `--check` says whether the files
  still match the prose, and `search.js` fails when they do not.
- **Duty after any tours or reads apply:** `node build-hunt.js` and `node build-hunt-vectors.js`.

## Wall, work page, museums, deck and artists audits (2026-12-17) — ALL FIXED the same day (see the end of this section)

Three more rendered audits (`wall.js`, `reader.js`, `places.js`), each run at 1440 and 344 px and
re-run after the auditors: Wall 6 / 8 findings, work page 18 / 24, museums-deck-artists 28 / 25 (raw
lines; several share a cause). No page errors on any. Numbered here as they were put to Fuad.

**Work page, study, zoom**
1. ✕, Escape and a click outside drop you on the Wall instead of the page the work was opened from
   (a museum, an artist, a filtered wall — whose filter is lost); browser Back then reopens the work;
   two works deep, ✕ goes to the Wall, not the first work. Only browser Back is right. Cards are plain
   links that never set `cvDidNavigate`, so `close()` takes its `#/` branch.
2. Works never seen say "seen — unsure" beside "pilgrimage — not yet seen": `ConfChip` falls back to
   it when `seenConfidence` is empty (1,749 of 1,844 wish works).
3. The Interpretation tab opens an empty box for the 241 reads that have none.
4. A second work opened from inside the first keeps the first one's scroll (opens 367px down).
5. Keyboard focus never enters the reader; Tab walks the cards behind it.
6. When deep-zoom tiles fail, the viewer's raw error prints over the app's own message.
7. Raw asterisks show in 5 texts (Strindberg Underlandet ×2, Sergel ×2, a Tiepolo read).
8. Paragraph breaks are run together in 8 texts (Hassam's New York Window stops, Draper's Icarus).
9. Phone, fallback zoom (only when the deep-zoom script fails): a pinch zooms the whole page and can
   leave no way out; the hint is the desktop's.
10. Phone tap targets: the links row is 14px tall; in the study "⌖ look" 22px, the checkbox 13px.
11. Phone: the page under the study is 346px wide on a 344px screen.

**The Wall**
1. "The Wall" in the nav, pressed on a filtered wall, sets the URL to `#/` but leaves the filters on;
   reloading that URL shows something else.
2. With ⤢ tour on, the other chips and the year readout do not follow (3,715 for 984; Impressionism
   633 for 244). Every other filter combination recounts correctly.
3. Phone: Map and part of Artists are past the right edge of the nav (369px in a 312px rail, no cue).
4. Phone tap targets: filter chips 23px, footer links 15px, the colour well 15×15.
5. The "quality" tooltip names buckets that no longer exist.

**Museums and museum pages**
1. Desktop: a museum's wall re-deals itself as each 30 works mount — the work under your eyes jumps
   870 to 2,500px and clicks miss. (The Wall and artist pages use `StableWall`; museum pages do not.)
2. 84 works are listed twice on 18 museum pages, under the encounters and under reasons to return.
3. "N met" on museum cards and pages, and "met at N museums" on 169 artist pages, count works the
   rest of the app treats as not seen (unsure or wish): 452 works on 32 museums. A question for Fuad
   as much as a defect — the data file calls fuzzy memory first-class.
4. 152 highlight tiles show a Wikidata placeholder address as the artist, spilling out of the tile
   (about 32 pages); 29 highlights are titled with a bare Q-number.
5. A museum or artist page opens at the scroll position of the index you came from.
6. Four pages print a country code for the country (NO, ES, RU).

**Deck**
1. A deck opened from its address or reloaded ignores the number keys until something is clicked, and
   forgets its place (answers stored, reopens on card 1).
2. Digits typed into the search bar on a deck page answer the cards.

**Artist pages**
1. Desktop: "show 32 more" moves as pictures arrive and a click can miss it.
2. Picasso's "majors you haven't met" holds Monet's The Magpie (a wrong entry in `art_data.js`).
3. Raw identifiers on screen: a Sorolla tile titled "Q125316065", and cataloguing notes ("Artist
   Wikidata Q… IMAGE WITHHELD") on cards without an image.
4. Kin-chip descriptions are cut at 40 characters with no ellipsis.
5. Phone: two long German titles run out of their tiles.
6. Phone tap targets: "+ deck" 56×22, the Wikidata link 14px.
7. A heading takes the first work's spelling of the name, not the commonest (31 artists have several).

Worth knowing, not defects: works with no image (218) open with no hero and no word why; a bad work
id leaves its address over the Wall with no message; Back with the deep zoom open closes the reader
too; an unknown style in a wall address opens the full wall silently; today's hang is not in the URL;
exhibitions are never named on a museum page; reload returns every page to its top; no page links to
a museum's deck (hidden "for now", Fuad 2026-08-22).

### What was done (2026-12-17, Fuad: "worth fixing all")

Every numbered item above is fixed and has an audit line that proves it at 1440 and 344 px. After the fixes: Wall 0 / 0 findings,
work page 1 / 1 (a slow external image), museums-deck-artists 2 / 0 (pictures throttled by the image proxy under the audit's own
load), Map 0 / 0, search 0 / 0, Portrait the four rows Fuad has not picked. What a later reader needs to know:

- **"Met" has one meaning everywhere** (Fuad: "met, probably is an artwork I've seen in person at a museum"): `!isUnseen(w)`, as
  Portrait and the Map already counted. Museum cards, museum pages, country tallies and an artist's "met at …" follow it
  (`seenHere` / `metHere` / `metVenueIds`). An unsure sighting has its own group on the museum page ("Unsure — may have met here"),
  a wish-list work appears once, under the reasons to return. 452 works on 32 museums left the met counts (the Met 98 → 48).
- **Closing a work goes back** (`cvCloseOverlay`): every history entry the app makes is numbered in `history.state.cvIdx`, so ✕,
  Escape and a click outside can tell whether the page beneath belongs to this session (then `history.back()`), or the work was
  opened cold from its own address (then the Wall REPLACES the entry). Anything that calls `replaceState` must carry
  `history.state` over.
- **Where a page opens** (`usePageScroll`): a new main page opens at its top; Back and Forward return where you were; opening or
  closing a work never moves the page beneath. Keyed on the page beneath the reader, not the raw route.
- **The wall and its address agree** (`syncFromHash`): any navigation onto a wall address re-reads the whole wall from it; "The
  Wall" and the brand link mean the plain wall. Every count follows every filter, the tour chip included.
- **Museum walls deal each work once** (`MusWall` / `MusLanes`, the Wall's `StableWall` rule), so nothing on screen moves when more
  works arrive. The remaining shifts came from pictures with no recorded size: `fetch-imgsize.js` now measures every host (Commons
  by API, IIIF by `info.json`, the rest by reading the image header in a 64 KB range request) — 1,550 unsized tiles became 66 (46 at
  two hosts that refuse, 20 whose image is gone at the source).
- **Prose is rendered, not edited** (`cvProse`): a `*word*` pair shows as emphasis and a blank line as a paragraph break, in tours,
  reads and the deep zoom's notes. The texts themselves were not touched.
- **Raw identifiers never reach the page**: a Wikidata placeholder address is not an artist and a bare Q-number is not a title
  (`hlArtist`, `hlTitle`); a card with no picture says why in plain words (`noImageWhy`, one rule for the wall card and the work
  page) and never prints the cataloguing note.
- **The reader is a dialog**: focus moves in on open, Tab stays inside, focus returns to the card on close. A second work opens
  at its top. A work never seen carries no "seen" chip. The Interpretation tab shows only when there is one.
- **Deck**: a deck opened from its address takes the number keys and reopens where it was left; keys do nothing while typing in a
  field; an out-of-range part corrects its address.
- **Artist pages**: the heading and the index row use the spelling most of the artist's works carry (`artistNameOf`); "majors you
  haven't met" drops anything in the canon under another artist; "show 32 more" holds still under the pointer.
- **Phone**: all five nav links fit at 344px; tap targets are 24px or more on the wall, the work page, the study and artist pages;
  the page no longer scrolls sideways (the footer's site switch was 0.5px too wide); the fallback zoom pinches the image, not the page.

