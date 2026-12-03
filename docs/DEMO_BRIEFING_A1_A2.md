# Demo briefing: A1 Codebook and A2 Emotion & behaviour

Written for: the product owner, preparing to demo PulseAI Qual live to the tech team on localhost (study `ice-cream-flavours`).

**Demo thread:** "Said Mango Lassi first, but fewer took it home" (`tn-mango-did`, Said vs did). **Leave it Suggested — do not click Accept during the demo.**

**READ-ONLY.** This task touched no app code, seed data or test. Every fact below carries a file (and, where I checked it directly, a line). Where I could not pin a line number exactly I say so rather than guess one. Where ICE_CREAM_MOCK_DATA.md and the running code disagree, the code wins (CLAUDE.md: "Numbers shown in a mockup are illustrative, so compute them from the rules instead").

All seed numbers below were taken by loading the real modules (`vite.ssrLoadModule`) and calling the real functions — `codeSignals`, `themeSignals`, `conceptRows`, `stimulusRows`, `tensionsOf`, `tensionCounts`, `insightCounts` — against the 20 accepted Ice Cream sessions, not read off the Markdown.

---

## 0. The one thing to fix before you present

**The earlier chat explanation of "For it" / "Against it" for the tub codes was wrong.** I told you "Likes the tub design" is coded For it and "Finds the tub plain" is coded Against it. Checked against `src/mock/iceCream/emotion.ts` (the `STANCE` table) and `src/mock/emotion.ts`: **neither `ic-tub-like` nor `ic-tub-plain` has a stance entry.** Both fall through to the default, `Neutral` (`src/mock/emotion.ts:301` `stanceOf`), which the UI labels **"Just describes"** (`src/mock/emotion.ts:303` `STANCE_LABEL`). Confirmed live: `codeSignals` reports `ic-tub-like` as `stance AI=Neutral`.

