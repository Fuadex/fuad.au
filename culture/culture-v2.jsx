// Culture v2 — converged design (iteration 3).
//
// Changes vs prev:
//  · Centered ordering driven by data order (AOS in the centre, then
//    Walkabout/Fight Club symmetrically out, then Ikiru/La Haine, etc.)
//  · Removed favourite red dots; instead, the dot is the *picked* mark
//    and persists for the session for any item the user picks via
//    "Pick one for me".
//  · The rank-0 (centre) item is gently lifted + given a thin accent
//    underline so it reads as the most important pick on the shelf.
//  · Covers mode: shelves are scroll-centred on rank-0. Spines mode:
//    shelves hug the left edge. Mix follows Covers.
//  · Spines now ship with a coloured "binding" (paper-tape head + foot),
//    deterministic by region or decade, plus a single-glyph medium chip
//    at the foot. The colour map lives in data.js so it's easy to tune.
//  · While the popup is open, body scroll is locked so the page can't
//    drift under the hover.
//  · Fan-out z-index now respects distance from the hovered item, so
//    expanded covers in Mix mode no longer hide behind their neighbours.

// ─────────── helpers ───────────
function hash(str, seed = 0) {
  let h = seed | 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

// LazyImg — real off-screen deferral for shelf/grid covers. Native loading="lazy" does NOT
// defer images inside horizontally-scrolling shelves (they share the viewport's vertical band, so
// the browser fetches the whole row) — on a phone that fired ~170 poster requests on first paint
// (audit 2026-07-18). A viewport-rooted IntersectionObserver only reveals src once a cover is
// actually near view, in ANY scroll direction. The container carries fixed CSS dimensions (.item
// is 144px tall, .xcover is aspect-ratio 2/3, .hall-card sized), so withholding src never
// collapses layout — off-screen cards stay off-screen and never intersect.
// ── img.fuad.au: Cloudflare edge proxy over the poster hosts (source: /img-proxy.worker.js +
// HUB.md; canvas rollout proven 2026-08-22, culture follows). proxied() rewrites known hosts;
// every user pairs it with a one-hop fallback to the ORIGINAL url, so the worker failing — or
// its free-tier quota running dry — degrades to exactly the pre-proxy behaviour.
const IMG_PROXY = {
  'https://image.tmdb.org/': 'https://img.fuad.au/tmdb/',
  'https://m.media-amazon.com/': 'https://img.fuad.au/amzn/',
  'https://images.igdb.com/': 'https://img.fuad.au/igdb/',
  'https://covers.openlibrary.org/': 'https://img.fuad.au/olcovers/',
  'https://upload.wikimedia.org/': 'https://img.fuad.au/upload/',
};
const proxied = (u) => {
  if (!u) return u;
  for (const k in IMG_PROXY) if (u.startsWith(k)) return IMG_PROXY[k] + u.slice(k.length);
  return u;
};
// TMDB stores every poster in our data at ONE size, /t/p/w500/ — ~7x oversampled for a 96px
// shelf cover at DPR 2. tmdbSize() rewrites ONLY that path segment, so hand-picked
// fuad.design/Culture posters, IGDB covers, OpenLibrary and Amazon art (none of which carry a
// TMDB size token) pass through byte-identical. Grid/shelf/strip ask for w185; the Reader hero
// asks for w780, i.e. sharper than it is today — never smaller.
const tmdbSize = (u, size) => (u && u.indexOf('image.tmdb.org/t/p/w500/') > 0)
  ? u.replace('/t/p/w500/', '/t/p/' + size + '/') : u;
const unproxy = (e) => {
  const el = e.currentTarget, orig = el.dataset && el.dataset.orig;
  if (orig && el.src !== orig) el.src = orig;
};
// The ONE place a raw poster src becomes the URL that actually gets requested (tmdbSize
// rewrite, then the proxy swap). LazyImg's <img> and warmNeighbours' prefetch both call this,
// so a warmed URL can never drift from the URL LazyImg later paints — a warm() on any other
// derivation would just fill the browser cache under a URL nothing ever requests.
const lazyImgUrl = (src, size) => { const url = tmdbSize(src, size); return { url, prox: proxied(url) }; };

// Prefetch dedupe (Fuad 2026-09-21, "peek" warming below) — module-level so it survives every
// LazyImg instance for the session; a URL warmed once by row A is never re-fetched when row B's
// neighbour warming reaches the same cover.
const warmed = new Set();
function warm(url) {
  if (!url || warmed.has(url)) return;
  if (navigator.connection && navigator.connection.saveData) return;   // respect Data Saver
  warmed.add(url);
  try { new Image().src = url; } catch (_) { /* best-effort only */ }
}
// Warms up to 5 neighbours on EACH side of the item that just revealed, so a fast fling across
// a shelf finds covers already in the browser cache instead of popping in behind the IO+network
// round trip. `peek` is { list, index }: list = the row's raw (pre-derivation) srcs in display
// order, index = this item's position in it — same shape at every call site, so this loop never
// needs to know whether it's a shelf, a wrapping grid, or a 3-card deal.
function warmNeighbours(peek, size) {
  if (!peek) return;
  const { list, index } = peek;
  if (!list || index == null) return;
  for (let d = 1; d <= 5; d++) {
    if (index - d >= 0) warm(lazyImgUrl(list[index - d], size).prox);
    if (index + d < list.length) warm(lazyImgUrl(list[index + d], size).prox);
  }
}

// LazyImg — real off-screen deferral for shelf/grid covers (2026-09-21: now also warms
// row neighbours; see `peek` below). Native loading="lazy" does NOT
// defer images inside horizontally-scrolling shelves (they share the viewport's vertical band, so
// the browser fetches the whole row) — on a phone that fired ~170 poster requests on first paint
// (audit 2026-07-18). A viewport-rooted IntersectionObserver only reveals src once a cover is
// actually near view, in ANY scroll direction. The container carries fixed CSS dimensions (.item
// is 144px tall, .xcover is aspect-ratio 2/3, .hall-card sized), so withholding src never
// collapses layout — off-screen cards stay off-screen and never intersect.
// PEEK (Fuad 2026-09-21): on mobile a fast fling still outran reveal+fetch and covers popped in
// visibly rough. `peek` is optional row context — { list, index } — the ordered raw srcs for
// the row this item sits in, plus this item's position. When the observer reveals THIS image, we
// also warm (not render — a bare `new Image()` fetch, see warm() above) up to 5 neighbours each
// side via the SAME url derivation LazyImg itself uses, so by the time the user scrolls past them
// they're already in cache. No `peek` prop → exactly the pre-2026-09-21 behaviour.
function LazyImg({ src, alt, className, draggable, size = 'w185', peek }) {
  const ref = React.useRef(null);
  const [show, setShow] = React.useState(false);
  const [direct, setDirect] = React.useState(false);   // proxy failed once → go direct
  React.useEffect(() => {
    if (show || !src) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setShow(true); return; }
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) {
        setShow(true); io.disconnect(); warmNeighbours(peek, size); return;
      }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [show, src]);
  const { url, prox } = lazyImgUrl(src, size);   // LazyImg only ever paints small covers (96px
  // shelf / 88px hall / 48-58px wall) — w185 is the honest ask there.
  return <img ref={ref} className={className} alt={alt || ''} draggable={draggable}
    src={show ? (direct ? url : prox) : undefined} loading="lazy" decoding="async"
    onError={() => { if (!direct && prox !== url) setDirect(true); }} />;
}

// If data.js ever fails to load (stale cache / partial deploy), a shape-complete stub
// keeps the app painting an empty library instead of white-screening on the destructures.
if (!window.CULTURE) window.CULTURE = { ITEMS: [], REGION_COLORS: {}, DECADE_COLORS: {}, REGION_NAMES: {}, MEDIA: [], PICKABLE_IDS: [] };

// ── LAZY DATA (audit 2026-07-18) ── index.html ships only data.js + imports.js +
// badges.js eagerly (~830 KB of what was a 13 MB blocking payload). The heavy id-keyed
// overlays load here on demand — first Reader open / Wishlist entry — plus an idle
// preload a few seconds after boot so they're usually resident before the first click.
// Injected URLs reuse the page's shared manual ?v= epoch (see index.html note).
const LAZY_SETS = {
  reader:   ['cast_data.js', 'omdb_data.js', 'books_data.js', 'game_imdb.js', 'filmweb_notes.js', 'notes_en.js', 'tmdb_data.js', 'script_mood.js', 'interpretations.js', 'rotation_links.js'],
  wishlist: ['wishlist.js', 'wishlist_cast.js', 'wishlist_pred.js', 'wishlist_blurbs.js'],
};
const _lazyState = {};   // set name → 'loading' | 'done'
const DATA_V = (() => { const s = document.querySelector('script[src*="?v="]'); const m = s && s.src.match(/\?v=(\w+)/); return m ? m[1] : ''; })();
const _lazyDoneCbs = [];
function loadLazySet(name) {
  if (_lazyState[name] === 'done' || _lazyState[name] === 'loading') return;
  _lazyState[name] = 'loading';
  let left = LAZY_SETS[name].length;
  const settle = () => { if (--left === 0) { _lazyState[name] = 'done'; _lazyDoneCbs.forEach(cb => cb()); } };
  for (const f of LAZY_SETS[name]) {
    const s = document.createElement('script');
    s.src = f + (DATA_V ? '?v=' + DATA_V : '');
    s.onload = settle; s.onerror = settle;   // a missing overlay means unenriched items, never a hang
    document.head.appendChild(s);
  }
}

// Spine body color = region or decade.
function spineBodyColor(item) {
  const { REGION_COLORS, DECADE_COLORS } = window.CULTURE;
  if (item.region && REGION_COLORS[item.region]) return REGION_COLORS[item.region];
  const decade = Math.floor((item.year || 1900) / 10) * 10;
  return DECADE_COLORS[decade] || DECADE_COLORS[1900];
}
// Band color = subtle darker derivative of body color (CSS color-mix).
function spineBandColor() {
  return 'color-mix(in oklab, currentColor 0%, rgba(0,0,0,.32))';
}

function spineWidth(item) {
  if (item.medium === 'TV' || item.medium === 'Animated Series') {
    if (item.totalMinutes) return Math.max(18, Math.min(60, Math.round((Math.log(item.totalMinutes) * 18.7 - 64) / 1.5)));
    if (item.seasons) return Math.max(18, Math.min(60, Math.round((22 + (Math.max(1, item.seasons) - 1) * 4) / 1.5)));
    if (item.length === 3) return 32;
    if (item.length === 2) return 26;
    if (item.length === 1) return 20;
    return 24;
  }
  if (item.medium === 'Games') {
    if (item.playtime) return Math.max(16, Math.min(46, Math.round(16 + item.playtime * 1.4)));
    if (item.length === 3) return 32;
    if (item.length === 2) return 26;
    if (item.length === 1) return 20;
    return 22;
  }
  if (item.medium === 'Books') {
    if (item.pages) return Math.max(18, Math.min(50, Math.round(18 + item.pages / 20)));
    if (item.length === 3) return 32;
    if (item.length === 2) return 26;
    if (item.length === 1) return 20;
    return 24;
  }
  // Movies, Feature Animation, Shorts — runtime in minutes
  // Calibrated so 120min = 26px (same as length=2) and 180min = 32px (same as length=3)
  if (item.runtime) return Math.max(16, Math.min(40, Math.round(14 + item.runtime / 10)));
  if (item.length === 3) return 32;
  if (item.length === 2) return 26;
  if (item.length === 1) return 20;
  if (item.medium === 'Shorts') return 16;
  return 22;
}

function formatRuntime(minutes) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// Centered visual order: [..., 5, 3, 1, 0, 2, 4, 6, ...] given data 0..N.
// The result is what gets rendered left-to-right in covers/mix mode.
function centerOrder(arr) {
  const out = [];
  arr.forEach((item, i) => {
    if (i % 2 === 0) out.push(item);
    else out.unshift(item);
  });
  return out;
}

function externalServiceName(link) {
  if (!link) return 'External';
  if (link.includes('goodreads')) return 'Goodreads';
  if (link.includes('imdb')) return 'IMDb';
  if (link.includes('last.fm')) return 'Last.fm';
  return 'Filmweb';
}

// Medium-aware labels for the "director" field.
function directorLabel(medium) {
  if (medium === 'Books') return 'Author';
  if (medium === 'TV')    return 'Creator';
  return 'Director';
}
function studioLabel(medium) {
  if (medium === 'TV')    return 'Network';
  if (medium === 'Games') return 'Studio';
  return 'Studio';
}

// Region code → display name (popup + sort).
const REGION_NAMES = {
  pl:'Poland', jp:'Japan', kr:'South Korea', us:'United States', uk:'United Kingdom',
  fr:'France', it:'Italy', de:'Germany', su:'Soviet Union', ru:'Russia', au:'Australia',
  ca:'Canada', ie:'Ireland', il:'Israel', se:'Sweden', fi:'Finland', ch:'Switzerland',
  eu:'Europe', other:'Other',
  es:'Spain', nl:'Netherlands', dk:'Denmark', cz:'Czechia', hu:'Hungary', bg:'Bulgaria', hr:'Croatia',
  gr:'Greece', br:'Brazil',
  hk:'Hong Kong', cn:'China', mx:'Mexico',
  tw:'Taiwan', ar:'Argentina', in:'India', lb:'Lebanon', eg:'Egypt', is:'Iceland', th:'Thailand', nz:'New Zealand',
  sg:'Singapore', ee:'Estonia', uy:'Uruguay', aq:'Antarctica', ge:'Georgia',
};
function regionName(code) { return REGION_NAMES[code] || null; }

// Parse search query: extract @YEAR / y:YEAR (release), in:YEAR (rated), r:N/r:N+/r:N-M (rating).
function parseQuery(raw) {
  const FIELD_MAP = {
    genre: 'genres', g: 'genres',
    actor: 'actors', cast: 'actors',
    director: 'directors', dir: 'directors',
    tag: 'tags',
    studio: 'studios',
    writer: 'writers', author: 'writers',
    dp: 'dps', cin: 'dps',
    region: 'regions', country: 'regions',
    highlight: 'highlights', badge: 'highlights',
    on: 'providers', provider: 'providers', watch: 'providers',
    title: 'title',
  };
  const result = {
    text: '', title: [], releaseYear: [], ratedYear: [], ratingFilter: [],
    genres: [], actors: [], directors: [], tags: [], studios: [],
    writers: [], dps: [], regions: [], highlights: [], providers: [],
  };
  const s = (raw || '').trim();
  if (!s) return result;

  // Find all field:value token starts (multi-word values are supported)
  const fieldRe = new RegExp(`\\b(${Object.keys(FIELD_MAP).join('|')}):`, 'gi');
  const tokens = [];
  let m;
  fieldRe.lastIndex = 0;
  while ((m = fieldRe.exec(s)) !== null) tokens.push({ start: m.index, prefixEnd: m.index + m[0].length, key: m[1].toLowerCase() });

  // Each token's value runs to the next token boundary
  for (let i = 0; i < tokens.length; i++) {
    const { prefixEnd, key } = tokens[i];
    const nextStart = i + 1 < tokens.length ? tokens[i + 1].start : s.length;
    const val = s.slice(prefixEnd, nextStart).trim();
    if (val) result[FIELD_MAP[key]].push(val.toLowerCase());
  }

  // Strip field:value spans from the string, then parse remaining for legacy tokens + plain text
  let rest = s;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const nextStart = i + 1 < tokens.length ? tokens[i + 1].start : s.length;
    rest = rest.slice(0, tokens[i].start) + ' ' + rest.slice(nextStart);
  }
  const parts = rest.trim().split(/\s+/);
  const text = [];
  for (const tok of parts) {
    if (!tok) continue;
    const colonT = tok.match(/^:(.+)$/);   // ":alien" → title-only search
    const atY = tok.match(/^@(\d{4})$/);
    const yY  = tok.match(/^y:(\d{4})$/i);
    const inY = tok.match(/^in:(\d{4})$/i);
    const rEx = tok.match(/^r:(\d+)(?:([+])|[-](\d+))?$/i);
    if      (colonT) result.title.push(colonT[1].toLowerCase());
    else if (atY) result.releaseYear.push(atY[1]);
    else if (yY)  result.releaseYear.push(yY[1]);
    else if (inY) result.ratedYear.push(inY[1]);
    else if (rEx) {
      const lo = parseInt(rEx[1], 10);
      if (rEx[2]) { for (let i = lo; i <= 10; i++) result.ratingFilter.push(String(i)); }
      else if (rEx[3]) { const hi = parseInt(rEx[3], 10); for (let i = lo; i <= hi; i++) result.ratingFilter.push(String(i)); }
      else result.ratingFilter.push(String(lo));
    } else text.push(tok);
  }
  result.text = text.join(' ');
  return result;
}

// ── Stats helpers ──
function getWeekStart(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return monday.toISOString().slice(0, 10);
}

function getWeekOfYear(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  const jan1 = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
}

function countBy(items, keyFn) {
  const map = {};
  items.forEach(it => {
    const k = keyFn(it);
    if (k != null && k !== '') map[k] = (map[k] || 0) + 1;
  });
  return map;
}

// ISO numeric → region code for world map
const ISO_TO_REGION = {
  840:'us', 826:'uk', 250:'fr', 276:'de', 392:'jp', 616:'pl', 380:'it',
  643:'ru',  // Russia – also displays su items
  410:'kr', 36:'au', 124:'ca', 372:'ie', 376:'il', 752:'se', 246:'fi',
  756:'ch', 724:'es', 528:'nl', 208:'dk', 203:'cz', 348:'hu', 100:'bg',
  191:'hr', 300:'gr', 76:'br',
  344:'hk', 156:'cn', 484:'mx',
  158:'tw', 32:'ar', 356:'in', 422:'lb', 818:'eg', 352:'is', 764:'th', 554:'nz',
  702:'sg', 233:'ee', 858:'uy',
  10:'aq',  // Antarctica — catch-all home for items of unknown origin
};

// Per-medium color hue for the choropleth + heatmap. Keys MUST match the actual
// medium strings (window.CULTURE.MEDIA) — 'Movies'/'Feature Animation', not
// 'Film'/'Animated Film' — or they silently fall back to the default orange.
const MEDIUM_MAP_HUE = {
  'All':'#e96846', 'Movies':'#e96846',
  'TV':'#fbbf24', 'Games':'#f472b6',
  'Animated Series':'#60a5fa', 'Feature Animation':'#c084fc',
  'Books':'#a3e635', 'Shorts':'#2dd4bf',
};

let _topoCache = null;

// ─────────── RatingHistogram ───────────
// Bins items into 1–10 by the chosen `source`:
//   'rating' → personal score (it.rating), 'fwAvg' → Filmweb avg (rounded).
// `onBar(n)` makes columns clickable (personal-rating mode); pass null for a
// display-only chart (Filmweb mode). `activeSet` = highlighted band strings.
// A 1–10 score for `it` from the chosen source (RT% → /10, Metacritic /100 → /10,
// IMDb rounded). Returns null when that source has no value for the item.
function scoreValue(it, source) {
  let v = null;
  if (source === 'rating')          v = it.rating != null ? parseFloat(it.rating) : null;
  else if (source === 'fwAvg')      v = it.fwAvg != null ? it.fwAvg : null;
  else if (source === 'imdb')       { const r = it.omdb && it.omdb.imdbRating; v = (r && r !== 'N/A') ? parseFloat(r) : null; }
  else if (source === 'rt')         { const r = omdbRating(it.omdb, 'Rotten Tomatoes'); v = r ? parseFloat(r) / 10 : null; }
  else if (source === 'metacritic') { const m = it.omdb && it.omdb.Metascore; v = (m && m !== 'N/A') ? parseFloat(m) / 10 : null; }
  return (v == null || isNaN(v)) ? null : Math.max(1, Math.min(10, Math.round(v)));
}

