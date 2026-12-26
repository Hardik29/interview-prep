/* Accounts: sign up, sign in, the user's Sarvam key, and one saved copy of their documents. */
const { randomBytes, pbkdf2, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { getStore } = require('../server/store.js');
const { json, serve, sessionFor } = require('../server/http.js');
const { encrypt, decrypt } = require('../server/secret.js');
const { DEMO, demoOn, isDemo } = require('../server/demo.js');

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SESSION_SECONDS = 30 * 24 * 3600;
const LOCK_SECONDS = 15 * 60;
const MAX_FAILS = 8;
const derive = promisify(pbkdf2);
const hashPassword = async (password, salt) => (await derive(password, salt, 100000, 32, 'sha256')).toString('hex');

async function handle({ method, headers, query, body }) {
  const store = getStore();
  if (!store) return json(503, { error: 'Sign-in is not set up on this site yet. The owner needs to connect account storage.' });
  const action = query.action || '';
  const post = method === 'POST';
  let data = {};
  try { data = (body && JSON.parse(body.toString('utf8'))) || {}; } catch (e) { return json(400, { error: 'Bad request.' }); }

  if (post && (action === 'signup' || action === 'login')) {
    const email = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '');
    if (!EMAIL_RE.test(email) || email.length > 200) return json(400, { error: 'Enter a valid email address.' });
    if (password.length > 200) return json(400, { error: 'Use a shorter password.' });
    if (isDemo(email)) {
      if (action === 'signup') return json(409, { error: 'This is the shared test account. Sign in with it, or use your own email.' });
      if (!demoOn()) return json(401, { error: 'The test account is switched off. Create your own account.' });
      if (password !== DEMO.password) return json(401, { error: 'Wrong email or password.' });   // public password: no lockout, or one visitor could block all
      const token = randomBytes(24).toString('hex');
      await store.set('session:' + token, { email }, 24 * 3600);
      return json(200, { token, email, demo: true });
    }
    const existing = await store.get('user:' + email);

    if (action === 'signup') {
      if (password.length < 8) return json(400, { error: 'Use a password with at least 8 characters.' });
      if (existing) return json(409, { error: 'An account with this email already exists. Sign in instead.' });
      const salt = randomBytes(16).toString('hex');
      await store.set('user:' + email, { email, salt, hash: await hashPassword(password, salt), createdAt: Date.now() });
    } else {
      const failKey = 'fails:' + email;
      const fails = (await store.get(failKey)) || 0;
      if (fails >= MAX_FAILS) return json(429, { error: 'Too many wrong passwords. Wait 15 minutes and try again.' });
      const given = Buffer.from(await hashPassword(password, existing ? existing.salt : 'no-account'), 'hex');
      const saved = Buffer.from(existing ? existing.hash : '', 'hex');
      if (given.length !== saved.length || !timingSafeEqual(given, saved)) {
        await store.set(failKey, fails + 1, LOCK_SECONDS);
        return json(401, { error: 'Wrong email or password.' });
      }
      await store.del(failKey);
    }
    const token = randomBytes(24).toString('hex');
    await store.set('session:' + token, { email }, SESSION_SECONDS);
    return json(200, { token, email });
  }

  const session = await sessionFor(headers);
  if (!session) return json(401, { error: 'Not signed in.' });

  if (action === 'me') return json(200, { email: session.email });
  if (action === 'logout' && post) { await store.del('session:' + session.token); return json(200, { ok: true }); }
  if (isDemo(session.email)) {                 // many people share it: nothing is saved for it, and its key is never sent out
    if (action === 'key' && !post) return json(200, { apiKey: '', demo: true });
    return json(403, { error: 'The test account cannot save anything on the server. Create your own account for that.' });
  }
  if (action === 'key') {
    const at = 'key:' + session.email;
    if (!post) { const saved = await store.get(at); return json(200, { apiKey: saved ? decrypt(saved.enc, session.email) : '' }); }
    const apiKey = data.apiKey;
    if (apiKey === '') { await store.del(at); return json(200, { ok: true }); }
    if (typeof apiKey !== 'string' || !/^[\x21-\x7e]{8,200}$/.test(apiKey)) return json(400, { error: 'This does not look like an API key.' });
    await store.set(at, { enc: encrypt(apiKey, session.email) });
    return json(200, { ok: true });
  }
  if (action === 'save' && post) {
    const docs = Array.isArray(data.docs) ? data.docs : [];
    if (docs.length > 2000) return json(413, { error: 'Too much data to sync.' });
    await store.set('data:' + session.email, { docs, savedAt: Date.now() });
    return json(200, { ok: true, saved: docs.length });
  }
  if (action === 'load') {
    const d = await store.get('data:' + session.email);
    return json(200, { docs: (d && d.docs) || [], savedAt: (d && d.savedAt) || 0 });
  }
  return json(400, { error: 'Unknown action.' });
}

module.exports = serve(handle);
module.exports.handle = handle;
