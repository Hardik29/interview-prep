# A3 — Spaced repetition for skill quizzes (spec)

## Evidence
Cepeda et al. 2006 (317 experiments): spaced study beats massed, and the best gap grows with how long you need to remember. (Cepeda, Pashler, Vul, Wixted & Rohrer, 2006, Psychological Bulletin 132:354–380) Effect is real but modest (briefed g≈0.20). SM-2 is a 35-year-old, simple interval algorithm still used by Anki; FSRS predicts recall better (log loss 0.37 vs 0.55 on Anki logs) but needs per-card review history. (open-spaced-repetition SRS benchmark; Expertium benchmark notes) We ship SM-2-lite now, keep fields so FSRS can follow. Apps show a due count first ("Due today"), then the list.

## Spec

**Data** — per item in `skills:<targetId>.items[key]`, add: `nextDue` (epoch ms; absent/0 = due), `intervalDays` (number, 0 for new), `ease` (default 2.5, stored, unused v1), `lastResult` ('correct'|'partial'|'wrong'). Existing fields unchanged.

**Rule** — run inside `bumpSkill` on graded result, `now = Date.now()`:
- correct: `intervalDays = intervalDays < 1 ? 2 : min(180, intervalDays*2)`
- partial: `intervalDays = max(1, intervalDays)`
- wrong: `intervalDays = 1`
- then `nextDue = now + intervalDays*86400000`.
New item (no `nextDue`) counts as due. Pure helper `dueInfo(item, now)` returns `{due, label}`.

**UI** — in `skillRankingHtml(t)`, above `<ul class="ranklist">`, add `<div id="due-today-${t.id}" class="due-today">` (only when n>0): `<h4 id="due-count-${t.id}">Due today (n)</h4>`, `<p class="muted small">`, then `<ul class="duelist">`; each row `<li id="due-${t.id}-${key}">` holds skill name, last score (`lastResult`, score), label, and `<button id="due-practise-${t.id}-${key}" class="btn ghost tiny" data-act="quiz" data-target data-skill>Practise</button>` — same handler as ranking, calls `startQuiz(targetId, skill)` unchanged. Show max 5 rows, then "and N more". Due = `nextDue` absent or `<= now`; sort by lowest score.

**Copy** — "Due today (3)" · "Practise these again today." · "due today" · "due tomorrow" · "in 3 days" · button "Practise". Empty: block hidden.

## Edge cases
No skills doc → no block. `nextDue` long past → "due today", never "overdue". Day = rolling 24h from `nextDue`, not midnight. API error before grading → no scheduling change. Unknown verdict → partial. Target deleted → doc removed already. Export/import carries fields. Two tabs: last write wins (existing behaviour).

## Test plan (headless, Playwright)
Seed via `page.evaluate`: put `skills:1` with SQL `{score:80}` (no nextDue), Excel `{score:60,nextDue:now+3d,intervalDays:2}`, Pandas `{score:40,nextDue:now-1d,intervalDays:1}`. Fake clock with `page.addInitScript(() => { Date.now = () => 1767225600000 })`. Open Targets: expect `#due-count-1` = "Due today (2)"; rows SQL, Pandas; no Excel row. Call `bumpSkill(1,'SQL',15)` with verdict correct → `nextDue` = now+2d; wrong → now+1d. Advance fake clock 3 days, `renderTargets()` → Excel row appears "due today". Viewport 360px: no horizontal scroll.

## Risks / effort
~1–2 h, ~80 lines `app.js` + small CSS. Risks: grading needs Sarvam key (test scheduler pure); partial rule is a judgement call; due counts can nag — cap at 5; FSRS later needs a review log (keep `lastResult`).

**Self-score (0–10):** scope fit 9 · evidence 7 · value 8 · mobile UX 8 · privacy 9 (local only) · testability 9.
