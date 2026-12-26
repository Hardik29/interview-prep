/* Real Sarvam requests for the five made-up candidates in fixtures/profiles.js, through the shared test
   account and the server function. Checks what each profession gets from the model, not only the app's logic.
   Usage: SARVAM_API_KEY=your-key node tests/live_profiles.js      (about a minute, a few rupees) */
const puppeteer = require('puppeteer-core');
const { CHROME, SHOTS } = require('./env.js');
const { serve } = require('../scripts/dev-server.js');
const PEOPLE = require('./fixtures/profiles.js');

if (!process.env.SARVAM_API_KEY) { console.error('Set SARVAM_API_KEY first.'); process.exit(1); }
process.env.DEMO_SARVAM_KEY = process.env.SARVAM_API_KEY;

async function check(browser, base, p) {
  const problems = [], page = await (await browser.createBrowserContext()).newPage();
  const need = (ok, text) => { if (!ok) problems.push(text); };
  page.on('pageerror', (e) => problems.push('page error: ' + e.message)); page.on('dialog', (d) => d.accept());
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(base, { waitUntil: 'networkidle0' });
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.$eval('#auth-submit', (e) => e.click())]);
  await page.waitForFunction(() => DB.isReady() && !document.body.classList.contains('gated'));
  page.setDefaultTimeout(120000);
  const r = await page.evaluate(async (p, jobs) => {
    state.autospeak = false; state.user.role = p.role; state.user.city = 'Pune'; state.resumeText = p.resume;
    await analyseResume();
    if (!state.profile) return { error: 'resume: ' + document.querySelector('#resume-err').textContent };
    const id = Date.now();
    await DB.put({ _id: 'target:' + id, id, type: 'target', role: p.role, company: 'Test fixture', package_min: null, package_max: null, location: 'Pune', level: '', family: 'auto', jd: p.job.desc, notes: '', created_at: id });
    loadTargets();
    state.jobs = jobs.map((j, i) => ({ id: 'f' + i, source: 'Test fixture', company: 'Test fixture', url: 'https://example.com', score: 1, ...j }));
    state.practiceDraft = { role: p.role, company: '', jd: p.job.desc, round: 'Technical', minutes: 10 };
    const planned = (async () => { await buildJourney(id, 'Test fixture'); const j = journeys()[0]; await makePlan(j.id); return journeyById(j.id); })();
    const [, fit] = await Promise.all([runGap(id), judgeFit(state.jobs).then(() => '', (e) => e.message), startTask(), startPractice()]);
    rescoreJobs();
    const out = { fit, profile: state.profile, jobs: state.jobs.map((j) => [j.title, j.fit, (j.facts || { required: [] }).required.map((x) => x.skill + ':' + x.have).join(', ')]), gap: ((state.gaps[0] || { data: {} }).data.skills || []).filter((x) => x.have !== 'strong').map((x) => x.skill), task: state.task, q1: state.practice && state.practice.questions[0] };
    if (!state.practice || !state.task) return Object.assign(out, { error: 'task or interview did not start: ' + document.querySelector('#toast').textContent });
    // a vague answer should lead to a follow-up about what was said
    document.querySelector('#p-answer').value = 'At my last job I handled something like this. We made one unusual choice that saved the project, and the team liked it.';
    await submitAnswer(); await nextQuestion();
    out.score = (state.practice.answers[0] || { feedback: {} }).feedback.score; out.q2 = state.practice.questions[1];
    const j = await planned; out.tailored = j.tailored; out.skills = j.skills.map((k) => k.name + ' (' + k.category + ')'); out.plan = j.plan && j.plan.weeks.flatMap((w) => w.tasks);
    return out;
  }, p, PEOPLE.map((o) => o.job));
  if (r.error) return { id: p.role, problems: [r.error], r };
  const text = (x) => JSON.stringify(x).toLowerCase();
  const word = p.gap.toLowerCase().split(' ')[0];
  need(r.profile.skillset.length >= 5, 'fewer than 5 skills from the resume');
  need(!r.profile.skillset.some((k) => k.name.toLowerCase() === p.gap.toLowerCase()), 'resume skills include ' + p.gap + ', which the resume does not have');
  need(r.jobs[0][0] === p.job.title, 'best match is ' + r.jobs[0][0]);
  need(text(r.gap).includes(word), 'gap report misses ' + p.gap + ': ' + r.gap.join(', '));
  need(p.task.test(r.task.type), 'task type is ' + r.task.type);
  need(r.q2 && r.q2.q !== r.q1.q, 'no second question'); need(r.score < 6, 'a vague answer scored ' + r.score);
  need(r.tailored, 'plan rounds were not tailored'); need(r.plan && r.plan.length >= 4, 'no study plan');
  await page.evaluate(() => { showTab('jobs'); renderJobs(); }); await page.screenshot({ path: SHOTS + '/live-' + p.id + '.png', fullPage: true });
  return { id: p.role, problems, r };
}

(async () => {
  const server = await serve(0), base = 'http://localhost:' + server.address().port + '/';
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const done = await Promise.all(PEOPLE.map((p) => check(browser, base, p).catch((e) => ({ id: p.role, problems: [e.message] }))));
  await browser.close(); server.close(); server.closeAllConnections();
  for (const { id, problems, r } of done) {
    console.log('\n' + (problems.length ? 'FAILED ' : 'ok     ') + id + (problems.length ? '\n  ' + problems.join('\n  ') : ''));
    if (r && r.q1) console.log('  skills: ' + r.profile.skillset.map((k) => k.name + ' ' + k.level).join(', ') + '\n  jobs: ' + r.jobs.map((j) => j[0] + ' ' + j[1]).join(', ') + '\n  gaps: ' + r.gap.join(', ') + '\n  task: [' + r.task.type + '] ' + r.task.title + '\n  Q1: ' + r.q1.q + '\n  Q2 (' + ((r.q2 || {}).type) + '): ' + ((r.q2 || {}).q) + '\n  plan: ' + (r.plan || []).slice(0, 3).map((t) => t.kind + ': ' + t.text).join(' | '));
  }
  process.exit(done.some((d) => d.problems.length) ? 1 : 0);
})();
