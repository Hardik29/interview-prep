**Evidence**
- Interleaving beats blocked practice: g = 0.40 over 53 classroom studies; g = 0.34 maths, negative for word lists [cite:b8a62bdf],[cite:d9067f8d]. Caveat: no significant effect with immediate feedback, which we give [cite:b8a62bdf].
- Judgements of learning are inflated by illusions of competence [cite:2bb6ebe0]; high-confidence errors are hypercorrected once feedback follows [cite:618d458a] — "certain but wrong" is the highest-value line. Brainscape and Quizlet ask a confidence rating [cite:070e57ca],[cite:545ed24b].

**Spec (data, UI, copy)**
*Data* — `ui.quiz` becomes `ui.session`:
`{targetId, mode:'mixed'|'single', skills:[], idx, queue:[{skill}], phase:'loading'|'answer'|'confidence'|'result'|'done', question, hint, answer, confidence:'low'|'mid'|'high', verdict, oldScore, newScore, delta, results:[{skill,verdict,confidence,delta}]}`
Skills = `Object.values(skillDocs[targetId].items).sort(by score asc).slice(0,3)`; queue = 6 entries round-robin (2 each, never adjacent).
Prompt: reuse `quizQuestionPrompt(t, entry.skill, prev)` (`prev` = that skill's `asked[]`) — no new endpoint.
Bump: reuse `bumpSkill`, today's deltas (15/7/2), on the entry's skill, once per graded answer.
Persist: `items[key].log = (…||[]).concat([{at,verdict,conf,delta}]).slice(-20)`. Confidence never enters `quizGradePrompt`.

*UI / copy*
- In `skillRankingHtml`, under the heading: `<button id="mixed-btn-${t.id}" data-act="quiz-mixed" data-target="${t.id}">Mixed practice</button>` + `<p class="muted small">6 questions. Your 3 weakest skills.</p>`
- "Check my answer" opens phase `confidence`, no API call: `<p id="quiz-conf-q">How sure are you?</p>`, buttons `#conf-low` "Not sure", `#conf-mid` "Fairly sure", `#conf-high` "Certain" (`data-act="quiz-conf" data-conf="low|mid|high"`).
- Result card adds `<p id="quiz-calib" class="calib">` above the score line. Right: "You were certain — and you were right." (same for "fairly sure", "not sure"). Wrong: certain → "You were certain — but the answer was wrong. This is the one to remember."; mid → "You were fairly sure — but the answer was wrong."; low → "You weren't sure — and you were wrong. Worth a second look."
- `quiz-next` advances `idx`; then render `<div id="mixed-done">` "Mixed set finished" with a `score → score (+n)` line per skill.

**Edge cases**
One skill → hide button; two → queue over two. Grade fails → keep confidence, allow retry. Close mid-set → queue dropped, saved bumps stand. `deleteTarget` clears `ui.session`.

**Test plan**
Playwright headless; `addInitScript` stubs `window.fetch` for api.sarvam.ai (call 1 question JSON, call 2 `{"verdict":"wrong",…}`); seed `skills:1` via `DB.put`, scores 30/50/70/90.
1. `#mixed-btn-1` visible; click → queue = 3 lowest skills, length 6, no adjacent repeats; 1 fetch.
2. Fill `#quiz-answer`, click `quiz-submit` → `#conf-high` visible, still 1 fetch.
3. Click `#conf-high` → `#quiz-calib` = "You were certain — but the answer was wrong…", score 30→32, `log[0]` = {conf:'high',verdict:'wrong',delta:2}.
4. `quiz-next` ×5 → `#mixed-done`; totals match `results`.
5. Clear key → toast, 0 fetches. 6. 360×640: no horizontal scroll, buttons ≥44px.

**Risks/effort**
~1 day, ~80 lines JS, ~10 CSS, no new deps. Risks: modest effect, attenuated by immediate feedback; confidence self-reported; 12 API calls per set.

Self-score — scope fit 9 · evidence 8 · value 8 · mobile UX 8 · privacy 9 · testability 9.
