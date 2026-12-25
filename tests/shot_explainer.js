const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:8765/';

const STATE = {
  apiKey: 'sk_test', language: 'en-IN', voice: 'female', autospeak: false,
  resumeText: 'x'.repeat(120),
  profile: { headline: 'Data analyst', yearsExperience: 2, roles: ['Data Analyst'], skills: ['SQL'], strengths: [], gaps: [], queries: ['data analyst'] },
  jobs: [], jobsAt: 0, history: [],
  practiceDraft: { role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', count: 3 },
  practice: {
    id: 's1', startedAt: Date.now(), role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', lang: 'en-IN',
    questions: [{ q: 'Tell me about yourself.', type: 'hr', why: 'Opening answer.' }],
    idx: 0, phase: 'feedback', draft: 'I am a data analyst.',
    answers: [{ qIndex: 0, text: 'I am a data analyst with two years of experience.', feedback: { score: 4.5, verdict: 'weak', good: ['Relevant background'], improve: ['No concrete example', 'No result'], modelAnswer: '...', followUp: 'Which project are you proudest of?' } }],
    explainer: {
      qIndex: 0,
      topic: 'STAR method',
      oneLiner: 'A four-part way to tell a story about your work so the interviewer can follow it.',
      points: [
        { title: 'Situation', detail: 'One line of context: where and when.' },
        { title: 'Task', detail: 'What you were responsible for.' },
        { title: 'Action', detail: 'The steps you took — the longest part.' },
        { title: 'Result', detail: 'The outcome, with a number if you have one.' },
      ],
      example: 'At Nimbus Retail, weekly reporting took 6 hours; I rebuilt the Power BI model and it dropped to 2.',
      tryThis: 'Answer with one example and give the Result with a number.',
    },
  },
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate((st) => localStorage.setItem('interviewprep.v1', JSON.stringify(st)), STATE);
  await page.goto(BASE + '?t=1#practice', { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.querySelector('.explainer').scrollIntoView({ block: 'start' }));
  await new Promise((r) => setTimeout(r, 350));
  await page.screenshot({ path: '/scratch/work/shots/10-explainer-mid.png' });
  await new Promise((r) => setTimeout(r, 3000));
  await page.screenshot({ path: '/scratch/work/shots/11-explainer-end.png' });
  console.log('done');
  await browser.close();
})();
