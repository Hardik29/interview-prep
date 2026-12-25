/* Shared by the functions in api/: reads the request, writes the reply, checks the session. */
const { getStore } = require('./store.js');

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: typeof obj === 'string' ? obj : JSON.stringify(obj),
});

const MAX_BODY = 6 * 1024 * 1024;
async function readBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return null;
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) return undefined;
    chunks.push(c);
  }
  return chunks.length ? Buffer.concat(chunks) : null;
}

/* Turns handle({ method, headers, query, body }) into a Vercel (Node) function. */
function serve(handle) {
  const fn = async (req, res) => {
    let out;
    try {
      const body = await readBody(req);
      out = body === undefined ? json(413, { error: 'The request is too large.' })
        : await handle({ method: req.method, headers: req.headers, query: Object.fromEntries(new URL(req.url, 'http://localhost').searchParams), body });
    } catch (e) {
      console.error(e);                       // details stay in the server log
      out = json(500, { error: 'The server had a problem. Try again shortly.' });
    }
    res.writeHead(out.statusCode, out.headers).end(out.body);
  };
  fn.config = { api: { bodyParser: false } };  // api/sarvam.js forwards raw files
  return fn;
}

/* The signed-in account for this request, or null. */
async function sessionFor(headers) {
  const auth = headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const store = getStore();
  if (!store || !/^[a-f0-9]{48}$/.test(token)) return null;
  const s = await store.get('session:' + token);
  return s && s.email ? { email: s.email, token } : null;
}

module.exports = { json, serve, sessionFor };
