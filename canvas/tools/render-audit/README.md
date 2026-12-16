# Rendered audits for Canvas

Scripts that load the real page in headless Chrome and check what a reader would see and do —
the same idea, contract and helpers as `rotation/tools/render-audit/` (this folder borrows its
`cdp.js` and `serve.js`). Workshop files: nothing here is in the deploy list.

```bash
# from the repo root
node rotation/tools/render-audit/serve.js . 8765 &
chrome --headless=new --remote-debugging-port=9333 --user-data-dir=<any temp dir>        --no-first-run --disable-extensions --hide-scrollbars about:blank &

# from canvas/tools/render-audit/
node map.js 1440 900 shots/map-desktop
node map.js  344 780 shots/map-phone
node portrait.js 1440 900 shots/portrait-desktop
node portrait.js  344 780 shots/portrait-phone
```

| Script | What it checks |
|---|---|
| `map.js` | the Map (`#/map`): what is drawn against the data and the legend; what a real click or tap on the middle of each big city bubble does, and just outside one; the names the pointer brings up; an opened city (museums against its tooltip, what its dots and legend say, the switch to the works still to see there and whether a reload keeps it, a city with no work logged, the ways out, the URL, Back from a museum; the fan's size and colliding names are reported, not judged); wheel, drag and swipe (zoom to the pointer, frame time, whether the page still scrolls, whether the map can be dragged out of sight, what zooming out returns to); the trip strip, the exhibitions and the to-see list (sums, disclosure, Back from a work); a phone's frame and region chips; layout, tap targets, the keyboard's way in and out of a city, and an idle trace On a desktop it also takes four single wheel notches over a city with a halo and compares each previewed notch with the commit that follows: no dot or label may move. |
| `portrait.js` | Portrait (`#/portrait`): every number the opening read, palette, movement bars, centuries, artist chips and motifs print, recounted from the same globals (and which part of the collection each one leaves out); whether each sentence's claim holds ("return to most", "every work", "waiting to be met", "works you love"); the chase count against the Map's; each click-through (green number, artist, movement word and bars, artist chips) and Back to the same scroll; hover-only numbers, century labels against their titles, legends, overlap, tap targets, Tab reach, the owner's floor and phone-scroll rulings; an idle trace. The modules of 2026-12-16 each recounted and pressed: the palette by century (chips against the centuries, slot counts, a chip's colours and note against a recount, the slide between colours, ▶ walking and stopping, a chip stopping it, reduced motion), what converts (the five lists, bar scale, museum / movement / artist click-through and Back), how old they were (bins, scale, median, youngest and oldest links), lifelines (rows, years, marks, axis order, a phone's scroll box opened on the densest stretch, click-through), the weather (shares, order, bar scale, the lead's 3-point / 5-work rule); then their overlap, clipping, titles, focus, tap size and a Tab walk |
| `search.js` | the search bar. Names: special letters, two words from two fields, a city's museums, the count and "show all", twins. Subjects, through the app's own `cvSubjectSearch`: works with neither tour nor Wikidata subject found by a title word; every Wikidata-labelled work for twenty nouns listed; the first ten rows resting on a tour term or the title; words in titles; singular against plural; nonsense; "cat"; a reason on every row; the empty message. Using it: a pick, Back to the list, typing again A last section covers More like this on a work page: the vector files must carry the signature of the prose as it is now (it requires `build-hunt-vectors.js`), every work with a tour or read must have a vector, the press must fetch under 1 MB and never the search model, and a picked work must open without the old list. |

Output is one line per check: `ok`, `FINDING` or `info`. A finding is evidence, not a verdict —
some describe choices. The script reports and exits 0.
