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
| `map.js` | the Map (`#/map`): what is drawn against the data and the legend; what a real click or tap on the middle of each big city bubble does, and just outside one; the names the pointer brings up; an opened city (museums against its tooltip, what its dots and legend say, the switch to the works still to see there and whether a reload keeps it, a city with no work logged, the ways out, the URL, Back from a museum; the fan's size and colliding names are reported, not judged); wheel, drag and swipe (zoom to the pointer, frame time, whether the page still scrolls, whether the map can be dragged out of sight, what zooming out returns to); the trip strip, the exhibitions and the to-see list (sums, disclosure, Back from a work); a phone's frame and region chips; layout, tap targets, the keyboard's way in and out of a city, and an idle trace |
| `portrait.js` | Portrait (`#/portrait`): every number the opening read, palette, movement bars, centuries, artist chips and motifs print, recounted from the same globals (and which part of the collection each one leaves out); whether each sentence's claim holds ("return to most", "every work", "waiting to be met", "works you love"); the chase count against the Map's; each click-through (green number, artist, movement word and bars, artist chips) and Back to the same scroll; hover-only numbers, century labels against their titles, legends, overlap, tap targets, Tab reach, the owner's floor and phone-scroll rulings; an idle trace |
| `search.js` | the search bar: what Subjects can reach (prose, Wikidata subjects, neither); Names typed without special letters, with two words from two fields, by city, with twins and long lists; Subjects recounted against Wikidata for twenty plain nouns (labelled works listed, labelled works first, words in titles), singular against plural, nonsense, reasons on rows, the empty message; and picking a row, Back, and typing again |

Output is one line per check: `ok`, `FINDING` or `info`. A finding is evidence, not a verdict —
some describe choices. The script reports and exits 0.
