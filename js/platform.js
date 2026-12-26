'use strict';

/* ============================================================
   Company journeys, skill intelligence, learning studio, history,
   Document AI review, translation blocks and the Sarvam capability page.
   ============================================================ */

/* ---------------- stored documents ---------------- */
const byNew = (a, b) => (b.createdAt || b.at || 0) - (a.createdAt || a.at || 0);
const docs = (prefix) => (dbReady ? DB.all(prefix) : []);
const journeys = () => docs('journey:').sort(byNew);
const journeyById = (id) => (dbReady ? DB.get('journey:' + id) : null);
const evidenceFor = (id) => docs('evidence:').filter((e) => e.journeyId === id);
const sessionsFor = (id) => docs('session:').filter((s) => s.journeyId === id);
let evSeq = 0;
async function addEvidence(e) {
  if (!dbReady) return;
  await DB.put(Object.assign({ _id: 'evidence:' + e.at + '-' + (evSeq++) + '-' + Math.random().toString(36).slice(2, 7), type: 'evidence' }, e));
}
function resumeMatchFor(j) {
  const g = (state.gaps || []).find((x) => x.target_id === j.targetId);
  return g && g.data && typeof g.data.score === 'number' ? g.data.score : null;
}
const readyFor = (j) => Progress.readiness({ journey: j, evidence: evidenceFor(j.id), sessions: sessionsFor(j.id), resumeMatch: resumeMatchFor(j) });
const fail = (e) => toast((e && e.message) || String(e), 'err');
const needKey = () => { if (state.apiKey) return false; toast('Add your Sarvam API key in Settings first.', 'err'); return true; };
const nameOf = (j) => j.role + (j.company ? ' at ' + j.company : '');

