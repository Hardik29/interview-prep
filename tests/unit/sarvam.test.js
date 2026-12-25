const test = require('node:test');
const assert = require('node:assert/strict');
const { Sarvam } = require('../../js/sarvam.js');

const reply = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...headers } });
const chatOk = (content) => reply({ choices: [{ message: { content }, finish_reason: 'stop' }] });
function use(replies, extra) {
  const calls = [];
  Sarvam.configure({ getKey: () => 'k', getChatModel: () => 'sarvam-105b', onResult: () => {}, sleep: async (ms) => { calls.slept = ms; }, fetch: async (url, init) => { calls.push({ url: String(url), init }); return replies.length > 1 ? replies.shift() : replies[0]; }, ...extra });
  return calls;
}

test('chat sends the key, model and schema', async () => {
  const calls = use([chatOk('{"a":1}')]);
  assert.deepEqual(await Sarvam.chatJson([{ role: 'user', content: 'x' }], { schema: { type: 'object' } }), { a: 1 });
  assert.equal(calls[0].url, 'https://api.sarvam.ai/v2/chat/completions');
  assert.equal(calls[0].init.headers['api-subscription-key'], 'k');
  const b = JSON.parse(calls[0].init.body);
  assert.equal(b.model, 'sarvam-105b');
  assert.equal(b.response_format.type, 'json_schema');
});
test('no key: no request', async () => {
  const calls = use([chatOk('x')], { getKey: () => '' });
  await assert.rejects(Sarvam.chat([]), /Add your Sarvam API key/);
  assert.equal(calls.length, 0);
});
test('429 waits for Retry-After, then succeeds', async () => {
  const calls = use([reply({}, 429, { 'Retry-After': '3' }), chatOk('ok')]);
  assert.equal(await Sarvam.chat([]), 'ok');
  assert.equal(calls.slept, 3000);
});
test('a refused schema is dropped, and a missing model falls back', async () => {
  const calls = use([reply({ error: { message: 'schema' } }, 400), reply({}, 404), chatOk('ok')], { getChatModel: () => 'gone' });
  assert.equal(await Sarvam.chat([], { schema: {} }), 'ok');
  assert.equal(JSON.parse(calls[1].init.body).response_format, undefined);
  assert.equal(JSON.parse(calls[2].init.body).model, 'sarvam-105b');
});
test('errors say what is wrong', async () => {
  for (const [code, re] of [[403, /key is correct/], [402, /no credits/], [500, /having a problem/], [429, /rate limit/]]) {
    use([reply({ error: { message: 'm' } }, code)]);
    await assert.rejects(Sarvam.chat([]), re);
  }
  assert.doesNotMatch(Sarvam.friendlyApiError(500), /credits/);
});
test('JSON is read from fences and prose; a cut-off reply is an error', () => {
  assert.deepEqual(Sarvam.parseJsonReply('Sure:\n```json\n{"a":"}"}\n```'), { a: '}' });
  assert.throws(() => Sarvam.parseJsonReply('{"a":'), /cut off/);
});
test('translate picks Mayura or Sarvam Translate by language, and caches', async () => {
  const calls = use([reply({ translated_text: 't' })]);
  await Sarvam.translate('hello one', { from: 'en-IN', to: 'hi-IN', mode: 'code-mixed' });
  await Sarvam.translate('hello one', { from: 'en-IN', to: 'as-IN', mode: 'code-mixed' }).catch(() => {});
  const a = JSON.parse(calls[0].init.body), b = JSON.parse(calls[1].init.body);
  assert.deepEqual([a.model, a.mode, b.model, b.mode], ['mayura:v1', 'code-mixed', 'sarvam-translate:v1', 'formal']);
  await Sarvam.translate('hello one', { from: 'en-IN', to: 'hi-IN', mode: 'code-mixed' });
  assert.equal(calls.length, 2);
});
test('split text never loses words or passes the limit', () => {
  const t = 'One two three. Four five six! ' + 'word '.repeat(80);
  const parts = Sarvam.splitText(t, 50);
  assert.ok(parts.every((p) => p.length <= 50));
  assert.equal(parts.join(' ').replace(/\s+/g, ' ').trim(), t.replace(/\s+/g, ' ').trim());
});
test('speech and dictation send the documented form fields', async () => {
  let calls = use([reply({ transcript: ' hi ', language_code: 'hi-IN' })]);
  const audio = new Blob(['x'], { type: 'audio/webm' });
  assert.equal((await Sarvam.transcribe(audio, { lang: 'od-IN', mode: 'codemix', keyterms: ['SQL', 'SQL'] })).text, 'hi');
  let f = calls[0].init.body;
  assert.deepEqual([f.get('model'), f.get('language_code'), f.get('mode'), f.get('keyterms')], ['saaras:v4', 'od-IN', 'codemix', '["SQL"]']);
  calls = use([reply({ transcript: 'a', text: 'b' })]);
  await Sarvam.dictate(audio, { lang: 'od-IN' });
  assert.equal(calls[0].init.body.get('language_code'), 'or-IN');
});
test('unsupported voices are refused, not faked', async () => {
  const calls = use([reply({})]);
  await assert.rejects(Sarvam.synthesize('x', { lang: 'ur-IN' }), /cannot speak/);
  assert.equal(calls.length, 0);
  assert.deepEqual(Sarvam.pickLang('tts', 'ur-IN'), { lang: 'en-IN', fallback: true });
});
test('Document AI polls to the result, and explains a missing server function', async () => {
  use([reply({ job_id: 'job1' }), reply({ status: 'running' }), reply({ status: 'completed' }), reply({ result: { a: 1 } })]);
  assert.deepEqual((await Sarvam.extractDocument(new File(['x'], 'a.pdf'), {})).result, { a: 1 });
  use([new Response('<html>', { status: 404 })]);
  await assert.rejects(Sarvam.extractDocument(new File(['x'], 'a.pdf'), {}), /server function/);
});

test('recordings are sent with a plain audio type, without the codec', async () => {
  const calls = use([reply({ transcript: 'hi', text: 'hi' })], { fetch: async (url, init) => { calls.push({ url, init }); return reply({ transcript: 'hi', text: 'hi' }); } });
  const blob = new Blob(['x'], { type: 'audio/webm;codecs=opus' });
  await Sarvam.transcribe(blob);
  await Sarvam.dictate(blob);
  assert.deepEqual(calls.map((c) => c.init.body.get('file').type), ['audio/webm', 'audio/webm']);
});
