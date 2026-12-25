const puppeteer = require('puppeteer-core');
const fs = require('fs');

const STATE = {
  apiKey: 'sk_test', language: 'en-IN', voice: 'female', autospeak: false,
  resumeText: 'x'.repeat(120), profile: null, jobs: [], jobsAt: 0, history: [], targets: [], gaps: [],
  practiceDraft: { role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', count: 3 },
  practice: {
    id: 's1', startedAt: 1, role: 'Data Analyst', company: 'Acme', jd: '', round: 'Mixed', lang: 'en-IN',
    questions: [{ q: 'How do you handle skewed partitions?', type: 'technical', why: 'x' }],
    idx: 0, phase: 'feedback', draft: '',
    answers: [{ qIndex: 0, text: 'ans', feedback: { score: 4.5, verdict: 'weak', good: ['a'], improve: ['b'], modelAnswer: 'm', followUp: 'f' } }],
    explainer: {
      qIndex: 0, topic: 'Partitioning & skew', oneLiner: 'How rows are split across partitions, and why skew slows a job down.',
      points: [
        { title: 'Partition', detail: 'A slice of the data that one task reads.' },
        { title: 'Skew', detail: 'One partition gets most of the rows — one task does all the work.' },
        { title: 'Salting', detail: 'Add a random suffix to the key so rows spread evenly.' },
        { title: 'Result', detail: 'All tasks finish together instead of waiting for one.' },
      ],
      example: 'A 10M-row join keyed on "country" sends 40% of rows to the India partition.',
      tryThis: 'Mention skew and salting whenever you talk about partitioning.',
      sim: 'partitions',
    },
  },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = '/scratch/work/sim-frames';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('http://localhost:8765/', { waitUntil: 'networkidle0' });
  await page.evaluate((st) => DB.kvSet('state', st), STATE);
  await page.goto('http://localhost:8765/?t=1#practice', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.explainer .sim');
  const box = await page.evaluate(() => {
    const r = document.querySelector('.explainer .sim').getBoundingClientRect();
    return { x: Math.max(0, Math.floor(r.left + window.scrollX) - 4), y: Math.max(0, Math.floor(r.top + window.scrollY) - 4), width: Math.ceil(r.width) + 8, height: Math.ceil(r.height) + 8 };
  });
  console.log('sim box', JSON.stringify(box));
  for (let i = 0; i < 34; i++) {
    await page.screenshot({ path: OUT + '/f' + String(i).padStart(2, '0') + '.png', clip: box });
    await sleep(110);
  }
  console.log('frames done');
  await browser.close();
})();
