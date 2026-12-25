# A1 — Delivery metrics from the transcript

## Evidence
Interview Warmup shows insights: job-related terms, most-used words at 3+ uses — "not graded or judged" [cite:305c89b1],[cite:b49bbc27]. Yoodli reports filler count, wpm pace (advises under 170; flagged 180 as fast) and repetition [cite:9f9b2772],[cite:9abcbcb1]. Final Round AI scores pacing and fillers as separate dimensions [cite:7d4db0f9],[cite:33dfb74c]. In 138 interview videos, faster speech, more unique words and fewer fillers predicted better ratings [cite:9b80b11e]; 5 disfluencies/min did not hurt perceived effectiveness; 12/min did [cite:a47015a4],[cite:a9549415]. English conversation runs ~120–150 wpm [cite:5193bdbd].

## Spec
**data** — one pure, local `deliveryMetrics(text, speechMs)` in app.js; no API call, no new doc.
- Time speech: capture `recStart`/`recStop` in `startRecording`/`stopRecording`; add the delta to `s.practice.speechMs` in `handleRecording`; reset in `nextQuestion`.
- `words` = punctuation-stripped `text.trim().split(/\s+/).length`; `wpm` = `round(words/(speechMs/60000))` only if `speechMs>=10000 && words>=15`, else `null`.
- `fillers`: definite um, uh, erm, hmm; possible like, you know, basically, actually, literally, sort of, kind of, I mean, right — case-insensitive; `fillerPerMin = fillerCount/(speechMs/60000)`.
- `repeat`: top 3 non-stopwords with count ≥3 (Warmup's rule).
- Bands: wpm <110 slow, 110–170 good, >170 fast; filler/min ≤5 good, 6–12 watch, >12 high; length 60–220 good, <40 short, >300 long.
- Call in `submitAnswer()` before `save()`; attach `delivery` to the pushed answer.

**ui** — inside `.fbcard`, above `<h4>Your answer</h4>`: `<div class="card delivery" id="delivery-card"><h4>Delivery</h4>` with rows `#dm-wpm`, `#dm-filler`, `#dm-len`, `#dm-rep`, `#dm-summary`. Hide null rows; stack at 360px.

**copy** — "Pace: 148 wpm · Good (aim 130–150)" · "Fillers: 3 in 42s · 4/min — Good" / "11 in 40s · 16/min — High. Slow down." · "Length: 96 words · about 40s"

**storage** — `s.answers[i].delivery = {words, speechMs, wpm, fillerCount, fillerPerMin, fillers:[{w,c}], repeat:[{w,c}]}`; `finishSession()` adds `s.delivery = {avgWpm, totalFillers, avgWords, topRepeat}`. `save()` writes the `state` doc; nothing leaves the device.

## Edge cases
Typed answer (`speechMs` 0): words + repeat only, note "Pace not measured." No transcript or <15 words: no block. Non-English `s.lang`: skip filler and repeat rows, keep pace. STT drops most "um"s — label fillers "possible".

## Test plan (Playwright, 360×640, mocked chat/STT)
1. Unit (`page.evaluate`): 0 fillers → "Good"; 12 in 30s → "High"; "basically" ×3 flagged, ×2 not.
2. Typed submit → `#delivery-card` visible, `#dm-wpm` absent, `#dm-len` correct.
3. Mock STT + 40s fake clock → `#dm-wpm` reads 110–170.
4. No extra `/chat/completions` request after metrics.
5. PouchDB doc after submit → `answers[0].delivery.wpm` numeric.
6. Hindi session → no `#dm-filler`; `scrollWidth <= 360`.

## Risks / effort
Pace inflates with dead air before Stop and multi-chunk recording; filler list false-positives on "like". ~80 lines JS, ~20 CSS, no new API; 0.5 day.

**Self-score** — scope fit 9, evidence 9, value 8, mobile UX 8, privacy 10, testability 9.
