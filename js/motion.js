'use strict';

/* ============================================================
   Motion coach: replays the user's own answer, marks the weak phrases one at a time and
   moves a stronger line into place. Sarvam 105B finds the phrases, anime.js moves them,
   Bulbul can read each step aloud. Without anime.js, or with reduced motion, the same steps
   appear without movement.
   ============================================================ */
const MOTION_KINDS = { vague: 'Too vague', missing: 'Missing', wrong: 'Not correct', offtopic: 'Off the question', filler: 'Filler', keep: 'Keep this' };
const MOTION_SCHEMA = J.obj({
  steps: J.arr(J.obj({ quote: J.str, kind: J.oneOf(Object.keys(MOTION_KINDS)), why: J.str, better: J.str })),
  parts: J.arr(J.obj({ name: J.str, before: J.num, after: J.num })),
  betterAnswer: J.str,
});

function motionPrompt(q, ans) {
  const s = state.practice;
  const plan = langPlan(s.mode || state.mode, state.langs);
  return [{ role: 'system', content: 'You are an interview coach who edits a candidate’s own words. ' + JSON_ONLY }, { role: 'user', content: [
    'CANDIDATE RESUME (excerpt):', resumeBlock(2500), '',
    'TARGET ROLE: ' + (s.role || 'not specified'),
    'QUESTION: ' + q.q,
    'ANSWER TO REPAIR:', String(ans.text || '').slice(0, 3000), '',
    'FEEDBACK ALREADY GIVEN: ' + (ans.feedback.improve || []).join('; '), '',
    'Show the candidate how to turn this answer into a strong one, as 3 to 5 steps in the order they happen in the answer. Start with one "keep" step if a phrase deserves it.',
    '"quote": 3 to 14 consecutive words copied EXACTLY from the answer. Quotes must not overlap. For kind "missing", use an empty string.',
    '"why": one short sentence that says what an interviewer hears or misses. Speak to the candidate as "you".',
    '"better": the sentence to say instead, first person, natural speech. Empty for "filler" (cut it) and for "keep".',
    '"parts": the 3 or 4 parts a strong answer to THIS question needs (for a story: Situation, Task, Action, Result), with the percentage of speaking time each gets before and after. Each column adds up to 100.',
    '"betterAnswer": the full repaired answer, 4 to 6 sentences, in the candidate’s voice.',
    'Never invent employers, facts or numbers. Where a fact is needed, write a placeholder like [your number].',
    'Write "why" and part names in ' + writeIn(plan.feedback, plan.mixed) + '. Write "better" and "betterAnswer" in the language of the answer.',
    'Return JSON: {"steps":[{"quote":"","kind":"keep|vague|missing|wrong|offtopic|filler","why":"","better":""}],"parts":[{"name":"","before":0,"after":0}],"betterAnswer":""}',
  ].join('\n') }];
}

