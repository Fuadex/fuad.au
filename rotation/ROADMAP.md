> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Rotation — Audit & Roadmap

> Companion to **ARCHITECTURE.md** (read that first — it defines what already exists).
> This file = ⓪ status snapshot, ① audit findings, ② evaluated API/data-source catalogue,
> ③ the modular build plan. When a module ships: mark it, move its feature description into
> ARCHITECTURE.md §8. Absorbed and replaced the old IDEAS.md on 2026-07-03.

---

## ⓪ Status snapshot — 2026-12-16 (the Stories overhaul)

**Shipped over two days** (detail: ARCHITECTURE §8 Stories, §6 "Cross-reference payloads"):

- **Accuracy pass** — six sections whose sentence outran their numbers now test the claim (seasons
  must recur, night owls need eight nights, reformed bands "stopped", stand-ins leave lineups,
  doubled days cannot hold records).
- **Cross-references** — one block at the end of the build weaves reads, gigs, tours and Culture
  into rows that already ship; *The scores you lived in*; the artist page's *On screen* card;
  Culture's Reader links back with soundtrack plays.
- **Rendered audit** — `tools/render-audit/`; chart family repaired (fitted scales, aligned axes),
  clipped rows 85 → 1 on desktop, phone overflow gone.
- **Info-vis pass** — When the taste turned, Chapters, Heaviest days, Origins, A year in review and
  the Lyrical diet artist rows redrawn; tile grids fold on phones.
- **The reads as data** — Themes through the years, What travels together (stackable), How the
  songs are built; On this day carries the date's song and its reading. The feed is 45 sections.

**In progress — Time page lenses (started 2026-12-16; detail: ARCHITECTURE "Calendar").** A bar
above the heatmap chooses what a day's colour means; the default (plays) is unchanged. Built in
chunks, each one shown to Fuad before the next:

| chunk | state |
|---|---|
| 1 · Genre / subgenre | **shipped** — family hue per day, isolate a family, unfold subgenres, year-mix column, popup strip + filtered lists |
| 2 · Themes | **shipped** — the reads' twenty-eight core themes; lead theme per day, isolate one (drawn by share of the day's read plays), year-mix column, popup strip + lists that follow the theme. Coverage is printed in the legend |
| open on themes | the all-themes view leads with whichever theme has the most plays, which favours the big ones (anger, artifice); colouring by the theme most ABOVE its usual share would be more telling and harder to explain. Unruled |
| 3 · Gigs and Culture overlays | **shipped** — toggles on the lens bar; a ring per show night, a dot per Culture day (kinds switchable), over any lens; hover line and popup list what was seen. Backlog-logging days (7+ entries) are left unmarked |
| 3b · what the overlays found | **shipped** — each Culture entry's soundtrack in the library (plays, month before / after, days to the first play), what played on the day and the two after, each show's month before / after; one sentence per overlay; an accent dot and a filter for played soundtracks |
| year box | **shipped** — hover a year's mix column for the breakdown: lead, biggest riser and faller, share and change per block |
| day tip | **shipped** — a mouse hover opens a card beside the day itself (date, plays, lead artist, lens and overlay lines), so the lower years no longer read off screen |
| open on overlays | a show or entry stored without a day is not marked or listed; only 33 entries have a soundtrack played three times or more, so most dots say what played after and nothing about a score |
| 4 · Artist, New, Sound, Age | **shipped** — four one-number lenses on one shared shape (`S`): where an artist lives; new versus familiar; energy / mood / danceable / acoustic against your usual; how old the music was when played. Each states a finding; the year column is a bar and its box twelve months |
| offered, not picked | when-in-the-day lens (hourly data is already on the page); a finding sentence for Genre and Themes; compare two periods side by side; the reverse link in Culture (what was playing when a film was watched) |
| open on the new lenses | Artist covers the 404 artists with 100+ plays and knows only whether a day had them, not how many plays; albums and songs cannot be looked up; New counts an artist as new for 90 days from their first SCROBBLE, so music known before 2010 reads as new the first time it was scrobbled |
| scrubber follows the lens | **shipped** — it had been set aside as too heavy; Fuad asked whether it was feasible after all, and it is: the strip reuses the grid's fills, so a switch repaints both in ~110–130 ms and hover is untouched |
| dropped | a year play button (heavy for what it shows) |

