**Evidence**
- LinkedIn: readiness is a low/medium/high band per session, shown with strengths, gaps and transcript examples. [cite:58be2b79]
- Teal: 0–100 from 15+ checks, 80+ "good"; issue cards under the score carry the detail. [cite:5155c234],[cite:7fa75462]
- Jobscan: 75% target, ranked criteria, and "not a score assigned by the employer's ATS". [cite:19d3cd9b],[cite:66d7bfbd]
- Rezi: 1–100 from 23 weighted checks in 5 groups; disclaims an ATS score. [cite:ef536846],[cite:20f8d3dd]
Lesson: number beside parts, band, disclaimer.

**Spec**

Formula — in renderHome(), from docs in memory, no API call:
- G = score of the gap doc for the newest target (max created_at).
- P = mean(state.history[].avg) × 10.
- S = 100 × share of skills:<targetId>.items scoring ≥ 70.
- readiness = round(0.5G + 0.3P + 0.2S), clamp 0–100.
Weights: const READY_W = {gap:50, practice:30, skills:20}. A missing component is dropped and the rest renormalised. Fewer than two → partial.

UI — new card between #home-checklist and #home-stats: `<div class="card" id="home-readiness" aria-live="polite">`. renderHome() fills:
- #readiness-num — 2rem, reuse .gapscore.
- #readiness-label — 80+ "Strong. Keep practising." · 60–79 "Getting there." · 40–59 "Needs work." · <40 "Early days."
- #readiness-bars — reuse `<ul class="crit">`: "Match to target" (G), "Practice answers" (P), "Skills at 70+" (S); .bar i width = value, value at right.
- #readiness-note — "A guide for you. Not an employer score." + "Based on 1 target and 4 sessions."
Empty: #readiness-num "—", label "No score yet.", note "Add a target and do one mock interview.", two ghost buttons (data-act="go", data-tab targets/practice).
Partial: note appends "Practice only. Add a target." or "Add a mock interview to see practice."

**Edge cases**
No gap doc, or one older than the newest target → G missing. Skills all 0 → S = 0 (real data). NaN avg in history → skipped. Unfinished state.practice → ignored. 80 exactly → "Strong". esc() all copy; Math.round all numbers.

**Test plan** (Playwright; seed via page.evaluate → DB.put → reload)
1. target + gap{score:60} + skills 80,80,50,20 (S = 50) + history avg 7.0 (P = 70) → "61".
2. Drop history → P dropped → "57", no practice bar.
3. Empty DB → "—", empty-state copy, no bars.
4. 360px: no horizontal scroll (scrollWidth ≤ innerWidth).
5. Reload → same number; zero network calls.

**Risks/effort**
~half a day: one function, one card, reuse CSS. Risks: composite hides a weak part → bars and band always visible; AI gap score shifts on re-run → note says "based on N sessions"; weights are a judgement call → one const; with several targets the newest may not be the wanted one.

Self-score (0–10): scope fit 9 · evidence 8 · value 8 · mobile UX 8 · privacy 10 · testability 9.