/* Where a quote sits in the answer, ignoring case and extra spaces. null when the model misquoted. */
function findQuote(answer, quote) {
  const words = String(quote || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const m = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i').exec(answer);
  return m ? [m.index, m.index + m[0].length] : null;
}

/* Keeps only what can be shown honestly: real quotes that do not overlap, and shares that add up to 100. */
function cleanMotion(p, answer) {
  const taken = [];
  const steps = (Array.isArray(p.steps) ? p.steps : []).map((x) => {
    const kind = MOTION_KINDS[x && x.kind] ? x.kind : 'vague';
    const at = kind === 'missing' ? null : findQuote(answer, x.quote);
    const free = at && !taken.some(([a, b]) => at[0] < b && at[1] > a);
    if (free) taken.push(at);
    return { kind, at: free ? at : null, why: String((x && x.why) || '').trim(), better: kind === 'keep' ? '' : String((x && x.better) || '').trim() };
  }).filter((x) => x.why && (x.at || x.better)).slice(0, 5);
  const share = (list) => { const v = list.map((n) => Math.max(0, Number(n) || 0)); const sum = v.reduce((a, b) => a + b, 0); return v.map((n) => (sum ? Math.round(n / sum * 100) : 0)); };
  const raw = (Array.isArray(p.parts) ? p.parts : []).filter((x) => x && x.name).slice(0, 4);
  const before = share(raw.map((x) => x.before)), after = share(raw.map((x) => x.after));
  const better = String(p.betterAnswer || '').trim();
  if (!steps.length || !better) throw new Error('The model did not return a usable walkthrough. Try again.');
  return { steps, parts: raw.map((x, i) => ({ name: String(x.name).slice(0, 30), before: before[i], after: after[i] })), better };
}

async function motionExplain() {
  const s = state.practice;
  const ans = s && s.phase === 'feedback' && s.answers.find((a) => a.qIndex === s.idx);
  if (!ans) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  setBusy('Marking up your answer…');
  try {
    const p = await Sarvam.chatJson(motionPrompt(s.questions[s.idx], ans), { maxTokens: 2200, temperature: 0.3, schemaName: 'walkthrough', schema: MOTION_SCHEMA });
    s.motion = Object.assign({ qIndex: s.idx }, cleanMotion(p, ans.text));
    Motion.i = 0;
    save();
    renderPractice();
    $('.motion').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    Motion.play();
  } finally { setBusy(''); }
}

function motionHtml(m, answer) {
  let at = 0, marked = '';
  m.steps.map((x, i) => ({ x, i })).filter((r) => r.x.at).sort((a, b) => a.x.at[0] - b.x.at[0]).forEach(({ x, i }) => {
    marked += esc(answer.slice(at, x.at[0])) + `<mark class="k-${x.kind}" data-m="${i}">${esc(answer.slice(x.at[0], x.at[1]))}</mark>`;
    at = x.at[1];
  });
  marked += esc(answer.slice(at));
  const bar = (key) => m.parts.map((p, i) => `<span class="part p${i}" data-key="${key}" style="flex-grow:${key === 'before' ? p.before : p.after}"></span>`).join('');
  return `<div class="card motion">
    <div class="cardhead"><h3>Your answer, repaired</h3><span class="small muted" id="motion-count"></span></div>
    <figure class="bridgebox" hidden><div id="bridge" aria-hidden="true"></div>
      <figcaption class="small muted">Your answer as a bridge. A vague part sags, a missing part is a gap, and filler is a crate in the way. The ball is your interviewer’s attention.</figcaption></figure>
    <div class="mstage">
      <div><h4>What you said</h4><p class="msaid">${marked}</p></div>
      <div><h4>What to say instead</h4><ol class="mbetter">${m.steps.map((x, i) => `<li data-b="${i}" class="k-${x.kind}">${x.better ? esc(x.better) : x.kind === 'keep' ? 'Keep it as it is.' : 'Cut it. Pause instead.'}</li>`).join('')}</ol></div>
    </div>
    <p class="mcap" id="motion-cap" aria-live="polite"></p>
    <div class="mend">
      ${m.parts.length ? `<h4>Where your time goes <span class="small muted">(AI estimate)</span></h4>
      <div class="mbar"><span class="small muted">You</span><div class="bars" aria-hidden="true">${bar('before')}</div></div>
      <div class="mbar"><span class="small muted">Better</span><div class="bars" id="motion-after" aria-hidden="true">${bar('after')}</div></div>
      <ul class="mkey">${m.parts.map((p, i) => `<li><i class="p${i}"></i>${esc(p.name)} <span class="muted">${p.before}% to ${p.after}%</span></li>`).join('')}</ul>` : ''}
      <h4>The full answer</h4><p>${esc(m.better)}</p>
      <p class="small muted">Fill in anything in [brackets] with your own facts, then say it aloud in your own words.</p>
    </div>
    <div class="row"><button class="btn" data-act="motion-play" id="motion-play">Play</button><button class="btn ghost" data-act="motion-back">Back</button><button class="btn ghost" data-act="motion-next">Next</button></div>
    <label class="check"><input type="checkbox" id="motion-voice"${Motion.voice ? ' checked' : ''}> Read each step aloud</label>
  </div>`;
}

const Motion = {
  i: 0, run: 0, playing: false, voice: false,
  current() { const s = state.practice; return s && s.phase === 'feedback' && s.motion && s.motion.qIndex === s.idx ? s.motion : null; },
  still() { return !window.anime || matchMedia('(prefers-reduced-motion: reduce)').matches; },
  last(m) { return m.steps.length; },   // one step per phrase, then the full answer

  /* Puts the card in the state for step n; animates only the thing that is new. */
  show(n, animate) {
    const m = this.current(), root = $('.motion');
    if (!m || !root) return;
    const end = this.last(m);
    this.i = Math.max(0, Math.min(end, n));
    const now = this.i;
    root.classList.toggle('ended', now === end);
    $$('.msaid mark', root).forEach((el) => { const k = Number(el.dataset.m); el.classList.toggle('on', k === now); el.classList.toggle('done', k < now); });
    $$('.mbetter li', root).forEach((el) => { el.hidden = Number(el.dataset.b) > now; el.classList.toggle('on', Number(el.dataset.b) === now); });
    const step = m.steps[now];
    $('#motion-count').textContent = 'Step ' + (now + 1) + ' of ' + (end + 1);
    $('#motion-cap').innerHTML = step ? `<b>${MOTION_KINDS[step.kind]}.</b> ${esc(step.why)}` : 'Now read the full answer, then make it yours.';
    const moving = animate && !this.still();
    Bridge.show(now, moving);
    if (!moving) return;
    if (step) this.move(root, now); else this.finale(root, m);
  },

  /* The stronger line leaves the weak phrase and travels to its place in the new answer. */
  move(root, i) {
    const li = $(`.mbetter li[data-b="${i}"]`, root), mark = $(`.msaid mark[data-m="${i}"]`, root);
    if (mark) {
      const a = mark.getBoundingClientRect(), b = li.getBoundingClientRect();
      window.anime({ targets: mark, backgroundSize: ['0% 100%', '100% 100%'], duration: 700, easing: 'easeInOutQuad' });
      window.anime({ targets: li, translateX: [a.left - b.left, 0], translateY: [a.top - b.top, 0], scale: [0.85, 1], opacity: [0, 1], delay: 750, duration: 800, easing: 'easeOutCubic' });
    } else window.anime({ targets: li, translateY: [26, 0], opacity: [0, 1], delay: 250, duration: 650, easing: 'easeOutBack' });
    window.anime({ targets: '#motion-cap', opacity: [0, 1], translateY: [8, 0], duration: 450, easing: 'easeOutQuad' });
  },
  finale(root, m) {
    const after = $$('#motion-after .part', root);
    after.forEach((el, k) => window.anime({ targets: el, flexGrow: [m.parts[k].before, m.parts[k].after], duration: 1300, easing: 'easeInOutCubic' }));
    window.anime({ targets: $$('.mend > *', root), opacity: [0, 1], translateY: [12, 0], delay: window.anime.stagger(90), duration: 450, easing: 'easeOutQuad' });
  },

  button() { const b = $('#motion-play'); if (b) b.textContent = this.playing ? 'Pause' : 'Play'; },
  pause() { this.run += 1; this.playing = false; stopSpeaking(); this.button(); },
  async play() {
    const m = this.current();
    if (!m) return;
    this.pause();
    const run = this.run;
    this.playing = true; this.button();
    if (this.i >= this.last(m)) this.i = 0;
    for (let n = this.i; n <= this.last(m) && run === this.run && $('.motion'); n++) {
      this.show(n, true);
      const step = m.steps[n];
      const text = step ? step.why + ' ' + step.better : m.better;
      const wait = new Promise((r) => setTimeout(r, Math.max(4200, Math.min(9000, text.length * 55))));
      let spoken = null;
      if (this.voice) {
        const s = state.practice;
        const lang = Sarvam.pickLang('tts', langPlan(s.mode || state.mode, state.langs).feedback).lang;
        spoken = speak(text, lang).catch((e) => { this.voice = false; toast(e.message || String(e), 'err'); });
      }
      if (n < this.last(m) || spoken) await Promise.all([spoken, n < this.last(m) ? wait : null]);
    }
    if (run === this.run) { this.playing = false; this.button(); }
  },
};
