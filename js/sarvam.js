'use strict';

/* ============================================================
   Sarvam client: one module for every Sarvam API the app calls.
   No DOM and no app state here, so the same file runs in the browser,
   in the unit tests and in scripts/verify-live.js.

   Docs: https://docs.sarvam.ai/llms.txt
   ============================================================ */
class ApiError extends Error {
  constructor(message, status) { super(message); this.name = 'ApiError'; this.status = status || 0; }
}

const Sarvam = (() => {
  const BASE = 'https://api.sarvam.ai';
  const MODELS = {
    chat: 'sarvam-105b',
    conversation: 'sarvam-105b-conversations',
    decision: 'sarvam-prism',
    stt: 'saaras:v4',
    tts: 'bulbul:v3',
    translate: 'mayura:v1',
    translateWide: 'sarvam-translate:v1',
    dictate: 'dictate-v1',
  };

  /* Language support per product, from docs.sarvam.ai/api/getting-started/supported-languages */
  const CORE = ['en-IN', 'hi-IN', 'bn-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN'];
  const EXTRA = ['as-IN', 'ur-IN', 'ne-IN', 'kok-IN', 'ks-IN', 'sd-IN', 'sa-IN', 'sat-IN', 'mni-IN', 'brx-IN', 'mai-IN', 'doi-IN'];
  const LANG_SUPPORT = {
    chat: CORE,
    tts: CORE,
    mayura: CORE,
    stt: CORE.concat(EXTRA),
    dictate: CORE.concat(EXTRA),
    translate: CORE.concat(EXTRA),
    dub: CORE.concat(['as-IN']),
  };
  /* Dictate and Dubbing name Odia or-IN; every other endpoint used here names it od-IN. */
  const orCode = (code) => (code === 'od-IN' ? 'or-IN' : code);

  const cfg = {
    getKey: () => '',
    getChatModel: () => MODELS.chat,
    onResult: () => {},              // (product, ok, detail): feeds the capability page
    guard: (text) => text,           // removes personal details from every string before it is sent (js/guard.js)
    proxy: '/api/sarvam',
    proxyHeaders: () => ({}),        // the site's own sign-in, for the server function only
    viaServer: () => false,          // true for the shared test account: the server holds its key and makes the calls
    fetch: (...a) => fetch(...a),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
  function configure(opts) { Object.assign(cfg, opts || {}); }

  function supports(product, lang) { return (LANG_SUPPORT[product] || []).includes(lang); }
  /* The language to use for a product, with the reason when it had to change. */
  function pickLang(product, lang, fallback) {
    if (supports(product, lang)) return { lang, fallback: false };
    return { lang: fallback || 'en-IN', fallback: true };
  }

  function friendlyApiError(status, detail) {
    if (status === 423) return String(detail);       // the site's own rule for the shared test account
    const base = 'Sarvam API error ' + status + (detail ? ': ' + String(detail).slice(0, 300) : '');
    if (status === 401 || status === 403) return base + ' — check that your Sarvam API key is correct (Settings → Test key).';
    if (status === 402) return base + ' — your Sarvam account has no credits left.';
    if (status === 413) return base + ' — the file is too large.';
    if (status === 429) return base + ' — rate limit hit. Wait a minute and try again.';
    if (status >= 500) return base + ' — Sarvam is having a problem. Try again shortly.';
    return base;
  }

  async function errorDetail(res) {
    try {
      const j = await res.json();
      return (j && j.error && j.error.message) || (j && typeof j.error === 'string' && j.error) || (typeof (j && j.detail) === 'string' ? j.detail : '') || (j && j.message) || JSON.stringify(j);
    } catch (e) { return ''; }
  }

  const RETRY = new Set([429, 500, 502, 503, 504]);
  function retryDelay(res, attempt) {
    const after = Number(res && res.headers && res.headers.get && res.headers.get('Retry-After'));
    if (after > 0) return Math.min(after, 20) * 1000;
    return 800 * Math.pow(2, attempt);
  }

  /* The guard sees every string in a request body, whatever product it is for.
     Audio and files cannot be filtered here: the app says so where they are used. */
  function guarded(value, product) {
    if (typeof value === 'string') return cfg.guard(value, product);
    if (Array.isArray(value)) return value.map((v) => guarded(v, product));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, guarded(v, product)]));
    return value;
  }

  /* Every call goes through here: personal-data guard, key check, timeout, retry on 429 and 5xx, readable errors. */
  async function request(product, url, opts = {}) {
    const key = cfg.getKey();
    if (!opts.noKey && !key) throw new ApiError('Add your Sarvam API key in Settings first.', 0);
    const headers = Object.assign({}, opts.headers);
    if (!opts.noKey && !cfg.viaServer()) headers['api-subscription-key'] = key;
    let body = opts.body;
    if (opts.json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(guarded(opts.json, product)); }
    else if (body instanceof FormData) Array.from(body.entries()).forEach(([k, v]) => { if (typeof v === 'string') body.set(k, cfg.guard(v, product)); });
    const retries = opts.retries == null ? 2 : opts.retries;

    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await cfg.fetch(url, {
          method: opts.method || (body ? 'POST' : 'GET'), headers, body,
          signal: AbortSignal.timeout(opts.timeout || 90000),
        });
      } catch (e) {
        const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
        const err = new ApiError(timedOut ? 'Sarvam took too long to answer. Try again.' : 'Could not reach the Sarvam API. Check your internet connection and try again.', 0);
        cfg.onResult(product, false, err.message);
        throw err;
      }
      if (res.ok) return res;
      if (RETRY.has(res.status) && attempt < retries) { await cfg.sleep(retryDelay(res, attempt)); continue; }
      const err = new ApiError(friendlyApiError(res.status, await errorDetail(res)), res.status);
      cfg.onResult(product, false, err.message);
      throw err;
    }
  }
  function api(product, path, opts = {}) {
    if (opts.noKey || !cfg.viaServer()) return request(product, BASE + path, opts);
    return request(product, cfg.proxy + '?' + new URLSearchParams({ op: 'api', path }), Object.assign({}, opts, { headers: Object.assign({}, opts.headers, cfg.proxyHeaders()) }));
  }

  /* ---------------- chat: Sarvam 105B ---------------- */
  async function chat(messages, opts = {}) {
    const baseTokens = opts.maxTokens == null ? 2000 : opts.maxTokens;
    let model = opts.model || cfg.getChatModel() || MODELS.chat;
    let schema = opts.schema || null;
    for (let attempt = 0; ;) {
      const body = {
        model,
        messages,
        temperature: opts.temperature == null ? 0.4 : opts.temperature,
        max_tokens: Math.round(baseTokens * Math.pow(2, attempt)),
        reasoning_effort: opts.reasoning || 'none',   // with reasoning on, the token budget is spent on reasoning and content comes back empty
      };
      if (schema) body.response_format = { type: 'json_schema', json_schema: { name: opts.schemaName || 'reply', strict: true, schema } };
      let res;
      try {
        res = await api('chat', '/v2/chat/completions', { json: body });
      } catch (e) {
        if (schema && e.status === 400) { schema = null; continue; }                  // the schema was refused: the prompt still asks for JSON
        if (model !== MODELS.chat && [404, 503].includes(e.status)) { model = MODELS.chat; continue; }   // chosen model is gone: use the default
        throw e;
      }
      const data = await res.json();
      const choice = data && data.choices && data.choices[0];
      const content = choice && choice.message && choice.message.content;
      if (content) { cfg.onResult('chat', true, data.model || model); return content; }
      if (choice && choice.finish_reason === 'length' && attempt < 2) { attempt++; continue; }   // budget ran out: double it
      throw new ApiError('The model returned an empty reply' + (choice && choice.finish_reason ? ' (finish_reason: ' + choice.finish_reason + ')' : '') + '. Try again.', 0);
    }
  }

  /* Pull the first JSON object/array out of a model reply (tolerates fences and prose). */
  function parseJsonReply(text) {
    let t = String(text || '').trim();
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1].trim();
    const start = t.search(/[{[]/);
    if (start < 0) throw new Error('The model reply was not JSON.');
    const open = t[start];
    const close = open === '{' ? '}' : ']';
    let depth = 0, inStr = false, escapeNext = false, end = -1;
    for (let i = start; i < t.length; i++) {
      const ch = t[i];
      if (inStr) {
        if (escapeNext) escapeNext = false;
        else if (ch === '\\') escapeNext = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === open) depth++;
      else if (ch === close) { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) throw new Error('The model reply was cut off. Try again.');
    try { return JSON.parse(t.slice(start, end + 1)); }
    catch (e) { throw new Error('Could not read the model reply as JSON. Try again.'); }
  }

  const chatJson = async (messages, opts) => parseJsonReply(await chat(messages, opts));

  /* ---------------- Prism: typed decisions with probabilities ---------------- */
  async function decide(state, questions) {
    const res = await api('prism', '/v2/systemone', { json: { model: MODELS.decision, state, questions }, timeout: 30000 });
    const data = await res.json();
    if (!data || !data.answers) throw new ApiError('Sarvam Prism returned no answers.', 0);
    cfg.onResult('prism', true, data.model || MODELS.decision);
    return data.answers;
  }

  /* ---------------- Saaras: speech to text ---------------- */
  function audioName(blob) {
    const type = (blob && blob.type) || 'audio/webm';
    return 'answer.' + (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm');
  }
  /* Browsers label a recording "audio/webm;codecs=opus". Sarvam accepts "audio/webm" and refuses the longer label. */
  const plainAudio = (blob) => (blob && /;/.test(blob.type) ? new Blob([blob], { type: blob.type.split(';')[0].trim() }) : blob);
  const cleanTerms = (terms, max) => Array.from(new Set((terms || []).map((t) => String(t).trim()).filter((t) => t && t.length <= 64))).slice(0, max);

  async function transcribe(blob, opts = {}) {
    const lang = opts.lang && (opts.lang === 'unknown' || supports('stt', opts.lang)) ? opts.lang : 'unknown';
    const mode = opts.mode || 'transcribe';
    const fd = new FormData();
    fd.append('file', plainAudio(blob), audioName(blob));
    fd.append('model', MODELS.stt);
    fd.append('language_code', lang);
    if (mode !== 'transcribe') fd.append('mode', mode);
    const terms = cleanTerms(opts.keyterms, 50);
    if (terms.length) fd.append('keyterms', JSON.stringify(terms));
    const res = await api('saaras', '/speech-to-text', { body: fd });
    const data = await res.json();
    cfg.onResult('saaras', true, MODELS.stt);
    return {
      text: String((data && data.transcript) || '').trim(),
      lang: (data && data.language_code) || null,
      probability: data && typeof data.language_probability === 'number' ? data.language_probability : null,
    };
  }

  /* ---------------- Bulbul: text to speech ---------------- */
  const VOICES = {
    female: ['ishita', 'ritu', 'priya', 'neha', 'pooja', 'simran', 'kavya', 'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali'],
    male: ['shubh', 'aditya', 'rahul', 'rohan', 'amit', 'dev', 'ratan', 'manan', 'sumit', 'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'mohit', 'rehan', 'soham'],
  };
  function speakerFor(lang, voice) {
    if (VOICES.female.includes(voice) || VOICES.male.includes(voice)) return voice;
    if (voice === 'male') return 'shubh';
    if (lang === 'ml-IN' || lang === 'od-IN') return 'neha';
    return 'ishita';
  }

  /* Split text at sentence ends so that each piece fits the endpoint limit. */
  function splitText(text, max) {
    const out = [];
    let cur = '';
    const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
    for (const piece of String(text || '').match(/[^.!?।\n]+[.!?।\n]*|[.!?।\n]+/g) || []) {
      if ((cur + piece).length <= max) { cur += piece; continue; }
      push();
      let rest = piece;
      while (rest.length > max) {
        const at = rest.lastIndexOf(' ', max);
        const cut = at > max / 2 ? at : max;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut);
      }
      cur = rest;
    }
    push();
    return out;
  }

  const ttsCache = new Map();
  async function synthesize(text, opts = {}) {
    const lang = opts.lang || 'en-IN';
    if (!supports('tts', lang)) throw new ApiError('Bulbul cannot speak this language yet. Choose another voice language in Settings.', 0);
    const body = {
      text: String(text).slice(0, 2500),
      language_code: lang,
      model: MODELS.tts,
      speaker: speakerFor(lang, opts.voice),
      pace: Math.max(0.5, Math.min(2, Number(opts.pace) || 1)),
    };
    const codec = opts.codec || (cfg.viaServer() ? 'mp3' : '');     // WAV would pass the size limit of the server function
    if (codec) body.output_audio_codec = codec;
    const key = JSON.stringify(body);
    if (ttsCache.has(key)) return ttsCache.get(key);
    const res = await api('bulbul', '/text-to-speech', { json: body });
    const data = await res.json();
    const b64 = data && data.audios && data.audios[0];
    if (!b64) throw new ApiError('Sarvam returned no audio for this text.', 0);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: codec === 'mp3' ? 'audio/mpeg' : 'audio/wav' });
    if (ttsCache.size >= 30) ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(key, blob);
    cfg.onResult('bulbul', true, MODELS.tts);
    return blob;
  }

  /* ---------------- Mayura / Sarvam Translate ---------------- */
  const trCache = new Map();
  async function translate(text, opts = {}) {
    const to = opts.to || 'en-IN';
    const from = opts.from || 'auto';
    const src = String(text || '').trim();
    if (!src || from === to) return { text: src, model: null };
    if (!supports('translate', to)) throw new ApiError('Sarvam cannot translate into this language yet.', 0);
    // Mayura has the colloquial and code-mixed modes; Sarvam Translate covers the other languages, formal only, and needs a source language.
    const mayura = supports('mayura', to) && (from === 'auto' || supports('mayura', from));
    const model = mayura ? MODELS.translate : MODELS.translateWide;
    const mode = mayura ? (opts.mode || 'formal') : 'formal';
    const key = [model, from, to, mode, src].join('|');
    if (trCache.has(key)) return trCache.get(key);
    const parts = [];
    for (const chunk of splitText(src, mayura ? 950 : 1900)) {
      const res = await api('translate', '/translate', {
        json: { input: chunk, source_language_code: mayura ? from : (from === 'auto' ? 'en-IN' : from), target_language_code: to, model, mode },
        timeout: 45000,
      });
      const data = await res.json();
      if (!data || !data.translated_text) throw new ApiError('Sarvam returned no translation.', 0);
      parts.push(data.translated_text);
    }
    const out = { text: parts.join(' '), model, mode };
    if (trCache.size >= 200) trCache.delete(trCache.keys().next().value);
    trCache.set(key, out);
    cfg.onResult('translate', true, model);
    return out;
  }

  /* Technical terms of the source that the translation no longer shows in Latin letters. */
  function lostTerms(source, translated, terms) {
    const s = String(source).toLowerCase(), t = String(translated).toLowerCase();
    return cleanTerms(terms, 60).filter((w) => s.includes(w.toLowerCase()) && !t.includes(w.toLowerCase()));
  }

  /* ---------------- Dictate: finished text from speech ---------------- */
  async function dictate(blob, opts = {}) {
    const fd = new FormData();
    fd.append('file', plainAudio(blob), audioName(blob));
    fd.append('model', MODELS.dictate);
    fd.append('language_code', opts.lang && supports('dictate', opts.lang) ? orCode(opts.lang) : 'auto');
    const vocab = cleanTerms(opts.vocabulary, 200).map((word) => ({ word }));
    if (vocab.length) fd.append('vocabulary', JSON.stringify(vocab));
    if (opts.rules) fd.append('style', JSON.stringify({ preset: 'clean', rules: String(opts.rules).slice(0, 2000) }));
    if (opts.context) fd.append('context', JSON.stringify({ text: String(opts.context).slice(0, 2000) }));
    if (opts.outputRules) fd.append('output_rules', String(opts.outputRules).slice(0, 4000));
    const res = await api('dictate', '/v2/dictate', { body: fd });
    const data = await res.json();
    cfg.onResult('dictate', true, data.model || MODELS.dictate);
    return {
      transcript: String(data.transcript || ''),
      text: String(data.text || ''),
      output: data.output && data.output.text ? String(data.output.text) : '',
      corrections: Array.isArray(data.corrections) ? data.corrections : [],
      degraded: data.degraded || (data.output && data.output.degraded) || null,
    };
  }

  /* ---------------- through the site's server function ----------------
     Document AI and Dubbing send no CORS headers for the API key, so a browser cannot call
     them. api/sarvam.js forwards these calls. It stores nothing. */
  async function viaProxy(product, op, params, opts = {}) {
    const qs = new URLSearchParams(Object.assign({ op }, params));
    let res;
    try {
      res = await request(product, cfg.proxy + '?' + qs, Object.assign({ timeout: 60000 }, opts, { headers: Object.assign({}, opts.headers, cfg.proxyHeaders()) }));
    } catch (e) {
      if (e.status === 404 || e.status === 405 || e.status === 501) throw new ApiError('This feature needs the site’s server function. Run "npm run dev" locally or open the deployed site.', e.status);
      throw e;
    }
    const type = (res.headers && res.headers.get('content-type')) || '';
    if (!type.includes('json')) throw new ApiError('This feature needs the site’s server function. Run "npm run dev" locally or open the deployed site.', 0);
    return res.json();
  }

  const MAX_UPLOAD = 4 * 1024 * 1024;   // Vercel Functions accept request bodies up to 4.5 MB

  async function extractDocument(file, schema, opts = {}) {
    if (file.size > MAX_UPLOAD) throw new ApiError('Use a file under 4 MB for Document AI.', 0);
    const fd = new FormData();
    fd.append('file', file, file.name || 'document.pdf');
    fd.append('schema', JSON.stringify(schema));
    if (opts.lang) fd.append('language', opts.lang);
    if (opts.instructions) fd.append('instructions', opts.instructions);
    fd.append('output_format', 'json');
    const job = await viaProxy('docai', 'extract', {}, { method: 'POST', body: fd, retries: 0 });
    if (!job.job_id) throw new ApiError('Document AI did not start the job.', 0);
    const deadline = Date.now() + (opts.maxWait || 180000);
    for (;;) {
      await cfg.sleep(opts.pollMs || 4000);
      const st = await viaProxy('docai', 'doc-status', { id: job.job_id });
      if (opts.onProgress) opts.onProgress(st.status);
      if (st.status === 'completed' || st.status === 'partially_completed') break;
      if (st.status === 'failed' || st.status === 'rejected') throw new ApiError('Document AI could not read this file' + (st.error && st.error.message ? ': ' + st.error.message : '.'), 0);
      if (Date.now() > deadline) throw new ApiError('Document AI is still working after ' + Math.round((opts.maxWait || 180000) / 60000) + ' minutes. Try again later.', 0);
    }
    const out = await viaProxy('docai', 'doc-results', { id: job.job_id });
    cfg.onResult('docai', true, 'sarvam-vision-v1');
    return { result: out.result || {}, annotations: out.annotations || {} };
  }

  async function startDub(blob, opts) {
    if (blob.size > MAX_UPLOAD) throw new ApiError('The audio is too long to dub here. Use a shorter lesson.', 0);
    const r = await viaProxy('studio', 'dub-create', { from: orCode(opts.from), to: opts.to.map(orCode).join(',') }, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'audio/mpeg' }, retries: 0 });
    if (!r.job_id) throw new ApiError('Content Studio did not start the dub.', 0);
    return r.job_id;
  }
  async function dubStatus(jobId) {
    const r = await viaProxy('studio', 'dub-status', { id: jobId });
    if ((r.exports || []).some((x) => x.download_url)) cfg.onResult('studio', true, 'Dubbing API');
    return r;
  }

  /* ---------------- Token Factory: live model catalogue (public, no key) ---------------- */
  async function listModels() {
    const res = await api('factory', '/v2/models', { noKey: true, timeout: 20000 });
    const data = await res.json();
    const list = Array.isArray(data) ? data : data.data || [];
    cfg.onResult('factory', true, list.length + ' models');
    return list;
  }

  return {
    BASE, MODELS, LANG_SUPPORT, VOICES, configure, supports, pickLang, orCode, friendlyApiError,
    chat, chatJson, parseJsonReply, decide, transcribe, synthesize, speakerFor, splitText,
    translate, lostTerms, dictate, extractDocument, startDub, dubStatus, listModels,
  };
})();

if (typeof module !== 'undefined') module.exports = { Sarvam, ApiError };