/* ---------------- translation of any block ---------------- */
const TR = {
  q: () => { const s = state.practice; return s && { text: s.questions[s.idx].q, from: s.lang }; },
  fb: () => {
    const s = state.practice, a = s && s.answers.find((x) => x.qIndex === s.idx);
    return a && { text: feedbackText(a.feedback), from: langPlan(s.mode || state.mode, state.langs).feedback };
  },
  job: (i) => { const j = state.jobs[Number(i)]; return j && { text: j.title + '. ' + (j.desc || '').slice(0, 1800), from: 'auto' }; },
  gap: (id) => { const g = (state.gaps || []).find((x) => String(x.id) === id); return g && { text: [g.data.summary].concat(g.data.next || []).join('\n'), from: 'en-IN' }; },
  journey: (id) => { const j = journeyById(id); return j && { text: j.rounds.map((r) => r.name + ': ' + r.focus + '. ' + (r.tip || '')).join('\n'), from: 'en-IN' }; },
  lesson: (id) => { const l = DB.get('lesson:' + id); return l && { text: lessonText(l), from: l.lang }; },
};
function feedbackText(f) {
  return ['What worked:'].concat(f.good || [], 'What to improve:', f.improve || []).join('\n');
}
const trButton = (key) => `<button class="btn ghost" data-act="translate" data-key="${esc(key)}">Translate</button>`;
const trBox = (key) => `<div class="trbox" data-trbox="${esc(key)}" aria-live="polite" hidden></div>`;
async function translateBlock(key) {
  const box = $('[data-trbox="' + key + '"]');
  if (!box) return;
  if (!state.apiKey) { box.hidden = false; box.textContent = 'Add your Sarvam API key in Settings to translate.'; return; }
  const [kind, id] = key.split(':');
  const src = TR[kind](id);
  if (!src || !src.text) return;
  const to = src.from === state.langs.translation ? 'en-IN' : state.langs.translation;
  box.hidden = false; box.textContent = 'Translating…';
  try {
    // Mayura's code-mixed mode keeps English work terms readable
    const r = await Sarvam.translate(src.text, { from: src.from, to, mode: to === 'en-IN' ? 'formal' : 'code-mixed' });
    const terms = ((state.profile && state.profile.skills) || []).concat(Object.keys(Roles.detect((state.practice && state.practice.role) || state.practiceDraft.role).skills));
    const lost = Sarvam.lostTerms(src.text, r.text, terms);
    box.innerHTML = `<b>${esc(langName(to))}</b><p>${esc(r.text)}</p>${lost.length ? `<p class="small muted">Original terms: ${esc(lost.join(', '))}</p>` : ''}`;
  } catch (e) { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

/* ---------------- journeys: one company and role ---------------- */
const JOURNEY_SCHEMA = J.obj({
  skills: J.arr(J.obj({ name: J.str, category: J.oneOf(Career.CATEGORIES), subskills: J.arr(J.str), related: J.arr(J.str) })),
  rounds: J.arr(J.obj({ kind: J.oneOf(Object.keys(Roles.KINDS)), name: J.str, focus: J.str, tip: J.str, basis: J.oneOf(['public', 'jd', 'candidate', 'estimate']) })),
});

function journeyPrompt(t, company, fam) {
  const co = Companies.find(company);
  return [
    { role: 'system', content: 'You design interview preparation plans for every profession. You never present a guess about a company as a fact, and you never claim to know confidential interview processes. ' + JSON_ONLY },
    { role: 'user', content: [
      'ROLE: ' + t.role, 'COMPANY: ' + (company || 'any'), 'LEVEL: ' + (t.level || 'not specified'),
      'JOB DESCRIPTION: ' + (t.jd ? t.jd.slice(0, 5000) : 'not provided'),
      'PUBLIC COMPANY FACTS: ' + (co && co.facts.length ? co.facts.join(' ') : 'none available'),
      'CANDIDATE-REPORTED EXPERIENCES (unverified): ' + (t.notes ? t.notes.slice(0, 3000) : 'none'),
      'TYPICAL TEMPLATE FOR THIS PROFESSION: ' + JSON.stringify({ skills: Object.keys(fam.skills), rounds: Roles.roundList(fam).map((r) => r.name + ' (' + r.kind + ')') }),
      '',
      'Adapt the template to this exact role. Give 6-9 skills with 2-4 subskills each, and 4-6 rounds in order. "category" is one of: ' + Career.CATEGORIES.join(', ') + '. "related" names up to 3 skills from other jobs that carry over to this one.',
      'Round "kind" is one of: ' + Object.keys(Roles.KINDS).join(', ') + '. "focus" is under 15 words. "tip" is one sentence on how to prepare.',
      '"basis" says where the round comes from: "public" only if a PUBLIC COMPANY FACT states it, "jd" if the job description states it, "candidate" if the reported experiences state it, otherwise "estimate".',
      'Return JSON: {"skills":[{"name":"...","category":"...","subskills":["..."],"related":["..."]}],"rounds":[{"kind":"...","name":"...","focus":"...","tip":"...","basis":"estimate"}]}',
    ].join('\n') },
  ];
}

async function buildJourney(targetId, company) {
  const t = (state.targets || []).find((x) => x.id === targetId);
  if (!t || !dbReady) return;
  const fam = t.family && t.family !== 'auto' ? Roles.byId(t.family) : Roles.detect(t.role);
  const old = journeys().find((j) => j.targetId === targetId && j.company === company);
  const j = old ? structuredClone(old) : { id: 'j' + Date.now(), createdAt: Date.now(), targetId, company, plan: null };
  Object.assign(j, { _id: 'journey:' + j.id, type: 'journey', role: t.role, level: t.level, jd: t.jd || '', notes: t.notes || '', family: fam.id, skills: Roles.skillList(fam), rounds: Roles.roundList(fam), tailored: false });
  let problem = '';
  if (state.apiKey) {
    setBusy('Planning interview rounds for ' + (company || t.role) + '…');
    try {
      const p = await Sarvam.chatJson(journeyPrompt(t, company, fam), { maxTokens: 2200, temperature: 0.3, schemaName: 'journey', schema: JOURNEY_SCHEMA });
      const co = Companies.find(company);
      const rounds = (Array.isArray(p.rounds) ? p.rounds : []).filter((r) => r && r.name && Roles.KINDS[r.kind]).slice(0, 7)
        .map((r, i) => ({ id: 'r' + (i + 1), kind: r.kind, name: String(r.name), focus: String(r.focus || ''), tip: String(r.tip || ''), basis: Companies.checkBasis(r.basis, { company: co, jd: j.jd, notes: j.notes }) }));
      const skills = Career.cleanSkills(p.skills, 10).map(({ name, category, subskills, related }) => ({ name, category, subskills, related }));
      if (rounds.length < 2 || skills.length < 3) throw new Error('The model returned an incomplete plan.');
      Object.assign(j, { rounds, skills, tailored: true });
    } catch (e) { problem = e.message; }
    finally { setBusy(''); }
  }
  await DB.put(j);
  ui.journeyId = j.id;
  renderPlatform(); renderPractice(); renderHome(); showTab('practice');
  if (problem) toast('Using the standard rounds for this role. ' + problem, 'err');
  else if (!j.tailored) toast('Standard rounds added. Add your API key to tailor them.');
}

async function deleteJourney(id) {
  if (!window.confirm('Delete this interview plan and its skill results? Your interview history stays.')) return;
  await removeJourneyData(id);
  ui.journeyId = null;
  renderPlatform(); renderPractice(); renderHome();
}
async function removeJourneyData(id) {
  for (const e of evidenceFor(id)) await DB.remove(e._id);
  await DB.remove('journey:' + id);
  if (ui.journeyId === id) ui.journeyId = null;
}

function scoreRing(score) {
  const c = 2 * Math.PI * 26, v = score == null ? 0 : score;
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${score == null ? 'Not assessed yet' : 'Readiness ' + score + ' out of 100'}"><circle cx="32" cy="32" r="26"></circle><circle class="v" cx="32" cy="32" r="26" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}"></circle><text x="32" y="38" text-anchor="middle">${score == null ? '–' : score}</text></svg>`;
}
function journeyRow(j) {
  const r = readyFor(j);
  return `<button class="jrow" data-act="open-journey" data-id="${esc(j.id)}">${scoreRing(r.score)}<span class="jtext"><strong>${esc(j.company || 'Any company')}</strong><span>${esc(j.role)}</span><span class="muted small">${esc(Progress.label(r.score))}</span></span></button>`;
}
function partsHtml(r) {
  return `<ul class="crit">${r.parts.map((p) => meter(p.name, p.value) + `<li class="critnote">${esc(p.detail)}</li>`).join('')}</ul>`;
}
const REC_ACT = (j, x) => (x.act === 'round' ? `data-act="start-round" data-id="${esc(j.id)}" data-round="${esc(x.roundId)}"` : x.act === 'check' ? `data-act="skill-check" data-id="${esc(j.id)}" data-skill="${esc(x.skill)}"` : `data-act="learn-skill" data-id="${esc(j.id)}" data-skill="${esc(x.skill)}"`);
function recsHtml(j, r) {
  const recs = Progress.recommend(j, r, sessionsFor(j.id));
  return recs.length ? `<ul class="recs">${recs.map((x) => `<li><span><strong>${esc(x.text)}</strong><span class="muted small">${esc(x.why)}</span></span><button class="btn ghost" ${REC_ACT(j, x)}>Start</button></li>`).join('')}</ul>` : '';
}

const minuteOptions = () => [5, 10, 15, 20, 30, 45, 60].map((n) => `<option value="${n}"${n === (Number(state.practiceDraft.minutes) || 15) ? ' selected' : ''}>${n} minutes</option>`).join('');
function renderJourneys() {
  const el = $('#journey-area');
  if (!el) return;
  const j = ui.journeyId && journeyById(ui.journeyId);
  if (!j) {
    ui.journeyId = null;
    const list = journeys();
    el.innerHTML = `<div class="card"><div class="cardhead"><h2>Company interview plans</h2><button class="btn ghost" data-act="go" data-tab="targets">Add a company</button></div>
      ${list.length ? `<div class="jgrid">${list.map(journeyRow).join('')}</div>` : '<p class="muted">Tell us the company and the job. You get the rounds it is likely to run, a rehearsal for each one, and a score that belongs to that company alone.</p>'}</div>`;
    return;
  }
  const r = readyFor(j), co = Companies.find(j.company), done = sessionsFor(j.id).filter((s) => s.phase === 'done');
  const best = (id) => done.filter((s) => s.roundId === id).reduce((m, s) => Math.max(m, s.avg), -1);
  const firstNew = j.rounds.find((x) => best(x.id) < 0);
  el.innerHTML = `
    <button class="btn ghost back" data-act="close-journey">All interview plans</button>
    <div class="card jhead">${scoreRing(r.score)}<div><h2>${esc(j.role)}</h2><p>${esc(j.company || 'Any company')}${j.level ? ' · ' + esc(j.level) : ''}</p><p class="muted small">${esc(Progress.label(r.score))}${r.score == null ? '. Finish a round or a skill check to get a score.' : ' Confidence: ' + r.confidence + '. A guide for you, not an employer score.'}</p></div></div>
    <div class="cols"><div>
      <div class="card"><div class="cardhead"><h3>Interview rounds</h3>${trButton('journey:' + j.id)}</div>
        <p class="small muted">${j.tailored ? 'Each round shows where it comes from. Companies change their process, so confirm it with your recruiter.' : 'These are standard rounds for this profession.'}</p>
        <ol class="rounds">${j.rounds.map((x) => { const b = best(x.id); return `<li><div><strong>${esc(x.name)}</strong> <span class="tag basis-${x.basis}" title="${esc(Companies.BASIS[x.basis].note)}">${esc(Companies.BASIS[x.basis].label)}</span><span class="muted small">${esc(x.focus)}</span>${x.tip ? `<span class="small">${esc(x.tip)}</span>` : ''}${b >= 0 ? `<span class="small ok">Best score ${fmtScore(b)} / 10</span>` : ''}</div><button class="btn ${b >= 0 ? 'ghost' : x === firstNew ? 'primary' : ''}" data-act="start-round" data-id="${esc(j.id)}" data-round="${esc(x.id)}">${b >= 0 ? 'Practise again' : 'Start round'}</button></li>`; }).join('')}</ol>
        ${trBox('journey:' + j.id)}
        <div class="filterrow"><label for="round-minutes">Time for a round</label><select id="round-minutes" class="auto">${minuteOptions()}</select></div>
        <div class="row"><button class="btn" data-act="start-round" data-id="${esc(j.id)}" data-round="full">Full mock interview (30 minutes or more)</button><button class="btn" data-act="live-open" data-id="${esc(j.id)}">Live voice interview</button></div>
        ${co ? `<h4>From ${esc(co.name)}</h4>${co.facts.length ? `<ul class="small">${co.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}<p class="small"><a href="${esc(co.source)}" target="_blank" rel="noopener">${co.facts.length ? 'Read the company page' : 'Open the official hiring page'}</a>${co.facts.length ? ' (checked 26 Dec 2026)' : '. This app has no checked facts for this company, so its rounds are estimates.'}</p>` : ''}
      </div>
      ${planHtml(j)}
    </div><div>
      ${r.parts.length ? `<div class="card"><h3>Why this score</h3>${partsHtml(r)}</div>` : ''}
      <div class="card"><h3>Do this next</h3>${recsHtml(j, r)}</div>
      <div class="card"><div class="cardhead"><h3>Skills</h3><button class="btn ghost" data-act="skills-of" data-id="${esc(j.id)}">Open</button></div>${skillRows(r.levels.slice(0, 5), null)}</div>
      <div class="row"><button class="btn ghost" data-act="rebuild-journey" data-id="${esc(j.id)}">Rebuild the rounds</button><button class="btn ghost danger" data-act="del-journey" data-id="${esc(j.id)}">Delete plan</button></div>
    </div></div>`;
}

/* ---------------- weekly plan ---------------- */
const TASK_KINDS = ['concept', 'assignment', 'project', 'case study', 'exercise', 'mock interview', 'assessment', 'certification', 'review'];
const PLAN_SCHEMA = J.obj({ weeks: J.arr(J.obj({ title: J.str, tasks: J.arr(J.obj({ text: J.str, skill: J.str, kind: J.oneOf(TASK_KINDS) })) })) });
async function makePlan(id) {
  const j = journeyById(id);
  if (!j || needKey()) return;
  const weeks = Number($('#plan-weeks') && $('#plan-weeks').value) || 2;
  const r = readyFor(j);
  setBusy('Writing your preparation plan…');
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: 'You are a practical interview coach. ' + JSON_ONLY },
      { role: 'user', content: ['ROLE: ' + nameOf(j), 'ROUNDS: ' + j.rounds.map((x) => x.name + ' (' + x.focus + ')').join('; '),
        'SKILL LEVELS FROM REAL ASSESSMENTS (0-100): ' + r.levels.map((l) => l.name + ': ' + (l.level == null ? 'not assessed' : l.level) + (l.weak.length ? ', weak in ' + l.weak.map((w) => w.name).join(', ') : '')).join('; '),
        'LEVELS SUGGESTED BY THE RESUME AND ALL ANSWERS: ' + (ownSkills().filter((l) => l.level != null).map((l) => l.name + ': ' + l.level).join('; ') || 'none'),
        'RESUME GAPS: ' + ((state.profile && state.profile.gaps) || []).join('; '),
        'MISSING FOR THIS TARGET: ' + ((((state.gaps || []).find((x) => x.target_id === j.targetId) || { data: {} }).data.skills || []).filter((x) => x.have !== 'strong').map((x) => x.skill).join('; ') || 'no gap report'),
        'SHORTLISTED OPENINGS ALSO ASK FOR: ' + (shortlistNeeds().join('; ') || 'none'),
        state.user.aspiration ? 'CAREER GOAL: ' + state.user.aspiration : '', '',
        'Write a ' + weeks + '-week plan with 4-6 tasks a week, 30-60 minutes each. Start with the weakest and the unassessed skills. End with a full mock interview. Spend no time on skills that are already strong.',
        'Mix the kinds of task to suit this profession: ' + TASK_KINDS.join(', ') + '. Each task says exactly what to produce. Name a certification only if it exists and employers in this field ask for it.',
        'Copy "skill" exactly from the skill list, or use an empty string. Write titles and tasks in ' + writeIn(state.langs.learning) + '.',
        'Return JSON: {"weeks":[{"title":"...","tasks":[{"text":"...","skill":"...","kind":"..."}]}]}'].join('\n') },
    ], { maxTokens: 2500, temperature: 0.4, schemaName: 'plan', schema: PLAN_SCHEMA });
    const list = (Array.isArray(p.weeks) ? p.weeks : []).map((w) => ({ title: String(w.title || ''), tasks: (w.tasks || []).map((t) => ({ text: String(t.text || ''), skill: String(t.skill || ''), kind: TASK_KINDS.includes(t.kind) ? t.kind : 'concept', done: false })).filter((t) => t.text) })).filter((w) => w.tasks.length);
    if (!list.length) throw new Error('The model did not return a plan. Try again.');
    await DB.put(Object.assign(structuredClone(j), { plan: { at: Date.now(), weeks: list } }));
    renderPlatform();
  } catch (e) { fail(e); } finally { setBusy(''); }
}
function planHtml(j) {
  const tasks = j.plan ? j.plan.weeks.flatMap((w) => w.tasks) : [];
  const done = tasks.filter((t) => t.done).length;
  return `<div class="card"><div class="cardhead"><h3>Weekly plan</h3>${tasks.length ? `<span class="muted small">${done} of ${tasks.length} done</span>` : ''}</div>
    ${tasks.length ? `<progress max="${tasks.length}" value="${done}" aria-label="Plan completed"></progress>` : '<p class="muted small">Puts your weakest skills first and ends with a full mock interview.</p>'}
    ${tasks.some((t) => t.kind === 'certification') ? '<p class="small muted">Check on its official site that a certification still exists before you pay for it.</p>' : ''}
    ${j.plan ? j.plan.weeks.map((w, wi) => `<h4>Week ${wi + 1}: ${esc(w.title)}</h4><ul class="tasks">${w.tasks.map((t, ti) => `<li><label class="check"><input type="checkbox" data-task="${esc(j.id)}:${wi}:${ti}"${t.done ? ' checked' : ''}><span><b class="kind">${esc(t.kind)}</b> ${esc(t.text)}${t.skill ? ` <span class="tag">${esc(t.skill)}</span>` : ''}</span></label></li>`).join('')}</ul>`).join('') : ''}
    <div class="row"><select id="plan-weeks" aria-label="Plan length" class="auto"><option value="1">1 week</option><option value="2" selected>2 weeks</option><option value="4">4 weeks</option></select><button class="btn ghost" data-act="make-plan" data-id="${esc(j.id)}">${j.plan ? 'Write a new plan' : 'Write my plan'}</button></div></div>`;
}
async function toggleTask(ref, on) {
  const [id, w, t] = ref.split(':');
  const j = structuredClone(journeyById(id));
  j.plan.weeks[w].tasks[t].done = on;
  await DB.put(j);
  renderJourneys();
  const el = $('[data-task="' + ref + '"]'); if (el) el.focus();
}

