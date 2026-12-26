'use strict';

/* ============================================================
   From the resume outwards, for any profession: ATS check, resume versions, own skill levels,
   practical assessments, opening scores and the shortlist. The rules are in js/career.js.
   ============================================================ */

/* ---------------- skills: the resume estimate plus every scored answer ---------------- */
function ownSkills() {
  const p = state.profile || {};
  return Career.mySkills(p.skillset && p.skillset.length ? p.skillset : p.skills, docs('evidence:'), Progress.skillLevels);
}
const wantedRole = () => state.user.role || ((state.targets || [])[0] || {}).role || ((state.profile && state.profile.roles) || [])[0] || '';

/* ---------------- resume analysis ---------------- */
const RESUME_SCHEMA = J.obj({
  headline: J.str, yearsExperience: J.num, currentRole: J.str, industry: J.str, seniority: J.str,
  roles: J.arr(J.str), skillset: J.arr(J.obj({ name: J.str, category: J.oneOf(Career.CATEGORIES), level: J.num, evidence: J.str, related: J.arr(J.str) })),
  education: J.arr(J.str), certifications: J.arr(J.str), projects: J.arr(J.str), achievements: J.arr(J.str),
  strengths: J.arr(J.str), gaps: J.arr(J.str), keywords: J.arr(J.str), queries: J.arr(J.str),
});
function resumePrompt(text) {
  return [
    { role: 'system', content: 'You are a careful recruiter and career coach for every profession. You never invent experience, achievements, qualifications or numbers. ' + JSON_ONLY },
    { role: 'user', content: [
      'Read this resume and summarise the candidate in a form a job-search app can use. Take the profession from the resume: do not assume a technology job.',
      state.user.role ? 'The candidate wants to work as: ' + state.user.role : '', state.user.aspiration ? 'Career goal: ' + state.user.aspiration : '', '',
      'RESUME:', scrubPii(text).slice(0, 9000), '',
      'Return JSON with exactly these keys:',
      '{"headline": "one short line describing the candidate", "yearsExperience": number, "currentRole": "latest job title, or empty", "industry": "industry they work in, or empty", "seniority": "one or two words",',
      ' "roles": ["up to 4 job titles this candidate should apply for"],',
      ' "skillset": [up to 16 skills the resume shows, strongest first: {"name": "1-4 words", "category": "' + Career.CATEGORIES.join('|') + '", "level": 0-100, "evidence": "the resume line that shows it, under 15 words", "related": ["up to 3 skills in other roles where this one helps"]}],',
      ' "education": ["degree, place"], "certifications": ["..."], "projects": ["up to 4, one line each"], "achievements": ["up to 4 results, copied from the resume, not improved"],',
      ' "strengths": ["3 short lines"], "gaps": ["3 short lines on what is missing or weak for those roles"],',
      ' "keywords": ["15 words or short phrases that employers put in job posts for the first role"],',
      ' "queries": ["3 short job-search keyword phrases"]}',
      '"level" is how strongly the resume proves the skill: 30 when it is only listed, 50 when used in a job, 70 when used with a clear result, 85 when used for years with several results. Use an empty list when the resume does not say.',
    ].filter((l, i, a) => l || a[i - 1]).join('\n') },
  ];
}
function cleanProfile(p) {
  const skillset = Career.cleanSkills(p.skillset, 16);
  return {
    headline: String(p.headline || ''), yearsExperience: Number(p.yearsExperience) || 0,
    currentRole: String(p.currentRole || ''), industry: String(p.industry || ''), seniority: String(p.seniority || ''),
    roles: asStrArr(p.roles), skillset, skills: skillset.length ? skillset.map((k) => k.name) : asStrArr(p.skills),
    education: Career.list(p.education, 5), certifications: Career.list(p.certifications, 8), projects: Career.list(p.projects, 5), achievements: Career.list(p.achievements, 5),
    strengths: asStrArr(p.strengths), gaps: asStrArr(p.gaps), keywords: Career.list(p.keywords, 20), queries: asStrArr(p.queries),
  };
}

