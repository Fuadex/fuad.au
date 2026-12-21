# render-audit — look at the page, don't read about it

Reading the JSX finds wrong logic. It does not find a year axis that sits under the wrong
column, a chart that draws a six-point move as a ruled line, or a tile that cuts off the one
fact it exists to show. These scripts load the real page in headless Chrome and check what a
reader actually gets. First run: the Stories audit of 2026-12-15, which found all three.

No dependencies: Node 22+ (global `WebSocket`/`fetch`) and an installed Chrome.

## Run

```sh
# 1. data must exist locally (the shards are build output, not tracked)
cd rotation && node build-data.js

# 2. serve the repo root (the page links across /rotation and /culture)
node rotation/tools/render-audit/serve.js . 8765 &

# 3. a headless Chrome with a debugging port and its OWN profile directory
chrome --headless=new --remote-debugging-port=9333 --user-data-dir=<any temp dir> \
       --no-first-run --disable-extensions --hide-scrollbars about:blank &

# 4. from rotation/tools/render-audit/
node checks.js   1440 900 desktop.json     # objective checks, one viewport
node checks.js    344 780 phone.json
node shots.js    1440 900 shots/desktop    # one PNG per section
node shots.js     344 780 shots/phone  who-rose-who-fell,origins   # optional: only these
node interact.js 1440 900                  # layout shift on the pair navs, hover response
node toggles.js  1440 900                  # every "show all" toggle opens, then closes
node lens.js     1440 900 shots/lens       # the Time page lens bar, step by step, a PNG per step
node themeyears.js 1440 620 shots/ty       # Stories: the theme grid's hover, pin and year walk; the rail
node profile.js                            # Time page: where the time goes (script / paint / raster / layerize)
node survey.js explore 1440 900 shots/xp   # ANY view: what is on the page and what is objectively broken
node explore.js 1440 900 shots/xp          # Explore: every control pressed, every row re-tested against the data
node xprofile.js                           # Explore charts: hover / zoom / drag / scroll cost, per lens and grain
node records.js 1440 900 shots/rec         # Records: every control pressed, every shelf re-counted from the data
node rprofile.js                           # Records: brush / scroll / pan / lens-switch cost; a 3rd argument injects CSS to try
node overview.js 1440 900 shots/ov         # Overview: every filter pressed, every tile and card re-derived from the data
node gigs.js 1440 900 shots/gigs           # Gigs: attended shows and the tour explorer, section by section
node liked.js 1440 900 shots/liked         # Liked: buckets, sorts, search and the DNA tuner against the saved-songs data
node maptap.js 344 780 shots/maptap        # Overview map under a thumb: taps that land, drift a few px and lift (add `city` to run only the in-country part)
                                           # (CDP_PORT=9334 node overview.js … runs it against a second browser)
```

Stop the two background processes by the PID listening on each port — never by image name,
which would take the owner's own browser with it.

## What each script checks