/* ---------------- skill intelligence ---------------- */
function skillRows(levels, j) {
  // skills from the resume that carry over to a skill this job needs
  const mine = j ? ((state.profile && state.profile.skillset) || []) : [];
  const carry = (l) => {
    const k = j && (j.skills.find((x) => x.name === l.name) || {}).related || [];
    const from = mine.filter((m) => !Career.sameSkill(m.name, l.name) && (k.some((r) => Career.sameSkill(r, m.name)) || (m.related || []).some((r) => Career.sameSkill(r, l.name)))).map((m) => m.name);
    return from.length ? ' Your ' + esc(from.join(', ')) + ' carries over.' : '';
  };
  return `<ul class="skillrows">${levels.map((l) => `<li>
    <div class="skilltop"><strong>${esc(l.name)}</strong><span>${l.level == null ? '<span class="muted small">Not assessed</span>' : `<b>${l.level}</b>`}${l.trend ? `<span class="trend ${l.trend > 0 ? 'up' : 'down'}">${l.trend > 0 ? '▲ up ' : '▼ down '}${Math.abs(l.trend)}</span>` : ''}</span></div>
    <span class="bar" role="meter" aria-label="${esc(l.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${l.level || 0}"><i style="width:${l.level || 0}%"></i></span>
    ${j ? `<p class="small muted">${l.attempts ? l.attempts + (l.attempts === 1 ? ' answer' : ' answers') + ', ' + l.accuracy + '% scored 70 or more. Last on ' + fmtDate(l.lastAt) + '.' : 'Covers ' + esc(l.subskills.join(', ')) + '.'}${carry(l)}${l.weak.length ? ' Weak in ' + esc(l.weak.map((w) => w.name).join(', ')) + '.' : ''}</p>
    <div class="row"><button class="btn ghost" data-act="skill-check" data-id="${esc(j.id)}" data-skill="${esc(l.name)}">Skill check</button><button class="btn ghost" data-act="learn-skill" data-id="${esc(j.id)}" data-skill="${esc(l.name)}">Learn</button></div>` : ''}
  </li>`).join('')}</ul>`;
}
const pickJourney = () => journeyById(ui.skillsOf) || journeyById(ui.journeyId) || journeys()[0] || null;
const journeyOptions = (sel) => journeys().map((j) => `<option value="${esc(j.id)}"${sel === j.id ? ' selected' : ''}>${esc(nameOf(j))}</option>`).join('');
function renderSkills() {
  const el = $('#skills-area');
  if (!el) return;
  const j = pickJourney();
  if (!j) { el.innerHTML = `<div class="cols"><div>${mySkillsHtml()}</div><div>${taskHtml()}<div class="card empty"><h3>See what one company needs</h3><p class="muted">Add a target and build its plan. You then get that job’s own skill list and a readiness score.</p><button class="btn ghost" data-act="go" data-tab="targets">Add a target company</button></div></div></div>`; return; }
  const r = readyFor(j);
  el.innerHTML = `<div class="cols"><div>${mySkillsHtml()}</div><div>${taskHtml()}</div></div>
    <h2>What one job needs</h2><div class="filterrow"><label for="skills-journey">Interview plan</label><select id="skills-journey">${journeyOptions(j.id)}</select></div>
    <div class="cols"><div class="card"><h3>Skill levels</h3><p class="small muted">Built only from your scored answers, skill checks and assessments for this plan. Last week counts more than last month.</p>${skillRows(r.levels, j)}</div>
    <div><div class="card jhead">${scoreRing(r.score)}<div><h3>Readiness</h3><p class="muted small">${esc(Progress.label(r.score))}</p></div></div>
    ${r.parts.length ? `<div class="card"><h3>Why this score</h3>${partsHtml(r)}</div>` : ''}
    <div class="card"><h3>Do this next</h3>${recsHtml(j, r)}</div></div></div>`;
}

