const { getStore, connectLambda } = require('@netlify/blobs');
const { randomBytes, pbkdf2Sync, timingSafeEqual } = require('node:crypto');

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(obj),
});

function hashPassword(password, salt) {
  return pbkdf2Sync(String(password), String(salt), 100000, 32, 'sha256').toString('hex');
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

exports.handler = async (event) => {
  try {
    connectLambda(event);   // Lambda-compat mode: load the Blobs credentials Netlify provides
  const qs = event.queryStringParameters || {};
  const action = qs.action || 'status';

  if (action === 'status') {
    return json(200, { ok: true, service: 'account', time: new Date().toISOString() });
  }

  if (action === 'selftest' && (event.queryStringParameters || {}).debug === '1') {
    const t = getStore('data');
    await t.setJSON('selftest', { at: Date.now() });
    const back = await t.get('selftest', { type: 'json' });
    return json(200, { ok: !!back, blob: back });
  }

  let body = {};
  try { body = event.body ? JSON.parse(event.body) : {}; } catch (e) { body = {}; }

  const users = getStore('users');
  const sessions = getStore('sessions');
  const data = getStore('data');

  if (event.httpMethod === 'POST' && (action === 'signup' || action === 'login')) {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!EMAIL_RE.test(email)) return json(400, { error: 'Enter a valid email address.' });
    if (password.length < 6) return json(400, { error: 'Password must be at least 6 characters.' });

    const key = 'u:' + email;
    const existing = await users.get(key, { type: 'json' });

    if (action === 'signup') {
      if (existing) return json(409, { error: 'An account with this email already exists — sign in instead.' });
      const salt = randomBytes(16).toString('hex');
      await users.setJSON(key, { email, salt, hash: hashPassword(password, salt), createdAt: Date.now() });
    } else {
      if (!existing) return json(404, { error: 'No account with this email yet — create one first.' });
      const a = Buffer.from(hashPassword(password, existing.salt), 'hex');
      const b = Buffer.from(String(existing.hash || ''), 'hex');
      if (a.length !== b.length || !timingSafeEqual(a, b)) return json(401, { error: 'Wrong password.' });
    }

    const token = randomBytes(24).toString('hex');
    await sessions.setJSON('s:' + token, { email, at: Date.now() });
    return json(200, { token, email });
  }

  const headers = event.headers || {};
  const auth = headers.authorization || headers.Authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const session = token ? await sessions.get('s:' + token, { type: 'json' }) : null;
  if (!session || !session.email) return json(401, { error: 'Not signed in.' });
  const email = session.email;

  if (action === 'logout' && event.httpMethod === 'POST') {
    await sessions.delete('s:' + token);
    return json(200, { ok: true });
  }

  if (action === 'save' && event.httpMethod === 'POST') {
    const docs = Array.isArray(body.docs) ? body.docs : [];
    if (docs.length > 2000) return json(413, { error: 'Too much data to sync.' });
    await data.setJSON('d:' + email, { docs, savedAt: Date.now() });
    return json(200, { ok: true, saved: docs.length });
  }

  if (action === 'load') {
    const d = await data.get('d:' + email, { type: 'json' });
    return json(200, { docs: (d && d.docs) || [], savedAt: (d && d.savedAt) || 0 });
  }

  return json(400, { error: 'Unknown action.' });
  } catch (e) {
    const payload = { error: 'server', message: String((e && e.message) || e), stack: String((e && e.stack) || '').slice(0, 800) };
    if ((event.queryStringParameters || {}).debug === '1') return json(200, payload);
    return json(500, payload);
  }
};
