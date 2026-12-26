'use strict';

/* ============================================================
   Interviews: question generation, voice answers, scoring, reports.
   Sarvam 105B writes and scores, Prism classifies, Saaras listens, Bulbul speaks.
   ============================================================ */

/* ---------------- structured output helpers ---------------- */
const J = {
  str: { type: 'string' },
  num: { type: 'number' },
  arr: (items) => ({ type: 'array', items }),
  oneOf: (values) => ({ type: 'string', enum: values }),
  obj: (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false }),
};
const JSON_ONLY = 'Reply with valid JSON only — no prose, no markdown fences.';

/* ---------------- languages and modes ---------------- */
const MODES = {
  native: { name: 'My language', note: 'Questions, answers and feedback in the languages you set.' },
  english: { name: 'English', note: 'Everything in English.' },
  bilingual: { name: 'Bilingual', note: 'English question with a translation. Answer in either language.' },
  codemix: { name: 'Code-mixed', note: 'Your language with English terms, the way people speak at work.' },
  improve: { name: 'English improvement', note: 'Answer in your language or English. You get a corrected English version.' },
};

/* Which language and recognition mode each step uses. */
function langPlan(mode, langs) {
  const L = langs;
  const mine = L.question !== 'en-IN' ? L.question : L.translation;
  switch (mode) {
    case 'english': return { question: 'en-IN', recognition: 'en-IN', sttMode: 'transcribe', voice: 'en-IN', feedback: 'en-IN' };
    case 'bilingual': return { question: 'en-IN', recognition: 'unknown', sttMode: 'transcribe', voice: 'en-IN', feedback: L.feedback, translate: L.translation };
    case 'codemix': return { question: mine, recognition: mine, sttMode: 'codemix', voice: Sarvam.pickLang('tts', mine).lang, feedback: mine, mixed: true };
    case 'improve': return { question: 'en-IN', recognition: L.recognition, sttMode: L.recognition === 'en-IN' ? 'transcribe' : 'translate', voice: 'en-IN', feedback: L.feedback, coachEnglish: true };
    default: return { question: L.question, recognition: L.recognition, sttMode: 'transcribe', voice: L.question === 'en-IN' || Sarvam.supports('tts', L.question) ? L.question : L.voice, feedback: L.feedback };
  }
}
function writeIn(code, mixed) {
  if (mixed) return langName(code) + ' mixed naturally with English work terms (write ' + langName(code) + ' in its own script and English terms in Latin letters)';
  return langName(code) + (code === 'en-IN' ? '' : ' (use its own script; keep technical terms, product names and company names in English)');
}

/* ---------------- questions ---------------- */
const LEVELS = ['', 'very easy warm-up', 'easy', 'medium', 'hard', 'very hard, senior bar'];

function roundRule(round) {
  if (round === 'Technical') return 'Technical round — EVERY question must test a role skill or a technical decision. No "tell me about yourself", no HR questions. type must be "technical".';
  if (round === 'HR / screening') return 'HR / screening round — every question is about motivation, background, fit, salary, notice period or career goals. type must be "hr".';
  if (round === 'Behavioural (STAR)') return 'Behavioural round — every question asks for a real past example (STAR story). type must be "behavioural".';
  return 'Mixed round — 1 HR/motivation question first, then behavioural and technical questions.';
}
function kindRule(r) {
  const k = Roles.KINDS[r.kind] || Roles.KINDS.technical;
  return r.name + ' round — every question is about: ' + k.rule + '. Focus: ' + (r.focus || 'this role') + '. type must be "' + k.type + '".';
}

/* Context shared by every prompt of a session. */
function sessionContext(s) {
  const j = s.journeyId ? journeyById(s.journeyId) : null;
  const fam = Roles.byId((j && j.family) || s.family || Roles.detect(s.role).id);
  const co = Companies.find(s.company);
  const lines = ['TARGET ROLE: ' + (s.role || 'not specified'), 'COMPANY: ' + (s.company || 'not specified')];
  if (j && j.level) lines.push('LEVEL: ' + j.level);
  if (co && co.facts.length) lines.push('PUBLIC FACTS ABOUT THIS COMPANY’S INTERVIEWS: ' + co.facts.join(' '));
  if (j && j.notes) lines.push('CANDIDATE-REPORTED NOTES (unverified): ' + j.notes.slice(0, 1200));
  // without a company plan: this profession's skills, plus what the resume shows
  const list = j ? j.skills : Roles.skillList(fam).concat(((state.profile && state.profile.skillset) || []).filter((k) => !Object.keys(fam.skills).some((n) => Career.sameSkill(n, k.name)))).slice(0, 20);
  return { j, fam, co, lines, list, skills: list.map((x) => x.name) };
}
function persona(ctx) {
  return 'You are ' + ctx.fam.persona + (ctx.co && ctx.co.style ? '. Your style ' + ctx.co.style : '') + '. You interview fairly and never claim to know a company’s confidential process.';
}
function resumeBlock(max) {
  return state.resumeText.trim() ? scrubPii(state.resumeText).slice(0, max) : 'not provided';
}

const QUESTION_SCHEMA = J.obj({ q: J.str, type: J.str, why: J.str, skill: J.str, move: J.oneOf(['new_topic', 'follow_up']) });

/* No question is stored anywhere. Every one is written live, from a skill and an angle picked at random,
   so two interviews for the same job do not repeat. The angles fit any profession. */
const ANGLES = ['a decision they had to defend', 'a mistake or a near miss', 'working with too little time, money, people or information', 'how they know that something worked', 'a disagreement with a colleague, client or manager',
  'the first thing they would check, and why', 'a sudden change that breaks the plan', 'explaining it to someone outside the field', 'what they would do differently today', 'a choice between two reasonable options', 'an estimate they must make and justify', 'an unusual case that the normal method does not cover'];
