/* Interview plans, rounds, skills, studio, documents, history and live mode, with simulated Sarvam replies.
   This proves the app's logic. It does not prove that Sarvam works: that is "npm run verify:live". */
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const { CHROME, BASE, SHOTS, openTab, signUp } = require('./env.js');

/* Runs in the page before any app code. */
function stub() {
  const wav = (() => { const n = 800, b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer); const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true); return btoa(String.fromCharCode(...b)); })();
  const real = window.fetch.bind(window);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  const T = window.T = { calls: [], score: 8, fail: null, n: 0 };
  const chat = (body) => {
    const m = body.messages[body.messages.length - 1].content;
    if (body.model === 'sarvam-105b-conversations') return 'Thanks. What did you do next?';
    if (m.includes('Read this resume and summarise')) return T.profile || { headline: 'Candidate', yearsExperience: 0, roles: [], skills: [], strengths: [], gaps: [], queries: [] };
    if (m.includes('Adapt the template')) {
      const skills = JSON.parse(m.match(/TYPICAL TEMPLATE FOR THIS PROFESSION: (.*)/)[1]).skills;
      return { skills: skills.slice(0, 6).map((name) => ({ name, subskills: ['basics', 'practice'] })), rounds: [
        { kind: 'screening', name: 'Recruiter call', focus: 'Background', tip: 'Prepare a short story.', basis: 'public' },
        { kind: 'case', name: 'Case round', focus: 'Structure', tip: 'State assumptions.', basis: 'jd' },
        { kind: 'behavioural', name: 'Behavioural round', focus: 'Examples', tip: 'Use STAR.', basis: 'estimate' }] };
    }
    if (m.includes('interview questions for this candidate')) { const n = Number(m.match(/Write (\d+) interview/)[1]); const skill = m.match(/SKILLS FOR THIS ROLE: ([^;\n]+)/)[1]; return { questions: Array.from({ length: n }, () => ({ q: 'Question ' + (++T.n) + '?', type: 'case', why: 'Checks thinking.', skill })) }; }
    if (m.includes('Score the answer 0-10')) return { score: T.score, verdict: T.score > 7 ? 'strong' : 'weak', dimensions: [{ name: 'Structure', score: T.score }], good: ['Clear'], improve: ['Add a number'], modelAnswer: 'Model.', followUp: 'And then?', skill: m.match(/copied exactly: ([^;\n]+)/)[1].replace(/\. "subskill.*/, ''), subskill: 'basics', english: { corrected: m.includes('coach the English') ? 'I led it.' : '', tips: ['Use past tense'] } };
    if (m.includes('ANSWER TO REPAIR')) return { steps: [{ quote: 'I led the project', kind: 'keep', why: 'You own it.', better: '' }, { quote: 'CUT the reporting  time', kind: 'vague', why: 'No scale.', better: 'I cut a [your number] hour report.' }, { quote: 'words never said', kind: 'wrong', why: 'Made up.', better: '' }, { quote: '', kind: 'missing', why: 'No result.', better: 'The team saved a day.' }], parts: [{ name: 'Action', before: 90, after: 60 }, { name: 'Result', before: 10, after: 40 }], betterAnswer: 'I led it. <img src=x onerror=window.XSS=1>' };
    if (m.includes('Write the interview report')) return { score: 6, summary: 'A fair interview.', strengths: ['Clear'], risks: ['<img src=x onerror=window.XSS=1>'], nextSteps: ['Practise'], skills: [] };
    if (m.includes('-week plan')) return { weeks: [{ title: 'Basics', tasks: [{ text: 'Study', skill: '', kind: 'learn' }, { text: 'Practise', skill: '', kind: 'practise' }] }] };
    if (m.includes('"keyPoints"')) return { title: 'Market sizing', summary: 'A short lesson.', sections: [{ heading: 'Idea', body: 'Start with the users.' }], keyPoints: ['Round numbers'], check: [{ q: 'Why?', a: 'Because.' }] };
    if (m.includes('Write ONE short practice question')) return { question: 'Define it.', hint: '' };
    if (m.includes('Grade the answer')) return { subskill: 'basics', verdict: 'correct', explanation: 'Right.', missing: '' };
    return 'OK';
  };
  window.fetch = async (input, init = {}) => {
    const url = String(input.url || input);
    if (!url.includes('api.sarvam.ai') && !url.includes('/api/sarvam')) return real(input, init);
    const body = init.body instanceof FormData ? Object.fromEntries(init.body) : typeof init.body === 'string' ? JSON.parse(init.body) : null;
    T.calls.push({ url, body });
    if (T.fail) return json({ error: { message: 'simulated' } }, T.fail);
    if (url.endsWith('/chat/completions')) { const c = chat(body); return json({ choices: [{ message: { content: typeof c === 'string' ? c : JSON.stringify(c) }, finish_reason: 'stop' }] }); }
    if (url.endsWith('/systemone')) { const a = {}; Object.entries(body.questions).forEach(([k, q]) => { const f = Object.keys(q.criteria || {})[0]; a[k] = q.type === 'choice' ? { choice: f, probabilities: { [f]: 0.9 } } : q.type === 'score' ? { score: 1 } : { noul: 0.8 }; }); return json({ answers: a }); }
    if (url.endsWith('/speech-to-text')) return json({ transcript: 'I led the project and cut costs.' });
    if (url.endsWith('/text-to-speech')) return json({ audios: [wav] });
    if (url.endsWith('/translate')) return json({ translated_text: 'अनुवाद' });
    if (url.endsWith('/v2/dictate')) return json({ transcript: 'um I led it', text: 'I led it.', output: { text: '{"title":"Led it","situation":"S","task":"T","action":"A","result":"","missing":"The result"}' } });
    if (url.endsWith('/v2/models')) return json([{ id: 'sarvam-105b', type: 'chat', access: 'standard', status: 'ga', context_length: 128000 }]);
    const op = new URL(url, location.href).searchParams.get('op');
    if (op === 'extract') return json({ job_id: 'job_1' });
    if (op === 'doc-status') return json({ status: 'completed' });
    if (op === 'doc-results') return json({ result: { headline: 'Nurse', skills: ['Triage', 'Care planning'] }, annotations: { headline: { confidence: 0.5 } } });
    if (op === 'dub-create') return json({ job_id: 'dub_1' });
    if (op === 'dub-status') return json({ status: 'completed', exports: [{ type: 'audio', lang: 'hi-IN', status: 'completed', download_url: 'data:audio/wav;base64,' + wav }] });
    return json({}, 404);
  };
}

let failed = 0;
const errors = [];
async function newPage(browser, width = 1280) {
  const page = await (await browser.createBrowserContext()).newPage();
  await page.setViewport({ width, height: 900 });
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.evaluateOnNewDocument(stub);
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await signUp(page);
  await page.waitForFunction(() => DB.isReady());
  await page.evaluate(() => { state.apiKey = 'stub'; state.autospeak = false; Sarvam.configure({ sleep: () => Promise.resolve() }); save(); });
  const click = (sel) => page.waitForSelector(sel, { timeout: 8000 }).then(() => page.$eval(sel, (e) => e.click()));
  const text = (sel) => page.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());
  const until = (fn, ...a) => page.waitForFunction(fn, { timeout: 12000 }, ...a);
  const plan = async (role, companies, jd = '') => {
    await openTab(page, 'targets');
    await page.evaluate((r, c, j) => { document.querySelector('#t-role').value = r; document.querySelector('#t-companies').value = c; document.querySelector('#t-jd').value = j; }, role, companies, jd);
    await click('[data-act="save-target"]');
    await until((r) => state.targets.some((t) => t.role === r), role);
    for (const c of companies.split(',').map((x) => x.trim())) {
      await openTab(page, 'targets');
      await page.evaluate((r, co) => { const t = state.targets.find((x) => x.role === r); [...document.querySelectorAll('[data-act="build-journey"]')].find((b) => b.dataset.id === String(t.id) && b.dataset.company === co).click(); }, role, c);
      await until((co, r) => journeys().some((j) => j.company === co && j.role === r) && document.querySelector('#busy').hidden, c, role);
    }
  };
  const answer = async () => {
    await page.waitForSelector('#p-answer', { timeout: 12000 });
    await page.$eval('#p-answer', (e) => { e.value = 'I led the project and cut the reporting time by forty percent.'; });
    await click('[data-act="submit-answer"]');
    await page.waitForSelector('.fbcard', { timeout: 12000 });
  };
  const next = async () => { await click('[data-act="next-q"]'); await until(() => document.querySelector('#p-answer') || state.practice.phase === 'done'); };
  const shot = (n) => page.screenshot({ path: SHOTS + '/p-' + n + '.png', fullPage: true });
  return { page, click, text, until, plan, answer, next, shot };
}

