# 100-agent improvement loop — 20 waves of 5

**Rule 0 — no drift.** Every agent works only on the original product: *Interview Prep* — a static website
(resume → live job openings → targets & gap analysis → skill ranking/quiz → voice mock interview → animated explainer).
Same stack: vanilla HTML/CSS/JS + anime.js + Sarvam API + PouchDB + one Netlify function. No new product direction, no backend, no new paid service, no live "interview copilot".

**Capacity:** ~5 sub-agents run at once → **20 waves × 5 agents = 100 tickets**. Wave N+1 starts when wave N's scores are in.

**Loop per ticket:**
1. **Research** — independent, sourced: what the best products do, what the evidence says.
2. **Propose** — concrete spec for our site: data model, UI text, prompt changes, files, test steps, risk.
3. **Implement** — main agent only (sub-agents never edit the site files).
4. **Cross-check** — a *different* agent verifies the built change in a headless browser against the spec.
5. **Score** — 0–10 rubric below, with reasons.
6. **Loop** — score < 8 or any P1/P2 bug → ticket returns with reasons and is redone. Done when **every** ticket is ≥ 8.0 with no open bug.

**Rubric (each 0–10, score = mean):**
| # | Dimension | A 10 looks like |
|---|---|---|
| D1 | Scope fit — no drift | Exactly the original product, existing stack only |
| D2 | Evidence | At least one source (product or research) |
| D3 | Value to the job seeker | Directly raises the chance of clearing an interview |
| D4 | Mobile UX (360px) + clarity | Works on a phone, short copy, obvious next action |
| D5 | Privacy & safety | No PII to Sarvam (scrubPii), no live copilot, destinations stated |
| D6 | Testable | A headless-browser check can prove it works |

**Satisfied = mean ≥ 8.0 AND no open P1/P2 bug.**

**Wave 1 log (v3.4 → v3.5):**
- **A3 spaced repetition — BUILT** (v3.4): `dueInfo()`, `bumpSkill(..., verdict)` sets nextDue/intervalDays/lastResult, `#due-today-<id>` "Due today (n)" block above the ranking. Checked: seeded doc → "Due today (2)" rows Pandas + SQL, no Excel; correct → +2 days; wrong → +1 day.
- **A2 readiness score — BUILT** (v3.5): `renderReadiness()` + `#home-readiness` card between checklist and stats. Checked: seeded docs → 61, bars 60/70/50, label "Getting there."; empty state "—".
- **A5 watermark + cache sims — BUILT** (v3.5): `simWatermark`, `simCache`, registered in `playSim`, added to both prompt pick-lists, viewBox 320×150. Checked: captions advance, shapes render.
- **A1 delivery metrics — spec received, not built yet.**
- **A4 interleaving + confidence — spec received, not built yet.**
- Cross-check agents for A2, A3, A5 running.

---

## Wave 1 — the feedback loop (biggest gap vs competitors)
- **A1** Delivery metrics from the transcript — filler words, repeated phrases, words-per-minute, speaking time (from the `saaras` transcript we already get).
- **A2** Readiness score on Home — one number from gap score + practice average + skill ranking, with criteria shown.
- **A3** Spaced repetition for skill quizzes — per-skill `nextDue` (SM-2 style), "Due today" list in Targets.
- **A4** Interleaving + confidence rating — mixed-skill quiz session; confidence before the verdict → calibration line.
- **A5** New sims 1 — watermark / late-arriving events; cache hit vs miss.

## Wave 2 — practice depth
- **A6** New sims 2 — index scan vs seek; join types (inner/left/full).
- **A7** Answer timer + speaking time — visible 60–90 s countdown, time recorded per answer.
- **A8** Applied-jobs tracker + CSV export — saved/applied/interview/rejected, note + date.
- **A9** Daily reminder — browser notification "time to practise" + time picker in Settings.
- **A10** Tailored resume bullets per missing keyword (from the gap report).

## Wave 3 — match to the market
- **A11** ATS check (resume vs JD) — 0–100 with keyword match, structure, impact, format; labelled as an estimate.
- **A12** Company-specific questions — styled to the target company field.
- **A13** Round / stage templates — screening → technical → hiring manager → behavioural presets.
- **A14** Progress dashboard — 7-day chart, streak, sessions, average from stored history.
- **A15** Session replay — recorded answer audio + transcript per question.