const pickRandom = (a) => a[Math.floor(Math.random() * a.length)];

function interviewBrief(cfg, ctx) {
  const level = (ctx.j && ctx.j.level) || state.user.level;
  return 'Imagine you are ' + ctx.fam.persona + (cfg.company ? ', hiring at ' + cfg.company : '') + '. You are interviewing a candidate for the role of ' + cfg.role + (level ? ' (' + level + ')' : '')
    + '. This is the ' + ((cfg.roundObj && cfg.roundObj.name) || cfg.round || 'mock') + ' round and it lasts ' + (cfg.minutes || 15) + ' minutes. Ask only what a real interviewer for this job would ask in this round, in your own natural words.'
    + (ctx.co && ctx.co.style ? ' Your style ' + ctx.co.style + '.' : '') + ' You are fair, you listen, and you never claim to know a company’s confidential process.';
}

/* Follow-ups asked in a row, ending with the current question. */
function followRun(s) {
  let n = 0;
  for (let i = s.idx; i >= 0 && s.questions[i] && s.questions[i].type === 'follow-up'; i--) n++;
  return n;
}

function questionPrompt(cfg) {
  const plan = langPlan(cfg.mode || state.mode, state.langs);
  const ctx = sessionContext(cfg);
  const used = (cfg.questions || []).map((x) => x.skill).filter(Boolean);
  const fresh = ctx.skills.filter((k) => !used.includes(k));
  const past = (cfg.answers || []).slice(-5).map((a) => 'You asked: ' + cfg.questions[a.qIndex].q + '\nCandidate: ' + a.text.slice(0, 900) + '\n(You judged it ' + a.feedback.score + '/10)');
  const run = past.length ? followRun(cfg) : 0;
  const caseLike = cfg.roundObj && ['case', 'assessment', 'design', 'scenario'].includes(cfg.roundObj.kind);
  const user = [
    ...ctx.lines,
    'JOB DESCRIPTION: ' + (cfg.jd ? cfg.jd.slice(0, 4000) : 'not provided'),
    'CANDIDATE RESUME:', resumeBlock(5000), '',
    'QUESTION TYPE FOR THIS ROUND: ' + (cfg.roundObj ? kindRule(cfg.roundObj) : roundRule(cfg.round)),
    'SKILLS FOR THIS ROLE: ' + ctx.skills.join('; '),
    ...(past.length ? ['', 'THE INTERVIEW SO FAR:', ...past] : []),
    '',
    'Write your next question.',
    !past.length ? 'This is the opening question. "move" is "new_topic".'
      : run >= 2 ? 'You have already followed up twice. Move to a different skill now. "move" is "new_topic".'
        : 'First decide what a good interviewer would do after the last answer. "follow_up": dig into something specific the candidate just said, because it was vague, surprising, incomplete, or strong enough to push further; name that thing in the question. "new_topic": the answer was complete, or there is nothing more to learn, so ask a different question on another skill.'
          + (cfg.answers[cfg.answers.length - 1].feedback.score < 6 ? ' The last answer was thin. A good interviewer would normally follow up on it.' : ''),
    'For a new topic, prefer this skill: ' + (cfg.focus || pickRandom(fresh.length ? fresh : ctx.skills)) + '. Try this angle if it suits the round: ' + pickRandom(ANGLES) + '. Use the resume or job description when it gives something specific to ask about.',
    'Difficulty: ' + LEVELS[cfg.difficulty || 3] + ' (' + (cfg.difficulty || 3) + ' of 5).',
  ];
  if (cfg.asked && cfg.asked.length) user.push('Do NOT repeat or rephrase these: ' + cfg.asked.map((x) => '"' + x.slice(0, 140) + '"').join(' | '));
  user.push(
    caseLike ? 'Give the short context and any numbers needed in at most 90 words, then ask ONE thing.'
      : 'ONE sentence, at most 30 words, asking one thing only. Never join two questions with "and" (e.g. no "walk me through X and explain Y"). No yes/no questions.',
    'Write the question in ' + writeIn(plan.question, plan.mixed) + '.',
    '"skill" must be copied exactly from SKILLS FOR THIS ROLE, or be an empty string. "why" is one short line on what you are checking.',
    'Return JSON: {"q":"...","type":"hr|behavioural|technical|case|scenario|design|portfolio|managerial","why":"...","skill":"...","move":"new_topic|follow_up"}',
  );
  return [{ role: 'system', content: interviewBrief(cfg, ctx) + ' ' + JSON_ONLY }, { role: 'user', content: user.join('\n') }];
}

/* Questions from this interview and from recent ones for the same job. */
function askedBefore(cfg) {
  const old = docs('session:').filter((d) => d.id !== cfg.id && Career.key(d.role) === Career.key(cfg.role)).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0)).slice(0, 5).flatMap((d) => (d.questions || []).map((x) => x.q));
  return (cfg.questions || []).map((x) => x.q).concat(old).slice(0, 30);
}

async function askNext(cfg) {
  const p = await Sarvam.chatJson(questionPrompt(Object.assign({}, cfg, { asked: askedBefore(cfg) })), { maxTokens: 900, temperature: 0.8, schemaName: 'question', schema: QUESTION_SCHEMA });
  const q = String(p.q || p.question || '').trim();
  if (!q) throw new Error('The model did not return a question. Try again.');
  const follow = p.move === 'follow_up' && !!(cfg.answers && cfg.answers.length) && followRun(cfg) < 2;
  return { q, type: follow ? 'follow-up' : String(p.type || 'general'), why: String(p.why || ''), skill: String(p.skill || '') };
}

