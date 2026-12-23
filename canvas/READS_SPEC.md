> Part of the fuad.au docs — start at [/GUIDE.md](/GUIDE.md)

# Info / Interpretation reads — writing spec (`art-about.js`)

> ⛔ **RE-READ RULE (Fuad, 2026-08-26): re-read this methodology end-to-end before running
> ANY drafting, repair or QC cascade — every batch, every wave, every session, and always
> after a context compaction. A summary of this spec is never the spec.** (Same standing
> law as STUDY_SPEC and the Rotation reads recipe.)

The two-tier reads on the artwork page: `about` (Info) and `deep` (Interpretation). Tours
are the layer beneath and have their own spec — **[STUDY_SPEC.md](STUDY_SPEC.md)**
(`art_inspect.js`).

Written 2026-08-13 from the surviving evidence after this methodology went undocumented for
a month and was reconstructed wrong twice in one session. Sources: the `about21` workshop
(`.dtmp/about21/build.js`, `ABOUT21-REVIEW.md`), the seven hook-first Info campaign commits,
and the A/B rulings of 2026-07-30 → 2026-08-05 (commits a67c492 → be8369a, b2d9ff3).

---

## 1. The cascade

### ⚙⚙ RULED 2026-09-03 — THE CHAIN IS NOW PARALLEL AT THE FRONT. THIS SUPERSEDES THE ORDER BELOW.

Fuad, after waves 5 and 6 (`.dtmp/tourwave5-hires`, `.dtmp/tourwave6-hires`). The old chain drafts
the tour BLIND and lets research arrive afterwards as a patch. Measured cost across wave 5: Courbet's
palette-knife crux had to be hedged as eye-inference when the record documents it; Gainsborough's
best story (the coast is invented in the studio) reached a hook file, not a stop; Boudin's bathing
machines likewise; and Morisot's entire throughline was built on sitters the record says are not
who the tour thought. **The new front end:**

> **EYE agent (blind) ∥ RESEARCH agent (independent) → FUSION BRIEF (orchestrator) → tour draft →
> stack-wide verify → Interpretation → ONE fused Info → `beside` → FINAL SEAL → merge.**

- **The EYE agent works blind** — plate, identity block, brief, nothing else — and commits
  `study_notes_<id>.md` (SEEN / CANDIDATE STOPS with boxes and CRUX marks / LENS SEEDS / QUESTIONS /
  FLAGS) **before any research reaches it**. That file is the audit record of what the eye found
  unaided; a later reader can always tell eye from record.
- **The RESEARCH agent runs at the same time**, identity-first, and returns verified facts, hook
  candidates, and a **RICHNESS VERDICT: story-rich or record-thin, judged only by what it FOUND —
  never by the artist's fame.** A famous painter with a thinly documented canvas is record-thin.
- **The orchestrator writes the FUSION BRIEF**: which verified facts anchor which regions, which
  one or two stops carry the picture's weight, a **thesis candidate**, and the **tour's SIZE**.
- **FUSION LAW — the load-bearing rule.** Research may ANCHOR or CORRECT a stop; it may never
  GENERATE a stop's visual content. Every visual claim traces to the blind notes or the drafter's
  own look. This is what stops the tour becoming a catalogue entry with pictures.

**SIZE FOLLOWS RICHNESS (this is the answer to "third-rate artworks displaying just flowers").**
A record-thin work is ENTITLED to 3–5 stops and a lean `context` (**under 90 words is permitted
rather than padded** — the band is relaxed only downward, only here, and only on a research
verdict). *Padding a modest picture to full size is the defect; the short tour is the correct
output.* Wave 6 measured it: stops per tour ran **4–8** where wave 4 ran a flat 7–8.

**The discipline cuts both ways, which is the proof it is real.** Wave 5 Bonnard: the EYE beat the
record (the catalogued flower wreath is illegible on the plate; the easel is present but
unattended). Wave 6 Fantin: the RECORD beat the eye (two pots, the blind reader saw one). Both were
settled by the image-adjudication mini-agent, not by seniority.

⚠ **What this replaces:** ruling 2 below still describes the content steps correctly, and the
**back-edit** it references (`THE INFO SELECTS, THE TOUR KEEPS`) becomes a **verify pass** — research
now arrives before drafting, so there is far less to restore or correct. Wave 6's verify found only
wording-level leaks across ten works; wave 5's back-edit had to rebuild a throughline.

### ⚙ RULED 2026-09-03 — VERIFICATION IS STACK-WIDE, AND THE SEAL IS A HARD GATE

Both learned the expensive way: wave 6 merged before its seal reported, and the seal then found
real defects that were live on the site until a corrective commit (`3b1741a` → `993e482`).

1. **Verify the whole stack, not the tour.** The verify pass had covered TOURS only — and every
   error that reached production was introduced *downstream* of it, in prose written after the only
   check: a detail invented at the Interpretation layer and inherited by the caption, a date drifting
   in a caption, a singular becoming plural, three captions asserting flat what their own `flags`
   call unproven. **The unit of verification is the work's whole stack — tour + Interpretation +
   fused Info + `beside` — run after the besides land and before the seal.** Every claim traces to
   the tour or the research file's verified list, and **a hedge in the tour's flags must still be a
   hedge in every downstream layer.**
1b. **THE FUSION BRIEF ALLOCATES ACROSS THE STACK, NOT JUST THE TOUR.** The brief's job was
   "facts → regions", where every region was a tour lens or stop. That silently starves the layers
   written afterwards: the strongest interpretive claim gets spent in the `about` lens, and the
   Interpretation falls back on its second choice. Two of wave 7's twenty did this and only their
   notes recorded it. **Fusion must name two theses before drafting — what the `about` lens will
   argue, and a claim RESERVED for the Interpretation that the tour may not spend in any lens or
   stop.** Where a work supports only one real argument, say so and choose the layer deliberately;
   the other is then written as the supporting layer, which is honest. Letting the tour take it by
   default is not.
   **THE RESERVATION MUST COVER THE STOPS, NOT JUST THE LENS** (wave-7 close-out). Reserving a
   thesis from the `about` lens does not reserve it from seven stop CLOSERS. Derain's reserved
   argument turned out to be spread across three stop endings, so a reader who takes the tour
   arrives at the Interpretation already knowing where it goes — at zero 4-gram overlap. The
   allocation step binds every layer that can carry an argument: name the reserved claim, then check
   the stop closers for it before drafting is called done.
   **Diff against the shipped string, never against the notes.** The wave-7 audit first believed the
   lens had taken different ground from the Interpretation, because the drafting notes and the
   fusion brief both said so. That is not what shipped: in both works the lens argued the SAME claim
   the Interpretation had retreated to, and both scored zero shared 4-grams because the authors
   steered around wording rather than around the claim. Notes record intention; only the artifact
   records the result.
   **Why no gate can replace this:** the cost is paid BEFORE drafting. Measured across wave 7, the
   Interpretations share 0–1 content trigrams with their own `about` lens — the agents saw the
   collision and steered around it, so the artifact looks clean and the loss is invisible to any
   check on the output. A defect that is only visible in an agent's honest notes must be prevented
   upstream, not detected downstream. (The tempting division — `about` owns the visible, the
   Interpretation owns what the picture cannot show — was TESTED on wave 7 and does not hold: one
   of the two starved works carries zero surface vocabulary. Do not write it into the spec.)
2. **The seal runs before merge, always.** Approval covers the CONTENT, not the order of operations;
   an approved batch still waits for the seal's ledger. The seal's job is what no regex can do —
   batch gait, layer echo, cross-layer drift — and it should never be where a factual error is
   caught for the first time.