## Wave 4 — robustness & polish
- **A16** Code answer box for technical rounds (textarea, no execution).
- **A17** Backup & sync polish — export/import round-trip, account upload/download copy.
- **A18** Accessibility pass — keyboard order, focus rings, aria-live, contrast, tap targets.
- **A19** Robustness — offline/CDN-blocked paths, API retry, empty states, error copy.
- **A20** Docs & trust copy — README, About text, data destinations, privacy note.

## Wave 5 — question quality
- **A21** Difficulty calibration by level (fresher / 1–3 yrs / 3–5 yrs / senior).
- **A22** Follow-up depth — one follow-up per answer, grounded in what was said.
- **A23** JD requirement → question coverage — each requirement gets at least one question.
- **A24** Question de-duplication across sessions (history-aware prompt).
- **A25** STAR structure detection in the answer (S/T/A/R present or missing).

## Wave 6 — feedback quality
- **A26** Rubric-based scoring per question type (technical vs behavioural weights).
- **A27** Rewrite the candidate's own answer (not a generic model answer).
- **A28** "What to improve" as a checklist with a concrete example per item.
- **A29** Compare with the previous attempt on the same question (score diff).
- **A30** Score explanation with quoted evidence from the answer.

## Wave 7 — gap analysis
- **A31** Gap re-run diff — score change since the last report, per criterion.
- **A32** Per-criterion advice lines in the gap report.
- **A33** Salary sanity check by role/city (₹ LPA range hint).
- **A34** Target suggestions from the resume (3 roles worth targeting).
- **A35** Location + remote preference weighting in job ranking.

## Wave 8 — jobs
- **A36** Feed de-duplication + freshness (posted date).
- **A37** Saved / shortlisted jobs.
- **A38** Job description preview inside the card.
- **A39** Match % per job with a one-line reason.
- **A40** India filters — work mode (remote/hybrid/onsite), experience range.

## Wave 9 — practice UX
- **A41** Voice answer flow polish — record, stop, re-record, error states.
- **A42** Transcript editable before submit.
- **A43** Keyboard shortcuts (Ctrl+Enter to submit).
- **A44** Session history detail view.
- **A45** Session summary card with copy-as-text.

## Wave 10 — explainer & sims
- **A46** Skewed join vs salted join sim.
- **A47** Shuffle / exchange sim.
- **A48** Idempotent MERGE vs duplicate insert sim.
- **A49** Gap radar sim (criteria scores, grows after practice).
- **A50** STAR builder sim from the candidate's own answer.

## Wave 11 — explainer & sims 2
- **A51** Filter-before-join / query plan sim.
- **A52** Rate limiter token bucket sim.
- **A53** B-tree index lookup sim.
- **A54** CAP theorem sim.
- **A55** "Predict first" interaction in sims (guess, then see).

## Wave 12 — learning loop
- **A56** Daily goal + streak counter.
- **A57** Weekly review summary (card + copy).
- **A58** "Weakest skill of the day" nudge on Home.
- **A59** Re-ask missed mock-interview questions later (spaced).
- **A60** Retry queue for wrong quiz answers.

## Wave 13 — resume
- **A61** Section parser — skills / experience / education split.
- **A62** Resume quality checks — bullet has a number, starts with an action verb.
- **A63** Length / page advice.
- **A64** Multiple resume versions per target.
- **A65** Download the tailored bullets as a text file.

## Wave 14 — data & privacy
- **A66** Export/import round-trip with a schema version.
- **A67** "Delete all my data" confirmation + clear result.
- **A68** "What leaves my browser" audit page.
- **A69** PII scrub review — LinkedIn URL, DOB formats, ID numbers.
- **A70** Account sync conflict handling.

## Wave 15 — accessibility & language
- **A71** aria-live + labels pass.
- **A72** Full keyboard navigation.
- **A73** Contrast + font-size pass.
- **A74** Interview-language coverage audit (11 languages).
- **A75** prefers-reduced-motion respected everywhere.

## Wave 16 — performance & reliability
- **A76** Offline behaviour (PouchDB local, no network).
- **A77** API retry / backoff + honest error messages.
- **A78** Loading states / skeletons.
- **A79** CDN dependency failure handling (PouchDB, pdf.js, mammoth, anime.js).
- **A80** Very long resume handling (truncate + tell the user).

## Wave 17 — onboarding & guidance
- **A81** First-run onboarding (3 steps).
- **A82** Empty states with a clear next action.
- **A83** "Try with a sample resume" demo button.
- **A84** Help / FAQ section.
- **A85** "How it works" short page.

## Wave 18 — habits
- **A86** Reminder scheduling (local, no push server).
- **A87** Daily goal progress on Home.
- **A88** Weekly summary card.
- **A89** Daily challenge question.
- **A90** Milestones (first mock, first 80+ skill, 7-day streak).

