'use strict';

/* ============================================================
   Live interview: a spoken conversation instead of separate questions.
   Two engines, one screen and one report:
   - agent: your agent on Sarvam Voice Agents (real time, can be interrupted)
   - turns: Saaras listens, Sarvam 105B Conversations replies, Bulbul speaks
   ============================================================ */
const PROFILES = {
  technical: { name: 'Technical interviewer', brief: 'Test depth. Ask how things work, ask for trade-offs and edge cases, and go one level deeper on each answer.' },
  behavioural: { name: 'Behavioural interviewer', brief: 'Ask for real past examples. Follow up on the candidate’s own actions, the result and what they learned.' },
  product: { name: 'Product interviewer', brief: 'Ask about users, problems, priorities and metrics. Challenge solutions that skip the user problem.' },
  business: { name: 'Business case interviewer', brief: 'Give one short business case. Reveal numbers only when asked. Test structure, maths and the recommendation.' },
  managerial: { name: 'Hiring manager', brief: 'Test ownership, prioritisation, conflict handling and fit with a team.' },
};
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@sarvam/voice-agents-sdk@0.0.42/browser/+esm';

/* live = { engine, profile, journeyId, role, company, lang, turns: [{who, text}], status, error, startedAt } */
let live = null;
let agentClient = null;
const agentReady = () => !!(state.voiceAgent.org && state.voiceAgent.workspace && state.voiceAgent.app);

function livePrompt(l) {
  const ctx = sessionContext(l);
  return [
    persona(ctx), 'You are the ' + PROFILES[l.profile].name + '. ' + PROFILES[l.profile].brief,
    ...ctx.lines, 'SKILLS TO COVER: ' + ctx.skills.join('; '),
    'JOB DESCRIPTION: ' + (l.jd ? l.jd.slice(0, 2500) : 'not provided'),
    'CANDIDATE RESUME: ' + resumeBlock(3000),
    'This is a spoken interview. Speak in ' + writeIn(l.lang) + '. Say at most two short sentences per turn and ask one question per turn. No lists, no markdown, no stage directions.',
    'React briefly to the answer, then ask a follow-up or move to a new skill. Do not give scores or model answers during the interview.',
    'After about 8 candidate answers, thank the candidate and say that the interview is complete.',
  ].join('\n');
}

function openLive(journeyId) {
  const j = journeyId ? journeyById(journeyId) : null;
  const d = state.practiceDraft;
  const role = j ? j.role : (d.role || '').trim();
  if (!role) { setErr('practice-err', 'Enter the role you are practising for.'); return; }
  const lang = langPlan(state.mode, state.langs).question;
  live = {
    engine: agentReady() ? 'agent' : 'turns', profile: 'technical', journeyId: journeyId || null, role, company: j ? j.company : d.company || '', jd: j ? j.jd || '' : d.jd || '',
    lang: Sarvam.supports('tts', lang) ? lang : 'en-IN', turns: [], status: 'setup', error: '',
  };
  showTab('practice'); renderLive(); window.scrollTo({ top: 0 });
}
function closeLive() {
  Recorder.cancel(); stopSpeaking();
  if (agentClient) { agentClient.stop().catch(() => {}); agentClient = null; }
  live = null; renderLive(); renderPractice(); renderPlatform();
}
function setLive(status, error) {
  if (!live) return;
  live.status = status; live.error = error || '';
  renderLive();
}

async function startLive() {
  if (!state.apiKey) { setLive('setup', 'Add your Sarvam API key in Settings first.'); return; }
  live.startedAt = Date.now();
  live.turns = [];
  if (live.engine === 'agent') await startAgent(); else await liveReply();
}