2b. **Every merged tour carries `mv`, the methodology version that wrote it.** Stamp it at merge, in
   the same step that writes the entries — a wave that ships unstamped cannot be told apart from the
   one before it without git archaeology, which is exactly the problem the field exists to end. The
   value is the methodology the tour **currently meets**, so a retro-repair that brings an older
   tour up to a later standard RAISES it (Fuad's ruling). `mv` answers "what standard does this
   meet", not "when was it born" — an unraised stamp would send a re-audit back over work that has
   already been fixed, which is the opposite of what the field is for. Raise only on the evidence
   the upgrade actually landed: 33 mv-1 tours were moved to mv 2 because they were given the
   companion apparatus (`beside` + `refs`) in later passes, and nothing was moved to mv 3 because
   the proportion rules have never been applied retroactively — measured, not assumed.
   **MAJOR vs MINOR (Fuad, 2026-09-03).** The integer moves only when the cascade changes SHAPE —
   a stage added, an artifact class added, the order rearranged. A refinement inside the existing
   shape takes a DECIMAL: a new gate, a new instrument, a tightened rule. Do not inflate the major
   for a slight change. **Wave 7 is 4.1, not 5** — it sharpens the mv-4 cascade (zoom tiles and the
   accessory-zoom law, stack-wide verification, seal-before-merge, fusion's layer allocation)
   without changing its shape. Applied backwards too: **waves 2-4 are 2.1**, because the wave-2
   hardening ruling landed five minutes before wave 2 merged, so those were drafted under gates the
   pilot and wave 1 never saw.
   Add a new version only when the cascade changes materially; several waves sharing a number is
   correct when nothing changed between them. Document the new band in the `art_inspect.js` header
   at the same time, or the number is meaningless to the next reader. Current bands: 1 four-lens,
   2 hi-res cascade (fused Info + `beside`), 2.1 wave-2 hardening, 3 proportion rules,
   4 parallel eye/research front end, 4.1 zoom + allocation + stack-wide verify (wave 7),
   5 the lean cascade (wave 11), **6 Opus 5.5**: the mv-5 cascade unchanged, with every Opus
   stage pinned to `claude-opus-5-5` (Fuad 2026-09-24). This is a model change, not a shape change.
   It takes the integer at Fuad's instruction, to move in step with Rotation's methodology v3.0.
   **6.1 the split** (Fuad 2026-12-24, from wave 72): the mv-6 cascade with Opus 5.5 writing and Opus 5.6 looking, auditing, sealing and
   reading cold, plus the audit's `deepening` field. The same shape, so it takes the decimal. Full rules: STUDY_SPEC, "mv 6.1".
   **mv 3 is measurable and should be re-checked, not trusted:** the proportion gate over the whole
   store passes 2/389 at mv 1 and 0/85 at mv 2 (the spread failure — every stop the same length —
   is exactly the samey-ness the rules were written to kill), against 6/10 at both mv 3 and mv 4.
   The four mv-3/mv-4 misses are near ones (spread 40-49 against a floor of 50) and they drifted
   out of band during SEAL CORRECTIONS — so a repair can lower the standard a tour meets as well as
   raise it. Re-run the gate after any repair pass, not just after drafting.
3. **Two blind spots became instruments** (both in `canvas/`, both proven on the batch that exposed
   them): `check-besides.js` now reads the candidate rows, knows which companions ship an Info, and
   **hard-flags any `beside` leaning on one that does not** (artist/title/year is all such a row
   licenses); `flagscan.js` takes the doubt-bearing entries out of `flags[]` and surfaces sentences
   in ANY layer that carry a flag's own vocabulary with no hedge nearby.

### ⚙ HOW TO RUN A QC PASS — the six rules wave 7 paid for (3 seals, 6 repair passes, 20 tours)

1. **PARTITION A QC PASS BY LAYER, NEVER BY WORK.** Wave 7's first repair round gave four agents
   five works each. Every one fixed its own hedges correctly, none could see the batch, and they
   independently converged on one title template and one hedging construction — driving the batch's
   dominant tic UP while introducing eight sentences false against their own tours. Partition by
   layer (all 80 lenses / all 20 Interpretations / all 20 Infos) or by defect class. An agent that
   cannot see the whole batch cannot avoid the batch's failure modes.
2. **THE LENSES ARE A LAYER AND MUST BE SWEPT.** Three consecutive passes swept absolutes and hedges
   in the STOPS and never once read `see`/`about`/`craft`/`context`. Twelve of the final seal's
   twenty-six findings lived there — including a `see` lens that said "two thirds of the surface is
   closed shade" and "sky takes nearly half the field" twenty-four words apart, refuted by its own
   census stop's arithmetic. **When a lens contradicts its stops, the lens is wrong: the stops did
   the looking.**
3. **AUDIT THE INTERPRETATION AND INFO AGAINST THEIR TOUR'S CLAIMS, not just for 4-gram overlap.**
   Never done before wave 7. It found an Interpretation still asserting a claim its own tour had
   retracted by name — at the layer the reader meets first. The gram gate cannot see this.
4. **THE GAIT FORECAST RUNS BEFORE DRAFTING, NOT BESIDE IT.** Wave 8's forecast was written while
   the drafters worked, so it reached none of them and several of its banned phrases shipped
   verbatim. A ban that arrives after the draft is a report, not a rule.
5. **NO READ-WRITE RACES ACROSS PASSES.** Partitioning by layer prevents write collisions but not
   stale reads. Wave 7's final blocking error came from an audit reading tours while two other
   agents were editing them. If pass B must read what pass A writes, sequence them.
6. **A FLAG IS A CLAIM ABOUT A SENTENCE — CHECK IT LIKE ONE.** Flags in this batch repeatedly
   documented fixes that were never made (2 found at the first seal, 22 at the second). A false flag
   is worse than no flag: it tells the next reviewer the ground is covered. **Build the flag-vs-prose
   check** — read each flag, find the sentence, confirm the sentence honours it. It is cheap, and it
   finds hedge collapses faster than sweeping prose does.

Two corollaries, both measured:
- **The absolute/superlative ban belongs in the STUDY brief, not only the interp brief.** It
  currently governs the tier with 20 paragraphs and none of the errors, and is absent from the tier
  with 143 stops and all of them. Five of wave 7's factual errors sat inside a "the only"
  construction, and **nine of fifteen sat in a stop's CLOSING sentence** — sweep that position first.
- **Compression strips qualifiers.** Four of five lenses that had to be de-hardened were also over
  their word budget. Enforcing the band without watching hedges actively causes hedge collapse;
  the two rules are coupled, not independent.

### ⚙ FOUR MORE RULES — what wave 8 paid for (25 tours, 177 stops, 100 lenses, 66 lens findings)

7. **A REVIEWER'S DIAGNOSIS AND ITS PROPOSED WORDING HAVE DIFFERENT RELIABILITY. VERIFY BOTH.**
   The single most expensive discovery of wave 8. Review agents were reliable at finding what was
   false and unreliable at saying what to put instead — because a proposed replacement is a NEW
   claim, and nobody applies to their own suggestion the standard the original just failed.
   **Seventeen proposed wordings across three fix batches had to be rewritten**, most of them
   re-introducing in new words the very fault they were correcting: a lens accused of a false "only"
   was handed a replacement containing a fresh false "only"; a scoping fix for one exclusivity named
   a region that contained the counter-example. Two of one sweep's three HEADLINE fixes were
   self-defeating. **Never paste a suggested sentence in. Re-derive it from the plate.**
8. **PREFER WORDING THE TOUR ALREADY USES CORRECTLY OVER NEW PHRASING.** In seven of wave 8's lens
   findings the true, properly scoped version was ALREADY WRITTEN in a stop of the same tour, and
   only the lens had been left on the old claim. Bringing the lens into line with its own stop keeps
   the tour coherent; inventing a third phrasing gives you two things to verify instead of one.
9. **AGENT WORD COUNTS ARE BIASED, NOT NOISY — AND ALWAYS LOW.** Measured over 20 hand-counted
   besides: 9 were wrong, and **every single error was an undercount, by 1-2 words**. The cause is
   the same em-dash/hyphen bug that has been written by hand five times in this project. Agents
   without a shell cannot count; brief them to aim 3-4 words inside the band, and gate mechanically
   with `bandgate.js` afterwards. Never accept a self-reported count at a band edge.
10. **AN ALLOCATED MECHANISM LEAKS ITS OWN VOCABULARY.** Wave 8 replaced the failed negative
    de-convergence instruction ("get off your own tour") with a positive one: six argumentative
    SHAPES — cause, cost, category, addressee, asymmetry, survival — one assigned per work. It
    worked (antithesis closes 20/20 → 0/25; one spurious shared 4-gram across 25). But the only two
    real collisions were both works writing the NAME of their assigned shape: two CATEGORY works
    produced "the class this object belongs to", two ADDRESSEE works "addressed to people who
    already". **Allocate the shape, then ban its label from the prose.**

11. **THE SEAL MUST READ THE HOOK, OR IT CONDEMNS THE RESERVED-CLAIM MECHANISM IT EXISTS TO PROTECT.**
    Wave 8's seal was briefed on the tour and the Interpretation and NOT the hook. It therefore
    flagged four Interpretations for resting on material "that appears nowhere in the tour or its
    flags" — the Pioneer's buried *Found*, Zorn's Liljefors camouflage programme, October's Légion
    d'honneur, the Coronation's seventy years at Drottningholm. Every one is sourced in its hook
    (17, 17, 15 and 13 matches). They are absent from the tour BY DESIGN: the fusion reserved them.
    Acting on those flags would have deleted the best-sourced material in four sound paragraphs —
    the exact inverse of the defect the seal is for. A reserved claim looks identical to an invented
    one if you cannot see the reservation.
12. **CORRECTING THE LIVE STORE IS NOT ENOUGH WHILE A STALE COPY OF THE SAME TEXT SURVIVES.** Wave 8
    corrected 15 shipped Infos in `art-about.js`, then a companion author read the pre-correction
    `existingInfo` out of the workshop's `canon.json` and reinstated two of the retired claims
    verbatim — claims that work's own fusion file bans by name. Any pass that edits shipped prose
    must either refresh the job file or state, in every downstream brief, which file is the source
    of truth.

Also settled in wave 8, at the merge layer: **prove a companion's link anchor before merging.**
`linkRefs` silently drops a ref whose `text` is absent from its paragraph or occurs more than once.
Five of twenty wave-7 besides were labelled with the catalogue title while the prose said something
else, and would have rendered as plain text with no link and no warning. See §11.

### ⚙⚙ RULED 2026-09-03 — CONVEYING THE ARTWORK OUTRANKS THE BATCH LAW. THIS GOVERNS EVERYTHING BELOW.

Fuad, closing wave 7 after two seals: *"Let's stop fixing the tics. Conveying the artwork means more
than fixing repeating formats."*

**The batch law is real and stays. It is now subordinate.** A repeated construction is a blemish; a
paragraph that has stopped showing the reader a painting is a failure. Where the two conflict, the
picture wins.

This is not a preference, it is a measured result. Wave 7's de-tic pass cost more than it bought:
- it introduced **eight sentences false against their own tour** and **twenty new false flags**,
  because agents chasing phrasing stopped checking claims;
- it drove the batch's dominant construction the WRONG WAY (`rather than` 142 → 158), because the
  natural de-absoluting move is itself an antithesis;
- and it **dissolved real writing**. "That is an absence rather than something too small to see —
  with one reservation, that a very faint eye mark could still sit below this plate's resolution"
  survives every gate and tells a reader nothing. A stop titled *The census*, staged as "run the
  count", now returns a range. A `craft` lens lost the noun it existed to argue in order to shed a
  superlative.

**The operative test, applied to any proposed QC edit:** does this make the reader see the painting
more clearly? If the honest answer is "no, but it removes a repetition", DO NOT MAKE IT. Log it.
A tic that survives into the merge is cheap. A hedge that cancels its own sentence is not, and
neither is a claim that four gates passed because it was phrased carefully enough.

**What still blocks a merge**, unchanged: a claim false against its own tour; a hedge that hardens
as it travels toward the reader; a flag that lies about the prose it governs; a factual error.
**What does not block a merge:** repeated syntax, repeated title shapes, a construction used too
often across a batch. Those are logged as gait debt and paid down deliberately, not inside a
correctness pass.

### ⚙ RULED 2026-09-03 — THE BATCH MAY NOT TEACH ONE LESSON TEN TIMES

The wave-6 seal's finding, and the deepest samey-ness result so far. Ten works with ten genuinely
distinct theses still produced **ten stops making the same argument** — *one small saturated accent
governs an otherwise uniform field* — three of them closing on near-identical sentences (*"X is
showing/proving that a painter governs a field by placing one accent…"*), five saying *"doing
structural work"*, four craft lenses saying *"near-monochrome"*, eight `about` lenses opening
*"This is…"*, nine `see` lenses opening on a bare indefinite noun phrase.

**The diversity won in the fusion briefs was spent again in the prose.** The 4-gram gate cannot see
this: the works share an ARGUMENT and a SHAPE, not a phrase.

- A recurring *observation* is fine (many pictures do have one governing accent) — the recurring
  **meta-claim about what that proves** is the defect. Recast it toward what is specific to THAT
  picture, or let the observation stand alone.
- **One licensed instance per batch.** Keep it where the picture genuinely IS that argument;
  everywhere else it goes.
- Vary lens openers deliberately: no more than half the batch may share an opening syntax.
- A `craft` lens that pre-states its own stops is a layer echo — it names METHODS, the stops spend
  the instances (wave-6 worst case: 4 of 4 stops pre-stated).
- The seal now hunts this class explicitly, per work AND across the batch.

### ⚙ THREE RULINGS — Fuad, 2026-08-25, after two cascade pilots

**1. §5c GOVERNS THE BANDS. The Interpretation runs 95–115 words with a soft margin, ~3× the
Info.** This settles the §5b/§5c conflict — both pilots wrote to different bands because §5b
still asked 140–190. ~~The RATIO is the rule (Interpretation ≈ 3× Info); the counts follow.~~
⚙ **NARROWED — DO NOT READ THAT FLAT.** *(Second narrowing, 2026-08-25.)* With the Info pinned at
32–38 the ratio and the 95–115 band say the same thing, so nothing rides on it — and whether the
*Interpretation* flexes with substance is OPEN, not ruled.

⛔ **THIS RULING IS REASSESSED ~240 LINES BELOW, AND THAT REASSESSMENT WINS.** See
**§1 *RULED 2026-08-25 — SPACE IS PROPORTIONAL TO SUBSTANCE. THE SPACE IS IN THE STUDY, NOT THE
INFO***. Read the two together before drafting; this is the contradiction in this file most
likely to change a draft, because *"the RATIO is the rule"* reads as **a licence to grow the
Interpretation whenever the Info grows** — and the later ruling says the Info **does not grow at
all**: *"I'd still prefer infos tight"*, 32–38 words is **a CONSTRAINT that substance does not
relax**, and the room a rich work earns goes to the **STUDY**, not to either read.
⚠ Also void by that ruling: any brief or draft carrying a **flexible-Info** rule (an intermediate
pass mis-transmitted it as one). A ratio anchored to a fixed numerator is not a scaling law — it
is two fixed bands stated twice.

**2. THE CHAIN IS FOUR STEPS, NOT FIVE. The distil-Info is DROPPED:**
**study tour → hook-Info (background, facts web-verified) → Interpretation (tour-only
sourcing) → ONE fused Info.**
Fuad: *"we're already doing an info synthesis at the last stop anyway."* Both pilots reached
this independently — all three distil-Infos were written, measured at zero 4-gram overlap, and
then **discarded**, because 32–38 words cannot hold both a background hook and a distilled
crux, and background wins under background-first. **The hook-Info stays and earns its keep:**
researching BEFORE the Interpretation caught two facts the tour had already got wrong (a
Trübner on panel not canvas, with a handling claim built on the weave; Monet sixty-seven not
sixty-eight). It is a verification pass wearing an Info's clothes. The **tour-only fence** on
the Interpretation also stays — because the drafters had nothing else, their gap logs are
trustworthy, and that is how a hole in the TOUR is told apart from a hole in the WORLD.
(⇄ The four content steps are unchanged, but a **back-edit of the tour** now sits between the
hook-Info and the Interpretation — see *THE INFO SELECTS, THE TOUR KEEPS* below.)

**3. THE TOUR MUST SETTLE THE IDENTIFICATION A STRANGER ASKS FIRST.** Where it cannot be
verified, **FLAG it and decide per work** — the flag is the mechanism, not silence. Type
specimen: an honest, fully crop-checked de Neuville tour from which **no usable Info could be
written**, because it had scrupulously declined to say whose army was whose. The Info is not a
compression of the tour, it is **the doorway**, and a doorway must answer *what am I looking
at* to someone who knows nothing.

### ⚙ RULED 2026-08-25 — THE INFO SELECTS, THE TOUR KEEPS

*(Closes the "every hook fact survives" open item; the retired wording is quoted at the foot
of this block. Type specimen and fact-by-fact audit:
`.dtmp/tourqc-pass/adler-backedit-STAGED-2026-08-25.json`.)*

Fuad, on the Adler cascade: *"I think Adler info works, as long as we have the facts covered
in the study or something, I think we good"*

**The Info is a doorway, not an archive.** At 32–38 words it SELECTS, and §5b's *every hook
fact survives* is **retired as a requirement on the Info** — marked superseded in place at
§5b rather than deleted, because this project keeps the wrong turn as part of the record.

**It survives as a requirement on the CASCADE AS A WHOLE.** A verified fact that hook
research surfaced may be dropped from the Info but may not be **lost**. It has to be
**somewhere**, and the somewhere is the **study tour**.

#### ⇄ STEP 2b — THE BACK-EDIT (new, mandatory)

The chain is written out of order: the **tour is drafted before the hook research runs**, so a
fact the research surfaces has, until now, nowhere to live — the Info is free to drop it and
the tour never knew about it. One step closes that:

> **study tour → hook-Info (background, facts web-verified) → ⇄ BACK-EDIT THE TOUR →
> Interpretation (tour-only sourcing) → ONE fused Info.**

After the hook-Info is written and **before the Interpretation is briefed**, every verified
fact in the hook is checked against the whole tour blob and dispositioned exactly once:

- **RESTORE** — it belongs to this work and the tour does not hold it. It goes back into the
  tour, normally **`context`**, which is the outward-facing lens. A whole-scale identification
  that the tour *flagged* and the research then *answered* goes there by ruling 3 above: the
  flag is the mechanism, and an answered flag that never reaches the text is the mechanism
  failing silently. Stay inside `context`'s **90–170w band** (STUDY_SPEC) — the band is not
  relaxed for a back-edit. Where it is already full the new fact competes on merit with what
  is there, and losing that competition sends it to LOG, never to the bin.
- **CORRECT** — it contradicts the tour. The tour is wrong until shown otherwise and gets
  fixed. This loop already existed in practice and is only now written down: w8 caught a
  **Trübner on panel, not canvas, with a handling claim built on the weave**, and **Monet
  sixty-seven on arrival, not sixty-eight**. w7 ran the same loop one step later, off the
  Interpretation drafter's gap log — de Neuville's `context` gained *"The blindfolded men are
  German envoys, the escort is the French garrison, and the town is Belfort"*, Gainsborough's
  `about` gained *"painted around 1760"*. Step 2b moves that loop earlier, to where the
  research already is.
- **LOG** — it fits nowhere: artist biography the tour has no room for, a fact that lost the
  band competition, or one that failed re-verification. It is written into the draft's
  **`flags` with its source**, and the workshop file keeps `flags` even though merge strips
  them. **A fact is never silently dropped.** "No room" is a recorded decision, not an
  omission, and a logged fact stays available to a later re-tour.

**The disposition list is an artefact, not a scratchpad.** It is kept in the workshop file
alongside the hook-Info. See the fence note below for why that is load-bearing.

#### The preference rule, for when the Info must still choose

Two facts are both doorway-worthy and only one fits 35 words: **the fact about the object
beats the fact about the artist.** Sourced to the w8 pilot's reading of the shipped corpus and
consistent with §5b's paste test — the load-bearing sentence must be about THIS object.
**Adler is the type specimen**: the hook's March 1944 denunciation, the internment at Picpus
and the prison portraits are by far the better story, and are correctly *not* in the Info.

#### Does step 2b compromise the tour-only fence? Partly — and the trade is stated, not hidden

The fence exists so a gap in the TOUR can be told apart from a gap in the WORLD (ruling 2).
Back-editing before the Interpretation touches it in two different ways and they do not
cancel out:

- **The fence's mechanism is untouched.** The drafter still receives the tour and nothing
  else — no Info, no hook, no web, no canon prose — and still logs every reach beyond it.
  Nothing enters the job file except *through* the tour, and everything the tour now carries
  is verified. Sourcing discipline is exactly as strict as before.
- **One diagnostic is genuinely lost.** After 2b a gap log can no longer distinguish *the tour
  never looked* from *the tour looked and the world has nothing*, because 2b has already
  filled the first category. w8's own log is the proof: of eight logged moments three were
  real, and they split three ways — Monet's palace name (research had it, the tour did not),
  Monet's campaign facts (the tour had cut an unverified claim, research supplied a verified
  replacement), and Adler's kitchen (**no institution is named in any record anywhere**). The
  first two are exactly what 2b now absorbs; only the third would still appear.
- **Read the other way, that is the fence working harder.** The log gets shorter and every
  surviving entry is a world-gap, which is the entry class the fence was built to isolate.
- **The cost is real and is a bookkeeping cost.** What stops being visible is *which facts the
  tour lacked* — the diagnostic changes owner rather than disappearing, moving from the gap
  log to the **2b disposition list**. Drop the disposition list and the cost becomes a genuine
  loss, which is why it is required above rather than suggested.

⚠ **Under §9:** the ruling and the preference rule are Fuad's. The RESTORE / CORRECT / LOG
trichotomy, the `context`-by-default placement and the band-competition tie-break are the
consequence worked out from it, not separately ruled — they are proposals until he says
otherwise, and the honest summary of them is *the tour absorbs the research, the Info stays a
doorway*.

⚠ Superseded, kept for the record — the open item this closes: *§5b's "every hook fact
survives" is unachievable at these bands — an Adler hook carried eight verified facts and the
shipped Info holds two. Needs a preference rule for when the fusion must choose; the pilot's
reading of the corpus is the fact about the object beats the fact about the artist.*

⚙ **RULED by Fuad, 2026-08-25 — THE CASCADE DOES NOT SEE THE `beside`, AND THE `beside` IS
DRAFTED LAST.** Verbatim: *"The cascade should not see the beside, beside gets drafted at the
end."* That is option **(a)** — `beside` is **stripped from every cascade job file** — **plus an
ordering change that makes (a) self-enforcing**: the `beside` is now drafted **after** the reads,
so a cascade job file cannot carry it because at that point **it does not exist**. Options (b)
(pass it fenced) and (c) (let it in where it earns the space) are closed. STUDY_SPEC's pipeline
and its *The `beside`* section carry the ordering half.

**Why the ordering matters and (b) would not have been enough.** (b) was the reversible option,
but it is a *behavioural* fence — hand the drafter the paragraph, tell them not to use it, catch
leaks at QC. The ordering makes it *structural*: the field is absent from the job file because it
has not been written, so there is nothing to fence and nothing to leak. Same shape as Method
lesson 13 — **proxy by construction, not by inspection**; a guard that depends on someone
noticing is not a guard.

**And it buys something (b) could not.** A `beside` drafted *after* the reads can lean on what
they settled. The Interpretation is where the tour's argument gets cut down to its crux; a
`beside` written afterwards points at the relation the reads have already isolated instead of
re-deriving it in parallel. Written simultaneously from the same source with no contact, the two
paragraphs drift — which is how one entry ends up asserting two different cruxes about one
picture.

**The cost, stated:** a tour now merges **without** its `beside`. *A tour without a `beside` is
incomplete* (STUDY_SPEC) still holds — completeness moves from "at merge" to "at the end of the
work", and the gap has to be **tracked**, not assumed. STUDY_SPEC's pipeline step 8 is the
tracker.

⚠ **Scope: this ruling settles the `beside` half; the refs half is ruled separately below**
(both landed 2026-08-25, the refs ruling a few hours after this block was staged). The
entanglement is dissolved from both ends: with `beside` drafted last and never in a job file,
fencing it no longer fences a tour's refs — and the refs ruling below stands on its own terms.

⚙ **RULED by Fuad, 2026-08-25: reads carry refs — minted from their own prose, never copied
down.** A read (either tier) that names a companion work in its own sentences gets a `refs`
entry for that phrase, under the same validator as tours (exact text, occurs once,
case-sensitive). What stays forbidden is exactly what the open-question paragraph feared:
**mechanical inheritance of the tour's ref list** (the Interpretation re-words the tour, so a
tour's `ref.text` mostly won't occur in it, and a coincidental match links a phrase the
drafter never meant as a pointer) and **rewriting a read's prose to force a link in** (the
link follows the naming; the naming is a drafting decision the ruling does not touch). In
practice the Info at 32–38w names a companion rarely and should keep it rare (§5c — one
breath, one doorway); the Interpretation may do it where the sentence earns it. The
tier-drift worry (same companion, ids resolved twice) is handled at QC: when both a tour and
its read link the same work, the ids must match. The `beside` entanglement noted below is
settled by the beside ruling (drafted last, outside the cascade), so this ruling stands on
its own. Method lesson 11 still applies: a ref dies with the prose that carried it — any
read replacement re-carries its links.