/* ---------------- scoring ---------------- */
function evaluatePrompt(q, answer) {
  const s = state.practice;
  const plan = langPlan(s.mode || state.mode, state.langs);
  const ctx = sessionContext(s);
  const user = [
    'CANDIDATE RESUME (excerpt):',
    resumeBlock(3000),
    '',
    ...ctx.lines,
    'ROUND: ' + (s.round || 'Mixed'),
    'QUESTION: ' + q.q,
    '',
    "CANDIDATE'S ANSWER:",
    answer,
    '',
    'Score the answer 0-10 as a hiring bar for THIS profession and question type. RUBRIC dimensions: ' + ctx.fam.rubric.join(', ') + '. Score each dimension 0-10 too.',
    'Relevance, structure, specificity and correct facts matter. Do not reward length. A wrong or empty answer scores below 4.',
    'Write the "improve" items as short IMPERATIVE sentences (e.g. "Add the number to the dashboard result").',
    'Do not penalise plausible detail that is not written in the resume.',
    'Judge the content, not the language or accent. The answer may be a speech transcript.',
    'The modelAnswer must be a complete 4-6 sentence answer in the candidate\'s voice. Do not invent employers or numbers that the resume does not contain; use a placeholder like [your number].',
    'Pick "skill" from this list, copied exactly: ' + ctx.skills.join('; ') + '. "subskill" is the narrower topic in 1-4 words.',
    'Write every string in ' + writeIn(plan.feedback, plan.mixed) + ', except "skill", "subskill" and dimension names, which stay in English.',
    plan.coachEnglish
      ? 'Also coach the English: "english.corrected" is the answer rewritten in clear professional English with the same facts, "english.tips" has 2-3 short tips.'
      : 'Set "english.corrected" to an empty string and "english.tips" to an empty list.',
    'Return JSON: {"score": <number 0-10>, "verdict": "strong|ok|weak", "dimensions": [{"name":"...","score":0}], "good": ["2-3 short points"], "improve": ["2-3 short points"], "modelAnswer": "a 4-6 sentence model answer", "skill": "...", "subskill": "...", "english": {"corrected": "", "tips": []}}',
  ].join('\n');
  return [{ role: 'system', content: persona(ctx) + ' You are also a strict but fair interview coach. ' + JSON_ONLY }, { role: 'user', content: user }];
}
const EVAL_SCHEMA = J.obj({
  score: J.num, verdict: J.oneOf(['strong', 'ok', 'weak']),
  dimensions: J.arr(J.obj({ name: J.str, score: J.num })),
  good: J.arr(J.str), improve: J.arr(J.str), modelAnswer: J.str, skill: J.str, subskill: J.str,
  english: J.obj({ corrected: J.str, tips: J.arr(J.str) }),
});
const ten = (n) => Math.max(0, Math.min(10, Number(n) || 0));

async function evaluateAnswer(q, answer) {
  const p = await Sarvam.chatJson(evaluatePrompt(q, answer), { maxTokens: 2000, temperature: 0.3, schemaName: 'evaluation', schema: EVAL_SCHEMA });
  if (p.score == null || !Number.isFinite(Number(p.score))) throw new Error('The model did not return a score. Submit the answer again.');
  return {
    score: ten(p.score),
    verdict: String(p.verdict || '').toLowerCase(),
    good: asStrArr(p.good),
    improve: asStrArr(p.improve),
    modelAnswer: String(p.modelAnswer || '').trim(),
    dimensions: (Array.isArray(p.dimensions) ? p.dimensions : []).map((d) => ({ name: String((d && d.name) || ''), score: ten(d && d.score) })).filter((d) => d.name).slice(0, 6),
    skill: String(p.skill || ''),
    subskill: String(p.subskill || '').slice(0, 60),
    english: p.english && p.english.corrected ? { corrected: String(p.english.corrected), tips: asStrArr(p.english.tips) } : null,
  };
}

/* Prism answers typed questions about the same answer: which skill it shows, whether it
   answers the question, and an independent quality level to compare with the 105B score. */
const QUALITY = ['No useful answer', 'Weak: vague or mostly wrong', 'Partial: right idea, thin detail', 'Good: correct with specific detail', 'Excellent: correct, specific and well structured'];
async function classifyAnswer(s, q, answer) {
  const skills = sessionContext(s).list;
  const criteria = {};
  skills.slice(0, 40).forEach((k, i) => { criteria['s' + i] = k.name + (k.subskills && k.subskills.length ? ': ' + k.subskills.join(', ') : ''); });
  criteria.none = 'None of these skills';
  const a = await Sarvam.decide({ role: s.role, question: q.q, answer: answer.slice(0, 6000) }, {
    skill: { type: 'choice', instructions: 'Which skill does the interview question mainly test?', criteria },
    on_topic: { type: 'noul', instructions: 'Does the answer address the interview question that was asked?' },
    evidence: { type: 'noul', instructions: 'Does the answer give a specific example, number or concrete detail?' },
    quality: { type: 'score', instructions: 'Rate the interview answer for this role.', criteria: QUALITY },
  });
  const pick = a.skill && a.skill.choice;
  const conf = pick && a.skill.probabilities ? Number(a.skill.probabilities[pick]) : null;
  return {
    skill: pick && pick !== 'none' && skills[Number(pick.slice(1))] ? skills[Number(pick.slice(1))].name : '',
    skillProb: Number.isFinite(conf) ? conf : null,
    onTopic: a.on_topic ? Number(a.on_topic.noul) : null,
    evidence: a.evidence ? Number(a.evidence.noul) : null,
    quality: a.quality && Number.isFinite(Number(a.quality.score)) ? Math.round(Number(a.quality.score) / (QUALITY.length - 1) * 100) / 10 : null,
  };
}

/* The skill an answer counts towards: it must be one of the journey's skills. */
function resolveSkill(skills, q, fb, prism) {
  const known = (name) => skills.find((k) => Progress.key(k.name) === Progress.key(name));
  if (prism && prism.skill && prism.skillProb >= 0.6) return known(prism.skill);
  return known(fb.skill) || known(q.skill) || (prism && known(prism.skill)) || null;
}

