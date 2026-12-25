const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/local/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  await p.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await p.goto('http://localhost:8765/prep.html', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 500));
  for (const t of ['resume', 'jobs', 'targets', 'practice', 'settings']) {
    await p.click('.tab[data-tab="' + t + '"]');
    await new Promise(r => setTimeout(r, 250));
    const vis = await p.evaluate((t) => !document.querySelector('#tab-' + t).hidden, t);
    console.log('tab', t, 'visible:', vis);
    await p.screenshot({ path: '/scratch/work/shots/50-d-' + t + '.png' });
  }
  console.log('console errors:', errs.length, errs.slice(0, 5));
  await b.close();
})();