⚙ **BOTH OF THE ABOVE ARE ON THE HANDOFF LIST — `QC_LEDGER.md` → "Awaiting Fuad's verdict",
item 7** (2026-08-25). Confirmed still open there, and recorded with the point this section
already makes but which is easy to lose when the two are asked separately: ⛔ **they are
ENTANGLED and should be ruled together** — fence `beside` out of the cascade and most of a
tour's refs go with it, so a `refs` ruling taken first would be answering a question whose
inputs the `beside` ruling can still change.

⚠ **And one measurement that bears on the `beside` question** *(the ruling this note flagged as
open has since LANDED — `beside` drafted last, outside the cascade; see §1 above)*: the store now
holds ⚙ **33** `beside` paragraphs (re-counted pass 2, 2026-08-25), up from the **7** §11 records
— the field this ruling governs has more than **quadrupled** since the question was framed.
⚙ **The field is still fully ref-covered: all 33 entries carry refs**, so STUDY_SPEC
12h's *a `beside` without a ref is incomplete* is satisfied — there is **no backlog**.
⛔ **A first draft of this note claimed a 21-row backlog, from a count that only looked at the
KEYED form and missed the bare arrays. Corrected before it shipped, and left here as the
warning: `refs` has two shapes, and a scan that walks one of them under-reports by 95 %.**

### ⚙ RULED 2026-08-25 — SPACE IS PROPORTIONAL TO SUBSTANCE. THE SPACE IS IN THE STUDY, NOT THE INFO

*(Closes the open item "is §5c's 32–38w Info band too tight when the work carries real
substance?" — the retired wording is quoted at the foot of this block. ⚠ An intermediate pass
transmitted this ruling as a licence to make the Info band FLEXIBLE. That was a
mis-transmission, not a ruling; it is corrected here, and any brief or draft still carrying a
flexible-Info rule is void.)*

Fuad, in sequence on the same day. First, on the Adler:

> *"you can expand the info to feature more and feature the rest of the facts elsewhere in the
> study. If there's more meat to work with, we can fit it in."*

Then, clarifying, when that was read as a general loosening:

> **_"I'd still prefer infos tight, though but we can delve deeper in the study to explore more
> angles etc."_**

**The principle is real and it is ruled: a work carrying more that is VERIFIED and worth
unpacking earns more room. The room is in the STUDY.** His earlier *"it can be as long as it
gets"* was about the study, not the Info.

⛔ **THE INFO STAYS TIGHT. §5c's 32–38 words is a CONSTRAINT, and substance does NOT relax it.**
Not a target, not guidance, not a default a rich work may argue its way past. The reason, stated
so this is not re-litigated: the Info's job is to answer *what am I looking at* to someone who
knows nothing (§1 ruling 3), and its value comes from being **ONE BREATH**. **More facts do not
buy more doorway.** A doorway that grows to accommodate substance stops being a doorway and
becomes the first paragraph of the essay it was meant to open. Brevity is what the Info trades
for being read at all — and a work with eight verified facts needs that trade MORE than a thin
one does, not less, because it is the work most able to talk itself out of the door.

✅ **PROPORTIONALITY LANDS ON THE STUDY — the tour's four lenses and its stops.** That is where a
rich work explores more angles. STUDY_SPEC already carries the mechanism, so nothing is invented
here: its governing test is that **every sentence in a lens must earn its place and length is an
outcome, never a target, in either direction** — with Fuad's caveat *"sometimes more space may be
needed"* travelling with it, and *"for more difficult paintings, more stops can be warranted and
vice versa"*. This ruling does not change those — it names them as the destination.
⚙ *(That test replaced STUDY_SPEC's earlier "a floor and a ceiling, never a target to fill" note
on 2026-08-25, because the old wording was being read as "make the lenses shorter". Cite the new
one; the two say the same thing about filling a band and the new one also refuses the reverse.)*

#### The claim test — how a drafter knows the study has earned the room

Proportionality is a CLAIM, and a claim needs a test, or *"lots to unpack"* becomes a mood.
**Count the verified, non-redundant things this work gives you that a reader could not get by
looking at it.** *Non-redundant* is the load-bearing word: three facts about one Salon showing
are ONE thing, and anything plainly visible in the plate counts ZERO, because the reader already
has it.

**The count already exists — this is a reading of an artefact, not a new step.** The hook-Info
research pass produces exactly that list, and ⇄ step 2b then dispositions it fact by fact: the
RESTORE and LOG entries ARE the things that would not fit in 38 words, and their number is the
measure of how much this work has. ⚠ Note the ordering honestly — the tour is drafted BEFORE the
hook research runs, so on a first pass the list arrives at the back-edit and the room is claimed
there; on a re-tour, or on a work already researched, it is in hand before drafting.

Then, per unit of extra room: **name what it carries, and say which question it answers.** If the
answer is *"there was more available"*, that is the count and not a justification, and the room
is not earned. **Fuad's caveat is the EXPECTED outcome, not an edge case** — *"not every painting
will"* — so most works return a short list and keep the length they already had.

⇄ **THIS PROMOTES STEP 2b FROM FALLBACK TO PRIMARY MECHANISM.** *THE INFO SELECTS, THE TOUR KEEPS*
and the back-edit above were written to answer *what happens to the facts the Info drops*. With
the band fixed rather than negotiable, they stop being a consolation route for surplus — **they
are the only route, and the one the ruling intends.** A verified fact that will not fit in 38
words is never a reason to reconsider the 38 words; it is a RESTORE, a CORRECT or a LOG, every
time. Read 2b as load-bearing, not as bookkeeping.

⚠ **Do not over-read this as a general tightening.** The Info is the ONE place a hard band is
re-affirmed. Everywhere else the governing test is **justification, not length** — Fuad on the
stops the same day: they *"were actually pretty nice and tight"*, and §4's count is *"a TARGET,
not a gate"*. Length elsewhere remains an output of what is being communicated.

#### The Adler is an authorised EXCEPTION, not a precedent

`jules-adler-la-soupe-des-pauvres` shipped at **52 words**, expanded from 36 on Fuad's explicit
approval. **It stands — do not revert it and do not stage a revert.** It sits ABOVE the band and
is recorded as sitting above it.

Why it was allowed, so it is not generalised by analogy: the appended sentence — *"No soup
appears in it — no counter, no server, nothing but the line and the waiting"* — is **doorway
content**. It is the single most useful thing a stranger needs, and the Info without it was
answering *who painted this and how big is it* while never answering *what am I looking at*. The
overrun bought the doorway's OWN job. It did not buy a second background fact, and it is not
exhibition bookkeeping. **An Info that runs long to fit more material is the opposite case and is
refused by the rule above.**

⚠ **Open, for Fuad only:** keep the Adler at 52 as a one-off, or trim it back into band now that
the band is affirmed? Trimming means cutting either the added sentence or something he had
already approved, so it is his call and is deliberately not decided here.

#### ⚙ RULED 2026-08-30 — THE INTERPRETATION FLEXES WITH SUBSTANCE; THE DRAFTER JUDGES THE BLOAT

