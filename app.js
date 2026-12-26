'use strict';

/* ============================================================
   Interview Prep PWA — app logic
   State, resume, jobs, targets, skill quiz, account. Interviews: js/interview.js.
   Journeys, skills, learning, history: js/platform.js. Sarvam client: js/sarvam.js.
   ============================================================ */

const BUILD = 'v6.0 · 2026-12-26';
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
  // supported by speech recognition, Dictate and Sarvam Translate only (see Sarvam.LANG_SUPPORT)
  { code: 'as-IN', name: 'অসমীয়া (Assamese)' },
  { code: 'ur-IN', name: 'اردو (Urdu)' },
  { code: 'ne-IN', name: 'नेपाली (Nepali)' },
  { code: 'kok-IN', name: 'कोंकणी (Konkani)' },
  { code: 'ks-IN', name: 'कॉशुर (Kashmiri)' },
  { code: 'sd-IN', name: 'سنڌي (Sindhi)' },
  { code: 'sa-IN', name: 'संस्कृतम् (Sanskrit)' },
  { code: 'sat-IN', name: 'ᱥᱟᱱᱛᱟᱲᱤ (Santali)' },
  { code: 'mni-IN', name: 'মৈতৈলোন্ (Manipuri)' },
  { code: 'brx-IN', name: 'बड़ो (Bodo)' },
  { code: 'mai-IN', name: 'मैथिली (Maithili)' },
  { code: 'doi-IN', name: 'डोगरी (Dogri)' },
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
  jobSources: [],
  history: [],
  targets: [],
  gaps: [],
  practice: null,
  practiceDraft: { role: '', company: '', jd: '', round: 'Mixed', minutes: 15 },
  // one language per task; Settings can change them together or separately
  langs: { question: 'en-IN', recognition: 'en-IN', voice: 'en-IN', translation: 'hi-IN', feedback: 'en-IN', learning: 'en-IN' },
  mode: 'native',
  pace: 1,
  chatModel: 'sarvam-105b',
  voiceAgent: { org: '', workspace: '', app: '' },
  sarvamLog: {},
  prismStats: { n: 0, close: 0 },
  jobWeights: null,    // null: the standard weights in js/career.js
  task: null,          // the practical assessment on screen
  user: { name: '', role: '', level: '', city: '', date: '', currentPackage: '', mode: 'Any', industry: '', aspiration: '', savedAt: 0 },
  guardLog: [],        // what the personal-data guard removed: kind and a masked sample, never the value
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
function langName(code) { const l = LANGS.find((x) => x.code === code); const m = l && l.name.match(/\((.+)\)$/); return m ? m[1] : 'English'; }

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
let space = '';          // '' or ':email', see accountSpace() in js/home.js
const ui = { jobFilter: 'all', gapError: null, quiz: null, journeyId: null, skillsOf: null, historyOf: 'all', openSession: null, lesson: null, learn: null, scan: null, storyBlob: null };

function langsFrom(code, base) {
  const out = Object.assign({}, base);
  ['question', 'recognition', 'voice', 'feedback', 'learning'].forEach((k) => { out[k] = code; });
  if (code !== 'en-IN') out.translation = code;
  return out;
}

function readState() {
  const base = structuredClone(DEFAULTS);
  let saved = null;
  try {
    if (dbReady) saved = DB.kvGet('state', null);
    else { const raw = localStorage.getItem(STORE_KEY + space); if (raw) saved = JSON.parse(raw); }
  } catch (e) { saved = null; }
  // the test account has no key in the browser: 'demo' only says that calls can be made
  const apiKey = isDemo() ? 'demo' : localStorage.getItem(API_KEY_STORE + space) || (saved && saved.apiKey) || '';
  const out = Object.assign(base, saved || {}, { apiKey });
  out.practiceDraft = Object.assign(base.practiceDraft, (saved && saved.practiceDraft) || {});
  out.user = Object.assign(base.user, (saved && saved.user) || {});
  out.voiceAgent = Object.assign(base.voiceAgent, (saved && saved.voiceAgent) || {});
  // data saved before v5 has one language for everything
  out.langs = saved && saved.langs ? Object.assign(base.langs, saved.langs) : langsFrom(out.language, base.langs);
  return out;
}

let state = structuredClone(DEFAULTS);

let saveTimer = null;
let saveDirty = false;
let saveInFlight = false;

function save() {
  try {
    localStorage.setItem(API_KEY_STORE + space, state.apiKey || '');
    if (!dbReady) { localStorage.setItem(STORE_KEY + space, JSON.stringify(Object.assign({}, state, { apiKey: '' }))); return; }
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

/* ---------------- Sarvam adapters (the client itself is js/sarvam.js) ---------------- */
Sarvam.configure({
  getKey: () => state.apiKey,
  getChatModel: () => state.chatModel,
  viaServer: () => isDemo(),
  proxyHeaders: () => ({ Authorization: 'Bearer ' + ((getAccount() || {}).token || '') }),
  guard: (text, product) => { const r = Guard.redact(text, { names: guardNames() }); noteRemoved(r.hits, product); return r.text; },
  onResult: (product, ok, detail) => {
    const log = state.sarvamLog || (state.sarvamLog = {});
    const rec = log[product] || (log[product] = {});
    if (ok) { rec.okAt = Date.now(); rec.detail = String(detail || ''); rec.count = (rec.count || 0) + 1; rec.error = ''; }
    else { rec.errorAt = Date.now(); rec.error = String(detail || '').slice(0, 200); }
    save();
  },
});
const sarvamChat = (messages, opts) => Sarvam.chat(messages, opts);
const parseJsonReply = (text) => Sarvam.parseJsonReply(text);

function asStrArr(v) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === 'string' ? x : (x && (x.name || x.skill || x.title)) || '')).map((s) => s.trim()).filter(Boolean).slice(0, 20);
}

