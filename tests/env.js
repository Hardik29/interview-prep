/* Shared settings for the browser tests. Override with CHROME, BASE and SHOTS. */
const fs = require('fs');
const path = require('path');
const CHROME = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/local/bin/chromium'].find((p) => fs.existsSync(p));
const BASE = process.env.BASE || 'http://localhost:8080/';
const SHOTS = process.env.SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
/* Opens a section, through the More sheet on a phone when needed. */
async function openTab(page, name) {
  await page.evaluate((n) => {
    const b = document.querySelector('.tab[data-tab="' + n + '"]');
    if (getComputedStyle(b).display === 'none') document.querySelector('#btn-more').click();
    if (getComputedStyle(b).display === 'none') throw new Error('Section not reachable: ' + n);
    b.click();
  }, name);
}
module.exports = { CHROME, BASE, SHOTS, openTab };