Fuad, on the hi-res pilot (whose ten Interpretations ran 116–145 against the 95–115 target and
would not trim into band without losing anchors): *"the interpretation flexes with substance —
the idea behind this was that the subagent was to judge whether the bloat is justified."*
**The open item below is ANSWERED: the Interpretation belongs to the depth layer and inherits
proportionality.** 95–115 stays the TARGET; an overrun is legitimate exactly when the drafting/
trimming subagent can name what the extra words carry — restatement and scaffolding still get
cut, anchors are never spent to hit a number. The Info band is untouched by this (32–38 remains
a constraint).

#### ⚙ SEVEN PILOT RULINGS — Fuad, 2026-08-30 (hi-res tour pilot, `.dtmp/tourpilot-hires/`)

1. **MECHANICAL COUNT GATE on reads waves.** All ten pilot Interpretation drafters reported
   109–113 while writing 116–161, and the trim agent then misreported its own output. Drafter
   self-counts are VOID; every drafting/trim wave is followed by a count script, and
   redo-until-verified replaces self-report.
2. **Tic families are DISCOURAGED, not banned — and must not repeat across a batch.** The pilot
   shipped four soft variants of the banned "cover X and it dies" ("cover them in your mind /
   mentally / cover the boat / the white") and five "Start where/here…" stop-one openers in ten
   tours. Verbatim: *"you can discourage, it's allowed but don't ban and it just shouldn't keep
   repeating."* QC scans for the FAMILY (variant regex), allows a single natural use, seals
   repeats — same logic as the opener cross-check.
3. **IDENTITY FIRST.** Two of ten pilot hooks researched the wrong object (Patinir's Antwerp
   autograph for the NGA follower panel; Macke's Karlsruhe twin for the NGA Saltzman canvas).
   The site's own data already carries the answer — prep passes the plate SOURCE and, where
   known, accession/IIIF id into the pre file, and the tour's identification duty (§1 ruling 3)
   starts from it.
4. **TWO-VERSION PIN.** Where near-twin versions of a composition exist, every exhibition/
   provenance claim must attach to THIS object; sister-version facts do not transfer (the
   Herbstsalon case — asserted for Karlsruhe's version, unprovable for ours, de-asserted).
5. **Box fixes are made against the FULL plate, never the overview thumbnail.** The Rouen
   blue-shadow box failed three overview-estimated fixes and passed the one full-image fix.
   Diffuse-colour features (shadow zones, haze) are the known hard class.
6. **The you-gate matches shipped practice: PERSON-ADDRESS only.** 152 of 389 shipped tours use
   generic instructional you on non-sure works; the mechanical gate flags "you saw/met/stood/
   visited" forms against seenConfidence, not every \bformyou\b.
7. **Wave shape: one Opus per artwork holds; the hook agent MAY be continued** (SendMessage)
   to write the fused Info once the Interpretation lands — same cascade, fewer launches. No
   cross-work batching of drafting agents. *(Wave-1 practice note: agent continuation is NOT
   available in the current harness — the fused Info is written by a fresh one-Opus-per-work
   agent fed the hook + interp files. Same cost shape, same one-per-artwork law.)*

#### ⚙ RULED 2026-08-30 — THE FINAL SEAL (Fuad, after wave 1, `.dtmp/tourwave1-hires/`)

Every tour/read wave ends with a mandatory **Fable seal** before anything is presented for
merge — a whole-batch human-style read of every artifact, distinct from (and after) the
mechanical gates. It exists because wave 1 proved two failure classes survive every regex:

1. **Tic migration.** The cover-family regex was evaded by the softened form "Cover the X
   and…", which reached EIGHT of fifteen tours before a batch-as-one-text read caught it.
   Regexes chase wording; the seal reads the batch whole and hunts any repeated *rhetorical
   move* (the batch is allowed one natural use; repeats get varied by a corrective agent,
   each replacement a distinct construction).
2. **Factual noise.** Old works carry noisy research, and drafters produce errors no gate
   sees: a wrong exhibition count that contradicted the tour's OWN research LOG (Durand-Ruel
   "thirty"→twenty), a painting "carved" (The Talisman), a press illustration called a
   photograph, an oil called a sheet, an invented detail in a companion work (figs in the
   Met Merienda). The seal cross-checks every load-bearing number/title/medium/date in the
   final text against the artifact's own flags/LOGs and the sealer's knowledge; genuine
   doubts go to ONE bundled Opus web verifier per wave (wave 1: 3 doubts → 2 fixes, 1
   confirmed). Sister-version bleed, medium mislabels, and drafter-contradicts-own-LOG are
   the known classes.

Plus **polish**: reviewer-speak leaking into reader-facing prose ("the reading should be
tied to that canvas") and dangling references (a "polished copper" never established) are
seal-stage deletions. Seal fixes are verdict-fixes — minimal, mechanical, re-gated after
application. Only a sealed batch is printed for Fuad's merge verdict.

#### ⚙ RULED 2026-08-30 — WAVE-2 HARDENING (after the 20-work wave, `.dtmp/tourwave2-hires/`)

Gate verdict after three batches (pilot 10 / wave-1 15 / wave-2 20): **form-level gates are
solved** — counts, bands, boxes, opener repeats, beside metadata, 4-gram independence all
catch reliably when actually run. **Factual accuracy is carried by two stages only**: the
hook verification (wave 2: ~65 corrections on deep-canon works — sitter maps, inverted
readings, wrong media, wrong attributions of anecdotes) and the FINAL SEAL (wave 2: 5 more
catches AFTER all green gates). The hardening below mechanizes the seal's most repeatable
catches so the seal can concentrate on knowledge checks:

1. **LOG-ECHO SWEEP (new mandatory stage, mechanical).** Both waves shipped prose that
   contradicted its own correction LOG ("around thirty" vs the LOG's ~20; "the fallen
   birch" after the birch was corrected away). Fix: every back-edit agent must ALSO write
   `dropped_<id>.txt` — one line per term/number its corrections removed ("birch",
   "thirty", "photograph", "carved", "mahlstick"). `logecho.js` then greps every artifact
   of that work for its dropped terms; any hit fails the gate. Runs after back-edits and
   again after every later text-touching stage.
2. **CROSS-TOUR PHRASE SCAN (qc2 addition, mechanical).** Tics morph past family regexes
   (wave 1: "Cover the X and…" ×8; wave 2: three removal-proofs, two tours independently
   coining "human yardstick"). qc2 now lists every content-bearing 4-gram that appears in
   2+ tours of the batch; the sealer reviews the (short) list. Regexes chase wording — the
   cross-tour scan catches the MOVE.
3. **COMPANION GROUNDING for besides.** The riskiest surviving claim class is a beside
   describing its COMPANION from model memory (a "mahlstick" that is a cane; figs that are
   not in the Merienda). Fix: `build-beside-candidates.js` now appends the companion's own
   shipped Info text to each candidate row where one exists — drafters ground companion
   claims in shipped text, and the seal verifier bundle MUST include every concrete
   companion-content claim that has no shipped-text support.
4. **DIFFUSE-DARK BOX RULE.** Low-contrast features (shadow zones, dark fur, haze) are the
   proven hard crop class (Rouen shadow ×4 rounds, Rembrandt lapel ×3). After TWO failed
   fix rounds: widen the box to safely contain the region AND re-truth the stop body so it
   does not over-promise what the crop shows. No third precision round.
5. **INFO HOOK CLASS.** Provenance/dealer-chain/collection-gift openings are the weakest
   hook class and brush the no-venue rule (3 rewritten at wave-2 seal). The fuse prompt
   bans them: hooks come from making-circumstance, biography, technique, reception.
6. **INTERP REUSE GATE is standing.** Sonnet now drafts in-band first pass but copies tour
   phrasing (wave 2: 17/20 over the ≤2 shared-4-gram cap). The interp gate (count + 4-gram
   vs tour) is as mandatory as the count gate; expect an Opus de-gram pass.

**THE SEAL IS A ROLE, NOT A MODEL.** Any strong model (Opus included) runs it, with two
constraints: the sealer is the orchestrator, never one of the wave's own drafters; and the
seal produces a written ledger — per class (tic repetition / LOG contradiction / sister-
version bleed / medium-attribution error / companion claims / polish), either the catches
or an explicit "checked, none found". Doubts go to ONE bundled web verifier per wave;
verify-the-correction applies (two wave-2 "errors" — the Bernard title, the Maddalena
pendant — were correct on checking; fix nothing without a source). Whole-batch reading
uses stripped dumps (prose only, no coords) — the proven token shape.

#### ⚙ DEVIATIONS LEDGER — what production actually did that the rules above do not say
*(Fuad, 2026-08-30: "make sure that any deviations from methodology are documented." Every
item here is a real departure taken during the pilot/wave-1/2/3 runs. Anything listed as
ADOPTED is now part of the method; anything listed as EXCEPTION must be re-justified each
time it recurs.)*

1. **Agent continuation is unavailable — fused Infos use fresh agents. ADOPTED.** Ruling 7
   permits continuing the hook agent via SendMessage; that tool does not exist in this
   harness (agent outputs advertise it; it cannot be called). Every wave has instead used a
   fresh one-Opus-per-work fuse agent fed the hook + interp files. Same cost shape, same
   one-per-artwork law, but the fuse agent does NOT carry the hook agent's reasoning — which
   is why the fuse prompt must restate the hook's binding verdicts explicitly.
2. **The seal was delegated in part (wave 3). EXCEPTION, and the shape that worked.** The
   rule says the orchestrator seals. At 20 works × ~8 stops the tour layer exceeded what the
   orchestrator could read whole in one context. Wave 3 therefore split it: the orchestrator
   read the whole Info/Interpretation/beside layer itself and adjudicated everything, while
   TWO fresh **seal assistants** — non-drafters, read-only, forbidden to edit — read ten
   tours each against the six named classes and reported findings for the orchestrator to
   rule on. This is allowed only under those conditions (non-drafter, read-only, reports
   never auto-applied, "checked, none found" still required per class). It found ~55 items
   the mechanical gates could not. It also produced FALSE positives that the bundled verifier
   overturned, which is why nothing a seal assistant reports may be fixed without the
   orchestrator's ruling.
3. **Image adjudication mini-stage. ADOPTED.** Fable never opens plates (token law), but
   twice a load-bearing dispute could only be settled by looking: Gauguin's field colour
   (tour said sulphur yellow, museum said lemon-lime; 6 dependent passages) and Pollock's
   line geometry (tour said converging wedge, museum said parallel/three zones). Both were
   settled by a single-purpose subagent that reads ONLY the plate and answers ONLY the
   disputed question in 2–3 sentences. Cheap, decisive, and it keeps the orchestrator out of
   the images. Use it whenever a hook and a tour disagree about what is visibly there.
4. **QC agents are batched; drafting agents are not. ADOPTED (clarification).** "One Opus per
   artwork" governs DRAFTING (tour, hook, fuse, beside). Crop QC, back-edits, de-gram passes,
   trims and seal assistants are review labour and are batched 4–5 works per agent. Wave 3
   ran crop QC 4×5 and back-edits 4×5 with no loss.
5. **Works that already ship an Info are AUGMENTED, never overwritten. ADOPTED.** Wave 3's
   Streeton (and wave 4's Seurat) already carry an approved `about`. The merge must add
   `deep` + `deepBy` while proving the shipped `about` byte-identical; `merge-reads-w*.js`
   does this by brace-matching the entry. A naive `\n}` anchor silently inserted at the
   store's closing brace instead — art-about.js was corrupted, the byte-identity proof caught
   it, and the file was reverted and re-merged. The alternative Info drafted for such a work
   is retained but NOT applied without a separate explicit verdict.
6. **Instrument fixes made mid-flight. ADOPTED.** (a) `logecho.js` accepts a `tour:` prefix
   scoping a dropped term to the tour artifact only — needed because artist names dropped
   from a tour (Whistler, as an unsupported influence claim) are legitimately reintroduced by
   a beside naming an actual canvas by that artist. (b) `check-besides.js`'s COLLECTION-COUNT
   regex was tightened: the old `/the only/` flagged "the only adult present" inside a
   picture, which is legal; it now matches only counting of the CANVAS collection.
   (c) `prep.js` falls back to the hi-res record's `img` when the canon row has none (NGA
   IIIF-only works). The wave-3 workshop is the canonical instrument set to copy forward.
7. **Cross-tour scan timing. CHANGED for wave 4.** It was introduced as a seal-stage check.
   Wave 3 proved that too late: four rhetorical moves reached 20/20 tours and needed two
   whole de-convergence agents to unwind. From wave 4 it runs immediately after the first
   qc2, while the tours are still cheap to vary.
8. **Batch size grew past the pilot's shape. NOTED.** The pilot ruled waves of 10; production
   has run 15 and then 20 twice. The gates scale, but seal load scales worse than linearly —
   wave 3 needed 7 fix agents post-seal. 20 is the current practical ceiling for one
   orchestrator context.
9. *[Superseded for new work, 2026-09-24: from mv 6, Interpretations are drafted on Opus 5.5 by the merged
   reads agent. See §2.]* **Interpretations are drafted by Sonnet, not Opus. ADOPTED (standing).** §5b does not name
   models. Sonnet drafts interps in-band reliably; it reuses tour phrasing systematically
   (wave 2: 17/20, wave 3: 18/20 over cap) and an Opus de-gram pass is now an expected stage,
   not an exception.

#### ⚠ Open — does the Interpretation still ride the ratio? ⚙ ANSWERED ABOVE (2026-08-30) — kept for the record

With the Info pinned at 32–38, the ratio stops being an independent constraint: **3× of 32–38 is
96–114, which is §5c's 95–115 band.** The two rules now say the same thing, so nothing is at
stake between them. The live question is only whether the *Interpretation* flexes with substance.

- **For flexing.** The argument that pins the Info does NOT transfer. The Info is bounded by its
  JOB — a doorway is one breath — whereas nothing about "a reading" implies 115 words; that band
  was measured off two exemplars, not derived from function. §3 already rules that a multi-facet
  work synthesises several readings and *"Longer is fine"* (Fuad 2026-08-05, never retired), and
  §4 makes the count *"a TARGET, not a gate."* On that reading the Interpretation belongs to the
  depth layer and inherits the proportionality.
- **Against flexing.** The 3:1 was measured against the two reads Fuad NAMES as the bar, and 223
  pairs were re-cut to it. The defect it fixed was the tiers reading as *"two essays about one
  painting rather than a hook and a reading"* — which is precisely what substance-driven flex
  reintroduces. And his clarification names **the study** as where we delve deeper; the
  Interpretation renders on the artwork page, not in the tour, so a strict reading excludes it.
- **What needs deciding is one word:** whether *"the study"* means the tour only, or the whole
  depth layer beneath the Info. Nothing on record settles that, which is why this is not ruled.

⚙ **The measured fact, correctly re-read.** On the Adler the ratio fell **3.14 → 2.17** when the
Info grew 36 → 52 and `deep` stayed at 113w. Under the corrected rule that is **not evidence
against the ratio** — it is the arithmetic of the exception. The Info left the band; the
Interpretation did nothing wrong. Recompute against an in-band Info and the pair sits at 3.14,
i.e. normal. **The Adler is the only corpus point where the ratio looks broken, and it looks
broken for a reason that is now closed.**

**Until Fuad calls it, the default is the reversible one:** hold the Interpretation at 95–115 —
where the ratio and the band coincide anyway — and let §4's target-not-gate absorb a genuinely
multi-facet overrun case by case. **Do not write a second, wider Interpretation band.**

⚠ Superseded, kept for the record — the open item this closes: *is §5c's 32–38w Info band too
tight when the work carries real substance? … Needs Fuad's verdict, one of: (a) the band holds
and overruns are per-work authorisations only, (b) a second, wider band for works that carry
substance, with the ratio recomputed, (c) the ratio is retired as a rule and the bands stand
alone.* **Answered (a).** Consequently the *"40 words or fewer are left alone"* line at §5c is
calibrated to a band that did not move, and so it does **not** move either. The disposition of
the Adler's remaining facts is at
`.dtmp/tourqc-pass/adler-backedit-STAGED-2026-08-25-v2.json`.

**Study tour → Interpretation → Info.** Work flows downhill; each stage distils the one
above. Verified against the corpus: all 21 works in the about21 batch had tours first, and
the derivation is visible — Hodler's tour `craft` opens "Parallelism, in Hodler's own use of
the word, is not symmetry but repetition… Here it runs at three scales", and the
Interpretation compresses exactly that, pulling its remaining detail from the stops.

**Consequence: the Interpretation tier can never exceed the tour tier.** Tours are the
ceiling. To grow Interpretations, tour more works first. Never write a paired read from an
Info line alone — that error produced the discarded Orsay drafts of 2026-08-13.

## 2. Model split (settled by direct A/B — do not re-litigate)

| Stage | Model | Shape |
|---|---|---|
| Study tour | **Opus**, one agent per work | from the image; facts + anchored boxes |
| Interpretation | **Sonnet, ONE agent per artwork** | from the tour; interpretive voice |
| Info | distilled from the Interpretation | hook-first, facts web-verified |

Fuad's verdict, 2026-08-05, same six works through both models: *"opus feels very mechanical
compared to sonnet which I prefer."* Sonnet is the `deep` voice. Opus keeps the tour layer.

**From wave 72 (mv 6.1) the writer is Opus 5.5 and the looker Opus 5.6 (STUDY_SPEC, "mv 6.1"): the Interpretation, Info and `beside` are
written on 5.5, credit `by: "Opus 5.5"`. In the paragraph below `canvas-opus` now means the 5.6 looker.**
**Opus means Opus 5.5 (Fuad 2026-09-24).** Every Opus stage runs as the `canvas-opus` agent type,
which is pinned to `claude-opus-5-5`: tours, hook/eye/research passes, crop QC, lens sweeps,
repairs, fused Infos, de-gram and trim passes, and verifiers. Do not pass a per-call `model`,
since it overrides the pin. After each wave, audit with `rotation/tools/check-subagent-models.py`
before merging. New Opus credits read `by: "Opus 5.5"`. **Interpretations are Opus 5.5 too**
(Fuad 2026-09-24). Since mv 5 they have been written by the one merged Interpretation + Info agent per work,
and from mv 6 that agent is `canvas-opus`. The 08-05 Sonnet-voice verdict above and item 9 of the deviations ledger
describe earlier waves and no longer govern new work. Sonnet keeps the non-drafting jobs the
mv-5 model split gives it (builders, pools, gates, merge dry runs).

**ONE SONNET AGENT PER ARTWORK** (Fuad 2026-08-13, tightening the earlier swarm rule). The
original instruction was "do a swarm instead of just one subagent" (2026-07-30) because one
agent handling ~10 works in a row drifts into sameness — repeated openers, repeated rhythm,
thinner attention per work. Splitting 2–4 ways reduced that; **one agent per work removes it
entirely** and gives each read full attention. An N-work batch = N Sonnet agents, phased in
waves of ~5 to avoid launching a dozen at once.

**Agents still do not self-coordinate: cross-check openers across the whole batch
afterwards** (a Sonnet run repeated "What" and needed a seal). This is now the main residual
risk of the per-work model and is a mandatory QC step, not an optional one.

## 3. The unit of decision is THE READ, not the model

Triage each work before drafting:

- **Single-crux** — the models converge on one reading. Keep one tight crux-first read
  (~150–170w). Opus won these in A/B (Seurat = frozen system, Cézanne = flicker) by leading
  with the crux.
- **Multi-facet** — the models diverge, which is the signal that the work supports several
  readings. **Synthesize** them under one unifying idea, showing each as a facet. Longer is
  fine. Sonnet won the genuinely multi-facet case (Great Wave), where breadth is earned.

**⚠ Encapsulate the whole work — never cherry-pick** (Fuad 2026-08-05). The Milkmaid carries
four readings (humble subject elevated, the ultramarine wager, arrested time with only the
milk moving, the miraculous bare wall); the shipped read holds all four under "total
attention as reverence" (b2d9ff3). It took three passes: draft 1 drifted by duplicating the
Info, draft 2 over-corrected by isolating one facet, draft 3 synthesized. **This overrides
the old don't-repeat-the-Info rule** — the Info is only a compact orienting hook, so the
Interpretation MAY re-touch its angle as one facet. Capturing the work beats avoiding
overlap. (Cherry-pick risk is specific to interpretively rich works; single-crux works are
already whole with one thesis.)

## 4. Drafting brief — Sonnet voice, Opus discipline

Shared brief for the drafters. Distil from the tour's **about / craft / context** lenses
(plus stops as needed): **no new facts, no re-verification — the tour is already verified.**

**~~TOUR-ONLY SOURCING~~ — SUPERSEDED 2026-08-24. THE FENCE IS DOWN.** The deep tier MAY carry
story, biography, scandal, what happened to the picture afterwards. Tour-only sourcing is what
starved it: the Info above had already spent the story, so the deep was left with
thesis-and-proof prose. Job files now carry canon row + tour + the current Info + current deep.
The 2026-08-14 laundering worry is answered by the caption-Info rule instead — a 35-word Info has
almost nothing to launder. The superseded rule read: The tour is the ONLY fact source for an
Interpretation. The existing Info, the `web` field, and canon prose are NOT sources — do not
even hand them to drafters as "context": a d2 drafter laundered an existing-Info fact (the
Samson AI-study line) into a deep read that way. Job files for drafters should carry the
canon row + tour and nothing else.

- **Length — SUPERSEDED 2026-08-24. Target 95–115 words, against an Info of 32–38: roughly 3:1.**
  Sourced to Fuad naming *Woman with a Parasol* and *Szał Uniesień* as the bar. Measured: those
  two run 32w/95w at 3.0×; the corpus had drifted to 90w/168w at 1.9×, at which point the tiers
  read as two essays about one painting rather than a hook and a reading. **The count is a
  TARGET, not a gate** — QC judges whether an overrun buys anything; cut restatement and
  scaffolding, keep material, never pad up to it. The superseded band read:
- Length (Fuad 2026-08-14; tightened 2026-08-23 — "a bit elongated... not all but many"):
  **target ~130–150** in the brief — drafts inflate past any target, so aim low. At QC:
  **<180 ships as-is; ≥180 gets a trim-first look; >240 always trimmed.** Trims must never
  cost a concrete anchor (a date, an exhibition, a named detail) — losing one is always a
  downgrade; cut restatement, not material.
- One evocative paragraph. **Lead with the unifying idea** (rich works) or **the single
  crux** (settled works) — the best line goes FIRST.
- BANNED openers: framing-fact ("Among roughly eighty…"), theory-first ("X had absorbed the
  theory…"), "What…", "This painting…", the artist's name. Vary the opener.
- No exclamation marks (corpus: 0/110). No quotation marks (corpus: 0/110). No
  masterpiece talk. Second person IS allowed — 36% of the shipped corpus uses you/your;
  an earlier ban here was unsourced and struck 2026-08-14 per Fuad.
- Do not back-load the payoff (Sonnet's habitual failure).
- **De-boilerplate recurring formulas** (Fuad 2026-08-14): when a construction keeps coming
  back across a batch ("X is the (real/whole) subject", "X is the argument"), recast those
  instances as direct statements — same anti-convergence logic as the opener seal. This is
  a QC fix on repeats, not a ban on any single natural use.

**FUSE for best-of-both** where two drafts each have something: keep the winner's spine,
graft the other's sharpest insight (Impression = Sonnet synthesis rebuilt around the prior
read's tonal trick, be8369a). A fuller synthesis that DROPS a shorter read's killer line is
a downgrade.

## 5. Info distillation

Distilled from the finished Interpretation. One sentence, or two short ones — ~~the about21
reference batch runs **35–49 words (average 41)**; match it.~~ **⛔ The count here is SUPERSEDED
2026-08-25 — §5c's 32–38w is the band, affirmed as a constraint.** It leads with a **hook** (the
fact or image that pulls a reader in — who the sitter actually was, what the place is, the
one compositional decision) and carries the identification.

**Every fact in the hook is web-verified.** This pass is where canon errors surface — the
campaign caught A Burial at Ornans 1841 → 1850 and The Painter's Studio 1850 → 1855. Fix the
canon row in the same commit.

**The Info re-words, never re-uses** (Fuad verdict 2026-08-14; measurement: the first
30-work distil wave lifted Interpretation sentences verbatim, up to 14 shared 4-grams).
Before merge, check 4-gram overlap of the Info against that work's `deep`: identification
and fixed fact-phrasings (names, dates, prices, measurements) are exempt; descriptive
sentence reuse is a redraft.

### 5b. The fused Info — CURRENT METHODOLOGY (Fuad, coined 2026-08-15)

The pipeline per work: ~~**study tour → hook-Info (background, facts web-verified) →
Interpretation (tour-only sourcing) → distil-Info (from the Interpretation) → ONE fused
Info** replacing both.~~ **SUPERSEDED — the distil-Info is dropped (§1 ruling 2) and a
back-edit of the tour is inserted after the hook-Info (§1, 2026-08-25). Current chain:
study tour → hook-Info → ⇄ back-edit the tour → Interpretation → ONE fused Info.** For new
works, fuse at writing time — background hook + at most one crux — instead of shipping two
Infos and merging later.

The fused Info (all rulings 2026-08-14/15, tested on a 6-work sample then 33-work rollout):
- **Background/impact first** — the story is what a glancing reader wants ("what they'll be
  interested in: Background"). Anecdotes, names, dates, prices are the material; quotes keep
  their quotation marks.
  **~~Every hook fact survives~~ — SUPERSEDED 2026-08-25 (Fuad, §1 *THE INFO SELECTS, THE
  TOUR KEEPS*).** Kept here because the wrong turn is part of the record. It was written when
  the Info ran 44–74 words; §5c's 32–38w caption made it arithmetically impossible, and the
  w8 Adler cascade is the specimen — a hook carrying eight verified facts against a shipped
  Info holding two. **The Info now SELECTS**, and what it drops is carried by the study tour
  via the step-2b back-edit. Where two facts are both doorway-worthy and only one fits:
  **the fact about the object beats the fact about the artist.**
- **No visual walkthrough** — describing what's on the painting is the Interpretation's job.
- **No venue line, no title restatement** — the UI shows both. Identify via artist + year
  woven in ("Courbet's 1850 canvas…").
- **Crux line OPTIONAL** — at most one, and only a concrete, specific observation
  ("betrayal takes the shape of tenderness"; the oranges as the only saturated colour).
  Editorial commentary ("a century of unease") is the fluff class — end on facts instead.
- **~~Length free — whatever the facts need~~ (shipped batch runs ~44–74 words). ⛔ SUPERSEDED
  2026-08-25 — §5c's 32–38w band governs and is a CONSTRAINT that substance does not relax**
  (§1, *SPACE IS PROPORTIONAL TO SUBSTANCE*). Kept struck because this line is the one a drafter
  reaches for when the facts overflow, and it says the opposite of the rule. What the facts need
  beyond 38 words goes into the tour via ⇄ step 2b.
- Canon dates win over legacy hook text. No facts from outside tour/hook/Interpretation.
- **No home-collection, acquisition or bequest lines** (Fuad 2026-08-22 ×2: '"Its home is
  Stockholm's Nationalmuseum" — we already include location', and '"came to France with the
  Walter-Guillaume collection" and bequest stuff shouldn't cut through either'). The UI carries
  the venue; ownership mechanics — who bequeathed, what fund bought, what inventory number —
  never earn their words. Provenance survives ONLY as a genuine event-story (the Cartoon's 1962
  public appeal and 1987 shotgun attack). The Turner Bequest register is read as the works'
  BIOGRAPHY (unexhibited, found in the studio, given to the nation), not ownership — it stays.
- **A short honest read beats a padded one** (Fuad 2026-08-22, wave-1 QC: three Nordic reads
  shipped generic artist-bio filler because no work-specific fact had surfaced). When research
  yields no distinguishing fact, write two tight sentences — never inflate with genre boilerplate.
- **THE WORK IS THE SUBJECT — the paste test** (Fuad 2026-08-22, wave-2 QC: a Boldini read
  "says everything but anything about the artwork itself"). A read that could be pasted under a
  different work by the same artist FAILS. At least one load-bearing sentence must be about THIS
  object — its subject, scale, medium, series membership, making or cataloguing circumstances.
  **(2026-10-22: this anchor list is a FLOOR — series membership and cataloguing circumstances
  anchor an Info only for a record-thin work where nothing richer verifies; a story-rich work may
  not anchor on them. See THE INFO-DRIFT RULINGS at the end of this spec.)**
  Artist biography is scaffolding around that anchor, never the building. When nothing
  work-specific verifies beyond subject + date, the short form anchors on exactly those.
- **The image-look economics** (Fuad 2026-08-22: "OCR is expensive — if you're looking at the
  image, you should move onto doing the tour and deep reads; otherwise it makes no sense to
  spend the tokens on an info paragraph. But first Opus should work extra hard to find publicly
  existing information"). The ladder is: (1) research HARD — the per-painting agent's fetch
  budget rises and multiple languages/museum catalogues are in scope; (2) if work-specific facts
  surface, the Info ships on them, no image needed; (3) if research genuinely exhausts, do NOT
  view the image for an Info alone — route the work into PAIRED PRODUCTION (§8): the one
  image-look then feeds tour + Interpretation + fused Info together, amortised. Viewing an
  image to write only an Info paragraph is a spec violation on cost grounds.
- **Batch-production note** (Fuad 2026-08-22): scale waves run **one research subagent per
  painting**, not per slice — ten works per agent produced template-feel: six near-identical
  Bequest backstories and dimension-line tails on eight of ten reads. Per-work agents cannot
  converge on a template; the assembly QC still cross-checks openers corpus-wide.

The `web:` tier and Web button existed for one day (2026-08-14) and were retired by this
fusion — superseded hooks live in git history, their facts inside the fused Infos.

## 5c. The caption Info and the two-tier contract — CURRENT (Fuad, 2026-08-24)

Measured against the two reads Fuad names as the bar, *Woman with a Parasol* and *Szał
Uniesień*: **Info 32w / deep 95w, a 3:1 ratio.** The corpus had drifted to 90w/168w at 1.9:1.
223 pairs were re-cut to the proportion and 142 Interpretations written fresh from existing
tours; the working instrument is `.dtmp/recut-sweep/BRIEF.md`, kept current.

**The Info is one breath — 32–38 words.** Who or what is in front of you, the date, and the ONE
fact that makes a stranger want to look. Everything else moves down into the deep. A fragment
with an em-dash is the house form; both exemplars are exactly that.

⛔ **THE BAND IS A CONSTRAINT, AND SUBSTANCE DOES NOT RELAX IT — AFFIRMED 2026-08-25** (Fuad:
*"I'd still prefer infos tight, though but we can delve deeper in the study to explore more
angles etc."*). A work that carries more verified, unpackable material does **not** earn a wider
Info. The reason, recorded here so it is not re-litigated: **the Info's job is to answer *what am
I looking at* to someone who knows nothing, and its value comes from being one breath. More facts
do not buy more doorway.** A doorway that grows to accommodate substance stops being a doorway.
The surplus has somewhere to go and it is not here — it goes into the study tour via the §1
back-edit (⇄ step 2b), which that ruling makes the PRIMARY route, not a fallback. **Space is
proportional to substance everywhere else in the system; the Info is the exception, by design.**
Full ruling, the Adler exception and the reassessment of the 3× ratio: §1, *SPACE IS PROPORTIONAL
TO SUBSTANCE*.

**Infos of 40 words or fewer are left alone — but read and fact-checked, not copied blind.** A
pilot passed through an Info dating L'Absinthe to 1876 against a canon row saying 1875, and a
Turner Info saying 1834 against a row saying 1837. Flag conflicts in a `note`, never pass them.

**NEVER WRITE THE LOCATION**, in either tier. No venue, no "its home is", no "you saw it at X"
— the viewer already shows where the work lives. **This beats the leave-alone rule**: a short
Info that names a museum gets the clause struck (Arlequin, ruled 2026-08-24). A venue survives
only when it carries an observation that is not the address — a genuine event-story (the 1914
suffragette attack on the Rokeby Venus), where a painter studied, or the work's own subject.
NOTE the trap: the brief once permitted "you saw it at X" for `sure` works while also banning
locations. Opus resolved the contradiction correctly by instinct; Sonnet took it literally and
**7 of 18 reads in one wave ended on a venue**. A known contradiction in an instruction is a
defect with a delay on it.

**THE TIERS MUST NOT COVER THE SAME GROUND — DEEPEN, NEVER RE-NAME.** If the Info owns a fact,
the deep may return to it only by going further into it. The failure: David's *Napoleon*, whose
Info gave "the clock past four, the candle burnt to nothing, a document lettered CODE" and whose
deep opened by naming all three again. The pass: *Woman with a Parasol*, where both tiers carry
the light-off-the-grass fact and the deep cashes it out — "there is almost no actual white."

**The measure, and why it is NOT a gate.** Share of the Info's distinctive words reappearing in
the deep: corpus mean 19%, healthy under 25%. But the highest score in the entire corpus, **58%,
belongs to *Woman with a Parasol*** — the exemplar. A threshold would condemn the best pair we
have. Treat a high score as a prompt to look, then judge the only question that matters: does
the deep deepen the shared fact or merely repeat it? **The §5 4-gram test cannot see this at
all** — it flagged 0 of the 8 works the word-share measure caught, because re-telling in fresh
wording shares no 4-grams.

*[Earlier-wave rule; from mv 6 both tiers are Opus 5.5, see §2.]* **Model (Fuad 2026-08-24): Sonnet drafts Interpretations, Opus trims afterwards where they
overrun.** Badge `deepBy: "Sonnet 4.6"` — the read stays substantially Sonnet's. Where Opus
re-cut both tiers wholesale, the pair carries `by: "Opus 4.8"` and no `deepBy`.

### TESTED AND REJECTED 2026-08-24 — the making quota. Do not re-run.

A pass read Fuad's note that "the interpretations at times get into very descriptive motions" as
*every read owes a technique layer*, measured the legacy reads at 52% making-content, set that as
a bar and rewrote 15 reads to it. **All 15 rejected.** They bought technique by spending
anecdotes — the 'degas' scratched in the marble, the Cézanne its owner had already swapped for a
snow scene, the university shut three years later — and each grew ~15 words. Fuad: *"I don't
think the new ones are actually better - I did like the background stories and anecdotes and I
preferred the tighter versions."* Evidence kept at
`.dtmp/_rejected/making-patch-REJECTED-2026-08-24/`. **Do not reintroduce a making-share target.**

What the note actually meant is narrower: cut aimless description of **what is depicted** — this
at the left, that behind it — which never says why we are being shown it. Technique earns its
place when it IS the point (the Milkmaid's ultramarine, a pigment dearer than gold spent on a
servant's apron), not as a quota.

### A structural finding, not a rule

38% of swept reads ended on the same material as their tour's LAST STOP. The tour is organised
by region and flies the eye from area to area; the Interpretation is organised by an idea.
Choose the last line because it is the hardest thing you have, not because it is where the tour
stopped.

## 6. QC and merge

1. **Fact-check every specific against the tour — including fusions and swaps.** Grep the
   tour blob for each named fact/date before commit (a fusion agent once introduced "Louis
   Leroy"; it happened to be tour-grounded, but it was not verified at the time).
2. **Cross-check openers** across the swarm's output; seal repeats.
3. `seenConfidence` governs person-address exactly as in STUDY_SPEC.md — "you saw/met this"
   only for canon-`sure`; `probably`/`unsure` get institutional phrasing.
4. **Badge honestly** — see below.
5. **Merge insertion-only** (insert `deep:` + `deepBy:` before `by:`) with a vm round-trip
   byte-identity proof: every untouched entry identical, count delta equals batch size.
5b. **If anything in the batch carries `refs`, run `node .dtmp/tourqc-pass/validate-refs.js`**
   — before apply against the plan file, and again after merge. It exits non-zero on
   BAD ID / NOT FOUND / AMBIGUOUS / SELF / SHAPE and **gates the batch**. See §11.
6. **Print both tiers for Fuad's verdict — nothing merges unapproved.**

## 7. Badging (there is a real mechanism, not a convention)

`by` is ONE entry-level field rendered "via {by}" under BOTH tiers (canvas-app.jsx, two
render sites), so a Sonnet `deep` under an Opus Info cannot reuse it. A per-tier **`deepBy`**
field was added for this (commit a67c492); both sites resolve
`(tier === "deep" && X.deepBy) ? X.deepBy : (X.by || "Fable")`.

- Opus Info + Sonnet Interpretation → `by: "Opus 4.8"`, `deepBy: "Sonnet 4.6"`.
- Both tiers Sonnet (work had no prior Info) → `by: "Sonnet 4.6"`, no `deepBy`.
- Never launder a Sonnet read under the Opus badge.
- From mv 6 (2026-09-24): both tiers are drafted on Opus 5.5 → `by: "Opus 5.5"`, no `deepBy`. The
  credit names the model the transcripts show actually ran, which `check-subagent-models.py` reports.

## 8. Two production modes (do not conflate)

- **Paired production** (the cascade above) — flagship / recently-toured works, both tiers
  together. 101 works.
- **Bulk Info campaign** — seven hook-first waves shipped `Info-only entries (about +
  by:"Opus 4.8", no deep)` to reach full coverage of the imaged canon (45 → 622). Authored
  directly, hook first, facts verified; never distilled from an Interpretation because none
  existed. This is why the corpus reads 623 Info against 101 Interpretations — the coverage
  campaign simply ran ahead of the paired production.

**Backfill queue:** the 210 works that HAVE a tour but no Interpretation. Run stage 2 on
those, then decide per work whether the campaign-era Info should be re-distilled from the new
Interpretation (usually yes — it was written without one). Works with neither tour nor
Interpretation need a tour first.

## 9. Rule governance (Fuad 2026-08-14 — binding)

**New rules are PROPOSED, never imposed.** Any addition, tightening, or hardening of this
spec must be flagged to Fuad as a proposal and get his explicit verdict before it is applied
to content. Every rule in this spec must cite its source — a dated Fuad ruling or a corpus
measurement. A rule that cannot be traced to one of those is not a rule; strike it.
(History: an unsourced second-person ban and a hardened word ceiling both reached shipped
content in August 2026 before being caught. This section exists so that cannot recur.)

## Coverage (2026-09-04, post wave 8)

**2,745 canon works · 539 study tours · 922 Infos · 535 Interpretations · 183 companions.**

Every Interpretation has an Info (0 exceptions). **Six tours have no Interpretation**, all of them
mv 1 and all predating the tour-first rule: `henry-fuseli-thor-battering-the-midgard-serpent`,
`maximilien-luce-morning-interior`, `bruno-liljefors-eider-ducks`, `teodor-axentowicz-ko-omyjka`,
`jozef-pankiewicz-dorozka-w-deszczu`, `unknown-s-once-majowe`. That is the whole backlog.

Companions by methodology band — **every band from mv 2 on is complete**:

| mv | tours | with companion |
|----|-------|----------------|
| 1 | 356 | 0 (predates the device) |
| 2 | 58 | 58 |
| 2.1 | 60 | 60 |
| 3 | 10 | 10 |
| 4 | 10 | 10 |
| 4.1 | 20 | 20 |
| 4.2 | 25 | 25 |

mv 4.1 sat at 0/20 for a while because wave 7's merge script asserted the ABSENCE of companions as a
passing condition — the spec had moved completeness to "end of wave" and the end of the wave never
came. **Companions now merge in-wave.** See §1 rules 7-12 for what waves 7 and 8 cost.

## Coverage (2026-08-24, post reshape + Interpretation backfill) — SUPERSEDED

**792 Infos · 365 Interpretations · 363 study tours**, against 1,956 canon works. Every
Interpretation has an Info; all but two have a tour (`monet-nympheas-orangerie` and
`leech-the-sunshade` predate the tour-first rule and are recorded exceptions). **"Tour but no
Interpretation" is 0** — the backfill queue is empty.

Info lengths after the reshape: 60% are captions (≤40w), 29% sit at 41–70w, 11% above, 3 over
110w. Re-cut pairs average 36w/111w at 3.1×; 51 shipped Interpretations still carry the old
shape (deeps averaging 135w) — the mild tail, jobs built at `.dtmp/recut-sweep/batch5.json`,
never run.

## Coverage (2026-08-23, post floored batches fl1–fl3 + liked trial lk1) — SUPERSEDED

772 Info (23 from the lk1 liked-works trial, research-first Opus drafts `by: "Opus 4.8"` —
approved as the template for larger liked batches) · 205 Interpretations (111 badged
`deepBy: "Sonnet 4.6"`) · 345 study tours
· floored depth: 30 of 174 fully cascaded (tour + Interpretation + fused Info); 91 floored
  works still tourless
· **192 artist reads (§10) — the eligible gap is ZERO** · **53 museum reads** (`museum_about.js`,
see PIPELINE.md; every museum with a met work is covered, 28 unvisited ones deferred)
(all QC'd — see QC_LEDGER.md). The `web` tier is retired (§5b). Backfill batches 1+2
(29 works) ran the full §5b pipeline with fused Infos `by: "Fable 5"`. Backfill queue:
142 works with a tour but no Interpretation. The Milkmaid pilot study gained its 6
anchored `deeper` chapters (Rijks provenance in the synthesis stop; c. 1660 dating
adopted museum-wide — canon, Info, tour context). Voice rule reaffirmed the hard way:
reads state facts, they never cite the label/source that supplied them (Fuad,
2026-08-15, on "the Rijksmuseum's own label makes the point exactly").

---

## 9b. The lean recipe (Fuad 2026-09-10, binding) — pointer

The stage, band and brief rules for the next cascade wave live in STUDY_SPEC.md under "mv 5 — the
lean recipe". Two of them reach this file directly: **Interpretation + Info + `beside` are drafted
by ONE agent per work**, and **no agent reads this spec** — each stage receives a ≤ 8 K-token brief
cut from it (§10 was extracted verbatim as `.dtmp/artistreads-0910/SPEC_S10.md` the same day, which
is the pattern). The one-home-per-fact rule applies across the Info, the Interpretation and the tour.

## 10. Artist reads (`art_artists.js`) — approved 2026-08-19

A third tier, sitting on the artist page under the compressed header. Two or three
sentences. **Not** a biography and **not** a summary of the collection.

**No cross-references here.** `art_artists.js` is `id → string`, so there is no object to hang
a sibling `refs` field on and §11 does not reach this tier. An artist read that names a work
names it as plain prose. (Changing that means changing the store's shape, which is a proposal
under §9, not a drafting decision.)

### What killed the first pilot

The first eight drafts were collection statistics rewritten as prose — "152 works, 83 met,
across eleven museums". Fuad's verdict was exact: *"The texts do not contain the style, how
or why those artists painted and they don't contain any hook whatsoever that would make them
interesting."* The numbers were already on screen as chips; restating them in sentences added
nothing and displaced the only thing prose can do.

### The shape that was approved

Three moves, in this order:

1. **How the work is made.** The physical fact — broken colour and no black; paint laid thick
   enough to catch raking light; separate dots left for the eye to combine. Something you
   could verify by standing in front of it.
2. **Why it is made that way.** The intent behind the method. Monet chasing the *envelope* of
   air rather than the haystack; Seurat putting painting on a scientific footing; Dahl
   refusing to idealise a landscape.
3. **A hook that reframes.** One concrete, verifiable fact that changes how the work reads —
   the late water lilies painted half-blind with cataracts; Rembrandt bankrupt in 1656 and
   painting better afterwards; Vermeer leaving thirty-four pictures and being forgotten for
   two centuries.

### The collection tie-back — only when it is real

A closing line connecting to Fuad's canon is **optional and evidence-gated**. Use it when the
connection explains something:

- Turner's bequest condition explains why nearly every Turner he has met is at Tate Britain.
- Dahl's cloud studies being private research explains why eight of his fifteen are drawings.
- Knud Baade trained under Dahl in Dresden — **the two Norwegians in the collection are
  teacher and student**, a link nothing in the metadata surfaces.

Do not manufacture one. An artist with three works and no star has no tie-back worth writing,
and padding is worse than silence.

### Rules carried over

- **Numbers only when they explain.** "Eight of your fifteen are drawings" earns its place
  because it follows from the biography; "42 works, 20 met" does not.
- Reads state facts, they never cite the label or source that supplied them (§9).
- Second person, matching the site's existing "works you haven't met".
- No title/venue restating — the chips above already carry both.

### Attribution is upstream of the gate (2026-08-21)

The gate counts works per `artistId`, so a broken attribution silently changes who qualifies.
Auditing it found three faults worth re-checking after any canon import:

- **The slug generator keys on the LAST TOKEN of a name.** Every "the Elder" collapsed to
  `elder` and every "the Younger" to `younger`, merging unrelated painters onto one page —
  Frans van Mieris sat on Bruegel's. `artists`, `lepaute` and `iii` are known surviving
  orphans (that last one slugged from a TITLE, because the work has no artist field).
- **The `unknown` catch-all collects named artists.** 51 works sat there; querying each work's
  own Wikidata qid for **P170 (creator)** recovered 33 of them. Klee's page had been showing 2 of
  his 11. Do this by query, never by reading the title.
- **Wikidata has migrated many labels from `en` to `mul`.** A label fetch with
  `languages=en` returns EMPTY while descriptions still resolve, which tempts you into naming
  the artist from the dates in the description. Q164720 reads "French painter (1900–1955)" and is
  Yves Tanguy, not who those dates suggest. Always fall back to `mul`.

An artist record may legitimately carry `qid: null` — Howard Thain has no Wikidata entity at
all. The UI guards on `a.qid` before drawing the Wikidata link, so null degrades cleanly and is
preferable to inventing a pseudo-qid.

### Coverage gate

Not all 554 artists. Write one where there is something to say: **≥3 works, OR a floored
work, OR an existing read**. Everything else keeps the bare Wikidata descriptor already shown
in the sub line.

### QC — runs by DEFAULT, as part of generating (Fuad 2026-08-19, binding)

**A batch of drafts is not finished until the fact-check has run.** Do not present drafts and
then offer to verify them — verification is a step in producing them, not a service afterwards.
Nothing goes to Fuad with "shall I QC these?" attached.

**Also disallowed: the unverifiable assertion.** Not every bad claim is a wrong fact. Chełmoński
"went home to a village, which cost him the market and suited him" contains no checkable error —
it contains a commercial claim nobody measured and an inner state nobody recorded. A sentence
that cannot in principle be verified cannot survive QC either, and it slips past a fact-checker
precisely because there is no fact to check. Motive, satisfaction, regret and "what it cost him"
are off limits unless the artist wrote it down.



These make confident factual claims about real people — attributions, dates, bequest terms,
illnesses, causes of death — and the hook rule in step 3 actively *rewards* the striking claim,
which is precisely where fluent prose invents. **No artist read merges unverified.**

**Procedure**

1. **Atomise.** Split each draft into its individual assertions. "Sold almost nothing while
   alive, wrote over 800 letters, and most of what you'd recognise came from the final two
   years" is three claims, not one, and they fail independently.
2. **Swarm.** Sonnet verifiers, batched by artist, one verdict per claim against the open web:
   CONFIRMED / WRONG / UNVERIFIABLE, with a correction where it is wrong.
3. **Second pass: check the claims yourself** (Fuad 2026-08-19, binding). Not "adjudicate the
   verifier" — go and look. Read the swarm's findings, then independently verify the ones that
   are load-bearing, surprising, or numeric. The verifier's confidence is not evidence, in
   either direction: one arguing from general knowledge loses to a specific source, and one
   that found no source has not proven a negative. This pass is where the Monet UV claim would
   have died before reaching Fuad instead of after.
4. **Loop if the pass changed anything** (Fuad 2026-08-19). A correction is new text, and new
   text has not been checked. So step 3 runs again over whatever step 3 just altered, and again
   after that, until a pass produces no changes. Two rounds is normal; a claim still moving on
   the third is telling you it is contested, and contested claims get cut rather than settled
   by another lap.

   This is not theoretical. Round one corrected Monet's cataracts to a UV story that collapsed
   under Fuad's question. Round two — checking the corrections rather than the drafts —
   overturned two more that the swarm had produced: Turner's bequest condition was "a gallery
   be built to house them", not "they stay together", and attributing the Schloss Immendorf
   fire to the SS is "believed", not established. Three of the bad facts in this batch came out
   of the FACT-CHECKING, not the drafting.

5. **Print only the genuine unsures.** Confirmations do not need Fuad's attention.

**Known limit of this pass.** It is only as good as the choice of what to re-check — the
load-bearing, the surprising and the numeric get looked at. A claim that is both wrong and
boring can still survive. Round-tripping every sentence is the only complete answer and is not
worth its cost; knowing that is the point of writing the limit down.

**Failure modes, ranked by how plausible they look**

- **Numbers that sound right.** "About eighty self-portraits", "over 800 letters", "thirty-four
  paintings" — round, quotable, and exactly the shape of a half-remembered figure.
- **Attractive anecdotes.** Turner lashed to a mast; Rodin accused of casting from life. Some
  are documented, some are studio legend repeated until it hardened. Legend is usable only if
  the read says it is legend.
- **Causal claims.** "Cataracts explain the late colour"; "arthritis meant the brush was
  strapped to his hand". The condition is often documented while the causal link is contested.
- **Turning-point dates.** Bankruptcy years, first exhibitions, rejections.

**Resolution rule.** Cut rather than soften. A hook that has to be hedged into "is said to
have" was not a hook worth having — hedging is how an unverified claim survives QC.

**A CUT LEAVES A HOLE — GO AND FILL IT** (Fuad approved 2026-08-20). The resolution rule above
has a bias that took a whole batch to notice. Hooks *are* the striking claims, so they are
disproportionately what fails verification — which means a heavily-QC'd batch drifts towards
safe and flat, and the drift is invisible because every surviving sentence is true. Two reads in
batch 3 shipped with only two of the three moves: van Rysselberghe lost his 1904 break from
pointillism and Le Sidaner lost a motive claim, and in both cases the read simply stopped after
"how" and "why". **A read that comes out of QC with no third move is not finished.** Go and find
a different hook and put it through the same loop, rather than shipping the gap. Both were
fixable in one search each: van Rysselberghe is one of very few who took the dot into
portraiture, and Le Sidaner founded a rose festival that still runs.

Related, and cheaper to catch: the same batch shipped "came back with the palette he then kept",
an unfalsifiable claim about influence that survived because it is *dull*. §10's own pass looks
at what is load-bearing, surprising or numeric. Nothing in the procedure catches a claim that is
quietly unverifiable and also boring — so the collection-statistic tie-back ("all three of yours
floored you") slipped through for the same reason, despite being exactly what killed the first
pilot. **When trimming, re-read the flat sentences too.**

**VERIFY THE CORRECTION TOO (Fuad 2026-08-19, learned the hard way).** A verifier that finds
a real error will often hand back a replacement claim, and that replacement arrives with all
the authority of having just caught you out — which is exactly why it gets adopted unchecked.
It happened on the first run: the draft said cataracts explained Monet's late violets, the
verifier corrected it to "his lens-less eye could reach into ultraviolet", and that went
straight into the revision. Fuad queried it and it collapsed. The UV story is circular — the
only evidence is that the post-1923 paintings turned bluer, which is then explained by
inferring UV vision from those same paintings — and a mundane explanation covers it entirely:
removing a yellowed cataractous lens restores cool-tone perception.

A correction is a new claim. It gets the same treatment as the claim it replaces, and
**prefer the boring explanation** — the exotic one is what makes a good story, which is
precisely the pressure this pass exists to resist.

---

## 11. Corpus cross-references (`refs`) — shipped 2026-08-25, Fuad's design

When a read names another work that is also in this collection, that name is clickable. The
full rules live in **[STUDY_SPEC.md § *Corpus cross-references*](STUDY_SPEC.md)** — one copy,
because the renderer and the validator are shared. What matters on this side:

**⛔ THE PROSE STRING IS NEVER MODIFIED.** The target lives in a sibling `refs` field, never as
inline markup inside the sentence:

```js
about: "…",
deep:  "The version he made outdoors is in this collection too — Wheat Field with Cypresses …",
refs:  { deep: [{ id: "vincent-van-gogh-wheat-field-with-cypresses", text: "Wheat Field with Cypresses" }] }
```

Inline `[[id|text]]` was rejected for reasons this spec owns directly: the **word bands are
enforced against these strings** (§5c's 32–38w Info, the 95–115w Interpretation, the 3:1 ratio),
the **4-gram overlap test of §5 and the word-share measure of §5c both read them as prose**, and
the tour paragraphs upstream are grepped by STUDY_SPEC's 13-step checklist. Brackets inside the
string would corrupt every one of those counts. Concatenating the renderer's output reproduces
the string exactly; a read with no refs renders byte-for-byte as before.

**Shapes and scope.** A bare `refs: [ … ]` array attaches to the entry's DEFAULT paragraph,
which for a read is `about`; use the keyed form `refs: { about: [ … ], deep: [ … ] }` as soon as
both tiers refer out. Applies to `art-about.js` (`about` and `deep`) and to `museum_about.js`,
whose read pane renders through the same helper — so a museum paragraph naming a work it holds
links too. **Not** artist reads (§10). Links go to the Reader (`#/work/<id>`), not the study
view, because only 375 of 1,956 canon works have a tour. Styling is deliberately subtle: no
colour at rest, a hairline that strengthens on hover.

**Three drafting rules, all enforced by the renderer, so a violation silently drops the link:**

1. **`ref.id` is read from the store, never typed from a title.** A plausible id is a real
   failure mode here: `teodor-axentowicz-kolomyjka` was written for a work whose real id is
   `teodor-axentowicz-ko-omyjka`. Look it up in `artworks.js`.
2. **`ref.text` occurs in that paragraph exactly once.** Zero or two-plus and the ref is
   skipped — the renderer will not guess an occurrence. This bites hardest at Info length,
   where a 35-word paragraph may repeat a short title fragment.
3. **No self-reference**, and the ref must point at the work the sentence is actually about.

**It gates the batch.** `node .dtmp/tourqc-pass/validate-refs.js [plan.json]` walks the shipped
stores (and a proposed backfill before apply, reading paragraphs from the LIVE store so a
drifted plan fails there rather than in the browser). BAD ID / NOT FOUND / AMBIGUOUS / SELF /
SHAPE, non-zero exit. QC step 5b in §6.

⚠ **Whether the cascade's tiers should carry refs at all is OPEN — see §1.** Do not copy a
tour's ref list down into an Interpretation or Info; mint one only where the read's own prose
names a work, and only pending Fuad's verdict.

**State as at 2026-08-25:** renderer, styling and validator shipped, and **the first refs are
live — ~~32~~ ⚙ 60 of them**, on Fuad's ruling *"we do high-confidence references for now, don't do weak
ones for now"*:

⚙ **REFRESHED 2026-08-25 — the staged plans were APPLIED and this table was stale by 28 refs.**
It said `art_inspect.js` carried **0** because the file was held by another pass; it now carries
**28**. Counted against the live store, not the plan files
(`Object.values(CANVAS_INSPECT)` walking both the top-level `refs` and every `deeper[].refs`):

| store | refs | plan |
|---|---|---|
| `art-about.js` | ~~**14** across 14 reads (12 `about`, 2 `deep`)~~ ⚙ **13 — 11 bare (`about`) + 2 `deep`** | `.dtmp/tourqc-pass/refs-reads-2026-08-25.json` |
| `museum_about.js` | **18** across 13 museums | `.dtmp/tourqc-pass/refs-museums-2026-08-25.json` |
| `art_inspect.js` | ~~0 — the file was held by another pass that day~~ ~~⚙ **28 — APPLIED: 7 on `beside`, 19 on `context`, 2 on `deeper[].body`**~~ ⚙ **44 — 22 bare + 19 `context` + 1 keyed `beside` + 2 `deeper[].refs`** | applied: `refs-tours-STAGED-2026-08-25.json` (21) + `refs-backfill-2026-08-25.json` (6) |
| **corpus-wide** | ~~⚙ **60**~~ ⚙ **75** | — |

⛔ **RE-DERIVED 2026-08-25 (second refresh) — THIS TABLE WENT STALE AGAIN INSIDE THE SAME DAY.**
It has now been wrong twice, in the same direction, for the same reason: **it is a snapshot of
a store with more than one writer.** The `art_inspect` figure moved 0 → 28 → 44 in one session.
⭐ **Stop treating it as a fact and treat it as a worked example of the method** — the numbers
above are `Object.values(<store>)` walking **both** ref shapes (bare array **and** keyed
object) at **both** depths (entry-level and `deeper[]`). ⚠ **The bare/keyed split is the
trap**: a scan that walks only the keyed form returns **1** beside-ref instead of 22.

⚠ **The tour figure is the one to re-derive, not to cite** — it is the only store of the three
whose refs live at two depths (entry-level and stop-level), so a count that walks only the top
level under-reports it by the 2 `deeper` refs, which is exactly the blind spot `validate-refs.js`
had before plan mode learned to walk stops.
⚙ Note ~~**7 `beside` refs against 7 `beside` paragraphs**~~ ~~22 against 22~~ ⚙ **33 against 33**
(re-counted pass 2, 2026-08-25; `Object.values(CANVAS_INSPECT).filter(e => e.beside !== undefined)`,
all 33 carry refs) in the store — the field is **still** fully ref-covered, which is what *a
`beside` without a ref is incomplete* (STUDY_SPEC 12h) requires. ⚠ Most carry it as a **bare**
array, not as `refs: { beside: [...] }`; count both shapes or the coverage looks like 1/33.

Both were applied mechanically by `apply-store-refs.js` — one applier for both stores, because
they share the `{about, deep, by}` shape and the `about` default — with the house round-trip
proof: entry count unchanged, every untouched entry byte-identical, targets differing **only** by
the gained `refs`, and every `about`/`deep` string across all ~~798~~ ~~800~~ ⚙ **807 (re-counted
pass 2, 2026-08-25; `Object.keys(CANVAS_ART_ABOUT).length`)** + 53 entries byte-identical.

**How the band was chosen, and the failure class the re-read exists to catch.** `scan-refs.js`
proposed 46 high-confidence hits; **7 were dropped on a hit-by-hit re-read**, every one for the
same reason — *the phrase names the thing the painting is named after, not the painting.*
"Gabriele Münter" is the painter, not Kandinsky's portrait of her; "La Grenouillère" is the
bathing raft; "Gare Saint-Lazare" is the station Monet is standing inside; "A Midsummer Night's
Dream" is Shakespeare's play. A scan cannot make this distinction — **a title is also just a
phrase** — so the human re-read is a required step of the band, not a courtesy. A missed link
costs nothing; a wrong one is a visible error. The 168 lower-confidence candidates were not
touched. The verdict ledger, one reason per drop, is the `dropped` block in the head of every
plan file.

⚠ **`scan-refs.js` does not walk `museum_about.js`** — it covers `art_inspect.js` and
`art-about.js` only, though STUDY_SPEC has always had museum reads in scope.
`scan-refs-museums.js` closes that gap and is where the 18 museum refs came from. Re-run **both**
scanners when the band is next widened.

---

## 2026-09-26 — THE 5.5-AUDIT RULES (Fuad: "methodology tweaks approved", on the audit of waves 14–16)

The audit (memory `state-2026-09-26-canvas55-audit`; trigger was Fuad calling the Renoir "messy…
the info is not hooky at all") found three strands: Opus 5.5 transcribes the record where Opus 5
dramatized it; the orchestrator's reservations starved 3/3 mv6 Infos; and no gate tested role or
interest. These rules answer the second and third strands at this layer:

1. **HOOK PRECEDENCE (Fuad 2026-09-26).** A claim may be RESERVED for the Interpretation only when
   a second verified hook remains for the Info. A one-story work gives its story to the INFO; the
   Interpretation then deepens it (DEEPEN-NEVER-RE-NAME already permits that). The wave-15/16
   counter-specimens: Monet's title history, Renoir's classing/dation, Ciągliński's double title —
   each reserved away from its Info, leaving a caption. Reserving a work's only hook is now a brief
   defect, caught at the fusion review.
2. **LABEL-CITATION GATE (Fuad 2026-09-26; mechanizes the 2026-08-15 voice lesson).** Reader-facing
   prose states facts and never cites the apparatus: "the register calls it", "its catalogue entry
   ties", "the record gives", "the museum catalogues it as" all FAIL the seal scan. Museums and
   catalogues appear only as actors in a story (a purchase, a sale, an export battle). Shipped
   violations that triggered this: the Renoir Info ("France's heritage register calls it one of his
   most beautiful"), the Liljefors Info ("its catalogue entry ties to Darwin's ideas").
3. **RESEARCH SCOPE (Fuad 2026-09-26).** Before a work is declared RECORD-THIN, research must
   attempt at least ONE readable secondary source (monograph, curatorial essay, serious press) for
   the artist-year moment — the wave-16 Renoir research read three catalogue records, killed the
   biography as "widely repeated, unsourced", and never opened a monograph. And research reports
   FACTS with sources; it does not issue allocation directives ("should not pad the landscape with
   biography" was research overreach that the drafter obeyed maximally).

---

## 2026-10-22 — THE INFO-DRIFT RULINGS (Fuad: "Methodology changes all approved but…", on the 10-22 re-audit)

The re-audit (memory `state-2026-10-22-canvas-info-drift`; evidence in the session's `infoaudit/INFO_AUDIT.md` +
`TOUR_QUALITY.md`) found apparatus-led Infos STRUCTURAL to the tour pipeline, not a recent slip: the fused-Info era runs
at 3% apparatus, tour waves 10–19 at 52%, with a step at wave 23 and a second rise from wave 30. The apparatus enters at
the fusion's INFO/RESERVED split, is enabled by the research hook-ranking (and by this spec's own §5b anchor list and
lesson 44 as misread), and was passed five times by cold/seal rulings. Rulings:

1. **THE HOOK IS AN EVENT WITH AN ACTOR AND STAKES** (proposal 1, approved). Hook classes: the making, the artist's
   life at that moment, technique, the subject's own stakes, reception. NEVER the hook on their own: dating opinions
   and disputes, attribution/identification debates, catalogue matching, version or series membership as bare fact,
   commission/exhibition paperwork, provenance, measurements — each at most a subordinate clause. EXCEPTION: an
   apparatus story that itself carries actor and stakes qualifies (the Hobbema burgomaster-and-beacon is the model
   case; the Constable cloud study's meteorologist and Bunrin's calendar also pass).
2. **§5b'S ANCHOR LIST IS A FLOOR** (proposal 2, approved). "Series membership… cataloguing circumstances" anchor an
   Info only for a record-thin work where nothing richer verifies. A story-rich work may not anchor on them. (§5b's
   paste-test line now carries this note.)
3. **LESSON 44 RE-HOMED** (proposal 3, approved). A date conflict's one plain sentence lives in the CONTEXT, never
   the Info. (Wavekit BRIEF_common lesson 44 amended.)
4. **THE INFO IS AN ENCAPSULATED HOOK** (proposal 4 as MODIFIED by Fuad: "info as a hook should be encapsulated
   hook, which can keep parts of interpretation, tour or stuff that survived in neither"). The pipeline keeps its
   current order — no slot inversion. But the Info is EXEMPT from one-home-per-fact: it may compress the reserved
   claim, tour material, or verified research material that survived in neither; the Interpretation then DEEPENS
   (deepen-never-re-name governs the overlap). A reservation is legal only when the Info's own hook passes ruling 1.
   A collision or store-owns ban that would strip a work's only passing hook ESCALATES to the orchestrator instead of
   silently applying. [Orchestrator's reading, correctable: "stuff that survived in neither" licenses the Info to
   draw on the full verified pool, including material collision-barred from the tour's layers; true cross-WORK
   collisions still escalate rather than auto-win.]
5. **A COLD "APPARATUS" FLAG ON AN INFO IS BINDING** (proposal 5, approved). The fix is a different hook, never a
   re-wording. The orchestrator may KEEP only with a written justification naming the hook class under ruling 1.
   (Shipped counter-specimens: the five wave-29–33 rulings that re-worded and kept — Chrysanthemums, Seine sunrise,
   Queen Mab, Sunrise with a Boat, Barrias.)
6. **infogate.js** (proposal 6, approved; wavekit/, tracked). An Info carrying two or more distinct year tokens, or
   the catalogue lexicon, FLAGS; a flag is cleared only by a seal/QUEUE line naming the hook class. The gate is a
   tripwire, not an auto-fail — ruling 1 is the test, the gate just forces the question.
7. **INTERP SHAPE CONVERGENCE: periodic manual checks** (proposal 7 REJECTED as a gate — Fuad: "Feels unnecessary,
   we'll do checks periodically and manually"). The finding stands recorded: 12 of 15 sampled Interpretations across
   waves 20–33 run claim → named writer with year and quote → located detail.
8. **STORE-WIDE ERROR-CLASS SWEEPS: periodic, deferred** (proposal 8 — Fuad: good idea, but the old-batch repairs
   are processed first). Repair lanes keep entry scope PLUS any residual the lane's own flag names in another entry;
   the store-wide concept-level sweep becomes a periodic check once the backlog clears.
9. **LENS BANDS ARE SOFT** (proposal 9 as modified — Fuad: "it's ok if we only enforce a soft constraint").
   bandgate's >170 stays the hard backstop; the ≤120 brief line is advisory. Known, unfixed, low priority: the
   bandgate tokeniser over-counts accented words.
10. **REPAIR LANES APPROVED** (Fuad: "Let's do the repair lanes"; drafting on Opus 5.5, orchestrator reviews).
    (i) Residuals lane — the Laocoön stop-5 horse claim + seams, the Laurens beside's refuted Dirce light, the
    Dirce/Pissarro/Danseuse seams — ships after orchestrator review. (ii) Info re-hook pilot: the 11 failing Infos of
    waves 29–33, printed before/after for Fuad's verdict, NOT shipped on the lane's own authority. (iii) Waves 23–28
    (31 Infos) and 10–19 (~30) on Fuad's word after the pilot.

Still open from the re-audit's doubts, awaiting Fuad: legacy encounter/holder lines in old-mv entries (battle-of-
grunwald and christian-dirce's "you saw it at the National Museum in Warsaw"; the Pissarro mv-4.1 entry's label
citations) — grandfather or repair; and the Queen Mab re-aim (right content, wrong subject) is folded into the pilot.
