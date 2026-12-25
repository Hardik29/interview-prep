const test = require('node:test');
const assert = require('node:assert/strict');
const { useStore, localStore, redisStore } = require('../../server/store.js');
const account = require('../../api/account.js').handle;
const jobs = require('../../api/jobs.js').handle;

let store;
test.beforeEach(() => { store = localStore(); useStore(store); });
const call = async (action, body, token, method) => {
  const r = await account({ method: method || (body ? 'POST' : 'GET'), headers: token ? { authorization: 'Bearer ' + token } : {}, query: { action }, body: body ? Buffer.from(JSON.stringify(body)) : null });
  return Object.assign({ status: r.statusCode }, JSON.parse(r.body));
};
const who = { email: 'A@b.co', password: 'long-enough' };

test('sign up, save, load and sign out', async () => {
  const a = await call('signup', who);
  assert.equal(a.email, 'a@b.co');
  assert.equal((await call('me', null, a.token)).email, 'a@b.co');
  assert.equal((await call('save', { docs: [{ _id: 'x' }] }, a.token)).saved, 1);
  assert.deepEqual((await call('load', null, a.token)).docs, [{ _id: 'x' }]);
  assert.doesNotMatch(JSON.stringify(await store.get('user:a@b.co')), /long-enough/);
  await call('logout', null, a.token, 'POST');
  assert.equal((await call('load', null, a.token)).status, 401);
});
test('refuses weak, repeated and wrong credentials, and locks after eight wrong passwords', async () => {
  assert.equal((await call('signup', { ...who, password: 'short' })).status, 400);
  await call('signup', who);
  assert.equal((await call('signup', who)).status, 409);
  const wrong = await call('login', { ...who, password: 'nope' });
  const nobody = await call('login', { email: 'no@b.co', password: 'nope' });
  assert.deepEqual([wrong.status, wrong.error], [nobody.status, nobody.error]);   // does not reveal who has an account
  for (let i = 0; i < 7; i++) await call('login', { ...who, password: 'nope' });
  assert.equal((await call('login', who)).status, 429);
});
test('one account cannot read another, and old debug actions are gone', async () => {
  const a = await call('signup', who), b = await call('signup', { ...who, email: 'c@d.co' });
  await call('save', { docs: [{ _id: 'secret' }] }, a.token);
  assert.deepEqual((await call('load', null, b.token)).docs, []);
  assert.equal((await call('selftest')).status, 401);
});
test('says so when storage is not connected', async () => {
  useStore(null);
  assert.equal((await call('signup', who)).status, 503);
});
test('Redis store speaks the Upstash REST format', async (t) => {
  const sent = [];
  t.mock.method(global, 'fetch', async (url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ result: '{"a":1}' })); });
  const s = redisStore('https://r.example', 'tok');
  await s.set('k', { a: 1 }, 60);
  assert.deepEqual(await s.get('k'), { a: 1 });
  assert.deepEqual(sent, [['SET', 'k', '{"a":1}', 'EX', 60], ['GET', 'k']]);
});
test('job search needs a sign-in, reports when it is off, and hides its keys', async (t) => {
  const ask = (token) => jobs({ headers: { authorization: 'Bearer ' + token }, query: { q: 'Nurse', where: 'Pune' } });
  assert.equal((await ask('x')).statusCode, 401);
  const { token } = await call('signup', who);
  delete process.env.ADZUNA_APP_ID;
  assert.equal(JSON.parse((await ask(token)).body).configured, false);
  Object.assign(process.env, { ADZUNA_APP_ID: 'id1', ADZUNA_APP_KEY: 'key1' });
  let url;
  t.mock.method(global, 'fetch', async (u) => { url = u; return new Response(JSON.stringify({ results: [{ id: 5, title: 'Nurse', company: { display_name: 'City' }, redirect_url: 'javascript:alert(1)' }] })); });
  const r = await ask(token);
  assert.match(url, /\/jobs\/in\/search\/1\?.*what=Nurse&where=Pune/);
  assert.equal(JSON.parse(r.body).jobs[0].url, '');
  assert.doesNotMatch(r.body, /key1/);
});
