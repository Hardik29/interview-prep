const puppeteer = require('puppeteer-core');
const fs = require('fs');

const STATE = {
  apiKey: 'sk_test', language: 'en-IN', voice: 'female', autospeak: false,
  resumeText: 'x'.repeat(120),
  profile: { headline: 'Data analyst', yearsExperience: 2, roles: ['Data Analyst'], skills: ['SQL'], strengths: [], gaps: [], queries: ['data analyst'] },
  jobs: [], jobsAt: 0, history: [], targets: [], gaps: [],
  practiceDraft: { role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', count: 3 },
  practice: {
    id: 's1', startedAt: 1, role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', lang: 'en-IN',
    questions: [{ q: 'Tell me about yourself.', type: 'hr', why: 'Opening answer.' }],
    idx: 0, phase: 'feedback', draft: '',
    answers: [{ qIndex: 0, text: 'I am a data analyst with two years of experience.', feedback: { score: 4.5, verdict: 'weak', good: ['Relevant background'], improve: ['No concrete example'], modelAnswer: 'A model answer.', followUp: 'Which project are you proudest of?' } }],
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = '/scratch/work/motion-frames';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('http://localhost:8765/', { waitUntil: 'networkidle0' });
  await page.evaluate((st) => DB.kvSet('state', st), STATE);
  await page.goto('http://localhost:8765/?t=1#practice', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.explainer');
  const box = await page.evaluate(() => {
    const r = document.querySelector('.explainer').getBoundingClientRect();
    return { x: Math.max(0, Math.floor(r.left + window.scrollX) - 6), y: Math.max(0, Math.floor(r.top + window.scrollY) - 6), width: Math.ceil(r.width) + 12, height: Math.ceil(r.height) + 12 };
  });
  console.log('explainer box', JSON.stringify(box));
  const clip = { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 620) };
  const frames = [];
  for (let i = 0; i < 30; i++) {
    const file = OUT + '/f' + String(i).padStart(2, '0') + '.png';
    await page.screenshot({ path: file, clip });
    frames.push(file);
    await sleep(110);
  }
  console.log('frames', frames.length);
  await browser.close();
})();
