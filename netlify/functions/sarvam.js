/* Forwards the two Sarvam APIs that a browser cannot call directly (no CORS headers):
   Document AI and the Content Studio Dubbing API.

   - The caller sends their own Sarvam key. No key is stored, logged or read from the environment.
   - Only the operations below are reachable. The caller never supplies a URL. */
const API = 'https://api.sarvam.ai';
const DUB = API + '/dubbing';
const MAX_BYTES = 4.6 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{4,100}$/;
const DUB_LANGS = new Set(['en-IN', 'hi-IN', 'bn-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'or-IN', 'pa-IN', 'ta-IN', 'te-IN', 'as-IN']);

const json = (statusCode, obj) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: typeof obj === 'string' ? obj : JSON.stringify(obj),
});
const fail = (code, message) => json(code, { error: { message } });

async function pass(res) {
  const text = await res.text();
  try { JSON.parse(text); } catch (e) { return fail(res.ok ? 502 : res.status, 'Sarvam sent an unreadable reply.'); }
  return json(res.status, text);
}

exports.handler = async (event) => {
  const h = {};
  Object.entries(event.headers || {}).forEach(([k, v]) => { h[k.toLowerCase()] = v; });
  const q = event.queryStringParameters || {};
  const post = event.httpMethod === 'POST';

  // Same-origin only: this is not a public relay.
  if (h.origin) {
    let host = '';
    try { host = new URL(h.origin).host; } catch (e) { /* bad origin */ }
    if (host !== h.host) return fail(403, 'Cross-site calls are not allowed.');
  }
  const key = h['api-subscription-key'];
  if (!key) return fail(401, 'Add your Sarvam API key in Settings first.');
  const auth = { 'api-subscription-key': key };
  const call = (url, opts = {}) => fetch(url, Object.assign({ signal: AbortSignal.timeout(24000) }, opts, { headers: Object.assign({}, auth, opts.headers) }));

  const body = event.body ? Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8') : null;
  if (body && body.length > MAX_BYTES) return fail(413, 'Use a file under 4 MB.');

  try {
    switch (q.op) {
      case 'extract': {
        const type = h['content-type'] || '';
        if (!post || !body || !type.startsWith('multipart/form-data')) return fail(400, 'Send the document as a form.');
        return pass(await call(API + '/doc-ai/v1/job/extract', { method: 'POST', body, headers: { 'Content-Type': type } }));
      }
      case 'doc-status':
      case 'doc-results':
        if (!ID_RE.test(q.id || '')) return fail(400, 'Bad job id.');
        return pass(await call(API + '/doc-ai/v1/job/' + q.id + (q.op === 'doc-status' ? '/status' : '/results')));

      case 'dub-create': {
        const targets = String(q.to || '').split(',').filter(Boolean);
        const type = h['content-type'] || '';
        if (!post || !body || !/^(audio|video)\//.test(type)) return fail(400, 'Send an audio or video file.');
        if (!DUB_LANGS.has(q.from) || !targets.length || targets.length > 3 || !targets.every((t) => DUB_LANGS.has(t))) return fail(400, 'Choose one to three supported languages.');
        const made = await call(DUB + '/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ src_lang: q.from, target_langs: targets, export_options: ['audio', 'srt'], num_speakers: 1, job_name: 'Interview lesson' }),
        });
        if (!made.ok) return pass(made);
        const job = ((await made.json()) || {}).data || {};
        if (!job.job_id || !job.upload_url) return fail(502, 'Content Studio did not return an upload link.');
        const put = await fetch(job.upload_url, { method: 'PUT', body, headers: { 'Content-Type': type, 'x-ms-blob-type': 'BlockBlob' }, signal: AbortSignal.timeout(24000) });
        if (!put.ok) return fail(502, 'The lesson audio could not be uploaded (' + put.status + ').');
        const started = await call(DUB + '/jobs/' + job.job_id + '/start', { method: 'POST' });
        if (!started.ok) return pass(started);
        return json(200, { job_id: job.job_id });
      }
      case 'dub-status': {
        if (!ID_RE.test(q.id || '')) return fail(400, 'Bad job id.');
        const [live, exp] = await Promise.all([
          call(DUB + '/jobs/' + q.id + '/live-status'),
          call(DUB + '/jobs/' + q.id + '/export-status?limit=20'),
        ]);
        if (!live.ok) return pass(live);
        const l = ((await live.json()) || {}).data || {};
        const x = exp.ok ? ((await exp.json()) || {}).data || {} : {};
        return json(200, {
          status: l.status, step: l.current_step_label || '', progress: l.progress || 0, error: l.error_message || '',
          exports: (x.exports || []).map((e) => ({ type: e.export_type, lang: e.target_language, status: e.status, download_url: e.download_url || '' })),
        });
      }
      default:
        return fail(400, 'Unknown operation.');
    }
  } catch (e) {
    const slow = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return fail(slow ? 504 : 502, slow ? 'Sarvam took too long to answer.' : 'Could not reach Sarvam.');
  }
};
