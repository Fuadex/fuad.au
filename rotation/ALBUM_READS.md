> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Album "What's it about?" reads — methodology

Album-level reads live in `portraits.js` (`ROTATION_PORTRAITS`, album keys =
`artistSlug~albumSlug` via `lib-slug.js` — non-Latin names hash, e.g. Midori's debut is
`a-2yw9ix~a-1ue2pqe`). They REPLACED the portrait-pilot album liners (2026-07-25). Entry
shape: `{ gist, liner, arc?, by }` — `gist` is the collapsed headline (description + the
owner's listening SHAPE), `liner` is the album read, `arc` is an optional one-sentence
Fable coda rendered as an *italic* line by `PortraitCard` (rotation-views2.jsx), `by` is
`"Opus"` or `"Opus · Fable"` when a coda rides. Artist `portrait` entries are a separate,
older pilot — untouched by this pipeline.

**Model pin, METHODOLOGY v3.0 (2026-09-24).** Every Opus step in this pipeline runs on Opus 5.5.
The version moved from v2.9.5 to v3.0 for this change alone. Entries written from now on carry
`mv: "3.0"`, and track reads carry `fvr: "3.0"`. Dispatch it as
the `reads-opus` agent type, which is pinned to `claude-opus-5-5`, and do not pass a per-call
model, since that would override the pin. After each batch, run
`rotation/tools/check-subagent-models.py` before applying anything: the `opus` alias alone has
drifted between versions without warning.

**Version drift note (2026-11-05; stamp updated 2026-11-26):** entries in portraits.js carry
stamps up to `mv: "3.7"` (v3.1 Ling Tosite Sigure holds-release era, v3.2, v3.3 Rob Zombie,
v3.4 Lantlôs, then the reads-methodology stamps ride along: 3.6 trash-boat/DT era, 3.7 Frost\*),
but this document's history stops at v3.0 — the later deltas live in the session workshops
(`.sptmp/album-batch/FABLE_READS_RECIPE.local.md` is the operative methodology). The v3.0
model pin stands unchanged. Cascade entries stamp the READS methodology version current at
their campaign.

**The 3.8c stamp (2026-12-24).** `fvr`/`mv` `"3.8c"` = the 3.8b method unchanged, orchestrated and
QC'd by Opus 5.6 instead of Fable; drafters are still Opus 5. First used for Rezz, Danger, Junkie XL,
beats:metaphysical, N3b and Andromida. Credits follow the work: reads show "via Opus · Opus 5.6",
portrait entries carry `by: "Opus·Opus 5.6"` (with a liner or portrait) or `by: "Opus 5.6"`. Work orchestrated by
Fable stays 3.8b. The suffix `3.8b-o56` is something else: the three pilot texts of 2026-12-23 that
Opus 5.6 itself drafted.

**v3.9 (2026-12-24).** Every review print, for song reads and for album and artist entries, now carries
a "What I changed in the drafts" table: text, first draft, now, why, one row per change to a drafter's
text, with the changed words in bold. Sentence splits and punctuation are counted instead of listed.
Models, briefs and gates are unchanged. Stamps from the next campaign on: `"3.9c"` when Opus 5.6
orchestrates, `"3.9"` when Fable does. Entries stamped 3.8c stay 3.8c.

**v3.9.1 (2026-12-25), artist texts only.** Two changes, both guarding the artist-level rule that briefs
stay clean (below): (1) every artist text is launched with one fixed prompt, kept in a single file in the
workshop, only the names filled in; (2) a fault in a draft is fixed when the draft is checked, never by
adding a line to the brief, the facts block or the prompt. Any new line there needs Fuad's word. Reason:
all 25 artist briefs from Tokio Hotel to Unlike Pluto had collected steering lines, one after each
mistake, and the texts lost their thread. Song reads, album texts, models and gates are unchanged.
Stamps from the next campaign on: `"3.9.1c"` when Opus 5.6 orchestrates, `"3.9.1"` when Fable does.

**v4.0 (2026-12-25), themes, tells and the last read-through.** (1) Themes and tells both run on Opus 5.6;
their specs and prompts are unchanged. (2) The orchestrator's repeat scan and last read-through stay, and one
Fable 5.0 agent per band now does the same job on its own, from the finished texts, the song reads and the
facts reports only. It lists findings and changes nothing; the orchestrator finishes its own read first, then
fixes or leaves each finding with a reason. Its launch prompt is fixed, like the artist one. Stamps from the
next campaign on: `"4.0"`, without a letter; Opus 5.6 orchestrates.

**v4.1 (2027-01-01), the plain-word reader.** Beside the last reader, a second Fable 5.0 agent per band reads
every live song text with its lyric sheet and answers one question: would a reader of the text alone know in
plain words what the song is about? It reports only texts that talk around a hard subject and changes nothing.
The orchestrator checks each finding against the sheet and the facts; proposed fixes are shown in the album and
artist print and need Fuad's approval. Its prompt is fixed. Stamps from the next campaign on: `"4.1"`.

## The design (settled over four test rounds)

**One Opus subagent read per album, synthesized from the album's existing track reads,
plus a Fable QC pass that may add a single reframing coda.** Two rejected alternatives,
kept here as warnings:

- *Commit-and-compress track rewrites* — rejected; the incumbent track reads stand.
- *Order-narrated album reads* — order-emphasized briefs produced itinerary prose
  ("opens… descends… closes") that displaced substance. **General law: whatever a brief
  emphasizes becomes the subject of the prose. State corrections as boundary conditions,
  never as themes.** The tracklist order goes IN the dossier so the writer can check
  itself; the brief forbids narrating it. Where the order genuinely changes the reading,
  that goes into the Fable coda — one italic sentence, a labeled lens, never a rewrite.

## Coverage rule (hard prerequisite)

**An album read requires every LYRIC track of the standard tracklist covered
haiku → sonnet → opus.** Audit first; classify gaps:

| Class | Rule |
|---|---|
| Variants (live / demo / mix / typo / mojibake scrobbles) | FOLD into the canonical track's reads; never counted as gaps |
| Deluxe-edition extras | Out of scope — coverage is measured against the standard tracklist |
| Instrumentals / interludes / cues | EXEMPT (reads require lyrics — see PIPELINE.md floor rules) |
| No lyrics findable anywhere | Flagged lyric-less residue; the album read simply doesn't mention them |
| Instrumental WITH a lyric source | ⚠ Verify the source — LRCLIB community entries can be MISATTRIBUTED (the-four-of-us-are-dying carried someone else's lyrics; all three tiers then faithfully described the wrong song and had to be purged). If a track is known-instrumental, distrust any lyric that appears for it |
| Real gaps | FILL before writing the album read |

**Knowledge-descriptor class (approved 2026-09-03, first used on the Reznor/Ross score
catalog, second on God Is an Astronaut):** for albums that are effectively ALL instrumental
(score/post-rock catalogs where the coverage rule is satisfied by exemption but no reads
exist to build a liner from), a **gist-only descriptor written from verified knowledge +
library play data** may ship (`by:"Fable"`): what the record is (film/era/frame, one
verified anchor fact) + the bucket's play leaders, leaders checked against the library
before writing. No liner, no arc — those stay read-based. An album whose few vocal tracks
ARE all read (e.g. Origins) still gets the full read-based entry. The artist entry for such
catalogs is built from whatever vocal surface exists, with the instrumental mass as frame.
Two standing cascade checks ride with this class: every DV-killed claim gets RE-CHECKED in
liner/artist drafts (kill findings re-import from model priors), and echo-scan gram corpora
must include PRE-FABLED store reads, not just the batch's out-files.

Gap fills are authored by the tier's **namesake model** (Haiku/Sonnet/Opus subagents),
each tier written INDEPENDENTLY (no sight of other tiers), sonnet under the original
register rules, opus under the non-quoting rules + the mechanical bigram gate (≤1 shared
content-word pair with the lyric). **The gate polices OPUS ONLY** (Fuad 2026-07-26):
sonnet and haiku are deliberately left on their original rules — do not rewrite a sonnet
for lyric echo; that is its register. Lyrics come from the local sets first, then LRCLIB by
REAL artist/track names (works for Japanese; note LRCLIB sometimes serves English
*translations* — the gate applies to whatever text grounded the read).

**Song-read budgets (Fuad 2026-07-27):**
- Length is a difficulty-scaled budget, not a fixed cap: **1–3 sentences for most songs,
  up to 5 where the song's structure earns it** (multi-part builds, POV shifts, dense
  allusion). Length must buy new content, never rephrasing.
- Opus's one-borrowed-image rule keeps its default, with an **image-system escape hatch**:
  when a song's meaning lives in the relation BETWEEN image families, the read may map
  the system — name its two-three image families in its own words. The bigram gate stays
  the hard constraint either way.
- **Resists-reading songs** (form-is-the-difficulty: cut-up, dada, deliberate semantic
  void) are NOT a register and get no special brief — Fable fishes them out at QC. The
  interesting artifact is the pair: the opus read stands, and Fable appends a counter
  (stored as the track's `fable` tier) saying the meaning-hunt is the trap — the Tool
  boobytrap note is the model. Rare by design; confabulated meaning is the one failure
  the pyramid cannot tolerate.

## The write

Dossier per album: tracks deduped by normalized title (keep highest-play variant), sorted
by true tracklist order — `ROTATION_MEDIA.tracks[5]` is trackNo (Spotify-sourced, sparse;
schema comment in build-data.js). Compilation caveat: trackNo may reference the tracks'
SOURCE albums, not the compilation — verify before any order-based claim.

Brief (Opus subagent): 2–4 sentences, 60–110 words, glanceable; the throughline or the
two-three threads the track reads keep circling; name 2–3 anchor tracks; ground every
claim in the supplied reads (own knowledge frames, never contradicts); no lyric quoting,
no quotation marks, no track-by-track inventory, no sequence narration. Special cases:
- **Collaborative releases** (Fuad 2026-07-27): a two-artist record is read as a MEETING
  of voices, never a solo statement (Haru Nemuri × Frost Children's Soul Kiss is the
  model). The library may credit it to one artist; the read must not.
- **Grab-bags** (compilations): say what KIND of grab-bag — what the tracks taken
  together reveal — rather than forcing false unity (Soundgarden A-Sides is the model).
- **Instrumental-majority records**: lead with the architecture honestly; treat the few
  vocal tracks as recurring flickers, not a thesis (deadmau5 ATGH is the model).
- **Covers albums**: the meaning lives in the SELECTION and the recasting, not
  authorship — never attribute the songwriting to the performer (APC eMOTIVe is the
  model: the curation does the accusing).
- **Single releases** (Fuad 2026-07-26): a played single can carry a full release read —
  coverage is trivially complete — but the read must work at RELEASE scale (what the
  single is as a statement, 40-80 words) and never re-summarize the track read or claim
  a wider catalog (Showing Teeth's Labyrinth is the model). Sub-threshold singles get
  gist-only entries. Artist reads over singles-only catalogs run SHORT (50-100 words)
  and say the scale plainly — a beginning is not an arc; the health script will flag
  the under-length, which is correct behaviour, not a fault.
- **Live releases** (Fuad 2026-07-25): no read — they get a GIST-ONLY entry describing
  what the release is (NIN Beside You In Time is the model); their songs keep their reads
  on the studio records.
- **Unplayed tracks** (Fuad 2026-07-25): albums may contain songs never scrobbled here
  (unplayed, or lost to last.fm limits). PERMITTED — the read is written from the played
  tracks' reads — but FLAGGED: holes in the trackNo sequence reveal them; note the gap
  lightly in the gist (PRO8L3M s/t is the model: "three album cuts never scrobbled
  here"). The read itself must not claim totality it doesn't have. Rollout intent is
  decent coverage of the MOST-played albums, not completeness of every album played.

## The emergence question (tested 2026-08-10 — NOT adopted; under consideration)

A diagnosed weakness of the settled brief, found on Fear of a Blank Planet: asking for
"the throughline the track reads keep circling" yields the INTERSECTION of the reads,
and the common denominator of six sharp readings is a blunt one. The resulting liner was
accurate but semi-clinical — every clause a compressed citation of a track read's
conclusion ("X sets, Y builds, Z rehearses": role-assignment, which is inventory wearing
a thesis). Three structural causes: the writer never touches primary material (reads of
reads); the anchor-track requirement plus the grounding rule pushes citation; and no
album-level image budget exists, so liners are categorically imageless.

A one-change redraft swapped the question: not the shared throughline, but what the reads
TOGETHER reveal that no single read states — the claim only visible at album scale — with
the Midori debut liner as register model (its opening claim is a relation BETWEEN songs;
its anchors re-discover with concrete objects; its close is an album-level finding).
Result: a clearly stronger liner ("every door it opens onto relief turns out to be the
same door as erasure"; "even the two moments of tenderness are traps" — a genuinely
emergent find), at the cost of one surviving essay-tic clause. Both versions ship on the
FoaBP portrait — v1 as `liner`, v2 as `liner2` (the flickable face) — so the pair is
inspectable in place.

Status: Fuad is considering whether the emergence question replaces the intersection
question for future albums. Until he rules, the settled brief stands. The Midori debut
observation worth keeping either way: language distance (Japanese titles, hashed keys)
FORCED re-rendering there — emergence appeared without being asked for, which suggests
the question, not the writer, is the lever.

## Fable QC

1. Every track NAMED in the read must exist in its dossier (an agent once cited an
   uncovered track from memory — correctly, but ungoverned).
2. Spot-check factual frames (dates, personnel, album lore) like any read QC.
3. **Coda judgment**: read the ordered dossier; does the sequence CHANGE the reading
   (wrong timescale, wrong ending, wrong hierarchy of threads)? If yes — one italic
   sentence appended as `arc`, written in the read's register. If the record's subject
   IS its arc (concept albums — The Downward Spiral), the read absorbs it and no coda.
   Running rate so far: ~60% of albums earn one. **⚠ Instrumental closers count**
   (Fuad 2026-07-26): exempt tracks vanish from the read dossier but still shape the
   record's ending — the coda judgment must look at instrumental positions too
   (Hesitation Marks' softened plea is followed by the bleak wordless Black Noise;
   the coda carries that, the read couldn't).
4. **Gists are STATS-FREE** (Fuad 2026-07-26): never bake a raw play count into gist
   prose — every page that renders a PortraitCard already shows live plays in its header,
   and baked numbers rot as the library keeps scrobbling. The gist keeps listening-SHAPE
   judgments only: relative claims ("far ahead of everything else", "the deepest-played of
   their early records"), spans/discovery years, and unplayed-cut flags. Writing the gist
   stays a Fable QC step after the Opus read. (87 legacy gists migrated 2026-07-26.)
   **Gists CARRY THE CORE THEME (Fuad 2026-08-26): the clause right after the year/frame
   names the record's running theme — the hook** ("the industrial concept album that traces
   one man's self-destruction from rage to the bare, broken hush of Hurt"; "Peter Steele's
   gallows humor turned on his own failing body"; the Midori LPs are the same register).
   Shape: year-and-frame → theme clause → listening shape. Many albums won't support a
   single running theme — then the descriptive clause does its normal work; never force
   false unity. **The gist must not reuse the liner's wording (Fuad 2026-08-26): both
   render on one card, so the theme clause is said in FRESH language or compressed
   further — and the reword must be a STRONGER hook than the liner's phrasing, never a
   paler synonym of it; if the theme can't be said harder, compress instead. The
   first four MH gists shipped echoing their liners and were reworded same day.** ⚠ The theme hook is a GIST feature: the 2026-08-26 misfire that re-opened
   two approved LINERS with it was reverted same hour — liners keep their own settled brief.
   **ANCHOR-FACT OPENER RULE (Fuad 2026-08-27, calibrated same day — narrower than the
   first cut): the offense is the LINER'S OPENING re-stating the gist's anchor fact — the
   card reads "Lombardo-reunion record… / The comeback with Lombardo…" top to top. It is
   NOT a blanket ban: a fact the gist names may recur DEEPER in the liner where it does
   new work (Mengele in RiB's gist bookend AND mid-liner argument both stand; SoH's
   "slowed down on purpose" liner opener stands because cutting it changed the meaning —
   Fuad restored all three over-corrections). So the check is positional: diff the gist
   against the liner's FIRST sentence; a shared frame there needs a fresh opener (CI's
   "Nothing supernatural stalks the comeback record" is the model) or, where the liner
   truly owns the fact, a gist that gestures without naming. Deeper recurrences pass
   unless they are verbatim phrase echoes (the older rule still covers those).
   Fuad's operating summary (2026-08-27): the GIST always stays punchy, the LINER opens
   the description up — and when there is genuinely no other way than telling the same
   thing, let it stand rather than distort the liner.**
5. Owner approves each batch inline before apply.

## Rendering

`PortraitCard` linkifies mentioned track titles inside album reads (gist, liner, arc):
case-sensitive exact-title matches with non-letter boundaries, longest-first, so
common-word titles (Only, Wish, Stone) only hit their capitalized mentions. Links are
invisible at rest; hover = dotted underline + accent (`.pv-tracklink`); click routes to
the track page. The `arc` coda renders italic. Album pages already gate on media-index,
which supplies the title list.

Artist portraits linkify too (2026-07-26): the artist's ALBUM titles route to album
pages, and their track titles route to track pages where no album shares the name —
albums win title ties, because artist reads anchor albums (a "Toxicity" mention links
the record, not the title track). Applies to gist, portrait and `note`. If media-index
isn't resident on an artist page the read simply renders unlinked.

## Artist level (approved 2026-07-26)

One level up again: ARTIST reads synthesize from the artist's ALBUM reads (release-ordered
dossier with plays/years and any arc codas). Qualifying rule: an artist qualifies when
every major album (by play threshold) carries a read. Brief: 3–5 sentences, 90–150 words;
the obsession OR the two-three threads the records keep returning to and how they MOVE
across the discography — era-drift is the subject at this level, but never
chronology-walked; 2–3 anchor ALBUMS; album-read grounding, career knowledge
frames-never-contradicts. **Briefs stay CLEAN** (Fuad 2026-07-26): factual context only
(formation, disbandment, era facts) — never thematic pointers ("the X structure is in
the reads") and never a demand for ONE thesis; both were tried and both steered the
prose (the emphasis-becomes-subject law, third confirmation). Stored as the artist
entry's `portrait` (substituting the old pilot portraits); the gist keeps the stats/sound
duty; there is no artist arc coda (the discography arc IS the read).

**Dossier completeness** (Fuad 2026-07-26): the artist dossier includes EVERY significant
record — full read where coverage allows, a gist-only DESCRIPTOR where not (soundtracks,
live documents, wordless works, sub-threshold records get their one-line gist first).
An artist read can only echo what its dossier contains (Massive Attack's film score was
invisible until its descriptor entered). **Emphasis may follow the listening**: album
plays ride in the dossier, and where the listening concentrates, the read may weight
accordingly — this is a personal library, not an encyclopedia. Both rules are generic —
they apply to every artist identically; per-artist steering stays banned.

**Signatures field (RULED 2026-11-26, Frost\* the pilot):** artist entries may carry
`signatures` — 2–4 sentences naming the catalogue's VERIFIED distinctive devices, each citing
2–3 songs where it fires. Two evidence tiers: **lyric** (devices verified at the reads diff —
positionals — or caught by the final-sweep thread ledger: mutating reprises, withheld words,
cross-record verbatim threads) and **sound** (hearing pass / DV, band-stated or heard).
Signatures are DISCOVERED, never brainstormed — every claim must trace to a diff-verified
positional, a sweep-ledger thread, or a DV-grounded fact; the no-trivia bar applies. Album
entries do NOT get the field (their devices ride organically in liners). Fable authors it
(the evidence lives in the campaign QC), rendered as a labeled SIGNATURES block between
`note` and `note2` on the artist card (rotation-artist.jsx). A note2 is OPTIONAL — two flat
drafts were rejected at the pilot; an empty slot beats a forced one.

**Signatures, reworked (RULED 2027-01-02, part of 4.1; replaces the 2026-11-26 text on what goes in).** The field answers
one question: how does this artist deliver a song, and what would you recognize them by?
- What counts: voice and delivery, who they sing as, the forms they borrow, how they build a song, what the sound does.
- Evidence: a device needs at least two songs, or a source that describes it as the artist's general way of working.
- Word tricks (a changed word, a withheld title) go in only if they are truly one of the artist's main tools.
- No filler: if nothing distinctive can be shown, there is no signature.
Unchanged: 2-4 sentences, nothing unsourced about the sound, written by the orchestrator after the portrait, artist entries only.

**Fable note tier**: after drafting, Fable audits the read's claims against its own
knowledge of the world (quick web verification where unsure) and may append a `note` —
rendered in the same italic coda grammar — adding context the album reads structurally
could not surface (band mythology, biographical engines, the instrumentation half of a
duo's method). A note never rewrites; if a read is factually wrong it goes back for a
redraft instead. First three: Tool (interpretation boobytraps), Serj Tankian (Armenia as
source code), Midori (the deadpan jazz quartet under the shrieking).

## Apply

Batch apply scripts live at the GitHub root `../.sptmp/album-batch/` (untracked
workshop, per PIPELINE.md convention): dossier builders, `gap-resolve.js` (the variant
folder/classifier), tier-fill QC, and per-batch apply scripts that rewrite
`portraits.js` (single-line JSON body, header comment preserved). Gap fills go into
`llm-about.js` under its ONE-ENTRY-PER-LINE contract (merge existing lines in place,
append new keys before the closing brace), then verify the full entry-count parse.
Cache-busting is automatic (CI content-hash) — commit and push is enough.

**Future depth pass (Fuad 2026-07-27, pinned):** the album/artist reads are solid, but
some early entries may be leaving insight on the table — SOAD, Tool and NIN felt like
they were hitting limits. Revisit selectively later to see how much more can be
extracted; also run limited tests of the new song budgets on the hardest already-covered
songs. Not now — pinned.

## Track-level flagship reads (the fable tier, 2026-07-27+)

Songs carry a flagship "what's it about?" read as the `fable` field in llm-about.js
(`"fv":2` marks the fable tier; UI shows "via Opus · Fable" — Opus authors,
Fable QCs). Written one solo agent per song under a frozen minimal brief; mechanical
anti-quoting gate + fact/placement verification at QC; verified extra layers ride as
`fnote` (an italic line under the read; `fnote2` = a second, perspective-class slot).
**Revision marker (2026-08-12):** `fvr:"2.3"` = written under the full current QC
(an independent account-first cross-check before each read is judged, plus a whole-batch
final sweep after verification); `fv:2` entries without `fvr` are **v2.2** (frozen-pipeline
era) — the natural target list for the pinned future depth pass. The Fable source button's
tooltip surfaces the revision. Every new apply ships the current revision (`fvr:"2.4"`,
the scaffolding-check era, since 2026-08-16; 2.3 batches predate it). Albums whose songs
are fully fable-covered may carry an ALTERNATE album read synthesized from those flagship
reads (`liner2`/`arc2`, flickable via Fable on the PortraitCard). Operational details live
in the untracked workshop docs.

## Album reads — the STANDALONE-SOLID doctrine (Fuad 2026-08-12; supersedes the same-day "tight spec", which over-corrected)

Album reads are NOT one canonical shape. Each entry should be standalone solid — a
satisfying multi-register piece — with tightness a non-goal. The REGISTER CHECKLIST
(coverage guidance, order flexible, never a template):

1. **The album in the world — AND in the ear** — era, place in the catalog, one line of
   real lore or reception where it earns its place, AND the record's sonic identity (what
   it actually sounds like: Shinsekai's rawness, Gore's vaporous drift). Fuad 2026-08-12:
   a gist that gives only context/meta without the sound "doesn't reflect the album
   itself" — the GIST especially must carry the sonic identity.

2. **What it's about** — the emergent thesis, from the fable reads where coverage exists.
3. **Its shine** — where the record is best. The EXPANDED WALK IS WELCOME here when every
   station earns its stop (Downward Spiral's station-walk is the positive model; a walk
   only fails when it substitutes for having a thesis).
4. **The personal layer** — honest listening-shape from real play data: dominance
   patterns, first-heard, how the deep cuts behave (the gist may carry this instead).
5. **A close that lands** — the arc.

**arc**: ONE resonant sentence that may draw on the album's structure, the artist's
story, its fame, or the owner's history — any register, as long as it lands (Shinsekai's
arc = structural fact + the band's end, the fullest model; Fear Inoculum's Pneuma line =
the pure-structural variant). A compressed multi-song walk is still not an arc.

### The GIST recipe (Fuad-approved 2026-08-13 — "simply superior"; replicate on all albums)

The gist is the DOORWAY: always visible, must work before the reader knows anything.
TWO SENTENCES, em-dash construction, ~35-45 words:

1. **The record in the world + in the ear.** Era/place in the catalog, then the sonic
   identity in CONCRETE IMAGES, never genre labels alone: a mix decision ("murmur mixed
   as loud as the drop-tuned riffs"), an instrument's character ("bass-first churn, none
   of the cathedral architecture yet"), a register flip ("warp-speed thrash flipping into
   giddy disco choruses mid-bar"), a production texture ("Fridmann's blown-out board").
   One verification-grade fact may ride along (Grammy, split-double, live cuts).
2. **The listening shape, honest.** From real play data only — dominance ("led hard by
   SASU-YOU"), spread ("fourteen years of plays, the quiet cuts out front"), or honest
   thinness ("barely visited here, respected more than lived-in" — unflattering is fine,
   flattery is not). May be folded into sentence 2's back half with a semicolon.

Anti-patterns: adjective-only sound ("heavy", "raw" with no image); gist that could
describe three other albums by the same artist; inventing listening claims not in the
data; letting the fact crowd out the ear.

**NO BARE-YEAR OPENERS (Fuad 2026-08-26):** every album page already shows the year in
its header, so a gist opening on "The 2015 album —" / "the band's 2010 record —" is
dead filler. The year may appear ONLY welded to a characterizing noun that earns it
("Linkin Park's 2000 debut", "2003 juggernaut", "2019 untitled return", "1997
breakthrough", "the 2009 major-label debut LP"); if no character word fits, DROP the
year-slot entirely and open on the theme hook itself. "Album"/"record"/"EP" alone do
not count as character words. Applied retroactively 2026-08-26 to the LTS/Northlane/
Rammstein gists that shipped with bare-year openers.

When a gist is REDRAFTED on an existing Opus entry, bump `by` to Opus·Fable.
The six-pack shipped 2026-08-13 (AtF, Undertow, Fear Inoculum, FoaBP, Mezmerize,
Opiate) + Shinsekai and the Fable primaries (Gore, SAPPUKEI, Sigure virgin) are the
reference set. Remaining ~95 pre-doctrine gists = remediation Phase 2 scope.

**Synthesis mechanics**: thesis register sourced from the album's fable reads +
fnotes; lore lines must be verification-grade; personal-layer lines from real data
only. Print everything for the owner's verdict before applying.

**FRONTAL RULE (Fuad 2026-08-13, reverses the liner2 arrangement)**: the approved Fable
synthesis IS the primary liner/arc. A superseded Opus read moves to `linerPrev`/`arcPrev`
and renders as the flickable "earlier read" face ("via Opus · earlier read"); the
`liner2`/`arc2` fields are RETIRED (migration done 2026-08-13, 8 entries). `note2` is the
frontal footnote slot (✱, fnote-styled, shows with the open full read). Gists follow the
GIST recipe; redrafts bump `by` to Opus·Fable.

**Remediation plan (marked down 2026-08-12; phases await go):**
- Phase 1: arc backfill — 68 of 101 album entries lack any arc.
- Phase 2: register audit of thin entries (entries missing the world/personal registers —
  the new Gore entry is itself the type specimen of thesis-only thinness; fix it first).
- Phase 3: the 3 gist-only stubs + the one liner2-without-arc2 entry.
- Phase 4: replication — the 12 fully-fable-covered albums lacking syntheses.

### Batch log — fill1: the portrait-prerequisite fill, both units (2026-08-29, 20f6365..bc945e3)

The largest batch to date: 126 reads pushing 26 albums to maximum processable coverage
under the new standing rule (an album's gist/liner ships only once every findable-lyric
track is read, regardless of play count). Unit A filled the fourteen albums whose
portraits had shipped on above-floor coverage (City, GALORE, Don't You Feel Amazing?, In
War and Pieces, Symbol of Life, Desperate Youth, Yield, Over The Threshold, Optics, La
Partition, unReal, 上出来, Ire Works, MACHINA — 79 reads); unit B filled the twelve
floor-complete albums still awaiting first portraits (daydream, Fight Club, C30-C39,
Blues for the Red Sun, ZAZEN BOYS II, Mesmer, the three ROMES albums, Muzyka Komercyjna —
47 reads). Seven fnotes shipped with it, including the He's So Good borrowed-voice
testimony, Paragon's Tom Searle tribute, and Mdambf.'s mirror-written link to
Chillthefuckout. Corpus after: 2,221 fable reads, all themed; 539 fnotes. Owed next: A/B
gist+liner regenerations for the fourteen (fresh drafts judged blind against the shipped
versions) and first-time portraits for the twelve (two Ling Tosite Sigure albums held).

### Batch log — d3fin: ROMES catalog + Chalk (2026-08-29, 47bb9e7)

Twelve reads finishing the follow-up closes: the whole ROMES singles-and-EPs run above
the play floor (DISSOLVER recovered from the artist’s own Bandcamp page — a new source
class — plus Fever., SKI MASK, CHOKER, Care Less and the rest) and Chalk’s Pain. The
catalog reads as one sustained fight between swagger and collapse, which is the future
artist entry’s thesis. Four rows remain lyric-blocked at every source (DISTORTED
FEELINGS, EYES SHUT, AIRPLANE MODE, Pool Scene); their albums’ closes, the promised
gist/liner regenerations, and the three artist entries wait on those lyrics surfacing.

### Batch log — d3 wave: seventeen-album sweep + full portrait cascade (2026-08-29, db81885..479d0bb)

The largest single wave to date: sixty-seven reads across seventeen albums — MIXXXTAPE,
City, GALORE, Don't You Feel Amazing?, SONIC TRASH, In War and Pieces, Symbol of Life,
Desperate Youth, LOOKING FOR PEOPLE TO UNFOLLOW, Yield, Over The Threshold, Optics,
La Partition, unReal, 上出来, Ire Works, and MACHINA — plus one fnote (Vedder's
Mini Fast Car decode) and seventeen album portraits, all applied in one arc. Verification
earned its keep: Room 429 surfaced as a Cop Shoot Cop cover mid-QC and was recast under
the covers doctrine, Heavy Metal Machine's closer claim died against the real tracklist,
an unattested skin-etymology was sealed away, and La Partition's eight sisters were
restored from a mistaken Pleiades gloss to the album's own voiceless-mermaid myth. The
meta-leak class hit its worst recorded density (fifteen in one batch) and the liner
collage tax its worst rate (thirty-eight seals across seventeen liners). Owner caveat,
standing: SONIC TRASH and LOOKING FOR PEOPLE TO UNFOLLOW shipped on incomplete above-floor
coverage (entry-less lyric-gap rows), and Yield rests on ruling the hidden Red Dot piece a
non-song — when those albums truly finish, their gists and liners get regenerated and
A/B-judged against these.

### Batch log — d1 wave: six-album close + first Dragged Under artist entry (2026-08-29, f5c3faa..96dd39b)

Twenty-eight reads across six albums in one parallel arc — The World Is In Your Way
completed (five album tracks plus the Mad Punks single, which together close Dragged
Under entirely), The Serenity of Suffering, Facelift, Art Angels, and Bad Vibrations all
finished above the play floor, and Soul Kiss brought to four of its five tracks (Get Well
Soon is a genuine lyric gap). Three fnotes: Chelsea's real addressee, Corey Taylor
writing his own bridge, and Real Thing's Coming to America outro gag. The cascade shipped
five album portraits (Facelift and Bad Vibrations with position-verified arcs) plus the
first dragged-under artist entry, organized around the blame-boomerang argument rather
than a chronology. Craft notes: verification corrected a lyric-credit blur (Confusion is
Staley's lyric), de-named a loose Steinbeck attribution, and re-dated Soul Kiss to its
real 2024 Frost Children collaboration; the liner collage tax fired on every liner in the
wave plus the artist read, and a second pass enforced the two-to-three anchor rule.
Soul Kiss's album portrait was held at apply — a pilot-era entry already covers it, and
replacement is an owner ruling.

### Batch log — tier1b micro-wave: album closes + two EP portraits (2026-08-29, dc8b6cf + 54b9d42)

Eleven reads that finish what the mop-up wave left open: Head Like a Hole upgraded off its
legacy pre-v2 text, Closer to God read as its own halo-9 piece, Dirt completed (Dam That
River, Angry Chair, Down in a Hole), Songs for the Deaf completed (Another Love Song,
A Song for the Dead, Gonna Leave You), and A Perfect Circle's catalog closed out (both
eMOTIVe covers under the covers doctrine + Breña). Two fnotes (eMOTIVe's election-day
release; Oliveri singing Gonna Leave You). Alongside, two portrait unlocks for albums whose
track reads were already complete: the PRO8L3M Hack3d By GH05T 2.0 EP (with a case-file
sequencing arc) and Northlane's Mirror's Edge EP (arc skipped — running order not
confidently establishable from library trackNos; arcs don't get guessed). Craft notes:
DV corrected an over-specified anecdote (the Dam That River fight is the attested
coffee-table incident, not a studio fistfight) and both QOTSA vocal attributions
(Oliveri, not Homme); the liner collage tax fired again on BOTH portrait liners —
including a full inventory redo (all five tracks named) on Hack3d.

### Batch log — Type O Negative ARTIST entry + coverage mop-up wave (2026-08-29, 00956e7)

The first roadmap-driven wave rather than an artist campaign: a 41-read sweep closed the
residual gaps on a dozen already-covered artists (NIN's halo B-sides and covers, the Origin
of the Feces cluster, Through the Ashes of Empires' deep cuts, top-500 strays) and replaced
fifteen legacy pre-v2 reads. It ends with the first `type-o-negative` artist entry — the
catalog's five album reads plus new Origin of the Feces and Slow Deep and Hard descriptors
feeding a portrait organized around where Steele's verdict points (outward at lovers and
churches early, inward at his own body and mirror later) — with the death-and-Drab-Four
note. Craft notes: the artist-read echo-seal fired for the seventh consecutive campaign
(now paired with a chronology-walk catch); cover reads locate meaning in the act of
selection; and two new QC classes entered the ledger — structural claims built on
lyric-file truncation artifacts, and personnel claims sourced only from lyric-file
annotations.

### Batch log — HEALTH full-catalog cascade + ARTIST entry (2026-08-29, 00e19b9)

A from-zero close: the whole modern catalog read in four waves, then FOUR album entries
(Vol. 4 :: Slaves of Fear, Death Magic, RAT WARS, CONFLICT DLC) + five descriptors (the
noise-era s/t and GET COLOR, the Max Payne 3 score, DISCO4 parts I and II) + the first
`health` artist entry. Craft notes that stuck: the RAT WARS gist honestly flags a standard-
tracklist closer never scrobbled here (the unplayed-cuts rule applied at the closer slot);
the RW arc synthesizes a sequence-level device (interlude titles completing the preceding
songs' refrains, the climax reprising the opener) that track fnotes carry individually —
approved as the album-scale claim; the artist read organizes era-drift by where the blame
points rather than by chronology, after the first draft walked the catalog. The liner-wave
collage class persisted (nine seals across four liners, including a workshop-vocab opener
twice) — the anti-collage brief line reduces but does not remove it; the mechanical echo-scan
now runs on artist reads as standard.

### Batch log — Dream Theater full-catalog cascade + ARTIST entry (2026-08-29, 62e6054)

The largest portrait package to date, behind the three-wave read campaign that closed
every played DT album: NINE new album entries (Falling Into Infinity, Images and Words,
Scenes From A Memory, Black Clouds & Silver Linings, Train of Thought, the 2013 s/t,
A Dramatic Turn of Events, Distance Over Time, and the debut as a full entry on approval)
+ three descriptors (A Change of Seasons — the half-live EP class, The Astonishing,
A View From the Top of the World) + the first `dream-theater` artist entry (portrait +
Berklee/Portnoy-circle note). SFAM ships arc-LESS by the concept-album rule — the
subject IS the arc; its liner's last line carries the twist. Craft notes that stuck:
the liner wave's track-read collage rate was the worst of any campaign (18 lift-seals
across 9 liners + 1 misattribution seal) — the artist-read echo problem has now
migrated down a level, and a mechanical n-gram echo-scan is worth running on BOTH
levels; the BC&SL liner opener was depersonalized to free the Portnoy anchor-fact for
the gist (the anchor-fact rule applied in reverse). SDOIT remains the only DT portrait
without an arc.

### Batch log — Deftones remainder + Karnivool cascades (2026-08-28→29, b572544 + 031f1e1)

Two catalog closes in the first parallel-batch era (multiple albums drafted and QC'd
per arc, Fuad-directed). Karnivool: four album entries + a Persona descriptor + the
first `karnivool` artist entry. Deftones: five album entries (Diamond Eyes, Saturday
Night Wrist, the 2003 s/t, private music, White Pony) + Adrenaline/Ohms descriptors +
the first `deftones` artist entry (no note — the offered one was dropped on review).
Process addition made standing here (Fuad 2026-08-29): every cascade print ends with
the QC/process report AND the considered-but-dropped ledger — leads are never silently
unproposed.

### Batch log — Nevermore album cascade + ARTIST entry (2026-08-27, 393caff + 47aa6b8)

Six syntheses shipped behind the 51-read catalog close (s/t, The Politics of Ecstasy,
Dreaming Neon Black, Dead Heart In A Dead World, Enemies of Reality, The Obsidian
Conspiracy); This Godless Endeavor kept its album-pivot portrait. Enemies of Reality
shipped ARC-LESS by choice — its liner close already owns the remix fact and an arc
would have doubled the gist (the anchor-fact rule applied at the arc slot, a new
position for it). TOC models the gesture pattern: gist says "the farewell" in one
word, the arc owns the full final-statement fact. The `nevermore` artist entry
followed on approval: the echo-seal fired on the first draft for the FOURTH campaign
running (six liner-collaged fragments), the banned-fragments redo came back clean
except two residuals hand-sealed; shipped with 4 anchor albums (spec says 2–3 —
flagged in the print, approved as the scale-shift argument needs both poles); note =
the rupture facts (2011 exits, Dane's 2017 death), verified.

### Batch log — Slayer album cascade + ARTIST entry (2026-08-27)

Nine syntheses + six sub-threshold DESCRIPTORS (gist-only: Show No Mercy, Hell
Awaits, Divine Intervention, Undisputed Attitude, the 1994 live document, the career
box) + the `slayer` artist entry, in one package. Christ Illusion went FRONTAL (prior
Opus liner → linerPrev). **The ANCHOR-FACT OPENER RULE was born in this batch**
(gist and liner both opening on 2006/Lombardo — "we need a neater segway") and then
CALIBRATED on Fuad's pushback: the rule is positional (liner's opening vs the gist),
not a ban on recurrence — Reign in Blood/Repentless were restored to their originals,
South of Heaven kept its recut only where meaning survived; gist stays punchy, the
liner opens the description up, and when there's no other way than telling the same
thing, allow it. Rulings live in the ANCHOR-FACT section above.

### Batch log — LTS completion package (2026-08-26)

The WHOLE Ling Tosite Sigure catalog closed in one package: 15 fable-tier gap fills
(the below-floor tail Fuad ordered processed — #5's six, last aurorally's six,
end roll fiction, MONSTER, Kimitooku; two brand-new keys who-s-whofo + hashed
a-3uc60s) + 4 fnotes (Kimitooku album-name line; MONSTER↔Kimitooku mirrored
phrase; 滅亡craft 再生 playback/resurrection; Serial Number 夕景 cross-track) +
SIX new album entries (#4, Feeling your UFO, Inspiration is DEAD, just A moment,
i'mperfect, es or s — gists de-echoed from liners on Fuad's catch; arcs incl.
the fill-born i'mperfect name-hides-in-Kimitooku arc) + the first
ling-tosite-sigure ARTIST entry (echo-sealed portrait + anime-doors note).
saSv's shipped portrait stands (basis untouched; the audit's 2008 date was the
error, not the gist). QC catches worth keeping: a pool LYRIC MISATTRIBUTION
(QOTSA Monsters in the Parasol served for MONSTER on a title match — pool
searches now require a POSITIVE artist match); the embedded-EN trap fired 4×;
ten to ten's read carries the batch ⭐ (時と雨 = the band's name split apart).
QUEUED: #5 + last aurorally album reads (now fully fable-covered by the fills).

### Batch log — Rammstein album refresh (2026-08-26)

Six albums re-synthesized from the v2.4 rerun track reads and shipped FRONTAL
(Herzeleid, Sehnsucht, Rosenrot, Reise Reise, LiFaD, RAMMSTEIN-2019 — prior reads
to `linerPrev`/`arcPrev`; three had no prior arc). Mutter and Zeit untouched
(their track-read basis wasn't in the rerun). ONE GAP FILL rode the cascade:
Bückstabü (rammstein~b, fvr 2.4) — the E********/B******** scrobble pair merged
37p above floor; the E-spelling row is a variant fold. GIST-ECHO ENFORCEMENT:
four B gists shipped echoing their liners in the print and were recut distinct
pre-apply on Fuad's catch — the gist rule needs an explicit QC diff step
(gist-vs-liner shared-phrase scan) with the print, not after it. A-liner note:
Herzeleid/Sehnsucht/RAMMSTEIN A liners cite unfabled sub-floor tracks
(pre-discipline syntheses) — preserved on the flick as-is.

### Batch log — Northlane cascade (2026-08-26)

Obsidian + Alien re-synthesized from the v2.4 replacement track reads and shipped
FRONTAL (prior Opus·Fable reads → `linerPrev`/`arcPrev`); new gists per the recipe
(theme hook, stats-free; Alien's sub-floor closer flagged lightly). THIRD Northlane
artist deliverable: first `northlane` artist entry (portrait + verified `note`:
Architects-song namesake; Node #1 in Australia + ARIA best heavy album). QC shape:
the artist writer COLLAGED album-liner phrases verbatim AGAIN (third campaign
running — echo-seal is confirmed as a permanent artist-read step); 3 liner seals
(a two-track repetition claim split per-read; 2 track-read collage rephrasings).
Xen play-leader claim data-verified (274p). Open: Enemy Of The Night (9p, HSO)
is one fable fill from Alien full coverage.

### Batch log — the album pivot (2026-08-23)

Seven top-played albums that had no (or only partial) fable coverage were taken end-to-end
in one arc — track reads first (Opus drafts, one-per-agent for famous English material,
batched for obscure/foreign; Fable QC at fvr 2.4 with the mechanical gate run per batch),
then a fable-synthesis portrait each (gist per the 08-13 recipe + liner + arc where
earned): **METAL GALAXY, Sounds of Violence, Cruel Melody, Three Dollar Bill Yall$,
This Godless Endeavor, Absolution, United Abominations** — 75 new fv:2 reads (corpus 905),
4 fnotes, and a retro gate sweep over the batch that produced 4 approved seals on
already-shipped reads. Rulings applied along the way: legacy fable-no-fv entries are
REPLACED by approved new reads with `fableDeep` preserved (starlight, kagerou,
mesopotamia); 39 rip-prefix numbered track keys folded as type spelling; sub-12-play keys
sit below the album-run floor. Liner craft notes that stuck: the close must land as an
album-level finding (never the last piece of evidence); the arc carries what the liner
cannot see — an unfabled closer (Ruled by Secrecy, End of the Storm, Everything) or a
play-leader outside the thesis (À Tout Le Monde). Absolution shipped with its fable-tier
coverage gap (four sub-floor tracks) flagged honestly in the gist.

**Variant album pages**: when a read was written on plays merged across library
variants (edition spellings, promo pressings, mojibake titles), the finished entry
is MIRRORED under every variant's album key so each album page shows it (e.g. both
Random Album Title keys); the gist says "across editions" where the count is merged.

### Batch log — Muse: Absolution A/B + Black Holes and Revelations first entry (2026-09-04)

The Absolution tail (four sub-floor tracks, Fury as the Japanese-edition bonus row) was read
alongside a wall-to-wall Black Holes and Revelations; fifteen reads and five fnotes shipped
first, themes and tells behind them. Absolution's shipped gist and liner were then judged
against a blind regeneration: the owner kept the shipped pair frontal, parked the regen on the
flick, and took the NEW arc regardless — the old one claimed the closer was a song no reading
could see, which stopped being true the moment Ruled by Secrecy was read. Black Holes got its
first entry, organised around the claim only the whole record makes (political fervour and
erotic helplessness as one inflation mechanism), with a Soldier's Poem clause added on the
owner's order as the exception that proves it. Craft notes: the liner drafter re-imported a
sound attribution verification had already killed at read level (Morricone → mariachi), the
collage tax fired again (six seals on one liner, then my own replacement echoed a read and was
re-sealed), and the dossier builder emitted a wrong album year that the verified date replaced.
No artist entry — two of eight played albums portraited.

### Batch log — Muse: the rest of the catalog + first artist entry (2026-09-04, e96369f)

Six album entries behind the seventy-read catalog close — Origin of Symmetry, The 2nd Law, The Resistance,
Showbiz, Drones and Will of the People — plus gist-only descriptors for the Kill or Be Killed single bucket, the
Muscle Museum B-sides bucket, The Wow! Signal and the Cryogen single, and the first `muse` artist entry,
organised around one claim (a small private hurt that can only be admitted at enormous size) and weighted to
Absolution and Black Holes where the listening lives. Four arcs earned; The Resistance ships arc-less because its
liner close already owns the closing symphony, Drones because its running order is unreliable in the library and
the title-track closer was never played. Craft notes: the collage tax fired on five of six liners against the full
Muse store (nine lifts sealed), the QC word load-bearing leaked into a liner for the third time this campaign, the
dossier builder emitted Drones as 2023, and the first cut of every gist ran long against the recipe and was
trimmed; the anchor-fact opener rule moved the thermodynamics clause out of The 2nd Law's gist and the
crowd-convicts-itself clause out of Will of the People's. Portraits after: 412.

### Batch log — Trivium: full catalog, seven album entries, first artist entry (2026-09-04, 4dfe057 / ed039fd / f757ee9)

Ninety-four reads across ten records shipped in one pass — In Waves and Vengeance Falls carry the listening, Shogun and
The Sin and the Sentence next, Ascendancy, Ember to Inferno and The Crusade lightly, the 2015–2021 records and three
covers barely — with thirty-six fnotes, the richest yield so far: a 2008 Shogun line that became a 2013 song title, the
opener's first line returning in the plural four tracks later, a 2011 verse line promoted to a 2017 title, the real cases
behind The Crusade that the band never named, a video-game commission, a title track written eight years before its
album. Seven full entries followed (gist, liner, arc where the closer was verified), gist-only descriptors for What the
Dead Men Say, In the Court of the Dragon and Silence in the Snow, and the first artist entry, organised around the one
habit every record shares: someone rises to indict a world and finishes inside the charge. Craft notes: the first liner
set was rejected for reciting producers and drummers and redrafted under a new rule (open on the record's move; crew only
where it shapes the hearing); the read brief's "principal lyricist" line over-credited Heafy on records Paolo Gregoletto
largely wrote and was sealed seven times; a Heaven Shall Burn cover was caught by verification and redone under covers
doctrine. Portraits after: 423.

### Batch log — Serj Tankian: the gap fill and the A/B regens (2026-09-04, 1a36ff0 / a45b180 / 147145f)

Thirty-six reads filled the solo catalogue wall-to-wall — Elect the Dead, Harakiri, Imperfect Harmonies and the
Elasticity EP — with twenty-two fnotes: a band's name split open into a pun on the hiatus record, a 2007 title retracted
by a 2012 lyric, a protest statement pasted into a song word for word, two lyrics that turned out to be a playwright's,
translated Aeschylus in a bridge, an Armenian-language song whose title puns on the word for I. The three entries that had
shipped on partial coverage were regenerated against the full set and judged A/B: the fresh entries go frontal, the
shipped ones stay on the flick with their two factual slips corrected (an Iraq song mis-framed as genocide, a two-state
demand read as a shared homeland), Elasticity gets a first entry, and the artist entry is likewise regenerated with the
old one preserved. Craft notes: the liners followed the crew-free rule from the Trivium round; the artist draft inverted
the play weighting and was sealed; the Harakiri fnote re-told its read and was rewritten to carry only what the read
lacked, which is now the rule for fnotes. Portraits after: 424.

## Methodology stamp (2026-09-05)
Entries in portraits.js carry `mv: "2.6"` when their liner/gist/portrait were produced under PORTRAIT METHODOLOGY v2.6 (liners 100–140w that argue rather than tour, ≤4 named tracks, one music sentence, images resolving in-paragraph; gists ≤2 named; artist entries with a music sentence). Entries without `mv` predate it. From 2026-09-24, entries drafted on Opus 5.5 carry `mv: "3.0"` (METHODOLOGY v3.0: the v2.9.5 rules unchanged, Opus steps pinned to Opus 5.5). Entries drafted on an earlier model keep their earlier stamp even if applied later. Superseded texts sit on `linerPrev` / `gistPrev` / `portraitPrev` / `notePrev` so old and new can be flicked; the new text is always the front one.

**Rule 12 (2026-09-06): gist is the frame, liner extends it.** An album gist holds year, form, the library tenure (first year, last year, how the plays fell) and at most one clause of thesis; the liner argues through the songs and never restates a gist sentence, and a fact that both could carry belongs to whichever does something with it. Model: the Nine Inch Nails entries. Piloted on Pendulum's In Silico.

**Rule 12 amendment (2026-09-07):** the gist's single charged clause is the record's sonic identity in a concrete image unless the liner already owns that fact; producers, labels, studios, chart positions and awards do not appear in gists (nor in liners); the tenure line and the gist-vs-liner overlap check are unchanged. Born of the Karnivool A/B, where the pre-2.6 gists kept the sound and the rule-12 drafts had replaced it with provenance.

## The nub — song-level distillates (EXPLORATION, 2026-09-13; continuation NOT yet decided)

A `nub` is a 2–3 sentence distillate of a song's Fable read, carried in the GIST shard and shown as
the song page's **Fable info**, with the long read moved behind the **Interpretation** toggle beside
it. 29 exist. They are an **exploration, not a campaign**: the remaining 4,794 are not queued, and
whether to continue at all is an open question — see the bottom of this section.

**The instruction, as it now stands (Fuad, 2026-09-13):** *encapsulate the thesis of the song into
2 to 3 sentences; avoid doubling up what is written in Meaning and Device.*

That second clause is not yet satisfied by anything shipped. The first 29 were written with `means`
as the thesis anchor and `built` as the device the second sentence spends itself on, which produced
nubs that restate both rows almost verbatim on the same screen — Kerosene's reproduces them nearly
word for word, Wolf Moon's is the two stitched together. Six of the 29 double up this way: Rosenrot
73%, Wolf Moon 62%, Kerosene 46%, 2-17 43%, Nemesis 41%, In the Fade 41% measured word overlap.

**An attempt to fix them was written and REJECTED on reading (Fuad, same day), and the originals
stand.** The rewrites did what the instruction asked on the metric — overlap with `means`+`built`
fell to 0–5% while overlap with the read held at 55–81% — and were worse to read. Avoiding the
Meaning row pushed the thesis out of the opening sentence and left the craft in its place ("an
insurgency assembled by accumulation", "a suicide note that declines to argue with itself"), and one
of them had to break the name rule to find material the rows had not already taken. The lesson to
carry, not the drafts: **on a song whose read has one clear claim and one clear device, `means` and
`built` may simply have taken both, and there may be no third thing for a nub to say.** That is
evidence about where the nub earns its place, and it belongs with the open question below rather
than being drafted around.

### What was measured rather than asserted

- **Two sentences is the form, not a preference.** 16 of 16 drafts — 8 mine, 8 from blind Opus
  agents given only the original brief — came out at two, from source reads of 74 to 241 words.
- **40–52 words.** The 20-word floor in the first brief is unreachable: nothing came near it, and
  getting there means dropping into `means`-style telegraphy that reads as a data field, not prose.
- **Never restate the question.** 8 of 8 blind drafts opened "X is about…", because the brief asks
  "what is this song really about?" and writers answer in the question's grammar. Every drafter will
  produce this tic unless told not to.
- **The budget does not scale with the source.** A 103-word read and a 241-word read both distil to
  ~48 words. Compression ran 1.8× on short reads and 4.6× on long ones.
- **Name a person only when they are the argument.** Across 29 nubs, two proper nouns survived.
  Meshuggah kept theirs because the drum engine *is* the thesis; Wilson, LaPlante, TK, Gossow,
  Steele, Mukai and Alice Glass were all dropped with nothing lost.
- **Read the last sentence first.** These reads land their thesis at the close, so distilling
  front-to-back reliably keeps the setup and loses the point — the repeated failure in batch one.
- **The title is already on screen.** A nub never needs to restate it; Michael de Santa never names
  Michael de Santa.

### A/B against blind drafters

Eight reads were distilled twice: once by me under the draft rules, once by an Opus subagent given
only Fuad's original brief and no rules. Each side won two songs on substance. Blind found Sugar's
title connection and recovered Rosenrot's closing turn, both of which I had dropped; mine kept
Kerosene's saline/kerosene pair and SOSOS's stuttered title, both of which blind lost. The
conclusion is that the work parallelises without quality loss **provided the drafter gets the
ruleset** — the one systematic flaw in the blind output was the "is about" tic that rule 3 now kills.

### Precedents set the same day

- **Info / Interpretation split.** Where a nub exists it takes the info slot and the Fable read moves
  to the Interpretation toggle. Where none exists nothing changes — the read stays the info and the
  toggle stays hidden. The read's annotations (`fnote`, `fnote2`, `fable2`, the `fableAlt` flick)
  belong to the READ and follow it wherever it renders.
- **`fableDeep` retired.** It was a third layer behind the read; the nub/read split does that job
  with two. All 138 tracks carrying one also carry a `fable`, so nothing lost its long read. Dropped
  from `DEEP_FIELDS` in shard-about.js so it stops shipping; the entries stay in llm-about.js as the
  archive, and putting the field name back revives them.
- **`opusDeep` kept**, and deliberately not treated as the same case: all 8 tracks carrying one have
  no `fable` at all, so it is the only long read they have.
- **`means`, `built` and `themes` are off-limits** (Fuad, explicit). Their values are not edited and
  their rows are not gated. A same-day attempt to hide them behind a nub was reverted. Verified
  against the pre-session baseline: 0 changed, 0 added, 0 removed across all 15,871 entries.
- **Typography.** The nub takes `text-wrap: balance`, measured to remove every ragged last line down
  to ~500px; below that the engine will not balance blocks over six lines, so it falls back to
  `pretty`. A fixed line count is not enforceable in CSS — the same 29 texts run 2 lines wide and 9
  lines narrow.

### Hazard found the hard way

**Never draft from, or count from, `rotation/about/` or the `*-about-lazy.js` files.** They are
gitignored CI artifacts and go stale silently. Twice in one day they produced confidently wrong
answers: a Fable-read count of 929 when the true figure is **4,823**, and four nubs distilled from
reads that had since been rewritten (The Best Things, Splitting the Atom, The Void, Live 4Ever —
caught at 10/20/22/64% word overlap with their current reads, all four redrafted). `llm-about.js` is
the source of truth for every census and every draft.

### What continuation needs before it starts

29 of 4,823 reads carry a nub — **0.6%**. Before any of the remaining 4,794 are written:

1. **Is the nub worth it at all, given Meaning and Device already exist?** Measured lexical reuse
   across the 29 is 31% and neither contains the other, so they are not duplicates in general — but
   on the six named above the rows had taken both the claim and the device, and the attempt to write
   around them produced worse prose (see the rejected rewrite above). The honest difference is
   register — a paragraph you read vs. two keyed fragments you scan — not information. This is the
   open question and it is Fuad's.
2. **The 708 short reads.** 15% of reads are under 110 words, where a nub compresses only ~1.8× and
   the Interpretation expansion reveals barely thirty words more. Those may be better left with the
   read as the info and no toggle at all.
3. **Terms of art.** `l'appel du vide`, `kawaii` — unglossed they break the rule that every referent
   resolves inside the text; glossed they cost a fifth of the budget. Unruled.
4. **Who writes them.** 4,794 by hand is not feasible; the A/B says subagents match, given the rules.
   A pilot of ~20 under the full ruleset, checked by Fuad, should precede any scaling.
