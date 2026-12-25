'use strict';

/* ============================================================
   Skill levels and readiness, computed from recorded evidence only.

   Evidence record: { at, journeyId, skill, subskill, score (0-100), source: 'interview'|'quiz', roundId }
   No evidence means no score: the UI shows "not assessed", never a made-up number.
   ============================================================ */
const Progress = (() => {
  const DAY = 86400000;
  const HALF_LIFE = 30;                       // days: older results count less
  const WEIGHTS = { interview: 40, skills: 35, coverage: 10, resume: 15 };
  const clamp = (n) => Math.max(0, Math.min(100, n));
  const key = (s) => String(s || '').toLowerCase().trim();
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  function weighted(items, now) {
    let sum = 0, w = 0;
    items.forEach((e) => {
      const k = Math.pow(0.5, Math.max(0, (now - e.at) / DAY) / HALF_LIFE);
      sum += clamp(e.score) * k; w += k;
    });
    return w ? sum / w : null;
  }

  /* One row per skill of the journey: level, trend, accuracy and weak subskills. */
  function skillLevels(skills, evidence, now = Date.now()) {
    return (skills || []).map((s) => {
      const ev = (evidence || []).filter((e) => key(e.skill) === key(s.name)).sort((a, b) => a.at - b.at);
      const level = weighted(ev, now);
      const half = Math.floor(ev.length / 2);
      const trend = ev.length >= 2 ? Math.round(mean(ev.slice(-Math.max(1, half)).map((e) => e.score)) - mean(ev.slice(0, Math.max(1, half)).map((e) => e.score))) : null;
      const subs = {};
      ev.forEach((e) => { if (e.subskill) (subs[e.subskill] = subs[e.subskill] || []).push(e.score); });
      return {
        name: s.name, subskills: s.subskills || [],
        level: level == null ? null : Math.round(level),
        attempts: ev.length,
        accuracy: ev.length ? Math.round(100 * ev.filter((e) => e.score >= 70).length / ev.length) : null,
        trend, lastAt: ev.length ? ev[ev.length - 1].at : 0,
        weak: Object.entries(subs).map(([name, v]) => ({ name, score: Math.round(mean(v)) })).filter((x) => x.score < 65).sort((a, b) => a.score - b.score),
      };
    });
  }

  /* Readiness for one journey (one company and role). Null until something was assessed. */
  function readiness({ journey, evidence, sessions, resumeMatch }, now = Date.now()) {
    const levels = skillLevels(journey.skills, evidence, now);
    const assessed = levels.filter((l) => l.level != null);
    const done = (sessions || []).filter((s) => s.phase === 'done' && s.answers && s.answers.length);
    if (!assessed.length && !done.length) return { score: null, parts: [], levels, confidence: 'none' };

    const parts = [];
    if (done.length) parts.push({ id: 'interview', name: 'Mock interviews', value: weighted(done.map((s) => ({ at: s.finishedAt || s.startedAt, score: (Number(s.avg) || 0) * 10 })), now), detail: done.length + (done.length === 1 ? ' session' : ' sessions') });
    // Skills that were never assessed pull this part down: a good score on one skill is not readiness.
    if (levels.length) parts.push({ id: 'skills', name: 'Skill levels', value: assessed.reduce((a, l) => a + l.level, 0) / levels.length, detail: assessed.length + ' of ' + levels.length + ' skills assessed' });
    const rounds = journey.rounds || [];
    if (rounds.length) {
      const passed = rounds.filter((r) => done.some((s) => (s.roundId === r.id || s.roundId === 'full') && s.avg >= 6)).length;
      parts.push({ id: 'coverage', name: 'Rounds practised at 6+', value: 100 * passed / rounds.length, detail: passed + ' of ' + rounds.length + ' rounds' });
    }
    if (typeof resumeMatch === 'number') parts.push({ id: 'resume', name: 'Resume match', value: resumeMatch, detail: 'from your gap analysis' });

    const w = parts.reduce((a, p) => a + WEIGHTS[p.id], 0);
    parts.forEach((p) => { p.value = Math.round(clamp(p.value)); });
    const score = Math.round(parts.reduce((a, p) => a + p.value * WEIGHTS[p.id], 0) / w);
    const n = (evidence || []).length;
    return { score, parts, levels, confidence: n >= 15 && done.length >= 3 ? 'high' : n >= 5 ? 'medium' : 'low' };
  }
  const label = (score) => (score == null ? 'Not assessed yet' : score >= 80 ? 'Ready to walk in.' : score >= 60 ? 'Getting there.' : score >= 40 ? 'Shaky in places.' : 'Early days. Keep talking.');

  /* What to do next, from the gaps in the evidence. */
  function recommend(journey, ready, sessions) {
    const out = [];
    const done = (sessions || []).filter((s) => s.phase === 'done');
    const weakest = ready.levels.filter((l) => l.level != null && l.level < 70).sort((a, b) => a.level - b.level)[0];
    if (weakest) out.push({ act: 'learn', skill: weakest.name, text: 'Study ' + weakest.name + (weakest.weak[0] ? ' (' + weakest.weak[0].name + ')' : ''), why: 'Your level is ' + weakest.level });
    const next = (journey.rounds || []).find((r) => !done.some((s) => s.roundId === r.id));
    if (next) out.push({ act: 'round', roundId: next.id, text: 'Practise the ' + next.name + ' round', why: 'Not practised yet' });
    const blank = ready.levels.find((l) => l.level == null);
    if (blank) out.push({ act: 'check', skill: blank.name, text: 'Take a skill check on ' + blank.name, why: 'Not assessed yet' });
    if (!next && done.length) out.push({ act: 'round', roundId: 'full', text: 'Take the full mock interview', why: 'You have practised every round' });
    return out.slice(0, 3);
  }

  /* Adaptive difficulty, 1 to 5. */
  function nextDifficulty(cur, score) {
    const d = Number(cur) || 3;
    return Math.max(1, Math.min(5, score >= 8 ? d + 1 : score < 5 ? d - 1 : d));
  }

  return { WEIGHTS, skillLevels, readiness, label, recommend, nextDifficulty, key };
})();

if (typeof module !== 'undefined') module.exports = { Progress };