/* ---------------- history ---------------- */
function trendChart(items) {
  const pts = items.slice().sort((a, b) => a.at - b.at).slice(-20);
  if (pts.length < 2) return '<p class="muted small">One interview is a dot. Finish another and you get a line.</p>';
  const W = 640, H = 190, L = 30, R = 34, T = 14, B = 28;
  const x = (i) => L + i * (W - L - R) / (pts.length - 1), y = (v) => T + (10 - v) * (H - T - B) / 10;
  const last = pts[pts.length - 1];
  return `<div class="chart" data-chart><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Interview scores over time, from ${fmtScore(pts[0].avg)} to ${fmtScore(last.avg)} out of 10. The list below has every value.">
    ${[0, 5, 10].map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"></line><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <polyline points="${pts.map((p, i) => x(i).toFixed(1) + ',' + y(p.avg).toFixed(1)).join(' ')}"></polyline>
    ${pts.map((p, i) => `<g class="pt" tabindex="0" data-tip="${esc(fmtScore(p.avg) + ' · ' + (p.round || p.role) + ' · ' + fmtDate(p.at))}"><circle class="hit" cx="${x(i)}" cy="${y(p.avg)}" r="14"></circle><circle class="dot" cx="${x(i)}" cy="${y(p.avg)}" r="4.5"></circle></g>`).join('')}
    <text class="lab" x="${x(pts.length - 1) + 9}" y="${y(last.avg) + 4}">${fmtScore(last.avg)}</text>
    <text x="${L}" y="${H - 6}">${esc(fmtDate(pts[0].at))}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${esc(fmtDate(last.at))}</text></svg><div class="tip" hidden></div></div>`;
}
function chartTip(e) {
  const g = e.target.closest && e.target.closest('.pt');
  $$('.chart .tip').forEach((t) => { t.hidden = true; });
  if (!g) return;
  const box = g.closest('.chart'), tip = $('.tip', box), b = box.getBoundingClientRect(), p = $('.dot', g).getBoundingClientRect();
  tip.textContent = g.dataset.tip; tip.hidden = false;
  tip.style.left = Math.max(70, Math.min(b.width - 70, p.left - b.left + p.width / 2)) + 'px';
  tip.style.top = (p.top - b.top - 8) + 'px';
}
function renderHistory() {
  const el = $('#history-area');
  if (!el) return;
  const f = ui.historyOf || 'all';
  const items = state.history.filter((h) => f === 'all' || h.journeyId === f);
  if (!state.history.length) { el.innerHTML = '<div class="card empty"><h3>Your first one will be the worst</h3><p class="muted">That is what it is for. Do it here, then come back and watch the line move.</p><button class="btn primary" data-act="go" data-tab="practice">Start a mock interview</button></div>'; return; }
  el.innerHTML = `<div class="filterrow"><label for="history-journey">Show</label><select id="history-journey"><option value="all">All interviews</option>${journeyOptions(f)}</select></div>
    <div class="card"><h3>Average score per interview</h3>${trendChart(items)}</div>
    <div class="card">${items.length ? items.map((h) => { const s = dbReady && DB.get('session:' + h.id); const head = `<span><span class="h-title">${esc(h.role || 'Mock interview')}${h.company ? ' at ' + esc(h.company) : ''}</span><span class="h-sub">${esc(h.round || '')}${h.round ? ' · ' : ''}${fmtDate(h.at)} · ${h.count} question(s)</span></span><span class="h-score">${fmtScore(h.avg)}/10</span>`;
      return s ? `<details class="hsession"${ui.openSession === h.id ? ' open' : ''}><summary>${head}</summary>${s.report ? reportHtml(s.report) : ''}<h4>Answers</h4>${answersHtml(s)}</details>` : `<div class="history-item">${head}</div>`; }).join('') : '<p class="muted">No interviews for this plan yet.</p>'}</div>`;
}

/* ---------------- learning studio ---------------- */
const FORMATS = {
  concept: { name: 'Concept explanation', ask: 'Explain the concept from first principles, then show how an interviewer tests it.' },
  lesson: { name: 'Short lesson', ask: 'Teach the topic in a 5-minute lesson with one worked example.' },
  revision: { name: 'Revision card', ask: 'Write a dense revision card: definitions, rules, common mistakes.' },
  summary: { name: 'Interview topic summary', ask: 'Summarise what interviewers ask on this topic and what strong answers contain.' },
  role: { name: 'Role guide', ask: 'Explain what this role does day to day and what interviewers in this profession expect.' },
};
const LESSON_SCHEMA = J.obj({ title: J.str, summary: J.str, sections: J.arr(J.obj({ heading: J.str, body: J.str })), keyPoints: J.arr(J.str), check: J.arr(J.obj({ q: J.str, a: J.str })) });
const lessonText = (l) => [l.title, l.summary].concat(l.sections.map((s) => s.heading + '. ' + s.body), l.keyPoints).join('\n');
const recap = (l) => [l.title + '.', l.summary].concat(l.keyPoints).join(' ').slice(0, 600);

