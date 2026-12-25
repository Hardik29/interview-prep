## Design (coordinates + timeline)

ViewBox **0 0 320 150** both. Reuse `.sim-dot`, `.sim-box`, `.sim-t`, `.sim-hint`, `.sim-flow`. New CSS: `.sim-wm{stroke:var(--warn);stroke-width:2;stroke-dasharray:5 5}`, `.sim-tag{font-size:11px;font-weight:800;fill:var(--teal)}`, `.sim-tag.miss{fill:#c0392b}`, `.sim-dot.late,.sim-dot.miss{fill:var(--sun)}`, plus `transform-box:fill-box;transform-origin:50% 50%` on `.sim-dot`.

**1. `simWatermark(svg, cap)`.** `line.sim-flow x1=16 y1=96 x2=304 y2=96`; five dots `cx=40,80,120,160,200 cy=96`; watermark `line.sim-wm x1=220 y1=30 x2=220 y2=112` + `text.sim-hint x=220 y=22` "watermark"; late dot `circle.sim-dot.late cx=288 cy=134`.
Timeline: t0 dots opacity[0,1] scale[0,1] 260ms stagger 90 easeOutCubic; t400 watermark+label opacity[0,1] 300ms easeOutCubic; t750 dots at x<220 scale[1,1.12,1] 500ms easeOutElastic stagger 80; t1500 late dot in 400ms easeOutBack + caption swap; t1950 translateX−138 (→x=150,y=134) 650ms easeInOutSine; t2650 `text.sim-hint x=16 y=140` "ts 120 < watermark 220 → dropped" opacity[0,1] 300ms linear, dot opacity→0.35.

**2. `simCache(svg, cap, data)`.** Cache `rect.sim-box x=120 y=44 w=80 h=44 rx=10` + `text.sim-t x=160 y=72` "Cache"; DB `rect.sim-box x=224 y=98 w=80 h=40 rx=10` + `text.sim-t x=264 y=123` "DB"; Req1 `circle.sim-dot cx=40 cy=66`; Req2 `circle.sim-dot.miss cx=40 cy=118`; tags `text.sim-tag x=160 y=34` "HIT", `text.sim-tag.miss x=264 y=90` "MISS".
Timeline: t0 req1 in 250ms easeOutCubic; t250 translateX+74 (→114) 600ms easeInOutSine; t850 cache scale[1,1.08,1] 500ms easeOutElastic + HIT in 300ms; t1500 req1 translateX−74 500ms easeInOutSine; t2200 caption swap, req2 in 250ms; t2450 translateX+178 (→218) 700ms easeInOutSine; t3200 DB scale[1,1.06,1] 400ms + MISS in 300ms; t3600 req2 translateX−98 (→120) 500ms easeInOutSine; t4150 cache scale[1,1.06,1] 400ms easeOutCubic.

## Caption & simData

Watermark: "Events on time — watermark at 220 has passed." → "A late event arrives; its timestamp is behind the watermark — dropped."
Cache: "Request 1 asks for a key the cache holds." → "HIT: served from cache." → "Request 2 misses: read from the database, then fill the cache."
simData: optional — `simData.cacheKey` (≤10 chars) for cache; both must work with `{}`, never throw.

## Prompt change

`explainPrompt` (~L712) and `skillExplainPrompt` (~L1849): add to the pick-list `"watermark" (streaming events arriving late vs event time/watermark), "cache" (a request hitting or missing a cache)`; both JSON enums become `"sim":"partitions|pipeline|beforeafter|steps|watermark|cache|none"`. Rule: watermark only for event time vs processing time; cache only for cache hit/miss or cache-aside; else none.

## Test plan

1. Set a saved explainer to `sim:"watermark"`, then `"cache"`; Replay: captions swap at t1500/t2200, no clipping at 360px.
2. Unknown kind still falls to `simSteps`; `{}` renders defaults.
3. Pick-rate over 6 topics (Kafka watermark→watermark, Redis cache-aside→cache, joins/REST→none): ≤2 non-none.
4. Grep both prompts; one live run.

## Risks/effort

~70 lines JS (2 functions, 2 dispatch lines, 1 ternary edit) + 5 CSS lines; ~half a day. Risks: model may over-pick watermark for any streaming topic (explicit rule mitigates); cache runs 4.1s — trim to 3.5s if slow; no reduced-motion handling (pre-existing).

**Self-score:** scope fit 9 · evidence 9 (app.js L699–716/756–900/1841–1856; styles.css L345–367) · value 8 · mobile UX 8 · privacy 10 · testability 8.
