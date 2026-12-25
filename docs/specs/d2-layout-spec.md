# D2 — Layout grid & spacing spec (Interview Prep, v3.7)

Measured with getBoundingClientRect in headless Chromium on the local copy (1280×800 and 360×640, seeded state: 1 target, 1 gap report with 6 criteria / 6 skills / 4 next steps / 3 trends, 6 skill scores, 2 practice sessions).

## Findings (measured)

| Item | Measured | Verdict |
|---|---|---|
| Spacing values in styles.css | 18 distinct px values, 8 on the 4px grid | not a scale |
| Rendered spacing declarations | 1,093 total, 50% off-grid (10px ×185, 6px ×150, 14px ×57) | half-aligned |
| Card | padding 14px 16px, margin-bottom 12px | off-grid |
| Gaps in use | 6 / 8 / 10 / 16 px (row, grid2, checklist, grid) | four different steps |
| main padding | 22 / 28 / 30 px desktop, 14 px mobile | off-grid |
| Content column @1280 | 984px (x=148 → 1132) | ok |
| Content column @360 | 332px (14px gutters) | ok |
| Desktop grid | 540px + 16px + 428px (Targets, Practice) | ok |
| Settings card @1280 | card 984, input 640 → 344px (35%) dead band | fix |
| Resume textarea / filebtn @1280 | 640 in a 984 card, same dead band | fix |
| Targets dead space | left form 596 tall beside a 2,045 card → 1,449px empty | fix |
| Practice dead space | right guide 53px (collapsed) beside a 696px form → 92% empty | fix |
| Home @360×640 | sticky header 87 + hero art 300 + hero card 189 → checklist item 1 top = 614 (26px visible, fully visible at 708) | fix |
| Sticky header | 87px @360 (14% of 640 viewport), 63px @1280, stays at top:0 after scroll | reduce hero instead |
| Targets card @360 | 2,274px = 3.55 screens; gap report 1,344 + ranking 708 | fix |
| First Practise button @360 | y = 2,517 = 3.9 screens from top | fix |
| Practise button height | 32px (`.btn.tiny`) | fix (<44) |

## Spec — tokens

```css
:root {
  --sp-1: 4px;  --sp-2: 8px;  --sp-3: 12px;
  --sp-4: 16px; --sp-5: 24px; --sp-6: 32px;
  --col-form: 540px;   /* every form column, all tabs */
  --col-aside: 428px;  /* every context column */
  --w-content: 984px;  /* 540 + 16 + 428 */
}
```

Rules
1. Every padding / margin / gap resolves to `--sp-1 … --sp-6`. 14px → 16px or 12px; 10px → 8px or 12px; 6px → 8px or 4px; 22/30 → 24/32.
2. Card padding `var(--sp-3) var(--sp-4)`, card bottom margin `var(--sp-3)`, card grid gap `var(--sp-3)`.
3. Width tiers: a form card = 540 (its fields fill it); a data/prose card = 984.
4. Any tappable control ≥ 44px in both dimensions.
5. Grid gap on desktop = `var(--sp-4)` (16px, already true).

## Changes (before → after)

### (a) Mobile hero — first checklist item in the first viewport

before
```css
.hero-art { margin: 0 0 12px; }
.hero-art img { height: 300px; object-position: 50% 8%; }
.hero h2 { margin: 0 0 6px; font-size: 1.3rem; }
```
after
```css
@media (max-width: 819px) {
  .hero-art { margin-bottom: var(--sp-2); }
  .hero-art img { height: 140px; object-position: 50% 30%; }
  .hero { padding: var(--sp-3) var(--sp-4); }
  .hero h2 { font-size: 1.15rem; margin-bottom: var(--sp-1); }
  .hero .muted { font-size: .9rem; }
}
```
Measured result @360×640: hero art 300 → 140, hero card 189 → 167, checklist item 1 top 614 → 428 (bottom 522). Item 1 **and** item 2 (530–602) are inside the 640 viewport.

### (b) Targets card — Practise above the report, report sections collapsible

