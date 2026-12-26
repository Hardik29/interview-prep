'use strict';

/* ============================================================
   Career rules that work for any profession. No DOM, no network and no list of professions:
   the skills, requirements and rubrics come from the resume, the role and the job text.

   Profile -> targets -> job requirements -> skills -> gaps -> learning -> assessment -> application -> interview
   ============================================================ */
const Career = (() => {
  const key = (s) => String(s || '').toLowerCase().trim();
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
  const list = (a, max = 20) => (Array.isArray(a) ? a : []).map((x) => String(x == null ? '' : x).trim()).filter(Boolean).slice(0, max);

  /* ---------------- skills ---------------- */
  const CATEGORIES = ['Technical', 'Functional', 'Industry', 'Communication', 'Leadership', 'Analytical', 'Tools', 'Certification', 'Domain'];
  const category = (c) => CATEGORIES.find((x) => key(x) === key(c)) || 'Functional';

  /* Words of a phrase, so that "SEO" does not match "SEOUL" and "C++" still works. */
  const words = (s) => key(s).replace(/&/g, ' and ').split(/[^\p{L}\p{M}\p{N}+#.]+/u).map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
  const stem = (w) => (w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/([^s])s$/, '$1') : w);
  function mentions(text, phrase) {
    const hay = ' ' + words(text).map(stem).join(' ') + ' ';
    const need = words(phrase).map(stem).join(' ');
    return !!need && hay.includes(' ' + need + ' ');
  }
  const sameSkill = (a, b) => key(a) === key(b) || (words(a).length > 0 && words(a).map(stem).join(' ') === words(b).map(stem).join(' '));

  function cleanSkills(items, max = 20) {
    const out = [];
    (Array.isArray(items) ? items : []).forEach((x) => {
      const s = typeof x === 'string' ? { name: x } : x || {};
      const name = String(s.name || '').trim().slice(0, 60);
      if (!name || out.some((o) => sameSkill(o.name, name))) return;
      out.push({
        name, category: category(s.category), evidence: String(s.evidence || '').slice(0, 200),
        level: s.level == null || !Number.isFinite(Number(s.level)) ? null : clamp(s.level),
        related: list(s.related, 4), subskills: list(s.subskills, 5),
      });
    });
    return out.slice(0, max);
  }

  /* The resume gives a starting estimate. It counts as one answer, so real answers soon outweigh it. */
  const blend = (estimate, proven, answers) => (estimate == null ? proven : proven == null || !answers ? estimate : Math.round((estimate + proven * answers) / (1 + answers)));

  /* One row per skill: what the resume suggests, what answers proved, and both together. */
  function mySkills(skillset, evidence, levelsOf, now = Date.now()) {
    const known = cleanSkills(skillset, 40), extra = [];
    (evidence || []).forEach((e) => { if (e.skill && !known.concat(extra).some((k) => sameSkill(k.name, e.skill))) extra.push({ name: e.skill, category: 'Functional', evidence: '', level: null, related: [], subskills: [], fromAnswers: true }); });
    return known.concat(extra).map((k) => {
      const ev = (evidence || []).filter((e) => sameSkill(e.skill, k.name)).map((e) => Object.assign({}, e, { skill: k.name }));
      const l = levelsOf([k], ev, now)[0];
      return Object.assign({}, k, { estimate: k.level, proven: l.level, attempts: l.attempts, trend: l.trend, weak: l.weak, lastAt: l.lastAt, level: blend(k.level, l.level, l.attempts) });
    }).sort((a, b) => (b.level == null ? -1 : b.level) - (a.level == null ? -1 : a.level));
  }

  /* ---------------- ATS check ----------------
     What a resume parser can read, and how many of the job's words are present. Runs in the browser.
     Employers use different systems and none publishes a formula, so this is an estimate. */
  const SECTIONS = [
    ['Experience', /^\W*(work |professional |relevant )?(experience|employment|work history|career history|internships?)\b/im],
    ['Education', /^\W*(education|academic|qualifications?|academics)\b/im],
    ['Skills', /^\W*(key |core |technical |professional )?(skills|competenc|expertise|tools)/im],
    ['Summary', /^\W*(professional |career |executive )?(summary|profile|objective|about( me)?)\b/im],
  ];
  function ats(text, keywords) {
    const t = String(text || '').trim();
    if (t.length < 60) return null;
    const n = words(t).length, lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
    const parts = [], fixes = [];
    const add = (name, got, max, detail, fix) => { parts.push({ name, value: Math.round(100 * got / max), got, max, detail }); if (fix && got < max) fixes.push(fix); };

    const email = /[\w.+-]+@[\w-]+\.[\w.]+/.test(t), phone = /(\+?\d[\d\s().-]{8,}\d)/.test(t);
    add('Contact details', (email ? 5 : 0) + (phone ? 5 : 0), 10, email && phone ? 'Email and phone found' : email ? 'Email found, no phone' : phone ? 'Phone found, no email' : 'No email or phone found', 'Put your email and phone number in plain text at the top.');

    const have = SECTIONS.filter(([, re]) => re.test(t)).map(([name]) => name), miss = SECTIONS.map(([name]) => name).filter((x) => !have.includes(x));
    add('Standard headings', have.length * 5, 20, have.length ? 'Found: ' + have.join(', ') : 'No standard headings found', 'Add a heading for: ' + miss.join(', ') + '.');

    const years = (t.match(/\b(19|20)\d\d\b/g) || []).length;
    add('Dates', years >= 2 ? 10 : years ? 5 : 0, 10, years >= 2 ? 'Years are given' : 'Few or no years found', 'Give the start and end year of each job and degree.');

    const points = lines.filter((l) => words(l).length >= 6), numbered = points.filter((l) => /\d/.test(l.replace(/\b(19|20)\d\d\b/g, '')));
    const share = points.length ? numbered.length / points.length : 0;
    add('Results with numbers', Math.round(20 * Math.min(1, share / 0.4)), 20, numbered.length + ' of ' + points.length + ' lines have a number', 'Add a real number to more of your results: time, money, volume or people.');

    add('Length', n >= 250 && n <= 1100 ? 10 : n >= 150 && n <= 1500 ? 6 : 2, 10, n + ' words', n < 250 ? 'It is short. Add detail to your most relevant work.' : 'It is long. Cut older or unrelated work.');

    const odd = (t.match(/[|\t�□▪•●◆★]/g) || []).length;
    add('Easy to read by software', odd > lines.length ? 2 : 5, 5, odd > lines.length ? 'Many table or symbol characters' : 'Plain layout', 'Use one column of plain text, without tables or icons.');

    const want = list(keywords, 30).filter((k, i, a) => a.findIndex((x) => sameSkill(x, k)) === i);
    const missing = want.filter((k) => !mentions(t, k));
    if (want.length) add('Words from the job', Math.round(25 * (want.length - missing.length) / want.length), 25, (want.length - missing.length) + ' of ' + want.length + ' found', 'If they are true for you, use these words: ' + missing.slice(0, 6).join(', ') + '.');

    const max = parts.reduce((a, p) => a + p.max, 0);
    return { score: Math.round(100 * parts.reduce((a, p) => a + p.got, 0) / max), parts, fixes, missing, matched: want.filter((k) => !missing.includes(k)), hasKeywords: want.length > 0 };
  }

  /* The saved resume that shows most of what a job asks for. Null when there is nothing to compare. */
  function bestResume(versions, required) {
    const want = list(required, 30);
    if (!want.length || !(versions || []).length) return null;
    const scored = versions.map((v) => ({ id: v.id, name: v.name, found: want.filter((k) => mentions(v.text, k)).length, of: want.length }));
    return scored.sort((a, b) => b.found - a.found)[0];
  }

  /* ---------------- jobs ---------------- */
  const PARTS = [
    { id: 'pay', name: 'Pay', weight: 25 }, { id: 'skills', name: 'Skill match', weight: 25 }, { id: 'career', name: 'Career direction', weight: 20 },
    { id: 'seniority', name: 'Experience and seniority', weight: 15 }, { id: 'place', name: 'Location and work mode', weight: 10 }, { id: 'growth', name: 'Learning and growth', weight: 5 },
  ];
  const WEIGHTS = Object.fromEntries(PARTS.map((p) => [p.id, p.weight]));
  const MODES = ['Any', 'Remote', 'Hybrid', 'On-site'];
  const HAVE = { yes: 1, partial: 0.5, no: 0 };

  /* What the job text says, cleaned. Anything the text does not state stays empty. */
  function cleanJobFacts(x) {
    const num = (v) => (v !== null && v !== '' && Number(v) > 0 ? Number(v) : null);
    const mode = MODES.slice(1).find((m) => key(m).replace(/\W/g, '') === key(x.mode).replace(/\W/g, '')) || '';
    return {
      required: (Array.isArray(x.required) ? x.required : []).map((r) => ({ skill: String((r && r.skill) || '').trim().slice(0, 80), have: key(r && r.have) in HAVE ? key(r.have) : 'no' })).filter((r) => r.skill).slice(0, 12),
      preferred: list(x.preferred, 8), duties: list(x.duties, 4), certifications: list(x.certifications, 5), qualifications: list(x.qualifications, 5), industry: String(x.industry || '').slice(0, 80),
      yearsMin: num(x.yearsMin), yearsMax: num(x.yearsMax), seniority: String(x.seniority || '').slice(0, 40), payMin: num(x.payMinLpa), payMax: num(x.payMaxLpa), mode,
      career: x.career == null ? null : clamp(x.career), level: x.level == null ? null : clamp(x.level), growth: x.growth == null ? null : clamp(x.growth),
    };
  }

  function placeScore(job, facts, me) {
    const want = key(me.mode), city = key(me.city), loc = key(job.location);
    const mode = key(facts.mode) || (job.remote ? 'remote' : '');
    const open = !loc || /worldwide|anywhere|remote|india|apac|asia/.test(loc) || (city && loc.includes(city));
    if (mode === 'remote') return !open ? 30 : want && !['any', 'remote'].includes(want) ? 60 : 100;
    const near = city && !/remote|anywhere/.test(city) ? loc.includes(city) : /india/.test(loc);
    const base = near ? 100 : /india/.test(loc) ? 50 : 15;
    return want && want !== 'any' && mode && want !== mode ? Math.round(base * 0.6) : want === 'remote' ? Math.round(base * 0.5) : base;
  }

  /* Parts are null when the job or the profile does not say. They are left out, never guessed. */
  function jobParts(job, facts, me) {
    const f = facts, out = {};
    const pay = f.payMax || f.payMin, want = Number(me.wantPay) || Number(me.nowPay) || 0;
    out.pay = pay && want ? clamp(100 * pay / want) : null;
    out.skills = f.required.length ? clamp(100 * f.required.reduce((a, r) => a + HAVE[r.have], 0) / f.required.length) : null;
    out.career = f.career;
    const y = me.years == null ? null : Number(me.years);
    if (y != null && (f.yearsMin || f.yearsMax)) out.seniority = clamp(f.yearsMin && y < f.yearsMin ? 100 - 25 * (f.yearsMin - y) : f.yearsMax && y > f.yearsMax ? 100 - 12 * (y - f.yearsMax) : 100);
    else out.seniority = f.level;
    out.place = placeScore(job, f, me);
    out.growth = f.growth;
    return out;
  }
  function jobScore(parts, weights) {
    const w = Object.assign({}, WEIGHTS, weights);
    const used = PARTS.filter((p) => parts[p.id] != null && w[p.id] > 0);
    const sum = used.reduce((a, p) => a + w[p.id], 0), all = PARTS.reduce((a, p) => a + Math.max(0, w[p.id]), 0);
    return { score: sum ? Math.round(used.reduce((a, p) => a + parts[p.id] * w[p.id], 0) / sum) : null, known: all ? Math.round(100 * sum / all) : 0, unknown: PARTS.filter((p) => parts[p.id] == null).map((p) => p.name) };
  }
  function cleanWeights(w) {
    const out = {};
    PARTS.forEach((p) => { const n = Number(w && w[p.id]); out[p.id] = w && w[p.id] != null && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : p.weight; });
    return Object.values(out).some((n) => n > 0) ? out : Object.assign({}, WEIGHTS);
  }

  /* A title is too senior only when the person is early in their career AND their own target is not that kind of role:
     "Product Manager" is a profession, "Senior Product Manager" is a level. */
  function tooSenior(title, years, roles) {
    if (!(years > 0 && years < 5)) return false;
    const own = (roles || []).join(' ');
    return ['senior', 'sr', 'staff', 'principal', 'manager', 'director', 'head', 'lead', 'architect', 'vp'].some((w) => mentions(title, w) && !mentions(own, w));
  }

  /* ---------------- practical assessments ---------------- */
  const TASKS = {
    coding: 'write or debug code', data: 'query, clean or interpret data', modelling: 'build a financial or numeric model on paper', case: 'solve a business case', product: 'make a product decision',
    campaign: 'plan or fix a campaign', design: 'work through a design challenge', research: 'analyse research or evidence', writing: 'write a real message or document', leadership: 'handle a people situation', practical: 'do a typical task of this job',
  };
  function cleanTask(p) {
    const rubric = (Array.isArray(p.rubric) ? p.rubric : []).map((r) => ({ name: String((r && r.name) || '').trim().slice(0, 60), weight: Math.max(1, Math.min(100, Number(r && r.weight) || 25)), looksFor: String((r && r.looksFor) || '').slice(0, 240) })).filter((r) => r.name).slice(0, 6);
    if (!String(p.task || '').trim() || rubric.length < 2) throw new Error('The model did not return a complete task. Try again.');
    return { type: TASKS[p.type] ? p.type : 'practical', title: String(p.title || 'Practical task').slice(0, 120), task: String(p.task).trim(), minutes: Math.max(5, Math.min(60, Number(p.minutes) || 20)), skill: String(p.skill || ''), rubric };
  }
  /* The total is computed here from the rubric, not taken from the model. */
  function gradeTask(rubric, given) {
    const rows = rubric.map((r) => { const g = (Array.isArray(given) ? given : []).find((x) => key(x && x.name) === key(r.name)); return Object.assign({}, r, { score: g && Number.isFinite(Number(g.score)) ? Math.max(0, Math.min(10, Number(g.score))) : null, note: String((g && g.note) || '') }); });
    const got = rows.filter((r) => r.score != null), w = got.reduce((a, r) => a + r.weight, 0);
    if (got.length < rows.length) throw new Error('The model did not score every part of the rubric. Try again.');
    return { rows, score: Math.round(10 * got.reduce((a, r) => a + r.score * r.weight, 0) / w) };
  }

  return { CATEGORIES, PARTS, WEIGHTS, MODES, TASKS, key, clamp, list, category, mentions, sameSkill, cleanSkills, blend, mySkills, ats, bestResume, cleanJobFacts, jobParts, jobScore, cleanWeights, tooSenior, cleanTask, gradeTask };
})();

if (typeof module !== 'undefined') module.exports = { Career };