function RatingHistogram({ items, source, activeSet, onBar }) {
  const counts = React.useMemo(() => {
    const m = {};
    items.forEach(it => { const v = scoreValue(it, source); if (v != null) m[String(v)] = (m[String(v)] || 0) + 1; });
    return m;
  }, [items, source]);
  const max = Math.max(1, ...Object.values(counts));
  const SRC = { rating: '★', fwAvg: 'Filmweb ≈ ', imdb: 'IMDb ', rt: '🍅 ≈ ', metacritic: 'Metacritic ≈ ' }[source] || '';
  const clickable = !!onBar;
  return (
    <div className={`rating-hist${clickable ? '' : ' static'}`}>
      {[1,2,3,4,5,6,7,8,9,10].map(n => {
        const s = String(n);
        const c = counts[s] || 0;
        const active = activeSet.has(s);
        return (
          <div key={n} className={`rating-col${active ? ' active' : ''}`}
               onClick={clickable ? () => onBar(n) : undefined}
               title={`${c} ${c === 1 ? 'title' : 'titles'} · ${SRC}${n}`}>
            <div className="rating-cnt">{c || ''}</div>
            <div className="rating-bar" style={{ height: `${Math.max(3, (c/max)*80)}px` }}/>
            <div className="rating-lbl">{n}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── HBarHistogram (directors / studios / actors / etc.) ───────────
// countFn: optional alternative to keyFn for multi-value fields (e.g. cast arrays).
//   countFn(items) => { [name]: count }
function HBarHistogram({ items, keyFn, countFn, selected, onToggle, limit = 19, labelFn }) {
  const counts = React.useMemo(() => {
    const raw = countFn ? countFn(items) : countBy(items, keyFn);
    return Object.entries(raw)
      .filter(([k]) => k && k !== 'unknown')
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit);
  }, [items, keyFn, countFn, limit]);
  const max = counts.length ? counts[0][1] : 1;
  return (
    <div className="hbar-list">
      {counts.map(([name, count]) => {
        const active = selected.has(name);
        const label = labelFn ? labelFn(name) : name;
        return (
          <div key={name} className={`hbar-row${active ? ' active' : ''}`} onClick={() => onToggle(name)} title={label}>
            <div className="hbar-name">{label}</div>
            <div className="hbar-track">
              <div className="hbar-fill" style={{ width: `${(count/max)*100}%` }}/>
            </div>
            <div className="hbar-cnt">{count}</div>
          </div>
        );
      })}
    </div>
  );
}

// ─────────── ActivityHeatmap ───────────
function ActivityHeatmap({ items, selectedWeeks, onToggleWeek, medium = 'All' }) {
  const [tip, setTip] = React.useState(null);
  const hue = MEDIUM_MAP_HUE[medium] || MEDIUM_MAP_HUE['All'];

  const { grid, years, maxCount } = React.useMemo(() => {
    const g = {};
    items.forEach(it => {
      if (!it.watchedDate) return;
      const y = it.watchedDate.slice(0, 4);
      const w = getWeekOfYear(it.watchedDate);
      if (!g[y]) g[y] = {};
      g[y][w] = (g[y][w] || 0) + 1;
    });
    const yrs = Object.keys(g).sort((a, b) => b - a);
    const mx = Math.max(1, ...yrs.flatMap(y => Object.values(g[y])));
    return { grid: g, years: yrs, maxCount: mx };
  }, [items]);

  const WEEKS = Array.from({ length: 53 }, (_, i) => i + 1);
  const WEEK_LABELS = (() => {
    const labels = Array(53).fill('');
    [1,5,9,13,18,22,26,31,35,40,44,48].forEach((w, i) => {
      labels[w - 1] = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][i];
    });
    return labels;
  })();

  return (
    <div className="heatmap-wrap">
      <div className="heatmap-inner">
        <div className="heatmap-month-row">
          {WEEK_LABELS.map((m, i) => (
            <div key={i} className="heatmap-month-cell">{m}</div>
          ))}
        </div>
        <div className="heatmap-rows">
          {years.map(yr => (
            <div key={yr} className="heatmap-row">
              <div className="heatmap-year-lbl">{yr}</div>
              {WEEKS.map(w => {
                const count = grid[yr]?.[w] || 0;
                const weekKey = `${yr}-W${String(w).padStart(2,'0')}`;
                const sel = selectedWeeks.has(weekKey);
                const alpha = count === 0 ? 0 : 0.12 + (count / maxCount) * 0.88;
                return (
                  <div
                    key={w}
                    className={`heatmap-cell${sel ? ' selected' : ''}`}
                    style={{ background: count ? `color-mix(in srgb, ${hue} ${Math.round(alpha*100)}%, transparent)` : undefined }}
                    title={`${yr} week ${w}: ${count} items`}
                    onMouseEnter={e => setTip({ x: e.clientX, y: e.clientY, text: `${yr} wk ${w} · ${count} item${count!==1?'s':''}` })}
                    onMouseLeave={() => setTip(null)}
                    onClick={() => onToggleWeek(weekKey)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {tip && <div className="heatmap-tooltip" style={{ left: tip.x + 12, top: tip.y + 12 }}>{tip.text}</div>}
    </div>
  );
}

// ─────────── WorldMap ───────────
function WorldMap({ items, selectedCountries, onToggleCountry, medium = 'All' }) {
  const [topo, setTopo] = React.useState(_topoCache);
  const [tip, setTip] = React.useState(null);

  React.useEffect(() => {
    if (_topoCache) return;
    fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      .then(r => r.json()).then(t => { _topoCache = t; setTopo(t); });
  }, []);

  const { regionCounts, maxCount } = React.useMemo(() => {
    const rc = countBy(items, it => it.region);
    // Russia slot also covers su
    if (rc['su'] || rc['ru']) rc['_ru_combined'] = (rc['su'] || 0) + (rc['ru'] || 0);
    const mx = Math.max(1, ...Object.values(rc));
    return { regionCounts: rc, maxCount: mx };
  }, [items]);

  // Flat, clickable country ranking beside the map — guarantees tiny countries
  // (Hong Kong, Singapore…) are reachable even when their map blob is un-clickable.
  const countryList = React.useMemo(() => {
    const rc = { ...regionCounts };
    delete rc['_ru_combined'];
    if (rc['su']) { rc['ru'] = (rc['ru'] || 0) + rc['su']; delete rc['su']; }
    return Object.entries(rc).filter(([k]) => k).sort((a, b) => b[1] - a[1]);
  }, [regionCounts]);

  const hue = MEDIUM_MAP_HUE[medium] || MEDIUM_MAP_HUE['All'];

  if (!topo) return <div style={{ height:300, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--ink-faint)', fontFamily:'var(--mono)', fontSize:11 }}>Loading map…</div>;

  const d3 = window.d3, tj = window.topojson;
  const W = 960, H = 500;
  const projection = d3.geoNaturalEarth1().scale(153).translate([W/2, H/2]);
  const pathGen = d3.geoPath().projection(projection);
  const countries = tj.feature(topo, topo.objects.countries);

  return (
   <div className="world-map-layout">
    <div className="world-map-wrap">
      <svg className="world-map-svg" viewBox={`0 0 ${W} ${H}`}>
        {countries.features.map(f => {
          const isoNum = Number(f.id);
          const region = ISO_TO_REGION[isoNum];
          const count = region === 'ru' || region === 'su'
            ? (regionCounts['_ru_combined'] || 0)
            : (region ? (regionCounts[region] || 0) : 0);
          const alpha = count === 0 ? 0 : 0.1 + (count / maxCount) * 0.9;
          const fill = count > 0
            ? `color-mix(in srgb, ${hue} ${Math.round(alpha*100)}%, #2a2520)`
            : '#221f1b';
          const sel = region && selectedCountries.has(region);
          const d = pathGen(f);
          if (!d) return null;
          return (
            <path
              key={f.id}
              d={d}
              className={`map-path${region ? ' clickable' : ''}${sel ? ' selected' : ''}`}
              fill={fill}
              stroke="#1a1714"
              strokeWidth="0.3"
              onMouseEnter={e => {
                if (!region) return;
                const name = REGION_NAMES[region] || region;
                setTip({ x: e.clientX, y: e.clientY, text: `${name} · ${count} item${count!==1?'s':''}` });
              }}
              onMouseLeave={() => setTip(null)}
              onClick={() => region && onToggleCountry(region)}
            />
          );
        })}
      </svg>
      {tip && <div className="map-tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>{tip.text}</div>}
    </div>
    <div className="country-list">
      {countryList.map(([region, count]) => {
        const sel = selectedCountries.has(region);
        return (
          <div key={region} className={`country-row${sel ? ' active' : ''}`} onClick={() => onToggleCountry(region)}>
            <span className="country-name">{REGION_NAMES[region] || regionName(region) || region}</span>
            <span className="country-cnt">{count}</span>
          </div>
        );
      })}
    </div>
   </div>
  );
}

// ─────────── TasteProfile (Stats → "Taste" tab) ───────────
// Interprets the collection rather than just charting it: where your taste
// diverges from the crowd, how much time you've sunk in, your growth over time,
// and a one-line portrait. Pure reuse of existing + OMDb fields.
function communityScore(it, axis) {
  const o = it.omdb;
  if (axis === 'imdb')       { const v = o && o.imdbRating; return v && v !== 'N/A' ? parseFloat(v) : null; }
  if (axis === 'rt')         { const r = omdbRating(o, 'Rotten Tomatoes'); return r ? parseFloat(r) / 10 : null; }
  if (axis === 'metacritic') { const m = o && o.Metascore; return m && m !== 'N/A' ? parseFloat(m) / 10 : null; }
  return it.fwAvg != null ? parseFloat(it.fwAvg) : null;  // Filmweb
}

function formatSpan(minutes) {
  if (!minutes) return '0 h';
  if (minutes >= 1440) return `${(minutes / 1440).toFixed(1)} days`;
  return `${Math.round(minutes / 60)} h`;
}

// Distinctive subtag substrings worth surfacing even when rare — the gems buried
// in TMDb's long tail (structural / conceptual / formal hooks). Matched as substrings.
const NOTABLE_TAGS = ['fourth wall', 'nonlinear', 'unreliable narrator', 'time loop', 'time travel',
  'simulated reality', 'existential', 'surreal', 'absurdis', 'dystopia', 'post-apocalyptic', 'amnesia',
  'anthology', 'no dialogue', 'mockumentary', 'found footage', 'story within', 'flashback', 'rotoscop',
  'stop motion', 'psychedelic', 'rebellion', 'transhuman', 'body horror', 'cosmic horror', 'slow cinema',
  'one location', 'single location', 'real time', 'breaking the', 'metafiction', 'long take', 'one-shot',
  'black and white', 'silent film', 'minimalis', 'philosoph'];

// Palette explorer: combine standout badges + TMDb subtags into a live filter.
// Click a chip's LEFT half = AND, RIGHT half = OR (mobile taps land left → AND).
function TagBadgeExplorer({ items, onOpenItem }) {
  const [sel, setSel] = React.useState([]);   // [{kind:'badge'|'tag', value, op}]
  const MG = (window.CULTURE && window.CULTURE.MEDIA_GLYPH) || {};

  const { badges, tags, notableSet } = React.useMemo(() => {
    const b = {}, t = {};
    items.forEach(it => {
      (it.highlights || []).forEach(h => { if (HIGHLIGHTS[h]) b[h] = (b[h] || 0) + 1; });
      (it.tags || []).forEach(tag => { const k = String(tag).toLowerCase(); if (k) t[k] = (t[k] || 0) + 1; });
    });
    const popular = Object.entries(t).filter(([, c]) => c >= 3).sort((a, c) => c[1] - a[1]).slice(0, 55);
    const popKeys = new Set(popular.map(e => e[0]));
    const notable = Object.entries(t).filter(([tag]) => !popKeys.has(tag) && NOTABLE_TAGS.some(n => tag.includes(n)))
      .sort((a, c) => c[1] - a[1]);
    return {
      badges: Object.entries(b).sort((a, c) => c[1] - a[1]),
      tags: [...notable, ...popular],   // gems first, then the popular bulk
      notableSet: new Set(notable.map(e => e[0])),
    };
  }, [items]);

  const keyOf = (k, v) => k + ':' + v;
  const selMap = new Map(sel.map(c => [keyOf(c.kind, c.value), c.op]));
  const choose = (kind, value, op) => setSel(prev => {
    const k = keyOf(kind, value);
    const ex = prev.find(c => keyOf(c.kind, c.value) === k);
    if (ex) return ex.op === op ? prev.filter(c => keyOf(c.kind, c.value) !== k)
                                : prev.map(c => keyOf(c.kind, c.value) === k ? { ...c, op } : c);
    return [...prev, { kind, value, op }];
  });
  const has = (it, c) => c.kind === 'badge'
    ? (it.highlights || []).includes(c.value)
    : (it.tags || []).some(t => String(t).toLowerCase() === c.value);

  // Picks read LEFT TO RIGHT in the order they were clicked: each chip combines with everything
  // picked before it, AND narrowing and OR widening, so "Horrifying, then anthology as OR" means
  // either one. The first chip has no operator of its own. (Grouping every AND ahead of every OR
  // made a first pick behave as a hard AND whatever came after it.)
  const results = React.useMemo(() => {
    if (!sel.length) return [];
    let acc = new Set(items.filter(it => has(it, sel[0])));
    for (const c of sel.slice(1)) {
      acc = c.op === 'OR'
        ? new Set(items.filter(it => acc.has(it) || has(it, c)))
        : new Set([...acc].filter(it => has(it, c)));
    }
    return items.filter(it => acc.has(it));
  }, [items, sel]);

  // Live availability once something is picked: a chip's count is how many of the current
  // matches also carry it, i.e. what an AND would leave. A chip with no overlap is faded and
  // shows what an OR would ADD instead; clicking it adds it as OR whichever half is hit, since
  // an AND could only empty the results.
  const overlap = React.useMemo(() => {
    if (!sel.length) return null;
    const m = new Map();
    results.forEach(it => {
      (it.highlights || []).forEach(h => { const k = 'badge:' + h; m.set(k, (m.get(k) || 0) + 1); });
      new Set((it.tags || []).map(t => String(t).toLowerCase())).forEach(t => { const k = 'tag:' + t; m.set(k, (m.get(k) || 0) + 1); });
    });
    return m;
  }, [results, sel]);
  const chipState = (k, total) => {
    if (!overlap || selMap.has(k)) return { n: overlap ? (overlap.get(k) || 0) : total, dead: false };
    const n = overlap.get(k) || 0;
    return n ? { n, dead: false } : { n: '+' + total, dead: true };
  };

  const click = (e, kind, value) => {
    const k = keyOf(kind, value);
    // The first pick has no operator, so clicking it anywhere just removes it.
    if (!sel.length || (sel.length && keyOf(sel[0].kind, sel[0].value) === k))
      return setSel(prev => prev.length && keyOf(prev[0].kind, prev[0].value) === k ? prev.slice(1).map((c, i) => i ? c : { ...c, op: 'AND' }) : [...prev, { kind, value, op: 'AND' }]);
    if (!selMap.has(k) && !(overlap && overlap.get(k))) return choose(kind, value, 'OR');
    const r = e.currentTarget.getBoundingClientRect();
    choose(kind, value, (e.clientX - r.left) > r.width / 2 ? 'OR' : 'AND');
  };
  const opHint = sel.length ? 'Left half = AND · right half = OR' : undefined;
  const firstKey = sel.length ? keyOf(sel[0].kind, sel[0].value) : null;
  const labelOf = c => c.kind === 'badge' ? HIGHLIGHTS[c.value].label : c.value;

  const cls = op => `xchip${op ? ' sel ' + op.toLowerCase() : ''}`;
  return (
    <div className="explorer">
      <div className="explorer-hint">{sel.length
        ? <span>Next chip: <b>left = AND</b> narrows, <b>right = OR</b> widens; picks combine in the order clicked. Faded chips share nothing with the matches and add as OR.</span>
        : <span>Pick a chip to start. Mix badges + subtags.</span>}</div>
      <div className="explorer-rail">
        {badges.map(([h, c]) => { const op = selMap.get('badge:' + h); const st = chipState('badge:' + h, c); return (
          <button key={h} className={cls(op) + ' badge' + (st.dead && !op ? ' dead' : '')} onClick={e => click(e, 'badge', h)} title={st.dead ? 'Nothing in common with the current matches — adds as OR' : opHint}>
            {op && firstKey !== 'badge:' + h ? <span className="xop">{op === 'OR' ? '∨' : '∧'}</span> : null}{HIGHLIGHTS[h].emoji} {HIGHLIGHTS[h].label}<span className="xc">{st.n}</span>
          </button>
        ); })}
      </div>
      {tags.length > 0 && <div className="explorer-cloud">
        {tags.map(([t, c]) => { const op = selMap.get('tag:' + t); const st = chipState('tag:' + t, c); return (
          <button key={t} className={cls(op) + ' tag' + (notableSet.has(t) ? ' notable' : '') + (st.dead && !op ? ' dead' : '')} onClick={e => click(e, 'tag', t)} title={st.dead ? 'Nothing in common with the current matches — adds as OR' : opHint}>
            {op && firstKey !== 'tag:' + t ? <span className="xop">{op === 'OR' ? '∨' : '∧'}</span> : null}{t}<span className="xc">{st.n}</span>
          </button>
        ); })}
      </div>}
      {sel.length > 0 && (
        <div className="explorer-results">
          <div className="explorer-query">
            {sel.map((c, i) => <React.Fragment key={keyOf(c.kind, c.value)}>
              {i > 0 && <span className="qjoin"> {c.op === 'OR' ? 'or' : 'and'} </span>}<b>{labelOf(c)}</b>
            </React.Fragment>)}
          </div>
          <div className="explorer-count">{results.length} match{results.length !== 1 ? 'es' : ''}<button className="xclear" onClick={() => setSel([])}>clear</button></div>
          <div className="explorer-wall">
            {(() => {
              const wall = results.slice(0, 140);
              const wallSrcs = wall.map(it => it.poster || it.tmdbPoster || it.igdbCover || it.bookCover);
              return wall.map((it, i) => {
                const img = wallSrcs[i];
                return (
                  <a key={it.id} className="xcover" role="button" tabIndex={0} aria-label={displayTitle(it)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenItem && onOpenItem(it); } }}
                    onClick={() => onOpenItem && onOpenItem(it)} title={`${displayTitle(it)} (${it.year || ''})`}>
                    {img ? <LazyImg src={img} alt="" peek={{ list: wallSrcs, index: i }} />
                         : <span className="xcover-fallback" style={{ '--pf-bg': spineBodyColor(it) }}>{MG[it.medium] || '•'}</span>}
                  </a>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

// MONOTONE CUBIC through a series of points, as an SVG path (Fuad 2026-09-13: "smooth curves").
// Not Catmull-Rom, which is the usual one-liner: on spiky count data its control points overshoot,
// so a line that runs 0 → 40 → 0 bulges BELOW the baseline on the way back down and draws a year
// with negative titles in it. Fritsch–Carlson clamps the tangents so the curve can never leave the
// interval its own points define — it stays flat where the data is flat and never invents a peak
// between two samples. Falls back to a plain move/line for one- and two-point series.
const smoothPath = (pts) => {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  const seg = (a, b) => `L${b[0].toFixed(1)},${b[1].toFixed(1)}`;
  if (pts.length === 2) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}` + seg(pts[0], pts[1]);
  const N = pts.length, dx = [], d = [];
  for (let i = 0; i < N - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    d[i] = dx[i] === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx[i];
  }
  const m = [d[0]];
  for (let i = 1; i < N - 1; i++) m[i] = (d[i - 1] + d[i]) / 2;
  m[N - 1] = d[N - 2];
  for (let i = 0; i < N - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    if (a < 0) m[i] = 0;
    if (b < 0) m[i + 1] = 0;
    const s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let out = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < N - 1; i++) {
    const c1x = pts[i][0] + dx[i] / 3, c1y = pts[i][1] + (m[i] * dx[i]) / 3;
    const c2x = pts[i + 1][0] - dx[i] / 3, c2y = pts[i + 1][1] - (m[i + 1] * dx[i]) / 3;
    out += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return out;
};

// Divergence, time spent and the fingerprint are hidden, not removed (Fuad 2026-09-24).
const SHOW_TASTE_DETAIL = false;

function TasteProfile({ items, onOpenItem }) {
  const [axis, setAxis] = React.useState('filmweb');   // community baseline
  const [hoverYear, setHoverYear] = React.useState(null);   // index into timeline.years

  const contrarian = React.useMemo(() => {
    const rows = [];
    items.forEach(it => {
      const me = parseFloat(it.rating);
      const them = communityScore(it, axis);
      if (!isNaN(me) && them != null && !isNaN(them))
        rows.push({ it, me, them, delta: +(me - them).toFixed(1) });
    });
    const higher = [...rows].sort((a, b) => b.delta - a.delta).filter(r => r.delta > 0).slice(0, 8);
    const lower  = [...rows].sort((a, b) => a.delta - b.delta).filter(r => r.delta < 0).slice(0, 8);
    return { higher, lower, n: rows.length };
  }, [items, axis]);

  const time = React.useMemo(() => {
    const by = {}; let total = 0;
    items.forEach(it => { const m = itemDurationMinutes(it); if (m > 0) { by[it.medium] = (by[it.medium] || 0) + m; total += m; } });
    return { by: Object.entries(by).sort((a, b) => b[1] - a[1]), total };
  }, [items]);

  const timeline = React.useMemo(() => {
    const dated = items.filter(i => i.watchedDate);
    const years = [...new Set(dated.map(i => i.watchedDate.slice(0, 4)))].sort();
    if (years.length < 2) return null;
    const yi = {}; years.forEach((y, i) => { yi[y] = i; });
    const series = {};                 // medium -> counts per year
    const totals = years.map(() => 0);
    dated.forEach(i => {
      const j = yi[i.watchedDate.slice(0, 4)];
      (series[i.medium] || (series[i.medium] = years.map(() => 0)))[j]++;
      totals[j]++;
    });
    const mediums = Object.keys(series).sort((a, b) =>
      series[b].reduce((x, y) => x + y, 0) - series[a].reduce((x, y) => x + y, 0));
    const peakIdx = totals.indexOf(Math.max(...totals));
    return { years, series, totals, mediums, total: dated.length, peak: totals[peakIdx], peakYear: years[peakIdx] };
  }, [items]);

  const fingerprint = React.useMemo(() => {
    const top = (map) => { const e = Object.entries(map).sort((a, b) => b[1] - a[1]); return e.length ? e[0] : null; };
    const decade = top(countBy(items, it => it.year ? `${Math.floor(it.year / 10) * 10}s` : null));
    const country = top(countBy(items, it => regionName(it.region)));
    const director = top(countBy(items, it => it.director));
    const gmap = {}; items.forEach(it => (it.genres || []).forEach(g => { gmap[g] = (gmap[g] || 0) + 1; }));
    const genre = top(gmap);
    const bmap = {}; items.forEach(it => (it.highlights || []).forEach(h => { if (HIGHLIGHTS[h]) bmap[h] = (bmap[h] || 0) + 1; }));
    const badge = top(bmap);
    const tmap = {}; items.forEach(it => (it.tags || []).forEach(t => { const k = String(t).toLowerCase(); if (k) tmap[k] = (tmap[k] || 0) + 1; }));
    const tag = top(tmap);
    const ymap = {}; items.forEach(it => { if (it.watchedDate) { const y = it.watchedDate.slice(0, 4); ymap[y] = (ymap[y] || 0) + 1; } });
    const busiest = top(ymap);
    const rated = items.map(it => parseFloat(it.rating)).filter(v => !isNaN(v));
    const avg = rated.length ? (rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : null;
    return { decade, country, director, genre, badge, tag, busiest, avg, rated: rated.length };
  }, [items]);

  const Row = ({ r }) => (
    <div className="taste-row" onClick={() => onOpenItem && onOpenItem(r.it)} title={`${displayTitle(r.it)} (${r.it.year})`}>
      <span className="taste-row-title">{displayTitle(r.it)}</span>
      <span className="taste-row-scores">
        <span className="me">★{r.me}</span>
        <span className="vs">vs {r.them}</span>
        <span className={`delta ${r.delta > 0 ? 'pos' : 'neg'}`}>{r.delta > 0 ? '+' : ''}{r.delta}</span>
      </span>
    </div>
  );

  return (
    <div className="taste">
      <div className="stats-section">
        <div className="stats-section-title">Palette — explore by badge × tag</div>
        <TagBadgeExplorer items={items} onOpenItem={onOpenItem} />
      </div>
      {SHOW_TASTE_DETAIL && <React.Fragment>
      <div className="stats-section">
        <div className="stats-section-title-row">
          <div className="stats-section-title">Where your taste diverges{contrarian.n ? '' : ' — needs rated titles with a community score'}</div>
          <div className="rating-source-toggle">
            <button data-active={axis === 'filmweb'} onClick={() => setAxis('filmweb')}>vs Filmweb</button>
            <button data-active={axis === 'imdb'} onClick={() => setAxis('imdb')}>vs IMDb</button>
            <button data-active={axis === 'rt'} onClick={() => setAxis('rt')}>vs RT</button>
            <button data-active={axis === 'metacritic'} onClick={() => setAxis('metacritic')}>vs Metacritic</button>
          </div>
        </div>
        {contrarian.n > 0 && (
          <div className="taste-two">
            <div className="taste-col">
              <div className="taste-col-head">You rated higher</div>
              {contrarian.higher.length ? contrarian.higher.map(r => <Row key={r.it.id} r={r} />) : <div className="taste-empty">—</div>}
            </div>
            <div className="taste-col">
              <div className="taste-col-head">Lower than the crowd</div>
              {contrarian.lower.length ? contrarian.lower.map(r => <Row key={r.it.id} r={r} />) : <div className="taste-empty">—</div>}
            </div>
          </div>
        )}
      </div>

      <div className="stats-two-col">
        <div className="stats-section">
          <div className="stats-section-title">Time spent</div>
          <div className="taste-time-total">≈ {formatSpan(time.total)}</div>
          <div className="taste-time-list">
            {time.by.map(([m, mins]) => (
              <div key={m} className="taste-time-row"><span>{m}</span><span>{formatSpan(mins)}</span></div>
            ))}
            {!time.by.length && <div className="taste-empty">No duration data yet.</div>}
          </div>
        </div>

        <div className="stats-section">
          <div className="stats-section-title">Taste fingerprint</div>
          <div className="taste-fp">
            {fingerprint.decade   && <div><span className="k">Era</span><span className="v">{fingerprint.decade[0]} · {fingerprint.decade[1]} titles</span></div>}
            {fingerprint.country  && <div><span className="k">Home</span><span className="v">{fingerprint.country[0]} · {fingerprint.country[1]}</span></div>}
            {fingerprint.genre    && <div><span className="k">Genre</span><span className="v">{fingerprint.genre[0]} · {fingerprint.genre[1]}</span></div>}
            {fingerprint.director && <div><span className="k">Most-seen</span><span className="v">{fingerprint.director[0]} · {fingerprint.director[1]}</span></div>}
            {fingerprint.badge    && HIGHLIGHTS[fingerprint.badge[0]] && <div><span className="k">Signature badge</span><span className="v">{HIGHLIGHTS[fingerprint.badge[0]].emoji} {HIGHLIGHTS[fingerprint.badge[0]].label} · {fingerprint.badge[1]}</span></div>}
            {fingerprint.tag      && <div><span className="k">Signature tag</span><span className="v">{fingerprint.tag[0]} · {fingerprint.tag[1]}</span></div>}
            {fingerprint.busiest  && <div><span className="k">Busiest year</span><span className="v">{fingerprint.busiest[0]} · {fingerprint.busiest[1]} titles</span></div>}
            {fingerprint.avg      && <div><span className="k">Avg rating</span><span className="v">★ {fingerprint.avg} · {fingerprint.rated} rated</span></div>}
          </div>
        </div>
      </div>
      </React.Fragment>}

      {timeline && (() => {
        // SMALL MULTIPLES (Fuad 2026-09-13). Seven series in one 76px box tangled on any scale that
        // made them all visible. The log axis did not cause that — it revealed it; linear had simply
        // been hiding six of the seven flat against the floor, which reads as a clean chart only
        // because most of the data is invisible. One row per medium instead, so shapes are compared
        // by scanning DOWN a column of identical frames rather than by untangling colours in one.
        // The scale is SHARED across rows — a single vmax over every medium-year cell — so a tall
        // curve means a big year in absolute terms and the rows stay honestly comparable. Per-row
        // normalisation would make each row prettier and throw exactly that away, turning 90 books
        // and 1,133 films into the same mountain.
        // What this costs: the crossover read ("2021 is where shorts passed movies") is gone, since
        // no two series share an axis any more. The legend's show/hide toggles go with it — every
        // medium now has its own row, so there is nothing left to hide.
        const W = 320, H = 22, PAD = 3;
        const ys = timeline.years, n = ys.length;
        const vmax = Math.max(1, ...timeline.mediums.flatMap(m => timeline.series[m]));
        const X = i => n > 1 ? (i / (n - 1)) * W : 0;
        // log1p, not log: a count of 0 is ordinary here (a medium you touched one year and not the
        // next) and log(0) is -Infinity, while log1p sends 0 to 0 and leaves the baseline exactly
        // where the eye expects it.
        const Y = c => H - PAD - (Math.log1p(c) / Math.log1p(vmax)) * (H - PAD * 2);
        // Hovering any row picks the nearest year for ALL rows at once, so one column of dots reads
        // straight down; each row's count column shows that year's figure while the pointer is in.
        const hy = hoverYear != null && hoverYear < n ? hoverYear : null;
        const pickYear = (e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          setHoverYear(Math.round(f * (n - 1)));
        };
        return (
          <div className="stats-section" style={{ marginBottom: 0 }}>
            <div className="stats-section-title">Titles seen per year — {timeline.total} dated · peak {timeline.peak} in {timeline.peakYear} · log scale, shared
              {hy != null && <span className="tsm-hover-note"> · {ys[hy]}: {timeline.totals[hy]} titles</span>}</div>
            <div className="taste-sm" onPointerLeave={() => setHoverYear(null)}>
              {timeline.mediums.map(m => {
                const s = timeline.series[m];
                const tot = s.reduce((a, b) => a + b, 0);
                const pk = s.indexOf(Math.max(...s));
                const hue = MEDIUM_MAP_HUE[m] || MEDIUM_MAP_HUE['All'];
                const d = smoothPath(ys.map((_, i) => [X(i), Y(s[i])]));
                return (
                  <div className="tsm-row" key={m} title={hy == null ? `${m} — ${tot} titles · peak ${s[pk]} in ${ys[pk]}` : undefined}>
                    <span className="tsm-swatch" style={{ background: hue }} />
                    <span className="tsm-name">{m}</span>
                    <span className={`tsm-cnt${hy != null ? ' on' : ''}`}>{hy != null ? s[hy] : tot}</span>
                    <div className="tsm-plot" onPointerMove={pickYear} onPointerDown={pickYear}>
                    {/* preserveAspectRatio="none" so every row is the same height whatever the column
                        width; non-scaling-stroke keeps the line 1.3 device px through that stretch */}
                    <svg className="tsm-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
                      {/* THE FILL IS WHAT MAKES A SHARED SCALE READABLE. Stroke alone leaves each row
                          a thin line floating in an empty box, and the eye cannot weigh one row
                          against the next — which is the whole point of sharing the scale. Area does
                          it at a glance: Movies a thick band the width of the chart, Books a thin
                          one, while the top edge still carries the year-to-year shape. */}
                      <path d={`${d} L${W},${H - PAD} L0,${H - PAD} Z`} fill={hue} fillOpacity=".2" stroke="none" />
                      <path fill="none" stroke={hue} strokeWidth="1.3" strokeLinecap="round"
                        strokeLinejoin="round" vectorEffect="non-scaling-stroke" d={d} />
                    </svg>
                    {/* the dot is HTML, not SVG: the stretched viewBox would draw a circle as an ellipse */}
                    {hy != null && <React.Fragment>
                      <span className="tsm-guide" style={{ left: `${X(hy) / W * 100}%` }} />
                      <span className="tsm-dot" style={{ left: `${X(hy) / W * 100}%`, top: `${Y(s[hy]) / H * 100}%`, background: hue }} />
                    </React.Fragment>}
                    </div>
                  </div>
                );
              })}
              <div className="tsm-axis">
                {ys.map((y, i) => <span key={y} className={i === hy ? 'on' : ''}>{"’" + y.slice(2)}</span>)}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─────────── WishlistPicker (Stats, wishlist only) — "what to watch next" ───────────
function wlScore(it) {
  const f = it.fwAvg != null ? parseFloat(it.fwAvg) : null;
  const i = it.omdb && it.omdb.imdbRating && it.omdb.imdbRating !== 'N/A' ? parseFloat(it.omdb.imdbRating) : null;
  return f != null ? f : i;
}
// One picker row. Defined at MODULE scope on purpose (Fuad 2026-09-28: re-rolling "Surprise me"
// bounced the Stats modal to the top). As an inline component inside WishlistPicker it was a new
// component type on every render, so a re-roll unmounted and rebuilt all three rows — the focused
// re-roll button included — and the modal's scroller snapped back to 0.
function WlPickRow({ title, list, sub, MG, onOpenItem }) {
  if (!list.length) return null;
  const listSrcs = list.map(it => it.poster || it.tmdbPoster || it.igdbCover || it.bookCover);
  return (
    <div className="wl-pick-row">
      <div className="wl-pick-head"><span className="stats-section-title">{title}</span>{sub}</div>
      <div className="explorer-wall">
        {list.map((it, i) => { const img = listSrcs[i]; return (
          <a key={it.id} className="xcover" onClick={() => onOpenItem && onOpenItem(it)} title={`${displayTitle(it)} (${it.year || ''})${wlScore(it) ? ' · ⌀ ' + wlScore(it) : ''}`}>
            {img ? <LazyImg src={img} alt="" peek={{ list: listSrcs, index: i }} /> : <span className="xcover-fallback" style={{ '--pf-bg': spineBodyColor(it) }}>{MG[it.medium] || '•'}</span>}
          </a>); })}
      </div>
    </div>
  );
}
function WishlistPicker({ items, seenItems, onOpenItem }) {
  const [seed, setSeed] = React.useState(0);
  const MG = (window.CULTURE && window.CULTURE.MEDIA_GLYPH) || {};

  const acclaimed = React.useMemo(() => [...items]
    .filter(it => wlScore(it) != null && (it.voteCount == null || it.voteCount >= 1000))
    .sort((a, b) => wlScore(b) - wlScore(a)).slice(0, 18), [items]);

  const tasteMatch = React.useMemo(() => {
    const g = {}, d = {};
    seenItems.forEach(it => { (it.genres || []).forEach(x => g[x] = (g[x] || 0) + 1); if (it.director) d[it.director] = (d[it.director] || 0) + 1; });
    const topG = new Set(Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 8).map(e => e[0]));
    const topD = new Set(Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 40).map(e => e[0]));
    return items.map(it => {
      let s = 0; (it.genres || []).forEach(x => { if (topG.has(x)) s++; }); if (it.director && topD.has(it.director)) s += 2;
      return { it, s };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s || (wlScore(b.it) || 0) - (wlScore(a.it) || 0)).slice(0, 18).map(x => x.it);
  }, [items, seenItems]);

  const surprise = React.useMemo(() => {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, 12);
  }, [items, seed]);

  return (
    <div className="stats-section">
      <div className="stats-section-title" style={{ marginBottom: 10 }}>Pick your next watch — {items.length} on the list</div>
      <WlPickRow MG={MG} onOpenItem={onOpenItem} title="Acclaimed & unseen" list={acclaimed} sub={<span className="wl-pick-sub">highest community score</span>} />
      <WlPickRow MG={MG} onOpenItem={onOpenItem} title="More of what you love" list={tasteMatch} sub={<span className="wl-pick-sub">your top genres & directors</span>} />
      <WlPickRow MG={MG} onOpenItem={onOpenItem} title="Surprise me" list={surprise} sub={<button className="xclear" onClick={() => setSeed(s => s + 1)}>re-roll</button>} />
    </div>
  );
}

// ─────────── MyTaste (Stats → "My Taste" tab) — the taste read, as prose ───────────
function MyTaste({ items }) {
  // A few live superlatives pulled from the current medium filter, to sit under the essay.
  const stat = React.useMemo(() => {
    const rated = items.filter(i => i.rating);
    const tens = rated.filter(i => parseFloat(i.rating) >= 10).length;
    const count = (key) => {
      const c = {};
      for (const i of items) { const v = i[key]; if (v) c[v] = (c[v] || 0) + 1; }
      return Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    };
    const topRegion = count('region');
    const decs = {};
    for (const i of items) if (i.year) { const d = Math.floor(i.year / 10) * 10; decs[d] = (decs[d] || 0) + 1; }
    const topDec = Object.entries(decs).sort((a, b) => b[1] - a[1])[0];
    return { total: items.length, tens,
      region: topRegion ? (REGION_NAMES[topRegion[0]] || topRegion[0]) : null,
      decade: topDec ? topDec[0] + 's' : null };
  }, [items]);

  const WALLS = [
    ['Execution of a format is the supreme value',
      "More than theme, more than beauty. Your own notes give it away — execution, exhaustion, vivisection. You reward work that picks a formal frame and drains it completely: one room and twelve jurors earns a 10 while sprawling consensus masterpieces settle at 8. A chosen constraint, pushed to its limit, is the thing you trust most."],
    ['The cognitive shift is the summit',
      "Not a twist for its own sake, but work where the experience reframes itself — where what you did or believed while watching or playing turns out to be part of the piece. It is the interactive-complicity version of the format obsession, which is exactly why games hold so many of your highest marks. There is no ceiling on it, so it sits above everything else."],
    ['Social vivisection under pressure',
      "Capitalism, media, institutions, class — dissected with teeth. The notes keep reaching for przekrój społeczny and naturalizm. La Haine, The Housemaid, Network, Squid Game, BioShock: society cut open while it is still moving. Satire is only the comic slice of this; the whole is wider and colder."],
    ['Devastation, but only when earned',
      "Emotional demolition is proof of seriousness — the war films anchor the whole canon — but devastation without formal control does not rank. A restraint-heavy prestige weepie lands at a 6 while three minutes of a perfectly built concept earns a 10. The feeling has to be engineered, not merely delivered."],
    ['You rate the experience, not the reputation',
      "No prestige bias in either direction. Revered classics that leave you cold sit at 6–7; a genre film that detonated something in you gets a 10. A 7 means good, correct, admired. A 9 or 10 means it did something to you. The only currency is force of execution — which is why you will defend intensity the mainstream flinches from, and shrug at monuments everyone else bows to."],
  ];

  return (
    <div className="stats-section mytaste">
      <div className="mytaste-lead">
        A reading of the collection — the five things it is really about.
      </div>
      <div className="mytaste-strip">
        {stat.total ? <span>{stat.total} in view</span> : null}
        {stat.tens ? <span>{stat.tens} perfect scores</span> : null}
        {stat.region ? <span>most from {stat.region}</span> : null}
        {stat.decade ? <span>peak decade {stat.decade}</span> : null}
      </div>
      {WALLS.map(([h, body], n) => (
        <div className="mytaste-wall" key={n}>
          <div className="mytaste-wall-h"><span className="mytaste-num">{n + 1}</span>{h}</div>
          <p>{body}</p>
        </div>
      ))}
      <div className="mytaste-foot">
        Secondary threads: a love of the concentrated short and the anthology; both dialogue extremes,
        hyper-verbal and near-wordless; a Pacific triangle of Korean intensity, Japanese experiment and the
        Polish home canon around the American spine; animation as fully first-class; and a book-and-game
        shelf that is the cognitive shift translated into other forms. — read by Fable 5
      </div>
    </div>
  );
}

// ─────────── Halls (Stats → "Halls" tab) — the badge legend, then the taste read ───────────
// The per-badge poster halls that used to sit under the legend doubled up with Explore's badge ×
// tag palette, so My Taste took their place (Fuad 2026-09-24).
function Halls({ items }) {
  return (
    <div className="stats-section halls">
      <div className="badge-legend">
        <div className="stats-section-title">Badge legend — hover any badge anywhere for its meaning</div>
        <div className="legend-grid">
          {Object.entries(HIGHLIGHTS).map(([k, v]) => (
            <div className="legend-item" key={k} title={v.desc}>
              <span className="legend-emoji">{v.emoji}</span>
              <span className="legend-text"><b>{v.label}</b><span className="legend-desc">{v.desc}</span></span>
            </div>
          ))}
        </div>
      </div>
      <MyTaste items={items} />
    </div>
  );
}

// ─────────── StatsModal ───────────
function StatsModal({ allItems, library, seenItemsForTaste, onClose, onOpenItem, selectedRatings, onToggleRating, selectedDirectors, onToggleDirector, selectedStudios, onToggleStudio, selectedWeeks, onToggleWeek, selectedCountries, onToggleCountry, selectedActors, onToggleActor, selectedWriters, onToggleWriter, selectedCinematographers, onToggleCinematographer, selectedAnimDirectors, onToggleAnimDirector, selectedCompanies, onToggleCompany, selectedComposers, onToggleComposer, selectedHighlights, onToggleHighlight }) {
  const { MEDIA } = window.CULTURE;
  const LEFT_VIEW_LABELS  = { directors: 'Directors · Creators · Authors', actors: 'Actors', writers: 'Writers · Screenwriters', cinematographers: 'Cinematographers', animationDirectors: 'Animation Directors' };
  const RIGHT_VIEW_LABELS = { studios: 'Studios · Networks · Publishers', companies: 'Production Companies', composers: 'Composers', badges: 'Standout badges' };
  const [medium, setMedium] = React.useState('All');
  const [leftView, setLeftView] = React.useState('directors');
  const [rightView, setRightView] = React.useState('studios');
  // Rating distribution bins by personal score or Filmweb avg — whichever the
  // collection has. Wishlist has no personal score, so it opens on Filmweb.
  const ratingSources = [
    ['rating', 'Mine'], ['fwAvg', 'Filmweb'], ['imdb', 'IMDb'], ['rt', 'RT'], ['metacritic', 'Metacritic'],
  ].filter(([k]) => allItems.some(i => scoreValue(i, k) != null));
  const [ratingSource, setRatingSource] = React.useState(
    () => allItems.some(i => i.rating) ? 'rating' : 'fwAvg'
  );
  const [on, setOn] = React.useState(false);
  const [tab, setTab] = React.useState('charts');   // 'charts' | 'taste'
  React.useEffect(() => { requestAnimationFrame(() => setOn(true)); }, []);

  const statItems = React.useMemo(
    () => medium === 'All' ? allItems : allItems.filter(i => i.medium === medium),
    [allItems, medium]
  );

  const totalWithDate = statItems.filter(i => i.watchedDate).length;

  return (
    <div className={`stats-backdrop${on ? ' on' : ''}`} onClick={onClose}>
      <div className="stats-modal" onClick={e => e.stopPropagation()}>
        <button className="stats-close" onClick={onClose}>
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeLinecap="round"/>
          </svg>
        </button>
        <div className="stats-head">
          <h2>Stats<span className="dot">.</span></h2>
          <div className="stats-subtitle">{allItems.length} entries &nbsp;·&nbsp; {totalWithDate} with date</div>
        </div>
        <div className="stats-tabs">
          <button className={`stats-tab${tab === 'charts' ? ' active' : ''}`} onClick={() => setTab('charts')}>Charts</button>
          <button className={`stats-tab${tab === 'halls' ? ' active' : ''}`} onClick={() => setTab('halls')}>Halls</button>
          <button className={`stats-tab${tab === 'taste' ? ' active' : ''}`} onClick={() => setTab('taste')}>Explore</button>
        </div>

        <div className="stats-medium-tabs">
          {['All', ...MEDIA].map(m => (
            <button key={m} className={`stats-medium-tab${medium === m ? ' active' : ''}`} onClick={() => setMedium(m)}>{m}</button>
          ))}
        </div>

        {tab === 'halls' && <Halls items={statItems} />}
        {/* the wishlist picker lives under Explore, not Charts (Fuad 2026-09-28: it landed on the first stats page) */}
        {tab === 'taste' && library === 'wishlist' && <WishlistPicker items={statItems} seenItems={seenItemsForTaste || []} onOpenItem={onOpenItem} />}
        {tab === 'taste' && <TasteProfile items={statItems} onOpenItem={onOpenItem} />}

        {tab === 'charts' && <React.Fragment>
        <div className="stats-section">
          <div className="stats-section-title-row">
            <div className="stats-section-title">
              {'Rating distribution — ' + ({ rating: 'your score · click to filter', fwAvg: 'Filmweb community average', imdb: 'IMDb rating (→10)', rt: 'Rotten Tomatoes (→10)', metacritic: 'Metacritic (→10)' }[ratingSource] || ratingSource)}
            </div>
            {ratingSources.length > 1 && (
              <div className="rating-source-toggle">
                {ratingSources.map(([k, label]) => (
                  <button key={k} data-active={ratingSource === k} onClick={() => setRatingSource(k)}>{label}</button>
                ))}
              </div>
            )}
          </div>
          <RatingHistogram
            items={statItems}
            source={ratingSource}
            activeSet={ratingSource === 'rating' ? selectedRatings : new Set()}
            onBar={ratingSource === 'rating' ? (n => onToggleRating(String(n))) : null}
          />
        </div>

        <div className="stats-two-col">
          <div className="stats-section">
            <div className="stats-view-head">
              <span className="stats-section-title">{LEFT_VIEW_LABELS[leftView]}</span>
              <span className="stats-view-chevron">▾</span>
              <select value={leftView} onChange={e => setLeftView(e.target.value)} className="stats-view-select-overlay" aria-label="Choose people view">
                <option value="directors">Directors · Creators · Authors</option>
                <option value="actors">Actors</option>
                <option value="writers">Writers · Screenwriters</option>
                <option value="cinematographers">Cinematographers</option>
                <option value="animationDirectors">Animation Directors</option>
              </select>
            </div>
            {leftView === 'directors'  && <HBarHistogram items={statItems} keyFn={it => it.director} selected={selectedDirectors} onToggle={onToggleDirector} />}
            {leftView === 'actors'     && <HBarHistogram items={statItems}
                countFn={its => { const m = {}; its.forEach(it => (it.cast||[]).forEach(a => { m[a] = (m[a]||0)+1; })); return m; }}
                selected={selectedActors} onToggle={onToggleActor} />}
            {leftView === 'writers'    && <HBarHistogram items={statItems} keyFn={it => it.writer || null} selected={selectedWriters} onToggle={onToggleWriter} />}
            {leftView === 'cinematographers' && <HBarHistogram items={statItems} keyFn={it => it.cinematographer || null} selected={selectedCinematographers} onToggle={onToggleCinematographer} />}
            {leftView === 'animationDirectors' && <HBarHistogram items={statItems} keyFn={it => it.animationDirector || null} selected={selectedAnimDirectors} onToggle={onToggleAnimDirector} />}
          </div>

          <div className="stats-section">
            <div className="stats-view-head">
              <span className="stats-section-title">{RIGHT_VIEW_LABELS[rightView]}</span>
              <span className="stats-view-chevron">▾</span>
              <select value={rightView} onChange={e => setRightView(e.target.value)} className="stats-view-select-overlay" aria-label="Choose studio view">
                <option value="studios">Studios · Networks · Publishers</option>
                <option value="companies">Production Companies</option>
                <option value="composers">Composers</option>
                <option value="badges">Standout badges</option>
              </select>
            </div>
            {rightView === 'studios'   && <HBarHistogram items={statItems} keyFn={it => it.studio} selected={selectedStudios} onToggle={onToggleStudio} />}
            {rightView === 'companies' && <HBarHistogram items={statItems}
                countFn={its => { const m = {}; its.forEach(it => (it.productionCompanies||[]).forEach(c => { m[c] = (m[c]||0)+1; })); return m; }}
                selected={selectedCompanies} onToggle={onToggleCompany} />}
            {rightView === 'composers' && <HBarHistogram items={statItems} keyFn={it => it.composer || null} selected={selectedComposers} onToggle={onToggleComposer} />}
            {rightView === 'badges'    && <HBarHistogram items={statItems}
                countFn={its => { const m = {}; its.forEach(it => (it.highlights||[]).forEach(h => { if (HIGHLIGHTS[h]) m[h] = (m[h]||0)+1; })); return m; }}
                labelFn={h => HIGHLIGHTS[h] ? `${HIGHLIGHTS[h].emoji} ${HIGHLIGHTS[h].label}` : h}
                selected={selectedHighlights} onToggle={onToggleHighlight} />}
          </div>
        </div>

        <div className="stats-section">
          <div className="stats-section-title">Activity heatmap — click weeks to filter library</div>
          <ActivityHeatmap items={statItems} selectedWeeks={selectedWeeks} onToggleWeek={onToggleWeek} medium={medium} />
        </div>

        <div className="stats-section" style={{ marginBottom: 0 }}>
          <div className="stats-section-title">Country breakdown — click to filter library</div>
          <WorldMap items={statItems} selectedCountries={selectedCountries} onToggleCountry={onToggleCountry} medium={medium} />
        </div>
        </React.Fragment>}
      </div>
    </div>
  );
}

// Release-year buckets for the Wishlist's bottom chips: 5-year blocks from 1980
// onward, whole decades before that.
function releaseBucketKey(y) {
  if (!y) return null;
  if (y >= 1980) { const s = y - (y % 5); return `${s}-${s + 4}`; }
  const s = y - (y % 10); return `${s}s`;
}
function releaseBucketLabel(key) {
  if (key.endsWith('s')) return key;                 // "1970s"
  const [a, b] = key.split('-'); return `${a}–${b.slice(2)}`;  // "1985–89"
}
function releaseBucketStart(key) {
  return parseInt(key, 10);
}

// Normalises content length to minutes for cross-media duration sort.
function itemDurationMinutes(item) {
  if (item.medium === 'TV' || item.medium === 'Animated Series') {
    if (item.totalMinutes) return item.totalMinutes;
    if (item.seasons) return item.seasons * 10 * 45;
    return 0;
  }
  if (item.medium === 'Games') return (item.playtime || 0) * 60;
  if (item.medium === 'Books') return (item.pages || 0) / 4;
  return item.runtime || 0; // Movies, Feature Animation, Shorts
}

// Sort a list by the chosen key. Stable-ish with title tiebreak.
// Maps a wishlist `priority` (number 1–5, or hi/med/lo string) to a sortable
// rank. Unset → 0 so un-prioritised items fall to fwAvg tiebreak.
function priorityRank(p) {
  if (p == null) return 0;
  if (typeof p === 'number') return p;
  const s = String(p).toLowerCase();
  if (s === 'high' || s === 'hi') return 3;
  if (s === 'med'  || s === 'medium') return 2;
  if (s === 'low'  || s === 'lo') return 1;
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

// English display title, falling back to the stored (original) title.
function displayTitle(it) { return it.enTitle || it.title; }

// Attach the separate enrichment files (omdb_data.js / books_data.js) at runtime.
// OMDb is nested under `item.omdb` (NEVER spread — so it can't overwrite existing
// director/genres/etc.); the book overlay is spread (it's meant to fill gaps).
// Your scraped Filmweb opinion for this item, keyed "<kind>/<id>" off the link
// (film|serial|videogame) so film/serial numeric ids can't collide.
function filmwebNote(item) {
  const notes = window.CULTURE_NOTES;
  if (!notes || !item.link) return null;
  const m = item.link.match(/filmweb\.pl\/(film|serial|videogame)\/[^"']*-(\d+)/);
  return m ? notes[`${m[1]}/${m[2]}`] || null : null;
}

function enrichExtras(item) {
  const omdb = (window.CULTURE_OMDB || {})[item.id];
  const book = (window.CULTURE_BOOKS || {})[item.id];
  const gameTt = (window.CULTURE_GAME_IMDB || {})[item.id];  // IMDb id for games
  const fwNote = item.note ? null : filmwebNote(item);       // never clobber a curated note
  const noteEn = (window.CULTURE_NOTES_EN || {})[item.id];   // interpretive EN redraft
  const tmdb = (window.CULTURE_TMDB || {})[item.id];         // TMDB synopsis (toggle source)
  const addBadges = (window.CULTURE_BADGES || {})[item.id];  // curated badge additions
  const scriptMood = (window.CULTURE_SCRIPT_MOOD || {})[item.id]; // NRC dialogue mood {v,e,m}
  const pred = (window.CULTURE_PREDICT || {})[item.id];      // predicted rating + reasons (wishlist)
  const blurb = (window.CULTURE_WISHLIST_BLURBS || {})[item.id]; // Fable why-watch blurb (wishlist items without a note)
  const interp = (window.CULTURE_INTERPRETATIONS || {})[item.id]; // Opus interpretation (Reader description toggle source)
  if (!omdb && !book && !gameTt && !fwNote && !noteEn && !tmdb && !addBadges && !scriptMood && !pred && !blurb && !interp) return item;
  const out = book ? { ...item, ...book } : { ...item };
  if (scriptMood) out.scriptMood = scriptMood;
  if (pred) { out.pred = pred.pred; out.predWhy = pred.why; }
  if (omdb) {
    out.omdb = omdb;
    if (omdb.imdbID) out.imdbUrl = `https://www.imdb.com/title/${omdb.imdbID}/`;
  }
  if (gameTt && !out.imdbUrl) out.imdbUrl = `https://www.imdb.com/title/${gameTt}/`;
  if (fwNote && !out.note) out.note = fwNote;
  if (blurb && !out.note) out.note = blurb;
  if (noteEn) out.noteEn = noteEn;
  if (interp) out.interpretation = interp;
  if (tmdb && !out.summary) out.summary = tmdb;
  if (addBadges) out.highlights = [...new Set([...(out.highlights || []), ...addBadges])];
  // No hand-picked poster and cast_data had no TMDB art? Use OMDb's poster (already
  // downloaded) so the cover/Reader shows real art instead of the glyph fallback.
  // Never when an igdbCover exists: OMDb's game posters are amazon-hosted URLs that
  // Amazon rots away (mass 404s observed 2026-08-27), while images.igdb.com is stable —
  // and tmdbPoster outranks igdbCover in every pick chain, so a dead amazon URL would
  // shadow a healthy IGDB cover.
  if (!out.poster && !out.tmdbPoster && !out.igdbCover && omdb && omdb.Poster && omdb.Poster !== 'N/A') out.tmdbPoster = omdb.Poster;
  return out;
}

// Pull a specific critic score out of OMDb's Ratings[] (e.g. 'Rotten Tomatoes').
function omdbRating(omdb, source) {
  if (!omdb || !omdb.Ratings) return null;
  const r = omdb.Ratings.find(x => x.Source === source);
  return r && r.Value && r.Value !== 'N/A' ? r.Value : null;
}

// OMDb only gives Awards as a generalized sentence ("Won 2 Primetime Emmys.
// Another 34 wins & 78 nominations total") — no per-award list exists. Parse it
// into a few short chips; the full original sentence shows on hover.
function parseAwards(str) {
  if (!str || str === 'N/A') return null;
  const n = re => { const m = str.match(re); return m ? parseInt(m[1], 10) : 0; };
  const oscarsWon = n(/Won (\d+) Oscar/i);
  const oscarNoms = n(/Nominated for (\d+) Oscar/i);
  const wins = n(/(\d+) wins?\b/i);
  const noms = n(/(\d+) nominations?\b/i);
  const named = str.match(/Won (\d+) ((?:Primetime |Daytime )?Emmys?|Golden Globes?|BAFTA(?:[^.]*?Awards?)?|Grand Prix|Palme d['’]Or|Golden Lions?|Golden Bears?)/i);
  const chips = [];
  if (oscarsWon) chips.push(`🥇 ${oscarsWon} Oscar${oscarsWon > 1 ? 's' : ''}`);
  else if (oscarNoms) chips.push(`🥇 ${oscarNoms} Oscar nom${oscarNoms > 1 ? 's' : ''}`);
  if (named) chips.push(`🏆 ${named[1]} ${named[2].trim()}`);
  if (wins) chips.push(`🏆 ${wins} win${wins > 1 ? 's' : ''}`);
  if (noms) chips.push(`✦ ${noms} nom${noms > 1 ? 's' : ''}`);
  return chips.length ? { chips, original: str } : { chips: [str], original: str };
}

// The external link to open, honouring the global Filmweb⇄IMDb preference.
// Falls back to the stored (Filmweb/Goodreads/…) link when there's no IMDb url.
function primaryLink(item, pref) {
  return (pref === 'imdb' && item.imdbUrl) ? item.imdbUrl : item.link;
}

function sortItems(arr, sort, dir) {
  const byTitle = (a, b) => displayTitle(a).localeCompare(displayTitle(b));
  const list = [...arr];
  if (sort === 'az')           list.sort(byTitle);
  else if (sort === 'pred')    list.sort((a, b) => (b.pred || -1) - (a.pred || -1) || (parseFloat(b.fwAvg) || 0) - (parseFloat(a.fwAvg) || 0) || byTitle(a, b));
  else if (sort === 'priority') list.sort((a, b) => {
    const pa = priorityRank(a.priority), pb = priorityRank(b.priority);
    if (pa !== pb) return pb - pa;                                   // higher priority first
    if (!!a.shortlist !== !!b.shortlist) return a.shortlist ? -1 : 1; // pinned first
    return (parseFloat(b.fwAvg) || 0) - (parseFloat(a.fwAvg) || 0) || byTitle(a, b); // then community avg
  });
  else if (sort === 'year')    list.sort((a, b) => (b.year || 0) - (a.year || 0) || byTitle(a, b));
  else if (sort === 'rating')  list.sort((a, b) => (parseFloat(b.rating) || -1) - (parseFloat(a.rating) || -1) || byTitle(a, b));
  else if (sort === 'country')  list.sort((a, b) => (regionName(a.region) || '~').localeCompare(regionName(b.region) || '~') || byTitle(a, b));
  else if (sort === 'director') list.sort((a, b) => (a.director || '￿').localeCompare(b.director || '￿') || byTitle(a, b));
  else if (sort === 'studio')   list.sort((a, b) => (a.studio   || '￿').localeCompare(b.studio   || '￿') || byTitle(a, b));
  else if (sort === 'rated')    list.sort((a, b) => (b.watchedDate || '').localeCompare(a.watchedDate || '') || byTitle(a, b));
  else if (sort === 'duration') list.sort((a, b) => {
    const da = itemDurationMinutes(a), db = itemDurationMinutes(b);
    if (!da && !db) return byTitle(a, b);
    if (!da) return 1;
    if (!db) return -1;
    return db - da || byTitle(a, b);
  });
  if (dir === 'asc') list.reverse();
  return list;
}

// Sort-aware labels for the direction toggle [desc, asc]. The old tooltip was
// hardcoded to "Newest/Oldest first", which was wrong for most sort keys.
const SORT_DIR_LABEL = {
  pred:     ['Best for you first', 'Least first'],
  priority: ['Most wanted first', 'Least wanted first'],
  year:     ['Newest first', 'Oldest first'],
  rated:    ['Most recent first', 'Earliest first'],
  rating:   ['Highest first', 'Lowest first'],
  duration: ['Longest first', 'Shortest first'],
  az:       ['A → Z', 'Z → A'],
  director: ['A → Z', 'Z → A'],
  studio:   ['A → Z', 'Z → A'],
  country:  ['A → Z', 'Z → A'],
};

// Standout "what makes it sublime" badges. Hand-assigned per item via a
// `highlights: ['direction', ...]` field; strictly, quality-based. Rendered as
// emoji at the spine top and as labelled chips in the Reader.
const HIGHLIGHTS = {
  direction:    { emoji: '🎬', label: 'Masterful direction', desc: 'The filmmaking itself is the achievement.' },
  writing:      { emoji: '✍️', label: 'Exceptional writing', desc: 'Script, structure or prose at the highest level.' },
  cinematography: { emoji: '🎥', label: 'Masterful cinematography', desc: 'The lenswork — how it is shot — stands out.' },
  visuals:      { emoji: '🎨', label: 'Gorgeous visuals', desc: 'Beauty of the image itself.' },
  acting:       { emoji: '🎭', label: 'Powerhouse performances', desc: 'Carried by its performances.' },
  score:        { emoji: '🎵', label: 'Unforgettable score', desc: 'The music you keep hearing after.' },
  mindbending:  { emoji: '🌀', label: 'Mind-bending', desc: 'Disorients while you watch — structure, twist, reality games. The effect stays inside the work.' },
  gem:          { emoji: '💎', label: 'Gem', desc: 'A personal treasure — loved far beyond its fame; the ones you press into people’s hands.' },
  devastating:  { emoji: '💔', label: 'Emotionally devastating', desc: 'Earned emotional demolition — devastation with craft behind it.' },
  impact:       { emoji: '💥', label: 'Impactful', desc: 'Visceral in-the-moment force — a gut- or face-punch.' },
  haunting:     { emoji: '🌫️', label: 'Haunting', desc: 'It kept working on you for weeks after — thematic residue, not a scare.' },
  funny:        { emoji: '😂', label: 'Genuinely funny', desc: 'Made you laugh, repeatedly.' },
  bittersweet:  { emoji: '🥲', label: 'Funny through tears', desc: 'Laughter laced with ache.' },
  satire:       { emoji: '🗯️', label: 'Satire', desc: 'Pointed social or political bite — the comic edge of the social x-ray.' },
  absurdist:    { emoji: '🤪', label: 'Absurdist', desc: 'Surreal, anarchic nonsense.' },
  cerebral:     { emoji: '🧠', label: 'Thought-provoking', desc: 'Makes you think while watching — ideas on the screen.' },
  style:        { emoji: '🕶️', label: 'Bold style', desc: 'A bold, distinct aesthetic identity.' },
  atmosphere:   { emoji: '🌌', label: 'Immersive atmosphere', desc: 'Mood and world-feel over plot.' },
  slowburn:     { emoji: '⏳', label: 'Slow burn', desc: 'Rewards patience; it accretes.' },
  intense:      { emoji: '🩸', label: 'Brutal', desc: 'Sustained brutality or pressure.' },
  horrifying:   { emoji: '💀', label: 'Horrifying', desc: 'Designed to disturb.' },
  thrilling:    { emoji: '⚡', label: 'Pure adrenaline', desc: 'Propulsive, edge-of-seat.' },
  ahead:        { emoji: '🕰️', label: 'Ahead of its time', desc: 'Saw it coming before everyone else.' },
  singular:     { emoji: '🃏', label: 'One-of-a-kind', desc: 'An unrepeatable object — no formula, no genre slot.' },
  cognitive:    { emoji: '🪞', label: 'A cognitive shift', desc: 'A shift you kept — you see the world, the medium, or one concrete thing differently a month later.' },
  worldbuilding:{ emoji: '🗺️', label: 'A world unto itself', desc: 'A very unique world, full of life — one that goes the extra mile.' },
  'social-xray':{ emoji: '🔬', label: 'Social x-ray', desc: 'Dissects a society, class or institution under pressure.' },
  'formal-exec':{ emoji: '📐', label: 'Formal execution', desc: 'A chosen constraint, pushed to its limit — the format is the achievement.' },
  squirm:       { emoji: '😬', label: 'Squirm comedy', desc: 'Comedy of discomfort — you laughed and flinched.' },
  gentle:       { emoji: '🍵', label: 'Gentle', desc: 'Warm, low-stakes, restorative — kindness as the mode.' },
};
// One badge by default; only wide spines carry more (≥29px ≈ a movie ≥2.5h, or a
// thick TV/game) so narrow titles don't get busy. The Reader shows all of them.
function highlightCap(item) { return spineWidth(item) >= 29 ? 3 : 1; }

// ─────────── Shelf row ───────────
function ShelfRow({ medium, items, idx, mode, sort, sortDir, mixSeed, onOpenItem, justPickedId, pickedSet, spineValue = 'rating', linkPref = 'filmweb', onFilter }) {
  const { MEDIA_SHORT, MEDIA_GLYPH } = window.CULTURE;
  const [hoverIdx, setHoverIdx] = React.useState(-1);
  const [popupPos, setPopupPos] = React.useState(null);
  const [reshuffling, setReshuffling] = React.useState(false);
  const scrollerRef = React.useRef(null);
  const posRef = React.useRef(null);    // header "NN%" label — updated imperatively
  const thumbRef = React.useRef(null);  // scrollbar thumb — updated imperatively
  const popupTimer = React.useRef(null);
  const initializedRef = React.useRef(false);

  // Items rendered in display order. In covers/mix we centre-order them so
  // the rank-0 (most-important) data row sits visually in the middle of
  // the shelf with the rest fanning symmetrically outward.
  const ordered = React.useMemo(() => {
    // Covers shows favorites + anything with a hand-picked poster; spines / mix
    // show the whole library. An explicit `poster` promotes an item to a cover so
    // curated art shows even when the item isn't marked favorite.
    // If a shelf has no cover-worthy items at all, fall back to all items.
    const coverWorthy = i => i.favorite || i.poster;
    const base = mode === 'covers'
      ? (items.some(coverWorthy) ? items.filter(coverWorthy) : items)
      : items;
    const arr = base.map((it, i) => ({ ...it, _rank: i }));
    if (sort && sort !== 'curated') {
      // Explicit sort → linear, left-aligned, no centre piece.
      return sortItems(arr, sort, sortDir).map(it => ({ ...it, _rank: -1 }));
    }
    return mode === 'spines' ? arr : centerOrder(arr);
  }, [items, mode, sort, sortDir]);
  // Raw srcs in the same display order, for LazyImg's `peek` (neighbour warming) below —
  // kept alongside `ordered` so both stay in lockstep and every item shares one array.
  const orderedSrcs = React.useMemo(() =>
    ordered.map(it => it.poster || it.tmdbPoster || it.igdbCover || it.bookCover), [ordered]);

  // Mix mode = size-aware & UNIFORM: a shelf (after any active filter/search) with fewer than
  // MIX_COVER_MAX items shows them ALL as covers — nicer to scan a handful — while a bigger shelf
  // shows them ALL as spines. Favourites/posters are no longer force-promoted to covers in mix:
  // that scattered "random covers among the spines" look is phased off (Fuad 2026-07-06); covers
  // mode still shows curated art. Because ShelfRow gets the *filtered* items, narrowing a search
  // flips a shelf to covers the moment it drops under the threshold.
  const MIX_COVER_MAX = 30;
  const isSpineFor = React.useCallback((item) => {
    if (mode === 'spines') return true;
    if (mode === 'covers') return false;
    return items.length >= MIX_COVER_MAX;             // small shelf → all covers; large → all spines
  }, [mode, items.length]);

  // ── Drag-scroll: window-tracked, with click suppression ──
  // Move/up live on `window` so a drag keeps going even when the cursor leaves
  // the row. No JS inertia on mouse-release: setting scrollLeft per rAF frame was
  // choppy on big rows. Touch is untouched (it uses the browser's native scroll +
  // native momentum, not this handler).
  const dragRef = React.useRef({ down: false, startX: 0, startSL: 0, moved: false });
  const momentumRaf = React.useRef(0);
  const DRAG_THRESHOLD = 5;

  const stopMomentum = React.useCallback(() => {
    if (momentumRaf.current) { cancelAnimationFrame(momentumRaf.current); momentumRaf.current = 0; }
  }, []);

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    stopMomentum();
    const el = scrollerRef.current;
    if (!el) return;
    dragRef.current = { down: true, startX: e.clientX, startSL: el.scrollLeft, moved: false };
  };

  React.useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d.down) return;
      const el = scrollerRef.current;
      if (!el) return;
      const dx = e.clientX - d.startX;
      if (!d.moved && Math.abs(dx) > DRAG_THRESHOLD) {
        d.moved = true;
        el.classList.add('dragging');
        setHoverIdx(-1); setPopupPos(null);
      }
      if (d.moved) el.scrollLeft = d.startSL - dx;
    };
    const onUp = () => {
      const d = dragRef.current;
      if (!d.down) return;
      const el = scrollerRef.current;
      const wasMoved = d.moved;
      el?.classList.remove('dragging');
      d.down = false;
      // suppress the click that would otherwise fire after a drag
      if (wasMoved) setTimeout(() => { dragRef.current.moved = false; }, 0);
      else d.moved = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      stopMomentum();
    };
  }, [stopMomentum]);

  // ── Scroll bookkeeping — writes the %-label and thumb straight to the DOM
  // (no setState) so dragging/momentum trigger ZERO React renders per frame.
  // This is the main reason mouse-drag now approaches native-touch smoothness. ──
  const recomputeScroll = React.useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pct = max <= 0 ? 0 : el.scrollLeft / max;
    const visible = el.clientWidth / el.scrollWidth;
    const thumb = Math.max(8, visible * 100);
    if (posRef.current) posRef.current.textContent = String(Math.round(pct * 100)).padStart(2, '0') + '%';
    if (thumbRef.current) {
      thumbRef.current.style.left = (pct * (100 - thumb)) + '%';
      thumbRef.current.style.width = thumb + '%';
    }
  }, []);

  // Hover-arrow nudge: scroll ~one screenful via native smooth scroll (which is
  // compositor-driven and stays smooth even on big rows).
  const nudge = React.useCallback((dir) => {
    stopMomentum();
    const el = scrollerRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  }, [stopMomentum]);

  // ── Virtualization (SPINES mode only) ──
  // Spine rows can hold 600+ items; rendering them all makes a JS drag repaint
  // the whole strip each frame. We render only the visible window (+ a buffer)
  // between two spacer divs that preserve the true scroll width. Covers/Mix keep
  // a full render (covers are few; mix relies on cover-overlap layout math).
  const SCROLL_PAD = 56;  // matches .shelf-scroll horizontal padding
  const spineLayout = React.useMemo(() => {
    if (mode !== 'spines') return null;
    const offsets = new Array(ordered.length + 1);
    let acc = 0;
    for (let i = 0; i < ordered.length; i++) { offsets[i] = acc; acc += spineWidth(ordered[i]); }
    offsets[ordered.length] = acc;
    return { offsets, total: acc };
  }, [ordered, mode]);

  const [vrange, setVrange] = React.useState({ start: 0, end: 120 });
  const updateVRange = React.useCallback(() => {
    const el = scrollerRef.current;
    if (!el || !spineLayout) return;
    const { offsets } = spineLayout;
    const n = offsets.length - 1;
    const BUF = 500;
    const viewL = el.scrollLeft - SCROLL_PAD - BUF;
    const viewR = el.scrollLeft - SCROLL_PAD + el.clientWidth + BUF;
    let lo = 0, hi = n;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (offsets[m] <= viewL) lo = m; else hi = m - 1; }
    const start = Math.max(0, lo);
    lo = 0; hi = n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (offsets[m] >= viewR) hi = m; else lo = m + 1; }
    const end = Math.min(n, lo);
    setVrange(prev => (prev.start === start && prev.end === end) ? prev : { start, end });
  }, [spineLayout]);

  const scrollRaf = React.useRef(0);
  React.useEffect(() => {
    recomputeScroll();
    updateVRange();
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => {
      if (scrollRaf.current) return;
      scrollRaf.current = requestAnimationFrame(() => { scrollRaf.current = 0; recomputeScroll(); updateVRange(); });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (scrollRaf.current) cancelAnimationFrame(scrollRaf.current);
    };
  }, [recomputeScroll, updateVRange]);

  // Scroll to rank-0 (covers/mix) — spine mode stays left-aligned.
  const centerOnRankZero = React.useCallback((smooth = true) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (mode === 'spines') {
      el.scrollTo({ left: 0, behavior: smooth ? 'smooth' : 'auto' });
      return;
    }
    const target = el.querySelector('[data-rank="0"]');
    if (!target) return;
    const elRect = el.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const offset = (tRect.left + tRect.width / 2) - (elRect.left + elRect.width / 2);
    el.scrollTo({ left: el.scrollLeft + offset, behavior: smooth ? 'smooth' : 'auto' });
  }, [mode]);

  React.useLayoutEffect(() => {
    if (initializedRef.current) return;
    centerOnRankZero(false);
    initializedRef.current = true;
  }, [centerOnRankZero]);

  React.useEffect(() => {
    if (!initializedRef.current) return;
    const t = setTimeout(() => centerOnRankZero(true), 80);
    return () => clearTimeout(t);
  }, [mode, mixSeed, centerOnRankZero]);

  // Reshuffle pop on mix re-roll
  React.useEffect(() => {
    if (mode !== 'mix' || !initializedRef.current) return;
    setReshuffling(true);
    const t = setTimeout(() => setReshuffling(false), 700);
    return () => clearTimeout(t);
  }, [mixSeed, mode]);

  // Scroll just-picked item into row view
  React.useEffect(() => {
    if (!justPickedId) return;
    const el = scrollerRef.current;
    if (!el) return;
    const idx = ordered.findIndex(i => i.id === justPickedId);
    if (idx < 0) return;
    // Spines may be virtualized (target not in the DOM) — scroll by computed offset.
    if (spineLayout) {
      const center = SCROLL_PAD + spineLayout.offsets[idx] + spineWidth(ordered[idx]) / 2;
      el.scrollTo({ left: center - el.clientWidth / 2, behavior: 'smooth' });
      return;
    }
    const target = el.querySelector(`[data-item-id="${justPickedId}"]`);
    if (!target) return;
    const elRect = el.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const offset = (tRect.left + tRect.width / 2) - (elRect.left + elRect.width / 2);
    el.scrollTo({ left: el.scrollLeft + offset, behavior: 'smooth' });
  }, [justPickedId, items, ordered, spineLayout]);

  // Subtle fade when the active sort changes — covers/mix only. In spines mode
  // the whole-row reset looks jarring, so we skip the animation there.
  const [sorting, setSorting] = React.useState(false);
  const prevSort = React.useRef(sort);
  React.useEffect(() => {
    if (prevSort.current === sort) return;
    prevSort.current = sort;
    if (mode !== 'spines') setSorting(true);
    const el = scrollerRef.current;
    if (el) { if (sort === 'curated') centerOnRankZero(false); else el.scrollTo({ left: 0 }); }
    const t = setTimeout(() => setSorting(false), 420);
    return () => clearTimeout(t);
  }, [sort, centerOnRankZero]);

  // Hover only drives the <Popup>; the per-item visuals are pure CSS (:hover),
  // so these are stable callbacks and the item list (below) never re-renders on
  // hover — critical for big spine rows with hundreds of items.
  // LINGER FIX (Fuad 2026-08-27): every shelf owns its own popup, so sweeping the cursor
  // from one row to another left row A's popup alive through its 140ms leave-grace while
  // row B's opened — two popups, one stale. A module-level baton: entering any shelf
  // immediately closes the previously active shelf's popup; the grace survives WITHIN a
  // shelf (it exists so the cursor can travel up into the popup card).
  const closeNow = React.useCallback(() => {
    if (popupTimer.current) clearTimeout(popupTimer.current);
    setHoverIdx(-1); setPopupPos(null);
  }, []);
  const handleEnter = React.useCallback((i, el) => {
    if (dragRef.current.down) return;
    if (window.__cultureActivePopupClose && window.__cultureActivePopupClose !== closeNow) window.__cultureActivePopupClose();
    window.__cultureActivePopupClose = closeNow;
    setHoverIdx(i);
    if (popupTimer.current) clearTimeout(popupTimer.current);
    const r = el.getBoundingClientRect();
    // A hovered spine unravels to 96px from its left edge (culture.css), so centre the card on
    // the cover it is about to become, not on the strip measured before it grows.
    const w = el.classList.contains('as-spine') ? 96 : r.width;
    setPopupPos({ x: r.left + w / 2, y: r.top });
  }, [closeNow]);
  const handleLeave = React.useCallback(() => {
    if (popupTimer.current) clearTimeout(popupTimer.current);
    popupTimer.current = setTimeout(() => {
      setHoverIdx(-1);
      setPopupPos(null);
    }, 140);
  }, []);
  // Cancel a pending close — used when the cursor enters the popup itself so
  // the popup stays open until the cursor leaves the popup.
  const cancelClose = () => {
    if (popupTimer.current) clearTimeout(popupTimer.current);
  };
  const handleClick = React.useCallback((item) => {
    if (dragRef.current.moved) return;
    setHoverIdx(-1);
    setPopupPos(null);
    onOpenItem(item);
  }, [onOpenItem]);
  // Middle mouse button → jump straight to the item's external page.
  const handleAuxClick = React.useCallback((e, item) => {
    if (e.button === 1) {
      e.preventDefault();
      setHoverIdx(-1);
      setPopupPos(null);
      const url = primaryLink(item, linkPref);
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [linkPref]);

  // True while a freshly-picked item in THIS row is highlighted (and nothing
  // is hovered). Drives the row-dim so only the pick stays lit for a beat.
  const isPicking = !!justPickedId && hoverIdx < 0 && items.some(i => i.id === justPickedId);

  // The rendered item list is intentionally independent of `hoverIdx`: hover
  // visuals (lift / fan-out / dim) are pure CSS, so this memo is NOT rebuilt on
  // hover. Only the <Popup> below reads `hoverIdx`. This keeps big spine rows
  // (hundreds of items) from reconciling every node on each mouse-move.
  const renderedItems = React.useMemo(() => ordered.map((item, i) => {
    const isSpine = isSpineFor(item);
    const isJustPicked = item.id === justPickedId;
    // Spines don't overlap, so they need no stacking order — leaving them at the
    // default z keeps long rows (where i+1 would climb past 1000) from covering
    // the hover arrows. Only covers overlap their neighbours and need i+1.
    const zIndex = isJustPicked ? 150 : (isSpine ? undefined : i + 1);
    const bodyColor = spineBodyColor(item);
    const isPicked = pickedSet.has(item.id);

    return (
      <div
        key={item.id}
        data-item-id={item.id}
        data-rank={item._rank}
        data-mode={mode}
        data-pos={isJustPicked ? 'just-picked' : 'idle'}
        className={`item ${isSpine ? 'as-spine' : 'as-cover'}${isPicked ? ' picked' : ''}${reshuffling ? ' reshuffling' : ''}`}
        style={{
          '--spine-color': bodyColor,
          '--spine-w': spineWidth(item) + 'px',
          zIndex,
          animationDelay: reshuffling ? (Math.random() * 0.18).toFixed(2) + 's' : undefined,
        }}
        onMouseEnter={(e) => handleEnter(i, e.currentTarget)}
        onMouseLeave={handleLeave}
        onClick={() => handleClick(item)}
        onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
        onAuxClick={(e) => handleAuxClick(e, item)}
        title={item.title}
        role="button" tabIndex={0} aria-label={item.title}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(item); } }}
      >
        {(item.poster || item.tmdbPoster || item.igdbCover || item.bookCover)
          ? <LazyImg className="layer-img" src={item.poster || item.tmdbPoster || item.igdbCover || item.bookCover} alt={item.title}
              peek={{ list: orderedSrcs, index: i }} />
          : <div className="poster-fallback" style={{ '--pf-bg': bodyColor }}>
              <span className="pf-title">{displayTitle(item)}</span>
              <span className="pf-meta">{item.year || ''}</span>
            </div>}
        <div className="layer-spine">
          <span className="spine-band top"/>
          {item.highlights && item.highlights.length > 0 && (
            <span className="spine-highlights">
              {item.highlights.filter(h => HIGHLIGHTS[h]).slice(0, highlightCap(item)).map(h => (
                <span key={h} className="spine-highlight" title={`${HIGHLIGHTS[h].label} — ${HIGHLIGHTS[h].desc}`}>{HIGHLIGHTS[h].emoji}</span>
              ))}
            </span>
          )}
          <span className="spine-label">{displayTitle(item)}</span>
          <span className="spine-band bottom"/>
          {(() => {
            const isAvg = spineValue !== 'rating';
            let raw = isAvg ? item[spineValue] : item.rating, src = isAvg ? 'Filmweb average' : 'Your rating';
            // Wishlist rows added by hand or by Fable never carry a Filmweb avg (it only comes from the
            // Filmweb export) — fall back to the IMDb rating OMDb already fetched (Fuad 2026-09-27).
            if (raw == null && isAvg) {
              const r = item.omdb && item.omdb.imdbRating;
              if (r && r !== 'N/A') { raw = parseFloat(r); src = 'IMDb rating'; }
            }
            if (raw == null || isNaN(raw)) return null;
            const shown = isAvg ? Math.round(raw) : raw;
            return <span className={`spine-glyph spine-rating${isAvg ? ' is-avg' : ''}`} title={`${src}: ${raw}`}>{shown}</span>;
          })()}
        </div>
        {item.source === 'fable' && <span className="fable-glyph" title="Fable pick — recommended by Claude">✦</span>}
        <span className="pick-dot"/>
      </div>
    );
  }), [ordered, orderedSrcs, mode, justPickedId, pickedSet, reshuffling, isSpineFor, handleEnter, handleLeave, handleClick, handleAuxClick, spineValue]);

  return (
    <section className={`shelf${isPicking ? ' is-picking' : ''}${sorting ? ' sorting' : ''}`}>
      <div className="shelf-head">
        <span className="num">{String(idx + 1).padStart(2, '0')}</span>
        <span className="name">{medium}</span>
        <span className="ct">— {items.length} entries</span>
        <span className="pos" ref={posRef}>00%</span>
      </div>
      <div className="shelf-rail">
        <button className="shelf-arrow left" tabIndex={-1} aria-label="Scroll left" onClick={() => nudge(-1)}>‹</button>
        <div
          className="shelf-scroll"
          ref={scrollerRef}
          onMouseDown={onMouseDown}
          onMouseLeave={handleLeave}
        >
          {spineLayout ? (() => {
            const n = spineLayout.offsets.length - 1;
            const s = Math.min(vrange.start, n);
            const e = Math.min(vrange.end, n);
            return (
              <React.Fragment>
                <div key="vspacer-l" aria-hidden="true" style={{ flex: '0 0 auto', width: spineLayout.offsets[s] }} />
                {renderedItems.slice(s, e)}
                <div key="vspacer-r" aria-hidden="true" style={{ flex: '0 0 auto', width: spineLayout.total - spineLayout.offsets[e] }} />
              </React.Fragment>
            );
          })() : renderedItems}
        </div>
        <button className="shelf-arrow right" tabIndex={-1} aria-label="Scroll right" onClick={() => nudge(1)}>›</button>
        <div className="shelf-thumb">
          <div className="bar" ref={thumbRef} style={{ left: '0%', width: '30%' }}/>
        </div>
      </div>
      {hoverIdx >= 0 && ordered[hoverIdx] && popupPos && (
        <Popup
          item={ordered[hoverIdx]}
          x={popupPos.x}
          y={popupPos.y}
          linkPref={linkPref}
          onMouseEnter={cancelClose}
          onMouseLeave={handleLeave}
          onFilter={onFilter}
        />
      )}
    </section>
  );
}

// ─────────── Popup (hover) ───────────
function Popup({ item, x, y, linkPref = 'filmweb', onMouseEnter, onMouseLeave, onFilter }) {
  const { MEDIA_SHORT } = window.CULTURE;
  const adjX = Math.min(Math.max(x, 160), window.innerWidth - 160);
  const flipBelow = y < 220;
  const service = externalServiceName(primaryLink(item, linkPref));
  const f = (val, e) => { e.stopPropagation(); onFilter && onFilter(val); };
  return (
    <div
      className={`popup on${flipBelow ? ' below' : ''}`}
      style={{ left: adjX, top: flipBelow ? y + 160 : y }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <span className="popup-bridge"/>
      <div className="meta" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span>
          {item.director && <span className="meta-link" onClick={e => f('director:' + item.director, e)}>{item.director}</span>}
          {item.director && ' · '}
          <span className="meta-link" onClick={e => f('year:' + item.year, e)}>{item.year}</span>
          {item.seasons ? ' · ' : ''}
          {item.seasons ? <span>{item.seasons} {item.seasons > 1 ? 'seasons' : 'season'}</span> : null}
        </span>
        {item.rating ? <span className="meta-link" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={e => f('rating:' + item.rating, e)}>★{' '}{item.rating}/10</span> : null}
      </div>
      <div className="t">{displayTitle(item)}
        {item.source === 'fable' && <span className="fable-chip sm" title="added by Fable 5 with a why-watch note">✦</span>}
      </div>
      {(item.noteEn || item.note)
        ? <div className="blurb">{splitNoteAttribution(item.noteEn || item.note).text}</div>
        : <div className="blurb empty">From the wider library — no personal note yet.</div>}
      {(item.studio || regionName(item.region)) && (
        <div className="hint" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{item.studio && <span className="meta-link" onClick={e => f('studio:' + item.studio, e)}>{item.studio}</span>}</span>
          <span>{regionName(item.region) && <span className="meta-link" onClick={e => f('region:' + (item.region === 'su' ? 'ru' : item.region), e)}>{regionName(item.region)}</span>}</span>
        </div>
      )}
    </div>
  );
}

// ─────────── DragScroll ───────────
function DragScroll({ className, children }) {
  const ref = React.useRef(null);
  const drag = React.useRef({ down: false, x: 0, sl: 0, moved: false });
  const THRESH = 5;
  const onMouseDown = e => {
    if (e.button !== 0) return;
    drag.current = { down: true, x: e.clientX, sl: ref.current.scrollLeft, moved: false };
  };
  const onMouseMove = e => {
    if (!drag.current.down) return;
    const dx = e.clientX - drag.current.x;
    if (!drag.current.moved && Math.abs(dx) > THRESH) {
      drag.current.moved = true;
      ref.current.classList.add('dragging');
    }
    if (drag.current.moved) ref.current.scrollLeft = drag.current.sl - dx;
  };
  const onUp = () => {
    if (!drag.current.down) return;
    ref.current?.classList.remove('dragging');
    drag.current.down = false;
    drag.current.moved = false;
  };
  React.useEffect(() => {
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, []);
  return (
    <div ref={ref} className={className}
      onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseLeave={onUp}>
      {children}
    </div>
  );
}

// The Reader's primary "Open on …" button. When the item has BOTH a stored
// (Filmweb/etc.) link and an IMDb link, it becomes one morphing button: it rests
// on IMDb, and hovering the right half slides it across to Filmweb — the label
// crosses and the href follows. Items with only one link render a plain button.
function ReaderSourceButton({ item }) {
  const primary = item.link;
  const imdb = item.imdbUrl;
  const [side, setSide] = React.useState('imdb');
  const arrow = (
    <svg className="ss-arrow" width="9" height="9" viewBox="0 0 12 12" fill="none">
      <path d="M3 3h6v6M3 9l6-6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
  // Only one (or no) link → plain button, no morph.
  if (!imdb || !primary) {
    const url = primary || imdb;
    if (!url) return null;
    return (
      <a className="reader-btn primary" href={url} target="_blank" rel="noopener noreferrer">
        Open on {externalServiceName(url)}{arrow}
      </a>
    );
  }
  const leftName = externalServiceName(primary);
  const href = side === 'imdb' ? imdb : primary;
  const handleMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSide((e.clientX - r.left) > r.width / 2 ? 'primary' : 'imdb');
  };
  return (
    <a className="reader-btn primary source-switch" data-side={side}
       href={href} target="_blank" rel="noopener noreferrer"
       onMouseMove={handleMove} onMouseLeave={() => setSide('imdb')}
       title={`Hover left for IMDb, right for ${leftName}`}>
      <span className="ss-fill" aria-hidden="true" />
      <span className="ss-labels">
        <span className="ss-label ss-a">Open on {leftName}</span>
        <span className="ss-label ss-b">Open on IMDb</span>
      </span>
      {arrow}
    </a>
  );
}

// The Reader description, with a source toggle. Films/TV with OMDb get the
// IMDb plot first and a small IMDb·TMDB switch (the user finds TMDB synopses
// flat); books/games show their single source with no toggle. Mounted with a
// key={item.id} in the Reader so its active-source state resets per title.
// Curated wishlist blurbs (and the Fable recs) end with a "— Fable 5" signature.
// Split it off so the prose reads clean everywhere; the attribution is surfaced
// separately as a source chip in the Reader (like the IMDb/TMDB description flip),
// and dropped entirely from the cover-hover card.
function splitNoteAttribution(note) {
  if (!note) return { text: note, by: null };
  const m = note.match(/^([\s\S]*?)\s*—\s*(Fable\s*5)\s*$/);
  return m ? { text: m[1].trim(), by: 'Fable 5' } : { text: note, by: null };
}

// The short plot is the DEFAULT (Fuad 2026-08-27). OMDb was fully re-polled and 324
// titles simply have no short plot on IMDb's side — for those the long fan synopsis
// used to render whole. Cut it at sentence boundaries to a crisp lead instead; the
// full text still exists in the data if a surface ever wants it.
function shortPlot(t) {
  if (!t || t.length <= 340) return t;
  let out = '';
  for (const m of t.matchAll(/[^.!?]+[.!?]+(?:\s+|$)/g)) {
    if (out && (out + m[0]).trim().length > 340) break;
    out += m[0];
  }
  return (out.trim() || t.slice(0, 320) + '…');
}

function ReaderSummary({ item }) {
  const sources = [];
  const o = item.omdb;
  const imdbText = o && ((o.PlotShort && o.PlotShort !== 'N/A' && o.PlotShort)
                      || (o.Plot && o.Plot !== 'N/A' && shortPlot(o.Plot)));
  if (imdbText) sources.push({ key: 'IMDb', text: imdbText });
  if (item.summary)
    sources.push({ key: item.medium === 'Books' ? 'Synopsis' : 'TMDB', text: item.summary });
  if (item.igdbSummary)
    sources.push({ key: 'IGDB', text: item.igdbSummary });
  // Opus interpretation — a deeper "what it's really about" reading, offered as an
  // extra description source. Kept last so the factual description stays the default.
  if (item.interpretation)
    sources.push({ key: 'Reading', text: item.interpretation, by: 'interpretation — Opus' });
  const [idx, setIdx] = React.useState(0);
  if (!sources.length) return null;
  const i = Math.min(idx, sources.length - 1);
  const active = sources[i];
  return (
    <p className="reader-summary" key={active.key}>
      {active.text}
      {sources.length > 1 && (
        <span className="summary-flip" onClick={() => setIdx((i + 1) % sources.length)}
          title="Switch description source">{active.key} ⇄</span>
      )}
      {active.by && <span className="summary-by">✦ {active.by}</span>}
    </p>
  );
}

// The personal-note blockquote. When an English redraft exists (item.noteEn),
// clicking it toggles PL↔EN with a matrix-style vertical letter cascade.
function ReaderQuote({ item }) {
  const { text: pl, by } = splitNoteAttribution(item.note);
  const { text: en } = splitNoteAttribution(item.noteEn);
  const [showEn, setShowEn] = React.useState(!!en);  // approved English shows by default
  const [busy, setBusy] = React.useState(false);
  if (!pl) {
    return <blockquote className="reader-quote empty">{item.favorite
      ? 'A note for this one is on the to-write list.'
      : 'From the wider library — no personal note yet.'}</blockquote>;
  }
  const text = (showEn && en) ? en : pl;
  const toggle = () => {
    if (!en || busy) return;
    setBusy(true);
    setShowEn(v => !v);
    setTimeout(() => setBusy(false), 1400);
  };
  return (
    <blockquote
      className={`reader-quote${en ? ' translatable' : ''}${busy ? ' shifting' : ''}`}
      onClick={toggle}
      title={en ? (showEn ? 'Click for the original' : 'Click to translate') : undefined}>
      <span className="quote-text" key={showEn ? 'en' : 'pl'}>
        {busy
          ? text.split(/(\s+)/).map((seg, si) => (
              /^\s+$/.test(seg)
                ? seg   /* whitespace as plain text -> same wrap points + spacing as the final text */
                : <span className="qcw" key={si}>
                    {seg.split('').map((ch, i) => (
                      <span className="qc" key={i} style={{ animationDelay: `${(Math.random() * 0.55).toFixed(3)}s`, animationDuration: `${(0.45 + Math.random() * 0.5).toFixed(3)}s` }}>{ch}</span>
                    ))}
                  </span>))
          : text}
      </span>
      {en && <span className="quote-flip" aria-hidden="true">{showEn ? 'EN' : 'PL'} ⇄</span>}
      {by && <span className="quote-by">✦ {by}</span>}
    </blockquote>
  );
}

// ─────────── Reader Modal ───────────
// DIALOGUE READS — off (Fuad 2026-09-14). The NRC sentiment strip in the Reader: a 0-100 bar, two
// emotion words, word count, words/min and unique-word share, all derived from the transcript.
// Turned OFF rather than deleted: the enrichment behind it is untouched (script_mood.js still
// ships, enrichExtras still attaches item.scriptMood at ~L1290), so this is one word to reverse and
// nothing has to be re-derived. Flipping it back to true restores the strip exactly as it was.
const SHOW_DIALOGUE_READS = false;
function Reader({ item, onClose, onJump, allItems, otherItems, library, onFilter }) {
  const { ITEMS, MEDIA_SHORT, MEDIA_GLYPH } = window.CULTURE;
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    requestAnimationFrame(() => setOn(true));
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Similarity by shared genre / tag / director / cast, with a small year-proximity
  // nudge. Same medium only. Used both within-pool ("More like this") and across
  // pools (the seen↔unseen crossover row).
  const scoreAgainst = React.useCallback((pool, { limit = 12, minScore = 0 } = {}) => {
    const genreSet = new Set(item.genres || []);
    const tagSet   = new Set(item.tags   || []);
    const castSet  = new Set(item.cast   || []);
    return (pool || [])
      .filter(i => i.medium === item.medium && i.id !== item.id)
      .map(i => {
        let score = 0;
        (i.genres || []).forEach(g => { if (genreSet.has(g)) score += 2; });
        (i.tags   || []).forEach(t => { if (tagSet.has(t))   score += 1.5; });
        if (item.director && i.director === item.director) score += 3;
        (i.cast   || []).forEach(c => { if (castSet.has(c))  score += 1; });
        const yr = Math.abs((i.year || 0) - (item.year || 0));
        score += yr <= 5 ? 1 : yr <= 10 ? 0.5 : 0;
        return { i, score, yr };
      })
      .filter(x => x.score >= minScore)
      .sort((a, b) => b.score - a.score || a.yr - b.yr)
      .slice(0, limit)
      .map(x => x.i);
  }, [item]);

  const adjacent = React.useMemo(() => scoreAgainst(allItems || ITEMS), [scoreAgainst, allItems]);

  // Crossover: items from the OPPOSITE collection that resemble this one. Requires
  // a real signal (≥1 shared genre / shared director / tags) so it stays empty and
  // unobtrusive until items are enriched, rather than showing year-only noise.
  const crossover = React.useMemo(
    () => scoreAgainst(otherItems, { limit: 12, minScore: 2 }),
    [scoreAgainst, otherItems]
  );
  // When viewing the seen Library, the crossover surfaces unseen wishlist picks;
  // when viewing the Wishlist, it surfaces things already seen & liked.
  const crossoverLabel = library === 'wishlist' ? "You've already seen — similar" : 'On your wishlist — similar';
  const crossoverBadge = library === 'wishlist' ? '✓' : '◷';

  const inMedium = (allItems || ITEMS).filter(i => i.medium === item.medium);
  const posInMedium = inMedium.findIndex(i => i.id === item.id) + 1;
  const close = () => { setOn(false); setTimeout(onClose, 240); };

  return (
    <div className={`reader-backdrop${on ? ' on' : ''}`} onClick={close}>
      <div className="reader" onClick={(e) => e.stopPropagation()}>
        <button className="reader-close" onClick={close} title="Close (Esc)">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeLinecap="round"/>
          </svg>
        </button>
        <div className="reader-poster">
          {(item.poster || item.tmdbPoster || item.igdbCover || item.bookCover)
            ? (() => { const p = tmdbSize(item.poster || item.tmdbPoster || item.igdbCover || item.bookCover, 'w780');
                return <img src={proxied(p)} data-orig={p} onError={unproxy} alt={item.title}/>; })()
            : <div className="poster-fallback" style={{ '--pf-bg': spineBodyColor(item) }}>
                <span className="pf-title">{displayTitle(item)}</span>
                <span className="pf-meta">{MEDIA_SHORT[item.medium]} · {item.year}</span>
              </div>}
        </div>
        <div className="reader-body">
          <div className="reader-meta">
            <span>{MEDIA_SHORT[item.medium]}</span>
            <span className="sep"/>
            <span>{item.year}</span>
            {regionName(item.region) ? <React.Fragment><span className="sep"/><span className="meta-link" onClick={() => onFilter && onFilter(`region:${item.region === 'su' ? 'ru' : item.region}`)}>{regionName(item.region)}</span></React.Fragment> : null}
            {item.runtime ? <React.Fragment><span className="sep"/><span>{formatRuntime(item.runtime)}</span></React.Fragment> : null}
            {item.pages ? <React.Fragment><span className="sep"/><span>{item.pages} pages · ~{formatRuntime(Math.round(item.pages * 1.5))} read</span></React.Fragment> : null}
            {item.igdbRating ? <React.Fragment><span className="sep"/><span>IGDB {item.igdbRating}/100</span></React.Fragment> : null}
            {item.igdbGenres ? <React.Fragment><span className="sep"/><span>{item.igdbGenres.split(', ').map((g, i) => <React.Fragment key={g}>{i > 0 && ' · '}<span className="meta-link" onClick={() => onFilter && onFilter(`genre:${g}`)}>{g}</span></React.Fragment>)}</span></React.Fragment> : null}
            {item.seasons ? <React.Fragment><span className="sep"/><span>{item.seasons} {item.seasons > 1 ? 'seasons' : 'season'}</span></React.Fragment> : null}
            {item.episodes ? <React.Fragment><span className="sep"/><span>{item.episodes} eps</span></React.Fragment> : null}
            {item.totalMinutes ? <React.Fragment><span className="sep"/><span>{formatRuntime(item.totalMinutes)} total</span></React.Fragment> : null}
            {item.rating ? <React.Fragment><span className="sep"/><span>★ {item.rating}/10</span></React.Fragment> : null}
            {item.genres && item.genres.length > 0 ? <React.Fragment><span className="sep"/><span>{item.genres.slice(0, 4).map((g, i) => <React.Fragment key={g}>{i > 0 && ' · '}<span className="meta-link" onClick={() => onFilter && onFilter(`genre:${g}`)}>{g}</span></React.Fragment>)}</span></React.Fragment> : null}
            {item.igdbFranchise ? <React.Fragment><span className="sep"/><span>Series: {item.igdbFranchise}</span></React.Fragment> : null}
            {item.watchedDate ? <React.Fragment><span className="sep"/><span>Rated {item.watchedDate}</span></React.Fragment> : null}
            {library !== 'wishlist' ? <React.Fragment><span className="sep"/><span>№ {String(posInMedium).padStart(3,'0')} of {String(inMedium.length).padStart(3,'0')}</span></React.Fragment> : null}
            {!item.rating && item.pred ? <React.Fragment><span className="sep"/><span className="pred-chip" title={item.predWhy && item.predWhy.length ? 'Because: ' + item.predWhy.join('; ') : 'Fable-tuned prediction from your ratings'}>◇ predicted {item.pred}/10 for you</span></React.Fragment> : null}
          </div>
          {(item.director || item.writer || item.cinematographer || item.composer || item.animationDirector) && (
            <div className="reader-crew">
              {item.director        && <span><span className="crew-role">{directorLabel(item.medium)}</span> <span className="meta-link" onClick={() => onFilter && onFilter(`director:${item.director}`)}>{item.director}</span></span>}
              {item.writer          && <span><span className="crew-role">Script</span> <span className="meta-link" onClick={() => onFilter && onFilter(`writer:${item.writer}`)}>{item.writer}</span></span>}
              {item.cinematographer && <span><span className="crew-role">DP</span> <span className="meta-link" onClick={() => onFilter && onFilter(`dp:${item.cinematographer}`)}>{item.cinematographer}</span></span>}
              {item.animationDirector && <span><span className="crew-role">Anim.</span> {item.animationDirector}</span>}
            </div>
          )}
          {item.providers && item.providers.length > 0 && (
            <div className="reader-crew reader-providers">
              <span><span className="crew-role">Watch</span> {item.providers.map((p, i) => <React.Fragment key={p}>{i > 0 && ' · '}<span className="meta-link" onClick={() => onFilter && onFilter(`on:${p}`)}>{p}</span></React.Fragment>)}</span>
            </div>
          )}
          <h2 className="reader-title">{displayTitle(item)}<span className="dot">.</span>
            {item.source === 'fable' && (
              <span className="fable-chip" title="added by Fable 5 with a why-watch note">✦</span>
            )}
            {item.fablePick && (
              <span className="fable-chip conviction" title="Fable's conviction pick">✦ Fable's conviction</span>
            )}
          </h2>
          {(() => {
            const main = displayTitle(item);
            const alts = [item.title, item.polishTitle].filter(a => a && a !== main);
            const uniq = [...new Set(alts)];
            return uniq.length ? <div className="reader-orig">{uniq.join(' · ')}</div> : null;
          })()}
          <ReaderQuote key={'quote-' + item.id} item={item} />
          <ReaderSummary key={'summary-' + item.id} item={item} />
          {SHOW_DIALOGUE_READS && item.scriptMood && (() => {
            const m = item.scriptMood;
            const col = m.v >= 62 ? 'oklch(0.7 0.15 145)' : m.v <= 42 ? 'oklch(0.64 0.17 25)' : 'oklch(0.72 0.12 85)';
            const wpm = (m.w && item.runtime) ? Math.round(m.w / item.runtime) : null;
            const rich = (m.w && m.u) ? Math.round(100 * m.u / m.w) : null;
            return (
              <div className="reader-mood-wrap">
                <div className="reader-mood" title="How the dialogue reads — NRC sentiment over the film's transcript. This measures the words characters say, not the film's overall tone.">
                  <span className="reader-mood-label">Dialogue reads</span>
                  <span className="reader-mood-bar"><i style={{ width: m.v + '%', background: col }} /></span>
                  <span className="reader-mood-v" style={{ color: col }}>{m.v}</span>
                  {m.e && m.e.length > 0 && <span className="reader-mood-emo">{m.e.join(' · ')}</span>}
                </div>
                {m.w && (
                  <div className="reader-mood-stats" title="Dialogue stats from the transcript">
                    <span><b>{m.w.toLocaleString()}</b> words</span>
                    {wpm && <span><b>{wpm}</b>/min</span>}
                    {rich && <span><b>{rich}%</b> unique</span>}
                  </div>
                )}
              </div>
            );
          })()}
          {(item.composer || item.studio || (item.productionCompanies && item.productionCompanies.length > 0)) && (
            <div className="reader-crew reader-production">
              {item.studio   && <span><span className="crew-role">{studioLabel(item.medium)}</span> <span className="meta-link" onClick={() => onFilter && onFilter(`studio:${item.studio}`)}>{item.studio}</span></span>}
              {item.productionCompanies && item.productionCompanies.length > 0 && <span><span className="crew-role">Production</span> {item.productionCompanies.join(' · ')}</span>}
              {item.composer && <span><span className="crew-role">Score</span> {item.composer}</span>}
            </div>
          )}
          {/* IN ROTATION (2026-12-15) — the way back from the Rotation cross-reference. rotation_links.js
              is written by rotation/build-data.js: one row per item whose music has been played
              there, [artist, artist slug, plays]. Absent row or absent file = no line. */}
          {(() => {
            const rl = window.CULTURE_ROTATION && window.CULTURE_ROTATION[item.id];
            if (!rl) return null;
            return (
              <div className="reader-crew reader-rotation">
                <span><span className="crew-role">In Rotation</span>{' '}
                  <a className="meta-link" href={'/rotation/#artist/' + rl[1]} style={{ color: 'inherit', textDecoration: 'none' }}
                    title="open the artist in Rotation">{rl[0]} — {rl[2].toLocaleString('en-US')} {rl[2] === 1 ? 'play' : 'plays'} of its music ↗</a></span>
              </div>
            );
          })()}
          {item.cast && item.cast.length > 0 && (
            <div className="reader-cast">
              <span className="reader-cast-label">Cast</span>
              <span>{item.cast.map((a, i) => <React.Fragment key={a}>{i > 0 && ' · '}<span className="meta-link" onClick={() => onFilter && onFilter(`actor:${a}`)}>{a}</span></React.Fragment>)}</span>
            </div>
          )}
          {(() => {
            // Scores sit below the cast row (Fuad 2026-12-13; they used to follow the
            // summary) and link out where the source page is known: IMDb title page,
            // the item's own Filmweb page, IMDb /awards/ for the trophy chips. RT and
            // Metacritic store no id, so those chips stay plain.
            const imdb = item.omdb && item.omdb.imdbRating && item.omdb.imdbRating !== 'N/A' ? item.omdb.imdbRating : null;
            const rt = omdbRating(item.omdb, 'Rotten Tomatoes');
            const mc = omdbRating(item.omdb, 'Metacritic');
            const fw = item.fwAvg || null;
            const a = item.omdb && parseAwards(item.omdb.Awards);
            if (!imdb && !rt && !mc && !fw && !a) return null;
            const fwUrl = item.link && /filmweb\.pl\//.test(item.link) ? item.link : null;
            const Sc = ({ href, title, cls = 'score', children }) => href
              ? <a className={cls} href={href} target="_blank" rel="noopener noreferrer" title={title}>{children}</a>
              : <span className={cls} title={title}>{children}</span>;
            return (
              <div className="reader-scores reader-scores-cast">
                {imdb && <Sc href={item.imdbUrl} title={item.omdb.imdbVotes && item.omdb.imdbVotes !== 'N/A' ? `${item.omdb.imdbVotes} IMDb votes` : 'IMDb rating'}><b>IMDb</b> ⭐ {imdb}</Sc>}
                {rt && <Sc title="Rotten Tomatoes"><b>RT</b> 🍅 {rt}</Sc>}
                {mc && <Sc title="Metacritic"><b>Metacritic</b> {mc}</Sc>}
                {fw && <Sc href={fwUrl} title="Filmweb community average"><b>Filmweb</b> ⌀ {fw}</Sc>}
                {a && <Sc cls="reader-awards" href={item.imdbUrl ? item.imdbUrl + 'awards/' : null} title={a.original}>{a.chips.map((c, i) => <span className="award-chip" key={i}>{c}</span>)}</Sc>}
              </div>
            );
          })()}
          {item.tags && item.tags.length > 0 && (
            <div className="reader-tags">
              {item.tags.map(t => <span key={t} className="reader-tag meta-link" onClick={() => onFilter && onFilter(`tag:${t}`)}>{t}</span>)}
            </div>
          )}
          {item.highlights && item.highlights.filter(h => HIGHLIGHTS[h]).length > 0 && (
            <div className="reader-highlights">
              {item.highlights.filter(h => HIGHLIGHTS[h]).map(h => (
                <span key={h} className="reader-highlight meta-link" title={HIGHLIGHTS[h].desc} onClick={() => onFilter && onFilter(`highlight:${h}`)}>
                  <span className="rh-emoji">{HIGHLIGHTS[h].emoji}</span>{HIGHLIGHTS[h].label}
                </span>
              ))}
            </div>
          )}
          <div className="reader-adjacent">
            <div className="lbl">More like this</div>
            <DragScroll className="row">
              {adjacent.map(a => (
                <a key={a.id} onClick={() => onJump(a)} title={`${displayTitle(a)} (${a.year})`}>
                  {(a.poster || a.tmdbPoster || a.igdbCover || a.bookCover)
                    ? (() => { const p = tmdbSize(a.poster || a.tmdbPoster || a.igdbCover || a.bookCover, 'w185');
                        return <img src={proxied(p)} data-orig={p} onError={unproxy} alt=""/>; })()
                    : <span className="thumb-fallback" style={{ '--pf-bg': spineBodyColor(a) }}>{MEDIA_GLYPH[a.medium]}</span>}
                </a>
              ))}
            </DragScroll>
          </div>
          {crossover.length > 0 && (
            <div className="reader-adjacent reader-crossover">
              <div className="lbl">{crossoverLabel}</div>
              <DragScroll className="row">
                {crossover.map(a => (
                  <a key={a.id} className="crossover-thumb" onClick={() => onJump(a)} title={`${displayTitle(a)} (${a.year})`}>
                    {(a.poster || a.tmdbPoster || a.igdbCover || a.bookCover)
                      ? (() => { const p = tmdbSize(a.poster || a.tmdbPoster || a.igdbCover || a.bookCover, 'w185');
                          return <img src={proxied(p)} data-orig={p} onError={unproxy} alt=""/>; })()
                      : <span className="thumb-fallback" style={{ '--pf-bg': spineBodyColor(a) }}>{MEDIA_GLYPH[a.medium]}</span>}
                    <span className="crossover-badge" title={library === 'wishlist' ? 'Already seen' : 'On your wishlist'}>{crossoverBadge}</span>
                  </a>
                ))}
              </DragScroll>
            </div>
          )}
          <div className="reader-actions">
            <ReaderSourceButton item={item} />
            <button className="reader-btn" onClick={close}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────── SearchPalette (summon with "/" or Cmd/Ctrl-K) ───────────
// A centered search/filter overlay you can pop from anywhere. Writes the same
// `search` state the header input uses, so the token grammar all works here too.
function SearchPalette({ initial, onApply, onClose }) {
  const [v, setV] = React.useState(initial || '');
  const ref = React.useRef(null);
  React.useEffect(() => { if (ref.current) ref.current.focus(); }, []);
  React.useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={(e) => { e.preventDefault(); onApply(v); }}>
          <input
            ref={ref}
            className="palette-input"
            value={v}
            onChange={(e) => setV(e.target.value)}
            placeholder="Search or filter…  e.g. genre:Horror dp:Deakins r:8+"
          />
        </form>
        <div className="palette-hints">
          <code>:title</code><code>genre:</code><code>director:</code><code>actor:</code><code>tag:</code>
          <code>highlight:</code><code>on:</code><code>@year</code><code>r:8+</code>
          <span className="palette-enter">↵ apply · esc close</span>
        </div>
      </div>
    </div>
  );
}

// ─────────── Tonight's Pick ───────────
// Time-budget buckets. `max` in minutes; unknown-runtime items pass every budget
// (they just render a "runtime?" flag). Uses itemDurationMinutes() so TV/games/
// books map onto the same axis as film runtime.
const TONIGHT_BUDGETS = [
  { key: 'any', label: 'Any length',  max: Infinity },
  { key: '90',  label: '≤ 90 min',    max: 90 },
  { key: '120', label: '≤ 2 h',       max: 120 },
  { key: '180', label: '≤ 3 h',       max: 180 },
  { key: '240', label: 'One evening', max: 240 },
];

// ─────────── Rotation crossover ───────────
// Maps rotation's Sound-Map family names (see build-data.js FAMILIES) to culture
// badge keys (see HIGHLIGHTS above). Only real keys on both sides — a listening week
// nudges the deal toward titles whose badges share a "tone" with what's been spinning.
// REKEYED 2026-08-19. Every key here had drifted out of sync with rotation's family table —
// 'Nu-metal / alt-metal', 'Punk / garage', 'Shoegaze / noise' and the rest no longer exist — so
// NOTHING matched and the crossover contributed exactly zero to every pick, for however long.
// It failed silently because an unmatched family simply weights no badges: no error, no empty
// state, just a hook quietly doing nothing. Verified against R.FAMILIES; if that table is renamed
// again (it was, on 2026-08-12 and 2026-08-19), this map has to move with it.
const FAMILY_TONE = {
  'Thrash/Death':               ['impact', 'thrilling', 'intense', 'horrifying'],
  'Heavy/Doom':                 ['impact', 'intense', 'slowburn', 'atmosphere'],
  'Metalcore/Nu':               ['impact', 'intense', 'thrilling', 'horrifying'],
  'Punk/Hardcore':              ['satire', 'impact', 'absurdist', 'thrilling'],
  'Prog':                       ['mindbending', 'cerebral', 'singular', 'slowburn'],
  'Shoegaze/Grunge':            ['atmosphere', 'haunting', 'slowburn', 'devastating'],
  'Alternative/Indie':          ['gem', 'bittersweet', 'writing', 'singular'],
  'Industrial/Noise/Hyperpop':  ['intense', 'horrifying', 'ahead', 'absurdist'],
  'Electronic/DnB':             ['ahead', 'singular', 'thrilling', 'style'],
  'Hip-Hop/Rap':                ['social-xray', 'satire', 'writing', 'style'],
  'Pop':                        ['gem', 'gentle', 'funny', 'bittersweet'],
  'Jazz/Funk':                  ['formal-exec', 'style', 'atmosphere', 'gentle'],
  'Classical':                  ['formal-exec', 'slowburn', 'cerebral', 'score'],
  'Score':                      ['score', 'atmosphere', 'slowburn', 'visuals'],
  'Other':                      [],
};

// Subgenre tags — the finer instrument, matched by SUBSTRING so "post-punk revival" catches
// 'post-punk' and "melodic death metal" catches 'death metal'. Keys are deliberately short.
const TAG_TONE = {
  'post-punk':        ['style', 'bittersweet', 'atmosphere'],
  'no wave':          ['absurdist', 'ahead', 'singular'],
  'noise':            ['intense', 'horrifying', 'ahead'],
  'stoner':           ['slowburn', 'atmosphere', 'style'],
  'desert rock':      ['slowburn', 'atmosphere'],
  'doom':             ['slowburn', 'devastating', 'horrifying'],
  'shoegaze':         ['atmosphere', 'haunting', 'slowburn'],
  'dream pop':        ['atmosphere', 'gentle', 'bittersweet'],
  'hyperpop':         ['absurdist', 'ahead', 'singular'],
  'digital hardcore': ['intense', 'absurdist', 'ahead'],
  'breakcore':        ['intense', 'absurdist'],
  'industrial':       ['intense', 'horrifying', 'style'],
  'ebm':              ['intense', 'style'],
  'darkwave':         ['haunting', 'atmosphere', 'style'],
  'goth':             ['haunting', 'horrifying', 'style'],
  'ambient':          ['atmosphere', 'slowburn', 'gentle'],
  'drone':            ['slowburn', 'atmosphere', 'devastating'],
  'jazz':             ['formal-exec', 'style', 'gentle'],
  'disco':            ['funny', 'style', 'gem'],
  'house':            ['style', 'thrilling'],
  'techno':           ['intense', 'ahead', 'style'],
  'drum and bass':    ['thrilling', 'ahead', 'intense'],
  'emo':              ['bittersweet', 'devastating', 'writing'],
  'screamo':          ['intense', 'devastating'],
  'hardcore':         ['impact', 'intense', 'thrilling'],
  'grindcore':        ['impact', 'intense', 'horrifying'],
  'black metal':      ['horrifying', 'atmosphere', 'intense'],
  'death metal':      ['horrifying', 'impact', 'intense'],
  'sludge':           ['slowburn', 'devastating', 'intense'],
  'math rock':        ['cerebral', 'mindbending', 'singular'],
  'progressive':      ['mindbending', 'cerebral', 'slowburn'],
  'psychedelic':      ['mindbending', 'visuals', 'singular'],
  'folk':             ['gentle', 'bittersweet', 'writing'],
  'singer-songwriter':['writing', 'bittersweet', 'gentle'],
  'soul':             ['gentle', 'bittersweet', 'style'],
  'funk':             ['style', 'funny', 'gem'],
  'hip hop':          ['social-xray', 'writing', 'style'],
  'japanese':         ['visuals', 'style', 'singular'],
  'city pop':         ['style', 'gentle', 'bittersweet'],
  'classical':        ['formal-exec', 'cerebral', 'slowburn'],
  'soundtrack':       ['score', 'atmosphere', 'visuals'],
};

// Reads window.ROTATION_PULSE (lazy-injected) into a tone model:
//   { families:[{name,share}], toneWeight:{badgeKey->weightedShare}, maxAffinity, label }
// last7 is preferred; falls back to last30 if the 7-day window is thin (<50 plays).
function buildWeekTone(pulse) {
  if (!pulse) return null;
  const w = (pulse.last7 && pulse.last7.plays >= 50) ? pulse.last7 : pulse.last30;
  if (!w || !w.families || !w.families.length) return null;
  const toneWeight = {};
  w.families.forEach(f => {
    (FAMILY_TONE[f.name] || []).forEach(k => { toneWeight[k] = (toneWeight[k] || 0) + f.share; });
  });
  // SUBGENRE TAGS on top of families (Fuad 2026-08-19: "consider tags and subtags to widen the
  // search"). Fifteen families is a blunt instrument — "Alternative/Indie" says far less about a
  // mood than "shoegaze" or "no wave". pulse.js now carries the window's top last.fm tags, matched
  // by substring so "post-punk revival" still catches post-punk. Weighted at half a family's
  // share: a tag is a real signal but a narrower one, and several tags of the same family would
  // otherwise stack up and drown the families themselves.
  (w.tags || []).forEach(t => {
    const name = String(t.name || "").toLowerCase();
    for (const key in TAG_TONE) {
      if (!name.includes(key)) continue;
      TAG_TONE[key].forEach(k => { toneWeight[k] = (toneWeight[k] || 0) + t.share * 0.5; });
    }
  });
  const top = w.families.slice(0, 3);
  return { families: w.families, top, tags: w.tags || [], toneWeight };
}

// Affinity of an item to the week = summed share of families whose tone keys hit its badges.
function weekAffinity(item, tone) {
  if (!tone) return 0;
  const badges = item.highlights || [];
  let a = 0;
  tone.families.forEach(f => {
    const keys = FAMILY_TONE[f.name] || [];
    if (keys.some(k => badges.includes(k))) a += f.share;
  });
  return a;
}

// Deal weight leans on the predicted score (quality) but stays surprising:
// pred-squared over a floor. fablePick items get a hard floor so they always
// float into the top of the pool regardless of model score ("Fable dissents").
function tonightWeight(item) {
  const p = typeof item.pred === 'number' ? item.pred : 5.5;   // neutral prior when unpredicted
  const base = Math.pow(Math.max(p - 3.5, 0.5), 2);            // 3.5→0.25 … 9→30.25
  return item.fablePick ? Math.max(base, 24) : base;           // conviction floor
}

// Weighted sample of `n` distinct items, excluding a set of ids. Falls back to
// filling from the excluded pool if the fresh pool runs dry (so a Redeal always
// deals a full hand even when few items remain).
function weightedSample(pool, n, excludeIds, weightFn) {
  const wOf = weightFn || tonightWeight;
  const fresh = pool.filter(it => !excludeIds.has(it.id));
  const draw = (from, k) => {
    const src = from.map(it => ({ it, w: wOf(it) }));
    const out = [];
    while (out.length < k && src.length) {
      let total = src.reduce((s, e) => s + e.w, 0);
      let r = Math.random() * total, idx = 0;
      for (; idx < src.length; idx++) { r -= src[idx].w; if (r <= 0) break; }
      const chosen = src.splice(Math.min(idx, src.length - 1), 1)[0];
      out.push(chosen.it);
    }
    return out;
  };
  const first = draw(fresh, n);
  if (first.length < n) {
    const got = new Set(first.map(i => i.id));
    const rest = pool.filter(it => !got.has(it.id));
    first.push(...draw(rest, n - first.length));
  }
  return first;
}

function TonightCard({ item, pinned, onPin, onOpen, peek }) {
  const { MEDIA_SHORT, MEDIA_GLYPH } = window.CULTURE;
  const img = item.poster || item.tmdbPoster || item.igdbCover || item.bookCover;
  const mins = itemDurationMinutes(item);
  const runtimeStr = mins > 0 ? formatRuntime(Math.round(mins)) : 'runtime?';
  const note = (item.noteEn || item.note) ? splitNoteAttribution(item.noteEn || item.note).text : (item.summary || null);
  const why = (item.predWhy || []).slice(0, 2);
  const badges = (item.highlights || []).filter(h => HIGHLIGHTS[h]).slice(0, 4);
  const isConviction = !!item.fablePick;
  return (
    <div className={`tonight-card${isConviction ? ' conviction' : ''}`}>
      <div className="tonight-card-poster" onClick={() => onOpen(item)}>
        {img ? <LazyImg src={img} alt="" peek={peek} />
             : <span className="tonight-poster-fallback" style={{ '--pf-bg': spineBodyColor(item) }}>{MEDIA_GLYPH[item.medium] || '•'}</span>}
      </div>
      <div className="tonight-card-body">
        <div className="tonight-card-head">
          <span className="tonight-glyph" title={item.medium}>{MEDIA_GLYPH[item.medium] || '•'}</span>
          <span className="tonight-card-title" onClick={() => onOpen(item)}>{displayTitle(item)}</span>
          <span className="tonight-card-year">{item.year}</span>
        </div>
        <div className="tonight-card-meta">
          <span>{MEDIA_SHORT[item.medium]}</span>
          <span className="sep"/>
          <span className={mins > 0 ? '' : 'unknown'}>{runtimeStr}</span>
          {typeof item.pred === 'number' && <React.Fragment><span className="sep"/><span className="tonight-pred">◇ {item.pred}/10</span></React.Fragment>}
        </div>
        {isConviction && (
          <div className="tonight-conviction-label">
            {typeof item.pred === 'number' && item.pred < 6.5
              ? <React.Fragment>✦ Fable's conviction <span className="dissent">· model {item.pred} · Fable dissents</span></React.Fragment>
              : <React.Fragment>✦ Fable's conviction</React.Fragment>}
          </div>
        )}
        {why.length > 0 && (
          <div className="tonight-why">
            {why.map((w, i) => <span key={i} className="tonight-why-chip">{w}</span>)}
          </div>
        )}
        {note && <div className="tonight-note">{note}</div>}
        {badges.length > 0 && (
          <div className="tonight-expect">
            <span className="tonight-expect-label">expect</span>
            {badges.map(h => <span key={h} className="tonight-expect-badge" title={HIGHLIGHTS[h].label}>{HIGHLIGHTS[h].emoji} {HIGHLIGHTS[h].label}</span>)}
          </div>
        )}
        {item.source === 'fable' && <span className="fable-chip sm" title="added by Fable 5 with a why-watch note">✦</span>}
        <div className="tonight-card-actions">
          <button className={`tonight-pin${pinned ? ' active' : ''}`} onClick={() => onPin(item)} title={pinned ? 'Unpin' : 'Pin as up next'}>
            {pinned ? '★ Pinned' : '☆ Pin for later'}
          </button>
          <button className="tonight-open" onClick={() => onOpen(item)}>Open ↗</button>
        </div>
      </div>
    </div>
  );
}

const TONIGHT_PIN_KEY = 'culture-tonight-pin';

// ─────────── Tonight Overlay ───────────
// Wraps TonightView in a Reader-style backdrop + scrollable panel.
// `open` is the logical open state from the parent (route === 'tonight').
// We keep the DOM alive for 240ms after open→false so the fade-out plays.
// Pattern mirrors Reader exactly: mount → rAF → .on; close → off → 240ms → unmount.
function TonightOverlay({ open, items, seenItems, onOpenItem, onClose }) {
  const [alive, setAlive] = React.useState(open);
  const [on, setOn] = React.useState(false);
  const closing = React.useRef(false);

  const handleClose = React.useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setOn(false);
    setTimeout(() => { setAlive(false); onClose(); }, 240);
  }, [onClose]);

  React.useEffect(() => {
    if (open) {
      closing.current = false;
      setAlive(true);
      requestAnimationFrame(() => setOn(true));
    } else if (!open && alive) {
      handleClose();
    }
  }, [open]);  // intentionally omit alive/handleClose to avoid loops

  React.useEffect(() => {
    if (!alive) return;
    const onKey = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alive, handleClose]);

  if (!alive) return null;

  return (
    <div className={`tonight-backdrop${on ? ' on' : ''}`} onClick={handleClose}>
      <div className="tonight-panel" onClick={(e) => e.stopPropagation()}>
        <button className="reader-close" onClick={handleClose} title="Close (Esc)">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeLinecap="round"/>
          </svg>
        </button>
        <TonightView items={items} seenItems={seenItems} onOpenItem={onOpenItem} onExit={handleClose} />
      </div>
    </div>
  );
}

function TonightView({ items: wishlistPool, seenItems: seenPool, onOpenItem, onExit }) {
  // Which shelf tonight deals from. Wishlist is the default — the point of the feature is
  // to spend an evening on something unseen — but a rewatch is a legitimate answer to
  // "what tonight", so the seen library is one click away (Fuad 2026-08-20).
  const [source, setSource] = React.useState('wishlist');   // 'wishlist' | 'seen'
  const items = source === 'seen' ? (seenPool || []) : (wishlistPool || []);
  const [mediums, setMediums] = React.useState(() => new Set());  // empty = all
  const [budget, setBudget] = React.useState('any');
  const [moodSel, setMoodSel] = React.useState([]);   // [{value, op:'AND'|'OR'}]
  const [hook, setHook] = React.useState('');
  const [strict, setStrict] = React.useState(false);
  const [week, setWeek] = React.useState('off');          // 'off' | 'match' | 'counter'
  const [pulse, setPulse] = React.useState(() => window.ROTATION_PULSE || null);
  const [pulseState, setPulseState] = React.useState(() => window.ROTATION_PULSE ? 'ready' : 'idle'); // idle|loading|ready|failed
  const [deal, setDeal] = React.useState([]);
  const [prevIds, setPrevIds] = React.useState(() => new Set());
  const [pin, setPin] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem(TONIGHT_PIN_KEY) || 'null'); } catch (e) { return null; }
  });
  const { MEDIA } = window.CULTURE;

  // Mood vocabulary = standout badges present across the wishlist pool (these
  // already include the wl-* prospect badges merged in enrichExtras), ranked by
  // frequency. Reuses the palette's left=AND / right=OR chip idiom.
  const moods = React.useMemo(() => {
    const b = {};
    items.forEach(it => (it.highlights || []).forEach(h => { if (HIGHLIGHTS[h]) b[h] = (b[h] || 0) + 1; }));
    return Object.entries(b).sort((a, c) => c[1] - a[1]).slice(0, 24);
  }, [items]);

  const budgetMax = (TONIGHT_BUDGETS.find(b => b.key === budget) || {}).max || Infinity;
  const selMap = new Map(moodSel.map(c => [c.value, c.op]));
  const chooseMood = (e, value) => {
    // Same rule as the palette explorer: picks combine left to right in click order, the first
    // has no operator, so it is a plain toggle whichever half is hit.
    if (!moodSel.length || moodSel[0].value === value)
      return setMoodSel(prev => prev.length && prev[0].value === value ? prev.slice(1).map((c, i) => i ? c : { ...c, op: 'AND' }) : [...prev, { value, op: 'AND' }]);
    let op;
    {
      const r = e.currentTarget.getBoundingClientRect();
      op = (e.clientX - r.left) > r.width / 2 ? 'OR' : 'AND';
    }
    setMoodSel(prev => {
      const ex = prev.find(c => c.value === value);
      if (ex) return ex.op === op ? prev.filter(c => c.value !== value) : prev.map(c => c.value === value ? { ...c, op } : c);
      return [...prev, { value, op }];
    });
  };

  // Lazy-load rotation's pulse artifact on first activation of the Week chip.
  // Injected as a sibling-app script (culture is at /culture/, rotation at /rotation/).
  // If it never loads (local dev, offline), we mark it failed and treat Week as off.
  const loadPulse = React.useCallback(() => {
    if (window.ROTATION_PULSE) { setPulse(window.ROTATION_PULSE); setPulseState('ready'); return; }
    if (pulseState === 'loading' || pulseState === 'failed') return;
    setPulseState('loading');
    const s = document.createElement('script');
    s.src = '../rotation/pulse.js';
    s.async = true;
    s.onload = () => { if (window.ROTATION_PULSE) { setPulse(window.ROTATION_PULSE); setPulseState('ready'); } else setPulseState('failed'); };
    s.onerror = () => setPulseState('failed');
    document.head.appendChild(s);
  }, [pulseState]);

  const weekTone = React.useMemo(() => buildWeekTone(pulse), [pulse]);
  const weekActive = week !== 'off' && pulseState === 'ready' && !!weekTone;

  // The filtered pool given all constraints. fablePick items are floated: they
  // survive filtering even if a mood/budget would drop them.
  const pool = React.useMemo(() => {
    const hasBadge = (it, k) => (it.highlights || []).includes(k);
    const moodOk = (it) => moodSel.slice(1).reduce((v, c) => c.op === 'OR' ? v || hasBadge(it, c.value) : v && hasBadge(it, c.value),
      hasBadge(it, moodSel[0].value));
    const hookLc = hook.trim().toLowerCase();
    return items.filter(it => {
      if (it.fablePick) return true;   // conviction always survives
      if (mediums.size && !mediums.has(it.medium)) return false;
      const mins = itemDurationMinutes(it);
      if (budgetMax !== Infinity && mins > 0 && mins > budgetMax) return false;  // unknown runtime passes
      if (moodSel.length && !moodOk(it)) return false;
      if (hookLc) {
        // Genres and tags join the note text (Fuad 2026-08-20: "consider tags and subtags
        // to widen the search"). Note prose is where a hook like "grief" lives, but "samurai"
        // or "heist" is far likelier to be a TMDB keyword than a sentence I wrote — searching
        // only the notes meant those hooks returned nothing on items that plainly matched.
        const text = ((it.note || '') + ' ' + (it.noteEn || '') + ' ' + (it.summary || '') + ' '
          + (it.genres || []).join(' ') + ' ' + (it.tags || []).join(' ')).toLowerCase();
        if (!text.includes(hookLc)) return false;
      }
      return true;
    });
  }, [items, mediums, budgetMax, moodSel, hook]);

  // Max affinity across the current deck — the ceiling for the "counter" inversion.
  const maxAffinity = React.useMemo(() => {
    if (!weekActive) return 0;
    return pool.reduce((m, it) => it.fablePick ? m : Math.max(m, weekAffinity(it, weekTone)), 0);
  }, [weekActive, weekTone, pool]);

  // Week-aware weight: multiplies the base tonightWeight by an affinity factor.
  // fablePick items keep their untouched float (they bypass the multiplier entirely).
  const weekWeight = React.useCallback((item) => {
    const base = tonightWeight(item);
    if (item.fablePick || !weekActive) return base;
    const aff = weekAffinity(item, weekTone);
    if (week === 'match') return base * (1 + 1.5 * aff);
    return base * (1 + 1.5 * (maxAffinity - aff) / Math.max(maxAffinity, 0.01));
  }, [weekActive, weekTone, week, maxAffinity]);

  const dealNow = React.useCallback((freshPrev) => {
    if (!pool.length) { setDeal([]); return; }
    let hand;
    if (strict) {
      hand = [...pool].sort((a, b) => weekWeight(b) - weekWeight(a)).slice(0, 3);
    } else {
      hand = weightedSample(pool, 3, freshPrev ? new Set() : prevIds, weekWeight);
    }
    setDeal(hand);
    setPrevIds(new Set(hand.map(i => i.id)));
  }, [pool, strict, prevIds, weekWeight]);

  const toggleMedium = (m) => setMediums(prev => { const n = new Set(prev); n.has(m) ? n.delete(m) : n.add(m); return n; });

  // Flipping shelves clears the hand. The deal is dealt on demand rather than reactively,
  // so without this the cards from the old pool would sit there looking like an answer to
  // the new one. prevIds goes too — it's a don't-repeat memo scoped to the pool it came from.
  const chooseSource = (s) => { if (s === source) return; setSource(s); setDeal([]); setPrevIds(new Set()); };

  const savePin = (item) => {
    if (pin && pin.id === item.id) {
      setPin(null); try { localStorage.removeItem(TONIGHT_PIN_KEY); } catch (e) {}
    } else {
      const p = { id: item.id, ts: Date.now() };
      setPin(p); try { localStorage.setItem(TONIGHT_PIN_KEY, JSON.stringify(p)); } catch (e) {}
    }
  };
  const clearPin = () => { setPin(null); try { localStorage.removeItem(TONIGHT_PIN_KEY); } catch (e) {} };
  const pinnedItem = pin ? items.find(i => i.id === pin.id) : null;

  return (
    <div className="tonight">
      <div className="tonight-topbar">
        <h1 className="tonight-h1">Tonight's Pick<span className="dot">.</span></h1>
        <div className="tonight-sub">Deal three from {source === 'seen' ? 'what you’ve already seen' : 'what you want next'} — weighted for you, still a gamble.</div>
      </div>

      {pinnedItem && (
        <div className="tonight-pinbanner">
          <span className="tonight-pinbanner-label">Up next</span>
          <span className="tonight-pinbanner-title" onClick={() => onOpenItem(pinnedItem)}>{displayTitle(pinnedItem)}</span>
          <span className="tonight-pinbanner-year">{pinnedItem.year}</span>
          <button className="tonight-pinbanner-btn" onClick={() => onOpenItem(pinnedItem)}>Open</button>
          <button className="tonight-pinbanner-btn" onClick={clearPin}>Done / unpin</button>
        </div>
      )}

      <div className="tonight-constraints">
        <div className="tonight-row">
          <span className="tonight-row-label">From</span>
          <div className="tonight-chips">
            <button className={`tonight-chip${source === 'wishlist' ? ' on' : ''}`}
              onClick={() => chooseSource('wishlist')}>wishlist<span className="tonight-c">{(wishlistPool || []).length}</span></button>
            <button className={`tonight-chip${source === 'seen' ? ' on' : ''}`}
              onClick={() => chooseSource('seen')}>seen again<span className="tonight-c">{(seenPool || []).length}</span></button>
          </div>
        </div>

        <div className="tonight-row">
          <span className="tonight-row-label">Medium</span>
          <div className="tonight-chips">
            {MEDIA.map(m => (
              <button key={m} className={`tonight-chip${mediums.has(m) ? ' on' : ''}`} onClick={() => toggleMedium(m)}>{m}</button>
            ))}
          </div>
        </div>

        <div className="tonight-row">
          <span className="tonight-row-label">Time</span>
          <div className="tonight-budget">
            <input type="range" min="0" max={TONIGHT_BUDGETS.length - 1} step="1"
              value={TONIGHT_BUDGETS.findIndex(b => b.key === budget)}
              onChange={e => setBudget(TONIGHT_BUDGETS[+e.target.value].key)} />
            <span className="tonight-budget-val">{(TONIGHT_BUDGETS.find(b => b.key === budget) || {}).label}</span>
          </div>
        </div>

        {moods.length > 0 && (
          <div className="tonight-row">
            <span className="tonight-row-label">Mood</span>
            <div className="tonight-chips tonight-moods">
              {moods.map(([h, c]) => {
                const op = selMap.get(h);
                return (
                  <button key={h} className={`tonight-chip mood${op ? ' sel ' + op.toLowerCase() : ''}`}
                    onClick={e => chooseMood(e, h)} title={moodSel.length ? 'Left half = AND · right half = OR' : undefined}>
                    {op && moodSel[0].value !== h ? <span className="tonight-op">{op === 'OR' ? '∨' : '∧'}</span> : null}
                    {HIGHLIGHTS[h].emoji} {HIGHLIGHTS[h].label}<span className="tonight-c">{c}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="tonight-row">
          <span className="tonight-row-label">Hook</span>
          <input className="tonight-hook" type="text" placeholder="a note, genre or tag… e.g. heist, grief, samurai"
            value={hook} onChange={e => setHook(e.target.value)} />
        </div>

        <div className="tonight-row">
          <span className="tonight-row-label">Week</span>
          <div className="tonight-chips">
            <button className={`tonight-chip week${week === 'off' ? ' on' : ''}`} onClick={() => { setWeek('off'); }}>off</button>
            <button className={`tonight-chip week${week === 'match' ? ' on' : ''}`} onClick={() => { setWeek('match'); loadPulse(); }}>match my week</button>
            <button className={`tonight-chip week${week === 'counter' ? ' on' : ''}`} onClick={() => { setWeek('counter'); loadPulse(); }}>counter my week</button>
            {week !== 'off' && pulseState === 'failed' && <span className="tonight-week-note">(rotation pulse unavailable)</span>}
            {week !== 'off' && pulseState === 'loading' && <span className="tonight-week-note">loading…</span>}
          </div>
        </div>
        {weekActive && (
          <div className="tonight-week-caption">
            your week: {weekTone.top.map(f => `${Math.round(f.share * 100)}% ${f.name.toLowerCase()}`).join(' · ')}
            {' — '}{week === 'match' ? 'dealing to match' : 'dealing to counter'}
            {/* the reasoning: which moods each family translates into, so the nudge isn't a black box */}
            <div className="tonight-week-why">
              {weekTone.top.slice(0, 3).filter(f => (FAMILY_TONE[f.name] || []).length).map(f => (
                <span key={f.name} className="tonight-week-map">
                  {f.name.toLowerCase()} → {(FAMILY_TONE[f.name] || []).slice(0, 3).map(k => HIGHLIGHTS[k] ? HIGHLIGHTS[k].label.toLowerCase() : k).join(' · ')}
                </span>
              ))}
              <span className="tonight-week-verdict">
                {week === 'match' ? 'so the deck leans toward those moods tonight' : 'so the deck leans away from those moods tonight'}
              </span>
            </div>
          </div>
        )}

        <div className="tonight-row tonight-deal-row">
          <button className="tonight-deal-btn" onClick={() => dealNow(true)}>
            {deal.length ? 'Redeal' : 'Deal three'} <span className="tonight-pool">{pool.length} in the deck</span>
          </button>
          {deal.length > 0 && <button className="tonight-redeal" onClick={() => dealNow(false)}>↻ Redeal (fresh three)</button>}
          <label className="tonight-strict">
            <input type="checkbox" checked={strict} onChange={e => setStrict(e.target.checked)} />
            strict — deal my top 3
          </label>
        </div>
      </div>

      {deal.length > 0 ? (
        <div className="tonight-deal">
          {(() => { const dealSrcs = deal.map(it => it.poster || it.tmdbPoster || it.igdbCover || it.bookCover);
          return deal.map((it, i) => (
            <TonightCard key={it.id} item={it} pinned={pin && pin.id === it.id} onPin={savePin} onOpen={onOpenItem}
              peek={{ list: dealSrcs, index: i }} />
          )); })()}
        </div>
      ) : (
        <div className="tonight-empty">
          {pool.length === 0
            ? 'Nothing matches those constraints — loosen a filter.'
            : 'Set your constraints, then hit Deal three.'}
        </div>
      )}
    </div>
  );
}

// ─────────── App ───────────
// ─────────── Screens (Tokyo cinema feed) ───────────
// Renders screens-upcoming.json, the twice-weekly cinema agent's feed
// (scripts/cinema_agent.py; tiers wishlist/match, English-playability flags).
// Fetched fresh on every open (cache: no-cache) because the agent commits new
// data WITHOUT bumping the page's manual ?v= epoch — the shared-epoch rule
// covers script overlays, not this plain-JSON fetch.
// A film renders as a Tonight-style card: TMDB poster on top (proxied, one-hop direct
// fallback — the pairing every poster site keeps), serif title, mono dot-separated meta,
// --bg-2 ground, accent-inset border for wishlist rows (the "conviction" treatment).
function ScreensRow({ r }) {
  const isNew = r.added && (Date.now() - new Date(r.added + 'T00:00:00') < 7 * 864e5);
  const metaBits = [
    r.director,
    r.country && String(r.country).toUpperCase(),
    r.nowShowing ? `since ${r.opens}` : `opens ${r.opens}`,
    r.ends && `until ${r.ends}`,
  ].filter(Boolean);
  // The whole card is the click target; the title keeps its real <a> for middle-click
  // and copy-link, so the card-level open must skip clicks an anchor already handles.
  const open = (e) => { if (r.url && !e.target.closest('a')) window.open(r.url, '_blank', 'noopener'); };
  return (
    <div className={`scr-card${r.tier === 'wishlist' ? ' wishlist' : ''}${r.url ? ' click' : ''}`}
        onClick={open} role={r.url ? 'link' : undefined}>
      <div className="scr-poster">
        {r.poster
          ? <img loading="lazy" src={proxied(r.poster)} alt={r.title}
              onError={(e) => { if (e.target.src !== r.poster) e.target.src = r.poster; }} />
          : <span className="scr-poster-fallback">{(r.title || '?').slice(0, 1)}</span>}
      </div>
      <div className="scr-body">
      <div className="scr-head">
        <span className={`scr-glyph${r.tier === 'wishlist' ? ' wl' : ''}`}>{r.tier === 'wishlist' ? '✦ wishlist' : 'match'}</span>
        {/* language verdict lives in the head row as a glyph; the full langNote is its
            tooltip — a dedicated badge+sentence row made every card read like a table
            (Fuad 2026-12-13) */}
        <span className={`scr-glyph lang${r.playable ? '' : ' no'}`} title={r.langNote || ''}>{r.playable ? 'EN' : 'JP'}</span>
        {isNew && <span className="scr-glyph new">new</span>}
        <span className="scr-year">{r.year}</span>
      </div>
      <div className="scr-title">
        {r.url
          ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
          : r.title}
        {r.titleJa && <span className="scr-ja">「{r.titleJa}」</span>}
      </div>
      <div className="scr-meta">
        {metaBits.map((b, i) => <React.Fragment key={i}>{i > 0 && <span className="sep"/>}<span>{b}</span></React.Fragment>)}
      </div>
      {r.theatres && r.theatres.length > 0 && (
        <div className="scr-meta">{r.theatres.map((t, i) => <React.Fragment key={i}>{i > 0 && <span className="sep"/>}<span>{t}</span></React.Fragment>)}</div>
      )}
      {r.why && <div className="scr-why">{r.why}</div>}
      </div>
    </div>
  );
}

function ScreensView() {
  const [feed, setFeed] = React.useState(null);  // null = loading
  React.useEffect(() => {
    let dead = false;
    fetch('screens-upcoming.json', { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(d => { if (!dead) setFeed(d); })
      .catch(() => { if (!dead) setFeed({ error: true }); });
    return () => { dead = true; };
  }, []);
  const films = (feed && feed.films) || [];
  const now = films.filter(f => f.nowShowing);
  const soon = films.filter(f => !f.nowShowing);
  return (
    // .tonight supplies the panel's inner framing (max-width 1100, 40/56/80 padding,
    // 28/22/64 under 900px) so Screens sits in the panel exactly like Tonight does.
    <div className="tonight screens-view">
      <div className="tonight-topbar">
        <h1 className="tonight-h1">On Screens<span className="dot">.</span></h1>
        {feed && !feed.error && (
          <div className="tonight-sub">
            Tokyo cinemas, matched against the library · updated {feed.generated} · {films.length} films
          </div>
        )}
      </div>
      {feed === null && <div className="scr-empty">Checking Tokyo screens…</div>}
      {feed && feed.error && <div className="scr-empty">Couldn't load the feed — try again in a moment.</div>}
      {feed && !feed.error && films.length === 0 && (
        <div className="scr-empty">Nothing matched yet — the agent sweeps Tokyo listings
          every Friday morning.</div>
      )}
      {now.length > 0 && <div className="scr-sect">Now showing</div>}
      {now.length > 0 && <div className="scr-grid">{now.map(r => <ScreensRow key={r.id || r.title} r={r} />)}</div>}
      {soon.length > 0 && <div className="scr-sect">Opening soon</div>}
      {soon.length > 0 && <div className="scr-grid">{soon.map(r => <ScreensRow key={r.id || r.title} r={r} />)}</div>}
    </div>
  );
}

// Same backdrop/panel/lifecycle pattern as TonightOverlay (mount → rAF → .on;
// close → off → 240ms → unmount), reusing the tonight-* chrome classes.
function ScreensOverlay({ open, onClose }) {
  const [alive, setAlive] = React.useState(open);
  const [on, setOn] = React.useState(false);
  const closing = React.useRef(false);

  const handleClose = React.useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setOn(false);
    setTimeout(() => { setAlive(false); onClose(); }, 240);
  }, [onClose]);

  React.useEffect(() => {
    if (open) {
      closing.current = false;
      setAlive(true);
      requestAnimationFrame(() => setOn(true));
    } else if (!open && alive) {
      handleClose();
    }
  }, [open]);

  React.useEffect(() => {
    if (!alive) return;
    const onKey = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alive, handleClose]);

  if (!alive) return null;

  return (
    <div className={`tonight-backdrop${on ? ' on' : ''}`} onClick={handleClose}>
      <div className="tonight-panel" onClick={(e) => e.stopPropagation()}>
        <button className="reader-close" onClick={handleClose} title="Close (Esc)">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeLinecap="round"/>
          </svg>
        </button>
        <ScreensView />
      </div>
    </div>
  );
}

function App() {
  const { MEDIA, PICKABLE_IDS } = window.CULTURE;
  // Bumps whenever a lazy data set lands — the item memos below re-enrich on it.
  const [dataTick, setDataTick] = React.useState(0);
  React.useEffect(() => {
    const cb = () => setDataTick(t => t + 1);
    _lazyDoneCbs.push(cb);
    // idle preload: the reader set only — every Reader open needs it, whichever library you are in.
    // The wishlist set (~2.54 MB) is NOT preloaded: the default library view never reads it, and the
    // demand triggers below cover every entry path into it (switch to wishlist / #tonight / open=
    // deep link / any Reader open — the crossover row reads the opposite pool, added 2026-09-21).
    const tid = setTimeout(() => { loadLazySet('reader'); }, 2500);
    return () => { clearTimeout(tid); const i = _lazyDoneCbs.indexOf(cb); if (i >= 0) _lazyDoneCbs.splice(i, 1); };
  }, []);
  // The SEEN library: favourites (data.js) + imports, merged with cast/season data.
  const seenItems = React.useMemo(() => {
    const castData = window.CULTURE_CAST    || {};
    // (a CULTURE_SEASONS overlay was read here for years but no such file ever ships —
    // dead branch removed, audit 2026-07-18; seasons live inline on data.js items)
    const all = window.CULTURE.ITEMS.concat(window.CULTURE_IMPORTS || []);
    const hasCast = Object.keys(castData).length > 0;
    const merged = hasCast ? all.map(item => castData[item.id] ? { ...item, ...castData[item.id] } : item) : all;
    return merged.map(enrichExtras);
  }, [dataTick]);
  // The WISHLIST (unseen) — wishlist.js merged with its own enrichment file.
  const wishlistItems = React.useMemo(() => {
    const list = window.CULTURE_WISHLIST      || [];
    const cast = window.CULTURE_WISHLIST_CAST || {};
    const hasCast = Object.keys(cast).length > 0;
    const merged = hasCast ? list.map(item => cast[item.id] ? { ...item, ...cast[item.id] } : item) : list;
    return merged.map(enrichExtras);
  }, [dataTick]);
  // Which collection is on screen. 'library' = seen, 'wishlist' = to-consume.
  const [library, setLibrary] = React.useState('library');
  // Top-level route. 'main' = the shelves page; 'tonight' = the #tonight deal view;
  // 'screens' = the #screens Tokyo-cinema feed.
  const routeFor = (h) => {
    const p = String(h || '').replace(/^#\/?/, '').split('?')[0];
    return p === 'tonight' ? 'tonight' : p === 'screens' ? 'screens' : 'main';
  };
  const [route, setRoute] = React.useState(() => routeFor(window.location.hash));
  React.useEffect(() => {
    const onHash = () => setRoute(routeFor(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const goTonight = () => { window.location.hash = '#tonight'; setRoute('tonight'); };
  const exitTonight = () => { window.location.hash = '#/library'; setRoute('main'); };
  const goScreens = () => { window.location.hash = '#screens'; setRoute('screens'); };
  const exitScreens = () => { window.location.hash = '#/library'; setRoute('main'); };
  // demand triggers for the lazy sets (idle preload usually beats these; they cover fast clicks)
  React.useEffect(() => { if (library === 'wishlist' || route === 'tonight') { loadLazySet('wishlist'); loadLazySet('reader'); } }, [library, route]);
  const ITEMS = library === 'wishlist' ? wishlistItems : seenItems;
  // Foot-of-spine number: personal score in the Library, rounded Filmweb avg in
  // the Wishlist (which has no personal scores). Not user-toggleable on the main page.
  const spineValue = library === 'wishlist' ? 'fwAvg' : 'rating';
  const [openItem, setOpenItem] = React.useState(null);
  // BOTH sets on Reader open (Fuad 2026-09-21: "On your wishlist — similar" never appeared from
  // the Library until you visited the Wishlist tab once and came back). The Reader's crossover row
  // scores against the OPPOSITE pool, so a Library reader needs the wishlist set too — it was only
  // demand-loaded by the wishlist/tonight/deep-link triggers above, never by this one, and
  // window.CULTURE_WISHLIST stayed [] so the row rendered empty. dataTick already re-enriches and
  // re-renders when the set lands; the request was the only missing piece.
  React.useEffect(() => { if (openItem) { loadLazySet('reader'); loadLazySet('wishlist'); } }, [openItem]);
  // the Reader must see the FRESH enriched object once a lazy set lands (openItem may
  // have been captured pre-enrichment) — re-resolve it by id against the live pools
  const openResolved = React.useMemo(() => {
    if (!openItem) return null;
    return seenItems.find(i => i.id === openItem.id) || wishlistItems.find(i => i.id === openItem.id) || openItem;
  }, [openItem, seenItems, wishlistItems]);
  const [justPickedId, setJustPickedId] = React.useState(null);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [pickedSet, setPickedSet] = React.useState(() => new Set());
  const [mode, setMode] = React.useState('covers');
  const [sort, setSort] = React.useState('curated');
  const [sortDir, setSortDir] = React.useState('desc');
  const [mixSeed, setMixSeed] = React.useState(1);
  const [spinning, setSpinning] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [selectedRatedYears, setSelectedRatedYears] = React.useState(() => new Set());
  const [showSearchHint, setShowSearchHint] = React.useState(false);
  const [statsOpen, setStatsOpen] = React.useState(false);
  const [selectedRatings, setSelectedRatings] = React.useState(() => new Set());
  const [selectedDirectors, setSelectedDirectors] = React.useState(() => new Set());
  const [selectedStudios, setSelectedStudios] = React.useState(() => new Set());
  const [selectedWeeks, setSelectedWeeks] = React.useState(() => new Set());
  const [selectedCountries, setSelectedCountries] = React.useState(() => new Set());
  const [selectedGenres, setSelectedGenres] = React.useState(() => new Set());
  const [selectedActors, setSelectedActors] = React.useState(() => new Set());
  const [selectedWriters, setSelectedWriters] = React.useState(() => new Set());
  const [selectedCinematographers, setSelectedCinematographers] = React.useState(() => new Set());
  const [selectedAnimDirectors, setSelectedAnimDirectors] = React.useState(() => new Set());
  const [selectedCompanies, setSelectedCompanies] = React.useState(() => new Set());
  const [selectedComposers, setSelectedComposers] = React.useState(() => new Set());
  // Wishlist bottom strip: filter by release-year bucket (5-yr blocks ≥1980, decades before).
  const [selectedReleaseBuckets, setSelectedReleaseBuckets] = React.useState(() => new Set());
  // Standout-badge filter (highlight keys).
  const [selectedHighlights, setSelectedHighlights] = React.useState(() => new Set());
  // Wishlist-only provenance filter: 'all' | 'mine' | 'fable'. 'mine' = my list
  // (own adds + Filmweb imports, i.e. source !== 'fable'); 'fable' = Fable's recs.
  const [provFilter, setProvFilter] = React.useState('all');

  // Scroll lock for the Reader modal and Tonight overlay. (Popup lock is owned by Popup itself.)
  React.useEffect(() => {
    if (!openItem && route !== 'tonight' && route !== 'screens') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [openItem, route]);

  // ── Shareable URL state ── encode collection / search / open-item in the hash,
  // e.g.  #/wishlist?q=genre:Horror&open=imp-f-1234  — restore it on load.
  const didInitUrl = React.useRef(false);
  const pendingOpenId = React.useRef(null);   // deep-linked open= target waiting for its (lazy) pool
  React.useEffect(() => {
    didInitUrl.current = true;
    const raw = window.location.hash.replace(/^#\/?/, '');
    if (!raw) return;
    const [path, query] = raw.split('?');
    const params = new URLSearchParams(query || '');
    const lib = path === 'wishlist' ? 'wishlist' : 'library';
    if (lib === 'wishlist') { setLibrary('wishlist'); setMode('spines'); setSort('pred'); }
    const q = params.get('q'); if (q) setSearch(q);
    const src = params.get('src'); if (lib === 'wishlist' && (src === 'mine' || src === 'fable')) setProvFilter(src);
    const openId = params.get('open');
    if (openId) {
      pendingOpenId.current = openId;
      loadLazySet('reader'); loadLazySet('wishlist');   // wishlist deep-links need the lazy pool
    }
  }, []);   // mount only
  // resolve a deep-linked open= as soon as its item exists in either pool (fires again per dataTick)
  const [openMissed, setOpenMissed] = React.useState(false);   // deep link the local data can't satisfy
  React.useEffect(() => {
    const id = pendingOpenId.current; if (!id) return;
    const found = seenItems.find(i => i.id === id) || wishlistItems.find(i => i.id === id);
    if (found) { pendingOpenId.current = null; setOpenItem(found); return; }
    // Both lazy pools have settled (loaded OR 404'd — loadLazySet marks 'done' either way) and the
    // id still resolves to nothing: this copy of the library predates the entry, or the link is bad.
    // Say so once rather than leaving the visitor on an ordinary shelf wondering what they clicked.
    if (_lazyState.reader === 'done' && _lazyState.wishlist === 'done') { pendingOpenId.current = null; setOpenMissed(true); }
  }, [seenItems, wishlistItems, dataTick]);
  const firstUrlWrite = React.useRef(true);
  React.useEffect(() => {
    if (firstUrlWrite.current) { firstUrlWrite.current = false; return; }  // don't clobber the restored hash
    if (route === 'tonight' || route === 'screens') return;   // these routes own the hash while active
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (library === 'wishlist' && provFilter !== 'all') params.set('src', provFilter);
    if (openItem) params.set('open', openItem.id);
    const qs = params.toString();
    const hash = `#/${library}${qs ? '?' + qs : ''}`;
    if (hash !== window.location.hash) history.replaceState(null, '', hash);
  }, [library, search, provFilter, openItem, route]);

  // ── Summon search ── "/" or Cmd/Ctrl-K opens the palette from anywhere.
  React.useEffect(() => {
    const onKey = (e) => {
      const el = e.target;
      const typing = el && (/(input|textarea|select)/i.test(el.tagName || '') || el.isContentEditable);
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Clear the transient "just-picked" pose after a beat so the cover settles
  // back into the row. The persistent red dot is owned by `pickedSet`.
  React.useEffect(() => {
    if (!justPickedId) return;
    const t = setTimeout(() => setJustPickedId(null), 5000);
    return () => clearTimeout(t);
  }, [justPickedId]);

  // Memoized so its identity is stable across renders — `preChipShelves` lists it
  // as a dependency, and an unmemoized array here silently defeated that memo
  // (the 4.6k-item filter re-ran on every keystroke/modal/mode render).
  const shelves = React.useMemo(
    () => MEDIA.map(m => ({ medium: m, items: ITEMS.filter(i => i.medium === m) })),
    [ITEMS]
  );

  // Shelves after text / @year / y:year / in:year / r: filters — but NOT yet chip or stats filters.
  const preChipShelves = React.useMemo(() => {
    const { text, title, releaseYear, ratedYear, ratingFilter, genres, actors, directors, tags, studios, writers, dps, regions, highlights, providers } = parseQuery(search);
    const q = text.toLowerCase();
    const titleHit = (it, qq) => it.title.toLowerCase().includes(qq)
      || (it.enTitle && it.enTitle.toLowerCase().includes(qq))
      || (it.polishTitle && it.polishTitle.toLowerCase().includes(qq));
    return shelves.map(s => ({
      ...s,
      items: s.items.filter(it => {
        if (title.length && !title.every(qq => titleHit(it, qq))) return false;
        if (releaseYear.length && !releaseYear.includes(String(it.year))) return false;
        if (ratedYear.length   && (!it.watchedDate || !ratedYear.includes(it.watchedDate.slice(0, 4)))) return false;
        if (ratingFilter.length && !ratingFilter.includes(it.rating)) return false;
        if (genres.length    && !(it.genres    && genres.every(q    => it.genres.some(g => g.toLowerCase().includes(q))))) return false;
        if (actors.length    && !(it.cast      && actors.every(q    => it.cast.some(a => a.toLowerCase().includes(q))))) return false;
        if (directors.length && !(it.director  && directors.every(q => it.director.toLowerCase().includes(q)))) return false;
        if (tags.length      && !(it.tags      && tags.every(q      => it.tags.some(t => t.toLowerCase().includes(q))))) return false;
        if (studios.length   && !(it.studio    && studios.every(q   => it.studio.toLowerCase().includes(q)))) return false;
        if (writers.length   && !(it.writer    && writers.every(q   => it.writer.toLowerCase().includes(q)))) return false;
        if (dps.length       && !(it.cinematographer && dps.every(q => it.cinematographer.toLowerCase().includes(q)))) return false;
        if (regions.length   && !(regionName(it.region) && regions.every(q => regionName(it.region).toLowerCase().includes(q)))) return false;
        if (highlights.length && !(it.highlights && highlights.every(q => it.highlights.some(h => h === q || (HIGHLIGHTS[h] && HIGHLIGHTS[h].label.toLowerCase().includes(q)))))) return false;
        if (providers.length && !(it.providers && providers.every(q => it.providers.some(p => p.toLowerCase().includes(q))))) return false;
        if (!q) return true;
        return (
          it.title.toLowerCase().includes(q) ||
          (it.enTitle         && it.enTitle.toLowerCase().includes(q))         ||
          (it.polishTitle     && it.polishTitle.toLowerCase().includes(q))     ||
          (it.director        && it.director.toLowerCase().includes(q))        ||
          (it.studio          && it.studio.toLowerCase().includes(q))          ||
          (it.writer          && it.writer.toLowerCase().includes(q))          ||
          (it.cinematographer && it.cinematographer.toLowerCase().includes(q)) ||
          (it.composer        && it.composer.toLowerCase().includes(q))        ||
          (it.cast && it.cast.some(a => a.toLowerCase().includes(q)))          ||
          (it.tags && it.tags.some(t => t.toLowerCase().includes(q)))          ||
          (it.productionCompanies && it.productionCompanies.some(c => c.toLowerCase().includes(q))) ||
          (it.genres && it.genres.some(g => g.toLowerCase().includes(q)))      ||
          (it.igdbGenres && it.igdbGenres.toLowerCase().includes(q))           ||
          (regionName(it.region) && regionName(it.region).toLowerCase().includes(q))
        );
      }),
    }));
  }, [shelves, search]);

  // Apply chip + stats filters on top.
  const filteredShelves = React.useMemo(() => {
    let base = selectedRatedYears.size === 0
      ? preChipShelves
      : preChipShelves.map(s => ({
          ...s,
          items: s.items.filter(it => it.watchedDate && selectedRatedYears.has(it.watchedDate.slice(0, 4))),
        }));
    if (selectedReleaseBuckets.size) {
      base = base.map(s => ({
        ...s,
        items: s.items.filter(it => selectedReleaseBuckets.has(releaseBucketKey(it.year))),
      }));
    }
    // Wishlist provenance: 'mine' = source !== 'fable'; 'fable' = source === 'fable'.
    if (library === 'wishlist' && provFilter !== 'all') {
      base = base.map(s => ({
        ...s,
        items: s.items.filter(it => provFilter === 'fable' ? it.source === 'fable' : it.source !== 'fable'),
      }));
    }
    const hasStats = selectedRatings.size || selectedDirectors.size || selectedStudios.size || selectedWeeks.size || selectedCountries.size
                   || selectedGenres.size || selectedActors.size || selectedWriters.size || selectedCinematographers.size
                   || selectedAnimDirectors.size || selectedCompanies.size || selectedComposers.size
                   || selectedHighlights.size;
    if (!hasStats) return base.filter(s => s.items.length > 0);
    return base.map(s => ({
      ...s,
      items: s.items.filter(it => {
        if (selectedRatings.size   && !selectedRatings.has(it.rating))    return false;
        if (selectedDirectors.size && !selectedDirectors.has(it.director)) return false;
        if (selectedStudios.size   && !selectedStudios.has(it.studio))     return false;
        if (selectedCountries.size) {
          const eff = it.region === 'su' ? 'ru' : it.region;
          if (!selectedCountries.has(eff)) return false;
        }
        if (selectedWeeks.size) {
          if (!it.watchedDate) return false;
          const w = getWeekOfYear(it.watchedDate);
          const wk = `${it.watchedDate.slice(0,4)}-W${String(w).padStart(2,'0')}`;
          if (!selectedWeeks.has(wk)) return false;
        }
        if (selectedGenres.size) {
          const ig = it.igdbGenres ? it.igdbGenres.split(', ') : [];
          if (![...(it.genres || []), ...ig].some(g => selectedGenres.has(g))) return false;
        }
        if (selectedActors.size         && !(it.cast           && it.cast.some(a => selectedActors.has(a)))) return false;
        if (selectedWriters.size        && !(it.writer         && selectedWriters.has(it.writer))) return false;
        if (selectedCinematographers.size && !(it.cinematographer && selectedCinematographers.has(it.cinematographer))) return false;
        if (selectedAnimDirectors.size  && !(it.animationDirector && selectedAnimDirectors.has(it.animationDirector))) return false;
        if (selectedCompanies.size      && !(it.productionCompanies && it.productionCompanies.some(c => selectedCompanies.has(c)))) return false;
        if (selectedComposers.size      && !(it.composer       && selectedComposers.has(it.composer))) return false;
        if (selectedHighlights.size && !(it.highlights && it.highlights.some(h => selectedHighlights.has(h)))) return false;
        return true;
      }),
    })).filter(s => s.items.length > 0);
  }, [preChipShelves, library, provFilter, selectedRatedYears, selectedReleaseBuckets, selectedRatings, selectedDirectors, selectedStudios, selectedWeeks, selectedCountries,
      selectedGenres, selectedActors, selectedWriters, selectedCinematographers, selectedAnimDirectors, selectedCompanies, selectedComposers, selectedHighlights]);

  const totalSearchResults = React.useMemo(
    () => filteredShelves.reduce((n, s) => n + s.items.length, 0),
    [filteredShelves]
  );

  // All years that appear as watchedDate across the full library, newest first.
  const allRatedYears = React.useMemo(() => {
    const yrs = new Set();
    ITEMS.forEach(it => { if (it.watchedDate) yrs.add(it.watchedDate.slice(0, 4)); });
    return [...yrs].sort((a, b) => b.localeCompare(a));
  }, [ITEMS]);

  // Which of those years have matching items given the current preChip filters.
  const availableRatedYears = React.useMemo(() => {
    const yrs = new Set();
    preChipShelves.forEach(s => s.items.forEach(it => {
      if (it.watchedDate) yrs.add(it.watchedDate.slice(0, 4));
    }));
    return yrs;
  }, [preChipShelves]);

  const toggleRatedYear = (yr) => setSelectedRatedYears(prev => {
    const next = new Set(prev); next.has(yr) ? next.delete(yr) : next.add(yr); return next;
  });

  // Release-year buckets for the Wishlist bottom strip (newest-first).
  const allReleaseBuckets = React.useMemo(() => {
    const keys = new Set();
    ITEMS.forEach(it => { const k = releaseBucketKey(it.year); if (k) keys.add(k); });
    return [...keys].sort((a, b) => releaseBucketStart(b) - releaseBucketStart(a));
  }, [ITEMS]);
  const availableReleaseBuckets = React.useMemo(() => {
    const keys = new Set();
    preChipShelves.forEach(s => s.items.forEach(it => { const k = releaseBucketKey(it.year); if (k) keys.add(k); }));
    return keys;
  }, [preChipShelves]);
  const toggleReleaseBucket = (k) => setSelectedReleaseBuckets(prev => {
    const next = new Set(prev); next.has(k) ? next.delete(k) : next.add(k); return next;
  });
  const toggleRating    = r => setSelectedRatings(prev   => { const n = new Set(prev); n.has(r) ? n.delete(r) : n.add(r); return n; });
  const toggleDirector  = d => setSelectedDirectors(prev => { const n = new Set(prev); n.has(d) ? n.delete(d) : n.add(d); return n; });
  const toggleStudio    = s => setSelectedStudios(prev   => { const n = new Set(prev); n.has(s) ? n.delete(s) : n.add(s); return n; });
  const toggleWeek      = w => setSelectedWeeks(prev     => { const n = new Set(prev); n.has(w) ? n.delete(w) : n.add(w); return n; });
  const toggleCountry   = c => setSelectedCountries(prev => { const n = new Set(prev); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const toggleGenre     = g => setSelectedGenres(prev => { const n = new Set(prev); n.has(g) ? n.delete(g) : n.add(g); return n; });
  const toggleActor     = a => setSelectedActors(prev => { const n = new Set(prev); n.has(a) ? n.delete(a) : n.add(a); return n; });
  const toggleWriter    = w => setSelectedWriters(prev => { const n = new Set(prev); n.has(w) ? n.delete(w) : n.add(w); return n; });
  const toggleCinematographer = c => setSelectedCinematographers(prev => { const n = new Set(prev); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const toggleAnimDirector = a => setSelectedAnimDirectors(prev => { const n = new Set(prev); n.has(a) ? n.delete(a) : n.add(a); return n; });
  const toggleCompany   = c => setSelectedCompanies(prev => { const n = new Set(prev); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const toggleComposer  = c => setSelectedComposers(prev => { const n = new Set(prev); n.has(c) ? n.delete(c) : n.add(c); return n; });
  const toggleHighlight = h => setSelectedHighlights(prev => { const n = new Set(prev); n.has(h) ? n.delete(h) : n.add(h); return n; });
  const clearStatsFilters = () => {
    setSelectedRatings(new Set()); setSelectedDirectors(new Set()); setSelectedStudios(new Set());
    setSelectedWeeks(new Set()); setSelectedCountries(new Set());
    setSelectedGenres(new Set()); setSelectedActors(new Set()); setSelectedWriters(new Set()); setSelectedCinematographers(new Set());
    setSelectedAnimDirectors(new Set()); setSelectedCompanies(new Set()); setSelectedComposers(new Set());
    setSelectedReleaseBuckets(new Set());
    setSelectedHighlights(new Set());
  };
  const handleFilter = (val) => {
    const m = val.match(/^(\w+):(.+)$/i);
    if (m) {
      const type = m[1].toLowerCase(), value = m[2];
      if (type === 'genre')                                { toggleGenre(value); setOpenItem(null); return; }
      if (type === 'actor' || type === 'cast')             { toggleActor(value); setOpenItem(null); return; }
      if (type === 'director' || type === 'dir')           { toggleDirector(value); setOpenItem(null); return; }
      if (type === 'studio')                               { toggleStudio(value); setOpenItem(null); return; }
      if (type === 'writer' || type === 'author')          { toggleWriter(value); setOpenItem(null); return; }
      if (type === 'dp' || type === 'cin')                 { toggleCinematographer(value); setOpenItem(null); return; }
      if (type === 'region' || type === 'country')         { toggleCountry(value); setOpenItem(null); return; }
      if (type === 'highlight')                            { toggleHighlight(value); setOpenItem(null); return; }
      if (type === 'year')                                 { setSearch('y:' + value); setOpenItem(null); return; }
      if (type === 'rating')                               { setSearch('r:' + value); setOpenItem(null); return; }
    }
    setSearch(val); setOpenItem(null);
  };

  // Pool for Pick One — anything in PICKABLE_IDS that exists, or items with notes as fallback.
  const pickPool = React.useMemo(() => {
    const ids = new Set(PICKABLE_IDS);
    const fromIds = ITEMS.filter(it => ids.has(it.id));
    if (fromIds.length > 1) return fromIds;
    return ITEMS.filter(it => it.note);
  }, []);

  const pickOne = () => {
    if (!pickPool.length) return;
    let pick = pickPool[Math.floor(Math.random() * pickPool.length)];
    if (pick.id === justPickedId && pickPool.length > 1) {
      pick = pickPool[(pickPool.indexOf(pick) + 1) % pickPool.length];
    }
    setJustPickedId(pick.id);
    setPickedSet(prev => {
      const next = new Set(prev);
      next.add(pick.id);
      return next;
    });
    // Also nudge the page vertically to the right shelf
    setTimeout(() => {
      const shelf = document.querySelector(`[data-item-id="${pick.id}"]`)?.closest('.shelf');
      if (shelf) {
        const r = shelf.getBoundingClientRect();
        const top = window.scrollY + r.top - 120;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    }, 80);
  };

  const setModeAndAnimate = (m) => {
    if (m === 'mix') {
      setMixSeed(s => s + 1);
      setSpinning(true);
      setTimeout(() => setSpinning(false), 420);
    }
    setMode(m);
  };

  // Flick between the seen Library and the unseen Wishlist. The wishlist has no
  // curated cover art and no "curated" rank, so default it to Spines + Priority;
  // restore the Library's curated Covers view on the way back.
  // Shared filters (tags, genres, people, countries, search) SURVIVE the switch;
  // only side-specific ones are dropped: personal rating / watched-date filters
  // (wishlist items are unseen, so they'd blank the list) and each view's own
  // bottom-strip chips (rated-years ↔ release-buckets).
  const switchLibrary = (lib) => {
    if (lib === library) return;
    setLibrary(lib);
    const sharedFilter = !!(search.trim() || selectedDirectors.size || selectedStudios.size ||
      selectedCountries.size || selectedGenres.size || selectedActors.size ||
      selectedWriters.size || selectedCinematographers.size || selectedAnimDirectors.size ||
      selectedCompanies.size || selectedComposers.size || selectedHighlights.size);
    if (lib === 'wishlist') {
      setSelectedRatings(new Set()); setSelectedWeeks(new Set()); setSelectedRatedYears(new Set());
      setMode('spines'); setSort('pred');
    } else {
      setSelectedReleaseBuckets(new Set());
      setProvFilter('all');   // provenance is a wishlist-only concept
      setMode(sharedFilter ? 'spines' : 'covers'); setSort('curated');
    }
  };

  // When a search/chip filter becomes active, collapse to Spines so the layout can't
  // hide matches (sort changes don't count). Fires only on the off→on edge, so a
  // manual mode switch while a filter is active is left alone.
  const anyFilter = !!(search.trim() || selectedRatings.size || selectedDirectors.size ||
    selectedStudios.size || selectedWeeks.size || selectedCountries.size || selectedGenres.size ||
    selectedActors.size || selectedWriters.size || selectedCinematographers.size ||
    selectedAnimDirectors.size || selectedCompanies.size || selectedComposers.size ||
    selectedHighlights.size || selectedRatedYears.size || selectedReleaseBuckets.size);
  const prevFilterRef = React.useRef(false);
  React.useEffect(() => {
    if (anyFilter && !prevFilterRef.current && mode === 'covers') setMode('spines');
    prevFilterRef.current = anyFilter;
  }, [anyFilter, mode]);

  return (
    <div className="page">
      <header className="site-head">
        <div>
          <h1>Culture<span className="dot">.</span></h1>
          <div className="meta">
            {library === 'wishlist' && <>{'What I want to watch, play & read next'}<span className="sep"/></>}
            <b>{ITEMS.length}</b>&nbsp;entries
            <span className="sep"/>
            <b>{new Set(ITEMS.map(i => i.medium)).size}</b>&nbsp;shelves
            <span className="sep"/>
            {library === 'wishlist' ? 'most-wanted in the middle, outward by priority' : 'best in the middle, outward by rank'}
          </div>
        </div>
        <div className="right">
          <div className="tagline">
            {/*Things I watched, read and played.*/}
          </div>
          <div className="btn-row">
            <div className="br-group br-view">
            <div className="mode-toggle">
              {/* Mode keys stay 'covers'/'spines' internally; only the labels changed
                  (Covers→Showcase, Spines→Library, 2026-12-13). Mix is phased out for
                  now — the mix machinery (mixSeed, showCoversFor, spinning) is dormant,
                  not removed, so it can come back as a button without a rebuild. */}
              <button data-active={mode === 'covers'} onClick={() => setModeAndAnimate('covers')}>Showcase</button>
              <button data-active={mode === 'spines'} onClick={() => setModeAndAnimate('spines')}>Library</button>
            </div>
            <select className="sort-select" value={sort} onChange={(e) => setSort(e.target.value)} title="Sort titles">
              {library === 'wishlist' && <option value="pred">For you (predicted)</option>}
              {library === 'wishlist' && <option value="priority">Priority</option>}
              <option value="curated">Curated</option>
              <option value="az">A–Z</option>
              <option value="year">Release date</option>
              <option value="rated">Date rated</option>
              <option value="director">Director / Creator</option>
              <option value="studio">Studio / Network</option>
              <option value="country">Country</option>
              <option value="rating">Rating</option>
              <option value="duration">Duration</option>
            </select>
            </div>
            <div className="br-group br-actions">
            <button
              className="sort-dir-btn"
              disabled={sort === 'curated'}
              onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')}
              aria-label={(SORT_DIR_LABEL[sort] || ['Descending', 'Ascending'])[sortDir === 'desc' ? 0 : 1]}
              title={`${(SORT_DIR_LABEL[sort] || ['Descending', 'Ascending'])[sortDir === 'desc' ? 0 : 1]} — click to reverse`}
            >
              {sortDir === 'desc' ? '←' : '→'}
            </button>
            <button className="btn-stats" onClick={() => setStatsOpen(true)}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <rect x="1" y="8" width="3" height="8" rx="0.5" fill="currentColor"/>
                <rect x="6.5" y="5" width="3" height="11" rx="0.5" fill="currentColor"/>
                <rect x="12" y="2" width="3" height="14" rx="0.5" fill="currentColor"/>
              </svg>
              <span className="btn-txt">Stats</span>
            </button>
            <button className="btn-pick" onClick={pickOne}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <rect x="1" y="1" width="9" height="9" rx="1.5" stroke="currentColor"/>
                <rect x="6" y="6" width="9" height="9" rx="1.5" stroke="currentColor"/>
                <circle cx="3.5" cy="3.5" r="1" fill="currentColor"/>
                <circle cx="8.5" cy="8.5" r="1" fill="currentColor"/>
                <circle cx="12.5" cy="12.5" r="1" fill="currentColor"/>
              </svg>
              <span className="btn-txt">Pick one</span>
            </button>
            <button
              className="search-hint-btn"
              data-active={showSearchHint}
              onClick={() => setShowSearchHint(h => !h)}
              title="Search syntax"
            >?</button>
            </div>
          </div>
          <div className="search-row">
            <div className="library-toggle">
              {/* Collection toggle says Seen/Wishlist (2026-12-13) so the Library VIEW-mode
                  button above keeps the word; internal key stays 'library'. */}
              <button data-active={library === 'library'}  onClick={() => switchLibrary('library')}>Seen</button>
              <button data-active={library === 'wishlist'} onClick={() => switchLibrary('wishlist')}>Wishlist</button>
            </div>
            {/* the word drops below 768px and the star carries it alone, the same .btn-txt idiom
                .btn-stats and .btn-pick already use — it was taking ~60px off the search field on a
                phone, which is the width that made the row unusable (Fuad 2026-09-13) */}
            <button className="btn-tonight" onClick={goTonight} title="Tonight's Pick — deal three from your wishlist">
              ✦<span className="btn-txt"> Tonight</span>
            </button>
            <button className="btn-screens" onClick={goScreens} title="On Screens — what's in Tokyo cinemas for you">
              ◉<span className="btn-txt"> Screens</span>
            </button>
            <div className="search-wrap">
              <svg className="search-icon" width="12" height="12" viewBox="0 0 16 16" fill="none">
                <circle cx="6.5" cy="6.5" r="4.5" stroke="currentColor" strokeWidth="1.4"/>
                <path d="M10 10l3.5 3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
              <input
                className="search-input"
                type="text"
                placeholder="Search title, director, studio…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && (
                <button className="search-clear" onClick={() => setSearch('')} title="Clear search">×</button>
              )}
            </div>
            {showSearchHint && (
              <div className="search-hint-popover">
                <div className="search-hint-row"><code>:alien</code> or <code>title:alien</code><span>— match the title only</span></div>
                <div className="search-hint-row"><code>genre:Thriller</code><span>— match by genre</span></div>
                <div className="search-hint-row"><code>actor:Name</code><span>— match by cast</span></div>
                <div className="search-hint-row"><code>director:Name</code> <code>writer:Name</code> <code>dp:Name</code><span>— crew</span></div>
                <div className="search-hint-row"><code>tag:Name</code> <code>studio:Name</code> <code>region:Poland</code><span>— other fields</span></div>
                <div className="search-hint-row"><code>highlight:Brutal</code> or <code>badge:gem</code><span>— standout badges</span></div>
                <div className="search-hint-row"><code>on:Netflix</code><span>— where to watch (wishlist)</span></div>
                <div className="search-hint-row"><code>@2023</code> or <code>y:2023</code><span>— filter by release year</span></div>
                <div className="search-hint-row"><code>in:2023</code><span>— filter by year rated</span></div>
                <div className="search-hint-row"><code>r:10</code> <code>r:8+</code> <code>r:7-9</code><span>— filter by rating</span></div>
                <div className="search-hint-row"><span>plain text — title, director, studio, genre wildcard</span></div>
                <div className="search-hint-row"><span style={{color:'var(--ink-faint)'}}>tokens stack: <code>genre:Horror dp:Deakins r:8+</code></span></div>
              </div>
            )}
          </div>
        </div>
      </header>

{/*      <div className="intro">
        Hover any item to fan a cover open and read its note. Click to open the full entry,
        drag the row sideways to browse the rest. Each shelf is curated <b>best-in-the-middle</b>
        — most-loved at the centre, descending outwards. The <b>Pick one for me</b> button taps
        a hand-picked pool; flipped items keep a small red mark.
      </div>*/}

      {search.trim() && (
        <div className="search-results-msg">
          <b>{totalSearchResults}</b> result{totalSearchResults !== 1 ? 's' : ''} for &ldquo;{search.trim()}&rdquo;
          <button onClick={() => setSearch('')}>clear</button>
        </div>
      )}

      {(selectedRatings.size > 0 || selectedDirectors.size > 0 || selectedStudios.size > 0 || selectedWeeks.size > 0 || selectedCountries.size > 0
        || selectedGenres.size > 0 || selectedActors.size > 0 || selectedWriters.size > 0 || selectedCinematographers.size > 0
        || selectedAnimDirectors.size > 0 || selectedCompanies.size > 0 || selectedComposers.size > 0
        || selectedHighlights.size > 0) && (
        <div className="active-filters">
          {[...selectedRatings].sort().map(r => (
            <span key={r} className="filter-pill">★{r}<button onClick={() => toggleRating(r)}>×</button></span>
          ))}
          {[...selectedHighlights].map(h => (
            <span key={h} className="filter-pill">{HIGHLIGHTS[h] ? `${HIGHLIGHTS[h].emoji} ${HIGHLIGHTS[h].label}` : h}<button onClick={() => toggleHighlight(h)}>×</button></span>
          ))}
          {[...selectedDirectors].map(d => (
            <span key={d} className="filter-pill">{d}<button onClick={() => toggleDirector(d)}>×</button></span>
          ))}
          {[...selectedActors].map(a => (
            <span key={a} className="filter-pill">{a}<button onClick={() => toggleActor(a)}>×</button></span>
          ))}
          {[...selectedWriters].map(w => (
            <span key={w} className="filter-pill">{w}<button onClick={() => toggleWriter(w)}>×</button></span>
          ))}
          {[...selectedCinematographers].map(c => (
            <span key={c} className="filter-pill">{c}<button onClick={() => toggleCinematographer(c)}>×</button></span>
          ))}
          {[...selectedAnimDirectors].map(a => (
            <span key={a} className="filter-pill">{a}<button onClick={() => toggleAnimDirector(a)}>×</button></span>
          ))}
          {[...selectedCompanies].map(c => (
            <span key={c} className="filter-pill">{c}<button onClick={() => toggleCompany(c)}>×</button></span>
          ))}
          {[...selectedComposers].map(c => (
            <span key={c} className="filter-pill">{c}<button onClick={() => toggleComposer(c)}>×</button></span>
          ))}
          {[...selectedStudios].map(s => (
            <span key={s} className="filter-pill">{s}<button onClick={() => toggleStudio(s)}>×</button></span>
          ))}
          {[...selectedGenres].map(g => (
            <span key={g} className="filter-pill">{g}<button onClick={() => toggleGenre(g)}>×</button></span>
          ))}
          {[...selectedCountries].map(c => (
            <span key={c} className="filter-pill">{REGION_NAMES[c] || c}<button onClick={() => toggleCountry(c)}>×</button></span>
          ))}
          {[...selectedWeeks].sort().map(w => (
            <span key={w} className="filter-pill">{w}<button onClick={() => toggleWeek(w)}>×</button></span>
          ))}
          <button className="filter-pill-clear" onClick={clearStatsFilters}>clear all</button>
        </div>
      )}

      {filteredShelves.map((s, i) => (
        <ShelfRow
          key={s.medium}
          medium={s.medium}
          items={s.items}
          idx={i}
          mode={mode}
          sort={sort}
          sortDir={sortDir}
          mixSeed={mixSeed}
          onOpenItem={setOpenItem}
          justPickedId={justPickedId}
          pickedSet={pickedSet}
          spineValue={spineValue}
          onFilter={handleFilter}
        />
      ))}

      {search.trim() && filteredShelves.length === 0 && (
        <div className="search-results-msg" style={{ marginTop: 48 }}>
          No results for &ldquo;{search.trim()}&rdquo;.
          <button onClick={() => setSearch('')}>clear</button>
        </div>
      )}

      {library === 'wishlist' && (
        <div className="yr-chips-section prov-section">
          <div className="yr-chips-label">Source</div>
          <div className="prov-toggle">
            <button data-active={provFilter === 'all'}   onClick={() => setProvFilter('all')}>All</button>
            <button data-active={provFilter === 'mine'}  onClick={() => setProvFilter('mine')}>My list</button>
            <button data-active={provFilter === 'fable'} onClick={() => setProvFilter('fable')} title="Fable picks — recommended by Claude">✦ Fable picks</button>
          </div>
        </div>
      )}

      {library === 'wishlist' ? (
        <div className="yr-chips-section">
          <div className="yr-chips-label">Released</div>
          <div className="yr-chips-scroll">
            {allReleaseBuckets.map(k => {
              const sel  = selectedReleaseBuckets.has(k);
              const avail = availableReleaseBuckets.has(k);
              return (
                <button
                  key={k}
                  className={`yr-chip${sel ? ' selected' : !avail ? ' unavailable' : ''}`}
                  onClick={() => toggleReleaseBucket(k)}
                >
                  {releaseBucketLabel(k)}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="yr-chips-section">
          <div className="yr-chips-label">Rated in</div>
          <div className="yr-chips-scroll">
            {allRatedYears.map(yr => {
              const sel  = selectedRatedYears.has(yr);
              const avail = availableRatedYears.has(yr);
              return (
                <button
                  key={yr}
                  className={`yr-chip${sel ? ' selected' : !avail ? ' unavailable' : ''}`}
                  onClick={() => toggleRatedYear(yr)}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <footer className="site-foot">
        <div>fuad.design &nbsp;/&nbsp; Culture &nbsp;/&nbsp; 2026</div>
        <nav className="site-switch">part of <a href="/">fuad.au</a> · <a href="/rotation/">Rotation</a> · <a href="/culture/">Culture</a> · <a href="/canvas/">Canvas</a></nav>
        <div className="links">
          <a href="https://www.filmweb.pl/user/FuadSoudah" target="_blank" rel="noopener noreferrer">Filmweb</a>
          <a href="https://www.goodreads.com/user/show/88387351-fuad-soudah" target="_blank" rel="noopener noreferrer">Goodreads</a>
          <a href="https://www.last.fm/user/Fuadex" target="_blank" rel="noopener noreferrer">Last.fm</a>
        </div>
      </footer>

      {/* deep-link miss: ?open=<id> that no pool could resolve. No notice component exists in this
          app, so this is a small paper-card strip in the Reader/palette idiom, styled inline
          (culture.css is not ours to touch) and dismissible. Sits under the palette (1000). */}
      {openMissed && (
        <div role="status" style={{
          position: 'fixed', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 900,
          display: 'flex', alignItems: 'center', gap: 12, maxWidth: 'min(92vw, 460px)',
          padding: '9px 8px 9px 13px', background: 'var(--paper)', color: 'var(--paper-ink)',
          border: '1px solid var(--paper-rule)', borderRadius: 3,
          fontFamily: 'var(--mono)', fontSize: 11, lineHeight: 1.5,
          boxShadow: '0 10px 30px rgba(0,0,0,.38)',
        }}>
          <span>That entry isn’t in this copy of the library yet — reload, then follow the link again.</span>
          <button onClick={() => setOpenMissed(false)} title="Dismiss" aria-label="Dismiss"
            style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit',
                     cursor: 'pointer', opacity: .55, padding: '0 5px' }}>✕</button>
        </div>
      )}

      {openItem && (
        <Reader item={openResolved} onClose={() => setOpenItem(null)} onJump={(it) => setOpenItem(it)}
          allItems={ITEMS}
          otherItems={library === 'wishlist' ? seenItems : wishlistItems}
          library={library}
          onFilter={handleFilter} />
      )}

      {statsOpen && (
        <StatsModal
          allItems={ITEMS}
          library={library}
          seenItemsForTaste={seenItems}
          onClose={() => setStatsOpen(false)}
          onOpenItem={(it) => { setStatsOpen(false); setOpenItem(it); }}
          selectedRatings={selectedRatings}             onToggleRating={toggleRating}
          selectedDirectors={selectedDirectors}         onToggleDirector={toggleDirector}
          selectedStudios={selectedStudios}             onToggleStudio={toggleStudio}
          selectedWeeks={selectedWeeks}                 onToggleWeek={toggleWeek}
          selectedCountries={selectedCountries}         onToggleCountry={toggleCountry}
          selectedActors={selectedActors}               onToggleActor={toggleActor}
          selectedWriters={selectedWriters}             onToggleWriter={toggleWriter}
          selectedCinematographers={selectedCinematographers} onToggleCinematographer={toggleCinematographer}
          selectedAnimDirectors={selectedAnimDirectors} onToggleAnimDirector={toggleAnimDirector}
          selectedCompanies={selectedCompanies}         onToggleCompany={toggleCompany}
          selectedComposers={selectedComposers}         onToggleComposer={toggleComposer}
          selectedHighlights={selectedHighlights}       onToggleHighlight={toggleHighlight}
        />
      )}

      <TonightOverlay
        open={route === 'tonight'}
        items={wishlistItems}
        seenItems={seenItems}
        onOpenItem={(it) => { setOpenItem(it); exitTonight(); }}
        onClose={exitTonight}
      />

      <ScreensOverlay open={route === 'screens'} onClose={exitScreens} />
    </div>
  );
}