const TESTS = {
  async 'plans, sources, adaptive round and separate readiness'(b) {
    const { page, click, text, plan, answer, next, until, shot } = await newPage(b);
    await plan('Management Consultant', 'McKinsey, Unknown Partners');
    const basis = await page.evaluate(() => Object.fromEntries(journeys().map((j) => [j.company, j.rounds.map((r) => r.basis)])));
    assert.deepEqual(basis.McKinsey, ['public', 'estimate', 'estimate']);           // no job description was given
    assert.deepEqual(basis['Unknown Partners'], ['estimate', 'estimate', 'estimate']); // the model claimed "public"
    await page.evaluate(() => { ui.journeyId = journeys().find((j) => j.company === 'McKinsey').id; renderJourneys(); });
    await click('[data-round="r2"]');
    const levels = [];
    for (let i = 0; i < 5; i++) { await page.evaluate((s) => { T.score = s; }, [9, 9, 3, 6, 8][i]); await answer(); levels.push(await page.evaluate(() => state.practice.difficulty)); if (!i) await shot('feedback'); await next(); }
    assert.deepEqual(levels, [3, 4, 5, 4, 4]);
    await until(() => state.practice.report);
    assert.equal(await page.evaluate(() => window.XSS), undefined);
    await shot('done');
    const scores = await page.evaluate(() => Object.fromEntries(journeys().map((j) => [j.company, readyFor(j).score])));
    assert.ok(scores.McKinsey > 0); assert.equal(scores['Unknown Partners'], null);
    await click('[data-act="new-session"]');
    await click('[data-act="make-plan"]'); await page.waitForSelector('[data-task]');
    await click('[data-task]'); await until(() => /1 of 2 done/.test(document.querySelector('#journey-area').textContent));
    await shot('journey');
    await openTab(page, 'home'); assert.match(await text('#home-journeys'), /McKinsey/); await shot('home');
    await openTab(page, 'skills'); await shot('skills');
    const before = await page.evaluate(() => DB.all('evidence:').length);
    await click('[data-act="skill-check"]'); await page.waitForSelector('#quiz-answer');
    await page.type('#quiz-answer', 'It is a clear definition.'); await click('[data-act="quiz-submit"]');
    await until((n) => DB.all('evidence:').length === n + 1, before);
    await page.reload({ waitUntil: 'networkidle0' });
    await until(() => DB.isReady() && journeys().length === 2);
  },
  async 'full mock, follow-up and ending early'(b) {
    const { page, click, plan, answer, next, until } = await newPage(b);
    await plan('Staff Nurse', 'City Hospital', 'Ward nursing with triage.');
    assert.equal(await page.evaluate(() => journeys()[0].rounds[1].basis), 'jd');
    await click('[data-round="full"]');
    await answer(); await click('[data-act="follow-up"]');
    await until(() => state.practice.phase === 'ask' && state.practice.questions[1].type === 'follow-up' && state.practice.total === 7);
    await answer(); await next(); await answer();
    await click('[data-act="end-session"]'); await until(() => state.practice.phase === 'done');
    assert.equal(await page.evaluate(() => DB.all('session:')[0].answers.length), 3);
  },
  async 'language modes and translation'(b) {
    const { page, click, answer, until, shot } = await newPage(b);
    await openTab(page, 'settings');
    await page.select('#sel-lang', 'hi-IN');
    assert.deepEqual(await page.evaluate(() => [...new Set(Object.values(state.langs))]), ['hi-IN']);
    await page.evaluate(() => { document.querySelectorAll('#tab-settings details').forEach((d) => { d.open = true; }); });
    await page.select('#lang-recognition', 'ur-IN');
    assert.equal(await page.evaluate(() => state.langs.recognition + state.langs.voice), 'ur-INhi-IN');
    await shot('settings');
    const prompts = {};
    for (const mode of ['native', 'english', 'bilingual', 'codemix', 'improve']) {
      if (!(await page.evaluate((m) => !!MODES[m], mode))) continue;
      await page.evaluate((m) => { state.mode = m; state.practice = null; state.practiceDraft = { role: 'Teacher', round: 'Mixed', count: 3 }; renderPractice(); showTab('practice'); T.calls = []; startPractice(); }, mode);
      await until(() => state.practice);
      prompts[mode] = await page.evaluate(() => T.calls.find((c) => c.url.endsWith('completions')).body.messages[1].content.match(/Every question must be written in (.*)/)[1]);
      if (mode === 'improve') { await answer(); assert.match(await page.$eval('.fbcard', (e) => e.textContent), /professional English/); }
    }
    console.log('  modes: ' + (await page.evaluate(() => Object.keys(MODES).join(', '))));
    Object.entries(prompts).forEach(([k, v]) => console.log('  ' + k + ': ' + v.slice(0, 90)));
    assert.match(prompts.native, /Hindi/); assert.match(prompts.english, /English/);
    await page.evaluate(() => { state.mode = 'english'; state.practice = null; startPractice(); }); await until(() => state.practice);
    await click('[data-key="q"]'); await until(() => /अनुवाद/.test(document.querySelector('[data-trbox="q"]').textContent));
  },
  async 'the guard cleans text before it is sent, and logs only masked samples'(b) {
    const { page, click, answer, until, shot } = await newPage(b);
    await page.type('#u-name', 'Asha Verma'); await page.type('#u-role', 'Teacher'); await page.type('#u-city', 'Pune');
    await click('#about-form [type="submit"]');
    await until(() => document.querySelector('#home-hello').textContent === 'Hello, Asha');
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#t-role').value, document.querySelector('#t-loc').value, state.practiceDraft.role]), ['Teacher', 'Pune', 'Teacher']);
    await page.evaluate(() => { T.calls = []; state.resumeText = 'Asha Verma\nasha@school.in | 98765 43210\nTaught maths for six years at City School.'; renderResume(); showTab('practice'); startPractice(); });
    await until(() => state.practice);
    await page.$eval('#p-answer', (e) => { e.value = 'I am Asha Verma, call me on 9876543210. I led the project and cut the reporting time.'; });
    await click('[data-act="submit-answer"]'); await page.waitForSelector('.fbcard');
    const sent = await page.evaluate(() => JSON.stringify(T.calls.map((c) => c.body)));
    assert.doesNotMatch(sent, /Asha|Verma|98765|school\.in/); assert.match(sent, /\[name\].*\[phone\]/); assert.match(sent, /Taught maths/);
    const log = await page.evaluate(() => JSON.stringify(state.guardLog));
    assert.doesNotMatch(log, /Asha|9876/); assert.match(log, /Phone/);
    await openTab(page, 'targets'); await shot('guard');
  },
  async 'motion walkthrough uses real quotes and can be stepped'(b) {
    const { page, click, answer, until, shot } = await newPage(b);
    await page.evaluate(() => { state.practiceDraft = { role: 'Teacher', round: 'Mixed', count: 3 }; showTab('practice'); startPractice(); });
    await until(() => state.practice); await answer();
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /three@/.test(r.name))), false);   // loaded only when needed
    await click('[data-act="motion"]'); await page.waitForSelector('.motion');
    await page.waitForSelector('.bridgebox:not([hidden]) canvas');
    await until(() => Motion.playing);
    assert.equal(await page.evaluate(() => state.practice.motion.steps.length), 3);            // the invented quote is dropped
    assert.deepEqual(await page.$$eval('.msaid mark', (l) => l.map((e) => e.textContent)), ['I led the project', 'cut the reporting time']);
    await until(() => Motion.i === 1); await new Promise((r) => setTimeout(r, 1700)); await shot('motion-step');
    await click('[data-act="motion-play"]'); assert.equal(await page.evaluate(() => Motion.playing), false);
    await click('[data-act="motion-next"]'); await click('[data-act="motion-next"]');
    await page.waitForSelector('.motion.ended'); await new Promise((r) => setTimeout(r, 1800)); await shot('motion-end');
    assert.equal(await page.evaluate(() => window.XSS), undefined);
    assert.ok(await page.evaluate(() => Bridge.now.ball > Bridge.layout.right));                 // the bridge is whole and the ball is across
    const cut = await page.evaluate(() => bridgeLayout([{ kind: 'keep' }, { kind: 'filler' }, { kind: 'missing' }]));
    assert.deepEqual(cut.items.map((x) => x.crate), [false, true, false]); assert.equal(cut.items[1].x, 0);
    await page.setViewport({ width: 360, height: 800 }); await new Promise((r) => setTimeout(r, 300)); await shot('motion-phone');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click('[data-act="next-q"]'); await until(() => state.practice.phase === 'ask' && !document.querySelector('.motion'));
  },
  async 'an uploaded resume fills the target form, and the current package stays private'(b) {
    const { page, click, until, shot } = await newPage(b);
    await page.evaluate(() => { location.hash = '#resume'; });               // an old link
    await until(() => !document.querySelector('#tab-targets').hidden);
    const upload = (text) => page.evaluate((x) => { const d = new DataTransfer(); d.items.add(new File([x], 'cv.txt', { type: 'text/plain' })); const i = document.querySelector('#resume-file'); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); }, text);
    const form = () => page.evaluate(() => ['role', 'loc', 'now', 'pmin', 'level', 'companies'].map((k) => document.querySelector('#t-' + k).value));
    await page.evaluate(() => { T.profile = { headline: 'Teacher', yearsExperience: 4, roles: ['Maths Teacher'], skills: ['Algebra'], strengths: [], gaps: [], queries: [] }; });
    await upload('Asha Verma\nBandra, Mumbai\nTaught maths for four years at a school in Pune.\nCurrent CTC: 6.5 LPA\nExpected CTC - 9 LPA');
    await until(() => state.profile && document.querySelector('#busy').hidden);
    assert.deepEqual(await form(), ['Maths Teacher', 'Mumbai', '6.5', '9', '3-5 yrs', '']);
    assert.match(await page.$eval('#t-filled', (e) => e.textContent), /role, city, expected package, current package, experience/);
    assert.equal(await page.$('#profile-card [data-act="translate"]'), null);
    await page.$eval('#t-role', (e) => { e.value = 'Principal'; });          // typed by the person
    await page.evaluate(() => { T.profile.roles = ['Tutor']; T.profile.yearsExperience = 7; });
    await upload('Asha Verma\nChennai\nTaught maths for seven years at a well known city school.');
    await until(() => state.profile && state.profile.yearsExperience === 7 && document.querySelector('#busy').hidden);
    assert.deepEqual(await form(), ['Principal', 'Chennai', '6.5', '9', '5+ yrs', '']);
    await page.$eval('#t-companies', (e) => { e.value = 'City School'; });
    await click('[data-act="save-target"]'); await page.waitForSelector('.target');
    assert.match(await page.$eval('.target', (e) => e.textContent), /now ₹6.5 LPA \(\+38%\)/);
    await shot('resume-target');
    const up = await page.evaluate(async () => { await accountUpload(); return (await accountApi('load')).docs.find((d) => d._id === 'state').data.user.currentPackage; });
    assert.equal(up, '');
  },
  async 'the Sarvam key follows the account to a new browser, and Remove key deletes it'(b) {
    const one = await newPage(b);
    const { email } = await one.page.evaluate(() => getAccount());
    await openTab(one.page, 'settings');
    await one.page.$eval('#api-key', (e) => { e.value = 'sk_follow_me'; });
    await one.click('[data-act="save-key"]');
    await one.until(() => /saved to your account/.test(document.querySelector('#toast').textContent));
    const two = await (await b.createBrowserContext()).newPage();
    two.on('dialog', (d) => d.accept());
    const open = () => two.goto(BASE, { waitUntil: 'networkidle0' });
    await open();
    await two.evaluate(() => setAuthMode('login'));
    await two.type('#auth-email', email); await two.type('#auth-password', 'secret123');
    await Promise.all([two.waitForNavigation({ waitUntil: 'networkidle0' }), two.$eval('#auth-submit', (e) => e.click())]);
    await two.waitForFunction(() => state.apiKey === 'sk_follow_me');
    await openTab(two, 'settings');
    assert.equal(await two.$eval('#api-key', (e) => e.value), 'sk_follow_me');
    await two.$eval('[data-act="remove-key"]', (e) => e.click());
    await two.waitForFunction(() => /key removed/.test(document.querySelector('#toast').textContent));
    await open();
    await two.waitForFunction(() => DB.isReady());
    assert.deepEqual(await two.evaluate(async () => [state.apiKey, (await accountApi('key')).apiKey]), ['', '']);
  },
  async 'accounts keep separate data, and signing out closes the app'(b) {
    const { page, click, until } = await newPage(b);
    const leave = async () => { await openTab(page, 'settings'); await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), click('[data-act="acct-signout"]')]); await page.waitForSelector('#gate:not([hidden])'); };
    await page.evaluate(() => { state.resumeText = 'first person resume'; save(); });
    const first = await page.evaluate(() => getAccount().email);
    await leave();
    assert.equal(await page.evaluate(() => { location.hash = '#resume'; return [...document.querySelectorAll('.panel')].every((p) => p.hidden); }), true);
    await signUp(page);
    assert.deepEqual(await page.evaluate(() => [state.resumeText, state.apiKey]), ['', '']);
    await leave();
    await page.type('#auth-email', first); await page.type('#auth-password', 'wrong-password'); await click('#auth-submit');
    await until(() => /Wrong email or password/.test(document.querySelector('#auth-err').textContent));
    await page.$eval('#auth-password', (e) => { e.value = 'secret123'; });
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), click('#auth-submit')]);
    await until(() => DB.isReady() && state.resumeText === 'first person resume');
    await page.evaluate(() => { const a = getAccount(); a.token = 'f'.repeat(48); setAccount(a); });   // an expired sign-in
    await page.reload({ waitUntil: 'networkidle0' }); await until(() => /expired/.test(document.querySelector('#auth-err').textContent));
  },
  async 'lessons, dubbing and story bank'(b) {
    const { page, click, until, shot } = await newPage(b);
    await openTab(page, 'studio');
    await page.type('#l-topic', 'Market sizing'); await click('[data-act="make-lesson"]');
    await page.waitForSelector('.lesson[open]');
    await click('.lesson [data-act="listen"]'); await until(() => T.calls.some((c) => c.url.endsWith('text-to-speech')));
    await click('[data-act="dub"]'); await page.waitForSelector('.dub audio', { timeout: 12000 });
    await click('[data-act="story-rec"]'); await new Promise((r) => setTimeout(r, 1500)); await click('[data-act="story-rec"]');
    await page.waitForSelector('.story');
    const s = await page.evaluate(() => DB.all('story:')[0]);
    assert.equal(s.title, 'Led it'); assert.equal(s.tag, 'leadership');
    await shot('studio');
  },
  async 'Document AI review comes before saving'(b) {
    const { page, click, until, shot } = await newPage(b);
    await openTab(page, 'targets');
    await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'scan.pdf', { type: 'application/pdf' })); const i = document.querySelector('#doc-file'); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForSelector('#doc-text');
    assert.equal(await page.evaluate(() => state.resumeText), '');
    assert.match(await page.$eval('#doc-review', (e) => e.textContent), /1 of 1 values had low confidence/);
    await shot('scan');
    await click('[data-act="scan-accept"]'); await until(() => /Triage/.test(state.resumeText));
  },
  async 'live interview, report and history chart'(b) {
    const { page, click, until, shot } = await newPage(b);
    await page.evaluate(() => { state.practiceDraft.role = 'Account Executive'; showTab('practice'); renderPractice(); });
    await click('[data-act="live-open"]'); await click('[data-act="live-start"]');
    await until(() => live && live.status === 'listening');
    await new Promise((r) => setTimeout(r, 1200)); await shot('live');
    await click('[data-act="live-done"]');
    await until(() => live.turns.filter((t) => t.who === 'you').length === 1 && live.turns.length >= 3);
    await click('[data-act="live-end"]'); await until(() => state.history.length === 1);
    await page.evaluate(() => { [5, 6.5, 7].forEach((avg, i) => state.history.push({ id: 'x' + i, at: Date.now() - (3 - i) * 86400000, role: 'Account Executive', company: '', avg, count: 5, round: 'Mixed' })); renderHistory(); });
    await page.hover('.chart .pt:nth-of-type(2) .hit');
    assert.equal(await page.$eval('.chart .tip', (e) => e.hidden), false);
    await shot('history');
  },
  async 'API errors are shown and nothing is scored or saved'(b) {
    const { page, click, until } = await newPage(b);
    await page.evaluate(() => { state.practiceDraft = { role: 'Accountant', round: 'Mixed', count: 3 }; startPractice(); }); await until(() => state.practice);
    for (const [code, re] of [[403, 'key is correct'], [402, 'no credits'], [429, 'rate limit'], [500, 'having a problem']]) {
      await page.evaluate((c) => { T.fail = c; document.querySelector('#toast').textContent = ''; }, code);
      await page.$eval('#p-answer', (e) => { e.value = 'A sufficiently long answer here.'; });
      await click('[data-act="submit-answer"]');
      await until((r) => document.querySelector('#toast').textContent.includes(r), re);
    }
    assert.deepEqual(await page.evaluate(() => [state.practice.answers.length, DB.all('evidence:').length, state.practice.phase]), [0, 0, 'ask']);
    // building a plan while Sarvam is down gives the standard rounds and says so
    await page.evaluate(() => { state.practice = null; renderPractice(); showTab('targets'); document.querySelector('#t-role').value = 'Accountant'; });
    await click('[data-act="save-target"]'); await click('[data-act="build-journey"]'); await until(() => journeys().length === 1);
    assert.equal(await page.evaluate(() => journeys()[0].tailored), false);
  },
  async 'plans for every role family fit a phone'(b) {
    const { page, plan, shot } = await newPage(b, 360);
    const titles = ['Backend Engineer', 'Data Engineer', 'Machine Learning Engineer', 'Product Manager', 'Business Analyst', 'Financial Analyst', 'Marketing Manager', 'Sales Executive', 'UX Designer', 'HR Business Partner', 'Project Manager', 'Customer Success Manager', 'Operations Manager', 'Pastry Chef'];
    for (const t of titles) {
      await plan(t, 'Acme');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(over <= 0, t + ' is ' + over + 'px too wide');
    }
    assert.equal(await page.evaluate(() => new Set(journeys().map((j) => j.family)).size), 14);
    await shot('phone-journey');
    await openTab(page, 'home'); await shot('phone-home');
    await openTab(page, 'targets'); await page.$eval('[data-act="del-target"]', (e) => e.click());
    await page.waitForFunction(() => journeys().length === 13 && state.targets.length === 13, { timeout: 8000 });
  },
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  await Promise.all(Object.entries(TESTS).map(async ([name, fn]) => {
    try { await fn(browser); console.log('ok     ' + name); }
    catch (e) { failed++; console.log('FAILED ' + name + '\n       ' + String(e.stack).split('\n').slice(0, 6).join('\n       ')); }
  }));
  await browser.close();
  const bad = errors.filter((e) => !/Failed to load resource/.test(e));
  if (bad.length) { failed++; console.log('Page errors:\n' + bad.join('\n')); }
  process.exit(failed ? 1 : 0);
})();