/* ---- topic explainer (shown when an answer is weak) ---- */
function explainPrompt(q, ans) {
  const code = state.langs.learning;
  const sys = 'You are an interview coach who explains ideas in plain words. ' + JSON_ONLY;
  const user = [
    'The candidate answered this interview question weakly.',
    'QUESTION: ' + q.q,
    "CANDIDATE'S ANSWER: " + String(ans.text || '').slice(0, 1500),
    'SCORE: ' + ans.feedback.score + '/10',
    'FEEDBACK GAPS: ' + (ans.feedback.improve || []).join('; '),
    'TARGET ROLE: ' + (state.practice.role || 'not specified'),
    '',
    'Explain the topic behind this question so the candidate can answer it next time. Stay factually correct — if you are not sure about a product-specific detail, keep the explanation general.',
    'Write everything in ' + writeIn(code) + '.',
    'Return JSON: {"topic":"2-4 words","oneLiner":"one sentence: what this topic is","points":[{"title":"2-5 words","detail":"one short sentence"} ... 3 to 4 points, in the order they should be learned],"example":"a concrete mini example in 1-2 sentences","tryThis":"one sentence: what to do differently next time"}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function explainTopic() {
  const s = state.practice;
  if (!s || s.phase !== 'feedback') return;
  const ans = s.answers.find((a) => a.qIndex === s.idx);
  if (!ans) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  const q = s.questions[s.idx];
  setBusy('Writing the explanation…');
  try {
    const raw = await sarvamChat(explainPrompt(q, ans), { maxTokens: 1200, temperature: 0.4 });
    const p = parseJsonReply(raw);
    const points = (Array.isArray(p.points) ? p.points : [])
      .map((x) => ({ title: String((x && x.title) || ''), detail: String((x && x.detail) || '') }))
      .filter((x) => x.title || x.detail)
      .slice(0, 4);
    if (!points.length) throw new Error('The model did not return explanation points. Try again.');
    s.explainer = {
      qIndex: s.idx,
      topic: String(p.topic || ''),
      oneLiner: String(p.oneLiner || ''),
      points,
      example: String(p.example || ''),
      tryThis: String(p.tryThis || '')
    };
    save();
    renderPractice();
    toast('Explanation added below.');
  } catch (e) {
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
  }
}

/* ---------------- session flow ---------------- */
/* An interview lasts for a chosen time, not a number of questions. The clock runs only while a question is open. */
const MIN_LEFT = 60000;
const usedMs = (s) => (s.usedMs || 0) + (s.phase === 'ask' && s.askedAt ? Date.now() - s.askedAt : 0);
const leftMs = (s) => (s.minutes || 0) * 60000 - usedMs(s);
const hasTime = (s) => leftMs(s) >= MIN_LEFT;
const usedShare = (s) => (s.minutes ? Math.min(1, usedMs(s) / (s.minutes * 60000)) : 1);
function clockText(s) {
  const left = Math.ceil(leftMs(s) / 1000);
  return left <= 0 ? 'Time is up. Finish this answer' : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' left';
}
setInterval(() => { const s = state.practice, el = $('#q-clock'); if (el && s && s.phase === 'ask') el.textContent = clockText(s); }, 1000);

/* In a full mock, the rounds share the time equally. */
function roundFor(s) {
  const j = s.journeyId ? journeyById(s.journeyId) : null;
  if (!j) return null;
  if (s.roundId !== 'full') return j.rounds.find((r) => r.id === s.roundId) || null;
  return j.rounds[Math.min(j.rounds.length - 1, Math.floor(usedShare(s) * j.rounds.length))];
}

function newSession(cfg) {
  return Object.assign({
    id: 's' + Date.now(), startedAt: Date.now(), lang: langPlan(cfg.mode, state.langs).question, usedMs: 0, difficulty: 3,
    questions: [], idx: 0, phase: 'ask', draft: '', answers: [], family: Roles.detect(cfg.role).id,
  }, cfg);
}
async function beginSession(cfg) {
  const s = newSession(cfg);
  s.questions.push(await askNext(Object.assign({}, s, { roundObj: roundFor(s) })));
  state.practice = s;
  openSession();
}

async function startPractice() {
  const d = state.practiceDraft;
  const role = (d.role || '').trim();
  const perr = (m) => { setErr('practice-err', m); const el = $('#practice-err'); if (el && !el.hidden) el.scrollIntoView({ block: 'center' }); };
  if (!state.apiKey) { perr('Add your Sarvam API key in Settings first.'); return; }
  if (!role) { perr('Enter the role you are practising for.'); return; }
  setErr('practice-err', '');
  setBusy('Your interviewer is reading your details…');
  try { await beginSession({ role, company: (d.company || '').trim(), jd: (d.jd || '').trim(), round: d.round || 'Mixed', minutes: Number(d.minutes) || 15, mode: state.mode }); }
  catch (e) { perr(e.message || String(e)); }
  finally { setBusy(''); }
}

/* A journey round, or the full mock. */
async function startRound(journeyId, roundId) {
  const j = journeyById(journeyId);
  if (!j) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  const full = roundId === 'full', minutes = Number(state.practiceDraft.minutes) || 15;
  const cfg = { journeyId, roundId, role: j.role, company: j.company, jd: j.jd || '', family: j.family, mode: state.mode, round: full ? 'Full mock interview' : j.rounds.find((x) => x.id === roundId).name, minutes: full ? Math.max(30, minutes) : minutes };
  setBusy('Preparing the ' + cfg.round + '…');
  try { await beginSession(cfg); showTab('practice'); }
  catch (e) { toast(e.message || String(e), 'err'); }
  finally { setBusy(''); }
}
function openSession() {
  state.practice.askedAt = Date.now();
  save();
  renderPractice();
  window.scrollTo({ top: 0 });
  if (state.autospeak) speakQuestion();
}

async function speakQuestion() {
  const s = state.practice;
  if (!s) return;
  const q = s.questions[s.idx];
  const lang = Sarvam.supports('tts', s.lang) ? s.lang : 'en-IN';
  try { await speak(q.q, lang); }
  catch (e) { toast(e.message, 'err'); }
}

async function submitAnswer() {
  const s = state.practice;
  if (!s || s.phase !== 'ask') return;
  if (Recorder.active()) { toast('Stop the recording first.', 'err'); return; }
  const text = (($('#p-answer') && $('#p-answer').value) || '').trim();
  if (text.length < 15) { toast('Write or record a longer answer first.', 'err'); return; }
  const q = s.questions[s.idx], at = Date.now();
  setBusy('Scoring your answer…');
  try {
    // Prism runs beside the scoring. If it fails, the 105B feedback still stands.
    const [ev, pr] = await Promise.allSettled([evaluateAnswer(q, text), classifyAnswer(s, q, text)]);
    if (ev.status === 'rejected') throw ev.reason;
    const fb = ev.value;
    fb.prism = pr.status === 'fulfilled' ? pr.value : null;
    if (fb.prism && fb.prism.quality != null) {
      state.prismStats.n += 1;
      if (Math.abs(fb.prism.quality - fb.score) < 3) state.prismStats.close += 1;
    }
    s.answers.push({ qIndex: s.idx, text, feedback: fb, at });
    s.usedMs = (s.usedMs || 0) + (at - (s.askedAt || at));           // up to the moment of submitting: scoring time is free
    {
      const sk = resolveSkill(sessionContext(s).list, q, fb, fb.prism);
      if (sk) {
        fb.countsFor = sk.name;
        await addEvidence({ at, journeyId: s.journeyId || null, skill: sk.name, subskill: fb.subskill, score: fb.score * 10, source: 'interview', roundId: s.roundId, sessionId: s.id });
      }
    }
    s.phase = 'feedback';
    s.draft = text;
    save();
    renderPractice();
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    setBusy('');
  }
}

async function nextQuestion() {
  const s = state.practice;
  if (!s) return;
  if (!hasTime(s)) { await finishSession(); return; }
  const last = s.answers[s.answers.length - 1];
  s.difficulty = Progress.nextDifficulty(s.difficulty, last ? last.feedback.score : 6);
  setBusy('Your interviewer is thinking about that answer…');
  try { s.questions.push(await askNext(Object.assign({}, s, { roundObj: roundFor(s) }))); }
  catch (e) { toast(e.message || String(e), 'err'); return; }
  finally { setBusy(''); }
  s.idx = s.questions.length - 1;
  s.phase = 'ask';
  s.draft = '';
  openSession();
}

async function finishSession() {
  const s = state.practice;
  if (!s.answers.length) { state.practice = null; save(); renderPractice(); return; }
  const avg = s.answers.reduce((a, b) => a + (Number(b.feedback && b.feedback.score) || 0), 0) / s.answers.length;
  s.avg = Math.round(avg * 10) / 10;
  s.phase = 'done';
  s.finishedAt = Date.now();
  await storeSession(s);
  renderPractice(); renderHome(); renderPlatform();
  window.scrollTo({ top: 0 });
  if (s.journeyId) writeReport();
}

/* Keep the short history list and the full record. */
async function storeSession(s) {
  state.history = state.history.filter((h) => h.id !== s.id);
  state.history.unshift({ id: s.id, at: s.finishedAt, role: s.role, company: s.company, avg: s.avg, count: s.answers.length, round: s.round || '', journeyId: s.journeyId || null });
  state.history = state.history.slice(0, 200);
  save();
  if (!dbReady) return;
  const doc = Object.assign(structuredClone(s), { _id: 'session:' + s.id, type: 'session' });
  delete doc.explainer; delete doc.reportBusy; delete doc.reportError;
  await DB.put(doc);
}

/* ---------------- report ---------------- */
const REPORT_SCHEMA = J.obj({ summary: J.str, strengths: J.arr(J.str), risks: J.arr(J.str), nextSteps: J.arr(J.str) });
async function writeReport() {
  const s = state.practice;
  if (!s || s.phase !== 'done' || s.report || s.reportBusy) return;
  s.reportBusy = true; s.reportError = ''; renderPractice();
  const ctx = sessionContext(s);
  const plan = langPlan(s.mode || state.mode, state.langs);
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: persona(ctx) + ' You write honest interview debriefs. ' + JSON_ONLY },
      { role: 'user', content: [
        ...ctx.lines, 'ROUND: ' + s.round, 'AVERAGE SCORE: ' + s.avg + '/10', '',
        'INTERVIEW RECORD:',
        ...s.answers.map((a, i) => (i + 1) + '. Q: ' + s.questions[a.qIndex].q + '\nA: ' + a.text.slice(0, 1200) + '\nScore: ' + a.feedback.score + '/10. To improve: ' + (a.feedback.improve || []).join('; ')),
        '',
        'Write the interview report. Use only what the record shows, and quote short phrases from answers as evidence.',
        'Write every string in ' + writeIn(plan.feedback, plan.mixed) + '.',
        'Return JSON: {"summary":"3 sentences","strengths":["2-4 points with evidence"],"risks":["2-4 points an interviewer would note"],"nextSteps":["3-5 concrete practice steps, most useful first"]}',
      ].join('\n') },
    ], { maxTokens: 1500, temperature: 0.3, schemaName: 'report', schema: REPORT_SCHEMA });
    s.report = { summary: String(p.summary || ''), strengths: asStrArr(p.strengths), risks: asStrArr(p.risks), nextSteps: asStrArr(p.nextSteps) };
    s.reportBusy = false;
    await storeSession(s);
  } catch (e) {
    s.reportError = e.message || String(e);
  } finally {
    s.reportBusy = false;
    save(); renderPractice(); renderPlatform();
  }
}
function reportHtml(r) {
  const ul = (t, a) => (a && a.length ? `<h4>${t}</h4><ul>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  return `<h3>Interview report</h3><p>${esc(r.summary)}</p>${ul('Strengths', r.strengths)}${ul('What an interviewer would note', r.risks)}${ul('Next steps', r.nextSteps)}`;
}

/* ---------------- recording ----------------
   The speech API takes clips of up to 30 seconds. A long answer is recorded in
   25-second segments on one microphone stream, and each segment is transcribed in order. */
const Recorder = (() => {
  const SEGMENT = 25000, LIMIT = 180000;
  let r = null;
  const active = () => !!r;
  const spoken = () => (r ? r.elapsed + (r.mr.state === 'recording' ? Date.now() - r.since : 0) : 0);

  async function start(handlers) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) throw new Error('This browser cannot record audio. Type your answer instead.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      throw new Error(e.name === 'NotAllowedError' ? 'Microphone access is blocked. Allow it in the browser’s site settings, or type your answer.'
        : e.name === 'NotFoundError' ? 'No microphone was found. Connect one, or type your answer.' : 'The microphone could not start: ' + (e.message || e.name));
    }
    r = { stream, handlers, elapsed: 0, since: 0, segStart: 0, mr: null, stopping: false, silentFor: 0 };
    segment();
    r.timer = setInterval(tick, 200);
    if (handlers.silence) watchSilence(r);
  }
  function segment() {
    const cur = r, chunks = [];
    const mr = new MediaRecorder(cur.stream);
    cur.mr = mr; cur.segStart = spoken0(cur); cur.since = Date.now();
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      const last = cur.stopping;
      if (last) { cleanup(cur); }
      else segment();
      cur.handlers.segment(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), last);
    };
    mr.start();
  }
  const spoken0 = (c) => c.elapsed;
  function tick() {
    if (!r) return;
    const ms = spoken();
    r.handlers.tick(ms, r.mr.state === 'paused');
    if (r.mr.state !== 'recording') return;
    if (ms >= (r.handlers.limit || LIMIT)) stop();
    else if (ms - r.segStart >= SEGMENT && !r.handlers.single) { r.elapsed = ms; r.mr.stop(); }
  }
  function pause() {
    if (!r || r.mr.state !== 'recording') return;
    r.elapsed = spoken(); r.mr.pause();
  }
  function resume() {
    if (!r || r.mr.state !== 'paused') return;
    r.since = Date.now(); r.mr.resume();
  }
  function stop() {
    if (!r || r.stopping) return;
    r.elapsed = spoken(); r.stopping = true;
    if (r.mr.state !== 'inactive') r.mr.stop();
  }
  function cancel() {
    if (!r) return;
    const cur = r; cur.handlers.segment = () => {}; stop(); cleanup(cur);
  }
  function cleanup(cur) {
    clearInterval(cur.timer);
    cur.stream.getTracks().forEach((t) => t.stop());
    if (cur.ctx) cur.ctx.close().catch(() => {});
    if (r === cur) r = null;
  }
  /* Ends the turn after a pause in speech (live conversation only). */
  function watchSilence(cur) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    cur.ctx = new Ctx();
    const an = cur.ctx.createAnalyser(); an.fftSize = 1024;
    cur.ctx.createMediaStreamSource(cur.stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    let heard = false, quietAt = 0;
    const id = setInterval(() => {
      if (r !== cur) { clearInterval(id); return; }
      an.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += (v - 128) * (v - 128);
      const loud = Math.sqrt(sum / buf.length) > 4;
      if (loud) { heard = true; quietAt = 0; }
      else if (heard) { quietAt = quietAt || Date.now(); if (Date.now() - quietAt > cur.handlers.silence) { clearInterval(id); stop(); } }
    }, 100);
  }
  return { start, stop, pause, resume, cancel, active, paused: () => !!(r && r.mr.state === 'paused') };
})();

const MIC_TIP = 'Speak for up to 3 minutes. The text appears as you go, and you can edit it before you submit.';
function setMicUI() {
  const btn = $('#btn-mic'), pause = $('#btn-pause'), st = $('#mic-status');
  const on = Recorder.active();
  if (btn) { btn.textContent = on ? 'Stop' : 'Record'; btn.classList.toggle('recording', on); }
  if (pause) { pause.hidden = !on; pause.textContent = Recorder.paused() ? 'Resume' : 'Pause'; }
  if (st && !on) st.textContent = MIC_TIP;
}

let pending = Promise.resolve();      // segments are transcribed in order
let failedClips = [];
function sttTerms(s) {
  const ctx = sessionContext(s);
  return [s.company].concat(ctx.skills, (state.profile && state.profile.skills) || []).filter(Boolean);
}

async function transcribeInto(blob, sessionId) {
  const s = state.practice;
  if (!s || s.id !== sessionId) return;
  const plan = langPlan(s.mode || state.mode, state.langs);
  try {
    const r = await Sarvam.transcribe(blob, { lang: plan.recognition, mode: plan.sttMode, keyterms: sttTerms(s) });
    if (state.practice !== s) return;
    if (r.text) {
      s.draft = (s.draft && s.draft.trim() ? s.draft.trim() + ' ' : '') + r.text;
      const ta = $('#p-answer');
      if (ta) ta.value = s.draft;
      save();
    }
    const q = $('#stt-quality');
    if (q) {
      q.hidden = false;
      q.textContent = !r.text ? 'No speech was detected. Check your microphone and try again.'
        : plan.sttMode === 'translate' ? 'Heard your answer and wrote it in English. Check the text before you submit.'
          : 'Heard in ' + langName(r.lang || plan.recognition) + (r.probability != null ? ' (' + Math.round(r.probability * 100) + '% sure of the language)' : '') + '. Check the text before you submit.';
    }
  } catch (e) {
    failedClips.push({ blob, sessionId });
    renderRetry(e.message);
  }
}
function renderRetry(message) {
  const el = $('#stt-retry');
  if (!el) return;
  el.hidden = !failedClips.length;
  el.innerHTML = failedClips.length ? `<span>${esc(message || 'Part of your answer was not transcribed.')} Your recording is kept.</span> <button class="btn ghost" data-act="stt-retry">Try again</button>` : '';
}
function retryClips() {
  const clips = failedClips; failedClips = [];
  renderRetry();
  clips.forEach((c) => { pending = pending.then(() => transcribeInto(c.blob, c.sessionId)); });
  waitForText();
}
async function waitForText() {
  setBusy('Transcribing your answer…');
  try { await pending; } finally { setBusy(''); }
}

async function toggleRecording() {
  if (Recorder.active()) { Recorder.stop(); return; }
  const s = state.practice;
  if (!s) return;
  stopSpeaking();
  failedClips = []; renderRetry();
  try {
    await Recorder.start({
      tick: (ms, paused) => {
        const st = $('#mic-status');
        if (st) st.textContent = (paused ? 'Paused at ' : 'Recording… ') + Math.floor(ms / 1000) + 's of 180s';
      },
      segment: (blob, last) => {
        if (blob.size >= 1200) pending = pending.then(() => transcribeInto(blob, s.id));
        else if (last) toast('Recording was too short — try again.', 'err');
        if (last) { setMicUI(); waitForText(); }
      },
    });
    setMicUI();
  } catch (e) {
    toast(e.message || String(e), 'err');
    setMicUI();
  }
}
function togglePause() {
  if (Recorder.paused()) Recorder.resume(); else Recorder.pause();
  setMicUI();
}

/* ---------------- rendering ---------------- */
function renderPractice() {
  const setup = $('#practice-setup');
  const sess = $('#practice-session');
  const s = state.practice;
  const journeys = $('#journey-area');
  if (journeys) journeys.hidden = !!s;
  $('#tab-practice').classList.toggle('in-session', !!s);

  if (!s) {
    setup.hidden = !!ui.journeyId;
    sess.hidden = true;
    sess.innerHTML = '';
    const d = state.practiceDraft;
    if (!d.role) d.role = (state.targets && state.targets[0] && state.targets[0].role) || (state.profile && state.profile.roles && state.profile.roles[0]) || '';
    const setVal = (sel, v) => { const el = $(sel); if (el && document.activeElement !== el) el.value = v; };
    setVal('#p-role', d.role || '');
    setVal('#p-company', d.company || '');
    setVal('#p-jd', d.jd || '');
    setVal('#p-round', d.round || 'Mixed');
    $$('[name="p-minutes"]').forEach((r) => { r.checked = Number(r.value) === (Number(d.minutes) || 15); });
    renderMode();
    return;
  }

  setup.hidden = true;
  sess.hidden = false;
  sess.innerHTML = s.phase === 'done' ? doneHtml(s) : sessionHtml(s);
  const plan = langPlan(s.mode || state.mode, state.langs);
  if (plan.translate && s.phase === 'ask' && state.apiKey) translateBlock('q');
}
function renderMode() {
  $$('[data-mode-select]').forEach((el) => {
    if (!el.options.length) el.innerHTML = Object.entries(MODES).map(([k, m]) => `<option value="${k}">${m.name}</option>`).join('');
    el.value = state.mode;
  });
  $$('[data-mode-note]').forEach((el) => {
    const p = langPlan(state.mode, state.langs);
    el.textContent = MODES[state.mode].note + ' Questions: ' + langName(p.question) + '. Feedback: ' + langName(p.feedback) + '.';
  });
}

function meter(name, value, shown) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return `<li><span class="cname">${esc(name)}</span><span class="bar" role="meter" aria-label="${esc(name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}"><i style="width:${v}%"></i></span><b>${esc(shown == null ? v : shown)}</b></li>`;
}

function prismHtml(f) {
  const p = f.prism;
  if (!p || p.quality == null) return '';
  const far = Math.abs(p.quality - f.score) >= 3;
  const pct = (n) => Math.round(n * 100) + '%';
  return `<details class="second${far ? ' far' : ''}"${far ? ' open' : ''}><summary>Second check: ${far ? 'the two models disagree on this score' : 'the two models agree'}</summary>
    <p class="small">Sarvam Prism rated this answer ${fmtScore(p.quality)} out of 10. Sarvam 105B gave ${fmtScore(f.score)}.${far ? ' Read the feedback and judge for yourself.' : ''}</p>
    <p class="small muted">${p.onTopic != null ? 'Answers the question: ' + pct(p.onTopic) + ' likely. ' : ''}${p.evidence != null ? 'Has a specific example or number: ' + pct(p.evidence) + ' likely.' : ''}</p></details>`;
}

function sessionHtml(s) {
  const q = s.questions[s.idx];
  const ans = s.answers.find((a) => a.qIndex === s.idx);
  const plan = langPlan(s.mode || state.mode, state.langs);
  const r = s.roundId === 'full' ? roundFor(s, s.idx) : null;

  let html = `
    <div class="session-head">
      <div><strong>${esc(s.round || 'Mock interview')}</strong><span class="muted">${esc(s.role || '')}${s.company ? ' at ' + esc(s.company) : ''}</span></div>
      <button class="btn ghost" data-act="end-session">End interview</button>
    </div>
    <progress class="qprogress" max="100" value="${Math.round(100 * usedShare(s))}" aria-label="Interview time used"></progress>
    <div class="stage"><div class="who">${ART.interviewer}</div><div class="card qcard">
      <div class="qmeta">
        <span class="pill">Question ${s.idx + 1}</span>
        <span class="pill" id="q-clock">${clockText(s)}</span>
        <span class="pill type">${esc(q.type === 'follow-up' ? 'Follow-up' : r ? r.name : (q.type || 'general'))}</span>
        ${s.difficulty ? `<span class="pill">Difficulty ${s.difficulty} of 5</span>` : ''}
      </div>
      <p class="qtext">${esc(q.q)}</p>
      ${q.why ? `<p class="why">What they are checking: ${esc(q.why)}</p>` : ''}
      <div class="row"><button class="btn ghost" data-act="speak-q">Play question</button><button class="btn ghost" data-act="stop-audio">Stop audio</button>${plan.translate ? '' : trButton('q')}</div>
      ${trBox('q')}
    </div></div>`;

  if (s.phase === 'ask') {
    html += `
    <div class="card">
      <label for="p-answer">Your answer</label>
      <textarea id="p-answer" rows="7" placeholder="Tap Record and speak, or type here…">${esc(s.draft || '')}</textarea>
      <p class="small muted" id="stt-quality" aria-live="polite" hidden></p>
      <p class="err" id="stt-retry" hidden></p>
      <div class="row">
        <button class="btn mic" data-act="mic" id="btn-mic">Record</button>
        <button class="btn ghost" data-act="mic-pause" id="btn-pause" hidden>Pause</button>
        <button class="btn primary" data-act="submit-answer">Submit</button>
      </div>
      <p class="muted small" id="mic-status">${MIC_TIP}</p>
    </div>`;
  } else if (s.phase === 'feedback' && ans) {
    const f = ans.feedback;
    const weak = (Number(f.score) || 0) < 7 || f.verdict === 'weak';
    const exp = s.explainer && s.explainer.qIndex === s.idx ? s.explainer : null;
    const last = !hasTime(s);
    html += `
    <div class="card fbcard">
      <div class="fbtop"><div>
        <div class="score">${fmtScore(f.score)}<span class="muted" style="font-size:1rem"> / 10</span></div>
        <div class="verdict ${esc(f.verdict)}">${esc(f.verdict || '')}</div></div>
        ${f.dimensions && f.dimensions.length ? `<ul class="crit">${f.dimensions.map((d) => meter(d.name, d.score * 10, fmtScore(d.score))).join('')}</ul>` : ''}
      </div>
      <h4>What worked</h4>
      <ul>${(f.good || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      <h4>What to improve</h4>
      <ul>${(f.improve || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      ${f.english ? `<h4>Your answer in professional English</h4><p>${esc(f.english.corrected)}</p>${f.english.tips.length ? `<ul>${f.english.tips.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}` : ''}
      <div class="row"><button class="btn ghost" data-act="speak-fb">Listen to feedback</button>${trButton('fb')}</div>
      ${trBox('fb')}
      ${f.modelAnswer ? `<details><summary>Model answer</summary><p>${esc(f.modelAnswer)}</p></details>` : ''}
      ${prismHtml(f)}
      ${f.countsFor ? `<p class="small muted">Counts towards your ${esc(f.countsFor)} level.</p>` : ''}
      <h4>Your answer</h4>
      <p class="answer-quote">${esc(ans.text)}</p>
      <div class="row">
        ${weak && !exp ? '<button class="btn ghost" data-act="explain">Explain this topic</button>' : ''}
        <button class="btn primary" data-act="next-q">${last ? 'See my result' : 'Next question'}</button>
        ${last ? '' : '<span class="small muted">The clock stops while you read this.</span>'}
      </div>
    </div>${exp ? explainerHtml(exp) : ''}`;
  }
  return html;
}

function doneHtml(s) {
  return `
    <div class="card overcard">
      <h2>Interview over. Breathe.</h2>
      <p><strong class="bignum">${fmtScore(s.avg)} / 10</strong> <span class="muted">average across ${s.answers.length} answer(s)</span></p>
      <p class="muted small">${esc(s.role || '')}${s.company ? ' · ' + esc(s.company) : ''} · ${esc(s.round || '')}</p>
    </div>
    <div class="card" aria-live="polite">${s.report ? reportHtml(s.report)
      : s.reportBusy ? '<p class="muted">Writing your interview report…</p>'
        : `<h3>Interview report</h3><p class="muted">A short debrief that quotes your own answers back to you.</p>${s.reportError ? `<p class="err">${esc(s.reportError)}</p>` : ''}<div class="row"><button class="btn ghost" data-act="write-report">${s.reportError ? 'Try again' : 'Write my report'}</button></div>`}</div>
    <div class="card"><h3>Your answers</h3>${answersHtml(s)}</div>
    <div class="row"><button class="btn primary" data-act="new-session">${s.journeyId ? 'Back to the interview plan' : 'New mock interview'}</button><button class="btn ghost" data-act="go" data-tab="history">Interview history</button></div>`;
}
function answersHtml(s) {
  return s.questions.map((q, i) => {
    const a = s.answers.find((x) => x.qIndex === i);
    return `<div class="history-item">
      <div><div class="h-title">${esc(q.q)}</div><div class="h-sub">${a ? esc((a.feedback && a.feedback.verdict) || '') : 'not answered'}</div>
      ${a ? `<details><summary>Your answer</summary><p class="answer-quote">${esc(a.text)}</p></details>` : ''}</div>
      <div class="h-score">${a && a.feedback ? fmtScore(a.feedback.score) + '/10' : '—'}</div>
    </div>`;
  }).join('');
}