/* ---------------- playback ---------------- */
let currentAudio = null;
let speakRun = 0;
function stopSpeaking() {
  speakRun++;
  if (currentAudio) {
    try { currentAudio.pause(); } catch (e) { /* ignore */ }
    currentAudio = null;
  }
  document.body.classList.remove('speaking');
}

/* Speaks the text and resolves when playback ends or is stopped. Long text plays in pieces. */
async function speak(text, langCode, opts = {}) {
  stopSpeaking();
  const run = speakRun;
  const lang = langCode || state.langs.voice;
  const parts = Sarvam.splitText(text, 1500);
  for (const part of parts) {
    const blob = await Sarvam.synthesize(part, { lang, voice: state.voice, pace: opts.pace || state.pace });
    if (run !== speakRun) return;
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    document.body.classList.add('speaking');
    try {
      await new Promise((resolve, reject) => {
        audio.onended = resolve;
        audio.onpause = resolve;
        audio.onerror = () => reject(new Error('The audio could not be played.'));
        audio.play().catch(reject);
      });
    } finally { URL.revokeObjectURL(url); }
    if (run !== speakRun) return;
  }
  currentAudio = null;
  document.body.classList.remove('speaking');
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
  let loaded = false;
  setErr('resume-err', '');
  setBusy('Reading ' + file.name + '…');
  try {
    let text;
    if (name.endsWith('.txt') || name.endsWith('.md')) text = await file.text();
    else if (name.endsWith('.pdf')) text = await readPdf(file);
    else if (name.endsWith('.docx')) text = await readDocx(file);
    else throw new Error('Unsupported file type. Use PDF, DOCX or TXT — or paste the text. For photos and scans, use Document AI below.');
    text = (text || '').replace(/\u0000/g, '').trim();
    if (text.length < 40) throw new Error('No readable text found in that file. If it is a scan, use Document AI below, or paste the text.');
    state.resumeText = text;
    state.resumeName = file.name;
    state.profile = null;
    save();
    renderResume(); renderHome();
    readResumeFacts(text);
    toast('Resume loaded from ' + file.name);
    loaded = true;
  } catch (e) {
    setErr('resume-err', e.message || String(e));
  } finally {
    setBusy('');
    const inp = $('#resume-file');
    if (inp) inp.value = '';
  }
  if (loaded) await analyseResume();       // the role and level come from the analysis
}

/* ---------------- resume analysis ---------------- */
async function analyseResume() {
  const text = state.resumeText.trim();
  if (text.length < 60) { setErr('resume-err', 'Add your resume text first (at least a few lines).'); return; }
  if (!state.apiKey) { setErr('resume-err', 'Add your Sarvam API key in Settings first.'); return; }
  setErr('resume-err', '');
  noteRemoved(Guard.scrubResume(text, { names: guardNames() }).hits, 'resume');
  readResumeFacts(text);
  setBusy('Reading your resume…');
  try {
    const raw = await Sarvam.chatJson(resumePrompt(text), { maxTokens: 3000, temperature: 0.2, schemaName: 'resume', schema: RESUME_SCHEMA });
    state.profile = cleanProfile(raw);
    if (!state.user.industry && state.profile.industry) state.user.industry = state.profile.industry;
    setErr('jobs-err', '');
    save();
    renderResume(); renderHome(); renderPractice(); renderJobs(); renderPlatform(); prefillTarget();
    toast('Resume analysed. Your skills are filled in.');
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

async function fetchRemotive(query) {
  const data = await getJson('https://remotive.com/api/remote-jobs?limit=50' + (query ? '&search=' + encodeURIComponent(query) : ''));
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
      if (Career.tooSenior(j.title, yrs, keywords)) score -= 4;
      const txt = ((j.title || '') + ' ' + (j.desc || '').slice(0, 400)).toLowerCase();
      const deHits = (txt.match(/\b(und|der|die|das|mit|für|wir|sie|ihre|bewerbung|stellenangebot|m\/w\/d|deutsch)\b/g) || []).length;
      if (deHits >= 2) score -= 6;   // German-language posting
      scored.push({ job: j, score });
    }
  }
  scored.sort((a, b) => b.score - a.score || (b.job.date || 0) - (a.job.date || 0));
  return scored.slice(0, 30).map((s) => Object.assign({}, s.job, { desc: (s.job.desc || '').slice(0, 2500), score: s.score }));
}