async function makeLesson() {
  if (needKey()) return;
  const topic = ($('#l-topic').value || '').trim();
  if (!topic) { setErr('lesson-err', 'Enter a topic.'); return; }
  setErr('lesson-err', '');
  const fmt = $('#l-format').value, lang = $('#l-lang').value, j = journeyById($('#l-journey').value);
  setBusy('Writing your lesson…');
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: 'You are a patient teacher for job interview candidates of every profession. Be factually careful: when you are not sure about a detail, say it generally. ' + JSON_ONLY },
      { role: 'user', content: ['TOPIC: ' + topic, 'ROLE: ' + (j ? nameOf(j) : state.practiceDraft.role || 'not specified'), FORMATS[fmt].ask,
        'Write in ' + writeIn(lang) + '. Use plain words and short sentences that also sound natural when read aloud. No markdown.',
        'Return JSON: {"title":"...","summary":"2 sentences","sections":[{"heading":"...","body":"2-5 sentences"}],"keyPoints":["3-5 short points"],"check":[{"q":"self-test question","a":"short answer"}]}. Give 3-4 sections and 2-3 check questions.'].join('\n') },
    ], { maxTokens: 2800, temperature: 0.4, schemaName: 'lesson', schema: LESSON_SCHEMA });
    const l = {
      id: 'l' + Date.now(), type: 'lesson', at: Date.now(), topic, format: fmt, lang, journeyId: j ? j.id : null, done: false,
      title: String(p.title || topic), summary: String(p.summary || ''), keyPoints: asStrArr(p.keyPoints),
      sections: (Array.isArray(p.sections) ? p.sections : []).map((s) => ({ heading: String(s.heading || ''), body: String(s.body || '') })).filter((s) => s.body),
      check: (Array.isArray(p.check) ? p.check : []).map((c) => ({ q: String(c.q || ''), a: String(c.a || '') })).filter((c) => c.q),
    };
    if (!l.sections.length) throw new Error('The model did not return a lesson. Try again.');
    await DB.put(Object.assign(l, { _id: 'lesson:' + l.id }));
    ui.lesson = l.id; ui.learn = { topic: '', journeyId: l.journeyId || '' };
    renderStudio();
    const el = $('#lesson-' + l.id); if (el) el.scrollIntoView({ block: 'start' });
  } catch (e) { setErr('lesson-err', e.message || String(e)); } finally { setBusy(''); }
}
function learnSkill(journeyId, skill) {
  const j = journeyById(journeyId), l = j && readyFor(j).levels.find((x) => x.name === skill);
  ui.learn = { topic: skill + (l && l.weak[0] ? ': ' + l.weak[0].name : ''), journeyId: journeyId || '' };
  renderStudio(); showTab('studio');
  $('#l-topic').focus();
}
async function listenLesson(id) {
  const l = DB.get('lesson:' + id);
  if (needKey() || !l) return;
  if (!Sarvam.supports('tts', l.lang)) { toast('Bulbul does not speak ' + langName(l.lang) + ' yet.', 'err'); return; }
  toast('Preparing the audio…');
  try { await speak(lessonText(l), l.lang); } catch (e) { fail(e); }
}