before (DOM order inside `.card.target`): header → gapreport → skillrank
after — CSS reorder (no JS):
```css
.card.target { display: flex; flex-direction: column; }
.card.target > .jobtop   { order: 1; }
.card.target > h3        { order: 2; }
.card.target > p         { order: 3; }
.card.target > .row      { order: 4; }
.card.target > .skillrank{ order: 5; margin-top: var(--sp-3); }
.card.target > .gapreport{ order: 6; }
.ranklist li, .duelist li { min-height: 44px; }
.btn.tiny { min-height: 44px; }
```
plus one HTML change in `gapReportHtml()`: wrap the `How this was scored` (`<ul class="crit">`), `Skills vs the target` (`<ul class="skilllist">`) and `Trending for this role` blocks — heading + list — in a single
```html
<details class="gap-more"><summary>Full breakdown — scoring, skills, trends</summary> … </details>
```
leaving the score, the summary, Next steps and the date always visible.

Measured: first Practise y 2,517 → 1,171 @360 (and 1,633 → 516 @1280); card 2,274 → 1,466 @360 and 2,044 → 1,410 @1280 with the `<details>` closed (3.55 → 2.3 screens).

### (c) Desktop columns — one meaning per column

Left column = the action (form), sticky. Right column = context (guide / ranking / report).

before
```css
#tab-targets { display: grid; grid-template-columns: 540px 1fr; gap: 16px; align-items: start; }
#practice-setup { display: grid; grid-template-columns: 540px 1fr; gap: 16px; align-items: start; }
```
after
```css
@media (min-width: 820px) {
  #tab-targets, #practice-setup {
    grid-template-columns: var(--col-form) var(--col-aside);
    gap: var(--sp-4);
  }
  #tab-targets > .card, #practice-setup > .card {
    position: sticky; top: 96px;   /* 63px header + 16 gap + 17 slack */
  }
}
```
plus one line in `init()`: open the Practice guide on desktop —
`if (matchMedia('(min-width: 820px)').matches) $('details.guide').open = true;`

Measured: Practice right column 53 → 553px (form 696) — 92% empty → 20%. Targets form now travels with the reader instead of leaving 1,449px blank.

### (d) Card widths aligned

before
```css
#tab-resume textarea, #tab-settings input, #tab-settings select { max-width: 640px; }
#tab-resume .filebtn { max-width: 640px; }
#tab-settings hr { max-width: 640px; margin-left: 0; }
```
after
```css
@media (min-width: 820px) {
  #tab-settings > .banner + .card,
  #tab-resume > .banner + .card { max-width: var(--col-form); }
  #tab-resume textarea, #tab-settings input, #tab-settings select,
  #tab-resume .filebtn, #tab-settings hr { max-width: none; }
}
```
(Note: use `.banner + .card`, not `:first-of-type` — the banner is the first `div`, so `:first-of-type` never matches the card.)

Measured: Settings card 984 → 540, input 640 → 506 (full card width); Resume card 984 → 540, textarea 640 → 506. Data cards (Account, Database, About) stay 984.

## Verification steps

1. Serve locally, 360×640: `document.querySelector('#home-checklist li').getBoundingClientRect().bottom <= 640`.
2. 360×640, Targets: first `#targets-list [data-act="quiz"]`.top < 1200; card height < 1600 with `<details>` closed.
3. All viewports: every `button, .btn, label.btn` has height ≥ 44 and width ≥ 44.
4. 1280: card widths ∈ {540, 984}; `#api-key` width === card width − 34; `#tab-targets` computed `grid-template-columns` = "540px 428px".
5. 1280, Targets scrolled to 1500: `.card` (form) `getBoundingClientRect().top === 96`.
6. Every tab at 360 and 1280: `document.documentElement.scrollWidth <= innerWidth`.
7. Regression: `.card.target` children order (getComputedStyle order) = jobtop, h3, p, row, skillrank, gapreport; no text clipped in `.ranklist .rname` (ellipsis intended).

## Risk

- Sticky form beside a 2,186px card is unusual on desktop; if it feels pinned, fall back to `position: static` only for `#tab-targets > .card`.
- The `<details>` wrapper edits `gapReportHtml()` in app.js — re-run `renderTargets()` and check the empty/error states still render.
- 44px rows add ~140px to the card; the `<details>` collapse more than pays for it.
- 540px Settings/Resume cards at desktop are narrower than the Database/About cards — deliberate (form vs data tier), but it is a visible change; revert by keeping those cards 984 and letting inputs fill (`max-width:none` only).
- The `details.guide` open-on-desktop line adds JS; if JS is unavailable the guide stays collapsed (degrades to today's behaviour).
- No colour, type or contrast change is proposed here; the 50% off-grid spacing cleanup (10px/14px → tokens) is a mechanical pass over styles.css and should be done file-wide, not only in the rules above.