/* A made-up person, for visitors with the test account. */
const SAMPLE_RESUME = `Asha Verma (sample resume, not a real person)
Marketing Executive, Pune
asha@example.com | +91 90000 00000

SUMMARY
Marketing executive with 3 years of experience in campaigns, content and email for consumer brands.

EXPERIENCE
Marketing Executive, Example Foods (2023 - present)
- Planned a festive campaign on Instagram and email with a budget of 4 lakh; online orders rose 18% that month.
- Wrote and tested 40 email subject lines; the open rate moved from 14% to 21%.
- Built a weekly report in Google Analytics and Excel for the sales team.
Marketing Intern, Example Media (2022 - 2023)
- Wrote 25 blog posts and updated old pages for search.

SKILLS
Campaign planning, content writing, email marketing, SEO, Google Analytics, Excel, Canva

EDUCATION
BBA Marketing, Example College, Pune, 2022`;

/* ---------------- ATS check ---------------- */
/* The words to look for: from the newest target when it has any, otherwise from the profession. */
function atsWords() {
  const t = (state.targets || [])[0];
  if (t) {
    const g = (state.gaps || []).find((x) => x.target_id === t.id), j = journeys().find((x) => x.targetId === t.id), name = t.role + (t.company ? ' at ' + t.company : '');
    if (g && (g.data.skills || []).length) return { words: g.data.skills.map((x) => x.skill), from: name };
    if (j && j.tailored) return { words: j.skills.map((x) => x.name), from: name };
  }
  const p = state.profile || {};
  return { words: p.keywords || [], from: (p.roles || [])[0] || 'your profession' };
}
function renderAts() {
  const el = $('#ats-card');
  if (!el) return;
  const w = atsWords(), r = Career.ats(state.resumeText, w.words);
  el.hidden = !r;
  if (!r) return;
  el.innerHTML = `<h2>ATS score</h2>
    <div class="ready-top"><b id="ats-score" class="gapscore">${r.score}</b><span>out of 100. ${r.score >= 80 ? 'Software should read this well.' : r.score >= 60 ? 'Readable, with a few things to fix.' : 'Fix the points below before you apply.'}</span></div>
    <ul class="crit">${r.parts.map((p) => meter(p.name, p.value) + `<li class="critnote">${esc(p.detail)}</li>`).join('')}</ul>
    ${r.fixes.length ? `<h4>To raise it</h4><ul>${r.fixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    ${r.hasKeywords ? `<h4>Words for ${esc(w.from)}</h4><div class="chips">${r.matched.map((k) => `<span class="chip">${esc(k)}</span>`).join('')}${r.missing.map((k) => `<span class="chip missing">Not found: ${esc(k)}</span>`).join('')}</div>` : '<p class="small muted">Analyse the resume to compare its words with the job.</p>'}
    <p class="small muted">An applicant tracking system (ATS) is the software employers use to read and sort resumes. Each one works differently and none publishes its formula, so this is our estimate. Add a word only if it is true for you.</p>`;
}

/* ---------------- resume versions ---------------- */
const versions = () => docs('resume:').sort(byNew);
async function saveVersion() {
  const text = state.resumeText.trim(), name = $('#rv-name').value.trim();
  if (text.length < 60) { toast('Add your resume first.', 'err'); return; }
  if (!name) { toast('Give this version a name, for example the job it is for.', 'err'); return; }
  const id = String(Date.now());
  await DB.put({ _id: 'resume:' + id, type: 'resume', id, name: name.slice(0, 60), text, at: Date.now() });
  renderVersions(); renderJobs();
  toast('Version saved.');
}
async function useVersion(id) {
  const v = DB.get('resume:' + id);
  if (!v || !window.confirm('Replace the resume text with "' + v.name + '"? Save the current text as a version first if you want to keep it.')) return;
  state.resumeText = v.text; state.resumeName = v.name; state.profile = null;
  save(); renderResume(); renderHome(); readResumeFacts(v.text);
  await analyseResume();
}
function renderVersions() {
  const el = $('#resume-versions');
  if (!el) return;
  el.hidden = state.resumeText.trim().length < 60;
  const list = versions(), keep = $('#rv-name') ? $('#rv-name').value : '';
  el.innerHTML = `<summary>Resume versions${list.length ? ' (' + list.length + ')' : ''}</summary>
    <p class="small muted">Keep one version for each kind of job. We tell you which one shows most of what an opening asks for.</p>
    ${list.length ? `<ul class="recs">${list.map((v) => `<li><span><strong>${esc(v.name)}</strong><span class="muted small">Saved on ${fmtDate(v.at)}</span></span><span class="row"><button class="btn ghost" data-act="rv-use" data-id="${esc(v.id)}">Use</button><button class="btn ghost danger" data-act="rv-del" data-id="${esc(v.id)}">Delete</button></span></li>`).join('')}</ul>` : ''}
    <label for="rv-name">Name for the current text</label><input id="rv-name" maxlength="60" placeholder="e.g. Finance roles" value="${esc(keep)}">
    <div class="row"><button class="btn ghost" data-act="rv-save">Save this version</button></div>`;
}

/* ---------------- my skills ---------------- */
function mySkillsHtml() {
  const rows = ownSkills();
  if (!rows.length) return `<div class="card empty"><h3>Your skills start with your resume</h3><p class="muted">Upload it and we list the skills it shows, with a first level for each. Every interview answer then moves those levels.</p><button class="btn primary" data-act="go" data-tab="targets">Add my resume</button></div>`;
  const row = (l) => `<li>
    <div class="skilltop"><strong>${esc(l.name)}</strong><span>${l.level == null ? '<span class="muted small">Not rated yet</span>' : `<b>${l.level}</b>`}${l.trend ? `<span class="trend ${l.trend > 0 ? 'up' : 'down'}">${l.trend > 0 ? '▲ up ' : '▼ down '}${Math.abs(l.trend)}</span>` : ''}</span></div>
    <span class="bar" role="meter" aria-label="${esc(l.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${l.level || 0}"><i style="width:${l.level || 0}%"></i></span>
    <p class="small muted">${l.attempts ? `From ${l.attempts} scored ${l.attempts === 1 ? 'answer' : 'answers'}${l.estimate == null ? '' : ' and your resume'}.` : l.estimate == null ? 'Listed on your resume.' : 'Estimate from your resume. No answer has tested it yet.'}${l.evidence ? ' “' + esc(l.evidence) + '”' : ''}${l.related.length ? ' Also helps with ' + esc(l.related.join(', ')) + '.' : ''}</p>
    <div class="row"><button class="btn ghost" data-act="skill-check" data-skill="${esc(l.name)}">Skill check</button><button class="btn ghost" data-act="learn-skill" data-skill="${esc(l.name)}">Learn</button></div></li>`;
  const cats = Career.CATEGORIES.filter((c) => rows.some((r) => r.category === c));
  return `<div class="card" id="my-skills"><h2>Your skills</h2>
    <p class="small muted">Your resume gives the first estimate. Every interview answer, skill check and assessment updates it, and answers soon count for more than the resume.</p>
    ${cats.map((c) => { const of = rows.filter((r) => r.category === c); return `<details class="skillcat" open><summary>${esc(c)} (${of.length})</summary><ul class="skillrows">${of.map(row).join('')}</ul></details>`; }).join('')}</div>`;
}

/* ---------------- practical assessment ---------------- */
const TASK_SCHEMA = J.obj({ type: J.oneOf(Object.keys(Career.TASKS)), title: J.str, task: J.str, minutes: J.num, skill: J.str, rubric: J.arr(J.obj({ name: J.str, weight: J.num, looksFor: J.str })) });
const GRADE_SCHEMA = J.obj({ scores: J.arr(J.obj({ name: J.str, score: J.num, note: J.str })), good: J.arr(J.str), improve: J.arr(J.str), outline: J.str });
/* The role being prepared for: the chosen company plan, or the person's own target. */
function taskContext() {
  const j = pickJourney();
  return j ? sessionContext({ journeyId: j.id, role: j.role, company: j.company }) : sessionContext({ role: wantedRole(), company: '' });
}
async function startTask() {
  if (needKey()) return;
  const j = pickJourney(), role = j ? j.role : wantedRole();
  if (!role) { toast('Fill in the job you want first, on the dashboard.', 'err'); return; }
  const ctx = taskContext(), levels = j ? readyFor(j).levels : ownSkills();
  const weak = ctx.skills.filter((n) => { const l = levels.find((x) => Career.sameSkill(x.name, n)); return !l || l.level == null || l.level < 70; });
  const old = docs('assess:').sort(byNew).slice(0, 8).map((d) => d.title);
  setBusy('Writing a task for a ' + role + '…');
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: 'Imagine you are ' + ctx.fam.persona + '. You set practical tasks that show whether a person can do the job. ' + JSON_ONLY },
      { role: 'user', content: [...ctx.lines, 'EXPERIENCE: ' + ((j && j.level) || state.user.level || ((state.profile && state.profile.yearsExperience) || 0) + ' years'), 'JOB DESCRIPTION: ' + ((j && j.jd) || 'not provided').slice(0, 3000), '',
        'Set ONE practical task of the kind this profession really uses in hiring. It must be solvable in writing, in 15-30 minutes, without files or special software. Give every number, extract or message the person needs, inside the task. Say that the company in the task is made up.',
        'Test mainly this skill: ' + pickRandom(weak.length ? weak : ctx.skills) + '. Build it around: ' + pickRandom(ANGLES) + '.',
        old.length ? 'Do not repeat these tasks: ' + old.join(' | ') : '',
        '"type" is one of: ' + Object.entries(Career.TASKS).map(([k, v]) => k + ' (' + v + ')').join(', ') + '.',
        '"rubric" has 3-5 parts for judging this exact task, with weights that add up to 100. "looksFor" says what a strong answer contains, in English. "skill" is copied exactly from: ' + ctx.skills.join('; ') + '.',
        'Write "title" and "task" in ' + writeIn(state.langs.question) + '.',
        'Return JSON: {"type":"...","title":"...","task":"...","minutes":20,"skill":"...","rubric":[{"name":"...","weight":25,"looksFor":"..."}]}'].filter(Boolean).join('\n') },
    ], { maxTokens: 1800, temperature: 0.8, schemaName: 'task', schema: TASK_SCHEMA });
    state.task = Object.assign(Career.cleanTask(p), { role, journeyId: j ? j.id : null, answer: '', at: Date.now() });
    save(); renderSkills();
    $('#task-card').scrollIntoView({ block: 'start' });
  } catch (e) { fail(e); } finally { setBusy(''); }
}
async function gradeAnswer() {
  const t = state.task, answer = $('#task-answer').value.trim();
  if (answer.length < 30) { toast('Write a fuller answer first.', 'err'); return; }
  if (needKey()) return;
  t.answer = answer; save();
  setBusy('Marking your work…');
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: 'You are a strict, fair assessor for the role of ' + t.role + '. ' + JSON_ONLY },
      { role: 'user', content: ['TASK: ' + t.task, '', 'RUBRIC:', ...t.rubric.map((r) => '- ' + r.name + ' (' + r.weight + '%): ' + r.looksFor), '', 'ANSWER:', answer.slice(0, 8000), '',
        'Score every rubric part 0-10 and copy its name exactly. Check facts and arithmetic. A part the answer does not cover scores 0-2. Do not reward length.',
        '"note" quotes or names what in the answer earned the score. "outline" is how a strong answer would go, in 3-5 sentences.',
        'Write "note", "good", "improve" and "outline" in ' + writeIn(state.langs.feedback) + '.',
        'Return JSON: {"scores":[{"name":"...","score":0,"note":"..."}],"good":["..."],"improve":["..."],"outline":"..."}'].join('\n') },
    ], { maxTokens: 1800, temperature: 0.2, schemaName: 'grade', schema: GRADE_SCHEMA });
    const g = Career.gradeTask(t.rubric, p.scores), at = Date.now();
    const list = sessionContext({ journeyId: t.journeyId, role: t.role }).list, sk = list.find((k) => Career.sameSkill(k.name, t.skill));
    t.result = { score: g.score, rows: g.rows, good: asStrArr(p.good), improve: asStrArr(p.improve), outline: String(p.outline || ''), countsFor: sk ? sk.name : '' };
    if (sk) await addEvidence({ at, journeyId: t.journeyId, skill: sk.name, subskill: '', score: g.score, source: 'assessment' });
    await DB.put(Object.assign(structuredClone(t), { _id: 'assess:' + at, type: 'assessment', at }));
    save(); renderPlatform(); renderHome();
    $('#task-card').scrollIntoView({ block: 'start' });
  } catch (e) { fail(e); } finally { setBusy(''); }
}
function taskHtml() {
  const t = state.task, done = docs('assess:').sort(byNew).slice(0, 5), role = (pickJourney() || {}).role || wantedRole();
  const past = done.length ? `<h4>Done so far</h4><ul class="recs">${done.map((d) => `<li><span><strong>${esc(d.title)}</strong><span class="muted small">${esc(d.role)} · ${fmtDate(d.at)}</span></span><b>${d.result.score}/100</b></li>`).join('')}</ul>` : '';
  if (!t) return `<div class="card" id="task-card"><h2>Do a piece of the job</h2><p class="muted small">A practical task${role ? ' for a ' + esc(role) : ''}, marked on a scale written for that task. You get a new one each time.</p>
    <div class="row"><button class="btn primary" data-act="task-new">Give me a task</button></div>${past}</div>`;
  const r = t.result;
  return `<div class="card" id="task-card"><span class="pill">${esc(t.type)}</span> <span class="pill">About ${t.minutes} minutes</span><h2>${esc(t.title)}</h2><p class="tasktext">${esc(t.task)}</p>
    <details${r ? '' : ' open'}><summary>How it is marked</summary><ul class="small">${t.rubric.map((x) => `<li><b>${esc(x.name)}</b> (${x.weight}%)</li>`).join('')}</ul></details>
    ${r ? `<div class="ready-top"><b class="gapscore" id="task-score">${r.score}</b><span>out of 100${r.countsFor ? '. Counts towards ' + esc(r.countsFor) : ''}</span></div>
      <ul class="crit">${r.rows.map((x) => meter(x.name, x.score * 10, x.score + '/10') + `<li class="critnote">${esc(x.note)}</li>`).join('')}</ul>
      ${r.good.length ? `<h4>What worked</h4><ul>${r.good.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${r.improve.length ? `<h4>What to improve</h4><ul>${r.improve.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.outline ? `<details><summary>How a strong answer would go</summary><p>${esc(r.outline)}</p></details>` : ''}
      <div class="row"><button class="btn primary" data-act="task-new">Another task</button><button class="btn ghost" data-act="task-close">Close</button></div>`
    : `<label for="task-answer">Your work</label><textarea id="task-answer" rows="12">${esc(t.answer)}</textarea>
      <div class="row"><button class="btn primary" data-act="task-grade">Mark my work</button><button class="btn ghost" data-act="task-close">Leave this task</button></div>`}
  </div>`;
}

/* ---------------- openings: facts, scores and weights ---------------- */
const FIT_SCHEMA = J.obj({ jobs: J.arr(J.obj({
  n: J.num, required: J.arr(J.obj({ skill: J.str, have: J.oneOf(['yes', 'partial', 'no']) })), preferred: J.arr(J.str), duties: J.arr(J.str), qualifications: J.arr(J.str), certifications: J.arr(J.str),
  industry: J.str, seniority: J.str, yearsMin: J.num, yearsMax: J.num, payMinLpa: J.num, payMaxLpa: J.num, mode: J.oneOf(['remote', 'hybrid', 'on-site', '']),
  career: J.num, level: J.num, growth: J.num, why: J.str, missing: J.str,
})) });
function jobMe() {
  const t = (state.targets || [])[0] || {}, u = state.user;
  return { mode: u.mode || 'Any', city: u.city || t.location || '', wantPay: t.package_min || t.package_max || 0, nowPay: u.currentPackage, years: state.profile ? state.profile.yearsExperience : null };
}
function scoreJob(j) {
  if (!j.facts) return;
  j.parts = Career.jobParts(j, j.facts, jobMe());
  const r = Career.jobScore(j.parts, state.jobWeights);
  j.fit = r.score; j.known = r.known; j.unknown = r.unknown;
}
function rescoreJobs() {
  state.jobs.forEach(scoreJob);
  state.jobs.sort((a, b) => (b.fit == null ? -1 : b.fit) - (a.fit == null ? -1 : a.fit) || (b.score || 0) - (a.score || 0));
}
async function readJobs(jobs) {
  const roles = [state.user.role].concat((state.targets || []).map((t) => t.role), state.profile.roles || []).filter(Boolean);
  const p = await Sarvam.chatJson([
    { role: 'system', content: 'You are a careful recruiter in India who hires for every profession. You judge from evidence, never from hope, and you report only what a job post says. ' + JSON_ONLY },
    { role: 'user', content: [
      'CANDIDATE RESUME:', resumeBlock(4500), '',
      'EXPERIENCE: ' + (state.profile.yearsExperience || 0) + ' years. WANTS: ' + Array.from(new Set(roles)).slice(0, 5).join(', ') + '.' + (state.user.industry ? ' INDUSTRY: ' + state.user.industry + '.' : '') + (state.user.aspiration ? ' GOAL: ' + state.user.aspiration + '.' : ''), '',
      'OPENINGS:',
      ...jobs.map((j, i) => (i + 1) + '. ' + j.title + ' at ' + j.company + ' (' + (j.location || 'location not given') + (j.remote ? ', remote' : '') + '): ' + (j.desc || '').slice(0, 1800)), '',
      'Rate every opening. Read these facts from its text:',
      '"required": up to 8 skills or qualifications it requires, 1-4 words each, and "have": does the resume show it (yes, partial, no). "preferred", "duties" (up to 3), "qualifications", "certifications", "industry", "seniority", "yearsMin", "yearsMax", "mode".',
      '"payMinLpa" and "payMaxLpa": only if the text states pay in rupees, in lakh a year. Use 0 for a number and an empty string or list for text that the post does not state. Never guess pay or years.',
      'Then judge 0-100: "career" is how close the work is to what the candidate wants, "level" is how well the seniority fits, "growth" is what the candidate would learn there.',
      '"why" is one short sentence that names the resume evidence. "missing" is the most important requirement the resume does not show, in 2-6 words, or an empty string.',
      'Write "why" and "missing" in ' + writeIn(state.langs.feedback) + '.',
      'Return JSON: {"jobs":[{"n":1,"required":[{"skill":"","have":"yes"}],"preferred":[],"duties":[],"qualifications":[],"certifications":[],"industry":"","seniority":"","yearsMin":0,"yearsMax":0,"payMinLpa":0,"payMaxLpa":0,"mode":"","career":0,"level":0,"growth":0,"why":"","missing":""}]}',
    ].join('\n') },
  ], { maxTokens: 3500, temperature: 0.1, schemaName: 'fit', schema: FIT_SCHEMA });
  (Array.isArray(p.jobs) ? p.jobs : []).forEach((x) => {
    const j = jobs[Number(x && x.n) - 1];
    if (!j) return;
    j.facts = Career.cleanJobFacts(x); j.why = String(x.why || ''); j.missing = String(x.missing || '');
    scoreJob(j);
  });
}
/* Sarvam 105B reads the openings in groups of five. A group that fails leaves the others in place. */
async function judgeFit(jobs) {
  const groups = [];
  for (let i = 0; i < jobs.length; i += 5) groups.push(jobs.slice(i, i + 5));
  const done = await Promise.allSettled(groups.map(readJobs));
  if (!jobs.some((j) => j.fit != null)) throw new Error((done.find((d) => d.reason) || { reason: new Error('The model did not rate the openings.') }).reason.message);
}
function weightsHtml() {
  const w = Career.cleanWeights(state.jobWeights);
  return `<details class="more" id="weights"${ui.weightsOpen ? ' open' : ''}><summary>What matters most to you</summary><p class="small muted">The match score is made of these parts. Change a number and the list is sorted again. A part that an opening does not state is left out of its score.</p>
    <div class="grid2">${Career.PARTS.map((p) => `<div><label for="w-${p.id}">${esc(p.name)}</label><input id="w-${p.id}" data-weight="${p.id}" type="number" min="0" max="100" step="5" value="${w[p.id]}"></div>`).join('')}</div>
    <div class="row"><button class="btn ghost" data-act="weights-reset">Use the standard weights</button></div></details>`;
}
function fitHtml(j) {
  if (j.fit == null) return '';
  const f = j.facts || { required: [] }, best = Career.bestResume(versions(), f.required.map((r) => r.skill));
  const chip = { yes: 'chip', partial: 'chip partly', no: 'chip missing' }, word = { yes: '', partial: 'Partly: ', no: 'Not shown: ' };
  const say = [f.yearsMin && f.yearsMin + (f.yearsMax ? ' to ' + f.yearsMax : '+') + ' years', f.seniority, (f.payMin || f.payMax) && '₹' + [f.payMin, f.payMax].filter(Boolean).join('–') + ' LPA', f.mode, f.industry].filter(Boolean);
  return `<ul class="crit fit">${meter('Match', j.fit, j.fit)}</ul><p class="small">${esc(j.why)}${j.missing ? ` <strong>Not in your resume:</strong> ${esc(j.missing)}.` : ''}</p>
    ${best && best.found ? `<p class="small"><strong>Best resume for this:</strong> ${esc(best.name)} (shows ${best.found} of ${best.of} requirements)</p>` : ''}
    <details><summary>What it asks for, and why this score</summary>
      ${f.required.length ? `<div class="chips">${f.required.map((r) => `<span class="${chip[r.have]}">${word[r.have]}${esc(r.skill)}</span>`).join('')}</div>` : ''}
      ${say.length ? `<p class="small">${say.map(esc).join(' · ')}</p>` : ''}
      ${(f.certifications || []).length ? `<p class="small"><strong>Certifications:</strong> ${esc(f.certifications.join(', '))}</p>` : ''}${(f.preferred || []).length ? `<p class="small"><strong>Good to have:</strong> ${esc(f.preferred.join(', '))}</p>` : ''}
      ${j.parts ? `<ul class="crit">${Career.PARTS.filter((p) => j.parts[p.id] != null).map((p) => meter(p.name, j.parts[p.id], j.parts[p.id])).join('')}</ul>` : ''}
      ${(j.unknown || []).length ? `<p class="small muted">Not stated, so not counted: ${esc(j.unknown.join(', ').toLowerCase())}.</p>` : ''}</details>`;
}

/* ---------------- shortlist ---------------- */
const STAGES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'];
const shortlist = () => docs('shortlist:').sort(byNew);
const jobById = (id) => state.jobs.find((j) => j.id === id) || (DB.get('shortlist:' + id) || {}).job || null;
async function saveJob(id) {
  const job = jobById(id);
  if (!job) return;
  await DB.put({ _id: 'shortlist:' + id, type: 'shortlist', id, at: Date.now(), stage: 'Saved', job: structuredClone(job) });
  renderJobs();
  toast('Saved to your shortlist. Your next study plan will cover what it asks for.');
}
function renderShortlist() {
  const el = $('#jobs-shortlist'), list = shortlist();
  if (!el) return;
  el.hidden = !list.length;
  el.innerHTML = `<h2>Your shortlist</h2><ul class="recs">${list.map((d) => `<li><span><strong>${esc(d.job.title)}</strong><span class="muted small">${esc(d.job.company || '')}${d.job.fit != null ? ' · match ' + d.job.fit : ''}</span></span>
    <span class="row"><select class="auto" aria-label="Stage for ${esc(d.job.title)}" data-stage="${esc(d.id)}">${STAGES.map((s) => `<option${s === d.stage ? ' selected' : ''}>${s}</option>`).join('')}</select><button class="btn ghost" data-act="practice-job" data-id="${esc(d.id)}">Practise</button><button class="btn ghost" data-act="target-job" data-id="${esc(d.id)}">Add as target</button><button class="btn ghost danger" data-act="job-unsave" data-id="${esc(d.id)}">Remove</button></span></li>`).join('')}</ul>`;
}
/* What the shortlisted openings ask for and the resume does not show, most common first. */
function shortlistNeeds() {
  const n = {};
  shortlist().filter((d) => d.stage !== 'Rejected').forEach((d) => ((d.job.facts || {}).required || []).filter((r) => r.have !== 'yes').forEach((r) => { n[r.skill] = (n[r.skill] || 0) + 1; }));
  return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 10);
}

Object.assign(PLATFORM_ACTS, {
  'rv-save': saveVersion,
  'rv-use': (d) => useVersion(d.id),
  'rv-del': async (d) => { if (window.confirm('Delete this resume version?')) { await DB.remove('resume:' + d.id); renderVersions(); renderJobs(); } },
  'sample-resume': async () => { state.resumeText = SAMPLE_RESUME; state.resumeName = 'Sample resume'; state.profile = null; save(); renderResume(); renderHome(); readResumeFacts(SAMPLE_RESUME); await analyseResume(); },
  'task-new': startTask,
  'task-grade': gradeAnswer,
  'task-close': () => { state.task = null; save(); renderSkills(); },
  'weights-reset': () => { state.jobWeights = null; ui.weightsOpen = true; rescoreJobs(); save(); renderJobs(); },
  'job-save': (d) => saveJob(d.id),
  'job-unsave': async (d) => { if (window.confirm('Remove this opening from your shortlist?')) { await DB.remove('shortlist:' + d.id); renderJobs(); } },
});
function onGrowthChange(t) {
  if (t.dataset.weight) {
    state.jobWeights = Career.cleanWeights(Object.fromEntries($$('[data-weight]').map((i) => [i.dataset.weight, i.value === '' ? null : i.value])));
    ui.weightsOpen = true;
    rescoreJobs(); save(); renderJobs();
    const el = $('#w-' + t.dataset.weight); if (el) el.focus();
  } else if (t.dataset.stage) { const d = structuredClone(DB.get('shortlist:' + t.dataset.stage)); d.stage = t.value; DB.put(d).catch(fail); }
  else return false;
  return true;
}