/* Content Studio dubbing of a short recap */
async function dubLesson(id) {
  const l = structuredClone(DB.get('lesson:' + id));
  const to = $('#dub-lang-' + id).value;
  if (needKey()) return;
  if (!window.confirm('Dub a recap of about 40 seconds into ' + langName(to) + '? Sarvam charges about ₹40 per minute of audio, so expect roughly ₹25 to ₹40.')) return;
  setBusy('Sending the recap to Content Studio…');
  try {
    const audio = await Sarvam.synthesize(recap(l), { lang: l.lang, voice: state.voice, codec: 'mp3' });
    l.dub = { jobId: await Sarvam.startDub(audio, { from: l.lang, to: [to] }), to, status: 'queued', at: Date.now() };
    await DB.put(l);
    renderStudio(); pollDub(id);
  } catch (e) { fail(e); } finally { setBusy(''); }
}
const polling = new Set();
async function pollDub(id) {
  if (polling.has(id)) return;
  polling.add(id);
  try {
    for (let i = 0; i < 90; i++) {
      const cur = DB.get('lesson:' + id);
      if (!cur || !cur.dub) return;
      const r = await Sarvam.dubStatus(cur.dub.jobId);
      const l = structuredClone(DB.get('lesson:' + id));
      const files = (r.exports || []).filter((x) => x.download_url);
      const waiting = (r.exports || []).some((x) => x.status === 'in_progress') || (!files.length && ['completed', 'partial_failure'].includes(r.status) && i < 80);
      Object.assign(l.dub, { status: r.status, progress: r.progress, step: r.step, error: r.error, files });
      await DB.put(l); renderStudio();
      if (r.status === 'failed' || r.status === 'deleted' || (['completed', 'partial_failure'].includes(r.status) && !waiting)) return;
      await new Promise((z) => setTimeout(z, 6000));
    }
  } catch (e) { fail(e); } finally { polling.delete(id); renderStudio(); }
}
function dubHtml(l) {
  const d = l.dub;
  const opts = Sarvam.LANG_SUPPORT.dub.filter((c) => c !== l.lang).map((c) => `<option value="${c}"${c === state.langs.translation ? ' selected' : ''}>${esc(langName(c))}</option>`).join('');
  let html = `<div class="dub"><h4>Dub a recap with Content Studio</h4><div class="row"><select class="auto" id="dub-lang-${l.id}" aria-label="Dub into">${opts}</select><button class="btn ghost" data-act="dub" data-id="${l.id}">Dub recap</button><span class="small muted">About ₹40 per minute of audio</span></div>`;
  if (d) {
    const files = d.files || [];
    // signed links expire after about 24 hours, so "Check again" fetches new ones
    html += `<p class="small" role="status">${d.error ? '<span class="err">' + esc(d.error) + '</span>' : files.length ? esc(langName(d.to)) + ' recap is ready.' : 'Dubbing into ' + esc(langName(d.to)) + ': ' + esc(d.step || d.status || 'queued') + (d.progress ? ' ' + d.progress + '%' : '')}</p>
      ${files.map((f) => (f.type.startsWith('audio') ? `<audio controls preload="none" src="${esc(f.download_url)}"></audio>` : `<a href="${esc(f.download_url)}" target="_blank" rel="noopener">Subtitles (${esc(f.type.toUpperCase())})</a>`)).join('')}
      ${polling.has(l.id) ? '' : `<button class="btn ghost" data-act="dub-check" data-id="${l.id}">Check again</button>`}`;
  }
  return html + '</div>';
}
function lessonHtml(l) {
  return `<details class="card lesson" id="lesson-${l.id}"${ui.lesson === l.id ? ' open' : ''}><summary><strong>${esc(l.title)}</strong><span class="muted small">${esc(FORMATS[l.format] ? FORMATS[l.format].name : '')} · ${esc(langName(l.lang))}${l.done ? ' · Done' : ''}</span></summary>
    <p>${esc(l.summary)}</p>
    <div class="row"><button class="btn ghost" data-act="listen" data-id="${l.id}">Listen</button><button class="btn ghost" data-act="stop-audio">Stop audio</button>${trButton('lesson:' + l.id)}</div>${trBox('lesson:' + l.id)}
    ${l.sections.map((s) => `<h4>${esc(s.heading)}</h4><p>${esc(s.body)}</p>`).join('')}
    ${l.keyPoints.length ? `<h4>Key points</h4><ul>${l.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}
    ${l.check.length ? `<h4>Check yourself</h4>${l.check.map((c) => `<details><summary>${esc(c.q)}</summary><p>${esc(c.a)}</p></details>`).join('')}` : ''}
    ${Sarvam.supports('dub', l.lang) && Sarvam.supports('tts', l.lang) ? dubHtml(l) : ''}
    <div class="row"><button class="btn" data-act="lesson-done" data-id="${l.id}">${l.done ? 'Mark as not done' : 'Mark as done'}</button><button class="btn ghost danger" data-act="del-doc" data-doc="lesson:${l.id}">Delete</button></div></details>`;
}

/* ---------------- story bank: Dictate ---------------- */
const STORY_RULES = 'Return JSON only: {"title": string (3-6 words), "situation": string, "task": string, "action": string, "result": string, "missing": string (what an interviewer would still ask, one sentence)}. Write in English. Use only what was said. Write an empty string for a part that was not said.';
const COMPETENCIES = { leadership: 'Leading people or taking charge', conflict: 'Handling disagreement or a difficult person', failure: 'A mistake or failure and what was learned', problem: 'Solving a hard problem', delivery: 'Delivering under pressure or a deadline', customer: 'Helping a customer or user', initiative: 'Starting something without being asked', teamwork: 'Working with others' };
async function recordStory() {
  if (Recorder.active()) { Recorder.stop(); return; }
  if (needKey()) return;
  const btn = $('#btn-story'), st = $('#story-status');
  try {
    await Recorder.start({
      single: true, limit: 29000,
      tick: (ms) => { st.textContent = 'Recording… ' + Math.floor(ms / 1000) + 's of 29s'; },
      segment: (blob) => { btn.textContent = 'Record a story'; btn.classList.remove('recording'); st.textContent = ''; saveStory(blob); },
    });
    btn.textContent = 'Stop'; btn.classList.add('recording');
  } catch (e) { fail(e); }
}
async function saveStory(blob) {
  if (blob.size < 1200) { toast('Recording was too short — try again.', 'err'); return; }
  ui.storyBlob = blob;
  setBusy('Dictate is writing your story…');
  try {
    const d = await Sarvam.dictate(blob, {
      lang: state.langs.recognition, vocabulary: ((state.profile && state.profile.skills) || []).concat(journeys().map((j) => j.company).filter(Boolean)),
      context: 'A job candidate describes a past work experience for interview preparation.', outputRules: STORY_RULES,
    });
    if (!d.text && !d.transcript) throw new Error('No speech was detected. Try again.');
    let star = {};
    try { star = d.output ? parseJsonReply(d.output) : {}; } catch (e) { /* keep the clean note */ }
    const s = { id: 'y' + Date.now(), type: 'story', at: Date.now(), heard: d.transcript, text: d.text || d.transcript, tag: '' };
    ['title', 'situation', 'task', 'action', 'result', 'missing'].forEach((k) => { s[k] = String(star[k] || ''); });
    try {
      const a = await Sarvam.decide(s.text, { tag: { type: 'choice', instructions: 'Which interview competency does this story show best?', criteria: COMPETENCIES } });
      s.tag = COMPETENCIES[a.tag.choice] ? a.tag.choice : '';
    } catch (e) { /* the story is useful without a tag */ }
    await DB.put(Object.assign(s, { _id: 'story:' + s.id }));
    ui.storyBlob = null;
    renderStudio(); toast('Story saved.');
  } catch (e) { fail(e); const r = $('#story-retry'); if (r) r.hidden = false; } finally { setBusy(''); }
}
function storyHtml(s) {
  const parts = ['situation', 'task', 'action', 'result'];
  return `<details class="card story"><summary><strong>${esc(s.title || 'Untitled story')}</strong>${s.tag ? `<span class="tag">${esc(COMPETENCIES[s.tag])}</span>` : ''}</summary>
    ${parts.map((p) => `<label for="${s.id}-${p}">${p[0].toUpperCase() + p.slice(1)}</label><textarea rows="2" id="${s.id}-${p}" data-story="${s.id}:${p}" placeholder="You did not mention this yet">${esc(s[p])}</textarea>`).join('')}
    ${s.missing ? `<p class="why">An interviewer would still ask: ${esc(s.missing)}</p>` : ''}
    <details><summary>Clean note and what was heard</summary><p>${esc(s.text)}</p><p class="answer-quote">${esc(s.heard)}</p></details>
    <div class="row"><button class="btn ghost danger" data-act="del-doc" data-doc="story:${s.id}">Delete</button></div></details>`;
}
function renderStudio() {
  const el = $('#studio-area');
  if (!el || Recorder.active()) return;
  const L = ui.learn || {}, lessons = docs('lesson:').sort(byNew), stories = docs('story:').sort(byNew);
  const keep = $('#l-topic') && !ui.learn ? $('#l-topic').value : L.topic || '';
  el.innerHTML = `<div class="cols"><div><div class="card"><h2>Create a lesson</h2>
      <label for="l-topic">Topic</label><input id="l-topic" value="${esc(keep)}" placeholder="e.g. Market sizing, STAR stories, discovery calls">
      <div class="grid2"><div><label for="l-format">Format</label><select id="l-format">${Object.entries(FORMATS).map(([k, f]) => `<option value="${k}">${f.name}</option>`).join('')}</select></div>
      <div><label for="l-lang">Language</label><select id="l-lang">${langOptions(Sarvam.LANG_SUPPORT.chat, state.langs.learning)}</select></div></div>
      <label for="l-journey">For</label><select id="l-journey"><option value="">General preparation</option>${journeyOptions(L.journeyId)}</select>
      <div class="row"><button class="btn primary" data-act="make-lesson">Write lesson</button></div><p class="err" id="lesson-err" hidden></p></div>
      ${lessons.map(lessonHtml).join('') || '<p class="muted small">No lessons yet. Start with the question you hope they never ask.</p>'}</div>
    <div><div class="card"><h2>Story bank</h2><p class="muted">Tell one story from work in under 30 seconds, ums and all, in whichever language it comes out. Sarvam Dictate tidies it into a STAR answer you can edit.</p>
      <div class="row"><button class="btn primary" id="btn-story" data-act="story-rec">Record a story</button><button class="btn ghost" id="story-retry" data-act="story-retry"${ui.storyBlob ? '' : ' hidden'}>Try the last recording again</button><span class="small muted" id="story-status" role="status"></span></div></div>
      ${stories.map(storyHtml).join('')}</div></div>`;
  ui.learn = null;
}

/* ---------------- Document AI review ---------------- */
const F = (type, description, extra) => Object.assign({ type, description }, extra);
const DOC_SCHEMAS = {
  resume: { type: 'object', properties: {
    headline: F('string', 'Current job title or professional headline'), summary: F('string', 'Professional summary paragraph'),
    skills: F('array', 'Skills and tools listed in the document', { items: { type: 'string' } }),
    experience: F('array', 'Every job, newest first', { items: { type: 'object', properties: { title: F('string', 'Job title'), employer: F('string', 'Employer name'), dates: F('string', 'Start and end dates as printed'), details: F('string', 'All responsibilities and results as printed') } } }),
    education: F('array', 'Degrees and courses', { items: { type: 'object', properties: { degree: F('string', 'Degree or course'), institution: F('string', 'School or university'), year: F('string', 'Year or dates') } } }),
    certifications: F('array', 'Certifications', { items: { type: 'string' } }),
  } },
  certificate: { type: 'object', properties: { title: F('string', 'Name of the certificate, course or award'), issuer: F('string', 'Organisation that issued it'), date: F('string', 'Issue date as printed'), skills: F('array', 'Skills or topics it covers', { items: { type: 'string' } }) } },
};
function docToText(kind, r) {
  const list = (a) => (Array.isArray(a) ? a : []).filter(Boolean);
  if (kind === 'certificate') return ['CERTIFICATION', [r.title, r.issuer, r.date].filter(Boolean).join(', '), list(r.skills).length ? 'Covers: ' + list(r.skills).join(', ') : ''].filter(Boolean).join('\n');
  const out = [r.headline, r.summary].filter(Boolean);
  if (list(r.experience).length) out.push('', 'EXPERIENCE', ...list(r.experience).map((x) => [[x.title, x.employer, x.dates].filter(Boolean).join(', '), x.details].filter(Boolean).join('\n')));
  if (list(r.skills).length) out.push('', 'SKILLS', list(r.skills).join(', '));
  if (list(r.education).length) out.push('', 'EDUCATION', ...list(r.education).map((x) => [x.degree, x.institution, x.year].filter(Boolean).join(', ')));
  if (list(r.certifications).length) out.push('', 'CERTIFICATIONS', ...list(r.certifications));
  return out.join('\n').trim();
}
function leafConfidence(node, out = []) {
  if (node && typeof node === 'object') {
    if (typeof node.confidence === 'number') out.push(node.confidence);
    else Object.values(node).forEach((v) => leafConfidence(v, out));
  }
  return out;
}
async function scanDocument(file) {
  if (!file) return;
  const kind = $('#doc-kind').value;
  $('#doc-file').value = '';
  if (!state.apiKey) { setErr('doc-err', 'Add your Sarvam API key in Settings first.'); return; }
  if (!window.confirm('Send the whole file to Sarvam Document AI? Unlike resume analysis, this includes your name, phone number and address if they are in the file. It costs about ₹1 a page.')) return;
  setErr('doc-err', '');
  setBusy('Document AI is reading ' + file.name + '…');
  try {
    const d = await Sarvam.extractDocument(file, DOC_SCHEMAS[kind], { lang: $('#doc-lang').value });
    const text = docToText(kind, d.result);
    if (text.length < 10) throw new Error('Document AI found no usable text in this file.');
    const c = leafConfidence(d.annotations).filter((x) => x > 0);
    ui.scan = { kind, text, name: file.name, low: c.filter((x) => x < 0.7).length, fields: c.length };
    renderScan();
  } catch (e) { setErr('doc-err', e.message || String(e)); } finally { setBusy(''); }
}
function renderScan() {
  const el = $('#doc-review');
  if (!el) return;
  const s = ui.scan;
  el.hidden = !s;
  el.innerHTML = s ? `<h3>Check what was read</h3><p class="small muted">From ${esc(s.name)}. ${s.fields ? (s.low ? s.low + ' of ' + s.fields + ' values had low confidence, so check them closely.' : 'All ' + s.fields + ' values had good confidence.') : ''} Nothing is saved until you accept it.</p>
    <label for="doc-text">Extracted text</label><textarea id="doc-text" rows="12">${esc(s.text)}</textarea>
    <div class="row"><button class="btn primary" data-act="scan-accept">${s.kind === 'resume' ? 'Use as my resume' : 'Add to my resume'}</button><button class="btn ghost" data-act="scan-discard">Discard</button></div>` : '';
}
function acceptScan() {
  const text = $('#doc-text').value.trim();
  state.resumeText = ui.scan.kind === 'resume' ? text : (state.resumeText.trim() + '\n\n' + text).trim();
  if (ui.scan.kind === 'resume') state.resumeName = ui.scan.name;
  state.profile = null; ui.scan = null;
  save(); renderScan(); renderResume(); renderHome();
  readResumeFacts(state.resumeText);
  toast('Saved to your resume.');
  analyseResume();
}

/* ---------------- Sarvam capability page ---------------- */
let verification = null, catalogue = null;
async function loadVerification() {
  try { const r = await fetch('data/sarvam-verification.json'); if (r.ok) verification = await r.json(); } catch (e) { /* shown as not verified */ }
  renderSarvam();
}
async function loadCatalogue() {
  try { catalogue = await Sarvam.listModels(); } catch (e) { catalogue = null; fail(e); }
  renderSarvam();
}
function renderSarvam() {
  const el = $('#sarvam-area');
  if (!el) return;
  const card = (x) => {
    const st = Integrations.statusOf(x, verification), log = (state.sarvamLog || {})[x.id] || {};
    return `<article class="card cap"><div class="cardhead"><h3>${esc(x.product)}</h3><span class="status s-${st.toLowerCase().replace(/\s+/g, '-')}">${st}</span></div>
      <p>${esc(x.purpose)}</p>
      ${log.okAt ? `<p class="small ok">Worked in this browser on ${fmtDate(log.okAt)}${log.count ? ' (' + log.count + ' calls)' : ''}.</p>` : x.kind === 'runtime' ? '<p class="small muted">Not used in this browser yet.</p>' : ''}
      ${log.error ? `<p class="small err">Last error: ${esc(log.error)}</p>` : ''}
      <details><summary>Details</summary><dl><dt>API</dt><dd><code>${esc(x.endpoint)}</code></dd>${x.model ? `<dt>Model</dt><dd>${esc(x.model)}</dd>` : ''}${x.languages ? `<dt>Languages</dt><dd>${esc(x.languages)}</dd>` : ''}${x.limits ? `<dt>Limits and price</dt><dd>${esc(x.limits)}</dd>` : ''}<dt>Good to know</dt><dd>${esc(x.known)}</dd></dl></details>
      ${x.tab ? `<button class="btn ghost" data-act="go" data-tab="${x.tab}">Open</button>` : ''}</article>`;
  };
  const chat = (catalogue || []).filter((m) => m.type === 'chat' && m.access === 'standard' && m.status === 'ga');
  const ps = state.prismStats;
  const cols = [['chat', 'Questions, lessons'], ['stt', 'Listening'], ['tts', 'Speaking'], ['dictate', 'Dictate'], ['translate', 'Translation'], ['dub', 'Dubbing']];
  el.innerHTML = `
    <p class="small muted">“Tested” means a recorded real request succeeded${verification && verification.at ? ' (last run ' + fmtDate(Date.parse(verification.at)) + ')' : ''}. “Implemented” means the code is complete but no real request is on record.</p>
    <div class="capgrid">${Integrations.LIST.filter((x) => x.kind === 'runtime').map(card).join('')}</div>
    <div class="card"><h3>Reasoning model</h3><p class="muted small">Sarvam 105B is the default. The Token Factory list below is live.</p>
      ${chat.length ? `<label for="sel-model">Model</label><select id="sel-model">${chat.map((m) => `<option value="${esc(m.id)}"${m.id === state.chatModel ? ' selected' : ''}>${esc(m.display_name || m.id)}: ${Math.round(m.context_length / 1000)}K context${m.pricing && m.pricing.input != null ? `, ₹${m.pricing.input} in and ₹${m.pricing.output} out per 1M tokens` : ''}</option>`).join('')}</select>` : `<p class="small">Current model: <strong>${esc(state.chatModel)}</strong></p><button class="btn ghost" data-act="load-models">Load available models</button>`}
      ${ps.n ? `<p class="small">Prism and the reasoning model were within 3 points on ${ps.close} of ${ps.n} answers.</p>` : ''}</div>
    <div class="card"><h3>Languages by product</h3><div class="tablewrap"><table><thead><tr><th>Language</th>${cols.map((c) => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${LANGS.map((l) => `<tr><th>${esc(l.name)}</th>${cols.map((c) => `<td>${Sarvam.supports(c[0], l.code) ? 'Yes' : '<span class="muted">No</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted">Listening, Dictate and Translation support all 22 scheduled Indian languages. When a voice is not available, the app speaks English or shows text.</p></div>
    <div class="card"><h3>Development tools</h3><p class="small">${esc(Integrations.byId('cowork').product)}: ${esc(Integrations.byId('cowork').purpose)}</p></div>`;
}

/* ---------------- settings ---------------- */
const LANG_TASKS = [['question', 'Interview questions', 'chat'], ['recognition', 'My spoken answers', 'stt'], ['voice', 'Interviewer voice', 'tts'], ['translation', 'Translate into', 'translate'], ['feedback', 'Feedback and reports', 'chat'], ['learning', 'Lessons and plans', 'chat']];
const langOptions = (codes, sel) => LANGS.filter((l) => codes.includes(l.code)).map((l) => `<option value="${l.code}"${l.code === sel ? ' selected' : ''}>${esc(l.name)}</option>`).join('');
function renderPlatformSettings() {
  const el = $('#lang-tasks');
  if (el) el.innerHTML = LANG_TASKS.map(([k, name, product]) => `<div><label for="lang-${k}">${name}</label><select id="lang-${k}" data-lang-task="${k}">${langOptions(Sarvam.LANG_SUPPORT[product], state.langs[k])}</select></div>`).join('');
  const dl = $('#doc-lang');
  if (dl && !dl.options.length) dl.innerHTML = langOptions(Sarvam.LANG_SUPPORT.chat, 'en-IN');
  const pace = $('#sel-pace'); if (pace) pace.value = String(state.pace);
  ['org', 'workspace', 'app'].forEach((k) => { const i = $('#va-' + k); if (i && document.activeElement !== i) i.value = state.voiceAgent[k]; });
  const fam = $('#t-family');
  if (fam && !fam.options.length) fam.innerHTML = '<option value="auto">Detect from the job title</option>' + Roles.FAMILIES.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  renderMode();
}

/* ---------------- render and events ---------------- */
function renderPlatform() {
  renderJourneys(); renderSkills(); renderHistory(); renderStudio(); renderSarvam();
}
function renderHomeJourneys() {
  const el = $('#home-journeys');
  if (!el) return false;
  const list = journeys();
  el.hidden = !list.length;
  if (!list.length) return false;
  const j = list[0], r = readyFor(j);
  el.innerHTML = `<div class="cardhead"><h3>Readiness by company</h3><button class="btn ghost" data-act="go" data-tab="practice">All plans</button></div><div class="jgrid">${list.slice(0, 4).map(journeyRow).join('')}</div><h4>Next for ${esc(nameOf(j))}</h4>${recsHtml(j, r)}`;
  return true;
}

const PLATFORM_ACTS = {
  'translate': (d) => translateBlock(d.key),
  'build-journey': (d) => buildJourney(Number(d.id), d.company),
  'rebuild-journey': (d) => { const j = journeyById(d.id); if (window.confirm('Rebuild the rounds and skills? Your past results stay, but results for removed skills no longer count.')) buildJourney(j.targetId, j.company); },
  'open-journey': (d) => { ui.journeyId = d.id; state.practice = null; save(); renderJourneys(); renderPractice(); showTab('practice'); },
  'close-journey': () => { ui.journeyId = null; renderJourneys(); renderPractice(); },
  'del-journey': (d) => deleteJourney(d.id),
  'start-round': (d) => startRound(d.id, d.round),
  'make-plan': (d) => makePlan(d.id),
  'skills-of': (d) => { ui.skillsOf = d.id; renderSkills(); showTab('skills'); },
  'skill-check': (d) => { if (d.id) ui.skillsOf = d.id; renderSkills(); showTab('skills'); startQuiz(null, d.skill, d.id); },
  'learn-skill': (d) => learnSkill(d.id, d.skill),
  'make-lesson': makeLesson,
  'listen': (d) => listenLesson(d.id),
  'stop-audio': () => stopSpeaking(),
  'speak-fb': () => { const s = state.practice, a = s.answers.find((x) => x.qIndex === s.idx); speak(feedbackText(a.feedback), Sarvam.pickLang('tts', langPlan(s.mode || state.mode, state.langs).feedback).lang).catch(fail); },
  'dub': (d) => dubLesson(d.id),
  'dub-check': (d) => { pollDub(d.id); renderStudio(); },
  'lesson-done': async (d) => { const l = structuredClone(DB.get('lesson:' + d.id)); l.done = !l.done; ui.lesson = l.id; await DB.put(l); renderStudio(); },
  'del-doc': async (d) => { if (window.confirm('Delete this item?')) { await DB.remove(d.doc); renderStudio(); } },
  'story-rec': recordStory,
  'story-retry': () => { if (ui.storyBlob) saveStory(ui.storyBlob); },
  'scan-accept': acceptScan,
  'scan-discard': () => { ui.scan = null; renderScan(); },
  'load-models': loadCatalogue,
  'mic-pause': togglePause,
  'stt-retry': retryClips,
  'write-report': writeReport,
  'end-session': () => {
    const s = state.practice;
    if (!s.answers.length) { if (window.confirm('Leave this interview? Nothing has been scored yet.')) { Recorder.cancel(); stopSpeaking(); state.practice = null; save(); renderPractice(); } return; }
    if (window.confirm('End the interview now? Your scored answers are kept.')) { Recorder.cancel(); stopSpeaking(); finishSession(); }
  },
  'live-open': (d) => openLive(d.id),
  'live-start': startLive,
  'live-speak': liveListen,
  'live-done': () => Recorder.stop(),
  'live-type': liveType,
  'live-retry': liveReply,
  'live-end': endLive,
  'live-close': closeLive,
  'more': () => { const m = $('#nav'); const open = m.classList.toggle('open'); $('#btn-more').setAttribute('aria-expanded', String(open)); },
};
function onPlatformAct(act, data) {
  const fn = PLATFORM_ACTS[act];
  if (!fn) return false;
  Promise.resolve(fn(data)).catch(fail);
  return true;
}
function onPlatformChange(t) {
  if (t.dataset.task) toggleTask(t.dataset.task, t.checked).catch(fail);
  else if (t.dataset.langTask) { state.langs[t.dataset.langTask] = t.value; save(); renderMode(); }
  else if ('modeSelect' in t.dataset) { state.mode = t.value; save(); renderMode(); }
  else if (t.dataset.story) { const [id, k] = t.dataset.story.split(':'); const s = structuredClone(DB.get('story:' + id)); s[k] = t.value; DB.put(s).catch(fail); }
  else if (t.id === 'round-minutes') { state.practiceDraft.minutes = Number(t.value); save(); }
  else if (t.id === 'skills-journey') { ui.skillsOf = t.value; renderSkills(); }
  else if (t.id === 'history-journey') { ui.historyOf = t.value; renderHistory(); }
  else if (t.id === 'sel-pace') { state.pace = Number(t.value) || 1; save(); }
  else if (t.id === 'sel-model') { state.chatModel = t.value; save(); toast('Reasoning model: ' + t.value); }
  else if (t.id === 'doc-file') scanDocument(t.files && t.files[0]);
  else if (/^va-(org|workspace|app)$/.test(t.id)) { state.voiceAgent[t.id.slice(3)] = t.value.trim(); save(); }
  else if (t.id === 'live-profile') { live.profile = t.value; renderLive(); }
  else if (t.id === 'live-engine') { live.engine = t.value; renderLive(); }
  else return false;
  return true;
}
