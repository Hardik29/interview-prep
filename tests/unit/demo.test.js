const test = require('node:test');
const assert = require('node:assert/strict');
const { useStore, localStore } = require('../../server/store.js');
const { DEMO } = require('../../server/demo.js');
const { encrypt } = require('../../server/secret.js');
const account = require('../../api/account.js').handle;
const sarvam = require('../../api/sarvam.js').handle;

let store, calls;
test.beforeEach((t) => {
  store = localStore(); useStore(store); calls = [];
  ['DEMO_SARVAM_KEY', 'DEMO_DAILY', 'DEMO_LOGIN'].forEach((k) => { delete process.env[k]; });
  t.mock.method(global, 'fetch', async (url, init) => { calls.push({ url: String(url), init }); return new Response('{"ok":true}'); });
});
const acct = async (action, body, token) => { const r = await account({ method: body ? 'POST' : 'GET', headers: token ? { authorization: 'Bearer ' + token } : {}, query: { action }, body: body ? Buffer.from(JSON.stringify(body)) : null }); return { status: r.statusCode, raw: r.body, ...JSON.parse(r.body) }; };
const api = (token, path, body = '{}', extra = {}) => sarvam({ method: 'POST', headers: { host: 'site.app', 'content-type': 'application/json', authorization: 'Bearer ' + token, ...extra }, query: { op: 'api', path }, body: Buffer.from(body) });
const saveKey = () => store.set('key:' + DEMO.email, { enc: encrypt('sk_demo_secret', DEMO.email) });

test('the test account signs in, cannot be claimed, saves nothing and never shows its key', async () => {
  await saveKey();
  assert.equal((await acct('signup', { ...DEMO, password: 'my-own-password' })).status, 409);
  for (let i = 0; i < 10; i++) assert.equal((await acct('login', { ...DEMO, password: 'nope' })).status, 401);
  const a = await acct('login', DEMO);
  assert.equal(a.demo, true);                                                  // wrong tries by one visitor do not lock out the others
  const k = await acct('key', null, a.token);
  assert.deepEqual([k.apiKey, k.demo], ['', true]); assert.doesNotMatch(k.raw, /sk_demo/);
  assert.equal((await acct('key', { apiKey: 'sk_other_key' }, a.token)).status, 403);
  assert.equal((await acct('key', { apiKey: '' }, a.token)).status, 403);
  assert.equal((await acct('save', { docs: [{ _id: 'x' }] }, a.token)).status, 403);
  process.env.DEMO_LOGIN = 'off';
  assert.equal((await acct('login', DEMO)).status, 401);
  assert.equal((await api(a.token, '/translate')).statusCode, 423);            // open sessions stop too
});
test('calls use the server key, only on the listed paths, and long replies are capped', async () => {
  await saveKey();
  const { token } = await acct('login', DEMO);
  const r = await api(token, '/v2/chat/completions', '{"messages":[],"max_tokens":999999,"n":50}', { 'api-subscription-key': 'from-the-browser' });
  assert.equal(r.statusCode, 200); assert.doesNotMatch(r.body, /sk_demo/);
  assert.equal(calls[0].url, 'https://api.sarvam.ai/v2/chat/completions');
  assert.equal(calls[0].init.headers['api-subscription-key'], 'sk_demo_secret');
  const sent = JSON.parse(calls[0].init.body); assert.deepEqual([sent.max_tokens, sent.n], [8000, undefined]);
  for (const path of ['/v2/models', '/../x', 'https://evil.app', '']) assert.equal((await api(token, path)).statusCode, 400);
  assert.equal((await sarvam({ method: 'POST', headers: { host: 'site.app', authorization: 'Bearer ' + token }, query: { op: 'dub-create' }, body: Buffer.from('x') })).statusCode, 423);
  assert.equal(calls.length, 1);
});
test('the daily limit and a missing key stop calls with a clear message', async () => {
  const { token } = await acct('login', DEMO);
  assert.match((await api(token, '/translate')).body, /no Sarvam key yet/);
  Object.assign(process.env, { DEMO_SARVAM_KEY: 'sk_env', DEMO_DAILY: '2' });
  const codes = []; for (let i = 0; i < 3; i++) codes.push((await api(token, '/translate')).statusCode);
  assert.deepEqual(codes, [200, 200, 423]); assert.equal(calls.length, 2);
});
test('other accounts cannot reach the shared key or the open forwarding', async () => {
  await saveKey();
  const { token } = await acct('signup', { email: 'a@b.co', password: 'long-enough' });
  assert.equal((await api(token, '/translate')).statusCode, 401);
  assert.equal((await api(token, '/translate', '{}', { 'api-subscription-key': 'mine' })).statusCode, 400);
  assert.equal(calls.length, 0);
});
