/* Checks every script and copies the site to dist/. There is nothing to compile. */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const FILES = ['index.html', 'prep.html', 'styles.css', 'app.js', 'db.js', 'manifest.webmanifest', 'sw.js', 'js', 'data', 'icons'];

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const local = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1].split('?')[0]);
const missing = local.filter((f) => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) { console.error('index.html links to missing files: ' + missing.join(', ')); process.exit(1); }

const scripts = local.filter((f) => f.endsWith('.js'))
  .concat(fs.readdirSync(path.join(ROOT, 'netlify/functions')).filter((f) => f.endsWith('.js')).map((f) => 'netlify/functions/' + f));
scripts.forEach((f) => execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'inherit' }));

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
FILES.forEach((f) => fs.cpSync(path.join(ROOT, f), path.join(DIST, f), { recursive: true }));
console.log('Built dist/ (' + scripts.length + ' scripts checked, ' + new Set(local).size + ' linked files found).');