/* ---------------- engine: turns ---------------- */
async function liveReply() {
  const l = live;
  setLive('thinking');
  try {
    // The chat API needs a user turn first, so the opening instruction takes that place.
    const history = [{ role: 'user', content: 'Start the interview: greet me in one sentence and ask your first question.' }]
      .concat(l.turns.map((t) => ({ role: t.who === 'you' ? 'user' : 'assistant', content: t.text })));
    const text = (await Sarvam.chat([{ role: 'system', content: livePrompt(l) }].concat(history), { model: Sarvam.MODELS.conversation, maxTokens: 300, temperature: 0.6 })).trim();
    if (live !== l) return;
    l.turns.push({ who: 'interviewer', text });
    setLive('speaking');
    try { await speak(text, l.lang); }
    catch (e) { if (live === l) l.error = 'The voice is not available: ' + e.message + ' Read the question instead.'; }
    if (live === l && l.status === 'speaking') await liveListen();
  } catch (e) {
    if (live === l) setLive('retry', e.message || String(e));
  }
}
async function liveListen() {
  const l = live;
  if (!l || Recorder.active()) return;
  stopSpeaking();                       // tapping the microphone interrupts the interviewer
  const keep = l.error;
  setLive('listening', keep);
  const parts = [];
  let queue = Promise.resolve(), failed = '';
  try {
    await Recorder.start({
      silence: 2200, limit: 120000,
      tick: (ms) => { const el = $('#live-clock'); if (el) el.textContent = Math.floor(ms / 1000) + 's'; },
      segment: (blob, last) => {
        if (blob.size >= 1200) {
          queue = queue.then(() => Sarvam.transcribe(blob, { lang: l.lang, mode: state.mode === 'codemix' ? 'codemix' : 'transcribe', keyterms: sttTerms(l) }))
            .then((r) => { if (r.text) parts.push(r.text); }).catch((e) => { failed = e.message; });
        }
        if (!last) return;
        if (live === l) setLive('thinking');
        queue.then(async () => {
          if (live !== l) return;
          if (failed) { setLive('ready', failed); return; }
          if (!parts.length) { setLive('ready', 'No speech was heard. Tap Speak, or type your answer.'); return; }
          l.turns.push({ who: 'you', text: parts.join(' ') });
          await liveReply();
        });
      },
    });
  } catch (e) { setLive('ready', e.message); }
}
async function liveType() {
  const text = (($('#live-text') && $('#live-text').value) || '').trim();
  if (!text || !live) return;
  Recorder.cancel(); stopSpeaking();
  live.turns.push({ who: 'you', text });
  await liveReply();
}

/* ---------------- engine: Sarvam Voice Agents ---------------- */
async function startAgent() {
  const l = live;
  setLive('connecting');
  try {
    const sdk = await import(SDK_URL);
    const a = state.voiceAgent;
    agentClient = new sdk.ConversationAgent({
      apiKey: state.apiKey,             // the visitor's own key, kept in their browser
      config: {
        org_id: a.org, workspace_id: a.workspace, app_id: a.app,
        user_identifier: 'interview-prep', user_identifier_type: 'custom',
        interaction_type: sdk.InteractionType.CALL, input_sample_rate: 16000, output_sample_rate: 16000,
        agent_variables: { role: l.role, company: l.company || 'not specified', interviewer_profile: PROFILES[l.profile].name, interviewer_brief: PROFILES[l.profile].brief, skills: sessionContext(l).skills.join(', '), language: langName(l.lang) },
      },
      audioInterface: new sdk.BrowserAudioInterface(),
      transcriptCallback: async (m) => {
        if (live !== l || !m.content) return;
        l.turns.push({ who: String(m.role).toLowerCase() === 'user' ? 'you' : 'interviewer', text: String(m.content) });
        renderLive();
      },
      stateCallback: (st) => { if (live === l && l.status !== 'reporting') setLive(String(st).toLowerCase() === 'speaking' ? 'speaking' : 'agent'); },
      endCallback: async () => { if (live === l && ['agent', 'speaking'].includes(l.status)) setLive('ready'); },
    });
    await agentClient.start();
    if (!(await agentClient.waitForConnect(15))) throw new Error('The agent did not connect.');
    if (live !== l) return;
    const log = state.sarvamLog; log.agents = Object.assign(log.agents || {}, { okAt: Date.now(), detail: 'Live session', error: '' });
    save();
    setLive('agent');
  } catch (e) {
    if (agentClient) { agentClient.stop().catch(() => {}); agentClient = null; }
    if (live !== l) return;
    l.engine = 'turns';
    setLive('setup', 'Your voice agent could not start (' + (e.message || e) + '). Check its IDs in Settings, or start again with the built-in voice interview.');
  }
}

