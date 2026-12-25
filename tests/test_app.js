const puppeteer = require('puppeteer-core');
const path = require('path');

const { CHROME, BASE, SHOTS, openTab } = require('./env.js');
const consoleMsgs = [];

const RESUME = `HARDIK SINGH
Data Analyst — Bengaluru
Email: hardik@example.com | Phone: +91 90000 00000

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

const PROFILE = {
  headline: 'Data analyst with 2 years of experience in SQL, Python and Power BI',
  yearsExperience: 2,
  roles: ['Data Analyst', 'Business Analyst'],
  skills: ['SQL', 'Python', 'Power BI', 'Excel'],
  strengths: ['Shipped dashboards used by operations', 'Comfortable with SQL at scale'],
  gaps: ['No cloud warehouse (BigQuery/Snowflake) listed', 'No formal stakeholder-management example'],
  queries: ['data analyst', 'power bi analyst'],
};

const QUESTIONS = {
  questions: [
    { q: 'Tell me about yourself.', type: 'hr', why: 'Opening answer, checks structure and relevance.' },
    { q: 'You say your Power BI dashboards cut reporting time by 60%. Walk me through how you measured that.', type: 'behavioural', why: 'Checks whether the claim is real and specific.' },
    { q: 'How would you find the cause of a sudden drop in weekly active users?', type: 'technical', why: 'Tests SQL thinking and hypothesis-driven analysis.' },
  ],
};

const ROLE_REQ = { skills: [
  { skill: 'SQL', importance: 'high' }, { skill: 'Python', importance: 'high' }, { skill: 'Power BI', importance: 'high' },
  { skill: 'Data modelling', importance: 'medium' }, { skill: 'Airflow', importance: 'medium' },
] };
const TREND = {
  trends: [{ item: 'dbt', why: 'rising in analytics teams' }, { item: 'Cloud warehouses', why: 'Snowflake/BigQuery demand' }],
  courses: [{ name: 'dbt Fundamentals', why: 'free and short' }],
};
const GAP = {
  score: 58,
  summary: 'Strong on SQL and Power BI, thin on data engineering.',
  criteria: [{ name: 'SQL depth', weight: 30, score: 80 }, { name: 'Pipeline tools', weight: 25, score: 30 }, { name: 'Stakeholder work', weight: 20, score: 60 }],
  skills: [
    { skill: 'SQL', have: 'strong', evidence: 'Wrote SQL models over a 40-table warehouse', priority: 'low', howToClose: 'Keep practising window functions' },
    { skill: 'Airflow', have: 'missing', evidence: 'not in resume', priority: 'high', howToClose: 'Build one small DAG' },
  ],
  next: ['Build a dbt project', 'Learn Airflow basics'],
};

const EXPLAINER = {
  topic: 'STAR method',
  oneLiner: 'A four-part way to tell a story about your work so the interviewer can follow it.',
  points: [
    { title: 'Situation', detail: 'One line of context: where and when.' },
    { title: 'Task', detail: 'What you were responsible for.' },
    { title: 'Action', detail: 'The steps you took — the longest part.' },
    { title: 'Result', detail: 'The outcome, with a number if you have one.' },
  ],
  example: 'At Nimbus Retail, reporting took 6 hours a week; I rebuilt the Power BI model and it dropped to 2.',
  tryThis: 'Answer with one example and give the Result with a number.',
  sim: 'partitions',
};

const FEEDBACK = {
  score: 7.5,
  verdict: 'ok',
  good: ['Clear opening and relevant background', 'Mentioned the dashboard result'],
  improve: ['Add one concrete number for the Python analysis', 'Keep it to 90 seconds'],
  modelAnswer: 'I am a data analyst with two years of experience...',
  followUp: 'Which of those dashboards had the biggest business impact?',
};

const ARBEITNOW = {
  data: [
    {
      slug: 'data-analyst-acme', company_name: 'Acme Retail', title: 'Data Analyst',
      description: '<p>We need a Data Analyst with strong SQL and Power BI skills to own reporting.</p>',
      remote: true, url: 'https://example.com/arb/data-analyst', tags: ['Data'], job_types: ['Full Time'],
      location: 'Berlin', created_at: 1766000000,
    },
    {
      slug: 'data-analyst-google', company_name: 'Google', title: 'Data Analyst',
      description: '<p>SQL and dashboarding for the analytics team.</p>',
      remote: false, url: 'https://example.com/arb/data-analyst-google', tags: ['Data'], job_types: ['Full Time'],
      location: 'Bengaluru', created_at: 1766000000,
    },
    {
      slug: 'chef-lisbon', company_name: 'Kitchen Co', title: 'Sous Chef',
      description: '<p>Cooking and menu planning for a busy restaurant.</p>',
      remote: false, url: 'https://example.com/arb/chef', tags: ['Hospitality'], job_types: ['Full Time'],
      location: 'Lisbon', created_at: 1766000000,
    },
  ],
};

const REMOTIVE = {
  jobs: [
    {
      id: 11, url: 'https://example.com/rem/junior-data-analyst', title: 'Junior Data Analyst',
      company_name: 'Beta Labs', candidate_required_location: 'India', tags: ['sql', 'python'],
      publication_date: '2026-12-20T10:00:00', description: 'SQL and Python reporting for the growth team.',
    },
  ],
};

const JOBICY = {
  jobs: [
    {
      id: 22, url: 'https://example.com/job/power-bi-analyst', jobTitle: 'Power BI Analyst',
      companyName: 'Gamma Corp', jobGeo: 'India', jobIndustry: ['Data'], jobType: ['Full-Time'],
      jobDescription: 'Build Power BI dashboards and SQL models.', pubDate: '2026-12-21T00:00:00',
    },
  ],
};

// tiny 0.1s silent wav
function wavB64() {
  const sr = 8000, n = 800;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  return buf.toString('base64');
}

const stub = `(() => {
  const WAV = ${JSON.stringify(wavB64())};
  const origFetch = window.fetch.bind(window);
  const json = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'Content-Type': 'application/json' } });
  window.__apiCalls = [];
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('https://api.sarvam.ai/')) {
      const headers = (init && init.headers) || {};
      window.__apiCalls.push({ url, key: headers['api-subscription-key'] || null });
      if (url.endsWith('/v2/chat/completions')) {
        const body = JSON.parse(init.body);
        const last = body.messages[body.messages.length - 1].content;
        let out = 'OK';
        if (last.includes('Write ONE short practice question')) out = JSON.stringify({ question: 'What is the difference between a view and a materialized view?', hint: 'Think about storage.' });
        else if (last.includes('Grade the answer.')) out = JSON.stringify({ verdict: 'correct', explanation: 'A view is computed on read; a materialized view stores the result.', missing: '' });
        else if (last.includes('Explain the concept they need to understand')) out = JSON.stringify(${JSON.stringify(EXPLAINER)});
        else if (last.includes('Compare the resume with the target')) out = JSON.stringify(${JSON.stringify(GAP)}); else if (last.includes('List the 10-14 most important skills')) out = JSON.stringify(${JSON.stringify(ROLE_REQ)}); else if (last.includes('What is trending for this role in India right now')) out = JSON.stringify(${JSON.stringify(TREND)}); else if (last.includes('Explain the topic behind this question')) out = JSON.stringify(${JSON.stringify(EXPLAINER)}); else if (last.includes("CANDIDATE'S ANSWER:")) { window.__evalCount = (window.__evalCount || 0) + 1; out = JSON.stringify(window.__evalCount === 1 ? Object.assign({}, ${JSON.stringify(FEEDBACK)}, { score: 4.5, verdict: "weak" }) : ${JSON.stringify(FEEDBACK)}); }
        else if (last.includes('Write ') && last.includes('interview questions')) out = JSON.stringify(${JSON.stringify(QUESTIONS)});
        else if (last.includes('Read this resume and summarise')) out = JSON.stringify(${JSON.stringify(PROFILE)});
        return json({ id: 'x', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content: out }, finish_reason: 'stop' }] });
      }
      if (url.endsWith('/speech-to-text')) { (window.__stt = window.__stt || []).push(init.body instanceof FormData ? Array.from(init.body.keys()) : 'not-formdata'); return json({ transcript: 'I have two years of experience building dashboards in Power BI and SQL.' }); }
      if (url.endsWith('/text-to-speech')) { (window.__tts = window.__tts || []).push(JSON.parse(init.body)); return json({ audios: [WAV] }); }
      if (url.endsWith('/v2/systemone')) return json({ answers: { skill: { choice: 's0', probabilities: { s0: 0.9 } }, on_topic: { noul: 0.9 }, evidence: { noul: 0.7 }, quality: { score: 2 } } });
      return new Response('{}', { status: 404 });
    }
    if (url.includes('/.netlify/functions/account')) {
      const action = new URL(url, location.href).searchParams.get('action');
      const st = window.__acct = window.__acct || { users: {}, tokens: {}, data: {} };
      const auth = (init && init.headers && (init.headers.Authorization || init.headers.authorization)) || '';
      const token = auth.replace('Bearer ', '');
      const email = st.tokens[token];
      const body = init && init.body ? JSON.parse(init.body) : {};
      const jerr = (obj, code) => new Response(JSON.stringify(obj), { status: code, headers: { 'Content-Type': 'application/json' } });
      if (action === 'signup' || action === 'login') {
        const e = String(body.email || '').toLowerCase();
        if (action === 'signup') { if (st.users[e]) return jerr({ error: 'exists' }, 409); st.users[e] = body.password; }
        else if (st.users[e] !== body.password) return jerr({ error: 'Wrong password.' }, 401);
        const t = 'tok_' + Math.random().toString(36).slice(2);
        st.tokens[t] = e;
        return json({ token: t, email: e });
      }
      if (!email) return jerr({ error: 'Not signed in.' }, 401);
      if (action === 'save') { st.data[email] = body.docs || []; return json({ ok: true, saved: (body.docs || []).length }); }
      if (action === 'load') return json({ docs: st.data[email] || [] });
      if (action === 'logout') { delete st.tokens[token]; return json({ ok: true }); }
      return jerr({ error: 'unknown' }, 400);
    }
    if (url.includes('arbeitnow.com')) return json(${JSON.stringify(ARBEITNOW)});
    if (url.includes('remotive.com')) return json(${JSON.stringify(REMOTIVE)});
    if (url.includes('jobicy.com')) return json(${JSON.stringify(JOBICY)});
    return origFetch(input, init);
  };
})();`;

(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    protocolTimeout: 120000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const page = await browser.newPage();
  page.on('dialog', (d) => d.accept());
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(stub);

  page.on('console', (m) => consoleMsgs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => consoleMsgs.push('PAGEERROR: ' + e.message));
  page.on('requestfailed', (r) => consoleMsgs.push('REQFAIL: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));

  const log = (...a) => console.log(...a);
  const shot = async (name) => { await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tap = async (sel) => {
    await page.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
    await sleep(120);
    await page.click(sel);
  };

  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#home-checklist li');
  log('HOME checklist items:', await page.$$eval('#home-checklist li', (els) => els.length));
  await shot('01-home-empty');

  // ---- settings: key ----
  await openTab(page, 'settings');
  await page.type('#api-key', 'sk_test_stub_key');
  await tap('[data-act="test-key"]');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Key works'), { timeout: 15000 });
  log('test-key toast:', await page.$eval('#toast', (e) => e.textContent));
  await tap('[data-act="save-key"]');
  await sleep(200);
  await shot('02-settings');

  // ---- resume ----
  await openTab(page, 'resume');
  await page.type('#resume-text', RESUME);
  await tap('[data-act="analyse"]');
  await page.waitForSelector('#profile-card:not([hidden])', { timeout: 15000 });
  log('profile chips:', await page.$$eval('#profile-card .chip', (els) => els.map((e) => e.textContent).join(' | ')));
  await shot('03-resume-profile');

  // ---- jobs ----
  await openTab(page, 'jobs');
  await tap('[data-act="find-jobs"]');
  await page.waitForSelector('.job', { timeout: 20000 });
  const jobTitles = await page.$$eval('.job h3', (els) => els.map((e) => e.textContent));
  log('JOB TITLES:', JSON.stringify(jobTitles));
  log('jobs meta:', await page.$eval('#jobs-meta', (e) => e.textContent));
  log('official links:', await page.$$eval('#jobs-links a', (els) => els.map((e) => e.textContent + ' -> ' + e.href).join('\n   ')));
  log('jobs-err hidden?', await page.$eval('#jobs-err', (e) => e.hidden));
  await shot('04-jobs');

  // ---- practice: pick job ----
  await tap('.job [data-act="practice-job"]');
  await page.waitForFunction(() => !document.querySelector('#tab-practice').hidden, { timeout: 5000 });
  log('prefilled role:', await page.$eval('#p-role', (e) => e.value), '| company:', await page.$eval('#p-company', (e) => e.value), '| jd len:', await page.$eval('#p-jd', (e) => e.value.length));
  await shot('05-practice-setup');

  await tap('[data-act="start-practice"]');
  await page.waitForSelector('.qtext', { timeout: 15000 });
  log('question 1:', await page.$eval('.qtext', (e) => e.textContent));
  await sleep(500);
  await shot('06-question');

  // voice path: record with the fake microphone, stop, expect the stub transcript in the textarea
  await tap('#btn-mic');
  await sleep(2200);
  log('mic button while recording:', await page.$eval('#btn-mic', (e) => e.textContent), '|', await page.$eval('#mic-status', (e) => e.textContent));
  await tap('#btn-mic');
  await page.waitForFunction(() => document.querySelector('#p-answer').value.includes('Power BI'), { timeout: 15000 });
  log('textarea after recording:', (await page.$eval('#p-answer', (e) => e.value)).slice(0, 120));
  log('STT form fields:', JSON.stringify(await page.evaluate(() => window.__stt)));
  log('TTS body:', JSON.stringify(await page.evaluate(() => window.__tts && window.__tts[0])));
  await shot('06b-recorded');

  // answer all 3 questions
  for (let i = 1; i <= 3; i++) {
    await page.type('#p-answer', 'I built twelve Power BI dashboards at Nimbus Retail and cut weekly reporting time by sixty percent.');
    await tap('[data-act="submit-answer"]');
    await page.waitForSelector('.fbcard', { timeout: 15000 });
    log('feedback score q' + i + ':', await page.$eval('.fbcard .score', (e) => e.textContent));
    if (i === 1) {
      await shot('07-feedback');
      log('explain button visible:', await page.$eval('[data-act="explain"]', (e) => e.textContent));
      await tap('[data-act="explain"]');
      await page.waitForSelector('.explainer', { timeout: 15000 });
      log('explainer topic:', await page.$eval('.explainer h3', (e) => e.textContent));
      log('explainer points:', await page.$$eval('.exp-points li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' || ')));
      log('explain button gone after explain:', (await page.$('[data-act="explain"]')) === null);
      await sleep(300);
      await shot('07b-explainer-start');
      await sleep(2600);
      await shot('07c-explainer-done');
      const anim = await page.evaluate(() => {
        const el = document.querySelector('.exp-points li');
        const dot = document.querySelector('.exp-dot');
        return { liOpacity: getComputedStyle(el).opacity, dotTransform: getComputedStyle(dot).transform, dotOpacity: getComputedStyle(dot).opacity };
      });
      log('after animation:', JSON.stringify(anim));
      await tap('[data-act="replay-explainer"]');
      await sleep(200);
      log('after replay, first point opacity (should be <1 while replaying):', await page.evaluate(() => getComputedStyle(document.querySelector('.exp-points li')).opacity));
      await sleep(2600);
    }
    await tap('[data-act="next-q"]');
    await sleep(300);
  }
  await page.waitForFunction(() => document.body.textContent.includes('Interview over'), { timeout: 10000 });
  log('DONE screen present');
  await shot('08-done');

  // ---- home after ----
  await openTab(page, 'home');
  await sleep(300);
  log('home stats:', await page.$eval('#home-stats', (e) => e.textContent.replace(/\s+/g, ' ').trim()));
  log('home history:', await page.$eval('#home-history', (e) => e.textContent.replace(/\s+/g, ' ').trim()).then((s) => s.slice(0, 120)));
  await shot('09-home-after');

  // ---- targets + gap analysis (SQLite) ----
  await openTab(page, 'targets');
  await page.type('#t-role', 'Data Analyst');
  await page.type('#t-companies', 'Google, Databricks');
  await page.type('#t-pmin', '12');
  await page.type('#t-pmax', '25');
  await page.type('#t-loc', 'Bengaluru');
  await tap('[data-act="save-target"]');
  await page.waitForSelector('.target', { timeout: 15000 });
  log('targets saved:', await page.$$eval('.target h3', (els) => els.map((e) => e.textContent)));
  await page.$eval('[data-act="gap"]', (e) => e.scrollIntoView({ block: 'center' }));
  await sleep(150);
  log('after scroll — at point:', await page.evaluate(() => { const e = document.querySelector('[data-act="gap"]'); const r = e.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return JSON.stringify({ y: Math.round(r.y), el: el ? el.tagName + '.' + el.className : null, vh: window.innerHeight }); }));
  await page.evaluate(() => document.querySelector('[data-act="gap"]').click());
  await sleep(800);
  log('after el.click() — toast:', await page.$eval('#toast', (t) => t.textContent), '| busy hidden:', await page.$eval('#busy', (b) => b.hidden));
  log('after gap click — toast:', await page.$eval('#toast', (t) => t.textContent), '| busy hidden:', await page.$eval('#busy', (b) => b.hidden));
  try { await page.waitForSelector('.gapreport', { timeout: 30000 }); } catch (e) { log('NO GAPREPORT. toast:', await page.$eval('#toast', (t) => t.textContent)); throw e; }
  log('gap score:', await page.$eval('.gapscore b', (e) => e.textContent));
  log('gap criteria:', await page.$$eval('.crit li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));
  log('gap skills:', await page.$$eval('.skilllist li', (els) => els.map((e) => e.className + ':' + e.querySelector('b').textContent).join(', ')));
  await shot('10-targets-gap');

  // ---- skill ranking + skill practice (quiz) ----
  log('skill ranking rows:', await page.$$eval('.ranklist li', (els) => els.map((e) => e.querySelector('.rname').textContent + '=' + e.querySelector('b').textContent).join(', ')));
  await page.$eval('[data-act="quiz"]', (e) => e.scrollIntoView({ block: 'center' }));
  await sleep(150);
  await page.evaluate(() => document.querySelector('[data-act="quiz"]').click());
  await page.waitForSelector('.quizcard .qtext', { timeout: 15000 });
  log('quiz question:', await page.$eval('.quizcard .qtext', (e) => e.textContent));
  await page.type('#quiz-answer', 'A view runs its query every time; a materialized view stores the result.');
  await tap('[data-act="quiz-submit"]');
  await page.waitForFunction(() => document.querySelector('.quizcard') && document.querySelector('.quizcard').textContent.includes('Skill score'), { timeout: 15000 });
  log('quiz result:', await page.$eval('.quizcard', (e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 160)));
  log('skill docs:', await page.evaluate(() => DB.all('skills:').map((d) => ({ target: d.target_id, items: Object.keys(d.items).length, first: Object.values(d.items)[0] })).slice(0, 2)));
  await shot('12-skill-quiz');
  log('docdb counts:', await page.evaluate(() => ({
    targets: DB.all('target:').length,
    gaps: DB.all('gap:').length,
    stateDoc: !!DB.get('state'),
  })));
  log('db ready:', await page.evaluate(() => DB.isReady()));

  // ---- reload: state persists + SW ----
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#home-checklist li');
  log('after reload stats:', await page.$eval('#home-stats', (e) => e.textContent.replace(/\s+/g, ' ').trim()));
  log('after reload — targets in docdb:', await page.evaluate(() => DB.all('target:').map((d) => d.role + ' / ' + d.company)));
  await openTab(page, 'jobs');
  await sleep(200);
  log('jobs chips:', await page.$$eval('#jobs-chips .chipbtn', (els) => els.map((e) => e.textContent).join(' | ')));
  log('target badges:', await page.$$eval('.pill.tgt', (els) => els.length));
  log('-> shot 11');
  await shot('11-jobs-targets');
  log('-> shot done, checking sw');

  const sw = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'no-sw-api';
    const regs = await navigator.serviceWorker.getRegistrations();
    if (!regs.length) return 'no-registrations';
    const r = regs[0];
    return JSON.stringify({ active: !!r.active, installing: !!r.installing, waiting: !!r.waiting, scope: r.scope, controller: !!navigator.serviceWorker.controller });
  });
  log('service worker:', sw);
  log('-> sw done');
  const manifest = await page.evaluate(async () => {
    const r = await fetch('manifest.webmanifest');
    const j = await r.json();
    return { status: r.status, name: j.name, icons: j.icons.length };
  });
  log('manifest:', JSON.stringify(manifest));
  log('api calls seen (stub):', await page.evaluate(() => window.__apiCalls.length), '| key header sent:', await page.evaluate(() => (window.__apiCalls[0] || {}).key));

  // ---- account: sign up, upload, sign out, sign in, download ----
  await openTab(page, 'settings');
  await sleep(200);
  await page.type('#acct-email', 'hardik@example.com');
  await page.type('#acct-password', 'secret123');
  await tap('[data-act="acct-signup"]');
  await page.waitForFunction(() => document.querySelector('#account-body').textContent.includes('Signed in as'), { timeout: 10000 });
  log('signed up:', (await page.$eval('#account-body', (e) => e.textContent.replace(/\s+/g, ' ').trim())).slice(0, 60));
  await tap('[data-act="acct-upload"]');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Uploaded'), { timeout: 10000 });
  log('upload toast:', await page.$eval('#toast', (e) => e.textContent));
  log('uploaded state doc resumeText scrubbed:', await page.evaluate(() => {
    const docs = (window.__acct && window.__acct.data && window.__acct.data['hardik@example.com']) || [];
    const st = docs.find((d) => d._id === 'state');
    const t = st && st.data ? st.data.resumeText : '';
    return JSON.stringify({ hasEmail: /@/.test(t), hasPhone: /90000/.test(t), hasName: /HARDIK SINGH/.test(t), keepsSQL: /SQL/.test(t), len: t.length });
  }));
  await tap('[data-act="acct-signout"]');
  await page.waitForSelector('[data-act="acct-signin"]', { timeout: 10000 });
  log('signed out -> form back:', await page.$eval('#account-body', (e) => e.textContent.includes('Create account')));
  await page.type('#acct-email', 'hardik@example.com');
  await page.type('#acct-password', 'secret123');
  await tap('[data-act="acct-signin"]');
  await page.waitForFunction(() => document.querySelector('#account-body').textContent.includes('Signed in as'), { timeout: 10000 });
  log('signed back in:', await page.$eval('#account-body strong', (e) => e.textContent));
  await tap('[data-act="acct-download"]');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Restored'), { timeout: 10000 });
  log('download toast:', await page.$eval('#toast', (e) => e.textContent));
  await sleep(1500);
  await page.waitForSelector('#home-checklist li', { timeout: 10000 });
  log('after restore reload — targets still there:', await page.evaluate(() => DB.all('target:').length));

  log('--- console messages (' + consoleMsgs.length + ') ---');
  consoleMsgs.forEach((m) => log(m));
  const bad = consoleMsgs.filter((m) => /^(error|PAGEERROR|REQFAIL)/.test(m) && !/blob:|ERR_ABORTED/.test(m));

  await browser.close();
  if (bad.length) throw new Error(bad.length + ' console or network error(s)');
})().catch((e) => {
  console.error('TEST FAILED:', e.message);
  console.log('--- console before failure ---');
  consoleMsgs.forEach((m) => console.log(m));
  process.exit(1);
});
