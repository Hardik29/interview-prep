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
/* Creates an account through the real form and waits for the app to open. */
let people = 0;
async function signUp(page, email = 'person' + process.pid + '-' + (++people) + '@example.com', password = 'secret123') {
  await page.waitForSelector('#gate:not([hidden]) #auth-form');
  await page.evaluate(() => { if (authMode !== 'signup') setAuthMode('signup'); });
  await page.type('#auth-email', email);
  await page.type('#auth-password', password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.$eval('#auth-submit', (e) => e.click())]);
  await page.waitForFunction(() => DB.isReady() && !document.body.classList.contains('gated'));
  return { email, password };
}
module.exports = { CHROME, BASE, SHOTS, openTab, signUp };