## Wave 19 — local measurement
- **A91** Local stats — sessions per week.
- **A92** Per-skill improvement chart over time.
- **A93** "Time to ready" estimate from the readiness score trend.
- **A94** Funnel hints — resume → target → practice, where the user stopped.
- **A95** Score consistency check between attempts.

## Wave 20 — final QA & release
- **A96** Full regression script covering all 6 tabs.
- **A97** Cross-browser check (mobile Chrome/Safari engine).
- **A98** README + docs refresh.
- **A99** Privacy/trust copy audit.
- **A100** Final no-drift audit + release notes.

---

## Status board

| Wave | Agents | Charters | Research | Spec | Built | Cross-check | Score | State |
|---|---|---|---|---|---|---|---|---|
| 1 | A1–A5 | feedback loop | done | done | A2 ✓ A3 ✓ A5 ✓ (v3.5→v3.8) · A1, A4 pending | A3 ✓ 8.0 · A2 ✓ 8.0 · A5 7.8→recheck | A2 8.0 SAT · A3 8.0 SAT · A5 pending | in progress |
| 2 | A6–A10 | practice depth | – | – | – | – | – | queued |
| 3 | A11–A15 | market match | – | – | – | – | – | queued |
| 4 | A16–A20 | robustness | – | – | – | – | – | queued |
| 5 | A21–A25 | question quality | – | – | – | – | – | queued |
| 6 | A26–A30 | feedback quality | – | – | – | – | – | queued |
| 7 | A31–A35 | gap analysis | – | – | – | – | – | queued |
| 8 | A36–A40 | jobs | – | – | – | – | – | queued |
| 9 | A41–A45 | practice UX | – | – | – | – | – | queued |
| 10 | A46–A50 | sims | – | – | – | – | – | queued |
| 11 | A51–A55 | sims 2 | – | – | – | – | – | queued |
| 12 | A56–A60 | learning loop | – | – | – | – | – | queued |
| 13 | A61–A65 | resume | – | – | – | – | – | queued |
| 14 | A66–A70 | data & privacy | – | – | – | – | – | queued |
| 15 | A71–A75 | a11y & language | – | – | – | – | – | queued |
| 16 | A76–A80 | performance | – | – | – | – | – | queued |
| 17 | A81–A85 | onboarding | – | – | – | – | – | queued |
| 18 | A86–A90 | habits | – | – | – | – | – | queued |
| 19 | A91–A95 | measurement | – | – | – | – | – | queued |
| 20 | A96–A100 | QA & release | – | – | – | – | – | queued |

---

# Applicant test track — 20 waves × 5 = 100 applicant agents

After (and alongside) the build loop, the same 100-ticket grid is re-run as **real-applicant testing**: each agent is a
job seeker who uses the site end-to-end to learn, build skills and compete in a hard market — then reports what broke,
what confused them, what they actually learned, and a 0–10 score on "would this help me get the job".

**Persona brief every applicant agent gets:** act like the persona, not a QA script — read the page, try to reach your
goal (add resume → find jobs → set target → gap → skill ranking → practise → mock interview → explainer → readiness),
note every moment of confusion, every dead end, every piece of copy that does not make sense for you. AI calls are
stubbed (no real key) — say where real model quality would matter.

**Wave themes (5 personas each):**
| Wave | Theme | Wave | Theme |
|---|---|---|---|
| 1 | Freshers 0–1 yr (analyst, student, non-CS, tier-3, intern) | 11 | Seniority mismatch (above / below / overqualified) |
| 2 | Early career 1–3 yr (DE, BI, backend, QA→analyst, support) | 12 | Resume edge cases (1 vs 3 pages, no numbers, gap, switch) |
| 3 | Mid 3–6 yr (senior analyst, AE, ML, product, consultant) | 13 | Job-hunt stage (just started → 20 apps no calls → final round) |
| 4 | Senior 6–10 yr (staff DE, DS, analytics mgr, EM, architect) | 14 | Device: 360px budget phone, small screen, slow network, one hand |
| 5 | Career switchers (teacher, ops, sales, finance, defence) | 15 | Accessibility (low vision, colour blind, keyboard, screen reader) |
| 6 | Returns / freelancers / part-time / remote | 16 | Trust & privacy (wary user, data destinations, delete, export) |
| 7 | Tier-2/3 cities (Jaipur, Indore, Coimbatore, Bhubaneswar, Guwahati) | 17 | Habit & learning (15 min/day, streak, spaced review, mixed) |
| 8 | Languages (Hindi, Tamil, Telugu, Bengali, Marathi) | 18 | Technical depth (SQL, Spark, Airflow, dbt, cloud, stats) |
| 9 | Salary bands (₹3–6, 6–12, 12–25, 25–50, 50+ LPA) | 19 | Behavioural / HR (tell me about yourself, weakness, salary) |
| 10 | Domains (health, fintech, e-commerce, edtech, logistics) | 20 | Stress (long session, many targets, big resume, edge inputs) |

