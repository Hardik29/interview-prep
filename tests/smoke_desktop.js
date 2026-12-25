/* Every section at phone, tablet and desktop width: visible, no sideways scroll, no console errors, named controls. */
const puppeteer = require('puppeteer-core');
const { CHROME, BASE, SHOTS, openTab, signUp } = require('./env.js');
const TABS = ['home', 'practice', 'targets', 'skills', 'resume', 'jobs', 'studio', 'history', 'sarvam', 'settings'];
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const problems = [];
  await Promise.all([[320, 700], [768, 1024], [1280, 900]].map(async ([width, height]) => {
    const p = await (await b.createBrowserContext()).newPage();
    p.on('console', (m) => { if (m.type() === 'error') problems.push(width + ' console: ' + m.text()); });
    p.on('pageerror', (e) => problems.push(width + ' page: ' + e.message));
    await p.setViewport({ width, height });
    await p.goto(BASE + 'prep.html', { waitUntil: 'networkidle0' });
    await p.waitForSelector('#gate:not([hidden])');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) problems.push(width + ' sign-in: page is ' + over + 'px too wide');
    await p.screenshot({ path: SHOTS + '/smoke-' + width + '-gate.png', fullPage: true });
    await signUp(p);
    await p.waitForSelector('#home-checklist li');
    for (const t of TABS) {
      await openTab(p, t);
      const r = await p.evaluate((t) => {
        const panel = document.querySelector('#tab-' + t);
        const seen = (e) => e.offsetParent && !e.closest('details:not([open]) > :not(summary)');
        return {
          visible: !panel.hidden && !!panel.querySelector('h1'), over: document.documentElement.scrollWidth - innerWidth,
          unnamed: [...panel.querySelectorAll('input,select,textarea,button')].filter((e) => seen(e) && !(e.textContent.trim() || e.getAttribute('aria-label') || (e.labels && e.labels.length))).map((e) => e.id || e.outerHTML.slice(0, 60)),
          small: [...panel.querySelectorAll('button,select,a.btn')].filter((e) => seen(e) && e.getBoundingClientRect().height < 43.5).map((e) => e.outerHTML.slice(0, 60)),
        };
      }, t);
      if (!r.visible) problems.push(width + ' ' + t + ': not visible');
      if (r.over > 0) problems.push(width + ' ' + t + ': page is ' + r.over + 'px too wide');
      if (r.unnamed.length) problems.push(width + ' ' + t + ': control without a name: ' + r.unnamed.join(', '));
      if (r.small.length) problems.push(width + ' ' + t + ': small target: ' + r.small.join(', '));
      await p.screenshot({ path: SHOTS + '/smoke-' + width + '-' + t + '.png' });
    }
  }));
  await b.close();
  console.log(problems.length ? problems.join('\n') : 'All ' + TABS.length + ' sections pass at 3 widths.');
  process.exit(problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