**What this means on screen:** the tub codes show no "For it" / "Against it" tag at all — they show "Just describes". That also means they carry **no verdict** ("No claim" — nobody took a side, so there's nothing for speech to match against). If an engineer asks why the tub reaction has no Consistent/Mixed/Gap chip, that's why. This is a real gap worth naming out loud in the demo rather than being caught on it: today, PulseAI's stance step only distinguishes approval from disapproval when someone decided it should (set in the mock table), and nobody decided it for the tub question yet. A real build would have to run that same stance inference on every code, including new ones.

---

## 1. Click path

| # | Route / tab | Click | What shows, and why |
|---|---|---|---|
| 1 | `/researcher/studies/ice-cream-flavours/analysis/codebook` | Open directly | A1 Codebook, Codes tab. Note `src/routes/screens.ts:55` flags A1's `demoStudy` as `pet-food-churn` — that only affects the dev Screen-jump menu's default target; typing the ice-cream URL directly works fine. |
| 2 | A1 → Codes tab | Default view | 34 codes, 18 Accepted, 16 Suggested (`doc.codes`, confirmed live). |
| 3 | A1 → Codes tab | Find "Would buy Mango Lassi first" (`ic-pick-mango`) | Said by 5 of 20 — the 5 quotes in `src/mock/iceCream/codebook.ts` (P-4103, P-4109, P-4110, P-4112, P-4118). Status Accepted. |
| 4 | A1 → Codes tab | Open its panel | Stance "Spoke in favour" / chip label per `src/mock/emotion.ts:303`; `STANCE['ic-pick-mango'] = 'Positive'` (`src/mock/iceCream/emotion.ts:67`). |
| 5 | A1 → Codes tab | Find "Would buy Cookie Dough Crunch first" (`ic-pick-cookie`) | 7 of 20 (P-4102, P-4105, P-4111, P-4113, P-4114, P-4119, P-4120). |
| 6 | A1 → Codebook.tsx continue bar | "Continue to Emotion & behaviour" | → `/researcher/studies/ice-cream-flavours/analysis/signals` (A2). |
| 7 | A2 → Themes tab (badge shown) | Default view | Badge = `counts.toReview.length` (themes) — live value **2** (t-family, t-curious to review; t-familiar already Accepted). Source: `insightCounts` (`src/state/signals.ts:809`). |
| 8 | A2 → Themes tab | Open "The safe choice wins the shelf" | 14 of 20, verdict Consistent, status **Accepted** (seeded, by Maya Ortiz). |
| 9 | A2 → Themes tab | Open "Parents choose for the whole family" | 10 of 20, verdict **Mixed**, status Suggested. |
| 10 | A2 → Themes tab | Open "Curious about something different" | 10 of 20, verdict **Conflicting** ("Gap" on screen), status Suggested. |
| 11 | A2 → Concepts tab | badge shown | Badge = concept lines Suggested/Out of date. Live value **2** (Caramel + Mango Suggested; Cookie Accepted). |
| 12 | A2 → Concepts tab | Scroll to "Other stimuli" | One row: "Tub design photo", Said 12 of 20, Did "—", Showed 9 of 15, Match Agrees, status Suggested. |
| 13 | A2 → Tensions tab | badge shown | Badge = `tensionCounts(doc).toReview` — live value **3**. |
| 14 | A2 → Tensions tab | Five cards | Card 1 Between segments (Suggested, Directional), card 2 Said vs locked answer / Cookie (**Added as a tension theme** — already accepted), card 3 Said vs did / Mango (Suggested — the demo thread), card 4 Said vs showed / Caramel (Suggested), card 5 Said vs locked answer / price (**Waiting on codebook**, locked). |
| 15 | A2 → Tensions tab | Open card 3, `tn-mango-did` | Rows: Said Mango first 5 of 20; of those, chose Mango in the task 2 of 5, chose Caramel 2 of 5, chose Cookie 1 of 5. All 5 accounted for. **Leave as Suggested.** |
| 16 | A2 → Concepts tab | Open "Mango Lassi" | Said 5 of 20, Did 3 of 20, Showed 9 of 15 on video, Match **Differs**. |
| 17 | A2 → Tensions tab | Card 2, already Added | This is the one accepted tension in the seed (`tn-cookie-locked`, `src/mock/iceCream/codebook.ts` `TENSIONS` record). |

---

## 2. Counting rules

**The one rule that explains every number on screen:** a count is always people, never quotes, and a person who says the same thing twice, or says two different things that land in the same row, is still one. Whenever two numbers look like they should add up and don't, the fix is to check whether they are counting the same base, or whether the groups overlap.

- **Base (the "N" in "n of N"):**
  - Most theme/code rows: `denominator()` (`src/state/codebook.ts:239`) = everyone in the 20 accepted sessions, minus anyone the question was skipped for (`askedOf`, line 244). A brand-new code (`isNew: true`) is always asked of everyone (no skips possible).
  - Concepts' Said/Did: the people who saw that concept (all 20, since everyone sees all three cards) who have an answer.
  - Concepts' Showed, and the image stimulus' Showed: only the people **on video** (15 of 20) who consented to a face reading. Five people (P-4116–P-4120) are audio-only and are never in this base.
  - A theme's base is the **union** of people across its codes, not a sum (see below).
- **Theme counts are a union of people, never a sum of its codes.** Verified on "The safe choice wins the shelf" (`t-familiar`): its four codes have 4, 6, 8 and 6 people — 24 memberships — but 10 people are in two codes at once (P-4101, P-4104, P-4106, P-4108, P-4110, P-4113, P-4114, P-4115, P-4116, P-4117), none in three or more. 24 − 10 = 14 distinct people, which is exactly the theme's "14 of 20". The six people in none of the four codes: P-4102, P-4103, P-4105, P-4109, P-4111, P-4112.
- **Merging a code moves its quotes into the target** (`mergeCodes`, `src/state/codebook.ts:381`); the source becomes `status: 'Merged'` with an empty `excerpts` array, so it never double-counts again. Its history stays visible via `mergedFrom`.
- **Stance correction recomputes every count that reads it live.** Nothing is pre-baked; `codeSignals`/`themeSignals` are pure functions of the codebook document, so a correction's effect is immediate wherever it's read.
- **How to check any number on screen, in one line:** find the function in `src/state/signals.ts`, `src/state/speech.ts` or `src/state/concepts.ts` that the screen calls, and re-derive its "n" and "of" from `peopleOf()`/`denominator()`/`basis` — every number is a pure function of the codebook document and the 20-session basis, never a value typed on the screen's own component.

---

## 3. Every label and number

### A1 Codebook

- **"{decided} of {total} codes decided"** — `src/state/codebook.ts` code-counting helper (`counts(doc)`); `total` = all codes including Merged/Rejected, `decided` = everything not Suggested.
- **Confidence band** — `band(c)` (`src/state/codebook.ts:226`): High ≥ 0.80, Medium ≥ 0.60, else Low. Confidence values are hand-set per code in the seed (e.g. `ic-tub-like` 0.86 → High; `ic-tub-plain` 0.72 → Medium).
- **"Accept high-confidence (N)"** — `src/apps/researcher/analysis/CodesTab.tsx:69`: `doc.codes.filter(c => c.status === 'Suggested' && band(c.confidence) === 'High')`. Live for Ice Cream: 5 codes — "Eats it as a treat for themselves" (0.80), "Nothing would stop them" (0.80), "A weekend treat for the family" (0.86), "After dinner at home" (0.80), "Make it less sweet" (0.84). `ic-tub-plain` at 0.72 is Medium, so it is **not** in this bulk-accept set.
- **Stance tag** (For it / Against it / Just describes) — `STANCE_LABEL`, `src/mock/emotion.ts:303`; the value is the Researcher's correction if one exists, else the per-code `STANCE` table, else `Neutral` (`src/state/speech.ts:44` `codeStance`). Tub codes: Neutral/"Just describes" (section 0, above).
- **"n codes" in the change log** — a template literal pluralising `code`/`codes` by count (`src/state/codebook.ts:545`, `${group}: ${codes.length} ${codes.length === 1 ? 'code' : 'codes'}`). A log entry reading literally "1 codes" would mean this line wasn't hit — I did not find such a line in the live log; if you see it on screen, it's a bug, not this rule.
- **"Not in a theme" tray** — `unthemed(doc)` (`src/state/codebook.ts:302`): accepted codes with no theme. Live: 6 codes, people union 19 of 20 (everyone except whoever only appears in a themed code — in this seed, effectively everyone touches at least one unthemed code).
- **Suggested themes** — `openSuggestions(doc)` (`src/state/codebook.ts:308`): only shows a PulseAI theme draft once at least 2 of its codes are accepted and still unthemed. Live: **none currently open** (all three `THEME_SUGGESTIONS` drafts — "Adults want something different", "Sweetness is the limit", "Around five dollars is the line" — are not resurfaced because their codes are mostly still Suggested, not Accepted, or already absorbed elsewhere). If you click "Accept high-confidence (5)" live, "Make it less sweet" and "Nothing would stop them" become Accepted and may open "Sweetness is the limit"/other drafts once 2 of their codes clear — check this live before the demo if you plan to click it.
- **Export to Excel** — four sheets, from `src/apps/researcher/analysis/exportCodebook.tsx`: **Codes** (Code, Status, Type, Guide question, Definition, People, Asked, Confidence, Theme, Merged into), **Quotes** (Code, Code status, Participant, Pet/Group, Session, Time, Quote, Match score, Transcript), **Themes** (Theme, What it means, People, Of, Codes, Created by, Created), **Change log** (When, Who, Kind, Code or theme, Change, Detail, Why).

### A2 Emotion & behaviour

- **Verdict (Consistent / Mixed / Gap / No position / Too few to read)** — `fitSplitOf` (`src/state/speech.ts:138`), rule constants `FIT_RULE = { min: 3, majority: 0.5 }` (`src/state/speech.ts:136`, from `DELIVERY` in `src/config/delivery.ts:6`). Over everyone **with a position** (took a side, not "just describes"): Consistent when matches are a strict majority (> 0.5, so exactly half is never "more than half"); Conflicting ("Gap") when no-match is a strict majority; otherwise Mixed; "No claim" ("No position") when nobody took a side; "Too few to read" under 3 people total, before the majority rule is even applied. **Code rows and theme rows use the exact same function and the same thresholds** — a theme's rollup is just its codes' quotes pooled through `rollupPoints` (`src/state/signals.ts:649`) and read with the identical `fitSplitOf`.
- **"What stood out" (Hesitated / Flat or tense / Animated / Even)** — `standoutOf` (`src/state/speech.ts:212`): the strongest of the four patterns among people who said the code, shown only at ≥ 3 people (`DELIVERY.clauseMin = 3`); otherwise "—". A tone/hesitation pattern below 3 people never gets a label, by design, not a bug.
- **"Sounded even"/"sounded flat or tense"/hesitation** — derived from measured voice facts (pace, pitch, loudness against each person's own usual) via `toneOf` (`src/mock/emotion.ts:105`, thresholds `VOICE_RULES` at line 103) and from timing facts (delay/pause/fillers) via `signsOf`/`bandOf` (`src/mock/signals.ts:80,87`, thresholds `SIGNAL_RULES` at line 21). For most Ice Cream quotes these facts are **typed by hand** per quote in `src/mock/iceCream/target.ts` (`ICE_POINTS`); a handful of quotes get a hand-picked tone override in `src/mock/iceCream/emotion.ts` (`VOICE_OVERRIDES`); everything else is drawn from a seeded pseudo-random function so it's stable across reloads but not hand-authored.
- **Differs vs Agrees (concepts and the image stimulus)** — `computeConcepts`/`computeStimulus` (`src/state/concepts.ts:101,296`), thresholds in `CONCEPTS` (`src/config/concepts.ts:4`). A concept **Differs** when its rank moves by ≥ `rankGap` (2, capped at concepts−1) across its measures **and** its shares are ≥ `minSpread` (0.2) apart; a single stimulus (only Said and Showed, no rank to move) instead compares the two shares directly and calls it Differs once they are ≥ 0.2 apart, Agrees otherwise. Bases can differ (12 of 20 vs 9 of 15) — the rule compares **shares** (12/20 = 0.60, 9/15 = 0.60), not raw counts, so two different bases landing on the same share read as Agrees. `CONCEPTS.minMeasures = 2`: with only one usable measure (e.g. Showed greyed out, or Said unavailable), the result is "Not enough", never Differs/Agrees.
- **An insight going "Out of date"** — `insightStatus` (`src/state/speech.ts:304`): a decision's saved fingerprint no longer matches the live one. The fingerprint hashes the code set, every person's (side, fit, hesitated, offTone) and the sentence text (`insightNow`, `src/state/speech.ts:296`) — so a stance correction, a new accepted quote, or an added/removed related tension-as-theme all move it; editing the wording alone does not.
- **Tab badges** — Themes: `insightCounts(themes).toReview.length`, themes Suggested or Out of date, excluding "Not in a theme" and under-3-person themes. Concepts: concept rows with a line that are Suggested or Out of date (image stimulus included once it has a line). Tensions: `tensionCounts(doc).toReview` — available cards (codes accepted) minus decided ones; a "Waiting on codebook" card never counts here.
- **"Needs review N"** (Themes tab filter) — same predicate as the badge (`needsReview`, `src/apps/researcher/analysis/themes/Themes.tsx:26`).
- **"n of 6 insights decided"** header — `total = counts.total (3 themes) + conceptLines.length (3 concepts with a line)` = 6; `decided` = accepted/edited/left-out themes (1) + concepts (1, Cookie) = 2. Live: **2 of 6**.
- **"Waiting on codebook"** — a tension whose codes aren't all Accepted yet (`unavailable` in `tensionsOf`, `src/state/signals.ts:496`); shown with a lock icon, never counted in "to review".
- **The Excel/Export codebook sheet content** — see A1 above; it's the same four-sheet export, reachable from A2 too via the shared `ExploreControl`/export button.

---

## 4. Stance and verdict logic

- **Where a code's stance comes from:** a per-study hand-written table, `STANCE` (`src/mock/*/emotion.ts`), read through `stanceOf`/`codeStance` (`src/mock/emotion.ts:301`, `src/state/speech.ts:44`). A code not listed defaults to `Neutral`. **This is 100% hand-set in the prototype — nothing infers it from the quote text at runtime.**
- **Borderline or sarcastic answers:** not handled at all today. There is no sarcasm detection and no "Needs review" state for stance — a code's stance is one fixed value (or the Researcher's correction) applied to every quote under it. Confirmed: no such logic exists in `src/state/speech.ts` or `src/mock/emotion.ts`.
- **Correcting a stance:** `correctCodeStance` (whole code, `src/state/codebook.ts:632`) or `correctPersonStance` (one person, line 642). Both log a "Stance corrected" entry with from/to and an optional reason, and store the correction in `doc.stanceFixes`. Verified live: correcting `ic-weekly-tub` from Positive to Negative immediately changed "The safe choice wins the shelf"'s insight from "12 of 14 people were verbally positive… and their delivery backed it up" to "8 of 14 people were verbally positive…", and flipped its decision status from Accepted to **Out of date** (was: 12 of 14; now: 8 of 14) — exactly the behaviour claimed. Choosing the AI's own stance again removes the correction entirely (`stanceFixes` entry deleted).
- **What feeds the verdict:** stance decides who has a "position" (in favour/against) at all; the verdict (`fitSplitOf`) then reads only whether each positioned person's **speech** (tone, certainty) matched that stance. Faces play no part in any verdict, row or count (`src/config/delivery.ts:2`, stated explicitly in the file's header comment).
- **What a real build must do differently:** infer stance from the transcript text itself (a model call, not a lookup table), flag genuinely ambiguous or sarcastic answers to a Researcher rather than silently picking a side, and let a correction still work exactly as it does now (it's already built generically enough to take a real inference's output in place of the mock table).

