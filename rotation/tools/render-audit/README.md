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
```

Stop the two background processes by the PID listening on each port — never by image name,
which would take the owner's own browser with it.

## What each script checks

| script | checks |
|---|---|
| `checks.js` | console errors and exceptions · failed and 4xx/5xx requests · broken images · `NaN`/`undefined` in any SVG attribute, zero-size charts · elements past the viewport or their section · rows clipped by ellipsis · text nodes reading `undefined`/`NaN` · section and chapter counts, per-section heights, the rail's box |
| `shots.js` | captures every `.st-feed section` to `<dir>/<slug>.png` with animations frozen at their end state |
| `interact.js` | clicks the year/pair navs nine times and reports whether the section height or chart position moved; hovers the first link row of each section and reports the ones that do not visibly respond |

## Three traps `cdp.js` already handles

- **Same-URL navigation does not reload.** Navigating to the URL the tab is on, hash included,
  is a same-document navigation — every later run would audit the first run's scripts. The
  client goes through `about:blank` first.
- **Caches.** The HTTP cache is disabled and the service worker bypassed per connection.
- **Lazy content.** The scripts walk the page top to bottom twice before measuring, so lazy
  shards (album index, genealogy, The Reading) and lazy images have landed.

## Writing patch scripts

Write them to a file. A bash heredoc collapses `\\` to `\` — a regex `/\s*/` written through one
arrives as `/s*/` and still parses.
