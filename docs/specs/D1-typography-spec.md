# D1 — Typography & vertical rhythm

## Findings (measured)
- **19 font-sizes, 20 line-heights** (10.88 → 32px); smallest `.tab`/`.tag` 10.88, `.src`/`.pill` 11.52.
- **Hierarchy inverted**: h1 18.4 < h2 19.2 < `.hero h2` 20.8; h3 16.32; h4 14.72; `.small` 13.12; `.muted` = body. Line-height inherited 1.45 except h1 1.2, `.qtext` 1.4, scores 1.
- **Numbers**: `#readiness-num` 32/800 but line-height **46.4px** (`<b class=gapscore>` misses `.gapscore b`) → 14px dead space; `.gapscore b` 32/32, `.fbcard .score` 32/32/800, `.stat b` 20.8, "₹12–25 LPA" 13.12; `font-variant-numeric: normal` everywhere. Letter-spacing: h4 .4416px, .src .4608px, .tag .3264px.
- **Measure**: 360 → 30–46 chars/line; 1280 → 65–74 in cards, **81–84** in Settings (78ch).
- **Orphans at 360** (last line ÷ widest): tagline 21% ("interview" alone, 58/276px), hero h2 "step" 15%, "Add your Sarvam API key" → "key" 17%.
- **Truncation**: `.ranklist .rname` 101px box, needs 166px → "Python (pand…". `.duelist .rname` collapses to **7px** → "A / d / P / S / S".
- **Tap targets**: `.btn.tiny` 32×72, `.chipbtn` 36px.

## Spec
```css
:root{--fs-xs:.75rem;--lh-xs:1.35;--fs-sm:.875rem;--lh-sm:1.45;--fs-base:1rem;--lh-base:1.45;--fs-lg:1.25rem;--lh-lg:1.25;--fs-xl:1.75rem;--lh-xl:1.15;--fs-num:2rem;--lh-num:1}
```
**xs** → .tab .tag .pill .src .buildstamp .why .btn.tiny .tagline · **sm** → .small label .chip .chipbtn .crit li .ranklist li .duelist .rname · **base** → body/p/li/h3 · **lg** → h1 h2 .hero h2 .stat b .qtext · **num** → #readiness-num .gapscore b .fbcard .score.

## Changes (before → after)
1. `.brand h1` 1.15rem/1.2, `h2` 1.2rem, `.hero h2` 1.3rem → `var(--fs-lg)/var(--lh-lg)` + `text-wrap:balance`.
2. `h3` 1.02rem → `var(--fs-base)`; `h4` .92rem/.03em → `var(--fs-sm)/.04em/var(--lh-xs)`; `.small` .82rem → `var(--fs-sm)`; `.qtext` 1.12rem/1.4 → `var(--fs-lg)/var(--lh-lg)`.
3. `.tagline` .8rem → `var(--fs-xs)/var(--lh-xs)/text-wrap:balance`; `p` add `text-wrap:pretty`.
4. `.tab` .68rem → `var(--fs-xs)`; `.chip` .82rem → `var(--fs-sm)`; `.chipbtn` .8rem/36px → `var(--fs-sm)/44px`; `.btn.tiny` 32px/.78rem → 44px/`var(--fs-xs)`.
5. `.stat b` 1.3rem → `var(--fs-lg)/var(--lh-lg)/tabular-nums`.
6. `.gapscore b` 2rem/lh 1 and `.ready-top .gapscore` 2rem → `var(--fs-num)/var(--lh-num)/tabular-nums` (fixes 46.4px box); `.fbcard .score` → `var(--fs-num)`; `tabular-nums` on `.h-score .crit b .ranklist b`.
7. `.ranklist .rname` flex 0 0 34% + ellipsis → 38%, white-space normal, text-overflow clip, overflow-wrap anywhere → 113px box, no truncation, row 42→54px.
8. `.duelist li` add `flex-wrap:wrap`; `.duelist .rname` flex 1/min-width 0 → `flex:1 1 8em;min-width:8em;white-space:normal`; add `.duelist li>.muted.small{flex:1 1 100%;order:4}` → name 7→160px, row 42→83px.
9. `@media 820` `.card p` 78ch → `.card p,.card li` 66ch (622px ≈ 65 chars/line); `.src` letter-spacing .05em.

## Before/after (360)
Home: tagline 276/58px with "interview" orphan, 46.4px line box on the 32px score, 32px Practise → balanced 164/153px tagline, 32px numeral, 44px buttons, full skill names.

## Verification steps
1. Seed (target, gap, skills, sessions); screenshot 6 tabs at 360×800 dsf2, 1280×900.
2. Font-size set over 6 tabs ⊆ {12,14,16,20,28,32}; `#readiness-num` line-height 32px; `.btn.tiny`/`.chipbtn` ≥44px; `.tab` no overflow.
3. `.ranklist .rname` no truncation; `.duelist .rname` ≥112px; tagline 2 lines 164/153px; 1280 longest `.card p` 65–72 chars/line.

## Risk
Low — CSS only. Drift ≤1.6px, taller rows (42→54, 42→83); `text-wrap` degrades silently. Watch 12px tab labels in 60px (clean) and Targets length.

## Self-score
Scope fit 9 · Evidence 10 · Value 9 · Mobile UX 8 · Risk 9 · Testability 10 → **9/10**
