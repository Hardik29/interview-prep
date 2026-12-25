'use strict';

/* ============================================================
   Interview Prep PWA — app logic
   Sarvam API: chat (v2), speech-to-text (saaras:v4), text-to-speech (bulbul:v3)
   ============================================================ */

const BUILD = 'v4.0 · 2026-12-25';
const SARVAM = 'https://api.sarvam.ai';
const CHAT_MODEL = 'sarvam-105b';
const STT_MODEL = 'saaras:v4';
const TTS_MODEL = 'bulbul:v3';
const STORE_KEY = 'interviewprep.v1';
const API_KEY_STORE = 'interviewprep.apikey';

const LANGS = [
  { code: 'en-IN', name: 'English' },
  { code: 'hi-IN', name: 'हिन्दी (Hindi)' },
  { code: 'bn-IN', name: 'বাংলা (Bengali)' },
  { code: 'gu-IN', name: 'ગુજરાતી (Gujarati)' },
  { code: 'kn-IN', name: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml-IN', name: 'മലയാളം (Malayalam)' },
  { code: 'mr-IN', name: 'मराठी (Marathi)' },
  { code: 'od-IN', name: 'ଓଡ଼ିଆ (Odia)' },
  { code: 'pa-IN', name: 'ਪੰਜਾਬੀ (Punjabi)' },
  { code: 'ta-IN', name: 'தமிழ் (Tamil)' },
  { code: 'te-IN', name: 'తెలుగు (Telugu)' },
];

const DEFAULTS = {
  apiKey: '',
  language: 'en-IN',
  voice: 'female',
  autospeak: true,
  resumeText: '',
  resumeName: '',
  profile: null,
  jobs: [],
  jobsAt: 0,
  history: [],
  targets: [],
  gaps: [],
  practice: null,
  practiceDraft: { role: '', company: '', jd: '', round: 'Mixed', count: 5 },
};

/* ---------------- tiny helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function fmtDate(ms) {
  if (!ms) return '';
  try { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
  catch { return ''; }
}
function fmtScore(n) { const v = Number(n); return Number.isFinite(v) ? v.toFixed(1) : '—'; }
function langName(code) { const l = LANGS.find((x) => x.code === code); return l ? l.name.replace(/\s*\(.*\)$/, '') : 'English'; }

let toastTimer;
function toast(msg, kind = '') {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast show ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 3600);
}
function setErr(id, msg) {
  const el = $('#' + id);
  if (!el) return;
  el.textContent = msg || '';
  if (msg && /Settings/.test(msg)) {
    const a = document.createElement('a');
    a.href = '#settings';
    a.textContent = ' Open Settings';
    a.className = 'errlink';
    el.appendChild(a);
  }
  el.hidden = !msg;
}
function setBusy(text) {
  const el = $('#busy');
  if (!el) return;
  el.hidden = !text;
  el.textContent = text || '';
  document.body.classList.toggle('busy', !!text);
}

/* ---------------- state ---------------- */
let dbReady = false;
let dbFailed = false;
const ui = { jobFilter: 'all', gapError: null, quiz: null };

function readState() {
  const base = structuredClone(DEFAULTS);
  let saved = null;
  try {
    if (dbReady) saved = DB.kvGet('state', null);
    else { const raw = localStorage.getItem(STORE_KEY); if (raw) saved = JSON.parse(raw); }
  } catch (e) { saved = null; }
  const apiKey = localStorage.getItem(API_KEY_STORE) || (saved && saved.apiKey) || '';
  const out = Object.assign(base, saved || {}, { apiKey });
  out.practiceDraft = Object.assign(base.practiceDraft, (saved && saved.practiceDraft) || {});
  return out;
}

let state = structuredClone(DEFAULTS);

let saveTimer = null;
let saveDirty = false;
let saveInFlight = false;

function save() {
  try {
    localStorage.setItem(API_KEY_STORE, state.apiKey || '');
    if (!dbReady) { localStorage.setItem(STORE_KEY, JSON.stringify(Object.assign({}, state, { apiKey: '' }))); return; }
  } catch (e) {
    toast('Could not save: ' + (e.message || e), 'err');
    return;
  }
  saveDirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
}

async function flushSave() {
  if (saveInFlight || !saveDirty) return;
  saveDirty = false;
  saveInFlight = true;
  try {
    await DB.kvSet('state', Object.assign({}, state, { apiKey: '' }));
  } catch (e) {
    toast('Could not save to the database: ' + (e.message || e), 'err');
  } finally {
    saveInFlight = false;
    if (saveDirty) { clearTimeout(saveTimer); saveTimer = setTimeout(flushSave, 60); }
  }
}

/* ---------------- Sarvam API ---------------- */
class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

function friendlyApiError(status, detail) {
  let base = 'Sarvam API error ' + status + (detail ? ': ' + String(detail).slice(0, 300) : '');
  if (status === 401 || status === 403) base += ' — check that your Sarvam API key is correct (Settings → Test key).';
  else if (402) base += ' — your Sarvam account has no credits left.';
  else if (status === 429) base += ' — rate limit hit. Wait a minute and try again.';
  return base;
}

async function sarvamFetch(path, options) {
  if (!state.apiKey) throw new ApiError('Add your Sarvam API key in Settings first.', 0);
  let res;
  try {
    res = await fetch(SARVAM + path, options);
  } catch (e) {
    throw new ApiError('Could not reach the Sarvam API. Check your internet connection and try again.', 0);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = (j && j.error && j.error.message) || (typeof (j && j.detail) === 'string' ? j.detail : '') || JSON.stringify(j);
    } catch (e2) { /* body was not JSON */ }
    throw new ApiError(friendlyApiError(res.status, detail), res.status);
  }
  return res;
}

async function sarvamChat(messages, opts = {}) {
  const baseTokens = opts.maxTokens == null ? 2000 : opts.maxTokens;
  for (let attempt = 0; ; attempt++) {
    const body = {
      model: CHAT_MODEL,
      messages,
      temperature: opts.temperature == null ? 0.4 : opts.temperature,
      max_tokens: Math.round(baseTokens * Math.pow(2, attempt)),
      reasoning_effort: opts.reasoning || 'none',   // with reasoning on, the token budget is spent on reasoning and content comes back empty
    };
    const res = await sarvamFetch('/v2/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-subscription-key': state.apiKey },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    const choice = data && data.choices && data.choices[0];
    const content = choice && choice.message && choice.message.content;
    if (content) return content;
    // empty reply because the budget ran out -> retry with double the tokens (max 3 tries)
    if (choice && choice.finish_reason === 'length' && attempt < 2) continue;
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

function asStrArr(v) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === 'string' ? x : (x && (x.name || x.skill || x.title)) || '')).map((s) => s.trim()).filter(Boolean).slice(0, 20);
}

/* ---------------- speech ---------------- */
async function transcribe(blob, langCode) {
  const fd = new FormData();
  const type = blob.type || 'audio/webm';
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
  fd.append('file', blob, 'answer.' + ext);
  fd.append('model', STT_MODEL);
  if (langCode) fd.append('language_code', langCode);
  const res = await sarvamFetch('/speech-to-text', {
    method: 'POST',
    headers: { 'api-subscription-key': state.apiKey },
    body: fd,
  });
  const data = await res.json();
  return String((data && data.transcript) || '').trim();
}

function speakerFor(lang, voice) {
  if (voice === 'male') return 'shubh';
  if (lang === 'ml-IN' || lang === 'od-IN') return 'neha';
  return 'ishita';
}

let currentAudio = null;
function stopSpeaking() {
  if (currentAudio) {
    try { currentAudio.pause(); } catch (e) { /* ignore */ }
    currentAudio = null;
  }
}

async function speak(text, langCode) {
  stopSpeaking();
  const lang = langCode || state.language;
  const res = await sarvamFetch('/text-to-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': state.apiKey },
    body: JSON.stringify({
      text: String(text).slice(0, 2500),
      language_code: lang,
      model: TTS_MODEL,
      speaker: speakerFor(lang, state.voice),
      pace: 1.0,
    }),
  });
  const data = await res.json();
  const b64 = data && data.audios && data.audios[0];
  if (!b64) throw new ApiError('Sarvam returned no audio for this text.', 0);
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  const audio = new Audio(url);
  currentAudio = audio;
  audio.onended = () => { URL.revokeObjectURL(url); if (currentAudio === audio) currentAudio = null; };
  await audio.play();
}

/* ---------------- resume parsing ---------------- */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-src="' + src + '"]');
    if (existing) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.dataset.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the file reader library (no internet?). Paste the resume text instead.'));
    document.head.appendChild(s);
  });
}

async function readPdf(file) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4/build/pdf.worker.min.mjs';
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let line = [], lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? it.transform[5] : 0;
      if (lastY !== null && Math.abs(y - lastY) > 2) { out += line.join(' ').replace(/\s+/g, ' ') + '\n'; line = []; }
      if (it.str && it.str.trim()) line.push(it.str);
      lastY = y;
    }
    if (line.length) out += line.join(' ') + '\n';
  }
  return out.trim();
}

async function readDocx(file) {
  await loadScript('https://cdn.jsdelivr.net/npm/mammoth@1/mammoth.browser.min.js');
  const buf = await file.arrayBuffer();
  const result = await window.mammoth.extractRawText({ arrayBuffer: buf });
  return String((result && result.value) || '').trim();
}

async function handleResumeFile(file) {
  if (!file) return;
  const name = file.name.toLowerCase();
  setErr('resume-err', '');
  setBusy('Reading ' + file.name + '…');
  try {
    let text;
    if (name.endsWith('.txt') || name.endsWith('.md')) text = await file.text();
    else if (name.endsWith('.pdf')) text = await readPdf(file);
    else if (name.endsWith('.docx')) text = await readDocx(file);
    else throw new Error('Unsupported file type. Use PDF, DOCX or TXT — or paste the text.');
    text = (text || '').replace(/\u0000/g, '').trim();
    if (text.length < 40) throw new Error('No readable text found in that file. If it is a scanned PDF, paste the text instead.');
    state.resumeText = text;
    state.resumeName = file.name;
    state.profile = null;
    save();
    renderResume(); renderHome();
    toast('Resume loaded from ' + file.name);
  } catch (e) {
    setErr('resume-err', e.message || String(e));
  } finally {
    setBusy('');
    const inp = $('#resume-file');
    if (inp) inp.value = '';
  }
}

/* ---------------- PII scrub: personal details never leave the browser ---------------- */
const PII_LINE_RE = /\b(date of birth|d\.?o\.?b\.?|born on|age\s*[:.]|gender|sex\s*[:.]|marital status|nationality|religion|caste|category\s*:|father'?s? name|mother'?s? name|passport|aadha?r|aadhaar|pan\s*(no|number|card)?\s*[:.]|address\s*[:.]|permanent address|current address|residential address|linkedin|github|gitlab|portfolio|personal website|website\s*[:.])/i;

const CITY_LINE_RE = /^(bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|chennai|kolkata|pune|ahmedabad|jaipur|surat|lucknow|nagpur|indore|bhopal|patna|vadodara|ghaziabad|ludhiana|agra|nashik|meerut|rajkot|varanasi|aurangabad|amritsar|ranchi|coimbatore|jabalpur|gwalior|vijayawada|jodhpur|madurai|raipur|chandigarh|guwahati|mysuru|mysore|kochi|ernakulam|thiruvananthapuram|trivandrum|dehradun|noida|gurugram|gurgaon|kozhikode|thrissur|sonipat|rohtak|panipat|faridabad)\b/i;

const JOB_WORD_RE = /\b(data|analyst|analytics|engineer|engineering|developer|manager|designer|consultant|scientist|architect|intern|lead|senior|junior|software|business|product|project|marketing|sales|finance|operations|research|student|associate|specialist|director|head|officer|executive|administrator|accountant|teacher|professor|resume|curriculum|vitae)\b/i;