/* India-wide search on Adzuna, through api/jobs.js. Off until the site owner adds the Adzuna keys. */
async function fetchAdzuna(query, where) {
  const res = await fetch('/api/jobs?' + new URLSearchParams({ q: query, where }), {
    headers: { Authorization: 'Bearer ' + ((getAccount() || {}).token || '') }, signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
  return data.configured ? data.jobs.map((j) => Object.assign(j, { title: stripHtml(j.title), desc: stripHtml(j.desc) })) : null;
}

async function findJobs() {
  if (!state.profile) { setErr('jobs-err', 'Analyse your resume first (Resume & target) so I know what to match.'); return; }
  setErr('jobs-err', '');
  setBusy('Searching the job sites…');
  const query = state.user.role || (state.profile.queries || [])[0] || (state.profile.roles || [])[0] || '';
  const city = /remote|anywhere/i.test(state.user.city) ? '' : state.user.city;
  const sources = [
    ['Adzuna India', () => (query ? fetchAdzuna(query, city) : null)],
    ['Arbeitnow', fetchArbeitnow],
    ['Remotive', () => fetchRemotive(query)],
    ['Jobicy', fetchJobicy],
  ];
  try {
    const results = await Promise.allSettled(sources.map((s) => s[1]()));
    let all = [];
    state.jobSources = results.map((r, i) => {
      const name = sources[i][0];
      if (r.status === 'rejected') return { name, error: (r.reason && r.reason.message) || 'failed' };
      if (!r.value) return { name, off: true };
      all = all.concat(r.value);
      return { name, count: r.value.length };
    });
    const failures = state.jobSources.filter((x) => x.error).map((x) => x.name + ' (' + x.error + ')');
    if (!all.length) {
      setErr('jobs-err', 'Could not load any job feed' + (failures.length ? ': ' + failures.join(', ') : '') + '. Check your internet connection and try again.');
      return;
    }
    const ranked = rankJobs(all, buildKeywords(Object.assign({}, state.profile, { roles: [state.user.role].concat(state.profile.roles || []) })));
    const notes = failures.length ? ['Some sites were skipped: ' + failures.join(', ')] : [];
    if (ranked.length && state.apiKey) {
      setBusy('Sarvam is reading ' + Math.min(15, ranked.length) + ' openings against your resume…');
      try {
        await judgeFit(ranked.slice(0, 15));
      } catch (e) { notes.push('Sorted by keywords only, because Sarvam could not rate the openings: ' + (e.message || e)); }
    }
    state.jobs = ranked;
    rescoreJobs();
    state.jobsAt = Date.now();
    save();
    renderJobs(); renderHome();
    if (!ranked.length) setErr('jobs-err', 'Fetched ' + all.length + ' jobs but none matched your keywords. Try the official search links below, or add more skills to your resume.');
    else setErr('jobs-err', notes.join('\n'));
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

/* ---------------- topic explanation ---------------- */
function explainerHtml(e) {
  return `<div class="card explainer">
    <span class="pill">Explained</span>
    <h3>${esc(e.topic || '')}</h3>
    <p class="muted">${esc(e.oneLiner || '')}</p>
    <ol class="exp-points">${(e.points || []).map((p) => `<li><b>${esc(p.title || '')}</b><span>${esc(p.detail || '')}</span></li>`).join('')}</ol>
    ${e.example ? `<p class="exp-example"><strong>Example:</strong> ${esc(e.example)}</p>` : ''}
    ${e.tryThis ? `<p class="exp-try"><strong>Next time:</strong> ${esc(e.tryThis)}</p>` : ''}
  </div>`;
}

/* ---------------- rendering ---------------- */
const READY_W = { gap: 50, practice: 30, skills: 20 };

function renderReadiness() {
  const el = $('#home-readiness');
  if (!el) return;
  // each interview plan has its own readiness; this general card is for people without one
  el.hidden = renderHomeJourneys();
  if (el.hidden) { el.innerHTML = ''; return; }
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
  const items = doc && doc.items ? Object.values(doc.items).filter((it) => it.attempts > 0) : [];   // levels guessed from the resume are not evidence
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
        <p id="readiness-note" class="muted small">Pick a company and finish one interview to get a score. It is a guide for you. No employer sees it.</p>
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
  renderAbout();
  const hasKey = !!state.apiKey;
  const hasResume = state.resumeText.trim().length > 60;
  const hasProfile = !!state.profile;
  const hasJobs = state.jobs.length > 0;
  const hasPractice = state.history.length > 0;

  const items = [
    { done: hasKey, title: 'Add your Sarvam API key', sub: hasKey ? 'Saved' : 'Get one at dashboard.sarvam.ai', tab: 'settings' },
    { done: hasResume, title: 'Add your resume', sub: hasResume ? (state.resumeName || 'Resume saved (' + state.resumeText.trim().length + ' characters)') : 'Paste it or upload a PDF / DOCX', tab: 'targets' },
    { done: hasProfile, title: 'Analyse your resume', sub: hasProfile ? (state.profile.headline || 'Profile ready') : 'Find the roles and skills it points to', tab: 'targets' },
    { done: hasJobs, title: 'Find live openings', sub: hasJobs ? state.jobs.length + ' matched · updated ' + fmtDate(state.jobsAt) : 'Best match first', tab: 'jobs' },
    { done: (state.targets || []).length > 0, title: 'Pick a company', sub: (state.targets || []).length ? (state.targets.length + ' target(s): ' + (state.targets[0].role || '')) : 'It gets its own plan and score', tab: 'targets' },
    { done: hasPractice, title: 'Answer out loud', sub: hasPractice ? state.history.length + ' session(s) done' : 'Or type, if you are on the bus', tab: 'practice' },
  ];

  const left = items.filter((it) => !it.done).length;
  $('#home-start').hidden = !left;
  $('#home-checklist').innerHTML = items.map((it, i) => `
    <li class="${it.done ? 'done' : ''}">
      <span class="tick">${it.done ? '✓' : i + 1}</span>
      <span class="body"><strong>${esc(it.title)}</strong><span>${esc(it.sub)}</span></span>
      <button class="btn ghost go" data-act="go" data-tab="${it.tab}">${it.done ? 'Open' : 'Go'}</button>
    </li>`).join('');

  renderReadiness();

  const avg = state.history.length ? state.history.reduce((a, b) => a + (Number(b.avg) || 0), 0) / state.history.length : 0;
  const answered = state.history.reduce((a, b) => a + (Number(b.count) || 0), 0);
  const plan = journeys()[0], ready = plan ? readyFor(plan).score : null;
  $('#home-art').innerHTML = ready == null ? ART.hands('11', 'LANGUAGES') : ART.hands(ready, esc('READY FOR ' + String(plan.company || 'the job').slice(0, 12).toUpperCase()));
  $('#home-stats').innerHTML = !state.history.length ? '' : `
    <div class="stats">
      <div class="stat"><b>${state.history.length}</b><span>sessions</span></div>
      <div class="stat"><b>${state.history.length ? fmtScore(avg) : '—'}</b><span>avg score</span></div>
      <div class="stat"><b>${answered}</b><span>questions</span></div>
    </div>`;

  $('#home-history').innerHTML = state.history.length
    ? state.history.slice(0, 5).map((h) => `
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
  renderGuard(); renderAts(); renderVersions();
  $('#sample-resume').hidden = !isDemo() || !!state.resumeText.trim();
  const card = $('#profile-card');
  const p = state.profile;
  if (!p) { card.hidden = true; card.innerHTML = ''; return; }
  card.hidden = false;
  card.innerHTML = `
    <h3>What your resume says</h3>
    <p><strong>${esc(p.headline || '')}</strong>${p.yearsExperience ? ' · ' + esc(p.yearsExperience) + ' yrs' : ''}</p>
    ${[p.currentRole, p.seniority, p.industry].some(Boolean) ? `<p class="small muted">${[p.currentRole, p.seniority, p.industry].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
    <h4>Target roles</h4>
    <div class="chips">${(p.roles || []).map((r) => `<span class="chip role">${esc(r)}</span>`).join('') || '<span class="muted small">—</span>'}</div>
    <h4>Skills</h4>
    <div class="chips">${(p.skills || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('') || '<span class="muted small">—</span>'}</div>
    <p class="small">These are now on your <a href="#skills">Skills page</a>, with a first level for each.</p>
    ${[['Education', p.education], ['Certifications', p.certifications], ['Projects', p.projects], ['Results', p.achievements]].filter(([, v]) => v && v.length).map(([n, v]) => `<h4>${n}</h4><ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}
    <h4>Strengths</h4>
    <ul>${(p.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <h4>Watch out for</h4>
    <ul>${(p.gaps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="muted small">Search keywords: ${esc((p.queries || []).join(', '))}</p>`;
}

function renderJobs() {
  renderShortlist();
  $('#jobs-weights').innerHTML = state.jobs.some((j) => j.facts) ? weightsHtml() : '';
  const meta = $('#jobs-meta');
  const linksCard = $('#jobs-links');
  const list = $('#jobs-list');
  const chipsEl = $('#jobs-chips');

  if (state.jobs.length) {
    meta.textContent = state.jobs.length + ' matched from live feeds · updated ' + fmtDate(state.jobsAt);
  } else {
    meta.textContent = '';
  }
  $('#jobs-sources').innerHTML = (state.jobSources || []).map((x) => `<li><b>${esc(x.name)}</b> <span class="muted">${x.off ? 'not connected on this site yet' : x.error ? 'did not answer' : x.count + ' openings read'}</span></li>`).join('');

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
  const links = officialSearchLinks(state.user.role, t0.location || state.user.city);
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
  const wanted = [state.user.role].concat((state.targets || []).map((t) => t.role), (state.profile && state.profile.roles) || []);
  const tooSenior = (title) => Career.tooSenior(title, yrsExp, wanted);
  const pin = (j) => (isTargetCompany(j.company) && !tooSenior(j.title) ? 1 : 0);
  rows.sort((a, b) => pin(b.j) - pin(a.j));

  const saved = new Set(shortlist().map((d) => d.id));
  list.innerHTML = rows.map(({ j, i }) => `
    <article class="card job">
      <div class="jobtop"><span class="src">${esc(j.source)}</span>${isTargetCompany(j.company) ? '<span class="pill tgt">Target</span>' : ''}<span class="muted small">${j.date ? fmtDate(j.date) : ''}</span></div>
      <div class="jobhead"><div><h3>${esc(j.title)}</h3>
      <p class="muted">${esc(j.company || '')}${j.location ? ' · ' + esc(j.location) : ''}${j.remote ? ' · Remote' : ''}</p></div>${j.fit != null ? scoreRing(j.fit, 'Match') : ''}</div>
      ${fitHtml(j)}
      ${j.desc ? `<p class="excerpt">${esc(j.desc.slice(0, 200))}…</p>` : ''}
      <div class="row">
        <a class="btn ghost" href="${esc(j.url)}" target="_blank" rel="noopener">Open posting</a>
        <button class="btn primary" data-act="practice-job" data-id="${esc(j.id)}">Practise for this</button>
        <button class="btn ghost" data-act="target-job" data-id="${esc(j.id)}">Add as target</button>
        ${saved.has(j.id) ? '<span class="tag">On your shortlist</span>' : `<button class="btn ghost" data-act="job-save" data-id="${esc(j.id)}">Save</button>`}
        ${j.desc ? trButton('job:' + i) : ''}
      </div>
      ${trBox('job:' + i)}
    </article>`).join('') || (state.jobs.length ? '<div class="card"><p class="muted">Nothing here for this filter. Try All.</p></div>' : '');
}

function renderSettings() {
  $('#key-own').hidden = isDemo();
  $('#key-demo').hidden = !isDemo();
  const keyInput = $('#api-key');
  if (keyInput && document.activeElement !== keyInput) keyInput.value = state.apiKey;
  const sel = $('#sel-lang');
  if (sel && !sel.options.length) {
    sel.innerHTML = langOptions(Sarvam.LANG_SUPPORT.chat, state.language);
  }
  if (sel) sel.value = state.language;
  const voice = $('#sel-voice');
  if (voice.options.length < 3) {
    const opt = (n) => `<option value="${n}">${n[0].toUpperCase() + n.slice(1)}</option>`;
    voice.insertAdjacentHTML('beforeend', `<optgroup label="Female voices">${Sarvam.VOICES.female.map(opt).join('')}</optgroup><optgroup label="Male voices">${Sarvam.VOICES.male.map(opt).join('')}</optgroup>`);
  }
  voice.value = state.voice;
  renderPlatformSettings();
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
  renderPlatform();
  renderScan();
  renderLive();
}

/* ---------------- navigation ---------------- */
const TABS = ['home', 'jobs', 'targets', 'practice', 'skills', 'studio', 'history', 'sarvam', 'settings'];
function showTab(name) {
  if (!getAccount()) return;
  if (name === 'resume') name = 'targets';          // old links: the resume and targets share a page
  if (!TABS.includes(name)) name = 'home';
  $$('.tab').forEach((b) => { const on = b.dataset.tab === name; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#nav').classList.remove('open');
  $('#btn-more').setAttribute('aria-expanded', 'false');
  $('#btn-more').classList.toggle('active', !!$('.tab.more-item.active'));
  $$('.panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  stopSpeaking();
  if (name === 'home') renderHome();
  if (name === 'skills') renderSkills();
  if (name === 'history') renderHistory();
  if (name === 'sarvam') { renderSarvam(); if (!verification) loadVerification(); }
  window.scrollTo({ top: 0 });
  try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ }
}

/* ---------------- settings actions ---------------- */
async function saveKey() {
  const v = ($('#api-key').value || '').trim();
  if (!v) { setErr('key-err', 'Paste your Sarvam API key first.'); return; }
  state.apiKey = v;
  setErr('resume-err', '');
  setErr('practice-err', '');
  save();
  setErr('key-err', '');
  renderHome();
  if (await storeAccountKey(v)) toast('API key saved to your account.');
}

async function removeKey() {
  if (!window.confirm('Remove your Sarvam API key from this browser and your account?')) return;
  if (!await storeAccountKey('')) return;
  state.apiKey = '';
  save();
  setErr('key-err', '');
  $('#api-key').value = '';
  $('#key-ok').hidden = true;
  renderHome();
  toast('API key removed.');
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
    await storeAccountKey(v);
  } catch (e) {
    const ok = $('#key-ok');
    if (ok) ok.hidden = true;
    setErr('key-err', e.message || String(e));
  } finally {
    setBusy('');
  }
}

async function resetData() {
  if (!window.confirm('Delete your resume, targets, interview plans, skill results, lessons, stories, history and API key from this browser? The API key saved on your account is deleted too.')) return;
  if (!await storeAccountKey('')) { toast('Nothing was deleted: the account server could not be reached.', 'err'); return; }
  try { if (dbReady) await DB.wipe(); } catch (e) { /* ignore */ }
  try { localStorage.removeItem(STORE_KEY + space); localStorage.removeItem(API_KEY_STORE + space); } catch (e) { /* ignore */ }
  state = structuredClone(DEFAULTS);
  if (isDemo()) state.apiKey = 'demo';
  if (dbReady) { loadTargets(); loadGaps(); loadSkills(); }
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
    .map((d) => ({ id: d.id, role: d.role, company: d.company, package_min: d.package_min, package_max: d.package_max, location: d.location, level: d.level, family: d.family || 'auto', jd: d.jd || '', notes: d.notes || '', created_at: d.created_at }))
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

/* How far a target's pay is from the current package. '' when either is unknown. */
function hikeText(t) {
  const now = Number(state.user.currentPackage), want = t.package_min != null ? t.package_min : t.package_max;
  if (!(now > 0) || want == null) return '';
  const pct = Math.round((want / now - 1) * 100);
  return ' · now ₹' + now + ' LPA (' + (pct >= 0 ? '+' : '−') + Math.abs(pct) + '%)';
}

function targetBrief(t) {
  return ['ROLE: ' + t.role, 'COMPANY: ' + (t.company || 'any'), 'PACKAGE: ' + pkgText(t), 'LOCATION: ' + (t.location || 'India'), 'LEVEL: ' + (t.level || 'not specified')].concat(t.jd ? ['JOB DESCRIPTION: ' + t.jd.slice(0, 4000)] : []).join('\n');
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
  const family = $('#t-family').value || 'auto';
  const jd = ($('#t-jd').value || '').trim().slice(0, 20000);
  const notes = ($('#t-notes').value || '').trim().slice(0, 6000);
  if (pmin != null && pmax != null && pmax < pmin) { setErr('target-err', 'Package max must be at least the min.'); return; }
  const dup = (state.targets || []).some((t) => String(t.role).toLowerCase() === role.toLowerCase() && String(t.company || '').toLowerCase() === company.toLowerCase());
  if (dup) { setErr('target-err', 'You already have a target for this role and company.'); return; }
  const id = Date.now();
  await DB.put({ _id: 'target:' + id, id, type: 'target', role, company, package_min: pmin, package_max: pmax, location, level, family, jd, notes, created_at: id });
  loadTargets();
  rescoreJobs();
  save();
  setErr('target-err', '');
  ['t-role', 't-companies', 't-pmin', 't-pmax', 't-loc', 't-jd', 't-notes'].forEach((id) => { const el = $('#' + id); if (el) el.value = ''; });
  prefillTarget();
  renderTargets(); renderJobs(); renderHome(); renderDbStatus();
  toast('Target saved.');
}

async function deleteTarget(id) {
  const plans = journeys().filter((j) => j.targetId === id);
  if (!window.confirm('Delete this target' + (plans.length ? ', its ' + plans.length + ' interview plan(s) and their skill results' : ' and its gap report') + '? Your interview history stays.')) return;
  for (const j of plans) await removeJourneyData(j.id);
  await DB.remove('target:' + id);
  await DB.remove('skills:' + id);
  for (const g of (state.gaps || []).filter((x) => x.target_id === id)) await DB.remove('gap:' + g.id);
  loadTargets(); loadGaps(); loadSkills();
  save(); renderTargets(); renderJobs(); renderHome(); renderDbStatus(); renderPlatform(); renderPractice();
}

async function runGap(targetId) {
  const t = (state.targets || []).find((x) => x.id === targetId);
  if (!t) return;
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  if (state.resumeText.trim().length < 60) { toast('Add your resume first, at the top of this page.', 'err'); return; }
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
    <div class="row">${trButton('gap:' + g.id)}</div>${trBox('gap:' + g.id)}
    <p class="muted small">Analysed ${fmtDate(g.created_at)}</p>
  </div>`;
}

function renderTargets() {
  const list = $('#targets-list');
  if (!list) return;
  const ts = state.targets || [];
  if (!ts.length) {
    list.innerHTML = '<div class="card"><p class="muted">Nobody on the list yet. Add the company you keep checking the careers page of, and we will hold your resume up against the job.</p></div>';
    return;
  }
  list.innerHTML = ts.map((t) => {
    const rep = (state.gaps || []).find((g) => g.target_id === t.id);
    return `<div class="card target">
      <div class="jobtop"><span class="pill tgt">Target</span><span class="muted small">${t.created_at ? fmtDate(t.created_at) : ''}</span></div>
      <h3>${esc(t.role)}</h3>
      <p class="muted">${esc(t.company || 'Any company')}${t.location ? ' · ' + esc(t.location) : ''}${t.level ? ' · ' + esc(t.level) : ''}</p>
      <p class="muted small">Package: ${esc(pkgText(t) + hikeText(t))}</p>
      <div class="row">
        <button class="btn primary" data-act="gap" data-id="${t.id}">${rep ? 'Re-run gap analysis' : 'Gap analysis'}</button>
        <button class="btn ghost" data-act="del-target" data-id="${t.id}">Delete</button>
      </div>
      <h4>Interview plans</h4>
      <div class="row">${(String(t.company || '').split(/[,;\n]+/).map((c) => c.trim()).filter(Boolean).concat(t.company ? [] : [''])).map((c) => {
        const j = journeys().find((x) => x.targetId === t.id && x.company === c);
        return j ? `<button class="btn ghost" data-act="open-journey" data-id="${esc(j.id)}">Open ${esc(c || t.role)} plan</button>`
          : `<button class="btn" data-act="build-journey" data-id="${t.id}" data-company="${esc(c)}">Build ${esc(c || t.role)} plan</button>`;
      }).join('')}</div>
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
    <p class="muted small">Your level in each skill for ${esc(t.role)}. A question a day moves these.</p>
    <ul class="ranklist">${items.map((it) => `<li>
      <span class="rname" title="${esc(it.skill)}">${esc(it.skill)}</span>
      <span class="bar"><i style="width:${Math.max(0, Math.min(100, it.score))}%"></i></span>
      <b>${it.score}</b>
      <button class="btn ghost tiny" data-act="quiz" data-target="${t.id}" data-skill="${esc(it.skill)}">Practise</button>
    </li>`).join('')}</ul>
  </div>`;
}

function quizQuestionPrompt(t, skill, prev) {
  const sys = 'You interview people for every profession. Reply with valid JSON only — no prose, no markdown fences.';
  const lines = [
    'TARGET ROLE: ' + t.role,
    'COMPANY: ' + (t.company || 'any'),
    'SKILL TO TEST: ' + skill,
    '',
    'Write ONE short practice question that checks whether the candidate really understands ' + skill + ' for this role.',
    '- one question only, at most 30 words, asking one thing',
    '- practical, not trivia; build it around ' + pickRandom(ANGLES),
  ];
  if (state.langs.learning !== 'en-IN') lines.push('- write the question and hint in ' + writeIn(state.langs.learning));
  if (prev && prev.length) lines.push('- do NOT repeat these earlier questions; ask about a different angle: ' + prev.map((x) => '"' + String(x).slice(0, 90) + '"').join(' | '));
  lines.push('Return JSON: {"question":"...","hint":"one short hint"}');
  return [{ role: 'system', content: sys }, { role: 'user', content: lines.join('\n') }];
}

function quizGradePrompt(q, answer) {
  const sys = 'You are a strict but fair coach for every profession. Reply with valid JSON only — no prose, no markdown fences.';
  const user = [
    'SKILL: ' + q.skill,
    'QUESTION: ' + q.question,
    "CANDIDATE'S ANSWER:",
    answer,
    '',
    'Grade the answer. Check the answer word by word before calling anything missing — if the answer already says it, it is NOT missing.',
    'The "missing" field must be short, must not start with the word "missing", and must be an empty string when the answer is correct.',
    'Write the explanation and "missing" in ' + writeIn(state.langs.learning) + '.',
    '"subskill" is the narrow topic tested, in English, 1-4 words.',
    'Return JSON: {"subskill":"...","verdict":"correct|partial|wrong","explanation":"2-3 sentences on the right idea","missing":"what was missing (empty string if nothing)"}',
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
    'Write everything in ' + writeIn(state.langs.learning) + '.',
    'Explain the concept they need to understand, simply. Stay factually correct — if you are not sure about a product-specific detail, keep the explanation general.',
    'Return JSON: {"topic":"2-4 words","oneLiner":"one sentence","points":[{"title":"2-5 words","detail":"one short sentence"} ... 3-4 points],"example":"a concrete mini example","tryThis":"one sentence: what to do next time"}',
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

/* A skill check for a target (targetId) or for an interview plan (journeyId). */
async function startQuiz(targetId, skill, journeyId) {
  if (!state.apiKey) { toast('Add your Sarvam API key in Settings first.', 'err'); return; }
  targetId = targetId || null; journeyId = journeyId || null;
  // neither: one of the person's own skills, from the Skills page
  const t = journeyId ? journeyById(journeyId) : targetId ? (state.targets || []).find((x) => x.id === targetId) : { role: wantedRole() || 'the job this skill belongs to', company: '' };
  if (!t) return;
  const doc = skillDocs[targetId];
  const prev = !targetId ? docs('evidence:').filter((e) => e.source === 'quiz' && e.question && Progress.key(e.skill) === Progress.key(skill)).sort((a, b) => a.at - b.at).slice(-6).map((e) => e.question) : (doc && doc.items && doc.items[String(skill).toLowerCase().trim()] && doc.items[String(skill).toLowerCase().trim()].asked) || [];
  ui.quiz = { targetId, journeyId, skill, phase: 'loading' };
  renderQuiz();
  const area = quizArea();
  if (area) area.scrollIntoView({ block: 'start' });
  setBusy('Writing a practice question…');
  try {
    const raw = await sarvamChat(quizQuestionPrompt(t, skill, prev), { maxTokens: 400, temperature: 0.8 });
    const p = parseJsonReply(raw);
    ui.quiz = { targetId, journeyId, skill, phase: 'answer', question: String(p.question || ''), hint: String(p.hint || '') };
    renderQuiz();
    const qa = quizArea();
    if (qa) qa.scrollIntoView({ block: 'start' });
    if (ui.quiz.question && targetId) await rememberQuizQuestion(targetId, skill, ui.quiz.question);
  } catch (e) {
    ui.quiz = { targetId, journeyId, skill, phase: 'error', error: e.message || String(e) };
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
    let oldScore, newScore;
    const got = { correct: 90, partial: 55, wrong: 20 }[verdict];
    if (!q.targetId) {
      const level = () => (q.journeyId ? readyFor(journeyById(q.journeyId)).levels : ownSkills()).find((l) => Career.sameSkill(l.name, q.skill));
      oldScore = (level() || {}).level;
      await addEvidence({ at: Date.now(), journeyId: q.journeyId, skill: q.skill, subskill: String(p.subskill || '').slice(0, 60), score: got, source: 'quiz', question: q.question.slice(0, 200) });
      newScore = (level() || {}).level;
      renderPlatform();
    } else {
      oldScore = skillScore(q.targetId, q.skill);
      newScore = await bumpSkill(q.targetId, q.skill, delta, verdict);
      await addEvidence({ at: Date.now(), journeyId: null, skill: q.skill, subskill: '', score: got, source: 'quiz', question: q.question.slice(0, 200) });
      renderSkills();
    }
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
  setBusy('Writing the explanation…');
  try {
    const raw = await sarvamChat(skillExplainPrompt(q), { maxTokens: 1200, temperature: 0.4 });
    const p = parseJsonReply(raw);
    const points = (Array.isArray(p.points) ? p.points : [])
      .map((x) => ({ title: String((x && x.title) || ''), detail: String((x && x.detail) || '') }))
      .filter((x) => x.title || x.detail)
      .slice(0, 4);
    if (!points.length) throw new Error('The model did not return explanation points. Try again.');
    q.explainer = { topic: String(p.topic || q.skill), oneLiner: String(p.oneLiner || ''), points, example: String(p.example || ''), tryThis: String(p.tryThis || '') };
  } catch (e) {
    toast(e.message || String(e), 'err');
  } finally {
    setBusy('');
    renderQuiz();
  }
}

function quizArea() { return $(ui.quiz && !ui.quiz.targetId ? '#skill-quiz' : '#quiz-area'); }
function renderQuiz() {
  const q = ui.quiz;
  ['#skill-quiz', '#quiz-area'].forEach((id) => { const e = $(id); if (e && (!q || e !== quizArea())) e.innerHTML = ''; });
  const el = quizArea();
  if (!el || !q) return;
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
      <p class="small"><strong>Skill score:</strong> ${q.oldScore == null ? 'first result' : q.oldScore} → ${q.newScore}</p>
      <div class="row">
        <button class="btn ghost" data-act="quiz-explain">Explain it</button>
        <button class="btn primary" data-act="quiz-next" data-target="${q.targetId || ''}" data-journey="${esc(q.journeyId || '')}" data-skill="${esc(q.skill)}">Next question</button>
        <button class="btn ghost" data-act="quiz-close">Close</button>
      </div>
    </div>${q.explainer ? explainerHtml(q.explainer) : ''}`;
  }
}

/* ---------------- events ---------------- */
function onClick(e) {
  const tabBtn = e.target.closest('.tab');
  if (tabBtn) { showTab(tabBtn.dataset.tab); return; }
  const actEl = e.target.closest('[data-act]');
  if (!actEl) return;
  const act = actEl.dataset.act;
  if (onPlatformAct(act, actEl.dataset)) return;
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
    case 'quiz-next': startQuiz(Number(actEl.dataset.target), actEl.dataset.skill, actEl.dataset.journey || undefined); break;
    case 'quiz-close': ui.quiz = null; renderQuiz(); break;
    case 'job-filter': ui.jobFilter = actEl.dataset.filter || 'all'; renderJobs(); break;
    case 'db-export': DB.exportFile().catch((e) => toast(e.message || String(e), 'err')); break;
    case 'auth-switch': setAuthMode(authMode === 'signup' ? 'login' : 'signup'); break;
    case 'fill-demo': fillDemo(); break;
    case 'edit-about': ui.editAbout = true; renderAbout(); $('#u-name').focus(); break;
    case 'acct-signout': accountSignOut(); break;
    case 'acct-upload': accountUpload(); break;
    case 'acct-download': accountDownload(); break;
    case 'practice-job': {
      const j = jobById(actEl.dataset.id);
      if (!j) break;
      state.practiceDraft = Object.assign({}, state.practiceDraft, { role: j.title, company: j.company, jd: j.desc || '' });
      state.practice = null;
      save(); renderPractice(); showTab('practice');
      break;
    }
    case 'target-job': {
      const j = jobById(actEl.dataset.id);
      if (!j) break;
      $('#t-role').value = j.title; $('#t-companies').value = String(j.company || '').replace(/[,;]/g, ' '); $('#t-jd').value = j.desc || '';
      showTab('targets');
      toast('Check the details, then save the target.');
      break;
    }
    case 'start-practice': startPractice(); break;
    case 'speak-q': speakQuestion(); break;
    case 'mic': toggleRecording(); break;
    case 'submit-answer': submitAnswer(); break;
    case 'explain': explainTopic(); break;
    case 'next-q': nextQuestion(); break;
    case 'new-session': state.practice = null; save(); renderPractice(); break;
    case 'save-key': saveKey(); break;
    case 'test-key': testKey(); break;
    case 'remove-key': removeKey(); break;
    case 'reset-data': resetData(); break;
    default: break;
  }
}

function onInput(e) {
  const t = e.target;
  if (t.id === 'resume-text') { state.resumeText = t.value; save(); clearTimeout(ui.guardTimer); ui.guardTimer = setTimeout(() => { renderGuard(); renderAts(); renderVersions(); }, 400); }
  else if (t.id === 'task-answer') { if (state.task) { state.task.answer = t.value; save(); } }
  else if (t.id === 't-now') { state.user.currentPackage = t.value; save(); renderTargets(); }
  else if (t.id === 'p-role') { state.practiceDraft.role = t.value; save(); }
  else if (t.id === 'p-company') { state.practiceDraft.company = t.value; save(); }
  else if (t.id === 'p-jd') { state.practiceDraft.jd = t.value; save(); }
  else if (t.id === 'p-answer') { if (state.practice) { state.practice.draft = t.value; save(); } }
  else if (t.id === 'api-key') { /* saved by the button */ }
}

function onChange(e) {
  const t = e.target;
  if (onPlatformChange(t) || onGrowthChange(t)) return;
  if (t.id === 'sel-lang') { state.language = t.value; state.langs = langsFrom(t.value, state.langs); save(); renderPlatformSettings(); renderStudio(); }
  else if (t.id === 'sel-voice') { state.voice = t.value; save(); }
  else if (t.id === 'chk-autospeak') { state.autospeak = t.checked; save(); }
  else if (t.id === 'p-round') { state.practiceDraft.round = t.value; save(); }
  else if (t.name === 'p-minutes') { state.practiceDraft.minutes = Number(t.value) || 15; save(); }
  else if (t.id === 't-level') { t.dataset.touched = '1'; }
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
  document.addEventListener('submit', (e) => { if (e.target.id === 'auth-form') submitAuth(e); else if (e.target.id === 'about-form') saveAbout(e); });
  ['mouseover', 'focusin'].forEach((ev) => document.addEventListener(ev, chartTip));

  registerSW();   // before any await — the page's load event may already have fired

  const acct = getAccount();
  if (!acct) { openGate(); return; }
  space = accountSpace(acct.email);
  document.body.classList.remove('gated');
  confirmSession();

  const hash = location.hash.replace('#', '');
  showTab(hash);
  window.addEventListener('hashchange', () => {
    const h = location.hash.replace('#', '');
    if (h === 'resume' || TABS.includes(h)) showTab(h);
  });

  try {
    await DB.init(space);
    dbReady = true;
  } catch (e) {
    dbFailed = true;
    toast('Document database could not start (' + (e.message || e) + '). Using temporary storage.', 'err');
  }

  state = readState();

  if (dbReady) {
    try {
      const old = localStorage.getItem(STORE_KEY + space);
      if (old && !DB.kvGet('state', null)) {
        state = Object.assign(state, JSON.parse(old), { apiKey: state.apiKey });
        save();
        localStorage.removeItem(STORE_KEY + space);
      }
    } catch (e) { /* ignore */ }
  }

  if (state.practice && state.practice.phase !== 'done') { if (state.practice.minutes) state.practice.askedAt = Date.now(); else state.practice = null; }   // an unfinished interview from an older version cannot continue
  loadTargets();
  loadGaps();
  loadSkills();
  render();
  prefillTarget();

}

function registerSW() {
  // Website mode: no service worker / no installable app for now.
  // (manifest.webmanifest and sw.js are kept in the folder for when we turn this into a PWA.)
  return;
}

init();
