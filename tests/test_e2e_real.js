/* End-to-end test of Interview Prep with REAL Sarvam API calls.
   Run:  SARVAM_TEST_KEY=sk_... node tests/test_e2e_real.js   (with "npm run dev" running)
   Job feeds are stubbed (the sandbox cannot reach those hosts); everything else is real. */
const puppeteer = require('puppeteer-core');

const { CHROME, BASE, SHOTS, openTab } = require('./env.js');
const KEY = process.env.SARVAM_TEST_KEY || '';

const RESUME = `HARDIK SINGH
Data Analyst — Bengaluru | hardik@example.com | +91 90000 00000

SUMMARY
Data analyst with 2 years of experience turning messy operational data into dashboards
that teams actually use. Strong in SQL, Python and Power BI.

EXPERIENCE
Data Analyst, Nimbus Retail (2024 - present)
- Built 12 Power BI dashboards for the operations team, cutting weekly reporting time by 60%.
- Wrote SQL models over a 40-table warehouse and automated daily refresh jobs.
- Ran a churn analysis in Python (pandas) that led to a retention campaign.

SKILLS
SQL, Python (pandas), Power BI, Excel, statistics, A/B testing

EDUCATION
B.Sc. Statistics, Delhi University, 2023`;

const FEEDS = {
  arb: { data: [
    { slug: 'data-analyst-google', company_name: 'Google', title: 'Data Analyst', description: '<p>SQL and dashboarding for the analytics team.</p>', remote: false, url: 'https://example.com/google-data-analyst', tags: ['Data'], job_types: ['Full Time'], location: 'Bengaluru', created_at: 1766000000 },
    { slug: 'data-analyst-acme', company_name: 'Acme Retail', title: 'Data Analyst', description: '<p>SQL, Power BI, reporting.</p>', remote: true, url: 'https://example.com/acme-data-analyst', tags: ['Data'], job_types: ['Full Time'], location: 'Remote', created_at: 1766000000 },
  ] },
  rem: { jobs: [{ id: 11, url: 'https://example.com/junior-data-analyst', title: 'Junior Data Analyst', company_name: 'Beta Labs', candidate_required_location: 'India', tags: ['sql', 'python'], publication_date: '2026-12-20T10:00:00', description: 'SQL and Python reporting.' }] },
  job: { jobs: [{ id: 22, url: 'https://example.com/power-bi-analyst', jobTitle: 'Power BI Analyst', companyName: 'Databricks', jobGeo: 'India', jobIndustry: ['Data'], jobType: ['Full-Time'], jobDescription: 'Power BI dashboards and SQL models.', pubDate: '2026-12-21T00:00:00' }] },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (!KEY) { console.error('SARVAM_TEST_KEY is not set'); process.exit(2); }
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true, protocolTimeout: 900000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));

  await page.evaluateOnNewDocument((feeds) => {
    const orig = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input.url;
      const json = (o) => Promise.resolve(new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }));
      if (url.includes('arbeitnow.com')) return json(feeds.arb);
      if (url.includes('remotive.com')) return json(feeds.rem);
      if (url.includes('jobicy.com')) return json(feeds.job);
      return orig(input, init);
    };
  }, FEEDS);

  const log = (...a) => console.log(...a);
  const shot = async (n) => { await page.screenshot({ path: SHOTS + '/e2e-' + n + '.png' }); };
  const tap = async (sel) => { await page.$eval(sel, (e) => e.scrollIntoView({ block: 'center' })); await sleep(120); await page.click(sel); };
  const toastText = () => page.$eval('#toast', (e) => e.textContent);
  const waitToast = async (part, ms) => page.waitForFunction((p) => document.querySelector('#toast').textContent.includes(p), { timeout: ms || 240000 }, part);

  const results = [];
  const step = async (name, fn) => {
    const t0 = Date.now();
    try { const r = await fn(); results.push({ step: name, ok: true, ms: Date.now() - t0 }); log('PASS ' + name + ' (' + Math.round((Date.now() - t0) / 1000) + 's)', r === undefined ? '' : JSON.stringify(r).slice(0, 400)); return r; }
    catch (e) { results.push({ step: name, ok: false, err: e.message.slice(0, 200), ms: Date.now() - t0 }); log('FAIL ' + name + ': ' + e.message.slice(0, 300)); throw e; }
  };

  try {
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await require('./env.js').signUp(page);
    await page.waitForSelector('#home-checklist li');

    // 1) paste API key + test
    await step('paste api key + Test key', async () => {
      await openTab(page, 'settings');
      await page.type('#api-key', KEY);
      await tap('[data-act="test-key"]');
      await waitToast('Key works', 120000);
      await tap('[data-act="save-key"]');
      return { toast: await toastText() };
    });
    await shot('01-key');

    // 2) resume -> analyse (real model)
    await step('paste resume + Analyse resume', async () => {
      await openTab(page, 'targets');
      await page.type('#resume-text', RESUME);
      await tap('[data-act="analyse"]');
      await page.waitForSelector('#profile-card:not([hidden])', { timeout: 240000 });
      const chips = await page.$$eval('#profile-card .chip', (els) => els.map((e) => e.textContent));
      return { chips: chips.slice(0, 8), headline: await page.$eval('#profile-card strong', (e) => e.textContent.slice(0, 80)) };
    });
    await shot('02-resume');

    // 3) jobs
    await step('Find jobs matching my resume', async () => {
      await openTab(page, 'jobs');
      await tap('[data-act="find-jobs"]');
      await page.waitForSelector('.job', { timeout: 60000 });
      const titles = await page.$$eval('.job h3', (els) => els.map((e) => e.textContent));
      return { titles };
    });
    await shot('03-jobs');

    // 4) target + gap analysis (real model)
    await step('Create target + Gap analysis', async () => {
      await openTab(page, 'targets');
      await page.$$eval('#t-role, #t-loc, #t-pmin', (l) => l.forEach((e) => { e.value = ''; }));
      await page.type('#t-role', 'Data Analyst');
      await page.type('#t-companies', 'Google, Databricks');
      await page.type('#t-pmin', '12');
      await page.type('#t-pmax', '25');
      await page.type('#t-loc', 'Bengaluru');
      await tap('[data-act="save-target"]');
      await page.waitForSelector('.target', { timeout: 30000 });
      await page.$eval('[data-act="gap"]', (e) => e.scrollIntoView({ block: 'center' }));
      await sleep(150);
      await page.evaluate(() => document.querySelector('[data-act="gap"]').click());
      await page.waitForSelector('.gapreport', { timeout: 300000 });
      const score = await page.$eval('.gapscore b', (e) => e.textContent);
      const crit = await page.$$eval('.crit li', (els) => els.length);
      const skills = await page.$$eval('.skilllist li', (els) => els.map((e) => e.className + ':' + e.querySelector('b').textContent));
      const next = await page.$$eval('.gapreport ol li', (els) => els.length);
      return { score, criteria: crit, skills: skills.slice(0, 10), nextSteps: next };
    });
    await shot('04-gap');

    // 4b) skill ranking + skill quiz (real)
    await step('Skill ranking + skill quiz', async () => {
      const rows = await page.$$eval('.ranklist li', (els) => els.map((e) => e.querySelector('.rname').textContent + '=' + e.querySelector('b').textContent));
      await page.$eval('[data-act="quiz"]', (e) => e.scrollIntoView({ block: 'center' }));
      await sleep(150);
      await page.evaluate(() => document.querySelector('[data-act="quiz"]').click());
      await page.waitForSelector('.quizcard .qtext', { timeout: 120000 });
      const q = await page.$eval('.quizcard .qtext', (e) => e.textContent);
      await page.type('#quiz-answer', 'A join combines rows from two tables on a key; an inner join keeps only matches, a left join keeps all left rows. Indexes make it faster.');
      await tap('[data-act="quiz-submit"]');
      await page.waitForFunction(() => document.querySelector('.quizcard') && document.querySelector('.quizcard').textContent.includes('Skill score'), { timeout: 120000 });
      const res = await page.$eval('.quizcard', (e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 220));
      await shot('04b-quiz');
      return { rows, q: q.slice(0, 120), res };
    });

    // 5) practice: questions (real) -> answer -> feedback (real) -> explainer (real)
    await step('Practice: questions from resume + job', async () => {
      await openTab(page, 'practice');
      await page.$eval('#p-role', (el) => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.type('#p-role', 'Data Analyst');
      await page.$eval('#p-company', (el) => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.type('#p-company', 'Google');
      await tap('[data-act="start-practice"]');
      await page.waitForSelector('#practice-session .qtext', { timeout: 300000 });
      const q1 = await page.$eval('#practice-session .qtext', (e) => e.textContent);
      const pills = await page.$$eval('#practice-session .qcard .pill', (els) => els.map((e) => e.textContent));
      return { q1: q1.slice(0, 120), pills };
    });
    await shot('05-question');

    let feedback = null;
    await step('Answer question 1 -> feedback', async () => {
      await page.type('#p-answer', 'I have two years of experience as a data analyst at Nimbus Retail, where I built 12 Power BI dashboards and cut weekly reporting time by 60 percent. I wrote SQL models over a 40-table warehouse and ran a churn analysis in Python.');
      await tap('[data-act="submit-answer"]');
      await page.waitForSelector('#practice-session .fbcard', { timeout: 300000 });
      feedback = {
        score: await page.$eval('#practice-session .fbcard .score', (e) => e.textContent.trim()),
        verdict: await page.$eval('#practice-session .fbcard .verdict', (e) => e.textContent.trim()),
        good: await page.$$eval('#practice-session .fbcard ul', (els) => els[0] ? els[0].children.length : 0),
        improve: await page.$$eval('#practice-session .fbcard ul', (els) => els[1] ? els[1].children.length : 0),
      };
      return feedback;
    });
    await shot('06-feedback');

    // 6) animated explainer (only offered for a weak answer; force the button if the model was generous)
    await step('Animated explainer for the topic', async () => {
      const hasBtn = await page.$('[data-act="explain"]');
      if (!hasBtn) return { skipped: 'answer was not weak (score ' + feedback.score + ') — explain button not offered' };
      await page.$eval('[data-act="explain"]', (e) => e.scrollIntoView({ block: 'center' }));
      await sleep(150);
      await page.evaluate(() => document.querySelector('[data-act="explain"]').click());
      await page.waitForSelector('#practice-session .explainer', { timeout: 300000 });
      const topic = await page.$eval('#practice-session .explainer h3', (e) => e.textContent);
      const pts = await page.$$eval('#practice-session .exp-points li', (els) => els.length);
      await sleep(2800);
      await shot('07-explainer');
      return { topic, points: pts };
    });

    await step('Next question (2) renders', async () => {
      await tap('[data-act="next-q"]');
      await page.waitForSelector('#practice-session .qtext', { timeout: 60000 });
      return { q2: (await page.$eval('#practice-session .qtext', (e) => e.textContent)).slice(0, 120) };
    });
    await shot('08-question2');

    log('RESULTS ' + JSON.stringify(results));
    log('ERRORS(' + errs.length + '): ' + errs.slice(0, 8).join(' | '));
  } catch (e) {
    log('STOPPED at: ' + e.message);
    log('RESULTS ' + JSON.stringify(results));
    log('ERRORS(' + errs.length + '): ' + errs.slice(0, 8).join(' | '));
    await shot('99-failure').catch(() => {});
  }
  await browser.close();
})();