**Explore audit (2026-12-16) — FIXED except 9 (left as it is, by Fuad's word).** Run with
`tools/render-audit/survey.js explore` and `explore.js` at 1440px and 344px. The page loads clean (no
errors, failed requests, broken images or overflow) and the year, vocals, family, subgenre, register,
sort and era filters all agree with the data row by row. What it found:

| # | finding | evidence |
|---|---|---|
| 1 ✅ | the mood filter does not filter the Artists list | `#explore/m=dark-calm`: the chip reads "mood dark · calm", the list is identical to the unfiltered one (16 of 16 outside the quadrant; 389 artists are in it). `exploreRank`'s artists path never tests `moodZone`; albums and tracks do |
| 2 ✅ | both mood charts say "tap a quadrant to filter" and nothing happens | the quadrant click was switched off 2026-07-14; the captions stayed. The filter is now reachable only through a link |
| 3 ✅ | the sort note says "artists with ≥15 plays"; the floor is 3 | energy sort's top five have 103 / 11 / 8 / 7 / 4 plays |
| 4 ✅ | the family cards count plays several times over | the sixteen cards sum to 1,269,000 against 310,899 plays in the pool. "Metalcore/Nu 245k" is the sum of its subgenre rows; artists in the family played 77,764 (63,251 as their main family — the Time page says 68k) |
| 5 ✅ | nine subgenres are listed twice under two spellings | indie pop / indie-pop · garage rock / garage-rock · 8-bit / 8bit · instrumental hip-hop / hip hop · dance punk / dance-punk · blues rock / blues-rock · rock n roll / rock'n'roll · folk rock / folk-rock · neoclassical / neo-classical. Hyphenation is also mixed (thrash-metal beside groove metal) |
| 6 ✅ | the URL forgets four things the page filters or orders by | vocals, the sort, artists picked from search, a chart selection — a refresh or a shared link drops them |
| 7 ✅ | nothing says how big the slice is | sixteen rows and "load more", no count of what matched |
| 8 ✅ | a chart selection filters the list invisibly | click a dot: the list drops to that artist, no active chip appears and "clear all" is not offered; the note reads "1 artists" |
| 9 — left by Fuad's word ("the subgenre thing we can leave for now") | a family plus one of its own subgenres does nothing | the two selections union, so the subgenre is already included: two chips, same list |
| 10 ✅ | the era bar | six of its ten blocks (1920s–1980s) are 3–5px slivers with no label; an era alone prints no note about the 20% rule; filtered rows still show all-time plays (11 of the 16 artists under "2010s" have under half their plays there); "1 plays" |
| 11 ✅ | one word, two meanings; one thing, two words | "popularity" is last.fm listeners on the chart axis (130,236) and Spotify 0–100 in Sort; valence / mood, danceability / dance, debut year / vintage name the same things in the chart and the sort row |
| 12 ✅ | theme chips show no counts | the size is a hover title only, and it counts tracks in the whole library, not in the current slice |
| 13 ✅ (handle, row height) | phone | the "drag to expand" handle is shown but listens to mouse events only; the chart is 266×149px for 3,646 dots; 280 tap targets are under 24px tall |
| 14 ✅ | weight | opening Explore pulls about 5.2 MB compressed (media-index 2.95, track-audio 1.5, filter-index 0.77) on top of the app's 2.2 MB |
| 15 ✅ | keyboard | result rows, family heads, subgenre rows and era blocks are click-only `div`s — not focusable |
| 16 ✅ | small | the mood chart's "bright" axis label is cut to "brigh"; the texture map's bubble labels pile up unreadably in its densest corner; `ARCHITECTURE.md` still says ~6,000 artists and 8/16/24/32 count buttons (6,864; 16/32/64) |
| 19 | canvas layer, untested or left | not tried on a real phone or with real touch input (headless Chrome only); a change of device pixel ratio resizes the backing store on the next draw, not at once; in a trace, one ~70–100 ms task can land in whichever gesture is running ~10 s after load (a V8 major GC of the page-load heap, not the chart) |

How 1–5 were fixed, and what they turned up:

- **1** — `exploreRank`'s artists path (and its pre-media-index albums/tracks path) now apply `moodZone` with
  the same rule `mediaRank` used.
- **2** — the captions say what the charts do ("tap a dot to open", "tap one to filter"). The quadrant click
  stays off, as Fuad left it in July; a mood zone still arrives by link and is cleared from the active chips.
  **Ruled 2026-12-16: leave the quadrant click off.**
- **3** — the note reads "artists with 3+ plays" (adds "in the selected years" when years are picked).
- **4** — a card's number is now the plays of the artists in that family, i.e. what clicking the card selects
  (`famPlays`, using the filter's own `recInFam`); cards are ordered by it; a line above the grid says what
  the numbers count. Metalcore/Nu 245k → 78k; the sixteen cards sum to ~430k over a 311k pool because an
  artist in two families counts in both. Found while fixing it: **the "Other" card selected nobody** — its 381
  artists carry an empty `fm` and the membership test only read `fm`. An empty `fm` now means the catch-all.
- **5** — the nine pairs fold in `SUB_CANON` onto the spelling that carried the plays (275 → 269 subgenres),
  and the build now warns if two subgenre names are the same once punctuation is stripped.

| new, from fixing 4 | evidence |
|---|---|
| 17 ✅ · a subgenre row's number is not what clicking it keeps | a row counts every artist TAGGED with the subgenre (`a.s`, "mention"); the filter keeps only artists for whom it is a main tag (`sq`). "rap metal" shows 23,450 and selects 166 plays; "groove metal" 28,966 → 6,143. The same loose weights size the texture map's bubbles. Making rows click-consistent would change most numbers on the cards and the map — needs a ruling |
| 18 · a row can outweigh its card | follows from 17 and from family membership being stricter than tagging: "heavy-metal 76k" sits in "Heavy/Doom 38k". Explained by the line above the grid, not removed |

Second round (Fuad: "Leave the quadrant off, subgenre rows show what clicking them keeps, let's do next 6-7,
I'd also like to explore the performance"):

- **17** — `mapWeights` counts `_filtSubs(a)`, the list the filter itself tests, so a row's number is the plays
  its click keeps ("rap metal" 23,450 → 166). The same weights size the texture map's bubbles. A subgenre
  that selects nobody is no longer offered as a row. 18 stands, and the line above the grid says why.
- **6** — the URL now carries `v=` (vocals), `so=` / `sd=-1` (sort and its flip), `p=` (searched artists) and
  `as=` (a chart selection: up to 24 artists, or one subgenre by name; a larger brush is a region and is not
  carried). A linked chart selection is parsed during the first render and handed to the chart once.
- **7** — a count sits beside the 16/32/64 buttons ("6,861 artists"), from the rank functions' own `.total`.
- **Performance, filters** — every filter click re-slugged all 60,506 media tracks to redraw the era bar.
  The keys are now built once (`_mediaKeys`). Theme chip 279 → 134 ms, family 232 → 118 ms, others 20–40 ms
  faster. What is left of a click (~120–180 ms) is the chart re-creating its dots.
- **Performance, charts** — measured with `tools/render-audit/xprofile.js`. The stutter is the wheel zoom on
  the two 6,438-dot artist clouds: each step recomputes the style of every dot (a `--zk` variable in each
  dot's radius), 90–100 ms a step, 24 tasks over 50 ms in a 12-step zoom. Hover on the mood cloud costs
  ~27 ms a move (the fisheye walks every dot). The default chart (3,646 dots, each with its own CSS
  transform) runs 25–40 fps on hover, zoom and brush.
- **Performance, charts — fixed: the artist dots are drawn on a canvas** (`useDotCanvas`; built by an Opus
  subagent to a brief, audited here with `xprofile.js`, `explore.js` at both widths and screenshots). Wheel
  zoom on the 6,438-dot clouds: ~1,100–1,270 ms of style work and 24 tasks over 50 ms → 7 ms and none. Mood
  hover 598 + 501 ms (script + style, 40 moves) → 232 + 6. Default chart hover: script 273 → 58, layerize
  302 → 29. A filter click: 150–315 ms → 35–70 ms, because the chart no longer re-creates thousands of
  elements. Behaviour kept, with these differences: no "plotting n / N…" while a cloud fills in (it draws at
  once); no per-dot native tooltip (the caption and readout name the dot); releasing a pan no longer opens
  an artist; in the clouds the dot whose centre is nearest the pointer wins instead of the topmost one.
- **How many artists the default chart shows** (Fuad: "I thought it said… 12k?"). The caption read "3646 of
  11897 audio-covered artists": 11,897 is every artist ever scrobbled with one track of sound data, 5,753 of
  them under the play floor and not in Explore. It now counts against the artists Explore holds. And (Fuad:
  "include artists that have sound data at artist level") the chart now plots **6,451** — 3,646 placed by
  the sound of your own tracks, 2,805 by the artist's catalogue (`R.AUDIO`), flagged `approx` and named as
  such in the readout — so the three charts show the same people.
- **Zoom and glide** (Fuad, after trying the canvas charts): zooming all the way out now returns the chart to
  its home view instead of leaving it at full size but off-centre; and the glide when an axis changes runs
  for every dot, not only for slices under 1,200 — measured at full frame rate with all 6,451 moving.
- **Hover under a letterboxed chart** (found by the subagent, pre-existing): `AttrScatter` mapped the pointer
  across the whole svg box; when a max-height letterboxes the plot the hover landed up to ~30 px (more at
  the edges) from the dot. It now uses the svg's own uniform-scale mapping. `explore.js` checks fourteen
  dots at the working height and again with the window squeezed to 430 px.

Third round (Fuad: "you can audit 8-16 if you'd like"):

- **8** — a chart selection puts a "chart" chip in the Active row; the chip and "clear all" both release it
  (the chart owns the selection, so the page signals it with `clearSig`); the note counts "1 artist".
- **10** — every era block is labelled (blocks grow in proportion to plays from a floor wide enough for the
  label); an era alone now prints the 20% rule; and under a theme or era filter a row counts the plays of
  the MATCHING tracks and the list ranks by them (it kept all-time totals) — artists and albums.
- **11** — the chart's axes use the Sort row's words (mood, dance, acoustic) and call last.fm listeners
  "listeners"; "popularity" now means only Spotify's 0–100. Keys in URLs are unchanged. Debut year / vintage
  left as they are.
- **12** — theme chips carry a visible count, and it follows the slice (the tracks you played, under the same
  artist gate the era bar uses) instead of the whole filter index.
- **13** — the "drag to expand" handle uses pointer events and answers a finger; subgenre rows are 30px tall
  on touch screens. The chart is still small on a phone (266×149px) — unchanged.
- **15** — result rows, family headers, subgenre rows and era blocks take keyboard focus and answer Enter and
  Space (`_kb`), with a visible focus ring.
- **16** — the mood charts' "bright" label sits inside the frame; the texture map keeps a bubble label only
  when it clears the ones already kept; the stale figures in ARCHITECTURE are corrected.
- **9, left** — picking a subgenre inside a family that is already selected changes nothing, because the
  two selections union. Making it narrow would reverse the 2026-09-22 rule that they are independent. Fuad:
  "the subgenre thing we can leave for now". `explore.js` still prints it as its one FINDING.

Fourth round (Fuad: "Item 14 we can enforce", the note "should hug to the left of Active", and whether
Albums and Tracks could be sorted):

- **14** — opening Explore now fetches the chart's sound data only. The media index (2.95 MB) and the filter
  index (0.77 MB) wait for a reason to exist: the reader scrolls, the Sort / Era / Themes module is on screen
  once the page has its shape, the albums or tracks tab is opened, or the URL arrives carrying a theme, era,
  decade, sort or tab that needs them. ~3.7 MB less on a first visit that only looks at the chart.
- **The filter bar holds still.** Picking a vocals filter used to add a row to the bar: the year chips were
  meant to stay on one line but a later rule of equal weight let them wrap. They now scroll instead. The
  "N without data" note sits where it moves nothing — at the left edge of the Active group on wide screens,
  at the end of the Vocals line when Vocals has a line of its own. On phones the Active line opens below
  Vocals rather than between Time and Vocals, so the chips under the finger stay put (the bar still grows
  by that one line there).
- **Albums and tracks can be sorted** by energy, mood, dance, acoustic, tempo, instrumental and release
  year, each in both directions, without touching the cost of the default view: the sort runs only when a
  chip is on, over rows with 3+ plays. A track uses its own sound data; an album uses the play-weighted mean
  of its tracks (computed once and kept). The row shows the value it is ordered by ("172 bpm", "84%", a
  year) with plays alongside. Sorts kept to the artists tab: loud, popularity, most mine, discovered, span,
  vintage; switching tabs drops a sort the new tab does not have.

Coverage facts worth knowing when reading the page: vocals data exists for 40% of the artists
(the filter says how many it hides), a register for 62%, sound features for 94%.

**Search audit (2026-12-16) — 1–7, 9, 10 FIXED the same day; 8 (Polish) open.** Run with
`tools/render-audit/search.js` (10 findings when run; 1 now, the Polish one; no page errors). Themes is judged against the library's own
yardsticks — the theme a read was filed under, whether it is a Fable read, and plays — rather than by eye.
What works: the meaning layer loads (ready in ~2.4 s here) and what it returns is on the subject when read
row by row ("vampires" → Type O Negative, The 69 Eyes, The Misfits; "being a father" → Nothing More's Fade
In / Fade Out, Pearl Jam's Alive); device words reach the Fable reads ("second person"); with the switch on
Fable the rows carry their themes.

| # | What | The evidence |
|---|---|---|
| 1 | a word that IS a theme does not return that theme | of 40 rows, on average 4.8 are filed under the theme the word names — grief 3 (the theme holds 1,013 songs), addiction 2 (1,263), war 2 (415), escape 15 (690) |
| 2 | the theme's most-played songs never come up | of the 40 most-played songs in each theme, on average 0.3 are in its word's list (escape 0, addiction 0, grief 1) — the 2026-11-26 rework set out from "escape: 36 of the theme's top 40 never surfaced" |
| 3 | Fable reads are ranked out | 46% of the 17,087 reads are Fable reads; of 40 rows 5.5 are. A Fable read scores lower against EVERY word (mean cosine 0.18 against 0.23 for the short machine blurbs): the long read is one vector and its length dilutes it, so the deepest reads lose to one-line summaries |
| 4 | the list is songs barely played | median plays of the 40 rows: 3 to 7. Plays only break exact ties, so the order is cosine alone ("grief" leads with three songs played 1, 1 and 3 times) |
| 5 | the floor does not separate anything | cosine ≥ 0.25 is passed by 28% of the library on average (grief: 8,072 of 16,769 reads) |
| 6 | nonsense gets a list | "xyzzy plugh" → 40 rows headed "Songs about “xyzzy plugh”", "asdf" → 5, "pizza recipe" → 3 |
| 7 | a typo loses the subject | "lonliness" shares 1 of 40 rows with "loneliness" |
| 8 | a word in Polish does not work | "samotność" shares 0 of 40 rows with "loneliness" (it leads with Sabaton's White Death); "miłość" returns songs IN Polish, not songs about love — the query model is English-only |
| 9 | one song takes several rows | Jetpacks Was Yes / Jetpacks Was Yes! (v2.0), Thoughtless / Thoughtless (Official HD Video) |
| 10 | the keyboard cannot choose a result | in either mode ↓ and Enter do nothing; the rows answer only to a click |

Tried on the same vectors, no rebuild (the audit prints these each run; averages over eight theme words):

| Ranking | In the theme | Of its 40 most played | Fable rows | Median plays | Mean cosine |
|---|---|---|---|---|---|
| as it ranks now | 4.8 / 40 | 0.3 | 5.5 / 40 | 4.6 | 0.52 |
| each source scored against its own mean and spread | 17.8 | 1.3 | 18.8 | 5.8 | 0.51 |
| that, plus 0.6 × log10(1 + plays) | 21 | 3.5 | 23.3 | 15.4 | 0.49 |
| that, plus one step for songs filed under a theme the word names | 34 | 5.1 | 34.5 | 22.3 | 0.46 |

What shipped (an Opus subagent's work to the measured recipe, re-run and confirmed): per-source
calibration, the plays term and the named-theme step as in the last row of the table — the overlay's
own rows now measure in the theme 33.3 / 40 · of its 40 most played 4.4 · Fable 33.9 / 40 · median plays
21.4; "grief" leads with Perturbator's Venger (93 plays), Coaltar of the Deepers' Good Morning (120) and
NIN's She's Gone Away (37). The gate is relative (nothing under a best cosine of 0.38; rows within 0.28 of
the best — 0.18 gutted the lists), so nonsense says so; versions of a song fold to one row; "lonliness"
is corrected to loneliness and says so; ↓ ↑ Enter Escape work in both modes; a "filed under …" hint in
the header sets the theme picker. Not exercised by the audit: Meaning / Device, a query combined with a
picked theme, phone width. Details in ARCHITECTURE ("Themes mode").

Worth knowing: entering Themes fetches about 41 MB once (the 22 MB query model, 6 MB of vectors, the
media index); the index files 165 themes but only 28 hold twenty songs or more, and the picker offers 30.

**Gigs audit (2026-12-16) — 1–10 FIXED the same day.** Run with
`tools/render-audit/gigs.js` at 1440px and 344px. No page errors. What agrees with the data: the opening
sentence recounted from the shows; the tour list's order, its "not seen", "soonest", countdown, market,
genre and month filters and the +40 pager; ticket links (https, new tab, noopener); the route drawn for a
ticked artist; "Still to catch" and its year slider; the ledger's four figures (they add up to the 1,075
rotation artists); "Seen & loved", "Before you were a fan", "Passed through"; the city bars; the timeline's
grouping by night and its compact / everything toggle; Back; and an idle page paints nothing. What it found:

| # | What | The evidence |
|---|---|---|
| 1 | a "show" is an act's set, not a night out | "235 shows" are 235 sets by individual acts on 53 nights (35 of them multi-act: festivals, bills). The opening sentence, the SHOWS tile and the city bars all count sets — a festival city reads 43 |
| 2 | songs and hours are floors shown as totals | 131 of the 235 sets have a setlist; "1,488 songs played to you live" and "≈ 104 h in crowds" count those only |
| 3 | the market chips' numbers cannot be reproduced | Sydney 298 · Tokyo 553 · Berlin 1665 are the scan's "matched" figure. The file holds 168 / 117 / 585 artists and 396 / 552 / 2,132 dates for them; pressing Tokyo lists 117 |
| 4 | 199 of 3,080 dates have no venue | the row then starts with a comma: ", København S (DK)" |
| 5 | the map's biggest dot cannot be clicked | Tokyo (144 events) is 25px across and 80% of its area answers for one of 19 smaller dots inside it; its centre selects Kawagoe (1 event). On a phone the map is 286×90px and 194 of its dots are about 2px |
| 6 | none of the tour filters is in the URL | market, genre, month, city, not-seen and the sort all reset on reload; the hash stays "#gigs" |
| 7 | two counts include what they should not | the headline's 789 artists include 3 whose only date has passed; the ledger's "gone for good" includes an act that has dates in the tour file (a false match in one of the two) |
| 8 | the footer is dated before the newest show | "setlist.fm profile · 2026-11-04"; the newest show listed is 2026-12-12 |
| 9 | text cut off; phone | venue + event strings end in an ellipsis with no tooltip (7 rows at 1440px, 41 at 344px). On a phone the page is 17,411px tall; date links are 16px tall, the route checkboxes 15px, calendar columns 18×17px |
| 10 | keyboard | 0 of 938 elements marked clickable take focus (tour artists, rows, tiles, ledger chips, night heads, calendar bars) |

Worth knowing, not defects: "Seen & loved" is drawn from the 60 most-played seen acts (173 have been
seen); 5 of the first 12 "Still to catch" rows are artists with dates in "On tour now", and the row does not
say so; city rows and "Passed through" tiles are not clickable; the map opens on one region (74 of 299
dots) by design.

What the fixes were (`gigs.js` now tests each: 52 ok / 0 findings at 1440px, 55 ok / 0 at 344px):

| # | Fix |
|---|---|
| 1 | nights and sets are counted apart everywhere: "53 nights out — 235 sets by 228 artists"; tiles nights / sets / artists / songs; year headers "22 nights · 147 sets"; the city bars count nights, with sets beside them where they differ |
| 2 | songs and hours are labelled as floors: "At least 1,488 songs", and the caption says they come from the 131 sets with a setlist on record and that 104 sets have none |
| 3 | a market chip carries the number of artists pressing it will list, with every other filter still applied (Sydney 165 · Tokyo 116 · Berlin 584); the dates and the scan size ride its tooltip |
| 4 | a date with no venue starts at its city ("København S (DK)"), not at a comma |
| 5 | the map decides a click from what is drawn. A dot whose centre lies inside a bigger dot is "under" it at that zoom: drawn fainter, takes no pointer, so the big dot's tooltip, hover and click are its own (Tokyo: 80% answering for another city → 12%; 0% on a phone); the tooltip says how many cities sit on it. Zoom in and they part. A click on no dot goes to the nearest within 7px (22px for a finger). The per-dot invisible touch pads of 2026-11-05 are gone — they were also what the hover lens had been growing instead of the dots. A phone gets a taller map (286×177px, was 286×90) and dots 2.2× the size |
| 6 | the tour filters are in the URL: `#gigs/mk=tokyo;g=f3;k=2027-03;o=next` — market, genre, subgenre, calendar bucket and grain, city and radius, not-seen, sort, countdown, pages shown. A reload, a shared link, Back from an artist and a hand-edited hash all return to the slice |
| 7 | every count is taken from dates that are today or later on the reader's clock (the file is built once a day). The "gone for good" act was a namesake: the build now drops a date joined by name only to a deceased soloist (i_o). SiM had the opposite fault — a touring band whose life-span had matched a French comedian who died in 2009 — fixed with a `clearLife` + origin pin (its `artist-mb.json` releases are still the comedian's: a pinned mbid and a refetch are owed) |
| 8 | the footer names the pull date, the sets added by hand, and the newest night |
| 9 | venue lines wrap instead of ending in an ellipsis; tile names wrap. On a phone the tour list opens on 10 rows, the tile sections on 6, the timeline pages 10 nights at a time (page 17,411px → 9,426px); date lines, route ticks, calendar bars, chips, pills and zoom buttons are 24px or more in both directions |
| 10 | every clickable row, tile, chip and night head takes focus and answers Enter / Space (`gvKb`, which also stops the key at a nested target); rows inside a night that is folded shut stay out of the tab order; the calendar is one tab stop — arrows walk the bars that hold dates, Enter picks, Escape clears. The map's dots are not tab stops (three hundred of them); the market chips and filters reach the same slices |

**Liked audit (2026-12-16) — 1–9 FIXED the same day.** Run with
`tools/render-audit/liked.js` at 1440px and 344px (written by an Opus subagent to the same contract; re-run
and confirmed line for line). No page errors. What agrees with the data: the header count; every bucket and
family chip with nothing else on; the rows left by every bucket, family, subgenre, vocals option and search;
every sort and its invert; the slider scales, the band / key / mode filters, the "475 hidden" note, the
radar-shape filter and its "closest" order; and an idle page paints nothing. What it found:

| # | What | The evidence |
|---|---|---|
| 1 | "newest" is not newest-first | it orders by the year of the first scrobble, then by plays, while the column shows the month the song was saved: the first rows read 2026.08, 2026.04, 2026.06, 2026.01… (26 steps go back up in the first 60). None of the 28 songs saved in 2026.11 is in the first 60 rows, and all 123 never-played saves sit at the very end |
| 2 | nothing is kept | bucket, sort, search and the tuner are not in the URL (the hash stays "#liked"); a reload shows all 3,747; Back from a song opened at row 30 of 82 returns to all 3,747 at the top |
| 3 | a range slider sticks when its two handles meet | at 70–70 a drag right to 90 leaves "70 – 70"; at 20–20 a drag left to 5 leaves "20 – 20" — the handle on top can only move inward, so the band never widens again |
| 4 | on a phone, tapping the "DNA" pill collapses the tuner | the pill is 50×23px; a tap on the word lands on the 6×13px collapse arrow beside it instead of jumping to the tuner |
| 5 | 20 rows show a code for a name | "A 1gqi13s" by "A 1sbo74w": saves in a non-Latin script that are missing from the media index, their names rebuilt from the key |
| 6 | chip numbers disagree with what pressing them shows | with Female vocals on, "Punk/Hardcore 461" shows 94; with Punk/Hardcore on, "Canon 400" shows 14 (family numbers ignore vocals, bucket numbers ignore everything) |
| 7 | "neglect" cannot order the never-played | all 123 have no first year, so they tie and fall back to nothing |
| 8 | keyboard | all 60 rows on screen open on click; none takes focus |
| 9 | phone tap targets | 21 slider handles are 15×15px; key and family chips are 23px tall |

Coverage: 475 saves (13%) have no tempo, energy or mood; 943 (25%) no vocals data; 956 no genre family, so no
chip reaches them; 123 are not in the media index (the never-played ones) and cannot be opened. Weight:
opening fetches 13.4 MB — media-index 7.6 (names, covers and links for 3,624 rows) and track-audio 3.6, which
adds audio data for only 131 saves that `liked-meta.js` does not already carry.

What the fixes were (an Opus subagent's work, re-run and confirmed: `liked.js` 89 ok / 0 findings at 1440px, 90 ok / 0 at 344px):

| # | Fix |
|---|---|
| 1 | "newest" orders by the month the row shows, newest first, then by save order inside a month; never-played saves sort with their month. The 105 saves with no save month and no scrobble wait at the tail |
| 2 | the page's state is in the URL — `#liked/b=canon&o=plays&q=metal&at=30`: bucket, families (by name, so a rebuild that renumbers them does not break a link), subgenre, vocals, sort and invert, search, the tuner's bands, key, mode and shape, and the first row in view. A reload and Back from a song return to the same list at the same place |
| 3 | the two handles of a range may pass each other, so from a band of one value the direction of the drag (or arrow key) decides which end moves |
| 4 | the tuner's collapse arrow is its own button beside the "DNA" pill; a tap on the pill jumps to the tuner |
| 5 | `liked-meta.js` carries the real `[artist, title]` (slot 10) for the 123 saves never scrobbled, and the row uses it when the media index has no name — no slug codes |
| 6 | every chip's number is counted with all the other filter groups applied, in the same pass that builds the list. A selected chip stays on screen at 0 so it can be unselected |
| 7 | "neglect" leads with the never-played saves, oldest save first |
| 8 | rows that open a song take focus and open on Enter / Space |
| 9 | under 760px chips are at least 30px tall and each slider handle has a 28px hit area (the drawn dot stays 15px) |

**Overview audit (2026-12-16) — 2–14 FIXED; 1 left by Fuad's word (the data is coming back).** Run with
`tools/render-audit/survey.js overview` and `overview.js` at 1440px and 344px. No page errors, failed
requests or sideways scroll. What agrees with the data: the library totals in the stat strip; the Results
list and its albums and songs tabs; the country, genre and year filters (rows, header and strip, row by
row); the play button; every card against its own source (scrobbles, streak, last 72 hours, this week, on
repeat, on this day, in season, gathering dust); every click-through; and an idle page paints nothing.
What it found:

| # | What | The evidence |
|---|---|---|
| 1 — left | the page presents two-week-old data as now | the play data and the live sync both end 2026-12-01 (15 days before the audit) and nothing on the page carries a date. "Last 72 hours … now", "This week", "On repeat · this week" and "Streak · 51 days" are worded as the present; the live dot pulses beside the last track although nothing is playing; the calendar rail opens on December, which has one day of data; the pace line divides this year's plays by today's day-of-year (18.8k a year) instead of the days the data covers (19.6k) |
| 2 ✅ | the Decades card is not what its caption says | "share of plays by release decade" — it is plays by the decade the ARTIST debuted (its own drill-in says "by artist debut year"). Card: 80s 15% · 90s 26% · 00s 27% · 10s 26% · 20s 5%. By album release year: 80s 2% · 90s 11% · 00s 25% · 10s 33% · 20s 29% |
| 3 ✅ | a day, week or month pick undercounts | November 2026: header "847 plays", the month had 1,543. Week of 9 Nov: 88 against 203. Under the pick the stat strip mixes the two: avg/day 51.4 comes from the full 1,543 while plays/artist and "of plays" come from the 847 |
| 4 ✅ | three play totals on one screen | 326,920 (Scrobbles card) · 310,899 (Results header: artists with 3+ plays) · 319,637 (dated plays — what "of plays" divides by, shown nowhere). With no filter on the strip reads "97.3% of plays"; the peak-year tooltip says 22,591 plays in 2011, the year had 22,855 |
| 5 ✅ | "since 2006" and the Anniversary card rest on an assumed date | the first dated play is 2010-04-10; 2006-01-01 is where the build places 3,134 plays that lost their timestamps. The card reads "21 yrs in 17 days · scrobbling since 1 Jan 2006 · 21 years of this, almost to the day", and avg/day divides by the days since 2010 beside a tile that says 2006 |
| 6 ✅ | "Blind spots" are mostly not blind | 11 of the 12 in the data have plays (up to 14); shown on the card: Primer 55, 9 plays. A listener count shows on one row of four |
| 7 ✅ | day-based cards run on the UTC date | "On this day", "In season" and the anniversary countdown key on UTC; for a reader ahead of UTC they show the previous day until UTC catches up |
| 8 ✅ | the place filter is not in the URL | a country pick leaves "#overview/md=country": a reload or a shared link drops it (genre, year and period survive) |
| 9 ✅ | the taste-flow chart cannot be read closely | hovering lights the band and its legend entry but gives no year, plays or share; the 29 labels drawn inside it (band names, year axis) are 5px tall |
| 10 ✅ | text cut off | "697 plays all-time" on the On this day card (126px of text in 92px). On a phone also the Results header ("everywhere · all genres · all years"), the pace line and a name in This week; the taste-flow card's title wraps over its buttons |
| 11 ✅ | phone | the first screen is controls and a 310×155 map; the stat strip starts 1,900px down and the "right now" cards 2,150px down (document 3,784px). Calendar day cells are 7×22px, the year slider 4px tall, decade slivers 2–13px wide |
| 12 ✅ | weight | opening pulls 16.4 MB of lazy files uncompressed beyond the app: media-index 7.6 (the albums and songs tabs and two strip tiles), artist-detail 3.9, calendar-detail 3.5 (read only after a day, week or month is clicked) |
| 13 ✅ | keyboard | nothing takes focus: result rows, card rows, stat tiles, decade blocks, calendar days, map bubbles |
| 14 ✅ | small | Back from an artist page keeps the filter but lands at the top of the page in two runs of three (the map band mounts late); the Blind spots row itself is not clickable though the "via" names in it are |

**Map taps on a phone, second pass (2026-12-21; Fuad: "pressing on mobile still doesn't fire the way it
should").** `tools/render-audit/maptap.js` taps like a thumb (land, drift a few px, lift). It found four
faults the zero-drift test in `overview.js` could not see, all fixed in `rotation-worldmap.jsx`:
(1) inside an opened country a finger that drifted 2px started a pan, and the tap was discarded as a drag
(3 of 4 drifting taps on a city did nothing); a one-finger pan now starts after 10px of travel.
(2) The browser moves a tap onto the nearest small clickable element before it dispatches the click, and
small bubbles sit on top of big ones: a finger on the United Kingdom opened Ireland, one on Los Angeles
opened Inglewood. Every finger tap is now picked from where the finger landed. (3) After one country was
read, a tap on a neighbour within 26px opened the first one (read Germany, tap Poland, Germany opened).
(4) The first tap on a city changed nothing on screen; the hint line now names the city.
Still two steps on a phone (a tap reads, the next opens). One tap to open is an open question with Fuad.

What was done (Fuad: "1. we can chill on this, I'll get data back · 2-7 we do, let's also do 8-14"):

- **1, left** — the frozen sync is the cause and the data is coming back; nothing on the page was changed
  for it. `overview.js` keeps printing its three freshness lines until the data is current.
- **2** — the Decades card says what it counts: "share of plays by the decade each artist debuted", in the
  caption, the drill-in ("26% of plays go to artists who debuted in the 1990s") and every tooltip. The
  derivation is unchanged — it is the one the map can also publish for a filtered slice. A year in the
  drill-in still opens Explore's release-year filter and now says so. A true release-decade card would need
  a build-side table plus a per-slice one from the media index; not built.
- **3** — a day, week or month pick reports the period's true plays (from the day series): November 2026 reads 1,543 (was 847), the week of 9 November 203 (was 88), and `fStats.plays` is that figure. The list still holds only the artists the calendar file keeps — each day's top few, and a few days are missing from it — so it says so under its tabs ("top 67 artists of the month listed · 847 of its 1,543 plays"), the artists tile wears a "+" (`fStats.artistsExact === false`) and plays / artist is taken over the listed artists' own plays (`fStats.listedPlays`). True per-period artist, album and song counts are not in the data; adding them is a build change.
- **4** — "of plays" is measured against what the numerator can be: a place, genre or year slice against the
  plays Results can hold (artists with 3+ plays), a day / week / month against all dated plays. Unfiltered
  it reads 100%, and its tooltip gives both totals ("310,899 plays the list can hold … the library total is
  326,920"). Unfiltered, the peak-year tile is the library's heaviest year (`R.YEARS`), not the heaviest among
  the artists Results can list — the two named different years.
- **5** — "since" and the Anniversary card use the first dated play (2010-04-10), not the assumed start of
  the span the undated plays are spread across. The tile reads 2010; the card will next appear within 50
  days of 10 April and reads "first play on record: 10 Apr 2010".
- **6** — each Blind spots row carries your own plays ("9 plays", "never played") instead of a listener count
  that one row in four had; the listener count moved to the tooltip.
- **7** — the insight providers are handed the reader's wall clock (`_localNow`), so "On this day", "In
  season", the anniversary countdown and the story of the day turn over at the reader's midnight.
- **8** — a picked country and city are in the hash (`c=US`, `ci=US|Los Angeles`), reported by the map through `onFilter({ mode, filt, place })` and seeded back through `initFilter.place`; a reload restores the header, the list and the map's focus, alone or combined with genre, year and period.
- **9** — text inside the taste-flow chart is sized from its measured on-screen width (`labelPx` on
  `StreamGraph`, opt-in, so the artist page draws as before): a 7px font at every width — it was about 4px
  on a laptop and 3px on a phone. Labels that would collide are dropped and the year axis thinned. A hover
  popup with the year's figures was built and removed the same day (Fuad: "we can disable the hover popup
  on the genres, that's not the point"); so was a first size of 9.5px ("not as large as it is now"). The
  hover lights the band and its legend entry, and that is all of it.
- **10** — "On this day" prints "851 plays" (the header could not hold "… all-time"); on a phone the pace line
  wraps. The Results header wraps on a phone instead of ending in an ellipsis, and the taste-flow card's head wraps under its title.
- **11** — below 760px the four "right now" cards (Scrobbles, Streak, Last 72 hours, This week) were moved to
  open the page; **reverted 2026-12-17** (Fuad, on his phone: they were in the wrong position) — they sit after
  the stat strip again, in page order. Desktop order is unchanged. Calendar day cells are 34px tall on a phone, and the
  Decades blocks have a floor (12px, 28px once a block holds a real share, which also gets its label). **A finger can pick a country** (Fuad:
  "there were some issues clicking on a country on mobile"): at 344px the map's 80 bubbles are 2.6–19.8px
  across, 78 of them under 12px, and only an exact hit counted. A tap that misses now goes to the bubble
  whose edge is nearest within 26px; the one already read keeps first claim on the second tap. Open water
  still picks nothing and a swipe still scrolls the page. The year slider and the calendar rail's selects, toggle and title have thumb-sized hit areas. What stays small by nature: 31 day cells across a 310px row (7px each; the default week mode makes the target a week) and the decade blocks that hold under 1% of plays. Inside the map band the order is unchanged (map, flow, results, calendar, places, stats — Fuad 2026-07-18).
- **12** — opening Overview no longer requests media-index (7.6 MB), artist-detail (3.9 MB) or calendar-detail (3.5 MB): 1.4 MB of lazy files on open, down from 16.4. media-index loads with the albums / songs pane; artist-detail with a place, genre or year filter or that pane; calendar-detail with a day, week or month pick ("loading that week…" until it lands). While artist-detail is pending the albums and songs tiles show the library totals.
- **13** — `window.rKb(fn)` (rotation-core) gives a click-only element the button role, a tab stop and Enter /
  Space, with one focus-ring rule for the whole app. On Overview: stat tiles, card rows, decade and year
  blocks, the dust and blind-spot rows, "read the story", clickable insight cards, Results rows and the
  deepest-places rows. Map bubbles and calendar days are left out on purpose (hundreds of tab stops).
- **14** — Back returns to where the page was left: the app remembers the scroll offset per page and, on Back,
  keeps asking for it until the page is tall enough to give it (`_restoreScroll`, rotation-app) — the
  browser's own restoration ran before the page had rendered. This holds for every view, not only Overview.

**Records audit (2026-12-16) — 1–8 FIXED (Fuad: "Let's fix 1 to 8, afterwards we can look at 9 to 14"), then 10 and 12; 9, 11, 13, 14 open.** Run with
`tools/render-audit/survey.js shelves` and `records.js` at 1440px and 344px. The page loads clean (no
errors, failed requests or overflow); the head count, every lens's shelves, the genre order for each
period, spine order and wear, dig deeper, drag / arrows / progress line, the Reader's figures, crate dig,
links and the touch grammar (first tap fans, second opens) all agree with the data. What it found:

| # | What | The evidence |
|---|---|---|
| 1 ✅ | the label lens files 91% of the wall under "no label on record" | 10,606 of 11,696. The lens reads `mb-album-labels.js` (1,137 albums, July); the media index now carries a label for 9,595 racked records, and the Reader prints it — 8,544 records show a label in the Reader and sit on the no-label shelf |
| 2 ✅ | the sealed wall is a July snapshot | 46 of its 6,565 "never pressed play on" records have plays now (one has 8); 42 are by artists under the 20 plays the page states |
| 3 ✅ | sealed records claim plays and wear | spine tooltip "From Zero: A Cappellas — Linkin Park · 6814 plays"; shelf header "880 records · 321,324 plays" (the artist's plays, once per record); 143 of the first 400 sealed spines drawn in the 300+-play tone with its glow |
| 4 ✅ | the sealed Reader names half an artist | "you've played The 817×" for The Dillinger Escape Plan (first word of the name) |
| 5 ✅ | no needle drop on any sealed record | the docs promise an iTunes fallback; the Reader passes no track to look up, so the button never appears |
| 6 ✅ | "finished — every track" starts at 90% | 135 of its 3,335 records have a track unplayed; 315 records count more played tracks than the album has |
| 7 ✅ | what the wall holds is not what the page says | "Every album you've played": it is every release with 3+ plays — 4,989 albums, 141 compilations, 4,474 singles, 2,092 of unknown type. Overview's "7,800 albums" links here and lands on "11,696 records" |
| 8 ✅ | genre shelves are ordered by a number the page does not show | default order is plays in the last 12 months; each shelf prints all-time records and plays, so 7 shelves sit above one with a bigger figure |
| 9 | state lost | the "sorted by" period and open splits are not in the URL (a reload returns to last 12 months); Back from an album page restores the lens and the page position but the shelf's sideways scroll returns to the start |
| 10 ✅ | brushing a shelf re-renders the whole wall | no component is memoised, so each hover re-renders all 6,463 spines: ~13 ms of script and ~46 ms of main thread per pointer move on an unthrottled desktop |
| 11 | weight | opening fetches `track-previews.js` (2.4 MB raw) beside the media index; only the needle drop reads it |
| 12 ✅ (Reader; spine width left) | phone | the Reader's content column is 33px wider than its sheet at 344px, so the Spotify button is cut off; spines are 18px wide, 2px apart (a missed tap only fans a neighbour) |
| 13 | keyboard | 0 of 6,463 spines, no shelf row, arrow or progress line takes focus; the Reader has no dialog role and focus stays on the page behind it; lens buttons signal the active one by colour only |
| 14 | small | the line under the title says "racked by genre" under every lens; a split shelf's header drops its record count; two records are racked twice under different letter case (Cowboy Bebop OST, Straightener) |

Coverage facts for the lenses: no release year for 2,092 records, no sound measurement for 1,848, track
count unknown for 2,573, no cover art for 884.

What the first round did:

- **1** — the label lens reads the media index's label where MusicBrainz has none. "no label on record"
  went from 10,606 records (91%) to 2,062 (18%), and holds exactly the records neither source names.
  Index strings are cleaned first: tail words ignored when comparing, known spellings win, "X under
  exclusive license to Y" is X, a major's name at the front is that major. The artist's own name,
  "Independent", a distributor default or a bare number is **self-released** (1,769 records, one shelf).
  A label with a single record shares **labels with one record here** (1,213). Those two and "no label"
  are always on the page; the named shelves (796 companies / 882 labels) open eight, then forty at a
  time, or all. The Reader, opened from a label shelf, prints the label that shelf filed the record under.
  Where MusicBrainz names an imprint with no known parent and the index names one that has, the index wins
  (The Downward Spiral: "Chronicles" → Interscope).
- **2** — the sealed wall re-tests the snapshot each time it is built: a record with any plays today, or
  by an artist under 20 plays, is left off. 6,565 → 6,477. The file itself is still the July diff (rebuilding
  it needs the local Spotify archive); records released since then are not on the wall.
- **3** — a sealed spine has no wear tone and its tooltip reads "· sealed"; a sealed shelf's header counts
  artists ("863 records · 213 artists"). The wall is still ordered by the artist's plays.
- **4** — "you've played The Dillinger Escape Plan 817×".
- **5** — a sealed record gets a needle when iTunes has the record under the same title and artist
  (`window.itunesAlbumPreview`): it plays the first track with a preview and the button's tooltip names it.
  Not found means no button, as before. In the rendered run 7 of 16 sealed records sampled across the wall resolved.
- **6** — the shelf is named for its rule: "finished — nine tracks in ten, or more". The 90% stays, because
  track counts are not exact (315 records count more played tracks than the album lists).
- **7** — the line under the title is gone from the racks (Fuad, the same day: "I think we can remove this
  anyway"). The kicker carries the rule ("11,696 records racked · 3+ plays each") and, on hover, the kinds:
  4,989 albums · 4,474 singles and EPs · 141 compilations · 2,092 with no type on record. The sealed wall
  keeps its sentence. Overview's "7,800 albums" still links here and still counts differently (LPs with any
  plays) — a type filter here, or a link that lands on albums only, would close that gap and has not been
  asked for.
- **10** — three causes, found with a trace (`rprofile.js`), not one. (a) No component was memoised, so a
  hover re-rendered all 6,463 spines: `ShSpine` and `ShShelf` are memoised and the page hands each shelf
  only its own fanned spine — script for 60 moves 710 ms → ~70 ms. (b) That was a sixth of the cost. Each
  shelf draws 540 spines and shows about 66, and the rest were laid out, painted and hit-tested on every
  fan: spines now sit in `content-visibility: auto` chunks of 30, which the browser skips while they are
  scrolled out of the row. (c) The pulsing "now playing" dot in the top bar animated a box-shadow, which
  repainted the whole page 60 times a second on every Rotation page, forever — a fifth of the main thread
  on Records at rest. It is now a ring that scales and fades on the compositor. Brush of 60 moves: paint
  701 → 130 ms, layerize 689 → 237, layout 201 → 60; main thread per move 42 → 12 ms. Page scroll and
  shelf pan are 3–5× lighter, lens switches about twice as fast, and an idle page paints nothing.
- **12** — on a phone the Reader's text column takes the sheet's width (it was as wide as its longest line,
  33px past the edge at 344px) and the four buttons fit one row. Spines stay 18px wide: a missed tap only
  fans a neighbour, and wider spines would halve what a phone shows of a shelf.
- **8** — each genre shelf prints the figure it was ordered by ("· 4,093 in the last 12 months", "· 3,746
  in 2015"); a split shelf's header keeps its counts too (that part of 14).

**Stories touch-ups asked for during the Time work (2026-12-16), both shipped:** the rail's
freshness dots are gone (they were permanent and unexplained), and *Themes through the years*
answers a hover where it can be seen and opens a pinned panel on click (the songs behind a cell).
The rest of the feed stays on hold.

**On hold by Fuad's word (2026-12-16) — do not start without it:**

| item | state |
|---|---|
| Phone length | ~36,900px at 344px. Row lists now fold to four on phones too (the expand option, 2026-12-16), so what is left is the charts and the prose. Whether that is a problem is a matter of taste |
| Expanding past what the build ships | every list now opens to all the rows the payload carries (15 first contacts, 12 blind spots…). Going further — the 50th first contact — means raising the caps in `build-data.js` and weighing the payload |
| Rendered audit of the other views | the artist, album and track pages; then Culture and Canvas. Stories, Explore, Records, Overview, Gigs and Liked have had theirs (findings listed above); the Time page has a lens walk-through (`lens.js`). `survey.js <route>` is the first pass for any of the rest |
| Port the interaction harness | the toggle test is in (`toggles.js`). The hover-every-label / click-to-stack test that verified the theme web still lives in a session scratchpad and belongs beside it |
| The Reading's digests | written 2026-09 from the reads of the time; each era now prints today's read share beside its margin, but the prose has not been re-read against the larger read half |
| Offset double-scrobbles | kept out of the record books only. Folding them corpus-wide (~3,100 plays by the strict test) would lower real play counts and needs a ruling |
| Device census coverage | 42% of `built` notes name none of the fourteen families. More families, or a second pass over the unmatched notes, would raise it |
| Unknown works on *On screen* | 69 of 447 titles are parsed from album names because Culture has no entry; a few read roughly. `screen-links.json` is the fix, one line each |
| Artist signatures | parked earlier the same week (form, not evidence). The device census is the same evidence at library scale and may be the better way back in |

## (superseded) Status snapshot — 2026-11-05 (the gigs program)

**Shipped in one session** (system map: `scripts/CONCERTS-README.md`; audit: `AUDIT-2026-11.md`):
`data/concerts-tokyo.json` 77→802 rows country-wide (three Claude research waves + promoter
catalog sweep), 770+ upcoming Japan events on the Gigs map with full tour itineraries and
city coords. Self-sustaining lanes: weekly no-LLM `jp-sweep.yml` (14 scrapers, CI-validated),
daily agent (unchanged), monthly "deep re-sweep" claude.ai scheduled task (12th, festivals +
scrape-blocked venues), issue-based want/skip marks → `gigs.ics` calendar feed + quasi-RSS
`gigs-feed.xml` (both in deploy). Discovery shelf ("worth a look", co-billing scorer) on the
Gigs page; market chips now filter; mobile tap slop + dot halos fixed. TM genre cross-check
(Bill Evans tripwire) live. Matcher hardened (degenerate ascii keys, short aliases, REJECT
set in `rotation_match.py`). Airbourne reads shipped at mv 3.4.

**Queued for a next session:** reconstruct ALBUM_READS.md's v3.1–3.4 deltas from workshops
(doc note marks it); December festival re-run is ALREADY SCHEDULED (the monthly task — JAPAN
JAM lineup lands mid-Dec); Koenji HIGH / Earthdom / CLUB GOODMAN stay search-only (sites refuse
the proxy); Gigs month-histogram labels collide at phone width (cosmetic); on-sale-date
tracking and "new since last visit" badge were considered and parked. One manual step for
Fuad: subscribe Google Calendar to `fuad.au/rotation/gigs.ics` and a reader to
`fuad.au/rotation/gigs-feed.xml`.

## ⓪ Status snapshot — 2026-09-21 (the data-integrity + Stories wave)

**Shipped 2026-09-19 → 21** (feature detail in ARCHITECTURE.md §4/§5/§6/§8; method detail in
MOOD_PIPELINE.md §7 and `rotation/tools/README.md`):

- **THE PIN ARCHITECTURE — the wave's biggest structural change.** `pins.json` is now the
  **durable correction ledger** (45 → **126 entries, 93 of them mbid pins**), and the three-layer
  model is enforced in code: `artist-stats.json` stays the **raw last.fm layer** that pins beat,
  every enricher that fetches or joins under an mbid takes the pin first via one `mbidFor()`
  pattern (6 scripts; `enrich-stats.js` abstains **by design** and its write site says so), and
  build-data's **two mbid-as-identity sites** (CANON grouping, `mbidOf`) take pins first. **There
  is no re-poisoning vector left** — a future last.fm scrape can rewrite stats without a single
  downstream store refetching under a poisoned id.
- **87 poisoned MBIDs repaired, all songs-verified** (25 + 62 across two sweeps); 124 store rows
  refetched clean; **47 artists went from rgCount 0 / debut null to a real catalogue**. Payload
  flips verified in full builds (Seatbelts us→jp, Skywalker de→cz, Jinjer →ua, Kat debut
  2016→1986, Hyde 2022→2002, Resolve us→fr, Loathe debut →2016, WILLOW →Willow Smith, and the
  MONO/FLOW/LITE/rega/Enfants →Japan cluster). **EVILLE/EVILE un-merged** — the poisoned id was
  the real Evile's, so CANON had been folding two real bands into one row; the pin-first guard at
  the grouping site is what makes that split permanent.
- **The songs-anchor identity law** (ARCHITECTURE §5), born of the same campaign: **9 of 12
  applied vocals flips were REVERTED** because their identity step was missing. Re-derived
  songs-anchored, plus 2 gender pins; vocals-vs-entity contradictions 20 → **5**, all in the
  defensible class (guest vocalists; non-binary identities the binary-leaning `vx` schema cannot
  hold).
- **The enricher silent-empty fix.** An answerless-but-parseable MusicBrainz body is now a
  FAILURE: skip the write, leave the name uncached, retry next run, never clobber a good record
  with a blank. That closed the ~10.7% blank-stub class (594 + 661). Repair: 1,328 refetches →
  317 + 359 records reclaimed with real data; **GEOGRAPHY 0.86 → 0.90** (82 countries, 939
  cities), **ADOPTION 0.77 → 0.83**, LIFESPAN known **+133**. `checkedEmpty:true` marks the rest
  as genuinely empty at source — a provenance tag only, read by nothing.
- **`mb-lineups.json` is the primary lineup/gender source** — **1,061 bands / 4,919 members**
  after the crawl extension. LINEUPS insight **223 → 670 bands judged** (156 with women, share
  0.21 → **0.31**); artist `members` now **current-first** (318 lists reordered, none shortened);
  the artist-page lineup card **395 → 927 artists** on the dump's own `c` flag rather than
  inferred end dates (81 members had ended with no end date and every one had rendered as
  current); new `mc` payload field; the vocalist ladder breaks ties by **tenure**, which flipped
  the Cranberries' glyph with no data edit.
- **The lyric corpus closed.** Both pipelines are now **tracked tools** at `rotation/tools/`
  (owner rule: *"we can't have tools like these disposable"*), a refetch stage was built, and the
  full runs took **mood to 28,752 rows / 99.07%** and **themes to 28,375 / 98.64%** of the lyric
  layer — distribution unmoved (median valence 30 → 30). `THEMES` gained **`matrix`** (full
  year × theme grid) and **`exemplarsAll`**.
- **Stories overhaul** — nine chapters, 41 sections (see A4 below); The Reading closes the feed
  as authored, tracked content (`reading.js`); the lab three graduated (comfort zone, Lyrical
  diet, Who brought you here — their prototypes, and three charts Stories tells another way, left
  `#lab` on 2026-12-16; it keeps the book, the bump chart, the spiral and the ridgeline); five modules merged or retired; the chart skin went **stroke-first**
  (DESIGN.md §3.6).
- **Overview** — every strip tile now follows every filter (SINCE, PEAK YEAR, plays/artist,
  albums/songs), pace + milestone ETA under Scrobbles, both milestone progress bars retired, the
  strip's **never-actually-tweening** bug found and fixed, `ROLLING_12M`, Blind spots made
  fold-aware, and the **`recOf` bare-row law** written down after the Decades outage (its third
  instance — ARCHITECTURE §10.14).
- **PWA offline v1** — `persist()`, route-shard warm-up, epoch carry-forward, the two-epoch
  invariant (ARCHITECTURE §8 "PWA").
- **Culture** — Reader open now demand-loads **both** lazy sets (the crossover row showed blank
  from the Library until you'd visited the Wishlist tab), covers warm up to 5 row-neighbours each
  direction ahead of a fling; `?v` epoch **169 → 171**.

**Open queue — carried honestly:**

1. **Sweep-3 of the MBID work: ~2,078 short-name mbids have never been songs-checked.** Sweeps 1
   and 2 took the flagged and suspicious rows; this is the untriaged remainder, and short/common
   names are exactly where the wrong-entity failure lives. *(Pool size is the campaign's own
   count, not a figure derivable from a tracked file — re-measure before quoting it.)*
2. **`enrich-tm.js` carries pre-existing double-encoded UTF-8 mojibake** — confirmed at byte
   level, predates the pin work, deliberately left untouched so the pin commit stayed reviewable.
   Needs its own cleanup pass.
3. **Ratbag / Dearest** — owner-flagged for a second look; both are pinned and songs-noted
   (`pins.json`), so this is a verdict to confirm, not a repair to run.
4. **Two adjacent Stories pairs await the owner's on-screen judgment** — *Their era* / *Obsessions*
   and *Flameouts* / *One-day wonders* sit next to each other **on purpose**, so the duplication
   can be seen rather than argued about. Merge, differentiate, or leave.
5. ~~**59 straggler mood rows are scored but unwritten.**~~ → **✅ CLOSED 2026-09-21**
   (`599bed6`). Mutation got its own tool with mutation-shaped proofs — `tools/mood-update.js`,
   an allowlist plus a masked-serialisation proof that every non-allowlisted row is
   byte-identical — rather than weakening the emitters. 51 rows written, store unchanged at
   28,752 (+120 bytes), 8 honestly left three-element. **The standing rule:** mutation is for a
   *superseding first read* only, never a re-run over an already-read row; the append-only
   emitter stays the default path.
6. **The lyric ceilings are not a backlog** — 91 coherence-refused, 268 mood / 390 themes
   unclassifiable (LIMITATIONS §8). Don't "fix" them by loosening a gate.
7. **`mc` ships but no client reads it** (the UI uses the shard's per-member `c`). Either wire it
   or decide it's redundant — a payload field nothing consumes is weight.
8. ~~culture.css epoch~~ RESOLVED (2026-09-21): the stylesheet carries its own `?v=` epoch by design; the commit that last changed culture.css stamped `v=165`, so it is current, not drifted.
9. **Stale in-code comments in `build-data.js`** still quote mb-lineups at 1,001 bands / 4,633
   members (it is 1,061 / 4,919). Measure the file, don't quote the comment.
10. **Gender-glyph coverage is at a curation ceiling, not a crawl fault** — for all 18 relevant
    new bands, MusicBrainz's own member relations carry no vocals role to key the lead-vocalist
    rule off. More crawling will not move it.
11. Carried from 2026-08-26: reads campaign continuations (ALBUM_READS.md), long-tail Tier-2/3
    enrichment, template extraction (Phase 5).

## (superseded) Status snapshot — 2026-08-26 (grounding-audit refresh)

**Shipped since 2026-08-13** (detail in ALBUM_READS.md batch logs + ARCHITECTURE.md §8):
reads corpus grown to **15,019 entries** (~1.4k Fable-tier close reads + 351 footnotes) via
whole-catalog campaigns (Rammstein, Slayer, Ling tosite sigure, Northlane, and others);
album liners/arcs/gists + artist-level portraits at 155 `portraits.js` entries (frontal-read
convention + gist rules hardened in ALBUM_READS.md); vocals at 2,205 artists; genre taxonomy
v2 live; `img.fuad.au` edge image proxy wired (HUB.md); hi-res artist images in Explore.

**Open queue:** reads campaign continuations per ALBUM_READS.md; themes/tells derivation
backlog for recent read waves; Slayer/remaining album+artist cascades; long-tail Tier-2/3
enrichment; Stories restructure; template extraction (Phase 5). Cross-app snapshot:
`/STATUS.md`; scale numbers: `/STATS.md`.

## (superseded) Status snapshot — 2026-08-13 (the current open queue; phases below remain reference)

**Shipped 2026-08-12→13 (this wave):** album-read STANDALONE-SOLID doctrine + GIST recipe
(ALBUM_READS.md is the spec of record) — Fable syntheses frontal on 9 albums (`linerPrev`/
`arcPrev` hold the earlier reads behind the flick; `note2` footnote slot); reads corpus
731 fable / 179 footnotes / 706 themed (top20c+top10d+top10e sweeps; top10e themes/tells DEFERRED — run batch-top10e through .dtmp/themerun next session); Liked: parquet audio-DNA
second pass (3,171/3,592 ids) + `ROTATION_LIKED_AUDIO_X` + `ROTATION_LIKED_VX` sidecars +
vocals wave 1 (113 verified) + chips grammar fixed (UA button-fill bug) + hover polish;
Overview catalogue stats row + seen-live share (25%) + decades→Explore deep-link; Stories
scroll-weighted rail; search order Artists→Albums→Songs; nav no-wrap; NON_ARTISTS ingest
drop (81 entities); ~30 live-title variant folds + Tattoo→Kagerou.

**Open queue (new):**
- Vocals wave 2 (next 400 liked-only artists by row coverage; ~1,200 rows recoverable).
- Liked-artist GENRE enrichment (~1.7k liked-only artists lack famId — same chain as the
  corpus: lastfm tags → vote).
- Album-read remediation Phase 2 (the ~95 pre-doctrine gists, per the GIST recipe) +
  Phase 1 arc backfill (68 arc-less entries). Mezzanine alternate face awaiting verdict.
- No-sibling live-title renames (~25) + parked ambiguous entities (The Dark.FM etc.).

## (superseded) Status snapshot — 2026-08-12 (phases below remain reference)

**Shipped through 2026-08-12** (feature detail in ARCHITECTURE.md §8 "2026-08 wave"): fable-read
corpus 588 reads / 161 footnotes / 573 themed with the `fvr` 2.3/2.2 revision scheme; vocals
dimension + glyph badge + Explore filter; Explore themes(AND)/decade/chart-filter wiring +
16/32/64; Liked songs view; Time selection⇄scrub mirror; Reactivated pins ledger + wrong-entity
guards (tmExclude/bio/tags/clearImage — Bleach, LiSA); NIN Home inverted-fold fix + fold-audit
tool; New This Month canonical resolution; needle-drop fallback on mini artist pages; setlist
refresh (153 gigs).

**Open, in order:**
1. **Genre taxonomy v2 — ✅ SHIPPED 2026-08-13** (commits 2c7846a → 85fc9c7): 15-family
   weighted-vote taxonomy live; adjudication wave (34 verified corrections); colour contract
   enforced (artist hue = family anchor ±10° jitter); dominant-genre filtering (`fm`
   memberships + `sq` qualifying subs — Explore + Overview map switched; 2,570 artists lost
   stray memberships). Original approved spec follows for reference.
   15 slots: Heavy/Doom/Gothic split from Thrash/Death; Metalcore/Nu; Prog Metal/Rock;
   Shoegaze/Grunge; Punk/Hardcore (incl. post-hardcore); Alternative/Indie (incl. post-punk);
   Industrial/DH/Hyperpop/Noise; Electronic/DnB (incl. trip-hop); Hip-Hop/Rap; Pop; Jazz;
   Classical; **Score/Games & Film (new split)**; Other. Country/scene stays orthogonal.
   Mechanics: 3-source weighted voting (last.fm counts + Spotify genres + Discogs styles),
   word-boundary patterns (no substring traps: Zheani via "trap metal"), no first-match order
   bugs (Polyphia via metal$), coordinated hue + id migration across liked-meta familyIds,
   filter-index, Sound Map, Culture pulse.
2. **Vocals campaign** — DONE through wave 5 (2026-08-18): research waves with library-track
   disambiguation context → independent verification → merge; vocals.json at 2,204 artists;
   Explore without-data 3,814 → 2,144 (sub-12-play tail + the MB-lineup weekly cron keeps
   nibbling). Owner-verdict lane (highest authority) settles acts Fuad knows firsthand;
   permanently-unclassifiable keys (rotating game-music umbrellas, cover-series, non-act
   uploads) are excluded from future target pools. Wave 6 over the tail optional — same recipe.
3. **Fold-ledger follow-ups** — sub-10-play singles tail (~928 candidates) unabsorbed;
   sub-5-play tracks unswept; 1,112 preview-sweep no-hits.
4. **Parked** (Fuad-pinned): tempo/metronome (TEMPO-ROADMAP.local.md); NRC/valence accuracy
   audit + "What the words say" module revival; Overview expanding readers proposal;
   Sound-DNA drag-region filter; Live tab cache refresh (M3); v2.2 reads depth revisit
   (the fvr target list).

---

## ⓪ ROLLOUT PHASES — 2026-07-07 (the current master plan)

> Distilled from AUDIT-2026-07.md Part II. This supersedes all earlier orderings in this file
> (the M-modules and section §③ remain as reference detail for individual items). Rule:
> phases 0–2 before new weight; the template (phase 5) is the destination, so every phase
> is built template-aware (no new hardcoded `fuadex`/TZ/paths).

### Phase 0 · Platform hardening — perf + resilience — ✅ MOSTLY SHIPPED 2026-07-07
The site's biggest UX cost and its only critical SPOF, plus cheap de-bloat. All of it is
also template prep. **Net cold-first-paint win: −700 KB gz (Babel gone) − ~445 KB gz
(music-data split) + no in-browser compile.**
1. ✅ **CI precompile** — `stage-site.js` babel-transforms `.jsx` → `.js` in `_site/` only,
   gated on `apps.json "precompile":true`; local authoring stays buildless. Verified: staged
   site renders full Overview in headless Edge. Babel gone from prod (~700 KB gz + compile).
2. ✅ **Self-host runtime** — react + react-dom vendored (byte-identical to unpkg, SRI-verified);
   prod has no third-party runtime dependency. Babel is dev-only. React 18.3.1 UMD is the final
   UMD release (19 dropped UMD) → pin is permanent.
3. ✅ **music-data split** — `music-core.js` (~2.1 MB gz, was 3.5 MB) loaded with `defer` +
   `music-rest.js` injected after first mount by `rotation-app`, merges into `window.ROTATION`.
   **2026-07-18: ARTIST_X split** — 11 heavy per-artist fields (bio, wd, members, topTracks,
   topAlbums, similar, similarNames, styles, discogsGenres, spotGenres, origin) moved into
   `ARTIST_X` in rest, folded back onto the same record objects before `_restLoaded` flips.
   Both `music-core.js` and `live-data.js` load with `defer` so the boot placeholder paints
   immediately. Defensive: deferred keys stubbed empty, `EXPLORE_N` in core, non-Overview views
   gated behind `restReady` (mount fresh once ready), map band gated too, Node consumers load both.
4. ✅ **TourMap render fix** — imperative pan (no setState/frame) + memoized land/dots/routes;
   a pan now only updates the `<g>` transform. *(MapView same-idiom audit still open — it uses
   a similar pattern; do when Map is next touched.)*
5. ⏸ **De-bloat — measured, mostly not worth it:** the cover-URL prefix table saves only
   **~10 KB gz** (gzip already dedupes the repeated `https://i.scdn.co/image/` prefixes — the
   audit's "~500 KB" was a raw-byte miscalc), so **skipped**. ✅ **blurb-demo.js retired
   (2026-07-18)** — all reads folded into llm-about.js (now 15,018 entries, one entry per line).
   `instrumentals.js` ships with 351 keys.
6. **Resilience:** ✅ last.fm bio attribution line · ✅ global `prefers-reduced-motion` block ·
   ✅ **spotify-insights/tm-tour lazy loaders have `onerror` fail-opens (2026-07-18)** ·
   ✅ **unknown hash renders a not-found card** · ✅ **book vendor failure shows a message** ·
   ✅ **stage-site.js hard-fails on missing files always** (not only CI) ·
   ✅ **build-data readable FATAL if fuadex.csv absent**.
   ⏳ **ListenBrainz mirror — needs Fuad** (his LB account + token; one-time import). ⏳ **Vendor
   fonts — deferred** (cosmetic-only failure mode, ~15 woff2 files; low priority vs the SPOF,
   which is already fixed).

### Phase 1 · Dynamism kernel — ✅ SHIPPED 2026-07-07 (two small remainders)
1. ✅ **`day-series.js`** (7 KB gz — flat per-day play counts): the Overview stat strip's
   avg/day, heaviest-day and share-of-history recompute for the active date filter (year scrub
   or calendar day/week/month). Verified: window math matches TOTALS.topDay; `#overview/y=2019`
   → avg/day 50.4, 5.8% of plays, heaviest 464.
2. ✅ **avg/day + share follow the map place/genre filter too** — the map already reports the
   fully place×genre×year-filtered count (`fStats.plays`), folded with day-series via a `slice`
   flag (a pure time filter keeps the exact day-series total; a place/genre slice uses the map's
   count). Verified: `#overview/f=5` (Japanese) → avg/day 3.9, 6.3% of all plays. **This closes
   the gap Fuad flagged** — no `day × family` matrix needed after all (fStats already carries
   the slice count for place, family AND subgenre).
4. ✅ **URL state** — Overview date filter + **map genre/mode** (`#overview/y=2019`,
   `p=month~2019-06`, `f=5`, `s=<sub>`, `md=country`) and Shelves mode/lens (`#shelves/l=mood`,
   `m=wrap`) serialize into the hash and restore on load, like Explore.
3b. ✅ **Per-day-hour → heatmap** tandem was **already live** (stale note corrected).

**Two small remainders (lower value now that the headline stats react — deferred, not blocking):**
- **Heaviest-day per slice** — the one stat still time-scoped only (reads lifetime under a
  place/genre-only filter). Making it place/genre-specific needs a per-day × place/family export
  (heavy, days×places ≈ 300 KB gz) for one stat — not worth it yet.
- **Map *dots* re-weight by a calendar day** (per-day geography export) + **place-selection URL
  state** (needs geo-load coordination). Both nice-to-haves; neither blocks the dynamism goal.

### Phase 2 · Content quality pass (~1–2 sessions) — IN PROGRESS
1. ✅ **Taste-standouts tightened** (2026-07-07): "In your rotation, this track is…" → "Next to
   everything you play, it's…" with gate ≥85/≤15 (from 72/28), comparative wording ("more
   danceable than 96%"), capped at 3, hides when nothing clears the bar. Also fixed the adjacent
   **"Where it sits"** module — it now flips direction below the median ("more mellow than 90%"
   instead of the misleading "more intense than 10%"). Verified on deadmau5 – Maths.
2. **llm-about ops**:
   - ✅ **Promotion queue automated** (`llm-about-promotions.js`, 2026-07-07): lists the top-N
     played tracks missing the Sonnet/Opus tier and diffs a snapshot to show which tracks
     NEWLY climbed in ("promotions that happened"). Writes `../../.sptmp/llm-promo-queue.json`
     (backlog + haiku context) for the **local Claude read pass** — the read *text* can't be
     scripted, but the work list now is. First run: 728/1000 covered, **272 backlog**.
     Re-run after scrobbles accrue; process the queue locally; the snapshot advances.
   - Still to do: run the backlog through Claude on real lyrics · 5% spot-check-vs-lyrics as
     the batch norm · style gate (no "explores themes of…") · shard the file when it next grows.
   - **⏳ FABLE INTERPRETATION ANALYSIS — IN PROGRESS, circle back (Fuad, 2026-07-07).** Fuad wants
     to generate lyric "what-it's-about" reads with **Fable 5** and weigh it against Opus.
     **Token finding (measured on the existing bake-off):** token use is a **wash** — the task is
     input-dominated (~253 tok/track of lyrics, *identical* for both models) and outputs are
     near-equal (Opus ~34 vs Fable ~35 tok/read on the 9-track overlap; input:output ≈ 7:1, ~88%
     input). So it's a **pricing + quality** call, NOT an efficiency one. Caveat: the bake-off
     Fable run used **direct generation, no extended thinking** — turning thinking on would add
     output tokens for harder lyrics.
     **Assets already in `../../.sptmp`:** `bakeoff-batch.json` (40 tracks + lyrics),
     `bakeoff-out-{fable,opus,sonnet,haiku}.json`, `gen-fable.js` (Fable gen script),
     `blurb-fable-candidates.md`, `compare-bakeoff.py`.
     **Next step when we circle back:** run a fresh Fable pass on a slice of the 270-track
     promotion backlog (real, Fuad-relevant tracks) for a head-to-head QUALITY comparison vs
     Opus/Sonnet, then decide the model for the pipeline going forward. (Quality on the bake-off
     sample looked comparable to Opus — concise, faithful.)
   - **✅ Fable dual-tier reads SHIPPING (2026-07-07):** 52 tracks with fable / 50 dual-tier —
     the top-30 played lyric tracks + the 20 hardest from the gen-fable divergence queue
     (`.sptmp/fable-hard20.json`, commit 5d462f4; Dear Diary gained a lockdown-journal layer
     in e32f7b4). Remaining queue: `blurb-fable-candidates.md` ranks ~85 more with mean ≤0.06.
     Original note: top-30 played lyric tracks carry
     `fable` (plain what-it's-about) + `fableDeep` (close-reading) in `llm-about.js`, rendered
     on TrackView as a Fable flick button + an **Info / Interpretation toggle** at the
     What-it's-about module's top right (`BlurbSwitcher`, commits 1d6a0a3 + 407f50a). Fuad's
     verdict on the reads: keep both tiers — the deep read is the differentiator.
     **Convention going forward: a "Fable promotion" = both tiers.** Instrumentals and
     tracks without archive lyrics are skipped (4 Ghosts I, Maths, Tsunami (11:11), Xen…).
     Also **unshadowed the bake-off reads**: llm-about entries used to hide blurb-demo's
     richer sets — the 8 affected tracks (incl. La Mer + Intimate Alien Fable one-liners)
     are folded into llm-about now. Workshop lists: `.sptmp/fable-top10.json`,
     `.sptmp/fable-next20.json` (+ `verify-lamer2.js` cache-proof pane check harness).

**⏸ PARKED — rest of Phase 2 (2026-07-07). Items 3–5 are GATED on the design deliberations
below (LIMITATIONS §6b) — decide the layout/structure BEFORE building:**
3. **Surface the text layer**: "read of the day" insight provider on Overview + 📖 marker on
   track rows that have reads; blurb coverage meter. *(Highest-visibility of the parked lot —
   the reads are invisible until you open a track page.)* **⚠ GATED on rearranging the Overview**
   (it's already dense — decide where the module goes first).
4. Honesty notes: "no audio data" line where radar/quadrant cards silently vanish. **⚠ needs a
   deliberate implementation** (reads as data, not an error), not a quick line.
5. Rework "Where to dig" + "Your portrait" (greenlit A4) — or hold for the era card (Phase 3.4,
   which is designed to absorb "Your portrait").
6. ✅ **blurb-demo.js retired (2026-07-18)** — all reads folded into llm-about.js (15,018
   entries; one-entry-per-line format). `instrumentals.js` (351 keys) deployed alongside.
7. Run the 270-track actionable promotion backlog locally through Claude. *(Not gated.)*

### 📈 Reads data file — scaling note (2026-07-10, updated 2026-07-18)
The "what it's about" reads (haiku/sonnet/opus/web + fable/fableDeep in `llm-about.js`; Genius
excerpts in `genius-about-lazy.js`) are **already isolated, lazy-loaded, and out of the main
bundle** — they download only when a track/artist "about" view opens, then cache. So the reads
can grow freely without touching first paint. Intent (Fuad, 2026-07-10): **grow Sonnet/Opus to
cover as many songs as possible.**

**Wave status (2026-07-18):** Wave A (≥5 plays) is effectively done. Wave B (3–4 plays, ~2.2k
tracks) and Wave C (=2 plays, ~3.5k tracks) remain gated pending corpus scale decisions.
Liner-notes redo, crossovers (paused), and C→B taxonomy consolidation (waits for corpus scale)
remain open.

Measured 2026-07-10: `llm-about.js` raw 3.53 MB → **brotli ~0.90 MB** over the wire (GitHub Pages
serves brotli; compresses only ~3.9× — unique prose). +3,876 haiku-only tail ≈ **~1.05 MB brotli**.

**Do NOT hash-shard "loaded-together"** — same bytes + more round-trips = strictly worse on
mobile/travel (latency, not bandwidth, is the constraint there). Decided against for now.

**Future escape hatch when it gets big (exciting idea, deferred): access-aligned, load-on-demand
sharding.** Shard the reads by **artist** (hash of artist id → bucket file), and each page fetches
**only the shard(s) holding its songs** — a mobile user opening one artist pulls ~1/Nth of the
data instead of the whole file. Cost: build emits N deterministic bucket files; a runtime
per-bucket fetch cache keyed by artist; every read surface (artist page, TrackView, search,
stories) must handle "bucket not loaded yet." Only worth it once the reads cross **~1.5 MB brotli
transferred** — at ~1 MB, a single lazy file is the *most* mobile-friendly option (one request).
Cheaper interim lever if fluidity is wanted sooner: idle-prefetch `llm-about.js` after first paint
(or on artist-list hover) so the cache is warm before the user taps in.

### ✎ Design deliberations — DECIDE BEFORE BUILDING (Fuad, 2026-07-07; full text in LIMITATIONS §6b)
- **Overview rearrangement** — it's dense; decide the layout before adding the read-of-the-day /
  surfacing modules (Phase 2 items 3–5 wait on this).
- **Stories → a "quasi-book"** — Stories is getting large (~30 cards). It's fine to keep adding,
  but it wants a **restructure** (chapters / table-of-contents / paging, a real reading
  experience) rather than one long feed. Do this thinking before piling on more cards — and the
  Phase-3 artist-page strips (below) pair with it.

### 🔧 Loose UX fixes shipped this session (2026-07-07, not tied to a phase)
- ✅ **Lyric-gap fill (2026-07-08)** — read coverage to 80%/78% of top-500/1000 (7,156).
  Symmetric archive rematch (fixed asymmetric-parenthetical bug) recovered 54 vs 7; **33** dug
  reads processed via haiku/sonnet/opus subagents (multi-tier), **28** src:web reads for
  post-archive modern tracks, **3** classics upgraded web→multi-tier (Wolf Moon, Be Quiet and
  Drive, NIN Burning Bright). Rule: archive lyrics → 3-model tiers; recent → web research.
- ✅ **Thematic song search (2026-07-08)** — SearchOverlay gained a **Names / Themes** toggle;
  Themes mode scans the llm-about blurbs (~7k tracks, already deployed) for what songs are
  ABOUT, matching the query, ranking a whole-word hit over a substring then by plays, joining
  to a slug→track map for display. Zero new data/backend — pure client-side over shipped
  reads. "betrayal" → Hit the Floor/In the End; "isolation" → Wish/Dear Diary; "defiance" →
  Let Me Hear You Scream. (This was the "screams power" ask — the keyword tier; semantic/
  embeddings tier remains a future upgrade.)
- ✅ **Artist-page flow drill now scopes Top tracks + Sound DNA** — clicking an album in
  "How they played out" filters the track list to that album (with a ✕ to clear) and
  recomputes the DNA radar as the mean of the album's per-track features (track-audio
  lazy-loads; honest "n/m tracks measured"; solid = album, dashed = artist). This was
  Fuad's actual flowmap-reactivity ask — the Overview-level reactivity list stays PROPOSED.
- ✅ Album back-button now goes UP to the album's artist ("← Nine Inch Nails"), not out to Explore.
- ✅ Artist page gained a **Needle Drop** button (plays the most-played track that has a preview).
- ✅ Fixed the **Overview map-band row-shift on genre filter** — the taste-flow streamgraph grew
  with its series count (families vs a genre's subgenres), inflating grid row 1 and shoving the
  deepest-places/stats/calendar row down. Pinned the flow height (`fixedH`) in the map band.
- ✅ **Explore "load more" unified with the 8/16/24/32 count buttons** — visible count = base
  (button) + extra (load-more, +24/click, can exceed 32); buttons set the base and reset the
  expansion (reversible); now works for artists too; pool fetches `visN + 40` lookahead. *(Load-
  more step is +24 — trivially tunable if Fuad wants bigger/smaller jumps.)*

### Phase 3 · The sessions layer — ✅ COMPLETE 2026-07-07 (pure CSV, all live)
1. ✅ **Session reconstruction** (>30-min gap) + **album front-to-back** → INSIGHTS.SESSIONS
   (25,496 sessions, median 7; 437-track/13.6h longest; Machine Head *Blackening* 68× front-to-
   back). Stories "How you listen" + album-page "N× front-to-back" badge (byAlbum, 733 albums).
2. ✅ **Segue graph** — within-session X→Y, cross-artist rituals ranked first (Spider-Verse
   soundtrack chains, Trent Reznor→Santaolalla). Stories "What follows what".
3. ✅ **Personal seasonality** — month-of-year, ≥2-yr artists (Viagra Boys 92% May–Jul, Aimer
   86% Dec–Feb). Stories "Music for a season". *(Shelves lens still open — see below.)*
4. ✅ **Era auto-segmentation** — change-point (binary segmentation) on monthly genre-family mix
   → 5 chapters w/ boundaries + shift diffs (thrash→electronic pivot→metalcore takeover). Stories
   "The chapters of your taste". *(Absorbing "Your portrait" on Overview still open.)*
5. ✅ **Obsession lifecycle** — trajectory classes (flameout/perennial/slow-burn) + predictive
   "burning now" (flare% = recent share of all-time plays; Ninajirachi 88%, Chalk 100%). Stories
   "The shape of an obsession".

**Phase 3 follow-ups (small, deferred):** seasonality Shelves lens · move the era timeline into
the Overview "Your portrait" slot · a per-artist-page segue/lifecycle strip · surface these on
the artist page (currently Stories-only).

### Phase 4 · External enrichment expansions (data-PC / API sessions, cherry-pick order)
MB full dump: cover-of + work language via 39k ISRCs (approved) · Wikipedia pageviews
momentum join ("you were early") · ListenBrainz Fresh-Releases feed ("new records from
artists you play") · dig-list generator (weekly five-records card) · collab-graph shipping
(5.7k edges cached) · lyrical twins (embeddings cached) · JP lyric-DB retry for the 8
offline NONEs · "Mood over the years" into Stories (parked candidate) · wrapped mode +
share cards (parked, Fuad's call).

**◆ Tier-2/3 long-tail enrichment (Fuad idea 2026-07-07) — make the tail first-class.**
Today only the EXPLORE universe (~4,064 artists = 90.3% of plays) carries genre/geo metadata,
so place/genre slice stats undercount and the long tail is invisible in filters (LIMITATIONS
§1). Idea: derive **tiered, load-on-request** data for the *full* played tail (every artist ≥3
plays, ~30k):
- **Tier 2** — a compact per-artist `{familyIdx, country, plays}` for the whole tail
  (~30k × a few bytes ≈ 150–250 KB gz), lazy-loaded only when a filter needs exactness or the
  user opts into "include the long tail". Makes place/genre avg/day + share + heaviest **exact**,
  and lets the tail appear in Explore/map results. This is the direct fix for LIMITATIONS §1.
- **Tier 3** — richer per-tail-artist detail (top tracks/albums, tags, similar) fetched
  per-artist on demand (like `artist-detail.js` already does for long-tail artist pages) —
  extend that pattern so ANY played artist has a real page, not just the top 400.
Design notes: keep it **behind a toggle/opt-in** so first paint never pays for it; build it
from data already in the CSV + tag caches (no new API); size-gate each tier (build-data prints
sizes). Sequence after the Phase 3 sessions layer. A neat "richer on request" win, not urgent.

**◆ Phase 4+ · INSIGHT EXPANSIONS (Fable proposal, accepted for the roadmap 2026-07-07).**
The market gap Rotation already owns is *derived narrative* (sessions, eras, obsessions, reads)
vs. everyone else's mirrored charts. These deepen that moat; ranked by insight-per-effort, and
the top three run **entirely on data already in the repo** (no new API risk):
1. **Discovery genealogy** — *"how did I get here?"* Every artist has a first-play date and
   SESSIONS knows what surrounded it → infer who introduced whom ("found Ocean Grove 3/2021,
   in a session that started with Northlane"), chainable into a family tree of taste. Gives
   the eras story its missing *causal* layer. No platform on the market derives this. (cheap)
2. **Lyrical diet** — *"what do I listen ABOUT?"* Aggregate the interpretive corpus (~7k haiku
   gists + 52 Fable reads) into theme shares — self-liberation vs broken trust vs grief vs
   defiance — and track the mix across eras/calendar (did the trust-betrayal cluster spike in
   a given year?). Uniquely possible here: nobody else has interpretations. (cheap)
3. **Taste fingerprint** — *"why do I like what I like?"* Distill audio features into explicit
   sweet-spot bands (energy/valence/tempo/keys/modes), show it as a fingerprint, then score
   any album page against it ("89% inside your comfort zone; the outliers are…"). Obscurify
   gestures at this; 315k scrobbles can do it properly. (cheap-ish)
4. **Time features** (one data pass covers all): **On this day** (what you were obsessed with
   on this date in 2013/2017/2021 — a daily reason to return) · **Dormant favorites / time
   capsule** (>200 plays, zero in 3 years → "worth a revisit"; seasonality can *predict*
   returns: "Type O is a November artist for you — it's October") · **Year permalinks**
   (`#/year/2019` as a full wrapped page, shareable any day of the year). (cheap)
5. **Gig effect** (needs setlist.fm): join GIGS × scrobbles — how a concert bends the
   play-curve before/after; which songs you heard live before you loved them.
6. **Share cards** — any insight rendered to PNG (canvas/SVG). Wrapped's genius was the cards,
   not the stats; portability is how better insights actually beat incumbents. (moderate;
   overlaps the parked "wrapped mode" above.)
**Anti-goals (deliberate):** no social/accounts (breaks static architecture, little insight),
no general rec engine (post-2026 Spotify API too fragile — recommend from the user's OWN
dormant/adjacent catalogue instead = dig-list done right), no real-time anything.


**◆ PROPOSED — flowmap-reactive modules + page expansions (Fable analysis 2026-07-07; Fuad to pick):**
*What else could react to the map/genre/place selection* (today: avg/day, share, heaviest-day-time,
dots, flow, subgenres, places react): **(a) Top artists strip** — cheap (EXPLORE carries family/place
per artist; client-side filter). **(b) Sound DNA radar** — cheap for genre/place (mean AUDIO features
over the filtered artist set); date slices only at year granularity. **(c) Top tracks** — moderate
(tracks inherit the artist's family/place via media-index join; honest label needed: 'tracks BY
artists in this slice'); per-track date filtering limited to the year series. **(d) Hour heatmap /
(e) discovery timeline per slice** — need new day x family exports (heavy; defer). Recommend a+b
first, c behind the inheritance caveat. All inherit the EXPLORE-universe caveat (90.3% of plays).
*Artist-page candidates:* segue partners strip ('what follows this artist') · seasonality chip ·
lifecycle sparkline + class · discovery genealogy line ('found via X, led to Y') · era membership ·
gig effect · dormancy status. *Album-page:* aggregate sound DNA from track features · lyrical-theme
chips rolled up from track reads · listening-arc sparkline (first->peak->now) · front-to-back score
(shipped) context · similar albums. *Track-page:* segue neighbours · first-heard story (date + what
surrounded it) · time-of-day bias · era membership.
*Upward convergence (tracks -> albums -> artists):* NOT crazy — it's a build-data rollup, the data
already exists (track-audio features, llm-about/genius themes). Moderate difficulty: the cost is
page real estate + honest denominators ('7/12 tracks have reads'), not computation. Phase it:
album DNA + theme chips first, artist lyrical diet second (pairs with Phase 4+ item 2).

**◆ Fable difficult-queue status (2026-07-07):** near-disjoint tier (mean ≤0.03) **cleared**
(14/14). Strong-disagreement tier (≤0.06): 24/109 done → **85 remaining** (next up: Why Try,
Sky is Over, Delete Rewind, Blood for Blood, Hacker, Angry Inch, Dystopia…). Broader ≤0.10
band: 378 more. Caveat: divergence is only measurable on the ~1,005 batch-pool songs with all
three reads — the 270-track promotion backlog is separate, unscored material.

### Phase 5 · THE TEMPLATE — "Rotation for anyone" (open-source, ~3–4 sessions)
The packaging plan (expands M6; every earlier phase feeds it):
1. **Extract `rotation-template`** (new public repo): code only — build-data.js, sync
   scripts, enrichers, JSX, workflows, stage-site. **Excluded**: fuadex.csv, every cache,
   gigs*, llm-about/genius-*/blurb data, tweaks state. License: MIT.
2. **`config.json`**: `{ lastfmUser, displayName, tz, timezoneOffsetHours, markets[],
   families{} (hue taxonomy, shipped as overridable default), accent }` — de-hardcode
   build-data.js / sync-csv.js / sync-live.js / enrich-* against it. CI reads the username
   from config, the key from a repo secret.
3. **Capability levels, documented honestly** (the fork works at every level):
   - **L0 — last.fm key only**: full core site (scrobbles, genres, bios, insights, stories,
     explore, calendar, shelves w/ generative covers).
   - **L1 — free keyless**: MusicBrainz, Wikidata, Cover Art Archive, iTunes fallback
     (origins, family trees, lifespans, real covers).
   - **L2 — keyed APIs**: Discogs, Ticketmaster, setlist.fm (styles, tours, gigs).
   - **L3 — bring your own local datasets**: Spotify catalogue data + lyrics data (audio DNA,
     previews, lyrics-derived layers) — power users only; everything degrades without.
   - **Blurb pipeline ships as scripts** (bring-your-own-LLM-key), never as data.
4. **Setup path** (the README of the template): fork → add `LASTFM_API_KEY` secret → edit
   config.json → enable Actions + Pages → first build backfills the full scrobble history
   (sync-csv full mode) → site live. Plus `node setup.js` interactive wizard (writes config,
   validates the key, kicks the first workflow) as the friendly front door.
5. **Verification**: create a throwaway last.fm account / borrow a friend's, run the fork
   end-to-end, fix what breaks (the real test of every hardcode found).
6. **Legal hygiene baked in**: no Genius excerpts in the template · lyric text never stored ·
   attribution lines required · data-source ToS summary in the docs.
7. Distribution: GitHub topic tags, a screenshots-heavy README (reuse rotation/README.md),
   optionally a Show HN / r/lastfm post when stable. Monetization stays as judged (M6):
   Sponsors link at most.

**Decision points for Fuad along the way:** ✅ **PWA SHIPPED 2026-07-18** (manifest +
sw.js tiered cache + icons; cache epoch = staged-content digest) · wrapped mode/share cards
(parked) · template repo name + go-public timing · whether fuad.au itself converts to
consume config.json (recommended — it makes the personal site the template's first tester).

---

## ⓪ Status snapshot — 2026-07-05 (END OF SESSION — read §1g for the open queue)

> **2026-07-05 (late) shipped, in order:** Genius language layer · pins.json · Wikidata
> (cache + LINEUPS + artist-page Family-tree) · language arc · Gigs page (+ gigs-manual.json
> corrections layer, 132 shows) · seen-live (artist card + 🎤 track rows + purple header badge) ·
> NRC sentiment ("sounds happy / reads dark" + track mood badge + emotional weather arc & NOW
> module) · THEMES layer ("what it's about", 18-anchor multilingual embeddings + Stories card +
> album roll-ups) · Genius About blurbs (meaning-only excerpts, top-2000) · two QoL rounds
> (pulse row + This-week/Streak/On-repeat, breadcrumbs, calendar bottom-sheet, calendar×map
> month filter, artist page width 1540). **ML env** lives in `../../.sptmp/mlenv`
> (torch/transformers/sentence-transformers); Genius pipeline scripts in `../../.sptmp/`.

## (superseded) Status snapshot — 2026-07-05 (evening)

> **2026-07-04 update:** second layout pass shipped (one-row Overview pulse, 3:3:2 map band
> w/ places+calendar row 2, Explore 6-col genre grid, artist page: metrics-under-radar +
> Sounds-like in row 2, centered bottom pair). Full grounding audit + forward plan written to
> **AUDIT-2026-07.md** (perf priorities: CI precompile → music-data split; API deltas:
> Spotify Feb-2026 tightening, ListenBrainz/Odesli/Wikimedia-pageviews adopted as candidates).

**Latest PC/layout pass shipped:** Overview command centre finalised (compact calendar in the
pulse row; full map band at 2:3, height-matched, one legend, clear-filters button, results
list⇄grid; stats under the flow & **filter-reactive** hours/artists). Artist page recomposed
(bio → DNA-left-half+tracks+albums → sounds-like/timeline/family-tree; albums covers⇄list;
sounds-like 8/16 + by-sound 8/16/24). Calendar gained a **vertical Rhythm clock** (moved from
Explore). Explore reflowed (sort row + mood-arc below the module; **2×6 genre grid**,
scrollable). **Subgenre spelling variants merged** (`SUB_CANON`). Lyrics dataset (`archive_genius.zip`)
is local + gitignored, ready to ingest.

---

## (earlier) Status snapshot — 2026-07-05

### Shipped (see ARCHITECTURE §8 for details)
Platform: prod React · error boundary · CI-built Pages deploys w/ smoke gate + auto-retry +
post-deploy CSV persist · weekly enrichment (build-first fix) · headless screenshot + overflow
audit tooling. **Data**: kept artists 200→400 · covers 17.7k base + ~2.9k recovered (fuzzy +
CAA + iTunes + 462 name-corroborated artists) · total_tracks (19k albums) · **39k ISRCs** ·
34.5k preview hashes · 5.7k collab edges · unplayed-LP diff (6.5k) · LIFESPAN insights ·
MB origins search-fallback. **Features**: Shelves V1+V2+V3 complete (spines/lenses/needle
drop/shrinkwrap/drag-pan) · 30-s previews on TrackView w/ iTunes fallback · Stories chapters +
scrollspy TOC + deep links + fresh dots + 2-col PC magazine · Overview command centre (bento,
12-artist wall, calendar rail, FULL map in 3:2 grid, Map tab retired) · Artist PC 3-col
composition · Explore 10/20/40 window · mini-page track/album links · `#calendar/day` +
`#stories/x` deep links.

### Open — build queue (rough order)
0. ~~Rhythm clock Explore → Calendar~~ ✅ DONE — now a `ClockCard` (all-time + per-year) at the
   bottom of Calendar; the clock-cell *filter* was retired from Explore.
0b. Overview command centre finalised: calendar in the pulse row's top-right (cross-filters the
   full-width map band below); lifetime stats one row under the map; Top Artists dissolved into
   the map Results (list⇄grid). Calendar day/week filters the *Results* (calendar-detail); the
   map *dots* still need a per-day geography export (item 5).
1. ~~Genius lyrics ingest — language layer~~ ✅ **SHIPPED** (`.sptmp/genius-match.py` streams the
   local lyrics dataset → `rotation/genius-lyrics.json`, 25,904 tracks matched, 37 languages;
   `INSIGHTS.LANGUAGE` play-weighted shares/per-year/top-non-EN; "What you listen in" Stories
   card). **Next Genius passes:** per-year language *arc* (streamgraph), themes/sentiment vs
   audio-valence ("sounds happy / reads dark"), lyric stats on the track page, the embeddings
   companion for semantic clustering.

1e. **Language arc + "sounds happy / reads dark" — data-weight assessment (2026-07-05).**
   *Language arc:* ~~~free, needs a card~~ ✅ **SHIPPED** — `LANGUAGE.arc` (per-year non-EN share +
   top-5 non-EN languages' slice) → "How the languages moved" Stories card (reuses `<Spark>`).
   Surfaces the 2015 German spike, 2018 Polish peak, Japanese climbing to ~9.5% by 2025.
   *Sentiment ("sounds happy / reads dark"):* ✅ **SHIPPED** — decided NRC + multilingual.
   `.sptmp/genius-sentiment.py` streams the local lyrics corpus, scores each lyric in its own
   language's NRC EmoLex (space-token for Latin scripts, char n-gram for JA/ZH — no word
   boundaries), emits `genius-mood.json` (25,286 tracks, committed). `INSIGHTS.MOOD` crosses it
   with Spotify per-track valence (`TRACKDATA[5]`) over 18,991 tracks: library sounds 34 / reads
   44; 222 bright-sound/bleak-words (How to Destroy Angels, Rammstein, SOAD), 746 reverse.
   "Sounds happy, reads dark" Stories card. **CJK caveat:** n-gram lexicon match, no context
   model, so JA/ZH are best-effort. **Follow-up:** per-track mood badge on TrackView (data's in
   `genius-mood.json`, just needs a lazy export + render). Original weight note below still holds:
     • *audio valence* ("sounds happy"): already have it **per-artist** (`audio-features.json`,
       3,905 artists, `valence` 0–1). Per-*track* lives in the local
       `spotify-audio-features.parquet` — extractable exactly like `extract-audio.js` does now.
     • *lyric valence* ("reads dark"): **new pass needed.** `genius-lyrics.json` stored only
       `[lang, tag, year, wc, uniq]`, not sentiment. Score the matched lyrics from the local
       `song_lyrics.csv` (a VADER / NRC-VAD lexicon pass in `.sptmp`, English-only to start), emit
       one 0–100 int per track.
   *Weight:* ~25.7 k matched tracks × two small ints → a single lazy file `track-mood.js`
   (~150–400 KB, same pattern as `track-audio.js`). **Well under any need to "dice" the data
   files.** Dicing only becomes relevant if we go per-track *embeddings* or store full lyric text.
   *Insight:* cross the two — high audio valence × low lyric valence = "sounds happy / reads dark"
   (and the inverse); surface the sharpest divergences as a Stories card + a badge on the track
   page. **Open design choices for Fuad:** which lyric-sentiment lexicon (VADER vs NRC-VAD vs a
   small model), and English-only v1 vs multilingual (Polish/German/Japanese need per-lang
   lexicons). Recommend: ship the language arc first (free), then v1 sentiment English-only.

1f. **Deep text layer — status 2026-07-05 (evening).** Also shipped since: per-track mood badge
   (TrackView Sounds-vs-Reads strip, `genius-mood-lazy.js`), 🎤 seen-live on track rows, and
   **MOOD.arc "Emotional weather"** (per-year sounds/reads + dominant lyric emotion — fear ruled
   2010–2025, 2026 flips to trust). **Wikiquote: PINNED by Fuad** — probe verdict: good for
   canonical EN films (Apocalypse Now 37 / Clockwork 36 / Shining 30 quote lines), no page or
   empty for art-house/non-EN (Come and See, Possession, La Haine mis-resolves to "Laraine Day"),
   so it needs strict year/director validation if ever revived. **ML env now local**:
   `../../.sptmp/mlenv` (torch 2.12 CPU + transformers 5.13 + sentence-transformers 5.6);
   emotion transformer validated on transcripts (fixes NRC's Requiem-reads-hopeful failure;
   0.6 s/film). **Direction per Fuad: emotion arcs alone read superficial — go deeper: themes
   ("what it's about"), semantic structure, cross-corpus (lyrics × scripts) correlations.**
   → **SHIPPED same evening:** (a) **THEMES layer** — `.sptmp/genius-themes.py` multilingual
   embeddings × 18-anchor taxonomy → `genius-themes.json` (25,472 tracks) → `INSIGHTS.THEMES`
   + "What it's all about" Stories card (madness&mind 22% and rising, anger/occult fading;
   embeddings cached in `.sptmp/lyric-embs.npy` for lyrical-twins / cross-corpus next).
   (b) **Track blurbs** — `.sptmp/fetch-abouts.py` harvests Genius "About" by song id
   (public endpoint, play-ranked +1000/batch chain) → `genius-about.json` (top 1000: 656
   blurbs, 66%) → lazy `genius-about-lazy.js` → TrackView blurb w/ via-Genius link.
   (c) **Album roll-ups** — lazy `genius-themes-lazy.js`; AlbumView "Mostly about X, with Y".
   Taxonomy rule per Fuad: coarse labels ONLY under graphs/aggregates; per-song = specific text.
   Local-LLM gap-filler (Qwen 1.5B) tested: agrees w/ ground truth on EN, weak PL, hallucinates
   on garbled lyrics — parked as gated EN-only v2 until the Genius chain's real gap is known.
   **NEXT enrichment chain: `python fetch-abouts.py 1000` (needs `.sptmp/genius-ids.json` +
   `track-ranks.json`, both present) then rebuild + commit genius-about.json.**
1g. **OPEN QUEUE — handoff snapshot (2026-07-05 end of session).** Everything below is designed
   and unblocked; ordered roughly by closeness-to-done:
   • **Genius About chain** — top 3,000 fetched as of 2026-07-05 evening (full texts cached in
     `../../.sptmp/genius-about-full.json` so excerpt logic re-derives offline free,
     `python fetch-abouts.py 0`). Continue: `python ../../.sptmp/fetch-abouts.py 1000` →
     rebuild → commit `genius-about.json`. 681 meaning-blurbs shipped / 1,041 context-only
     cached-but-hidden / 1,274 no About. Next per Fuad: once populated, figure out how to
     navigate the trivia-only entries and drill deeper (LLM gap-filler still parked).
   • **Gig corrections awaiting Fuad**: a couple of setlist.fm markings look like stand-ins
     (details in local notes); NO WORDS NEEDED exact May-2025 day; was the
     Haru Nemuri 2026-06-06 ANTIKNOCK show ALSO attended (if so: two entries, drop override);
     venues for Mariko Goto/DHMHTHP/Bleach/Zinchikurandan (≈-dated Tokyo shows). All go in
     `gigs-manual.json` (add/override; month-precision + approx:1 + copySongsFrom supported).
   • **Lyrical twins** — embeddings ALREADY CACHED (`../../.sptmp/lyric-embs.npy` + `lyric-keys.json`,
     25,741 tracks): same-theme/different-sound pairs = cosine-near lyrics × distant audio DNA.
     Pure computation, no re-streaming.
   • **Film themes from synopses + film↔music cross-corpus kinship** — designed: embed Culture's
     OMDb/TMDB plot texts in the SAME anchor space as lyrics (transcripts proven WRONG for themes —
     dialogue ≠ theme); then cross-domain neighbours ("Come and See ↔ your war-metal shelf").
   • **Transformer upgrades** (mlenv ready, validated): re-score lyric mood (v2 genius-mood, fixes
     NRC bag-of-words) ~40 min CPU; film emotional-arc sparklines 20-segment (~1 h) + story-shape
     clustering — was Fable's #1; Fuad called plain arcs superficial, so ship WITH themes, not alone.
   • **Culture texture bundle** (proposed, liked): one pass → `script_texture.js` = per-film arc +
     TF-IDF vocab fingerprint + texture stats (questions/exclaim/profanity/first-F-bomb). Also
     parked ideas: title drops, cliché census (7+-word shared lines), language-of-decades essay.
     LLM blurb gap-filler parked (EN-only + gates); Wikiquote PINNED (needs year/director validation).
   • **Per-day geography export** — the real fix for calendar×map (current: period top-5-artist
     origins only). New build export: per-period place plays → full dot re-weight.
   • **Module reader pattern** (Fuad idea, liked): pulse-row modules click-open an overlay reader
     (Recently played → history, This week → risers, Streak → streak history). Do as ONE component.
   • **Gigs map layer** (coords in gigs.json); **Wikidata follow-ups**: exact formation coords →
     GEOGRAPHY.cityPoints, dissolved/inception → LIFESPAN backfill, P737 influenced-by graph.

1b. ~~**pins.json**~~ ✅ **SHIPPED** — name→forced `{mbid, spotify, discogs}` + `clearStyles`/
   `clearLife` override map, consulted by build-data at read time (and by enrichers going
   forward). Seeded **Bleach** (JP punk ids), **daine** (`clearStyles` → out of the Baroque/Organ
   Style-Atlas row), **Brutus** (`clearLife` → out of the 1966 elders). NOTE the gotcha: pins had
   to be wired at the *actual* read-points — STYLE_ATLAS read `DISCOGS[name]` and LIFESPAN read
   `ORIGINS[name]` directly, bypassing the `stylesOf`/`lifeOf` helpers. Add new offenders here.
1c. ~~**Wikidata**~~ ✅ **SHIPPED** — `enrich-wikidata.js` (keyless batched SPARQL, MBID via P434).
   2,443 mbids → 1,474 matched → `wikidata-cache.json` (committed like the other build caches):
   formation city+coords (P740/P625, 816 artists), country (P495), dissolution (P576), band
   members+gender (P527/P21, 497 artists). **`INSIGHTS.LINEUPS`** = the layer MB can't give (its
   `gender` is null for Groups): 22% of band-listening has women in the lineup, 40/213 bands,
   all-women set + biggest lineups; "Who's in the bands" Stories card. **Unused so far** (cheap
   follow-ups): formation-city coords could sharpen `GEOGRAPHY.cityPoints` (exact vs gazetteer);
   `dissolved`/`inception` could backfill LIFESPAN; `P737 influenced-by` → a future lineage graph.
   **NEW: Wikidata now also on artist pages** — the Family-tree card shows "Formed in {city},
   {year}(–{diss})" + gender-dotted member chips (accent = woman) + Wikidata-only members merged
   in (`wdOf` in build-data; 217/400 kept artists carry it).
1d. ~~**setlist.fm Gigs page**~~ ✅ **SHIPPED** — key `SETLIST_FM_API` in `fuad.au/.env`, user
   `fuadex`. `enrich-gigs.js` → `gigs.json` (88 attended shows, committed like other caches);
   build-data joins → `ROTATION.GIGS` (in-library depth, setlist×rotation overlap, "pre-fan"
   catches). New **Gigs** nav tab (gated on `ROTATION.GIGS`) + GigsView: hero stats, Seen&loved,
   Before-you-were-a-fan, Passed-through, city breakdown, newest-first timeline. **Follow-ups:**
   a proper gigs map layer (coords are in `gigs.json`; only ~7 cities so a bar list ships for now);
   re-run `enrich-gigs.js` to refresh after new shows (not in the daily CI job — manual).
2. **Wrapped mode** — **PARKED by Fuad** (keep for later). share-card PNG test still open.
3. Explore **mood-lens slowness** (bug) · **pins.json enforcement** (Brutus-1966 elder + daine's
   classical Discogs styles still live) · canon-aware coverage census re-run
4. Shelves follow-ups: deep links, tag-source filter, dust (REVISIT), artist-page shrinkwrap
   strip, comp-noise flag (archive query)
5. **Per-day geography export** → calendar rail filters the map/results for real
6. MusicBrainz full-dump stage: cover-of + work language (ISRC joins) · `enrich-wikidata.js`
7. iTunes probe residue ~880 albums · Discogs-dump formats lens · M6 template extraction

### Known data-limited tandems (need a new export)
- Overview calendar day/week filters the map **Results** but not the map **dots** — per-day
  geography export needed.
- Calendar vertical hour-clock: selecting an hour can't yet filter the heatmap (no per-day
  hour-of-day data; only all-time/per-year `CLOCK`/`CLOCK_BY_YEAR` exist). A per-day hourly
  export would unlock both.

### Waiting on Fuad
setlist.fm account + gigs (M2) · Spotify extended-history request (M3) · `residences.json`
(M4 location features) · responsiveness re-test verdicts.

**PINNED — listening-shape layer (Fuad 2026-07-26):** surface WHEN the listening happened,
not just how much — media-index `yearHist` already knows discovery-and-return stories
(Meteora: 28 plays in 2010, 149 in 2023). Fuad wants this as its OWN section, designed
separately — do NOT fold it into portrait gists; gists stay stats-free (ALBUM_READS.md).

---

## ① Audit findings

### A1 · Performance — ✅ largely RESOLVED 2026-07-03 (`06f9f1e`)
- ~~Shipping React development builds~~ → production builds, SRI-pinned (−1.4 MB runtime).
- ~~Dead keys in music-data.js~~ → CONSTELLATION/CLOCK_CUBE/SOUND_BY_YEAR/SUB_FLOW dropped
  (3.74 → 3.52 MB). Further `EXPLORE`/`INSIGHTS` fat-trimming still possible.
- **Open:** in-browser Babel still compiles ~450 KB of JSX per load — *by explicit choice*
  (buildless philosophy; Fuad opted to keep it, 2026-07-03). A `precompile.js` option remains
  on the table if phones ever feel it. ✅ **`defer` on `music-core.js` + `live-data.js`
  (2026-07-18)** — boot placeholder paints immediately before data scripts execute.

### A2 · Repo & operations — ✅ RESOLVED 2026-07-03
- ~~Daily commits of ~19 MB generated JS~~ → **CI-built deploys**: Pages source = "GitHub
  Actions", generated files gitignored, workflow commits only the CSV delta and ships `_site/`
  as an artifact. `smoke.js` gates every deploy.
- ~~Enrichment staleness~~ → `enrich.yml` weekly incremental refresh (last.fm + MusicBrainz).
- ~~Concert data automation~~ → **two lanes live (2026-11)**: weekly `tour.yml` (Ticketmaster,
  Sydney/Berlin) + daily `tokyo-concerts.yml` (concert agent → `data/concerts-tokyo.json`,
  Japan). See `scripts/CONCERTS-README.md` for the deep-research recipe that populated it.

### A3 · Resilience & correctness — mostly resolved
- ~~No error boundary~~ → `<Boundary>` wraps every routed view.
- ~~Explore state unshareable~~ → full slice serialized into the hash. **Map filter state is
  still not in the URL** (mode/focus/year/genre) — do when Map is next touched.
- **Open:** unpkg is a single point of failure (SRI-pinned but availability-coupled). Consider
  self-hosting the three runtime files.
- ~~**Open:** name-ambiguity pins (Bleach-class) are manual — a `pins.json` the enrichers consult
  (name → forced mbid/spotify/discogs id) would make them durable.~~ → **✅ SHIPPED 2026-09-21**
  (`db310bf` + `c2dd66f`). `pins.json` is the durable correction ledger (126 entries / 93 mbid
  pins) and **every** enricher that fetches or joins under an mbid consults it first, as do
  build-data's two mbid-as-identity sites. `enrich-stats.js` abstains by design — it is the raw
  layer pins beat. See ARCHITECTURE §4 "The pin architecture".

### A4 · UX / product
- ~~No favicon/social meta/OG image~~ → shipped 2026-07-03 (favicon.svg + og.png + OG/twitter meta).
- **Overview overhaul — GREENLIT** (Fuad, 2026-07-03) with constraints: **keep current features
  as they are**, except "Where to dig" and "Your portrait" which may be changed/reworked.
  Approved direction: expand/dynamize (risers–fallers strip vs baseline, lately⇄all-time toggle
  on the top wall, story-of-the-day big bento card, live count-up). Any *substantial* change or
  purge of other existing cards → ask first, Fuad reviews.
- **Stories overhaul — SHIPPED 2026-09-21**: nine chapters (Depth & discovery / Years & seasons / The burn / What lasted / Habits & landmarks / People & places / Sound & style / Words & moods / The verdict), 41 sections, The Reading closes the feed; the old 4-chapter scheme is history. Five modules merged or retired in the same arc (Milestones → a Heaviest-days facet · Language drift → Languages · Lyric themes → Lyrical diet · Top of each scene + Bridge artists · Carried alone), each with a tombstone at its old site. Per-chapter inventory + the DOM-derived TOC rule: ARCHITECTURE §8 "Stories". **Still open:** the two deliberately-adjacent pairs awaiting Fuad's on-screen judgment (§⓪ open queue item 4).
- **Design overhaul wanted**: mobile responsiveness still patchy, desktop needs a real pass.
- **Bug:** literal `[object Object]` — Fuad reports it near **Daine**. Hunted 2026-07-03 without
  a hit: comebacks, style-atlas, gateways, search overlay, ArtistMeta, artist-flow, adetail all
  render clean; her record fields are sane (React would throw on object children, so it must be
  string/attribute coercion). **Need a screenshot/page pointer.** Side-catch: daine's Discogs
  match is a wrong classical "Daine" (styles Baroque/Organ — she leads the Style-Atlas "Organ"
  row) → pins.json case.
- Tracks without Spotify features (~0.5%) and artists without AUDIO rows silently lose radar/
  quadrant cards — a subtle "no audio data" note would read as data, not bugs.
- Real album art exists for ~17.7k albums; the rest render generative — CAA fills the gap (M1).

### A5 · Code health
- Dead views (Charts/Clock/SoundMap/Eras/Constellation) — delete or archive; they confuse every
  future session (this audit exists partly because features kept getting "lost").
- `rotation-views2.jsx` is 107 KB and holds four unrelated pages; when next touched, split into
  `rotation-artist.jsx` / `rotation-media.jsx` (album+track) / `rotation-live-view.jsx`.
- Design-tool artifacts (`design-canvas.jsx`, `variant-*.jsx`, `Shader Wallpapers.html`) sit in
  the deploy root — move to a `/lab` folder or exclude from Pages.

---

## ② API & data-source catalogue (evaluated)

### Verified working / already integrated
| Source | Status | Notes |
|---|---|---|
| last.fm API | ✅ core | scrobbles, tags, bios, similar, global stats. **Unused freebies: `user.getLovedTracks` (a "loved" signal!), `track.getTopTags`** |
| MusicBrainz | ✅ integrated | origins, aliases, relations, release-groups, gender + life-span (stored since 06-30, shown via `ArtistMeta`). **Still-unstored freebies: release-group secondary types (live/comp/remix), release-group IDs (→ CAA covers)** |
| Cover Art Archive | ✅ verified 07-01 | `coverartarchive.org/release-group/{id}/front` — free, keyed by the release-group ids we currently discard. THE album-art unlock |
| Discogs | ✅ integrated | styles, members, profiles, images, **official URLs (2,937 artists, stored but unused)** |
| Spotify Web API | ⚠ limited | post-2026: id/photos/genres only for catalogue; **user-scoped endpoints still alive: /me/tracks (liked), /me/top, recently-played, playlists** — dev-mode app on own account is fine |
| Spotify catalogue dataset (local) | ✅ local | large local input; per-track features + album art + meta already extracted. Re-query locally for anything track-level |
| Ticketmaster Discovery | ✅ LIVE weekly | 5k req/day free. `enrich-tm.js` + tour.yml (Mondays) → TOUR block. Attraction `externalLinks.musicbrainz` = exact library join; `attractions?id=a,b,c` batching verified. `enrich-concerts.js` is the older dormant per-artist keyword variant |
| setlist.fm | ✅ verified 07-03 | free key; `GET /user/{userId}/attended` returns concerts you marked attended (paginated) + full setlists → **the gig-history spine** |

### Evaluated & rejected (don't re-litigate without new evidence)
| Source | Verdict |
|---|---|
| AcousticBrainz | ❌ tested 2026-06: ~40% coverage, gender classifier is a coin-flip, genre_dortmund degenerate. Dead project |
| Bandsintown API | ❌ keyless API killed (403); partner-only now |
| Songkick API | ❌ partner-only since ~2020 |
| Bulk metadata SQLite source | ❌ cover URLs locked in a single very large file; wrong tool (CAA wins) |
| Spotify audio-features/recommendations API | ❌ deprecated Nov 2024 for new apps (local dataset replaces it) |
| Generic third-party cover dumps | ❌ no join key to our library |

### Candidates — triaged 2026-07-03 (Fuad's calls)
- **Spotify "Download your data" export** — unchanged, waiting on Fuad's request.
- **Wikidata — APPROVED for a planned pull** (batch SPARQL, NOT scraping: one query covers
  100s of artists via the MB→Wikidata links we hold; whole library ≈ a dozen requests).
  **Pull plan (next enrichment stage):** per artist QID (from MB relations): ① band **member
  genders** (P527 members → P21 gender) → band-level vocal/gender approximation; ② **hiatus /
  reunion** (P2032 work-period end + start again); ③ precise **origin city** (P740 formation
  location) where MB beginArea is empty (daine's Melbourne case); ④ awards (P166, low priority).
  Output: `wikidata-cache.json` keyed by artist name, enricher `enrich-wikidata.js`.
- **MusicBrainz "cover of" + work language — APPROVED** ("fantastic addition"): now unblocked
  by ISRC (stage 2) — recording-level lookups become exact. Plan with the Wikidata stage.
- **iTunes Search — APPROVED as tier-3 cover fallback** (keyless, high-res art). Deezer —
  dropped ("very niche").
- **ListenBrainz** — interesting, unscheduled.
- **Genius lyrics — PROMOTED to the build queue (Fuad, 2026-07-05)**: a local lyrics
  dataset (**language column included**); companion local embeddings dataset for
  semantic/mood clustering without local NLP. Pipeline: match our 60k tracks
  (normalizers + artist) → language layer first, themes/sentiment after. Not the API
  (no lyrics in it) — the local dataset. (Dataset provenance kept local.)
- **Other dumps catalogued 2026-07-05**: MusicBrainz weekly full dump (~6 GB, bulk cover-of/
  language via our 39k ISRCs), Discogs monthly XML (credits/formats), ListenBrainz dumps
  (percentile context + name→MBID mapping), Spotify Million Playlist (optional co-occurrence
  similarity). All fit the ≤30–40 GB one-at-a-time processing budget.
- **Open-Meteo** — backburner until residences.json exists.

---

## ③ The plan — modular, ordered by leverage

Each module is independently shippable. Suggested order: **M0 → M1 → M2 → M3 → M4 → M5** —
foundations first, then the two big new data domains (gigs, personal Spotify), then the
correlation layer that feeds on all of it.

### M0 · Foundations — ✅ SHIPPED 2026-07-03 (`06f9f1e`)
Production React · error boundary · dead-code purge · smoke.js gate · CI-built Pages deploys
(generated files out of git) · weekly enrich.yml · Explore→URL state · OG meta + favicon.
Left open, deliberately: Babel stays in-browser (Fuad's call); runtime files still on unpkg;
Map URL state pending; views2 split opportunistic.

### M1 · Use what we already have — IN PROGRESS (audit run 2026-07-03)
1. **Cover-art gap — audited.** Numbers: 33.7k albums, 53% covered raw but **84.5%
   play-weighted** (misses are the 1–2-play tail). Fuzzy tiers (id-anchored, conservative)
   added +183. Residue: **13.8k albums whose artists lack a pinned Spotify id** (→ archive
   pass 2 below) and **1.8k title-mismatches** → CAA probe (per-artist MB release-group browse
   + front-250 HEAD) completed: 735 covers; then **iTunes tier-3 probe** added 775 more and
   the stage-1 **name-corroboration pass** (462 recovered artists) another 1,461. Extra cache
   now **~2,940 covers** on top of the 17.7k base; residue ≥3 plays ≈ 880 albums (mostly
   bootlegs/fan-club). Fills live in `spotify-album*(art|meta)-extra.json` (additive; base
   wins). **`pins.json` still to build** before more name-keyed enrichment (Brutus-1966 elder
   and daine's classical Discogs styles = live offenders).
2. **Official URLs** on artist pages (Bandcamp/site/Wikipedia from discogs-artist.json —
   2,937 stored, unused).
3. ~~Exploit `ended`~~ → ✅ **INSIGHTS.LIFESPAN + "The ones that ended" Stories card shipped**
   (2026-07-03): ended-while-listening with plays before/after, graves dug up, elders, median
   band life, worst year. Still open: origins backfill 4,764 → full universe; feed M2's
   "caught them in time"; an insight-engine provider.
4. Discogs bios as fallback where last.fm bio is empty.
   *(last.fm loved tracks: dropped — Fuad's loved data is uncurated/unreliable; the real
   "liked" signal arrives with Spotify in M3.)*
5. **Local-dataset pass 2 — APPROVED 2026-07-03, staged within the local disk budget**:
   - **Stage 1 (running)**: artists + artist_albums + albums + album_images + artist_genres
     → name+title-corroborated artist matching (≥2 title agreements) for the 13.8k
     cover-less albums / missing Spotify ids (Hyper, Bowie, Stones), `total_tracks` → per-album
     completeness ("played 7 of 12" — approved), artist_genres re-pull (PRO8L3M/Gorillaz gaps).
   - **Stage 2**: the tracks + track_artists tables → **ISRC** (exact MB
     recording joins — approved), **`preview_url`** (30-s hover-preview per song — approved,
     "killer feature"), disc numbers, **collaboration graph** from full multi-artist credits
     (approved). Delete the local tables after each stage.
   - ~~playlists crowd-context~~ — **dropped** (Fuad: "global playlists is meaningless to me").
   - `spotify_artist_redirects.json` → feed pins.json.
6. **NEW — enrichment bug classes** (from enrich-coverage.js, 2026-07-03):
   - **comma-in-name artists get ZERO enrichment** ("Time, The Valuator" 228 plays / 0 caches;
     "Fear, and Loathing in Las Vegas") — enricher artist-list CSV parsing splits on commas;
   - **variant names not canonicalized for enrichment** (Motorhead vs Motörhead, "Trent Reznor,
     Atticus Ross" vs "…and…", Smashing Pumpkins ±The) — share build-data's CANON with enrichers;
   - **origins/MB missing when last.fm has no mbid** (Ling Tosite Sigure 2,681 plays!, Haru
     Nemuri, Melt-Banana) — add MB *search* fallback;
   - bios cap historicaly 250 → weekly job now backfills to 3000.
7. **Undated scrobbles (3,134) — DECIDED 2026-07-03**: keep the current behaviour — smear them
   across 2006 → the first dated scrobble (2010-04-11). No exclusion, no recovery attempt.
   (Cards that must not be polluted by the synthetic era already filter on
   `UNDATED_REMAP_START`; keep doing that for new year-sensitive insights.)

### M2 · Gigs & live module (the concert thread) — ~2–3 sessions
*Spine:* **setlist.fm attended list** — Fuad decided (2026-07-03) to create a setlist.fm
account and mark his concerts there (`GET /user/{id}/attended`, free key, setlists included) —
plus a manual **`gigs.json`** for festivals/shows setlist.fm lacks
(`{artist|festival, date, venue, city, rating, favorite, note}`).
1. `enrich-gigs.js`: pull attended shows + setlists from setlist.fm, merge gigs.json,
   venue/city geo. **Blocked on: Fuad's setlist.fm username + populated attendance.**
2. **Gigs tab**: timeline + map (reuse world-map + streamgraph infra), per-gig cards.
3. Correlations: gig ↔ scrobble history ("you played them 3× more the month after"),
   **seen vs never-seen coverage** of top artists, setlist ↔ your-top-tracks overlap
   ("they played 7 of your top 10").
4. **"Caught them in time"** (emotional centrepiece): MB end-dates × gig dates — bands you saw
   before they ended vs ones that got away.
5b. ✅ SHIPPED 2026-07-06 on top of 5: **tour explorer + ledger.** Gigs "On tour now" gained
   three composing cross-filters — GENRE CASCADE (families as a proportional flex bar;
   picking one unfolds its subgenres; primary-subgenre semantics so segment sizes = filter
   results), event MAP (equirectangular SVG reusing world-map.js land paths; city dots sized
   by event count, click = city filter; hovering an artist row traces their tour path as a
   dashed polyline), and D/W/M CALENDAR strip (gap-preserving buckets). Each vis shows the
   distribution within the other two filters. Events carry `ll` [lat,lng] in tm-tour-lazy.
   Plus GIGS.coverage ledger (seen / still-possible / gone-for-good / second-chances over
   kept ARTISTS + caught-in-time, goneList/caughtList/chanceList chips section) and the
   artist-page "Reactivated" badge (replaces Disbanded when a group has fresh dates; deceased
   Persons keep Died — tribute billings). Sound DNA moved to the artist page's bottom row
   (flow + albums breathe). Refinement queue: genre cross-check on name-only TM joins
   (Bleach/Verviers is probably a different Bleach than the Okinawa one Fuad saw — right
   badge, possibly wrong evidence).
5. ✅ SHIPPED 2026-07-05 (superseding the old Live-tab idea): **location-first tour pull** —
   `enrich-tm.js` (Sydney/Tokyo/Warsaw, 1200 km, longest window, date-cursor past the
   1000-item paging cap) → `tm-events.json` (committed, matched events only; joins lineup
   `attractions[]` to the library by MusicBrainz id first, normalized name second) →
   build-data `TOUR` block → Gigs "On tour now" section (reactivated badge for disbanded-yet-
   touring GROUPS, per-event outlet links) + amber "On tour" badge in ArtistMeta (`a.onTour`)
   + `tm-tour-lazy.js` (in apps.json deploy[]). Weekly `.github/workflows/tour.yml`
   (TICKETMASTER_API secret set). Known limits: TM has zero Japan inventory (Tokyo market kept
   as a canary) — **covered since 2026-11 by the Japan lane instead**: `data/concerts-tokyo.json`
   (daily concert agent + the 2026-11-05 deep-research pass, country-wide with full tour
   itineraries — see `scripts/CONCERTS-README.md`), merged into TOUR by build-data, market
   chips on the Gigs page filter by market; name-only joins can collide (Bill Evans case) — genre cross-check is the
   open refinement; artist-first batched `upcomingEvents` sweep (attractions?id=a,b,c — verified
   working) is the future "on tour anywhere, not just near your markets" extension.

### M3 · Personal Spotify module — ~2 sessions + waiting on export
1. **Request the extended streaming history export now** (up to 30 days' wait).
2. Fast tier meanwhile: Liked Songs via API (`/me/tracks`, dev-mode app) → `spotify-liked.json`.
3. **Liked × played quadrant**: guilty pleasures (high-play/unliked) vs aspirational backlog
   (liked/unplayed); liked-set DNA vs played-set DNA ("you *like* darker than you *play*").
4. Extended history ingest → parallel play-log in build-data: fills last.fm gaps, adds
   **skip-rate per artist/track**, platform split, `ms_played` true listening time vs scrobble
   counts. Reconciliation story ("the mobile era last.fm missed").

### M4 · Correlation lab (the "learn about myself" engine) — ongoing
**Prerequisite: `residences.json`** — Fuad has lived all over the world, so any
location-dependent correlation (weather, local time-of-day before ~2016, "local scene" effects)
needs a simple personal timeline: `[{from, to, city, country, tz}]`. Ten minutes of manual
entry unlocks a whole lens: *eras by home city* ("what Warsaw sounded like vs Sydney"),
correct local-time clocks per era, gig proximity. Build this first.

The payoff layer; each item is a build-data export + a Story/insight card:
- **Sound × time**: energy by hour-of-day/day-of-week; tempo of 3 AM vs 3 PM; season × valence
  (do Sydney winters darken the palette?); year × key/mode drift.
- **Weather × listening** (Open-Meteo backfill, keyless).
- **Lifecycle models**: artist half-life (discovery → peak → decay curves, per genre); binge
  signature (do you binge albums or shuffle artists?); repeat-gap distribution (same track twice
  in a day/hour).
- **Language over time** (MB work language / script detection): the JP-music arc quantified.
- **Covers**: MB "cover of" rels — share of covers, favourite covered-artist.
- **Network centrality**: which member-connection actually gates the most plays.
- Insight-engine expansion: providers for gigs (M2), liked (M3), weather, language —
  the Overview feed gets deeper automatically.

### M5 · Platform polish — partially approved 2026-07-03
- **Wrapped mode — APPROVED**: per **year and month**, likely integrated with/entered from the
  Calendar (click a year/month → full-screen swipeable card-by-card reveal built from
  YEARS/calendar-detail data). Prototype and see where it takes us.
- **Shareable stat cards — APPROVED as a test**: one story card → PNG export first, judge, then
  generalize.
- ✅ **PWA SHIPPED 2026-07-18**: `manifest.webmanifest` + `sw.js` (tiered cache: navigations
  network-first w/ offline shell fallback, `?v`-hashed assets cache-first, unversioned shards
  stale-while-revalidate, live-data/hub-stats network-first, images LRU 300-cap). Cache epoch =
  staged-content digest stamped by `stage-site` (`__BUILD__`). Registration is HTTPS-only.
- Stories mini-TOC; per-story deep links (`#stories/adoption`) — folds into the Stories overhaul (A4).

### M7 · SHELVES — the record shop (Fuad's flagship; V1+V2+V3 SHIPPED 2026-07-04/05)
Live: flat-tone spines (pastel + gradient rounds rejected) with wear tiers · drag-to-pan rows
+ progress % · progressive covers (64→300px) · caps 540/+720 · lenses (genre/decade+5yr/
found/mood+depth/completeness) with animated splits · Reader (vinyl spins behind text, iTunes
needle fallback, lastfm/Spotify links) · shrinkwrapped mode (6.5k unplayed LPs) · crate dig.
- **Still open**: deep links (#shelves/<lens>), tag-source filter (last.fm ⇄ Discogs ⇄ Spotify
  genres — needs client exports), dust (REVISIT), artist-page shrinkwrap strip, comp-noise
  flag, "rack everything" perf toggle.
- ~~V3: the Unplayed Shelf~~ → ✅ **SHIPPED 2026-07-04**: "shrinkwrapped" mode — 6,565 LPs by
  20+-play artists never pressed play on (archive diff, junk-filtered; `spotify-unplayed.json`
  cache → lazy `shelves-unplayed.js`). Sheen on spines, adapted Reader, crate-dig digs the wall.
  Known noise: multi-artist comps (WWF/Chef Aid class) survive — killing them needs a per-album
  "artist owns ≥half the tracks" flag from a future archive query.
- Spines: flat uniform tone (Fuad 2026-07-04) — no gradients/bands, wear = lighter tone + glow.

### M6 · Open-source "build your own Rotation" — exploratory (Fuad, 2026-07-03)
Friends showed interest; nothing this deep exists as a product. Direction: keep fuad.au as the
personal instance, extract a template repo (`rotation-template`): fork → add your last.fm
username + API key secret → Actions builds your CSV + caches → your own Pages site. Needs:
config file instead of hard-coded fuadex/TZ/genre-families, secrets-only keys, personal data
(CSV/caches/gigs) split from code, docs. Monetization judged flaky (hosted SaaS = API ToS +
infra + support burden); realistic paths are GitHub Sponsors / donations, or a paid "set it up
for me" concierge. Decision pending — design new features template-aware from now on.

---

## ⑤ Shard the artist payload, to push the kept-artist line past 1000 (2026-08-31)

`TOP_ARTISTS` went 400 → 1000 on 2026-08-31 (489 → 1,061 kept artists). Measured cost of that
raise across the six data files: **+1,744 KB, +7.9%** — but the split matters more than the total:

| file | 400 | 1000 | delta | tier |
|---|---|---|---|---|
| music-core.js | 2,630 KB | 3,141 KB | **+511 KB** | **eager, first paint** |
| music-rest.js | 5,292 KB | 6,960 KB | +1,668 KB | deferred |
| artist-detail.js | 4,132 KB | 3,553 KB | −579 KB | lazy (shrinks — promoted artists no longer need its fallback) |
| artist-flow.js | 2,937 KB | 3,074 KB | +137 KB | lazy |
| media-index.js | 6,933 KB | 6,935 KB | +2 KB | lazy |

**The binding constraint is `music-core.js`, not the total.** Deferred and lazy bytes are close to
free; the +511 KB on the eager file (+19%) is what a further raise would spend. Going to 2000+ by
simply moving the constant again would push first paint somewhere it should not go.

Two levers, cheapest first:

1. **Move more fields into `ARTIST_HEAVY`** (build-data.js ~L5785). That list already routes
   bio/members/topTracks/topAlbums/similar/styles/discogsGenres/spotGenres/origin into
   `music-rest.js`; the genre rails joined it 2026-08-31. Anything Overview's first paint does not
   read can follow. Cheap, no new machinery — but it only buys one step.
2. **Shard the artist payload properly.** One file per artist bucket (by id prefix or rank band),
   fetched on demand the way `artist-detail.js` and `sim-img.js` already are, so the kept-artist
   line stops being a payload decision at all. That is the real fix and the reason this is on the
   roadmap rather than done: it needs a loader contract (what is guaranteed present at first paint
   vs awaited), and every consumer that walks `R.ARTISTS` synchronously has to tolerate a partial
   set — the same discipline `_restLoaded` already imposes for `EXPLORE`.

Until one of those lands, treat 1000 as the ceiling.

## Parking lot (unranked)
Vinyl/format breakdown (Discogs release formats) · supergroup detection (MB rels) · festival
lineup auto-pull (setlist.fm/Wikipedia) · Discogs collection value tracker · listening-goal
widgets (streak defense) · "十年前 today" push-style digest page · **"since you were here"
deltas** (Fuad bookmarked 2026-12-12 at the estate audit: a localStorage last-visit stamp on
the Gigs page → "N new events, M new artists on tour" on return; pairs with the parked
"new since last visit" badge from the 2026-11-05 gigs program).