/* ---------------- report ---------------- */
const LIVE_REPORT = J.obj({ score: J.num, summary: J.str, strengths: J.arr(J.str), risks: J.arr(J.str), nextSteps: J.arr(J.str), skills: J.arr(J.obj({ skill: J.str, score: J.num, reason: J.str })) });
async function endLive() {
  const l = live;
  if (!l) return;
  Recorder.cancel(); stopSpeaking();
  if (agentClient) { const c = agentClient; agentClient = null; await c.stop().catch(() => {}); }
  const mine = l.turns.filter((t) => t.who === 'you');
  if (!mine.length) { closeLive(); return; }
  setLive('reporting');
  const ctx = sessionContext(l);
  try {
    const p = await Sarvam.chatJson([
      { role: 'system', content: persona(ctx) + ' You write honest interview debriefs. ' + JSON_ONLY },
      { role: 'user', content: [...ctx.lines, 'INTERVIEWER: ' + PROFILES[l.profile].name, '', 'TRANSCRIPT:', ...l.turns.map((t) => (t.who === 'you' ? 'Candidate: ' : 'Interviewer: ') + t.text.slice(0, 1500)), '',
        'Write the interview report from this transcript only. Judge content, not accent or transcription errors. A short interview cannot earn a high score.',
        '"skills" lists only skills that the candidate’s answers really showed, copied exactly from: ' + ctx.skills.join('; ') + '. Scores are 0-10.',
        'Write every other string in ' + writeIn(langPlan(state.mode, state.langs).feedback) + '.',
        'Return JSON: {"score":0,"summary":"3 sentences","strengths":["..."],"risks":["..."],"nextSteps":["3-5 steps"],"skills":[{"skill":"...","score":0,"reason":"short"}]}'].join('\n') },
    ], { maxTokens: 1800, temperature: 0.3, schemaName: 'live_report', schema: LIVE_REPORT });
    const now = Date.now();
    const s = {
      id: 's' + now, startedAt: l.startedAt, finishedAt: now, phase: 'done', role: l.role, company: l.company, journeyId: l.journeyId, roundId: 'live', round: 'Live interview: ' + PROFILES[l.profile].name,
      avg: Math.round(ten(p.score) * 10) / 10, questions: [], answers: [], live: true,
      report: { summary: String(p.summary || ''), strengths: asStrArr(p.strengths), risks: asStrArr(p.risks), nextSteps: asStrArr(p.nextSteps) },
    };
    let q = '';
    l.turns.forEach((t) => {
      if (t.who === 'interviewer') q = t.text;
      else { s.questions.push({ q: q || '(opening)', type: 'live' }); s.answers.push({ qIndex: s.questions.length - 1, text: t.text, at: now }); }
    });
    await storeSession(s);
    const j = l.journeyId ? journeyById(l.journeyId) : null;
    if (j) {
      for (const k of (Array.isArray(p.skills) ? p.skills : [])) {
        const sk = j.skills.find((x) => Progress.key(x.name) === Progress.key(k.skill));
        if (sk) await addEvidence({ at: now, journeyId: j.id, skill: sk.name, subskill: '', score: ten(k.score) * 10, source: 'interview', roundId: 'live', sessionId: s.id });
      }
    }
    live = null; ui.openSession = s.id;
    renderLive(); renderPractice(); renderHome(); renderPlatform(); showTab('history');
    toast('Interview report ready.');
  } catch (e) { setLive('ready', e.message || String(e)); }
}

