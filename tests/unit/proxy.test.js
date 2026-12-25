const test = require('node:test');
const assert = require('node:assert/strict');
const { handle } = require('../../api/sarvam.js');
const { useStore, localStore } = require('../../server/store.js');
const TOKEN = 'a'.repeat(48);
test.before(async () => { const s = localStore(); useStore(s); await s.set('session:' + TOKEN, { email: 'a@b.c' }); });

const real = global.fetch;
let calls;
function stub(fn) { calls = []; global.fetch = async (url, init) => { calls.push({ url: String(url), init }); return fn(String(url), init); }; }
const ok = (o) => new Response(JSON.stringify(o), { status: 200 });
const ev = (over) => ({ method: 'GET', headers: { host: 'site.app', authorization: 'Bearer ' + TOKEN, origin: 'https://site.app', 'api-subscription-key': 'k' }, query: {}, body: null, ...over });
test.beforeEach(() => stub(() => ok({})));
test.after(() => { global.fetch = real; });

test('refuses cross-site calls, missing keys, unknown operations and bad ids without calling Sarvam', async () => {
  const code = async (e) => (await handle(e)).statusCode;
  assert.equal(await code(ev({ headers: { host: 'site.app', authorization: 'Bearer ' + TOKEN, origin: 'https://evil.app', 'api-subscription-key': 'k' } })), 403);
  assert.equal(await code(ev({ headers: { host: 'site.app', authorization: 'Bearer ' + TOKEN } })), 401);
  assert.equal(await code(ev({ query: { op: 'nope' } })), 400);
  assert.equal(await code(ev({ query: { op: 'doc-status', id: '../../v2/models' } })), 400);
  assert.equal(await code(ev({ method: 'POST', query: { op: 'dub-create', from: 'en-IN', to: 'xx' }, headers: { host: 'site.app', authorization: 'Bearer ' + TOKEN, 'api-subscription-key': 'k', 'content-type': 'audio/mpeg' }, body: Buffer.from('x') })), 400);
  assert.equal(await code(ev({ method: 'POST', body: Buffer.alloc(5 * 1024 * 1024), query: { op: 'extract' } })), 413);
  assert.equal(await code(ev({ headers: { host: 'site.app', 'api-subscription-key': 'k' }, query: { op: 'doc-status', id: 'job_1234' } })), 401);   // not signed in
  assert.equal(calls.length, 0);
});
test('forwards the caller key and the upstream error', async () => {
  stub(() => new Response('{"error":{"message":"bad key"}}', { status: 401 }));
  const r = await handle(ev({ query: { op: 'doc-status', id: 'job_1234' } }));
  assert.equal(calls[0].url, 'https://api.sarvam.ai/doc-ai/v1/job/job_1234/status');
  assert.equal(calls[0].init.headers['api-subscription-key'], 'k');
  assert.equal(r.statusCode, 401);
  assert.match(r.body, /bad key/);
});
test('dubbing creates, uploads and starts; the key never goes to the upload link', async () => {
  stub((url) => (url.endsWith('/dubbing/jobs') ? ok({ data: { job_id: 'job_9', upload_url: 'https://blob.example/up' } }) : ok({})));
  const r = await handle(ev({ method: 'POST', body: Buffer.from('mp3'), query: { op: 'dub-create', from: 'en-IN', to: 'hi-IN' }, headers: { host: 'site.app', authorization: 'Bearer ' + TOKEN, 'api-subscription-key': 'k', 'content-type': 'audio/mpeg' } }));
  assert.equal(JSON.parse(r.body).job_id, 'job_9');
  assert.deepEqual(calls.map((c) => c.init.method), ['POST', 'PUT', 'POST']);
  assert.equal(calls[1].init.headers['api-subscription-key'], undefined);
});