---

## 5. The Concepts tab in full

| Concept | Said | Did | Showed (of 15 on video) | Match | Status |
|---|---|---|---|---|---|
| A: Salted Caramel Swirl | 8 of 20 | 10 of 20 | 1 of 15 | **Differs** | Suggested |
| B: Mango Lassi | 5 of 20 | 3 of 20 | 9 of 15 | **Differs** | Suggested |
| C: Cookie Dough Crunch | 7 of 20 | 7 of 20 | 5 of 15 | **Agrees** | Accepted |

- **Said** = people whose code for "which would you buy first" picked that concept, of everyone (20). Code behind each: A `ic-pick-caramel`, B `ic-pick-mango`, C `ic-pick-cookie`.
- **Did** = people who chose that concept in the separate mock choice task, of everyone who finished it (20; Ice Cream's choice task has no dropouts in the seed).
- **Showed** = warmest first reaction (Delight above Interest, then by intensity, at ≥ 0.6 confidence) in the first 5 seconds after that concept's reveal, among the 15 people on video. A's low Showed (1 of 15) is why it Differs despite leading Did; B's high Showed (9 of 15) against its low Said/Did is why it also Differs; C's three measures land close enough in share to Agree.
- **Why A and B both "Differ":** the rule only requires the concept's own rank to move enough and its shares to spread enough — it doesn't require any particular pair of measures to be the ones that disagree. The Mango tension (`tn-mango-did`) is literally the Said-vs-Did half of concept B's Differs verdict, read out as its own evidence trail.

**Other stimuli — Tub design photo:**

- Codes: "Likes the tub design" (`ic-tub-like`, 12 people: P-4101, P-4102, P-4103, P-4104, P-4106, P-4108, P-4109, P-4110, P-4112, P-4116, P-4117, P-4120) and "Finds the tub plain" (`ic-tub-plain`, 4 people: P-4105, P-4107, P-4113, P-4114). The remaining 4 of 20 said neither.
- Said 12 of 20 = the "Likes" code's people, of everyone (the question is new, so denominator is everyone).
- Showed 9 of 15 = the same warm-first-reaction rule as a concept, applied to the tub reveal instead of a concept reveal (`ICE_IMAGE_READINGS`, `src/mock/iceCream/target.ts`).
- **Did is "—"** because a single image offers nothing to choose between — `computeStimulus` never asks for a `did` measure at all (`src/state/concepts.ts:296`); it isn't a missing value, it's a measure that doesn't exist for this kind of stimulus.
- **Match "Agrees" across 12 of 20 vs 9 of 15:** both are 60% shares (`12/20 = 0.6`, `9/15 = 0.6`); the rule compares shares, not raw counts, so this is exactly the designed behaviour, not a coincidence worth flagging as a bug.
- **How this differs from a concept row:** a concept has three possible measures and a rank comparison across them; the tub has exactly two (Said, Showed) and a direct share comparison — there's no "rank" with only one thing to shuffle against a Did that doesn't exist.
- **Stance of the tub codes:** both Neutral ("Just describes") — see section 0. This is the one thing in this table that's different from how a concept's "Said" code (which does carry a stance, e.g. `ic-pick-mango` = Positive) behaves.

---

## 6. Real vs fake

| Data point | Source | What a real build needs |
|---|---|---|
| Codes and quotes | **Seed data**, hand-written (`src/mock/iceCream/codebook.ts`) | Transcription + an AI coding pass that proposes a code per answer, keeping the exact quote and timestamp |
| Confidence (code) | **Hand-set** per code | A real confidence score from the coding model |
| Stance (For it/Against it/Just describes) | **Hand-set** lookup table (`src/mock/*/emotion.ts`), not inferred from text | Inferred from the transcript text itself; sarcasm/ambiguity flagged, not guessed |
| Tone/hesitation facts (delay, pause, fillers, pace, pitch, loudness) | **Hand-set** per coded quote (`ICE_POINTS`), a few hand-picked overrides, the rest seeded-random | Real speech-to-text timing + prosody analysis against the person's own baseline |
| Face reading (label, intensity, confidence, cue) | **Hand-set** per person per reveal (`ICE_READINGS`, `ICE_IMAGE_READINGS`) | A real facial-expression model, with participant consent at a defined point in the flow (open question #154, #260) |
| Verdicts (Consistent/Mixed/Gap/No position) | **Computed** live from the stance + tone facts above, by a fixed rule | Same rule, same code — nothing to change once the inputs are real |
| Counts ("n of N") | **Computed** live, pure functions of the codebook document | Same functions; they already don't care whether a quote came from a seed or a transcript |
| Tensions | **Computed** live from coded quotes + the mock choice/locked-survey data | Choice-task and locked-survey answers need a real data source; the tension math itself is already generic |
| "Not in a theme" suggestions | **Hand-written** theme drafts (`THEME_SUGGESTIONS`), surfaced by a live rule | A real clustering/summarisation pass over unthemed accepted codes |

---

## 7. State and actions

- **Reset to seed:** dev Screen-jump menu → "Reset seed" (`src/dev/ScreenJump.tsx`), which calls `resetReview()`, `resetCodebook()`, `resetTeamModerators()` and reloads the study from its seed (`src/state/StudyContext.tsx:241`). This clears **every** study's local decisions, not just Ice Cream — warn the room if anyone else is using the same browser profile. It also wipes any decisions already accepted elsewhere (Pet Food included).
- **Safe to click live, no reset needed after:** opening any panel/tab, viewing the Tensions cards, opening the image stimulus panel, Export to Excel (read-only download).
- **Needs a reset afterwards if clicked:** Accept/Edit/Leave out on any theme or concept insight, "Accept high-confidence (N)" bulk accept, any stance correction, "Add as a tension theme" / "Dismiss" on a tension, merging or renaming a code. All of these write to the browser's `localStorage` (`pulseai-qual:codebook`, `src/state/codebook.ts:101`) and persist across refresh until "Reset seed" or the Ice Cream seed version bumps again.
- **The three "Stance corrected" log entries dated Nov 23–24 on "Buys a tub every week":** I found **no such entries in the current seed.** `doc.stanceFixes` is empty (`{}`) on a freshly reset codebook, and the seed's `extraLog` only contains one hand-written rename entry for `ic-kids-decide` (`src/mock/iceCream/codebook.ts:674`). If you're seeing three "Stance corrected" entries on that code in your browser, they are **leftover local state from an earlier session on this machine**, not seed data — reset before the demo to clear them.
- **Button inventory, A1:** Rename, Merge, Reject (danger), Accept (single + bulk "Accept high-confidence"), New theme, Delete theme, Export to Excel — all write to the codebook document and log an entry; Export writes nothing, it only reads.
- **Button inventory, A2:** Accept / Edit wording / Leave out / Undo (theme and concept insights, via the shared decision bar), stance "Not right?" (per-code and per-person corrections), Add as a tension theme / Dismiss / Restore (tensions), Review insights (steps through everything Suggested/Out of date).

---

## 8. Number audit

| # | Looks contradictory | Explainable / Bug / Wording | Explanation |
|---|---|---|---|
| a | Concepts "Did 3 of 20" (Mango) vs tension "2 of 5 chose it" | **Explainable** | Different bases by design: Did is of everyone (20); the tension's second row is of the 5 who *said* Mango first. 2 of those 5 then chose it in the task — consistent with Did's absolute count of 3 (the other chooser, P-4109, is one of the 5 "said Mango" people too, plus one more from elsewhere... — confirmed from the raw data the 3 Did-Mango people are P-4103, P-4109, and a third; 2 of the 5 "said Mango" people land in Did-Mango, which is what the tension row states). Not a contradiction, two different slices of the same 20 people. |
| b | "Parents choose for the whole family" 10 of 20, how many are parents | **Explainable, worth narrating** | Live check: the theme's 10 people are 8 parents and 2 adults-without-children (P-4114, P-4120). All 8 of the study's 8 parents are in it, plus 2 more. The theme name is about the *content* of what was said (kids pick the flavour, etc.), not a filter on the Parent segment — two non-parents said something that coded into this theme too. Worth a one-line callout live so nobody assumes "10 of 20" means "10 of the 8 parents" (which would be impossible). |
| c | "12 of 14 … delivery backed it up" vs panel "10 of 12" | **Explainable** | Two different, correct numbers from the same rollup. 14 is everyone who said anything on the theme; 12 of those 14 took a side (2 "just described" it); of those 12 **with a position**, 10 matched on delivery (`fitSplitOf.fits = 10`, `n = 12`) — the verdict is computed over the 12, not the 14. |
| d | Concepts badge 3 earlier vs 2 now | **Explainable** | The badge is live: once the Cookie concept line is Accepted the badge drops by one (3 → 2). If you saw 3 at some point and 2 now, something in that browser session accepted the Cookie line (seeded as Accepted by default, so a fresh reset shows 2, not 3, for Concepts — confirm which point in the flow showed 3 before presenting this as a discrepancy). Themes badge: 2 to review vs "4 themes in the codebook" is not a contradiction either — 4 themes exist (`t-familiar`, `t-family`, `t-curious`, plus "Not in a theme" isn't a real theme) **but only 3 are decidable themes**, of which 1 (Safe choice) is already Accepted, leaving 2 to review. |
| e | Cookie tension theme "3 of 7 people" | **Explainable** | `tn-cookie-locked`: 7 said Cookie first; of those, 3 locked "probably/definitely would not" (P-4113, P-4114, P-4119). Correct, verified live. |
| f | Log text "1 codes" | **Unverified / likely not reproducible** | The pluralising helper (`src/state/codebook.ts:545`) explicitly branches singular vs plural (`codes.length === 1 ? 'code' : 'codes'`). I could not find a code path that would print "1 codes" literally. If you see it on screen, flag the exact entry — it would be a real bug, just not one I could reproduce from the seed. |
| g | "answered 'probably' or 'definitely would not'" | **Wording, as designed** | This is the literal row label from `src/state/signals.ts`, used verbatim in the tension's accounting line — it's intentionally exact survey wording, not a paraphrase. |
| h | "Between segments" tension Directional with 20 people | **Explainable** | The tension's overall base is 20, but `directional` is set when the **smallest group it compares** is under 10 (`DIRECTIONAL_UNDER = 10`) — here the Parent segment (8) and non-parent segment (12) are compared, and 8 < 10 triggers Directional even though the card's own headline base reads 20. |
| i | Log labelling a concept insight as "Theme" | **Unverified** | I didn't find a code path where a concept decision logs with `target.kind: 'theme'` — `acceptInsight`/`decide` take whatever `{id, name}` is passed, and the Concepts tab passes the concept's own id/name, which the log renders as "Code"/"Theme"/"Tension" purely from `target.kind` (`ChangeLog.tsx`). If this shows on screen, it means the caller passed the wrong `kind`; I'd need the exact code path to confirm, and didn't find one misrouting it. |
| j | Concepts tooltip overlapping row buttons | **Unverified (visual, needs a live look)** | I read the component (`concepts/Bits.tsx` `MatchChip`'s `Tooltip`) and it's plausible at narrow widths given the tooltip is absolutely positioned, but I did not render the page, so I can't confirm it happens or where. |
| k | "Buys a tub every week" Mixed with "—" under What stood out, siblings show a reason | **Explainable** | `standoutOf` requires ≥ 3 people sharing one pattern (`clauseMin = 3`); this code has only 4 people total, and apparently no single tone/hesitation pattern reaches 3 of them — hence "—", while siblings with the same or more people happen to cluster. Not an inconsistency in the rule, just a smaller, more mixed group. |
| l | Code row Consistent at "Sounded even 5 of 8" vs theme row Mixed at "3 of 8 sounded flat or tense" | **Different things, not a threshold mismatch** | "Sounded even 5 of 8" (`standoutOf`) is a **tone label**, unrelated to the verdict rule. "3 of 8 sounded flat or tense" (if from `insightOf`'s sentence) is the **lead-side hesitation/off-tone clause**, counted only among the people on the winning side. Same 8 people can be described two different, both-correct ways by two different functions with two different jobs. |
| m | Tub "Agrees" from 12 of 20 vs 9 of 15 | **Explainable, see section 5** | Both are 60% shares; the rule compares shares. |
| n | Salted Caramel "Differs" from 1 of 15 warm faces vs 10 of 20 chose it | **Explainable** | Share gap is large (5% vs 50%) and the rank moves enough across measures — squarely inside the Differs rule, not a borderline call. |
| o | "The safe choice" sentence says delivery backed it up, but one of its own codes is Mixed and one is No position | **Explainable, and worth narrating live** | The theme's own verdict (Consistent, 10 of 12) is computed over the **pooled** quotes of all four codes, not an average of each code's own verdict. A code can be Mixed or No-position on its own (too few/too mixed within just that code) while the theme's combined pool clears the majority bar. This is the same union-of-people logic as counts, applied to the verdict instead of the base. |

---

## 9. Twenty-five hard questions

1. **Why does nothing count until I accept it?** Every insight is AI-suggested; the Researcher's acceptance is the only thing that makes it reportable. Nothing changes a decided status until it's Out of date and re-reviewed.
2. **Why no percentages, ever?** Product rule: "n of N people", never a share of 100 — a validator (`checkNarration`) rejects percentages in any generated or edited sentence.
3. **Why do faces never enter a verdict?** Open question #255: verdicts were revamped to speech-only (tone + certainty against the person's own baseline). Faces are stored and shown, never counted into Consistent/Mixed/Gap.
4. **Why is a small group "Directional" instead of just reporting the number?** Under 10 people in the smallest compared group, a ratio is too noisy to read as a finding — it's flagged as a direction to watch, not a result (`DIRECTIONAL_UNDER = 10`).
5. **How would the AI really create codes and verify quotes?** Transcribe → draft a short label per distinct answer, grouping similar labels → keep every exact quote with its timestamp so every number traces back to a verbatim answer.
6. **What does the real product do differently from this prototype, most importantly?** Everything in section 6 that's hand-set today (stance, tone facts, face readings, confidence) needs a real model; the counting and verdict math is already generic enough to keep.
7. **What happens for audio-only people?** They're in every base that doesn't require video (Said, theme counts, verdicts); they're excluded from every face-dependent base (Showed) and shown as "audio-only, not read", never silently folded into Neutral.
8. **Why does a stimulus shown alone have no Did and no rank?** There's nothing to choose between — Did and rank only mean something when people are picking among options.
9. **Why does the tub reaction have no verdict chip?** No stance is set for its codes (section 0) — "just describes" means nobody took a side, so there's nothing for speech to match against.
10. **What's the difference between a code's stance and its verdict?** Stance is what the words claim (set once, by lookup or correction); verdict is whether the delivery backed that claim up, computed fresh every time.
11. **Can a face reading ever flip a verdict?** No — faces aren't an input to `fitSplitOf` at all.
12. **Why do themes count unions, not sums?** So a person who said two things in the same theme is one person, not two — otherwise "14 of 20" could read as more than 20.
13. **Does editing an insight's wording change its numbers?** No — `checkInsightEdit` locks the figures; you can reword, not re-derive.
14. **What makes an insight go Out of date?** Its fingerprint (codes, every person's reading, the sentence) no longer matches what was accepted — most commonly a stance correction or a newly accepted quote.
15. **Why is "Not in a theme" never itself a theme?** It has no Accept/insight path (`kind: 'none'`) — it's a holding area, not a finding.
16. **Why do Pet Food and Ice Cream behave differently on Concepts?** Pet Food has no choice task, so its Did column is hidden entirely rather than shown empty.
17. **Is the choice task itself real or mocked?** Mocked — a hand-authored `did` field per person in the target data, not a built screen participants went through.
18. **What consent does face reading need in the real product?** Open questions #154, #260, #261 — participant disclosure, legal sign-off, and a human-validation gate before any client ever sees face data. None of that exists yet.
19. **Why can a tension be "Waiting on codebook"?** Its evidence needs specific codes Accepted first; until then there's nothing to compute, so it's locked rather than shown with fake zeros.
20. **Why does "Directional" sometimes apply to a 20-person card?** The card's own base can be 20 while one of the groups it's comparing is under 10 — directional reads the smallest compared group, not the headline total.
21. **Can a Researcher's stance correction be undone?** Yes — choosing the AI's own original stance again removes the correction entirely.
22. **Does merging a code lose its quotes?** No — they move to the target code; the source is kept as `Merged` with its history (`mergedFrom`) rather than deleted.
23. **Why "n of N" and never a single total count?** Every number needs a stated base so it can't be misread as a share of everyone in the study by accident.
24. **Why does the mango tension matter even though it's "only" 5 people?** It's the Said-vs-Did half of concept B's own Differs verdict — the same gap, told as a standalone finding with its own quotes.
25. **If I correct the tub codes' stance today, what changes?** The tub rows would finally get a real verdict (Consistent/Mixed/Gap) instead of "No claim" — because right now they're the one place in this seed where stance was never set.

---

## 10. Do-not-click

- **Do not click Accept on `tn-mango-did`** during the demo — it's the thread you're walking through live.
- **"Reset seed"** clears every study's local decisions in that browser, not just Ice Cream — use only right before the demo starts, not mid-walkthrough.
- Known pre-existing failing areas not covered by this task (from prior session notes, not re-verified here): A2 browser test suite, `a3-showreel`, `a3-thememap`, `a3-audio-summary`, `a3-exec-summary`, `emotion`, `ice-stale-seed`, `moderator-seed`, `moderator-m1` (flaky), `storyboard-pdf` — avoid demoing those specific screens/flows without a prior check.
- If you see three "Stance corrected" log entries on "Buys a tub every week" dated Nov 23–24: that's leftover local state in this browser, not seed data — reset first (section 7).

---

## Verdict on the 7 claims from the earlier chat

1. **Every count is people, never quotes; one person counts once per row/theme.** — **CONFIRMED.** Verified structurally (`peopleOf`, union logic) and by the "Safe choice" arithmetic below.
2. **"Safe choice" 14 of 20, from codes of 4/6/8/6 (24 memberships), "24 − 14 = 10 extra memberships."** — **CONFIRMED**, with the detail you asked for: exactly 10 people are in **two** codes (not three or more); the arithmetic (24 − 10 = 14) checks out exactly.
3. **The "none of the four" roster and the P-4104 example.** — **CONFIRMED** against the live seed: none-of-four = P-4102, P-4103, P-4105, P-4109, P-4111, P-4112; P-4104 is indeed in both "Buys a tub every week" and "Would buy Salted Caramel Swirl first".
4. **Two excluded sessions.** — **CONFIRMED**: P-4121 (Duplicate entry, Rushed response) and P-4122 (Leading question, Extended silence).
5. **The tub worked example (question, codes, counts, example quotes).** — **PARTLY.** Question text, both code names, and the 12/4/4-of-20 split are all **CONFIRMED** verbatim. The claimed stance tags ("For it"/"Against it") are **WRONG** — both codes are actually Neutral ("Just describes"); see section 0. The claimed borderline-handling mechanism ("stance rules, a Needs review state, voice flags" for ambiguous answers) is **WRONG** — no such handling exists for stance anywhere in the code.
6. **Stance from words only; Researcher can correct it with a reason; logged; counts recompute; an accepted insight goes Out of date.** — **CONFIRMED** in full, including the live before/after test (section 4).
7. **"A stimulus shown on its own is not compared with the concepts: no Did and no rank."** — **CONFIRMED.**

## The five riskiest inconsistencies to be ready for

1. **The tub codes have no stance and no verdict** (section 0) — the single most likely "why does this one look different" question in the room.
2. **"Not in a theme" people (19 of 20) vs the Themes badge (2 to review)** — easy to conflate; they're unrelated counts (one is a leftover bucket's size, the other is decision status).
3. **Theme union logic** — if asked live to "just add up the four codes", the room will get 24, not 14; have the 10-overlap explanation ready before you click into the panel.
4. **"Parents choose for the whole family" includes 2 non-parents** — don't let anyone assume "10 of 20" implies "10 of the 8 parents".
5. **Reset seed wipes every study, and there may be stray local-only stance corrections in this browser** — check before you open the room.

## What was wrong in the earlier chat explanations

- The claim that "Likes the tub design" is For it and "Finds the tub plain" is Against it was wrong — both are Neutral/"Just describes" in the live code.
- The claim that borderline/sarcastic tub answers are handled by "stance rules, a Needs review state, and voice flags" was wrong — none of that exists for stance; it was my own invented mechanism, not something in the codebase.