| script | checks |
|---|---|
| `checks.js` | console errors and exceptions · failed and 4xx/5xx requests · broken images · `NaN`/`undefined` in any SVG attribute, zero-size charts · elements past the viewport or their section · rows clipped by ellipsis · text nodes reading `undefined`/`NaN` · section and chapter counts, per-section heights, the rail's box |
| `shots.js` | captures every `.st-feed section` to `<dir>/<slug>.png` with animations frozen at their end state — in place, one section-sized viewport at a time (see the fourth trap) |
| `interact.js` | clicks the year/pair navs nine times and reports whether the section height or chart position moved; hovers the first link row of each section and reports the ones that do not visibly respond |
| `lens.js` | the Time page (`#calendar`): the default view fetches no lens data; picking Genre fetches it once and recolours the grid; a family pick unfolds subgenres and dims the rest; the popup carries the genre strip and filtered lists; Themes fetches its own file once, and isolating a theme fetches `theme-songs.js` and filters the popup; on a phone the family, subgenre and theme rows scroll sideways; the Gigs overlay rings show nights with no fetch and no change to a cell colour, the Culture overlay fetches its file once, a kind switches off, the hover line and popup name what was seen, and the marks stay on top of a lens; each overlay states what it found, the popup rows carry the soundtrack and what played after, and the soundtrack filter narrows the dots; hovering a year's mix column opens the breakdown box inside the viewport and leaving closes it; with the page scrolled down, a REAL mouse move (`Input.dispatchMouseEvent`) puts the day tip at the pointer and it is still there after a real wheel scroll and a one-pixel nudge; New, Sound and Age share one file fetched once, each recolours the grid, states a finding and turns the year column into a bar whose box shows twelve months; Sound's axes switch; Artist lights one artist's days, takes a typed query and filters the popup; the bottom scrubber takes the lens's colours in both of its views and a lens switch is timed; back on Plays the grid is colour-for-colour what it was; a hover still fits in a frame. Exits non-zero on a failure or a page error |
| `themeyears.js` | Stories' Themes through the years: the songs file is not fetched until the grid is touched; a hover fills the readout and the readout is inside the viewport (run it on a short screen — 620px — so the readout's resting place is below the fold); a click opens the pinned panel with a bar per year and the songs with their readings; a bar walks the year; close puts it away. Also: the rail draws no freshness dots |
| `profile.js` | performance, not correctness: for the default lens and Genre, in each scrubber view, drives 30 real wheel scrolls, 40 hovers along the scrubber and 40 across the grid under a trace and prints milliseconds by kind of work. Compare rows to find what a view or a lens costs and of which kind. Each grid row prints how many hovers the page registered — under 30 means the pointer left the grid and the row is not a measurement |
| `survey.js` | the first pass on any Rotation view (`node survey.js <route> …`): console errors, failed and bad-status requests, every lazy file fetched with its size, broken images, malformed SVG, junk text, sideways scroll, elements past the viewport, ellipsis-clipped text by class, an inventory of the controls a reader can press, and the page as viewport-tall tiles. `checks.js` is the Stories-specific ancestor |
| `explore.js` | Explore, control by control. It first checks that opening the page fetched neither the media nor the filter index, then brings the Sort / Era / Themes module into view and waits for both (`idx()`; `load(hash)` does this unless called with `'lazy'`). It presses each control and re-tests every row the filter leaves against that filter's own rule, read from `window.ROTATION` in the page: a year's counts, vocals, family, subgenre, register, each sort's order, the era rule, a mood filter arriving by URL, each family card's and each subgenre row's number against the plays of the artists its click keeps, the slice count against the data, vocals / sort / a searched artist / a chart selection surviving a reload, the readout naming the dot under the pointer at fourteen dots (again with the window squeezed until the chart letterboxes), a real wheel zoom in at one corner and out from another landing back on the home view, a chart selection's chip and "clear all", era blocks all labelled and era rows counting that era's plays, theme chip counts following the slice, keyboard focus and Enter on the click-only rows, the mood label inside its frame, the texture labels not overlapping, the resize handle answering a touch drag, the albums and tracks tabs sorted by energy, tempo and release year (order re-derived from the data, and the value on each row matching it), the filter bar holding still when a vocals filter turns on (Vocals chip positions, bar height, year chips on one line; on a phone only the chips are held, the Active line opens below them) with the "without data" note shown once in the right place for the width and level with the chips beside it, the sort note's floor against the plays actually listed; then the URL round trip, search, the chart lenses, a dot hover and pick with the real mouse. Lines read `ok` / `FINDING` / `info`; it reports and exits 0. Two traps it already avoids: the list tabs and the chart's grain toggle both have a button labelled "artists" (every press is scoped), and a real click between dots in the mood cloud lands on a dot the fisheye has inflated and opens that artist's page |
| `records.js` | Records (route `#shelves`), control by control, same `ok` / `FINDING` / `info` contract as `explore.js`. It rebuilds the wall's universe from the media index in the page (albums with 3+ plays) and re-counts every shelf under each lens against it; checks the genre order against `GENRE_FLOW` for last 12 months, a year and all time; spine order and wear; the 540 cap and "dig deeper"; fanning a spine with the real mouse and opening the Reader (two real touch taps under 700px wide), the Reader's figures against the record, its fit on screen, Escape; "full page" and Back; drag, arrow, progress line and wheel; splits (records kept, share landing in "other"); the label lens (coverage, the no-label shelf against the two sources, the three special shelves, "more" and "all", the Reader naming its shelf's label, per-company split, "every label"); the sealed wall (its count against the snapshot re-tested by the page's two rules, claimed plays and wear, the Reader's sentence, and the needle — sixteen records are asked of iTunes, then one that answered is opened); crate dig; what a reload and a link keep; keyboard reach; the cost of brushing a shelf (Performance.getMetrics around 60 real pointer moves); and whether 40 covers from across the wall load. Two traps it already avoids: `R.matchKey` reduces every non-Latin title to one key, so duplicates and overlaps are compared on the exact title; and a spine approached along the row is pushed 110px aside by the one fanned open before it, so the pointer comes in from above |
| `overview.js` | the Overview page, module by module, same `ok` / `FINDING` / `info` contract. It asks first how current the page is (the last day in `ROTATION_DAYS` and `ROTATION_LIVE.updated` against today, and whether the page says so anywhere); re-derives each stat tile from `ROTATION.TOTALS`; checks the Results list and its albums / songs tabs against the indexes; presses a country, a genre in the legend, the year slider, the play button, and a week and a month on the calendar rail, re-testing the rows, the header total and the strip each time (and the URL, and a reload); checks every card against its own source and the Decades card against two readings of "decade" (album release year, artist debut year); clicks every tile, row and link and records where it goes, flagging a hand cursor that does nothing; hovers the map and the taste-flow chart with the real mouse (the chart must light its band and legend entry and show NO popup); measures the labels drawn inside the chart against a floor and a ceiling; on a phone, taps beside a country with real touch events (first tap reads, second picks, open water picks nothing); lists the order of the modules down the page, clipped text and small controls; and traces two idle seconds for paints. Each section runs on its own (one that throws is reported and the rest run), and a page load that does not arrive is retried — the run reloads the page about thirty times and one load in a hundred or so stalls. Songs fold their variants into one row, so a song row may read more than the largest index row with its title |
| `maptap.js` | the Overview map on a phone, tapped the way a thumb taps. `overview.js` taps with a touchStart and a touchEnd at one point; a real finger drifts a few pixels, and the browser moves the click it then dispatches onto the nearest small clickable element. This script lands, drifts and lifts on each of the eight biggest countries (two taps must open the country aimed at), on Ireland beside the United Kingdom, on Poland after Germany was read, and on the biggest city inside an opened country at four drifts (the first tap must name the city, the second open it). It prints the pointer and click events each tap produced. Any map tap test must drift: a zero-drift tap passed for three months while every real one inside a country was thrown away as a drag. |
| `gigs.js` | the Gigs page (`#gigs`), section by section, same contract. It recounts the opening sentence from `ROTATION.GIGS` (nights, sets, artists, cities, songs, how many sets have a setlist) and checks that songs and hours are labelled as floors; checks the tour list against `ROTATION_TOUR`, counting only dates that are today or later (the headline, each market chip against the artists it will list, order, venue-less dates, ticket links); presses "not seen", "soonest", the countdown, a market, a genre pill (unfolding them first on a phone), a month and the pager, re-testing the list each time; checks the URL — a filter is written, Back from an artist returns to the same slice, page and place, a hash edited by hand is applied to the open page, a reload keeps it; walks the calendar with real arrow keys; measures how much of the map's biggest dot answers for another city, clicks or taps it and expects that city, presses just outside a small dot and expects that one; ticks an artist for a route; checks "Still to catch" and its year slider, the ledger's arithmetic and that nobody "gone for good" holds tour dates, the three tile sections against their rules, the city bars (nights, with sets beside them), and the timeline (a night opens by its `.gv-night-unravel` panel growing; on a phone it pages ten nights at a time); follows every kind of click-through; and layout, tap-target, keyboard (focus counts, Enter on a night and on a row) and idle checks |
| `search.js` | the search overlay (`/`). Names: whether a result can be chosen from the keyboard. Themes: what entering it costs; then, for eight words that are themes, how many of the 40 rows are filed under that theme, how many of the theme's 40 most-played songs appear, how many rows are Fable reads against their share of the corpus, the median plays, and how much of the library clears the cosine floor — all recomputed in the page from `ROTATION_ABOUT_INDEX` and the loaded vectors; the same measurements under three re-rankings (per-source calibration, a plays term, a step for the named theme) so a change can be weighed before it is written; and typos, Polish, nonsense and several versions of one song. Needs the network (the query model comes from huggingface.co) |
| `liked.js` | the Liked page (`#liked`), same contract. It re-derives the rows left by every bucket, family, subgenre, vocals option and search from the saved-songs data; checks each of the nine sorts and its invert against the column the row shows ("newest" by save month, "neglect" leading with the never-played); drags the range sliders with the real mouse and the arrow keys, including two handles brought together and then apart in each direction; filters by band, key and mode and by a drawn radar shape; checks that the URL carries the state and that a reload and Back from a song return to the same list and place; that no row is named by a slug code; that a chip's number is what pressing it shows with other filters on; that the "DNA" pill jumps and its collapse button is separate; and layout, tap-target, keyboard (Enter and Space on a row), weight and idle checks |
| `rprofile.js` | performance of the Records page: 60 real pointer moves along the first shelf (with a count of the spines that actually fanned open), a page scroll, a shelf pan and three lens switches, each under a trace, in the same columns as `xprofile.js`. `node rprofile.js 1440 900 "<css>"` injects CSS before measuring, to try a change against the trace before writing it. What it taught: the hover's script was a sixth of its cost — paint, layerize and hit-testing of 540 spines per row were the rest — and a `box-shadow` animation in the top bar was repainting the whole page every frame (an idle trace should show no Paint events at all) |
| `xprofile.js` | (waits for the canvas dots, not for the deferred indexes) performance of the six Explore charts (texture / mood / attributes × subgenres / artists): the lens switch, 40 hover moves, a 12-step wheel zoom, a drag and a page scroll, each under a trace, printed as milliseconds of script · style · layout · paint · raster · layerize plus the worst single task and how many ran over 50 ms. First run found the wheel zoom on the 6,438-dot clouds recomputing every dot's style each step; after the canvas layer it reports "N dots on canvas". Mood hover's script column counts nested script twice (an animation frame and the call inside it), and one ~70–100 ms task ~10 s after load is a V8 major GC of the page-load heap, not the gesture it lands in |
| `toggles.js` | presses every `.st-more` once and again; reports any list that does not grow, or does not return to its resting length. Exits non-zero on a failure or a page error |

## Four traps the tools already handle

- **Same-URL navigation does not reload.** Navigating to the URL the tab is on, hash included,
  is a same-document navigation — every later run would audit the first run's scripts. The
  client goes through `about:blank` first.
- **Caches.** The HTTP cache is disabled and the service worker bypassed per connection.
- **Lazy content.** The scripts walk the page top to bottom twice before measuring, so lazy
  shards (album index, genealogy, The Reading) and lazy images have landed.
- **A beyond-viewport capture photographs the wrong layout.** `captureBeyondViewport` makes Chrome
  shrink the viewport to 1×1 for an instant. The app answers a viewport change the way it should —
  its media-query listeners remount the view for a tiny screen — so the captured frame is the phone
  layout painted at desktop width: lists folded, the cards below shifted, the wrong card in frame.
  Blocking `resize` does not help; the remount arrives through `matchMedia`. `shots.js` therefore
  sets the viewport as tall as each section, scrolls the section into it, measures it there and
  captures it in place. If you write a new capturing script, do the same.

## Finding a dot that is not an element

The Explore artist charts draw their dots on a canvas, so there is no `<circle>` to query. Call
`window.__xpDots()` in the page: it returns the mounted chart's interactive dots inside the plot as
`{ id, x, y, r }` in viewport CSS pixels (`{ all: true }` for every dot). Put the real mouse on `x, y`.

## Test hovers with the browser's own mouse

A synthetic `PointerEvent` dispatched on an element proves the handler runs. It does not prove the
interaction works: the day tip on the Time page passed every synthetic check and failed with a real
mouse, because a wheel scroll changes what is under a pointer that never moved and the browser's
event sequence for that is not the one a test invents. For anything a reader does with a pointer —
hover, then scroll, then nudge — drive `Input.dispatchMouseEvent` (`mouseMoved`, `mouseWheel`) and
assert on what is on screen afterwards.

## Writing patch scripts

Write them to a file. A bash heredoc collapses `\\` to `\` — a regex `/\s*/` written through one
arrives as `/s*/` and still parses.