**Score for an applicant ticket:** 0–10 on (a) did I understand what to do next, (b) did the site make me practise the
right thing, (c) did I learn something I could use in an interview, (d) would I come back tomorrow, (e) would I trust it
with my resume. Satisfied = mean ≥ 8 and no P1/P2 bug. Else → back to the build loop.

---

# Design track — 20 design agents (4 waves × 5) → top-class website

Each design agent reviews the LIVE build (screenshots at 360px and 1280px, DOM/CSS read) and delivers a **design spec**:
the problem it sees (with a screenshot reference), the exact CSS tokens / markup / copy change, and a before/after
description. The main agent implements; a second agent re-checks the built result. Same rubric + gate (mean ≥ 8, no P1/P2).

**Design bar (what "top class" means here):** one clear primary action per screen · consistent spacing scale (4/8px
steps) · a 5-step type scale · AA contrast (4.5:1) on all text · tap targets ≥ 44px · every state designed (empty,
loading, error, success) · motion only where it teaches · no dead space, no orphan words, no clipped labels · the same
visual language on mobile and desktop (not "app on phone, form on desktop").

**Wave D1 — foundations**
- **D1** Type scale & vertical rhythm (font sizes, line-height, heading hierarchy, no orphan wraps)
- **D2** Layout grid & spacing (content column 1040, card padding, gaps, form widths 640, two-column rules)
- **D3** Colour system & contrast (palette tokens, AA check, semantic colours: success / warn / danger / info)
- **D4** Iconography, logo & brand (brand mark, favicon, illustrations, emoji-free icons, alignment)
- **D5** Motion & transitions (durations, easings, reduced-motion, page/tab transitions, toast)

**Wave D2 — screens**
- **D6** Home: hero, checklist, readiness card, stats, recent practice
- **D7** Resume tab: paste box, upload zone, analysis result, error states
- **D8** Jobs tab: cards, chips, match reasons, official-search links
- **D9** Targets: target cards, gap report (score ring/bars, skills), skill ranking, due-today
- **D10** Practice: setup, question, answer box, feedback card, explainer + sims

**Wave D3 — components & states**
- **D11** Empty states (every tab, with the next action)
- **D12** Loading / busy states (progress, skeletons, disabled buttons)
- **D13** Errors & toasts (inline errors, toast position, copy, the "Open Settings" link)
- **D14** Forms: labels, placeholders, validation timing, field widths, required marks
- **D15** Buttons & hierarchy (primary / ghost / tiny, sizes, disabled, focus ring)

**Wave D4 — polish**
- **D16** Mobile ergonomics at 360px (tap targets, thumb reach, bottom nav, sticky header, keyboard)
- **D17** Accessibility (contrast, focus order, aria-live, labels, reduced motion)
- **D18** Microcopy & tone (short English sentences, no jargon, consistent verbs, numbers formatting)
- **D19** Data density & scannability (lists, bars, tables, numbers aligned, truncation with titles)
- **D20** Final visual QA (consistency audit across all 6 tabs, desktop + mobile, before/after gallery)

| Wave | Agents | State |
|---|---|---|
| D1 | D1–D5 | D1 type + D2 layout running |
| D2 | D6–D10 | queued |
| D3 | D11–D15 | queued |
| D4 | D16–D20 | queued |

## Scores so far

| Ticket | Score | State |
|---|---|---|
| A3 spaced repetition | 8.0 | SATISFIED (P3s fixed in v3.6) |
| A2 readiness score | 8.0 | SATISFIED (P3s fixed in v3.8) |
| A5 watermark + cache sims | 8.0 → 7.8 | NOT SATISFIED at 7.8 → P3s fixed in v3.8 → final re-check running |
| Applicant W1 · Sneha (switcher) | 7.4 | NOT SATISFIED — 2 P2 (courses never rendered; criteria weights hidden) |
| Applicant W1 · Arjun (MSc Physics) | 7.6 | NOT SATISFIED — 2 P2 (blank animation box; search links drop the city) |
| Applicant W1 · Rohit (fresher student) | – | running |