function looksLikePersonName(s) {
  const t = String(s || '').trim();
  if (!t || t.length > 50) return false;
  if (/\d|@|https?:/i.test(t)) return false;
  if (!/^[A-Za-z .'\-]+$/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  if (JOB_WORD_RE.test(t)) return false;
  return words.filter((w) => /^[A-Z]/.test(w)).length >= 2;
}

function scrubPii(text) {
  let t = String(text || '');
  // contact details, wherever they appear
  t = t.replace(/(?:https?:\/\/|www\.)\S+/gi, ' ');                          // urls
  t = t.replace(/\b(?:linkedin|github|gitlab|behance|dribbble|twitter|x)\.com\/\S+/gi, ' '); // profile links
  t = t.replace(/\+?\d[\d\s().-]{8,}\d/g, (m) => {                           // phone numbers (10–13 digits)
    const digits = m.replace(/\D/g, '');
    return (digits.length >= 10 && digits.length <= 13) ? ' ' : m;
  });
  // drop whole lines that are personal fields (address, DOB, gender, marital status, …)
  const lines = t.split(/\r?\n/);
  const out = [];
  let personName = '';
  let seenFirst = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sLine = line.trim();
    // the first non-empty line of a resume is usually the candidate's name (maybe with a title after a dash)
    if (!seenFirst && sLine) {
      seenFirst = true;
      const head = sLine.split(/\s+[|—–-]\s+/)[0].trim();
      if (looksLikePersonName(head)) { personName = head; continue; }
    }
    if (/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(sLine)) continue;               // contact line with an email — drop it whole
    if ((sLine.match(/\d/g) || []).length >= 10) continue;                    // contact line with a phone number
    if (PII_LINE_RE.test(sLine)) continue;
    if (/^(name|full name|candidate name)\s*:/i.test(sLine)) continue;
    if (/^(e-?mail|phone|mobile|contact|tel|cell)\b/i.test(sLine)) continue;   // contact line left empty after scrubbing
    if (i < 8 && CITY_LINE_RE.test(sLine)) continue;   // "Bengaluru, Karnataka" / "Bengaluru 560001" in the contact block
    if (!/[A-Za-z0-9]/.test(sLine)) continue;           // nothing left after scrubbing (" | ", "---")
    out.push(line);
  }
  let res = out.join('\n').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (personName) {
    const re = new RegExp(personName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    res = res.replace(re, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  }
  return res;
}

/* ---------------- resume analysis ---------------- */
async function analyseResume() {
  const text = state.resumeText.trim();
  if (text.length < 60) { setErr('resume-err', 'Add your resume text first (at least a few lines).'); return; }
  if (!state.apiKey) { setErr('resume-err', 'Add your Sarvam API key in Settings first.'); return; }
  setErr('resume-err', '');
  setBusy('Reading your resume…');
  try {
    const sys = 'You are a careful recruiter and career coach. Reply with valid JSON only — no prose, no markdown fences.';
    const user = [
      'Read this resume and summarise the candidate in a form a job-search app can use.',
      '',
      'RESUME:',
      scrubPii(text).slice(0, 8000),
      '',
      'Return JSON with exactly these keys:',
      '{"headline": "one short line describing the candidate",',
      ' "yearsExperience": number,',
      ' "roles": ["up to 4 job titles this candidate should apply for"],',
      ' "skills": ["up to 15 concrete skills found in the resume"],',
      ' "strengths": ["3 short lines"],',
      ' "gaps": ["3 short lines on what is missing or weak for those roles"],',
      ' "queries": ["3 short job-search keyword phrases, e.g. data analyst"]}',
    ].join('\n');
    const raw = await sarvamChat([{ role: 'system', content: sys }, { role: 'user', content: user }], { maxTokens: 1200, temperature: 0.3 });
    const p = parseJsonReply(raw);
    state.profile = {
      headline: String(p.headline || ''),
      yearsExperience: Number(p.yearsExperience) || 0,
      roles: asStrArr(p.roles),
      skills: asStrArr(p.skills),
      strengths: asStrArr(p.strengths),
      gaps: asStrArr(p.gaps),
      queries: asStrArr(p.queries),
    };
    setErr('jobs-err', '');
    save();
    renderResume(); renderHome(); renderPractice(); renderJobs();
    toast('Resume analysed.');
  } catch (e) {
    setErr('resume-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

/* ---------------- job feeds (free, keyless, CORS-enabled) ---------------- */
function stripHtml(html) {
  if (!html) return '';
  try {
    let t = String(html);
    for (let i = 0; i < 3; i++) {                 // feeds sometimes double/triple-encode their HTML
      const next = new DOMParser().parseFromString(t, 'text/html').body.textContent || '';
      if (next === t) break;
      t = next;
    }
    return t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  } catch (e) { return String(html).replace(/<[^>]+>/g, ' '); }
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function fetchArbeitnow() {
  const data = await getJson('https://www.arbeitnow.com/api/job-board-api?page=1');
  return (data.data || []).map((j) => ({
    id: 'arb-' + j.slug,
    source: 'Arbeitnow',
    title: j.title || '',
    company: j.company_name || '',
    location: j.location || '',
    remote: !!j.remote,
    url: j.url || '',
    tags: j.tags || [],
    date: j.created_at ? j.created_at * 1000 : 0,
    desc: stripHtml(j.description || ''),
  }));
}

async function fetchRemotive() {
  const data = await getJson('https://remotive.com/api/remote-jobs?limit=50');
  return (data.jobs || []).map((j) => ({
    id: 'rem-' + j.id,
    source: 'Remotive',
    title: j.title || '',
    company: j.company_name || '',
    location: j.candidate_required_location || '',
    remote: true,
    url: j.url || '',
    tags: j.tags || [],
    date: Date.parse(j.publication_date) || 0,
    desc: stripHtml(j.description || ''),
  }));
}

async function fetchJobicy() {
  const data = await getJson('https://jobicy.com/api/v2/remote-jobs?count=100');
  return (data.jobs || []).map((j) => ({
    id: 'job-' + j.id,
    source: 'Jobicy',
    title: j.jobTitle || '',
    company: j.companyName || '',
    location: j.jobGeo || '',
    remote: true,
    url: j.url || '',
    tags: [].concat(j.jobIndustry || [], j.jobType || []),
    date: Date.parse(j.pubDate) || 0,
    desc: stripHtml(j.jobDescription || j.jobExcerpt || ''),
  }));
}

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'you', 'are', 'was', 'were', 'have', 'has', 'had', 'job', 'jobs', 'role', 'roles', 'work', 'working', 'experience', 'years', 'based', 'india', 'remote', 'company', 'team', 'teams', 'will', 'who', 'what', 'into', 'over', 'under', 'about', 'their', 'they', 'them', 'than', 'then', 'also', 'more', 'most', 'such', 'using', 'use', 'used', 'new', 'all', 'any', 'can', 'may', 'not', 'but', 'out', 'own', 'per', 'via', 'senior', 'junior', 'lead', 'staff']);

function buildKeywords(profile) {
  const set = new Set();
  const add = (s) => {
    const t = String(s || '').toLowerCase().replace(/[^a-z0-9+#. ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length >= 3 && !STOP.has(t)) set.add(t);
  };
  [].concat(profile.queries || [], profile.roles || [], profile.skills || []).forEach(add);
  [].concat(profile.roles || [], profile.queries || []).forEach((p) => {
    String(p).toLowerCase().split(/[^a-z0-9+#]+/).forEach((w) => { if (w.length >= 4) add(w); });
  });
  return Array.from(set).slice(0, 80);
}

function rankJobs(jobs, keywords) {
  const seen = new Set();
  const scored = [];
  for (const j of jobs) {
    const key = (j.title + '|' + j.company).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const title = (j.title || '').toLowerCase();
    const tags = (j.tags || []).join(' ').toLowerCase();
    const desc = (j.desc || '').toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (title.includes(kw)) score += 5;
      else if (tags.includes(kw)) score += 3;
      else if (desc.includes(kw)) score += 1;
    }
    if (score > 0) {
      const loc = ((j.location || '') + ' ' + (j.remote ? 'remote' : '')).toLowerCase();
      if (/india|bengaluru|bangalore|hyderabad|pune|chennai|mumbai|noida|gurugram|delhi|remote|worldwide|anywhere|apac|asia/.test(loc)) score += 3;
      else if (loc.trim()) score -= 2;   // a country we cannot hire from
      const yrs = Number((state.profile && state.profile.yearsExperience) || 0);
      if (yrs && yrs < 5 && /\b(senior|sr\.?|staff|principal|manager|director|head|lead)\b/i.test(j.title || '')) score -= 4;
      const txt = ((j.title || '') + ' ' + (j.desc || '').slice(0, 400)).toLowerCase();
      const deHits = (txt.match(/\b(und|der|die|das|mit|für|wir|sie|ihre|bewerbung|stellenangebot|m\/w\/d|deutsch)\b/g) || []).length;
      if (deHits >= 2) score -= 6;   // German-language posting
      scored.push({ job: j, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || (b.job.date || 0) - (a.job.date || 0));
  return scored.slice(0, 30).map((s) => Object.assign({}, s.job, { desc: (s.job.desc || '').slice(0, 2500), score: s.score }));
}

async function findJobs() {
  if (!state.profile) { setErr('jobs-err', 'Analyse your resume first (Resume tab) so I know what to match.'); return; }
  setErr('jobs-err', '');
  setBusy('Fetching live job feeds…');
  const sources = [
    ['Arbeitnow', fetchArbeitnow],
    ['Remotive', fetchRemotive],
    ['Jobicy', fetchJobicy],
  ];
  let all = [];
  const failures = [];
  try {
    const results = await Promise.allSettled(sources.map((s) => s[1]()));
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') all = all.concat(r.value);
      else failures.push(sources[i][0] + ' (' + ((r.reason && r.reason.message) || 'failed') + ')');
    });
    if (!all.length) {
      setErr('jobs-err', 'Could not load any job feed' + (failures.length ? ': ' + failures.join(', ') : '') + '. Check your internet connection and try again.');
      return;
    }
    const keywords = buildKeywords(state.profile);
    const ranked = rankJobs(all, keywords);
    state.jobs = ranked;
    state.jobsAt = Date.now();
    save();
    renderJobs(); renderHome();
    if (!ranked.length) setErr('jobs-err', 'Fetched ' + all.length + ' jobs but none matched your keywords. Try the official search links below, or add more skills to your resume.');
    else if (failures.length) setErr('jobs-err', 'Some feeds were skipped: ' + failures.join(', '));
  } catch (e) {
    setErr('jobs-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

function officialSearchLinks(role, location) {
  const q = (role || '').trim() || (state.profile && ((state.profile.roles || [])[0] || (state.profile.queries || [])[0])) || '';
  if (!q) return [];
  const loc = (location || '').trim();
  const place = loc || 'India';
  const enc = encodeURIComponent(q);
  const slug = q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const citySlug = loc ? loc.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : '';
  return [
    { name: 'LinkedIn Jobs', url: 'https://www.linkedin.com/jobs/search/?keywords=' + enc + '&location=' + encodeURIComponent(place) },
    { name: 'Naukri', url: slug ? 'https://www.naukri.com/' + slug + '-jobs' + (citySlug ? '-in-' + citySlug : '') : 'https://www.naukri.com/' },
    { name: 'Indeed India', url: 'https://in.indeed.com/jobs?q=' + enc + '&l=' + encodeURIComponent(place) },
    { name: 'Google Jobs', url: 'https://www.google.com/search?q=' + encodeURIComponent(q + ' jobs in ' + place) + '&ibp=htl;jobs' },
  ];
}

/* ---------------- practice ---------------- */
function roundRule(round) {
  if (round === 'Technical') return 'Technical round — EVERY question must test a role skill or a technical decision. No "tell me about yourself", no HR questions. type must be "technical".';
  if (round === 'HR / screening') return 'HR / screening round — every question is about motivation, background, fit, salary, notice period or career goals. type must be "hr".';
  if (round === 'Behavioural (STAR)') return 'Behavioural round — every question asks for a real past example (STAR story). type must be "behavioural".';
  return 'Mixed round — 1 HR/motivation question first, then behavioural and technical questions.';
}

function generateQuestionsPrompt(cfg) {
  const lang = langName(state.language);
  const sys = 'You are an experienced hiring manager who writes realistic interview questions. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [
    'CANDIDATE RESUME:',
    scrubPii(state.resumeText).slice(0, 6000),
    '',
    'TARGET ROLE: ' + (cfg.role || 'not specified'),
    'COMPANY: ' + (cfg.company || 'not specified'),
    'ROUND: ' + cfg.round,
    'JOB DESCRIPTION:',
    cfg.jd ? cfg.jd.slice(0, 4000) : 'not provided',
    '',
    'ROUND RULE: ' + roundRule(cfg.round),
    '',
    'Write ' + cfg.count + ' interview questions for this candidate:',
    '- probe specific claims, projects and gaps in the resume',
    '- include questions drawn from the job description when one is given',
    'Each question: ONE sentence, at most 30 words, asking one thing only. Never join two questions with "and" (e.g. no "walk me through X and explain Y"). No yes/no questions.',
    'Every question must be written in ' + lang + (state.language === 'en-IN' ? '' : ' (use its own script)') + '.',
    '',
    'Return JSON: {"questions":[{"q":"...","type":"hr|behavioural|technical","why":"one short line on what the interviewer is checking"}]}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function generateQuestions(cfg) {
  const raw = await sarvamChat(generateQuestionsPrompt(cfg), { maxTokens: 2000, temperature: 0.5 });
  const parsed = parseJsonReply(raw);
  const list = (parsed && parsed.questions) || [];
  const qs = list.map((q) => (typeof q === 'string' ? { q, type: 'general', why: '' } : { q: String(q.q || q.question || ''), type: String(q.type || 'general'), why: String(q.why || '') })).filter((q) => q.q.trim());
  if (!qs.length) throw new Error('The model did not return any questions. Try again.');
  return qs.slice(0, cfg.count);
}

function evaluatePrompt(q, answer) {
  const lang = langName(state.language);
  const sys = 'You are a strict but fair interview coach. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [
    'CANDIDATE RESUME (excerpt):',
    scrubPii(state.resumeText).slice(0, 3000),
    '',
    'TARGET ROLE: ' + (state.practice.role || 'not specified'),
    'QUESTION: ' + q.q,
    '',
    "CANDIDATE'S ANSWER:",
    answer,
    '',
    'Score the answer 0-10 on relevance, structure, specificity and evidence from the resume.',
    'Write the "improve" items as short IMPERATIVE sentences (e.g. "Add the number to the dashboard result").',
    'Do not penalise plausible detail that is not written in the resume.',
    'The modelAnswer must be a complete 4-6 sentence answer in the candidate\'s voice.',
    'Write every string in ' + lang + (state.language === 'en-IN' ? '' : ' (use its own script)') + '.',
    'Return JSON: {"score": <number 0-10>, "verdict": "strong|ok|weak", "good": ["2-3 short points"], "improve": ["2-3 short points"], "modelAnswer": "a 4-6 sentence model answer", "followUp": "one follow-up question"}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function evaluateAnswer(q, answer) {
  const raw = await sarvamChat(evaluatePrompt(q, answer), { maxTokens: 1500, temperature: 0.3 });
  const p = parseJsonReply(raw);
  return {
    score: Math.max(0, Math.min(10, Number(p.score) || 0)),
    verdict: String(p.verdict || '').toLowerCase(),
    good: asStrArr(p.good),
    improve: asStrArr(p.improve),
    modelAnswer: String(p.modelAnswer || '').trim(),
    followUp: String(p.followUp || '').trim(),
  };
}

/* ---- animated topic explainer (shown when an answer is weak) ---- */
function explainPrompt(q, ans) {
  const lang = langName(state.language);
  const sys = 'You are an interview coach who explains ideas in plain words. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [
    'The candidate answered this interview question weakly.',
    'QUESTION: ' + q.q,
    "CANDIDATE'S ANSWER: " + String(ans.text || '').slice(0, 1500),
    'SCORE: ' + ans.feedback.score + '/10',
    'FEEDBACK GAPS: ' + (ans.feedback.improve || []).join('; '),
    'TARGET ROLE: ' + (state.practice.role || 'not specified'),
    '',
    'Explain the topic behind this question so the candidate can answer it next time. Stay factually correct — if you are not sure about a product-specific detail, keep the explanation general.',
    'Write everything in ' + lang + (state.language === 'en-IN' ? '' : ' (use its own script)') + '.',
    'Also pick ONE mini-simulation ONLY if it truly matches the concept: "partitions" (rows spread across partitions / data skew / salting), "pipeline" (data flowing through stages), "beforeafter" (a metric that got better), "steps" (a process in order), "watermark" (ONLY for event time vs processing time / late-arriving streaming events), or "cache" (ONLY for cache hit/miss or cache-aside). If none fits, use "none" — do not force a scene.',
    'For "pipeline" add simData.stages: three short stage names for THIS topic. For "beforeafter" add simData.before, simData.after and simData.unit (use the numbers in your example).',
    'Return JSON: {"topic":"2-4 words","oneLiner":"one sentence: what this topic is","points":[{"title":"2-5 words","detail":"one short sentence"} ... 3 to 4 points, in the order they should be learned],"example":"a concrete mini example in 1-2 sentences","tryThis":"one sentence: what to do differently next time","sim":"partitions|pipeline|beforeafter|steps|watermark|cache|none","simData":{"before":0,"after":0,"unit":"%","stages":["","",""]}}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function explainTopic() {
  const s = state.practice;
  if (!s || s.phase !== 'feedback') return;
  const ans = s.answers.find((a) => a.qIndex === s.idx);
  if (!ans) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  const q = s.questions[s.idx];
  setBusy('Building your animated explanation…');
  try {
    const raw = await sarvamChat(explainPrompt(q, ans), { maxTokens: 1200, temperature: 0.4 });
    const p = parseJsonReply(raw);
    const points = (Array.isArray(p.points) ? p.points : [])
      .map((x) => ({ title: String((x && x.title) || ''), detail: String((x && x.detail) || '') }))
      .filter((x) => x.title || x.detail)
      .slice(0, 4);
    if (!points.length) throw new Error('The model did not return explanation points. Try again.');
    s.explainer = {
      qIndex: s.idx,
      topic: String(p.topic || ''),
      oneLiner: String(p.oneLiner || ''),
      points,
      example: String(p.example || ''),
      tryThis: String(p.tryThis || ''),
      sim: String(p.sim || ''),
      simData: (p.simData && typeof p.simData === 'object') ? p.simData : null,
    };
    save();
    renderPractice();
    toast('Explained — watch the animation.');
  } catch (e) {
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
  }
}

/* ---------------- concept mini-sims (SVG + anime.js) ---------------- */
function simHtml(kind, data) {
  if (!kind || kind === 'none') return '';
  const d = data && typeof data === 'object' ? data : {};
  return `<div class="sim" data-sim="${esc(kind)}" data-data="${esc(JSON.stringify(d))}"><div class="sim-cap"></div><svg class="sim-svg" viewBox="0 0 320 150" role="img" aria-label="Animated concept"></svg></div>`;
}

const SIM_CAPS = {
  watermark: [[0, 'Events on time — watermark at 220 has passed.'], [1500, 'A late event arrives; its timestamp is behind the watermark — dropped.']],
  cache: [[0, 'Request 1 asks for a key the cache holds.'], [850, 'HIT: served from cache.'], [3100, 'Request 2 misses: read from the database, then fill the cache.']],
};

function playSim() {
  const box = document.querySelector('.explainer .sim');
  if (!box) return;
  if (!window.anime) { box.remove(); return; }
  const svg = box.querySelector('.sim-svg');
  const cap = box.querySelector('.sim-cap');
  const kind = box.dataset.sim;
  let data = {};
  try { data = JSON.parse(box.dataset.data || '{}') || {}; } catch (e) { data = {}; }
  svg.setAttribute('viewBox', ['partitions', 'beforeafter'].includes(kind) ? '0 0 320 214' : '0 0 320 150');
  if (SIM_CAPS[kind]) box.dataset.caps = JSON.stringify(SIM_CAPS[kind]);
  try {
    if (kind === 'partitions') simPartitions(svg, cap);
    else if (kind === 'pipeline') simPipeline(svg, cap, data);
    else if (kind === 'beforeafter') simBeforeAfter(svg, cap, data);
    else if (kind === 'watermark') simWatermark(svg, cap);
    else if (kind === 'cache') simCache(svg, cap, data);
    else simSteps(svg, cap);
  } catch (e) { console.warn('sim failed', e); }
}

function simPartitions(svg, cap) {
  const P = [16, 88, 160, 232], PW = 56, TOP = 96, H = 60;
  const dots = [];
  for (let i = 0; i < 12; i++) dots.push({ x: 28 + (i % 6) * 46, y: 26 + Math.floor(i / 6) * 22 });
  let s = '';
  for (let i = 0; i < 4; i++) {
    s += `<rect class="sim-part" x="${P[i]}" y="${TOP}" width="${PW}" height="${H}" rx="8"></rect>`;
    s += `<rect class="sim-bar" x="${P[i] + 5}" y="${TOP + 5}" width="${PW - 10}" height="${H - 10}" rx="5"></rect>`;
    s += `<text class="sim-plabel" x="${P[i] + PW / 2}" y="${TOP + H + 16}" text-anchor="middle">P${i + 1}</text>`;
    s += `<text class="sim-count" x="${P[i] + PW / 2}" y="${TOP + H + 34}" text-anchor="middle">0</text>`;
  }
  s += '<text class="sim-hint" x="160" y="12" text-anchor="middle">salt: key → key_0 … key_3</text>';
  dots.forEach((d, i) => { s += `<circle class="sim-dot" cx="${d.x}" cy="${d.y}" r="6"></circle>`; });
  svg.innerHTML = s;

  const dotEls = Array.from(svg.querySelectorAll('.sim-dot'));
  const bars = Array.from(svg.querySelectorAll('.sim-bar'));
  const counts = Array.from(svg.querySelectorAll('.sim-count'));
  const hint = svg.querySelector('.sim-hint');
  anime.set(bars, { scaleY: 0 });
  anime.set(dotEls, { opacity: 0, scale: 0 });
  anime.set(hint, { opacity: 0 });

  const cx = P[0] + PW / 2, cy = TOP + H / 2;
  const skew = dots.map((d, i) => ({ x: cx - d.x + ((i % 3) - 1) * 9, y: cy - d.y + (Math.floor(i / 3) % 3 - 1) * 9 }));
  const spread = dots.map((d, i) => {
    const p = i % 4;
    return { x: (P[p] + PW / 2) - cx + ((Math.floor(i / 4) % 3) - 1) * 9, y: (Math.floor(i / 4) % 3 - 1) * 9 };
  });
  dotEls.forEach((el, i) => {
    el.dataset.tx = String(i % 4 === 0 ? skew[i].x : skew[i].x + spread[i].x);
    el.dataset.ty = String(i % 4 === 0 ? skew[i].y : skew[i].y + spread[i].y);
  });
  cap.textContent = 'Skewed: all 12 rows land in partition 1 — one task does everything.';

  const tl = anime.timeline({ easing: 'easeInOutQuad' });
  tl.add({ targets: dotEls, opacity: [0, 1], scale: [0, 1], translateX: (el, i) => skew[i].x, translateY: (el, i) => skew[i].y, duration: 950, delay: anime.stagger(40) }, 100);
  tl.add({ targets: bars[0], scaleY: 1, duration: 450, easing: 'easeOutCubic', complete: () => { bars[0].classList.add('over'); counts[0].textContent = '12'; } }, 1150);
  tl.add({ targets: bars[0], scaleY: [1, 1.08, 1], duration: 420, easing: 'easeInOutQuad' }, 1620);   // overload pulse
  tl.add({ targets: hint, opacity: [0, 1], duration: 300 }, 1900);
  tl.add({ targets: { v: 0 }, v: 1, duration: 1, complete: () => { cap.textContent = 'Salted: the rows spread across all 4 partitions — the work is balanced.'; } }, 2150);
  const moving = dotEls.filter((el, i) => i % 4 !== 0);
  tl.add({ targets: moving, translateX: (el) => Number(el.dataset.tx), translateY: (el) => Number(el.dataset.ty), duration: 700, delay: anime.stagger(40) }, 2150);
  tl.add({ targets: bars.slice(1), scaleY: 0.25, duration: 450, easing: 'easeOutCubic' }, 2600);
  tl.add({ targets: bars[0], scaleY: 0.25, duration: 450, easing: 'easeOutCubic', complete: () => { bars[0].classList.remove('over'); counts.forEach((c) => { c.textContent = '3'; }); } }, 2600);
  tl.add({ targets: hint, opacity: [1, 0], duration: 300 }, 3100);
}

function simPipeline(svg, cap, data) {
  const stages = (data && Array.isArray(data.stages) && data.stages.length >= 3)
    ? data.stages.slice(0, 3).map((x) => String(x).slice(0, 24))
    : ['Source', 'Transform', 'Store'];
  const fit = (t) => (t.length > 11 ? ' textLength="80" lengthAdjust="spacingAndGlyphs"' : '');
  svg.innerHTML = `
    <rect class="sim-box" x="8" y="44" width="88" height="64" rx="10"></rect>
    <text class="sim-t" x="52" y="80" text-anchor="middle"${fit(stages[0])}>${esc(stages[0])}</text>
    <rect class="sim-box" x="116" y="44" width="88" height="64" rx="10"></rect>
    <text class="sim-t" x="160" y="80" text-anchor="middle"${fit(stages[1])}>${esc(stages[1])}</text>
    <rect class="sim-box" x="224" y="44" width="88" height="64" rx="10"></rect>
    <text class="sim-t" x="268" y="80" text-anchor="middle"${fit(stages[2])}>${esc(stages[2])}</text>
    <line class="sim-arrow" x1="96" y1="76" x2="116" y2="76"></line>
    <line class="sim-arrow" x1="204" y1="76" x2="224" y2="76"></line>
    <line class="sim-flow" x1="8" y1="124" x2="312" y2="124"></line>`;
  for (let i = 0; i < 4; i++) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', 20); c.setAttribute('cy', 124); c.setAttribute('r', 6); c.setAttribute('class', 'sim-dot');
    svg.appendChild(c);
  }
  const dots = Array.from(svg.querySelectorAll('.sim-dot'));
  anime.set(dots, { opacity: 0 });
  cap.textContent = 'A pipeline: ' + stages.join(' → ');
  anime({ targets: dots, opacity: [0, 1, 1, 0], translateX: [0, 280], duration: 1700, easing: 'linear', delay: anime.stagger(380), loop: true });
  const mid = svg.querySelectorAll('.sim-box')[1];
  anime({ targets: mid, scale: [1, 1.05, 1], duration: 1200, easing: 'easeInOutQuad', loop: true, delay: 700 });
}

function simBeforeAfter(svg, cap, data) {
  const before = Number(data && data.before) || 100;
  const after = Number(data && data.after) || 60;
  const unit = (data && data.unit) ? String(data.unit).slice(0, 6) : '%';
  const ratio = before > 0 ? Math.max(0.05, Math.min(1, after / before)) : 0.6;
  const drop = Math.round((1 - ratio) * 100);
  svg.innerHTML = `
    <text class="sim-t" x="24" y="56">Before</text>
    <text class="sim-num" id="sim-num-b" x="296" y="56" text-anchor="end">${esc(String(before) + unit)}</text>
    <rect class="sim-track" x="24" y="66" width="272" height="30" rx="8"></rect>
    <rect class="sim-fill" x="24" y="66" width="272" height="30" rx="8"></rect>
    <text class="sim-t" x="24" y="132">After</text>
    <text class="sim-num" id="sim-num-a" x="296" y="132" text-anchor="end">0${esc(unit)}</text>
    <rect class="sim-track" x="24" y="142" width="272" height="30" rx="8"></rect>
    <rect class="sim-fill after" x="24" y="142" width="272" height="30" rx="8"></rect>
    <text class="sim-badge" x="160" y="206" text-anchor="middle">−${drop}%</text>`;
  const fills = Array.from(svg.querySelectorAll('.sim-fill'));
  const numA = svg.querySelector('#sim-num-a');
  const badge = svg.querySelector('.sim-badge');
  anime.set(fills, { scaleX: 0 });
  anime.set(badge, { opacity: 0, scale: 0 });
  cap.textContent = 'Before → after: ' + before + unit + ' → ' + after + unit + ' (' + drop + '% lighter).';
  const counter = { v: 0 };
  anime.timeline({ easing: 'easeOutCubic' })
    .add({ targets: fills[0], scaleX: 1, duration: 600 }, 0)
    .add({ targets: fills[1], scaleX: ratio, duration: 700 }, 800)
    .add({ targets: counter, v: after, duration: 700, easing: 'easeOutCubic', update: () => { numA.textContent = Math.round(counter.v) + unit; } }, 800)
    .add({ targets: badge, opacity: [0, 1], scale: [0, 1], duration: 500, easing: 'easeOutBack' }, 1400);
}

function simWatermark(svg, cap) {
  svg.innerHTML = `
    <line class="sim-flow" x1="16" y1="96" x2="304" y2="96"></line>
    <circle class="sim-dot" cx="40" cy="96" r="6"></circle>
    <circle class="sim-dot" cx="80" cy="96" r="6"></circle>
    <circle class="sim-dot" cx="120" cy="96" r="6"></circle>
    <circle class="sim-dot" cx="160" cy="96" r="6"></circle>
    <circle class="sim-dot" cx="200" cy="96" r="6"></circle>
    <line class="sim-wm" x1="220" y1="30" x2="220" y2="112"></line>
    <text class="sim-hint" x="220" y="22" text-anchor="middle">watermark</text>
    <circle class="sim-dot late" cx="288" cy="126" r="6"></circle>`;
  const dots = Array.from(svg.querySelectorAll('.sim-dot')).filter((d) => !d.classList.contains('late'));
  const late = svg.querySelector('.sim-dot.late');
  const wm = svg.querySelector('.sim-wm');
  const wmLabel = svg.querySelector('.sim-hint');
  anime.set(dots, { opacity: 0, scale: 0 });
  anime.set([wm, wmLabel], { opacity: 0 });
  anime.set(late, { opacity: 0, scale: 0 });
  cap.textContent = SIM_CAPS.watermark[0][1];
  const tl = anime.timeline({ easing: 'easeOutCubic' });
  tl.add({ targets: dots, opacity: [0, 1], scale: [0, 1], duration: 260, delay: anime.stagger(90) }, 0);
  tl.add({ targets: [wm, wmLabel], opacity: [0, 1], duration: 300 }, 400);
  tl.add({ targets: dots, scale: [1, 1.12, 1], duration: 500, easing: 'easeOutElastic', delay: anime.stagger(80) }, 750);
  tl.add({ targets: { v: 0 }, v: 1, duration: 1, complete: () => { cap.textContent = SIM_CAPS.watermark[1][1]; } }, SIM_CAPS.watermark[1][0]);
  tl.add({ targets: late, opacity: [0, 1], scale: [0, 1], duration: 400, easing: 'easeOutBack' }, 1500);
  tl.add({ targets: late, translateX: -138, duration: 650, easing: 'easeInOutSine' }, 1950);
  tl.add({ targets: late, opacity: [1, 0.35], duration: 300, easing: 'linear' }, 2650);
  const note = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  note.setAttribute('class', 'sim-hint');
  note.setAttribute('x', '16');
  note.setAttribute('y', '143');
  note.textContent = 'event time 120 < watermark 220 → dropped';
  svg.appendChild(note);
  anime.set(note, { opacity: 0 });
  tl.add({ targets: note, opacity: [0, 1], duration: 300, easing: 'linear' }, 2650);
}

function simCache(svg, cap, data) {
  const keyName = (data && data.cacheKey ? String(data.cacheKey).slice(0, 10) : 'user:42');
  svg.innerHTML = `
    <rect class="sim-box" x="120" y="44" width="80" height="44" rx="10"></rect>
    <text class="sim-t" x="160" y="57" text-anchor="middle">Cache</text>
    <rect class="sim-box" x="224" y="98" width="80" height="40" rx="10"></rect>
    <text class="sim-t" x="264" y="123" text-anchor="middle">DB</text>
    <circle class="sim-dot" cx="40" cy="66" r="6"></circle>
    <circle class="sim-dot miss" cx="40" cy="118" r="6"></circle>
    <text class="sim-tag" x="160" y="34" text-anchor="middle">HIT</text>
    <text class="sim-tag miss" x="264" y="90" text-anchor="middle">MISS</text>`;
  const req1 = svg.querySelector('.sim-dot:not(.miss)');
  const req2 = svg.querySelector('.sim-dot.miss');
  const cache = svg.querySelectorAll('.sim-box')[0];
  const db = svg.querySelectorAll('.sim-box')[1];
  const hit = svg.querySelector('.sim-tag:not(.miss)');
  const miss = svg.querySelector('.sim-tag.miss');
  anime.set([req1, req2], { opacity: 0, scale: 0 });
  anime.set([hit, miss], { opacity: 0 });
  cap.textContent = SIM_CAPS.cache[0][1];
  const tl = anime.timeline({ easing: 'easeOutCubic' });
  tl.add({ targets: req1, opacity: [0, 1], scale: [0, 1], duration: 250 }, 0);
  tl.add({ targets: req1, translateX: 74, duration: 600, easing: 'easeInOutSine' }, 250);
  tl.add({ targets: cache, scale: [1, 1.08, 1], duration: 500, easing: 'easeOutElastic' }, 850);
  tl.add({ targets: { v: 0 }, v: 1, duration: 1, complete: () => { cap.textContent = SIM_CAPS.cache[1][1]; } }, SIM_CAPS.cache[1][0]);
  tl.add({ targets: hit, opacity: [0, 1], duration: 300 }, 850);
  tl.add({ targets: req1, translateX: 0, duration: 500, easing: 'easeInOutSine' }, 1500);
  tl.add({ targets: req2, opacity: [0, 1], scale: [0, 1], duration: 250 }, 2200);
  tl.add({ targets: { v: 0 }, v: 1, duration: 1, complete: () => { cap.textContent = SIM_CAPS.cache[2][1]; } }, SIM_CAPS.cache[2][0]);
  tl.add({ targets: req2, translateX: 178, duration: 700, easing: 'easeInOutSine' }, 2450);
  tl.add({ targets: db, scale: [1, 1.06, 1], duration: 400 }, 3200);
  tl.add({ targets: miss, opacity: [0, 1], duration: 300 }, 3200);
  tl.add({ targets: req2, translateX: 120, translateY: -44, duration: 500, easing: 'easeInOutSine' }, 3600);
  tl.add({ targets: cache, scale: [1, 1.06, 1], duration: 400 }, 4150);
}

function simSteps(svg, cap) {
  let s = '';
  for (let i = 0; i < 4; i++) {
    s += `<rect class="sim-box step" data-i="${i}" x="${8 + i * 78}" y="40" width="66" height="56" rx="10"></rect>`;
    s += `<text class="sim-t" x="${41 + i * 78}" y="73" text-anchor="middle">${i + 1}</text>`;
    if (i < 3) s += `<line class="sim-arrow" x1="${74 + i * 78}" y1="68" x2="${86 + i * 78}" y2="68"></line>`;
  }
  svg.innerHTML = s;
  const boxes = Array.from(svg.querySelectorAll('.sim-box'));
  anime.set(boxes, { opacity: 0.15, scale: 0.9 });
  cap.textContent = 'Step by step — in order.';
  anime({ targets: boxes, opacity: [0.15, 1], scale: [0.9, 1], duration: 400, delay: anime.stagger(450), easing: 'easeOutBack' });
}

function playExplainer() {
  const root = document.querySelector('.explainer');
  if (!root || !window.anime) return null;         // CSS keyframes stay as the fallback
  root.classList.add('anim');                      // switch the CSS animations off for this card
  const dots = Array.from(root.querySelectorAll('.exp-dot'));
  const pts = Array.from(root.querySelectorAll('.exp-points li'));
  const tail = Array.from(root.querySelectorAll('.exp-example, .exp-try'));
  const fill = root.querySelector('.railfill');
  const packet = root.querySelector('.packet');
  const railEl = root.querySelector('.rail');
  const railW = railEl ? railEl.clientWidth : 0;

  anime.set(dots, { scale: 0, opacity: 0 });
  anime.set(pts, { opacity: 0, translateY: 14 });
  anime.set(tail, { opacity: 0, translateY: 8 });
  if (fill) anime.set(fill, { scaleX: 0 });
  if (packet) anime.set(packet, { opacity: 0, translateX: 0 });

  const tl = anime.timeline({ easing: 'easeOutCubic' });
  if (fill) tl.add({ targets: fill, scaleX: [0, 1], duration: 1900, easing: 'easeInOutSine' }, 0);
  if (packet && railW) {
    tl.add({ targets: packet, opacity: [0, 1], duration: 180, easing: 'linear' }, 0);
    tl.add({ targets: packet, translateX: [0, railW], duration: 1900, easing: 'easeInOutSine' }, 0);
    tl.add({ targets: packet, opacity: [1, 0], duration: 200, easing: 'linear' }, 1900);
  }
  dots.forEach((d, i) => {
    const t = 180 + i * 480;
    tl.add({ targets: d, scale: [0, 1], opacity: [0, 1], duration: 900, easing: 'easeOutElastic' }, t);
    if (pts[i]) tl.add({ targets: pts[i], opacity: [0, 1], translateY: [14, 0], duration: 520 }, t + 120);
  });
  if (tail.length) tl.add({ targets: tail, opacity: [0, 1], translateY: [8, 0], duration: 520 }, 2000);
  playSim();
  return tl;
}

function explainerHtml(e) {
  const pts = e.points || [];
  const n = Math.max(pts.length, 1);
  const dots = pts.map((p, i) => `<span class="exp-dot" style="--i:${i}; left:${n === 1 ? 50 : (8 + (84 * i) / (n - 1)).toFixed(1)}%">${i + 1}</span>`).join('');
  const li = pts.map((p, i) => `<li style="--i:${i}"><b>${esc(p.title || '')}</b><span>${esc(p.detail || '')}</span></li>`).join('');
  return `
  <div class="card explainer">
    <div class="exp-head">
      <span class="pill">Explained</span>
      <h3>${esc(e.topic || '')}</h3>
      <p class="muted">${esc(e.oneLiner || '')}</p>
    </div>
    ${simHtml(e.sim, e.simData)}
    <div class="exp-timeline" aria-hidden="true"><span class="rail"><i class="railfill"></i><i class="packet"></i></span>${dots}</div>
    <ol class="exp-points">${li}</ol>
    ${e.example ? `<p class="exp-example"><strong>Example:</strong> ${esc(e.example)}</p>` : ''}
    ${e.tryThis ? `<p class="exp-try"><strong>Next time:</strong> ${esc(e.tryThis)}</p>` : ''}
    <div class="row"><button class="btn ghost" data-act="replay-explainer">Replay animation</button></div>
  </div>`;
}

async function startPractice() {
  const d = state.practiceDraft;
  const role = (d.role || '').trim();
  const perr = (m) => { setErr('practice-err', m); const el = $('#practice-err'); if (el && !el.hidden) el.scrollIntoView({ block: 'center' }); };
  if (!state.apiKey) { perr('Add your Sarvam API key in Settings first.'); return; }
  if (state.resumeText.trim().length < 60) { perr('Add your resume in the Resume tab first — the questions are built from it.'); return; }
  if (!role) { perr('Enter the role you are practising for.'); return; }
  setErr('practice-err', '');
  setBusy('Writing your interview questions…');
  try {
    const cfg = { role, company: (d.company || '').trim(), jd: (d.jd || '').trim(), round: d.round || 'Mixed', count: Number(d.count) || 5 };
    const questions = await generateQuestions(cfg);
    state.practice = {
      id: 's' + Date.now(),
      startedAt: Date.now(),
      role: cfg.role, company: cfg.company, jd: cfg.jd, round: cfg.round,
      lang: state.language,
      questions,
      idx: 0,
      phase: 'ask',
      draft: '',
      answers: [],
    };
    save();
    renderPractice();
    window.scrollTo({ top: 0 });
    if (state.autospeak) speakQuestion();
  } catch (e) {
    perr(e.message || String(e));
  } finally {
    setBusy('');
  }
}

async function speakQuestion() {
  const s = state.practice;
  if (!s) return;
  const q = s.questions[s.idx];
  try { await speak(q.q, s.lang || state.language); }
  catch (e) { toast(e.message, 'err'); }
}

/* --- recording --- */
let recorder = null, recChunks = [], recTimer = null, recStream = null, recStart = 0;

function setMicUI(recording) {
  const btn = $('#btn-mic');
  if (btn) {
    btn.textContent = recording ? 'Stop' : 'Record';
    btn.classList.toggle('recording', recording);
  }
  const st = $('#mic-status');
  if (st && !recording) st.textContent = 'Tip: keep each recording under 30 seconds — tap Stop when you finish, then record again to add more.';
}

function updateMicStatus(sec) {
  const st = $('#mic-status');
  if (st) st.textContent = 'Recording… ' + sec + 's / 28s — tap Stop when you are done.';
}

async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot record audio. Type your answer instead.');
  if (!window.MediaRecorder) throw new Error('This browser cannot record audio. Type your answer instead.');
  recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  recChunks = [];
  const mr = new MediaRecorder(recStream);
  recorder = mr;
  mr.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
  mr.onstop = async () => {
    const type = mr.mimeType || 'audio/webm';
    const blob = new Blob(recChunks, { type });
    if (recStream) { recStream.getTracks().forEach((t) => t.stop()); recStream = null; }
    recorder = null;
    clearInterval(recTimer); recTimer = null;
    setMicUI(false);
    await handleRecording(blob);
  };
  mr.start();
  recStart = Date.now();
  setMicUI(true);
  recTimer = setInterval(() => {
    const sec = Math.round((Date.now() - recStart) / 1000);
    updateMicStatus(sec);
    if (sec >= 28) stopRecording();
  }, 250);
}

function stopRecording() {
  clearInterval(recTimer); recTimer = null;
  if (recorder && recorder.state !== 'inactive') {
    try { recorder.stop(); } catch (e) { /* ignore */ }
  }
}

async function handleRecording(blob) {
  if (!blob || blob.size < 1200) { toast('Recording was too short — try again.', 'err'); return; }
  setBusy('Transcribing your answer…');
  try {
    const text = await transcribe(blob, state.language);
    if (!text) { toast('No speech was detected in the recording.', 'err'); return; }
    const ta = $('#p-answer');
    if (ta) {
      ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + text;
      if (state.practice) { state.practice.draft = ta.value; save(); }
    }
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    setBusy('');
  }
}

async function toggleRecording() {
  if (recorder && recorder.state !== 'inactive') { stopRecording(); return; }
  try {
    await startRecording();
  } catch (e) {
    toast(e.message || String(e), 'err');
    setMicUI(false);
  }
}

async function submitAnswer() {
  const s = state.practice;
  if (!s || s.phase !== 'ask') return;
  const text = ($('#p-answer') && $('#p-answer').value || '').trim();
  if (text.length < 15) { toast('Write or record a longer answer first.', 'err'); return; }
  const q = s.questions[s.idx];
  setBusy('Scoring your answer…');
  try {
    const fb = await evaluateAnswer(q, text);
    s.answers.push({ qIndex: s.idx, text, feedback: fb, at: Date.now() });
    s.phase = 'feedback';
    s.draft = text;
    save();
    renderPractice();
  } catch (e) {
    toast(e.message, 'err');
  } finally {
    setBusy('');
  }
}

function nextQuestion() {
  const s = state.practice;
  if (!s) return;
  if (s.idx + 1 >= s.questions.length) { finishSession(); return; }
  s.idx += 1;
  s.phase = 'ask';
  s.draft = '';
  save();
  renderPractice();
  window.scrollTo({ top: 0 });
  if (state.autospeak) speakQuestion();
}

function finishSession() {
  const s = state.practice;
  const answered = s.answers.length;
  const avg = answered ? s.answers.reduce((a, b) => a + (Number(b.feedback && b.feedback.score) || 0), 0) / answered : 0;
  s.avg = Math.round(avg * 10) / 10;
  s.phase = 'done';
  s.finishedAt = Date.now();
  state.history.unshift({ id: s.id, at: Date.now(), role: s.role, company: s.company, avg: s.avg, count: s.questions.length });
  state.history = state.history.slice(0, 20);
  save();
  renderPractice(); renderHome();
  window.scrollTo({ top: 0 });
}

/* ---------------- rendering ---------------- */
const READY_W = { gap: 50, practice: 30, skills: 20 };

function renderReadiness() {
  const el = $('#home-readiness');
  if (!el) return;
  const targets = (state.targets || []).slice().sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  const newest = targets[0] || null;
  const gap = newest
    ? (state.gaps || []).filter((g) => g.target_id === newest.id && (g.created_at || 0) >= (newest.created_at || 0))
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0))[0]
    : null;
  const G = gap && gap.data && typeof gap.data.score === 'number' ? Math.round(gap.data.score) : null;
  const hist = (state.history || []).filter((h) => typeof h.avg === 'number' && !isNaN(h.avg));
  const P = hist.length ? Math.round((hist.reduce((a, b) => a + b.avg, 0) / hist.length) * 10) : null;
  const doc = newest ? skillDocs[newest.id] : null;
  const items = doc && doc.items ? Object.values(doc.items) : [];
  const S = items.length ? Math.round(100 * items.filter((it) => it.score >= 70).length / items.length) : null;

  const parts = [];
  if (G !== null) parts.push({ name: 'Match to target', v: G, w: READY_W.gap });
  if (P !== null) parts.push({ name: 'Practice answers', v: P, w: READY_W.practice });
  if (S !== null) parts.push({ name: 'Skills at 70+ (' + items.filter((it) => it.score >= 70).length + ' of ' + items.length + ')', v: S, w: READY_W.skills });

  if (!parts.length) {
    el.innerHTML = `<h4>Interview readiness</h4>
      <div class="ready-empty">
        <b id="readiness-num">—</b>
        <p id="readiness-label" class="muted">No score yet.</p>
        <p id="readiness-note" class="muted small">Add a target and do one mock interview. A guide for you. Not an employer score.</p>
      </div>
      <div class="row">
        <button class="btn ghost" data-act="go" data-tab="targets">Set a target</button>
        <button class="btn ghost" data-act="go" data-tab="practice">Start a mock interview</button>
      </div>`;
    return;
  }

  const wsum = parts.reduce((a, p) => a + p.w, 0);
  const score = Math.max(0, Math.min(100, Math.round(parts.reduce((a, p) => a + p.v * p.w, 0) / wsum)));
  const label = score >= 80 ? 'Strong. Keep practising.' : score >= 60 ? 'Getting there.' : score >= 40 ? 'Needs work.' : 'Early days.';
  const based = 'Based on your newest target and ' + hist.length + ' session' + (hist.length === 1 ? '' : 's') + '.';
  const hint = G === null
    ? (targets.length ? ' Run a gap analysis to include the match.' : ' Add a target and do one mock interview.')
    : (P === null ? ' Add a mock interview to see practice.' : (S === null ? ' Practise a skill to build the skills part.' : ''));
  const note = based + hint;
  el.innerHTML = `<h4>Interview readiness</h4>
    <div class="ready-top"><b id="readiness-num" class="gapscore">${score}</b><span id="readiness-label">${esc(label)}</span></div>
    <ul class="crit" id="readiness-bars">${parts.map((p) => { const v = Math.max(0, Math.min(100, Math.round(p.v))); return `<li><span class="cname">${esc(p.name)}</span><span class="bar"><i style="width:${v}%"></i></span><b>${v}</b></li>`; }).join('')}</ul>
    <p id="readiness-note" class="muted small">${esc(note)} A guide for you. Not an employer score.</p>`;
}

function renderHome() {
  const hasKey = !!state.apiKey;
  const hasResume = state.resumeText.trim().length > 60;
  const hasProfile = !!state.profile;
  const hasJobs = state.jobs.length > 0;
  const hasPractice = state.history.length > 0;

  const items = [
    { done: hasKey, title: 'Add your Sarvam API key', sub: hasKey ? 'Saved in this browser' : 'You use your own Sarvam key — create one at dashboard.sarvam.ai, then paste it in Settings', tab: 'settings' },
    { done: hasResume, title: 'Add your resume', sub: hasResume ? (state.resumeName || 'Resume saved (' + state.resumeText.trim().length + ' characters)') : 'Paste it or upload a PDF / DOCX', tab: 'resume' },
    { done: hasProfile, title: 'Analyse your resume', sub: hasProfile ? (state.profile.headline || 'Profile ready') : 'Get target roles, skills and search keywords', tab: 'resume' },
    { done: hasJobs, title: 'Find live openings', sub: hasJobs ? state.jobs.length + ' matched · updated ' + fmtDate(state.jobsAt) : 'Ranked from three live job feeds', tab: 'jobs' },
    { done: (state.targets || []).length > 0, title: 'Set your targets', sub: (state.targets || []).length ? (state.targets.length + ' target(s): ' + (state.targets[0].role || '')) : 'Role, companies, package — then gap analysis', tab: 'targets' },
    { done: hasPractice, title: 'Do a mock interview', sub: hasPractice ? state.history.length + ' session(s) done' : 'Answer by voice or typing, get a score', tab: 'practice' },
  ];

  $('#home-checklist').innerHTML = items.map((it) => `
    <li class="${it.done ? 'done' : ''}">
      <span class="tick">${it.done ? '✓' : '·'}</span>
      <span class="body"><strong>${esc(it.title)}</strong><span>${esc(it.sub)}</span></span>
      <button class="btn ghost go" data-act="go" data-tab="${it.tab}">${it.done ? 'Open' : 'Go'}</button>
    </li>`).join('');

  renderReadiness();

  const avg = state.history.length ? state.history.reduce((a, b) => a + (Number(b.avg) || 0), 0) / state.history.length : 0;
  const answered = state.history.reduce((a, b) => a + (Number(b.count) || 0), 0);
  $('#home-stats').innerHTML = `
    <div class="stats">
      <div class="stat"><b>${state.history.length}</b><span>sessions</span></div>
      <div class="stat"><b>${state.history.length ? fmtScore(avg) : '—'}</b><span>avg score</span></div>
      <div class="stat"><b>${answered}</b><span>questions</span></div>
    </div>`;

  $('#home-history').innerHTML = state.history.length
    ? state.history.map((h) => `
      <div class="history-item">
        <div><div class="h-title">${esc(h.role || 'Mock interview')}${h.company ? ' · ' + esc(h.company) : ''}</div>
        <div class="h-sub">${fmtDate(h.at)} · ${h.count} question(s)</div></div>
        <div class="h-score">${fmtScore(h.avg)}/10</div>
      </div>`).join('')
    : 'No sessions yet.';
}

function renderResume() {
  const ta = $('#resume-text');
  if (ta && document.activeElement !== ta) ta.value = state.resumeText;
  const card = $('#profile-card');
  const p = state.profile;
  if (!p) { card.hidden = true; card.innerHTML = ''; return; }
  card.hidden = false;
  card.innerHTML = `
    <h3>What your resume says</h3>
    <p><strong>${esc(p.headline || '')}</strong>${p.yearsExperience ? ' · ' + esc(p.yearsExperience) + ' yrs' : ''}</p>
    <h4>Target roles</h4>
    <div class="chips">${(p.roles || []).map((r) => `<span class="chip role">${esc(r)}</span>`).join('') || '<span class="muted small">—</span>'}</div>
    <h4>Skills</h4>
    <div class="chips">${(p.skills || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('') || '<span class="muted small">—</span>'}</div>
    <h4>Strengths</h4>
    <ul>${(p.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <h4>Watch out for</h4>
    <ul>${(p.gaps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="muted small">Search keywords: ${esc((p.queries || []).join(', '))}</p>`;
}

function renderJobs() {
  const meta = $('#jobs-meta');
  const linksCard = $('#jobs-links');
  const list = $('#jobs-list');
  const chipsEl = $('#jobs-chips');

  if (state.jobs.length) {
    meta.textContent = state.jobs.length + ' matched from live feeds · updated ' + fmtDate(state.jobsAt);
  } else {
    meta.textContent = '';
  }

  const companies = targetCompanies();
  const labels = targetCompanyLabels();
  const filter = ui.jobFilter || 'all';
  if (chipsEl) {
    chipsEl.innerHTML = (state.jobs.length || companies.length)
      ? ['<button class="chipbtn' + (filter === 'all' ? ' on' : '') + '" data-act="job-filter" data-filter="all">All</button>',
         '<button class="chipbtn' + (filter === 'targets' ? ' on' : '') + '" data-act="job-filter" data-filter="targets">★ Targets</button>']
          .concat(companies.map((c) => '<button class="chipbtn' + (filter === c ? ' on' : '') + '" data-act="job-filter" data-filter="' + esc(c) + '">' + esc(labels[c] || c) + '</button>'))
          .join('')
      : '';
  }

  const t0 = (state.targets || [])[0] || {};
  const links = officialSearchLinks('', t0.location || '');
  if (links.length) {
    linksCard.hidden = false;
    linksCard.innerHTML = `
      <h3>Search official openings</h3>
      <p class="muted small">These open each site’s own search for your target role — use them to check company career pages and India-only listings.</p>
      <div class="links">${links.map((l) => `<a class="btn ghost" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join('')}</div>`;
  } else {
    linksCard.hidden = true;
  }

  let rows = (state.jobs || []).map((j, i) => ({ j, i }));
  if (filter === 'targets') rows = rows.filter((r) => isTargetCompany(r.j.company));
  else if (filter !== 'all') rows = rows.filter((r) => String(r.j.company || '').toLowerCase().includes(filter));
  const yrsExp = Number((state.profile && state.profile.yearsExperience) || 0);
  const tooSenior = (title) => !!(yrsExp && yrsExp < 5 && /\b(senior|sr\.?|staff|principal|manager|director|head|lead|architect)\b/i.test(title || ''));
  const pin = (j) => (isTargetCompany(j.company) && !tooSenior(j.title) ? 1 : 0);
  rows.sort((a, b) => pin(b.j) - pin(a.j));

  list.innerHTML = rows.map(({ j, i }) => `
    <article class="card job">
      <div class="jobtop"><span class="src">${esc(j.source)}</span>${isTargetCompany(j.company) ? '<span class="pill tgt">Target</span>' : ''}<span class="muted small">${j.date ? fmtDate(j.date) : ''}</span></div>
      <h3>${esc(j.title)}</h3>
      <p class="muted">${esc(j.company || '')}${j.location ? ' · ' + esc(j.location) : ''}${j.remote ? ' · Remote' : ''}</p>
      ${j.desc ? `<p class="excerpt">${esc(j.desc.slice(0, 200))}…</p>` : ''}
      <div class="row">
        <a class="btn ghost" href="${esc(j.url)}" target="_blank" rel="noopener">Open posting</a>
        <button class="btn primary" data-act="practice-job" data-idx="${i}">Practice for this</button>
      </div>
    </article>`).join('') || (state.jobs.length ? '<div class="card"><p class="muted">No jobs match this filter.</p></div>' : '');
}

function renderPractice() {
  const setup = $('#practice-setup');
  const sess = $('#practice-session');
  const s = state.practice;

  if (!s) {
    setup.hidden = false;
    sess.hidden = true;
    sess.innerHTML = '';
    const d = state.practiceDraft;
    if (!d.role) d.role = (state.targets && state.targets[0] && state.targets[0].role) || (state.profile && state.profile.roles && state.profile.roles[0]) || '';
    const setVal = (sel, v) => { const el = $(sel); if (el && document.activeElement !== el) el.value = v; };
    setVal('#p-role', d.role || '');
    setVal('#p-company', d.company || '');
    setVal('#p-jd', d.jd || '');
    setVal('#p-round', d.round || 'Mixed');
    setVal('#p-count', String(d.count || 5));
    return;
  }

  setup.hidden = true;
  sess.hidden = false;
  sess.innerHTML = s.phase === 'done' ? doneHtml(s) : sessionHtml(s);
  playExplainer();
}

function sessionHtml(s) {
  const q = s.questions[s.idx];
  const total = s.questions.length;
  const ans = s.answers.find((a) => a.qIndex === s.idx);

  let html = `
    <div class="card qcard">
      <div class="qmeta">
        <span class="pill">Question ${s.idx + 1} of ${total}</span>
        <span class="pill type">${esc(q.type || 'general')}</span>
        <span class="pill">${esc(s.role || '')}</span>
      </div>
      <p class="qtext">${esc(q.q)}</p>
      ${q.why ? `<p class="why">What they are checking: ${esc(q.why)}</p>` : ''}
      <div class="row"><button class="btn ghost" data-act="speak-q">Play question</button></div>
    </div>`;

  if (s.phase === 'ask') {
    html += `
    <div class="card">
      <label for="p-answer">Your answer</label>
      <textarea id="p-answer" rows="6" placeholder="Tap Record and speak, or type here…">${esc(s.draft || '')}</textarea>
      <div class="row">
        <button class="btn" data-act="mic" id="btn-mic">Record</button>
        <button class="btn primary" data-act="submit-answer">Submit</button>
      </div>
      <p class="muted small" id="mic-status">Tip: keep each recording under 30 seconds — tap Stop when you finish, then record again to add more.</p>
    </div>`;
  } else if (s.phase === 'feedback' && ans) {
    const f = ans.feedback;
    const weak = (Number(f.score) || 0) < 7 || f.verdict === 'weak';
    const exp = s.explainer && s.explainer.qIndex === s.idx ? s.explainer : null;
    html += `
    <div class="card fbcard">
      <div class="score">${fmtScore(f.score)}<span class="muted" style="font-size:1rem"> / 10</span></div>
      <div class="verdict ${esc(f.verdict)}">${esc(f.verdict || '')}</div>
      <h4>What worked</h4>
      <ul>${(f.good || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      <h4>What to improve</h4>
      <ul>${(f.improve || []).map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      ${f.modelAnswer ? `<details><summary>Model answer</summary><p>${esc(f.modelAnswer)}</p></details>` : ''}
      ${f.followUp ? `<p class="why" style="margin-top:10px"><strong>Follow-up to think about:</strong> ${esc(f.followUp)}</p>` : ''}
      <h4>Your answer</h4>
      <p class="answer-quote">${esc(ans.text)}</p>
      ${weak && !exp ? '<div class="row"><button class="btn ghost" data-act="explain">Explain this topic — animated</button></div>' : ''}
      <div class="row">
        <button class="btn primary" data-act="next-q">${s.idx + 1 >= total ? 'See my result' : 'Next question'}</button>
      </div>
    </div>${exp ? explainerHtml(exp) : ''}`;
  }
  return html;
}

function doneHtml(s) {
  const rows = s.questions.map((q, i) => {
    const a = s.answers.find((x) => x.qIndex === i);
    return `<div class="history-item">
      <div><div class="h-title">${esc(q.q)}</div><div class="h-sub">${a ? esc((a.feedback && a.feedback.verdict) || '') : 'not answered'}</div></div>
      <div class="h-score">${a ? fmtScore(a.feedback.score) + '/10' : '—'}</div>
    </div>`;
  }).join('');
  return `
    <div class="card">
      <h2>Session done</h2>
      <p><strong style="font-size:2rem">${fmtScore(s.avg)} / 10</strong> <span class="muted">average across ${s.answers.length} answer(s)</span></p>
      <p class="muted small">${esc(s.role || '')}${s.company ? ' · ' + esc(s.company) : ''} · ${esc(s.round || '')}</p>
    </div>
    <div class="card"><h3>Your answers</h3>${rows}</div>
    <div class="row"><button class="btn primary" data-act="new-session">New mock interview</button></div>`;
}

function renderSettings() {
  const keyInput = $('#api-key');
  if (keyInput && document.activeElement !== keyInput) keyInput.value = state.apiKey;
  const sel = $('#sel-lang');
  if (sel && !sel.options.length) {
    sel.innerHTML = LANGS.map((l) => `<option value="${l.code}">${esc(l.name)}</option>`).join('');
  }
  if (sel) sel.value = state.language;
  $('#sel-voice').value = state.voice;
  $('#chk-autospeak').checked = !!state.autospeak;
}

function render() {
  renderHome();
  renderResume();
  renderJobs();
  renderTargets();
  renderPractice();
  renderSettings();
  renderDbStatus();
  renderAccount();
  renderQuiz();
}

/* ---------------- navigation ---------------- */
const TABS = ['home', 'resume', 'jobs', 'targets', 'practice', 'settings'];
function showTab(name) {
  if (!TABS.includes(name)) name = 'home';
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  stopSpeaking();
  if (name === 'home') renderHome();
  window.scrollTo({ top: 0 });
  try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ }
}

/* ---------------- settings actions ---------------- */
function saveKey() {
  const v = ($('#api-key').value || '').trim();
  if (!v) { setErr('key-err', 'Paste your Sarvam API key first.'); return; }
  state.apiKey = v;
  setErr('resume-err', '');
  setErr('practice-err', '');
  save();
  setErr('key-err', '');
  toast('API key saved in this browser.');
  renderHome();
}

async function testKey() {
  const v = ($('#api-key').value || '').trim();
  if (!v) { setErr('key-err', 'Paste your Sarvam API key first.'); return; }
  state.apiKey = v;
  save();
  setErr('key-err', '');
  setBusy('Testing your Sarvam API key…');
  try {
    const raw = await sarvamChat([{ role: 'user', content: 'Reply with exactly: OK' }], { maxTokens: 20, reasoning: 'none' });
    toast('Key works — the model replied: ' + raw.trim().slice(0, 40));
    const ok = $('#key-ok');
    if (ok) { ok.textContent = '✓ Key works — the model replied: ' + raw.trim().slice(0, 40); ok.hidden = false; }
    renderHome();
  } catch (e) {
    const ok = $('#key-ok');
    if (ok) ok.hidden = true;
    setErr('key-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

async function resetData() {
  if (!window.confirm('Delete your resume, targets, gap reports, history and API key from this browser?')) return;
  try { if (dbReady) await DB.wipe(); } catch (e) { /* ignore */ }
  try { localStorage.removeItem(STORE_KEY); localStorage.removeItem(API_KEY_STORE); } catch (e) { /* ignore */ }
  state = structuredClone(DEFAULTS);
  if (dbReady) { loadTargets(); loadGaps(); }
  save();
  render();
  showTab('home');
  toast('All local data deleted.');
}

async function handleDbImport(file) {
  if (!file) return;
  try {
    await DB.importFile(file);
    toast('Database imported — reloading…');
    setTimeout(() => location.reload(), 600);
  } catch (e) {
    toast('Import failed: ' + (e.message || e), 'err');
  }
}

/* ---------------- targets + gap analysis (document DB) ---------------- */
function loadTargets() {
  if (!dbReady) return;
  state.targets = DB.all('target:')
    .map((d) => ({ id: d.id, role: d.role, company: d.company, package_min: d.package_min, package_max: d.package_max, location: d.location, level: d.level, created_at: d.created_at }))
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
}

function loadGaps() {
  if (!dbReady) return;
  state.gaps = DB.all('gap:')
    .map((d) => ({ id: d.id, target_id: d.target_id, created_at: d.created_at, score: d.score, data: d.data || {} }))
    .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
}

function targetCompanies() {
  const set = new Set();
  (state.targets || []).forEach((t) => {
    String(t.company || '').split(/[,;\n]+/).forEach((c) => { const v = c.trim().toLowerCase(); if (v) set.add(v); });
  });
  return Array.from(set);
}

function targetCompanyLabels() {
  const map = {};
  (state.targets || []).forEach((t) => {
    String(t.company || '').split(/[,;\n]+/).forEach((c) => { const v = c.trim(); if (v) map[v.toLowerCase()] = v; });
  });
  return map;
}

function isTargetCompany(company) {
  const c = String(company || '').toLowerCase();
  if (!c) return false;
  return targetCompanies().some((t) => c.includes(t) || t.includes(c));
}

function pkgText(t) {
  if (t.package_min == null && t.package_max == null) return 'any';
  const a = t.package_min == null ? '?' : t.package_min;
  const b = t.package_max == null ? '?' : t.package_max;
  return '₹' + a + '–' + b + ' LPA';
}

function targetBrief(t) {
  return ['ROLE: ' + t.role, 'COMPANY: ' + (t.company || 'any'), 'PACKAGE: ' + pkgText(t), 'LOCATION: ' + (t.location || 'India'), 'LEVEL: ' + (t.level || 'not specified')].join('\n');
}

function roleReqPrompt(t) {
  const sys = 'You are a hiring manager in India. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [targetBrief(t), '', 'List the 10-14 most important skills or competencies an interviewer would expect for this role at this company.', 'Return JSON: {"skills":[{"skill":"short name","importance":"high|medium"}]}'].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

function trendPrompt(t) {
  const sys = 'You are a career-market researcher for India. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [targetBrief(t), '', 'What is trending for this role in India right now: skills and tools that are rising, and courses or certifications worth doing.', 'Return JSON: {"trends":[{"item":"...","why":"one line"}],"courses":[{"name":"...","why":"one line"}]}'].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

function gapPrompt(t, req, mkt) {
  const sys = 'You are a strict, practical career coach. Reply with valid JSON only — no prose, no markdown fences.';
  const profile = state.profile ? JSON.stringify(state.profile) : 'not analysed';
  const user = [
    'CANDIDATE PROFILE (from resume analysis): ' + profile,
    'RESUME EXCERPT:',
    scrubPii(state.resumeText).slice(0, 4000),
    '',
    'TARGET:',
    targetBrief(t),
    '',
    'ROLE REQUIREMENTS: ' + JSON.stringify(req && req.skills ? req.skills : req),
    'MARKET TRENDS: ' + JSON.stringify(mkt || {}),
    '',
    'Compare the resume with the target and produce the gap report. Judge what is in the resume and what is missing — not years of experience alone.',
    'Return JSON: {"score": <0-100 strength for this target>, "summary": "2 sentences", "criteria": [{"name": "what was weighed", "weight": <0-100>, "score": <0-100>}], "skills": [{"skill": "...", "have": "strong|partial|missing", "evidence": "short line from the resume, or not in resume", "priority": "high|medium|low", "howToClose": "one sentence"}], "next": ["3-5 concrete next steps"]}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function saveTarget() {
  if (!dbReady) { toast(dbFailed ? 'The database could not load (PouchDB is blocked). Reload the page when you are online.' : 'Database is still starting — try again in a second.', 'err'); return; }
  const role = ($('#t-role').value || '').trim();
  if (!role) { setErr('target-err', 'Enter the role you are targeting.'); return; }
  const company = ($('#t-companies').value || '').trim();
  const pmin = $('#t-pmin').value === '' ? null : Number($('#t-pmin').value);
  const pmax = $('#t-pmax').value === '' ? null : Number($('#t-pmax').value);
  const location = ($('#t-loc').value || '').trim();
  const level = $('#t-level').value;
  if (pmin != null && pmax != null && pmax < pmin) { setErr('target-err', 'Package max must be at least the min.'); return; }
  const dup = (state.targets || []).some((t) => String(t.role).toLowerCase() === role.toLowerCase() && String(t.company || '').toLowerCase() === company.toLowerCase());
  if (dup) { setErr('target-err', 'You already have a target for this role and company.'); return; }
  const id = Date.now();
  await DB.put({ _id: 'target:' + id, id, type: 'target', role, company, package_min: pmin, package_max: pmax, location, level, created_at: id });
  loadTargets();
  save();
  setErr('target-err', '');
  ['t-role', 't-companies', 't-pmin', 't-pmax', 't-loc'].forEach((id) => { const el = $('#' + id); if (el) el.value = ''; });
  renderTargets(); renderJobs(); renderHome(); renderDbStatus();
  toast('Target saved.');
}

async function deleteTarget(id) {
  await DB.remove('target:' + id);
  await DB.remove('skills:' + id);
  for (const g of (state.gaps || []).filter((x) => x.target_id === id)) await DB.remove('gap:' + g.id);
  loadTargets(); loadGaps(); loadSkills();
  save(); renderTargets(); renderJobs(); renderHome(); renderDbStatus();
}

async function runGap(targetId) {
  const t = (state.targets || []).find((x) => x.id === targetId);
  if (!t) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  if (state.resumeText.trim().length < 60) { toast('Add your resume in the Resume tab first.', 'err'); return; }
  setBusy('Checking what this role needs…');
  try {
    const [req, mkt] = await Promise.all([
      sarvamChat(roleReqPrompt(t), { maxTokens: 1200, temperature: 0.3 }).then(parseJsonReply),
      sarvamChat(trendPrompt(t), { maxTokens: 1000, temperature: 0.4 }).then(parseJsonReply),
    ]);
    setBusy('Comparing with your resume…');
    const rep = await sarvamChat(gapPrompt(t, req, mkt), { maxTokens: 2200, temperature: 0.3 }).then(parseJsonReply);
    const report = {
      score: Math.max(0, Math.min(100, Number(rep.score) || 0)),
      summary: String(rep.summary || ''),
      criteria: (Array.isArray(rep.criteria) ? rep.criteria : []).map((c) => ({ name: String(c.name || ''), weight: Number(c.weight) || 0, score: Number(c.score) || 0 })).slice(0, 8),
      skills: (Array.isArray(rep.skills) ? rep.skills : []).map((x) => ({ skill: String(x.skill || ''), have: String(x.have || '').toLowerCase(), evidence: String(x.evidence || ''), priority: String(x.priority || '').toLowerCase(), howToClose: String(x.howToClose || '') })).filter((x) => x.skill).slice(0, 20),
      next: (Array.isArray(rep.next) ? rep.next : []).map(String).slice(0, 6),
      trends: (mkt && mkt.trends) || [],
      courses: (mkt && mkt.courses) || [],
    };
    const gid = Date.now();
    await DB.put({ _id: 'gap:' + gid, id: gid, type: 'gap', target_id: targetId, created_at: gid, score: Math.round(report.score), data: report });
    ui.gapError = null;
    await seedSkills(targetId, report.skills);
    loadGaps(); save(); renderTargets(); renderDbStatus(); renderReadiness();
    toast('Gap report ready.');
  } catch (e) {
    ui.gapError = { targetId, message: e.message || String(e) };
    renderTargets();
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
  }
}

function gapReportHtml(g) {
  const d = g.data || {};
  const crit = d.criteria || [];
  const skills = d.skills || [];
  const cls = (h) => (h === 'strong' ? 'ok' : h === 'missing' ? 'miss' : 'part');
  return `
  <div class="gapreport">
    <div class="gapscore"><b>${Math.round(d.score != null ? d.score : (g.score || 0))}</b><span>/ 100 strength</span></div>
    ${d.summary ? `<p class="small">${esc(d.summary)}</p>` : ''}
    ${crit.length ? `<h4>How this was scored</h4>
      <ul class="crit">${crit.map((c) => `<li><span class="cname">${esc(c.name)}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, Number(c.score) || 0))}%"></i></span><b>${Math.round(Number(c.score) || 0)}</b></li>`).join('')}</ul>` : ''}
    ${skills.length ? `<h4>Skills vs the target</h4>
      <ul class="skilllist">${skills.map((x) => `<li class="${cls(x.have)}"><b>${esc(x.skill)}</b> <span class="tag">${esc(x.have)}</span>${x.priority ? `<span class="tag pri">${esc(x.priority)}</span>` : ''}${x.evidence ? `<div class="small muted">${esc(x.evidence)}</div>` : ''}${x.howToClose ? `<div class="small">→ ${esc(x.howToClose)}</div>` : ''}</li>`).join('')}</ul>` : ''}
    ${(d.next || []).length ? `<h4>Next steps</h4><ol class="small">${d.next.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
    ${(d.trends || []).length ? `<h4>Trending for this role</h4><ul class="small">${d.trends.map((x) => `<li>${esc(x.item || x)}${x.why ? ' — ' + esc(x.why) : ''}</li>`).join('')}</ul>` : ''}
    <p class="muted small">Analysed ${fmtDate(g.created_at)}</p>
  </div>`;
}

function renderTargets() {
  const list = $('#targets-list');
  if (!list) return;
  const ts = state.targets || [];
  if (!ts.length) {
    list.innerHTML = '<div class="card"><p class="muted">No targets yet. Add one above — the gap analysis will compare your resume with that role.</p></div>';
    return;
  }
  list.innerHTML = ts.map((t) => {
    const rep = (state.gaps || []).find((g) => g.target_id === t.id);
    return `<div class="card target">
      <div class="jobtop"><span class="pill tgt">Target</span><span class="muted small">${t.created_at ? fmtDate(t.created_at) : ''}</span></div>
      <h3>${esc(t.role)}</h3>
      <p class="muted">${esc(t.company || 'Any company')}${t.location ? ' · ' + esc(t.location) : ''}${t.level ? ' · ' + esc(t.level) : ''}</p>
      <p class="muted small">Package: ${esc(pkgText(t))}</p>
      <div class="row">
        <button class="btn primary" data-act="gap" data-id="${t.id}">${rep ? 'Re-run gap analysis' : 'Gap analysis'}</button>
        <button class="btn ghost" data-act="del-target" data-id="${t.id}">Delete</button>
      </div>
      ${ui.gapError && ui.gapError.targetId === t.id ? `<p class="err">${esc(ui.gapError.message)}</p>` : ''}
      ${rep ? gapReportHtml(rep) : ''}
      ${skillRankingHtml(t)}
    </div>`;
  }).join('');
}

function renderDbStatus() {
  const el = $('#db-status');
  if (!el) return;
  if (!dbReady) { el.textContent = 'Document DB not loaded — reload the page when you are online.'; return; }
  const nT = DB.all('target:').length, nG = DB.all('gap:').length;
  el.textContent = 'Document DB ready · ' + nT + ' target' + (nT === 1 ? '' : 's') + ' · ' + nG + ' gap report' + (nG === 1 ? '' : 's');
}

/* ---------------- account & sync (Netlify function /api/account) ---------------- */
const ACCOUNT_KEY = 'interviewprep.account';

function getAccount() {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null') || null; } catch (e) { return null; }
}
function setAccount(a) {
  try { if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a)); else localStorage.removeItem(ACCOUNT_KEY); } catch (e) { /* ignore */ }
}

async function accountApi(action, opts = {}) {
  const acct = getAccount();
  const headers = { 'Content-Type': 'application/json' };
  if (acct && acct.token) headers.Authorization = 'Bearer ' + acct.token;
  let res;
  try {
    res = await fetch('/.netlify/functions/account?action=' + encodeURIComponent(action), {
      method: opts.method || (opts.body ? 'POST' : 'GET'),
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    throw new Error('Could not reach the account server. Check your connection and try again.');
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) throw new Error(data.error || 'Could not reach the account server. Check your connection and try again.');
  return data;
}

async function accountAuth(kind) {
  const email = ($('#acct-email').value || '').trim();
  const password = $('#acct-password').value || '';
  if (!email || !password) { setErr('account-err', 'Enter your email and a password (6+ characters).'); return; }
  setBusy(kind === 'signup' ? 'Creating your account…' : 'Signing in…');
  try {
    const r = await accountApi(kind, { body: { email, password } });
    setAccount({ token: r.token, email: r.email });
    renderAccount();
    toast(kind === 'signup' ? 'Account created — you are signed in.' : 'Signed in as ' + r.email);
  } catch (e) {
    setErr('account-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

async function accountSignOut() {
  try { await accountApi('logout', { method: 'POST' }); } catch (e) { /* ignore */ }
  setAccount(null);
  renderAccount();
  toast('Signed out.');
}

async function accountUpload() {
  if (!getAccount()) return;
  setBusy('Uploading your data…');
  try {
    const docs = DB.exportDocs().map((d) => {
      if (d._id === 'state' && d.data && typeof d.data.resumeText === 'string') {
        d.data.resumeText = scrubPii(d.data.resumeText);   // personal details never leave the browser
        d.data.resumeName = '';
      }
      return d;
    });
    const r = await accountApi('save', { body: { docs } });
    setErr('account-err', '');
    const n = r.saved || docs.length;
    toast('Uploaded ' + n + ' document' + (n === 1 ? '' : 's') + ' to your account.');
  } catch (e) {
    setErr('account-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

async function accountDownload() {
  if (!getAccount()) return;
  setBusy('Downloading your data…');
  try {
    const r = await accountApi('load');
    if (!r.docs || !r.docs.length) { setErr('account-err', 'Nothing is saved on your account yet — upload your data first.'); return; }
    await DB.importDocs(r.docs);
    setErr('account-err', '');
    toast('Restored ' + r.docs.length + ' documents — reloading…');
    setTimeout(() => location.reload(), 700);
  } catch (e) {
    setErr('account-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

function renderAccount() {
  const el = $('#account-body');
  if (!el) return;
  const acct = getAccount();
  if (acct) {
    el.innerHTML = `
      <p class="small">Signed in as <strong>${esc(acct.email)}</strong></p>
      <div class="row">
        <button class="btn primary" data-act="acct-upload">Upload my data</button>
        <button class="btn ghost" data-act="acct-download">Download my data</button>
        <button class="btn ghost" data-act="acct-signout">Sign out</button>
      </div>
      <p class="err" id="account-err" hidden></p>`;
  } else {
    el.innerHTML = `
      <label for="acct-email">Email</label>
      <input id="acct-email" type="email" autocomplete="email" spellcheck="false" placeholder="you@example.com">
      <label for="acct-password">Password (6+ characters)</label>
      <input id="acct-password" type="password" autocomplete="current-password" placeholder="••••••••">
      <div class="row">
        <button class="btn primary" data-act="acct-signup">Create account</button>
        <button class="btn ghost" data-act="acct-signin">Sign in</button>
      </div>
      <p class="err" id="account-err" hidden></p>`;
  }
}

/* ---------------- skill ranking + skill practice (quiz) ---------------- */
let skillDocs = {};

function loadSkills() {
  skillDocs = {};
  if (!dbReady) return;
  DB.all('skills:').forEach((d) => { skillDocs[d.target_id] = d; });
}

function baseSkillScore(have) { return have === 'strong' ? 80 : have === 'partial' ? 50 : 20; }

async function seedSkills(targetId, skills) {
  if (!dbReady) return;
  const id = 'skills:' + targetId;
  const doc = DB.get(id) || { _id: id, target_id: targetId, items: {}, updated_at: 0 };
  (skills || []).forEach((sk) => {
    const key = String(sk.skill || '').toLowerCase().trim();
    if (!key) return;
    const base = baseSkillScore(sk.have);
    const prev = doc.items[key];
    if (!prev) doc.items[key] = { skill: sk.skill, score: base, attempts: 0, lastAt: 0, priority: String(sk.priority || '') };
    else if (base > prev.score) prev.score = base;
  });
  doc.updated_at = Date.now();
  await DB.put(doc);
  loadSkills();
}

function skillScore(targetId, skill) {
  const doc = skillDocs[targetId];
  if (!doc) return 0;
  const it = doc.items[String(skill).toLowerCase().trim()];
  return it ? it.score : 0;
}

function dueInfo(it, now) {
  const t = now || Date.now();
  if (!it || !it.nextDue || it.nextDue <= t) return { due: true, label: 'due today' };
  const days = Math.ceil((it.nextDue - t) / 86400000);
  return { due: false, label: days <= 1 ? 'due tomorrow' : 'in ' + days + ' days' };
}

async function bumpSkill(targetId, skill, delta, verdict) {
  if (!dbReady) return 0;
  const id = 'skills:' + targetId;
  const doc = DB.get(id) || { _id: id, target_id: targetId, items: {}, updated_at: 0 };
  const key = String(skill).toLowerCase().trim();
  const it = doc.items[key] || (doc.items[key] = { skill, score: 20, attempts: 0, lastAt: 0 });
  it.score = Math.max(0, Math.min(100, Math.round(it.score + delta)));
  it.attempts = (it.attempts || 0) + 1;
  it.lastAt = Date.now();
  // SM-2-lite: a correct answer doubles the gap, a wrong one brings it back to 1 day
  const v = ['correct', 'partial', 'wrong'].includes(verdict) ? verdict : (delta >= 15 ? 'correct' : delta >= 7 ? 'partial' : 'wrong');
  if (v === 'correct') it.intervalDays = (it.intervalDays || 0) < 1 ? 2 : Math.min(180, it.intervalDays * 2);
  else if (v === 'partial') it.intervalDays = Math.max(1, it.intervalDays || 0);
  else it.intervalDays = 1;
  it.nextDue = it.lastAt + it.intervalDays * 86400000;
  it.lastResult = v;
  if (!it.ease) it.ease = 2.5;
  doc.updated_at = Date.now();
  await DB.put(doc);
  loadSkills();
  return it.score;
}

function skillRankingHtml(t) {
  const doc = skillDocs[t.id];
  if (!doc || !doc.items) return '';
  const items = Object.values(doc.items).sort((a, b) => a.score - b.score);
  if (!items.length) return '';
  const nowTs = Date.now();
  const dueItems = Object.entries(doc.items).filter(([, it]) => dueInfo(it, nowTs).due && it.priority !== 'low').sort((a, b) => a[1].score - b[1].score);
  const dueHtml = (dueItems.length && dueItems.length < items.length) ? `<div class="due-today" id="due-today-${t.id}">
    <h4 id="due-count-${t.id}">Due today (${dueItems.length})</h4>
    <p class="muted small">Practise these again today.</p>
    <ul class="duelist">${dueItems.slice(0, 5).map(([k, it]) => `<li id="due-${t.id}-${esc(k)}">
      <span class="rname">${esc(it.skill)}</span>
      <b>${it.score}</b>
      <span class="muted small">${(it.attempts || 0) ? esc(it.lastResult || 'practised') + ' · ' + esc(dueInfo(it, nowTs).label) : 'not practised yet'}</span>
      <button id="due-practise-${t.id}-${esc(k)}" class="btn ghost tiny" data-act="quiz" data-target="${t.id}" data-skill="${esc(it.skill)}">Practise</button>
    </li>`).join('')}</ul>${dueItems.length > 5 ? `<p class="muted small">and ${dueItems.length - 5} more</p>` : ''}
  </div>` : '';
  return `<div class="skillrank">
    ${dueHtml}
    <h4>Skill ranking for this job</h4>
    <p class="muted small">Your level per skill for ${esc(t.role)}. Answer a question to raise it — come back every day.</p>
    <ul class="ranklist">${items.map((it) => `<li>
      <span class="rname" title="${esc(it.skill)}">${esc(it.skill)}</span>
      <span class="bar"><i style="width:${Math.max(0, Math.min(100, it.score))}%"></i></span>
      <b>${it.score}</b>
      <button class="btn ghost tiny" data-act="quiz" data-target="${t.id}" data-skill="${esc(it.skill)}">Practise</button>
    </li>`).join('')}</ul>
  </div>`;
}

function quizQuestionPrompt(t, skill, prev) {
  const sys = 'You are a technical interviewer. Reply with valid JSON only — no prose, no markdown fences.';
  const lines = [
    'TARGET ROLE: ' + t.role,
    'COMPANY: ' + (t.company || 'any'),
    'SKILL TO TEST: ' + skill,
    '',
    'Write ONE short practice question that checks whether the candidate really understands ' + skill + ' for this role.',
    '- one question only, at most 30 words, asking one thing',
    '- practical, not trivia',
  ];
  if (prev && prev.length) lines.push('- do NOT repeat these earlier questions; ask about a different angle: ' + prev.map((x) => '"' + String(x).slice(0, 90) + '"').join(' | '));
  lines.push('Return JSON: {"question":"...","hint":"one short hint"}');
  return [{ role: 'system', content: sys }, { role: 'user', content: lines.join('\n') }];
}

function quizGradePrompt(q, answer) {
  const sys = 'You are a strict but fair technical coach. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [
    'SKILL: ' + q.skill,
    'QUESTION: ' + q.question,
    "CANDIDATE'S ANSWER:",
    answer,
    '',
    'Grade the answer. Check the answer word by word before calling anything missing — if the answer already says it, it is NOT missing.',
    'The "missing" field must be short, must not start with the word "missing", and must be an empty string when the answer is correct.',
    'Return JSON: {"verdict":"correct|partial|wrong","explanation":"2-3 sentences on the right idea","missing":"what was missing (empty string if nothing)"}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

function skillExplainPrompt(q) {
  const sys = 'You are a coach who explains ideas in plain words. Reply with valid JSON only — no prose, no markdown fences.';
  const ok = q.verdict === 'correct';
  const user = [
    ok
      ? 'The candidate answered this correctly while practising the skill: ' + q.skill + '. Reinforce the concept so it sticks.'
      : 'The candidate got this wrong while practising the skill: ' + q.skill,
    'QUESTION: ' + q.question,
    'THEIR ANSWER: ' + (q.answer || ''),
    '',
    'Explain the concept they need to understand, simply. Stay factually correct — if you are not sure about a product-specific detail, keep the explanation general.',
    'Also pick ONE mini-simulation ONLY if it truly matches the concept: "partitions" (rows spread across partitions / data skew / salting), "pipeline" (data flowing through stages), "beforeafter" (a metric that got better), "steps" (a process in order), "watermark" (ONLY for event time vs processing time / late-arriving streaming events), or "cache" (ONLY for cache hit/miss or cache-aside). If none fits, use "none" — do not force a scene.',
    'For "pipeline" add simData.stages: three short stage names for THIS topic. For "beforeafter" add simData.before, simData.after and simData.unit (use the numbers in your example).',
    'Return JSON: {"topic":"2-4 words","oneLiner":"one sentence","points":[{"title":"2-5 words","detail":"one short sentence"} ... 3-4 points],"example":"a concrete mini example","tryThis":"one sentence: what to do next time","sim":"partitions|pipeline|beforeafter|steps|watermark|cache|none","simData":{"before":0,"after":0,"unit":"%","stages":["","",""]}}',
  ].join('\n');
  return [{ role: 'system', content: sys }, { role: 'user', content: user }];
}

async function rememberQuizQuestion(targetId, skill, question) {
  if (!dbReady) return;
  const id = 'skills:' + targetId;
  const doc = DB.get(id) || { _id: id, target_id: targetId, items: {}, updated_at: 0 };
  const key = String(skill).toLowerCase().trim();
  const it = doc.items[key] || (doc.items[key] = { skill, score: 20, attempts: 0, lastAt: 0 });
  it.asked = (it.asked || []).concat([String(question).slice(0, 200)]).slice(-6);
  await DB.put(doc);
  loadSkills();
}

async function startQuiz(targetId, skill) {
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  const t = (state.targets || []).find((x) => x.id === targetId);
  if (!t) return;
  const doc = skillDocs[targetId];
  const prev = (doc && doc.items && doc.items[String(skill).toLowerCase().trim()] && doc.items[String(skill).toLowerCase().trim()].asked) || [];
  ui.quiz = { targetId, skill, phase: 'loading' };
  renderQuiz();
  const area = $('#quiz-area');
  if (area) area.scrollIntoView({ block: 'start' });
  setBusy('Writing a practice question…');
  try {
    const raw = await sarvamChat(quizQuestionPrompt(t, skill, prev), { maxTokens: 400, temperature: 0.5 });
    const p = parseJsonReply(raw);
    ui.quiz = { targetId, skill, phase: 'answer', question: String(p.question || ''), hint: String(p.hint || '') };
    renderQuiz();
    const qa = $('#quiz-area');
    if (qa) qa.scrollIntoView({ block: 'start' });
    if (ui.quiz.question) await rememberQuizQuestion(targetId, skill, ui.quiz.question);
  } catch (e) {
    ui.quiz = { targetId, skill, phase: 'error', error: e.message || String(e) };
  } finally {
    setBusy('');
    renderQuiz();
  }
}

async function submitQuiz() {
  const q = ui.quiz;
  if (!q || q.phase !== 'answer') return;
  const answer = (($('#quiz-answer') && $('#quiz-answer').value) || '').trim();
  if (answer.length < 5) { setErr('quiz-err', 'Write an answer first.'); return; }
  setBusy('Checking your answer…');
  try {
    const raw = await sarvamChat(quizGradePrompt(q, answer), { maxTokens: 600, temperature: 0.2 });
    const p = parseJsonReply(raw);
    const v = String(p.verdict || '').toLowerCase();
    const verdict = ['correct', 'partial', 'wrong'].includes(v) ? v : 'partial';
    const delta = verdict === 'correct' ? 15 : verdict === 'partial' ? 7 : 2;
    const oldScore = skillScore(q.targetId, q.skill);
    const newScore = await bumpSkill(q.targetId, q.skill, delta, verdict);
    const realDelta = newScore - oldScore;
    renderReadiness();
    ui.quiz = Object.assign({}, q, {
      phase: 'result', answer, verdict,
      explanation: String(p.explanation || ''),
      missing: String(p.missing || '').replace(/^missing[:\s-]+/i, '').trim(),
      oldScore, newScore, delta: realDelta,
    });
    renderTargets();
  } catch (e) {
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
    renderQuiz();
  }
}

async function quizExplain() {
  const q = ui.quiz;
  if (!q || q.phase !== 'result') return;
  setBusy('Building your animated explanation…');
  try {
    const raw = await sarvamChat(skillExplainPrompt(q), { maxTokens: 1200, temperature: 0.4 });
    const p = parseJsonReply(raw);
    const points = (Array.isArray(p.points) ? p.points : [])
      .map((x) => ({ title: String((x && x.title) || ''), detail: String((x && x.detail) || '') }))
      .filter((x) => x.title || x.detail)
      .slice(0, 4);
    if (!points.length) throw new Error('The model did not return explanation points. Try again.');
    q.explainer = { topic: String(p.topic || q.skill), oneLiner: String(p.oneLiner || ''), points, example: String(p.example || ''), tryThis: String(p.tryThis || ''), sim: String(p.sim || ''), simData: (p.simData && typeof p.simData === 'object') ? p.simData : null };
  } catch (e) {
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
    renderQuiz();
  }
}

function renderQuiz() {
  const el = $('#quiz-area');
  if (!el) return;
  const q = ui.quiz;
  if (!q) { el.innerHTML = ''; return; }
  if (q.phase === 'loading') {
    el.innerHTML = `<div class="card"><p class="muted">Writing a question on <strong>${esc(q.skill)}</strong>…</p></div>`;
    return;
  }
  if (q.phase === 'error') {
    el.innerHTML = `<div class="card"><p class="err">${esc(q.error)}</p><div class="row"><button class="btn ghost" data-act="quiz-close">Close</button></div></div>`;
    return;
  }
  if (q.phase === 'answer') {
    el.innerHTML = `<div class="card quizcard">
      <span class="pill">Skill check</span>
      <h3>${esc(q.skill)}</h3>
      <p class="qtext">${esc(q.question)}</p>
      ${q.hint ? `<p class="why">Hint: ${esc(q.hint)}</p>` : ''}
      <label for="quiz-answer">Your answer</label>
      <textarea id="quiz-answer" rows="4" placeholder="Answer in a few lines…"></textarea>
      <div class="row">
        <button class="btn primary" data-act="quiz-submit">Check my answer</button>
        <button class="btn ghost" data-act="quiz-close">Close</button>
      </div>
      <p class="err" id="quiz-err" hidden></p>
    </div>`;
    return;
  }
  if (q.phase === 'result') {
    el.innerHTML = `<div class="card quizcard">
      <span class="pill">${esc(q.verdict)}</span>
      <h3>${esc(q.skill)}</h3>
      <p class="qtext">${esc(q.question)}</p>
      <p class="answer-quote">${esc(q.answer)}</p>
      ${q.explanation ? `<p class="small">${esc(q.explanation)}</p>` : ''}
      ${q.missing ? `<p class="small"><strong>Missing:</strong> ${esc(q.missing)}</p>` : ''}
      <p class="small"><strong>Skill score:</strong> ${q.oldScore} → ${q.newScore} (+${q.delta})</p>
      <div class="row">
        <button class="btn ghost" data-act="quiz-explain">Explain with animation</button>
        <button class="btn primary" data-act="quiz-next" data-target="${q.targetId}" data-skill="${esc(q.skill)}">Next question</button>
        <button class="btn ghost" data-act="quiz-close">Close</button>
      </div>
    </div>${q.explainer ? explainerHtml(q.explainer) : ''}`;
    playExplainer();
  }
}

/* ---------------- events ---------------- */
function onClick(e) {
  const tabBtn = e.target.closest('.tab');
  if (tabBtn) { showTab(tabBtn.dataset.tab); return; }
  const actEl = e.target.closest('[data-act]');
  if (!actEl) return;
  const act = actEl.dataset.act;
  switch (act) {
    case 'go': showTab(actEl.dataset.tab); break;
    case 'analyse': analyseResume(); break;
    case 'clear-resume':
      state.resumeText = ''; state.resumeName = ''; state.profile = null;
      setErr('resume-err', '');
      setErr('jobs-err', '');
      save(); renderResume(); renderHome();
      break;
    case 'find-jobs': findJobs(); break;
    case 'save-target': saveTarget(); break;
    case 'del-target': deleteTarget(Number(actEl.dataset.id)); break;
    case 'gap': runGap(Number(actEl.dataset.id)); break;
    case 'quiz': startQuiz(Number(actEl.dataset.target), actEl.dataset.skill); break;
    case 'quiz-submit': submitQuiz(); break;
    case 'quiz-explain': quizExplain(); break;
    case 'quiz-next': startQuiz(Number(actEl.dataset.target), actEl.dataset.skill); break;
    case 'quiz-close': ui.quiz = null; renderQuiz(); break;
    case 'job-filter': ui.jobFilter = actEl.dataset.filter || 'all'; renderJobs(); break;
    case 'db-export': DB.exportFile().catch((e) => toast(e.message || String(e), 'err')); break;
    case 'acct-signup': accountAuth('signup'); break;
    case 'acct-signin': accountAuth('login'); break;
    case 'acct-signout': accountSignOut(); break;
    case 'acct-upload': accountUpload(); break;
    case 'acct-download': accountDownload(); break;
    case 'practice-job': {
      const j = state.jobs[Number(actEl.dataset.idx)];
      if (!j) break;
      state.practiceDraft = Object.assign({}, state.practiceDraft, { role: j.title, company: j.company, jd: j.desc || '' });
      state.practice = null;
      save(); renderPractice(); showTab('practice');
      break;
    }
    case 'start-practice': startPractice(); break;
    case 'speak-q': speakQuestion(); break;
    case 'mic': toggleRecording(); break;
    case 'submit-answer': submitAnswer(); break;
    case 'explain': explainTopic(); break;
    case 'replay-explainer':
      if (ui.quiz && ui.quiz.explainer) renderQuiz(); else renderPractice();
      break;
    case 'next-q': nextQuestion(); break;
    case 'new-session': state.practice = null; save(); renderPractice(); break;
    case 'save-key': saveKey(); break;
    case 'test-key': testKey(); break;
    case 'reset-data': resetData(); break;
    default: break;
  }
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'resume-text') { state.resumeText = t.value; save(); }
  else if (t.id === 'p-role') { state.practiceDraft.role = t.value; save(); }
  else if (t.id === 'p-company') { state.practiceDraft.company = t.value; save(); }
  else if (t.id === 'p-jd') { state.practiceDraft.jd = t.value; save(); }
  else if (t.id === 'p-answer') { if (state.practice) { state.practice.draft = t.value; save(); } }
  else if (t.id === 'api-key') { /* saved by the button */ }
}

function onChange(e) {
  const t = e.target;
  if (t.id === 'sel-lang') { state.language = t.value; save(); }
  else if (t.id === 'sel-voice') { state.voice = t.value; save(); }
  else if (t.id === 'chk-autospeak') { state.autospeak = t.checked; save(); }
  else if (t.id === 'p-round') { state.practiceDraft.round = t.value; save(); }
  else if (t.id === 'p-count') { state.practiceDraft.count = Number(t.value) || 5; save(); }
  else if (t.id === 'resume-file') { handleResumeFile(t.files && t.files[0]); }
  else if (t.id === 'db-import') { handleDbImport(t.files && t.files[0]); }
}

/* ---------------- boot ---------------- */
async function init() {
  const stamp = $('#build-stamp');
  if (stamp) stamp.textContent = BUILD;

  $$('.err').forEach((el) => el.setAttribute('aria-live', 'polite'));
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);

  registerSW();   // before any await — the page's load event may already have fired

  const hash = location.hash.replace('#', '');
  showTab(TABS.includes(hash) ? hash : 'home');
  window.addEventListener('hashchange', () => {
    const h = location.hash.replace('#', '');
    if (TABS.includes(h)) showTab(h);
  });

  try {
    await DB.init();
    dbReady = true;
  } catch (e) {
    dbFailed = true;
    toast('Document database could not start (' + (e.message || e) + '). Using temporary storage.', 'err');
  }

  state = readState();

  if (dbReady) {
    try {
      const old = localStorage.getItem(STORE_KEY);
      if (old && !DB.kvGet('state', null)) {
        state = Object.assign(state, JSON.parse(old), { apiKey: state.apiKey });
        save();
        localStorage.removeItem(STORE_KEY);
      }
    } catch (e) { /* ignore */ }
  }

  loadTargets();
  loadGaps();
  loadSkills();
  render();

}

function registerSW() {
  // Website mode: no service worker / no installable app for now.
  // (manifest.webmanifest and sw.js are kept in the folder for when we turn this into a PWA.)
  return;
}

init();