/* ---------------- screen ---------------- */
const LIVE_TEXT = {
  setup: 'Ready when you are', connecting: 'Connecting to your agent…', thinking: 'Thinking…', speaking: 'The interviewer is speaking', listening: 'Go on, I’m listening',
  agent: 'Live. Speak naturally; you can interrupt', ready: 'Your turn', retry: 'Something went wrong', reporting: 'Writing your report…',
};
function renderLive() {
  const el = $('#live-area');
  if (!el) return;
  el.hidden = !live;
  document.body.classList.toggle('in-live', !!live);
  if (!live) { el.innerHTML = ''; return; }
  const l = live, draft = ($('#live-text') && $('#live-text').value) || '';
  const setup = l.status === 'setup', typing = !!($('.typebox') && $('.typebox').open);
  el.innerHTML = `
    <div class="session-head"><div><strong>Live interview</strong><span class="muted">${esc(l.role)}${l.company ? ' at ' + esc(l.company) : ''}</span></div>
      ${setup ? '<button class="btn ghost" data-act="live-close">Close</button>' : l.status === 'reporting' ? '' : '<button class="btn ghost danger" data-act="live-end">End and get report</button>'}</div>
    <div class="card livecard">
      ${setup ? `
        <label for="live-profile">Interviewer</label>
        <select id="live-profile">${Object.entries(PROFILES).map(([k, p]) => `<option value="${k}"${k === l.profile ? ' selected' : ''}>${p.name}</option>`).join('')}</select>
        <p class="muted small">${esc(PROFILES[l.profile].brief)}</p>
        ${agentReady() ? `<label for="live-engine">Voice engine</label><select id="live-engine"><option value="agent"${l.engine === 'agent' ? ' selected' : ''}>My Sarvam voice agent (real time)</option><option value="turns"${l.engine === 'turns' ? ' selected' : ''}>Built-in voice interview (turn by turn)</option></select>` : ''}
        <p class="small">The interviewer speaks ${esc(langName(l.lang))}. ${l.engine === 'agent' ? 'Voice Agents are billed by the minute.' : 'Your turn ends when you pause for two seconds.'}</p>
        <div class="row"><button class="btn primary" data-act="live-start">Start live interview</button></div>`
    : `<div class="orb ${esc(l.status)}" aria-hidden="true"><i></i></div>
        <p class="livestate" role="status">${LIVE_TEXT[l.status]} <span id="live-clock" class="muted"></span></p>
        ${l.engine === 'turns' && l.status !== 'reporting' ? `<div class="row center">
          ${l.status === 'listening' ? '<button class="btn primary" data-act="live-done">I’m done speaking</button>' : ''}
          ${['speaking', 'ready'].includes(l.status) ? `<button class="btn primary" data-act="live-speak">${l.status === 'speaking' ? 'Interrupt and speak' : 'Speak'}</button>` : ''}
          ${l.status === 'retry' ? '<button class="btn primary" data-act="live-retry">Try again</button>' : ''}</div>
          ${['listening', 'ready', 'speaking'].includes(l.status) ? `<details${typing ? ' open' : ''} class="typebox"><summary>Type instead</summary><textarea id="live-text" rows="3" aria-label="Type your answer">${esc(draft)}</textarea><div class="row"><button class="btn ghost" data-act="live-type">Send</button></div></details>` : ''}` : ''}`}
      ${l.error ? `<p class="err">${esc(l.error)}</p>` : ''}
    </div>
    ${l.turns.length ? `<div class="card transcript"><h3>Transcript</h3>${l.turns.map((t) => `<p class="${t.who === 'you' ? 'you' : ''}"><b>${t.who === 'you' ? 'You' : 'Interviewer'}</b> ${esc(t.text)}</p>`).join('')}</div>` : ''}`;
}
