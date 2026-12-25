/* Local server: static files plus the functions in api/. No packages needed.
   Usage: npm run dev   (PORT=8080 by default)
   Local accounts are kept in .local/accounts.json. The browser tests keep them in memory. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { useStore, localStore } = require('../server/store.js');
const API = { '/api/account': require('../api/account.js'), '/api/jobs': require('../api/jobs.js'), '/api/sarvam': require('../api/sarvam.js') };

const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const HIDDEN = /(^|\/)(\.[^/]*|node_modules|netlify|api|server|scripts|tests)(\/|$)/;

function serve(port, accountFile) {
  useStore(localStore(accountFile));
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (API[url.pathname]) { await API[url.pathname](req, res); return; }
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      const file = path.resolve(ROOT, rel);
      if (HIDDEN.test(rel.replace(/\\/g, '/')) || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (e) { if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  return new Promise((resolve, reject) => server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server)));
}

module.exports = { serve };
if (require.main === module) {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch (e) { /* no .env file */ }
  serve(Number(process.env.PORT) || 8080, path.join(ROOT, '.local', 'accounts.json')).then((s) => console.log('Interview Prep: http://localhost:' + s.address().port), (e) => { console.error(e.message); process.exit(1); });
}
