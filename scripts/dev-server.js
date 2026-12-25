/* Local server: static files plus the Sarvam server function. No packages needed.
   Usage: npm run dev   (PORT=8080 by default)
   Account sync needs Netlify Blobs, so it works only on Netlify or with "netlify dev". */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handler } = require('../netlify/functions/sarvam.js');

const ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const HIDDEN = /(^|\/)(\.[^/]*|node_modules|netlify|scripts|tests)(\/|$)/;

function serve(port) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname === '/.netlify/functions/sarvam') {
        const chunks = [];
        let size = 0;
        for await (const c of req) { size += c.length; if (size > 6 * 1024 * 1024) { res.writeHead(413).end(); req.destroy(); return; } chunks.push(c); }
        const r = await handler({ httpMethod: req.method, headers: req.headers, queryStringParameters: Object.fromEntries(url.searchParams), body: chunks.length ? Buffer.concat(chunks).toString('base64') : null, isBase64Encoded: true });
        res.writeHead(r.statusCode, r.headers).end(r.body);
        return;
      }
      if (url.pathname.startsWith('/.netlify/functions/')) { res.writeHead(501, { 'Content-Type': 'application/json' }).end('{"error":"This function runs only on Netlify."}'); return; }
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
if (require.main === module) serve(Number(process.env.PORT) || 8080).then((s) => console.log('Interview Prep: http://localhost:' + s.address().port), (e) => { console.error(e.message); process.exit(1); });
