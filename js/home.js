'use strict';

/* ============================================================
   The front door and the person: sign-in gate, "About you", and what the guard removed.

   The gate hides the app until someone signs in. The browser part is for order, not secrecy:
   the page's code is public. What needs protecting (saved data, server functions) is checked
   again on the server with the session token.
   ============================================================ */
const ACCOUNT_KEY = 'interviewprep.account';
const OWNER_KEY = 'interviewprep.owner';
/* The shared test account. Everyone may know this password. Its Sarvam key stays on the server (server/demo.js). */
const DEMO = { email: 'demo@example.com', password: 'demo-1234' };
const isDemo = () => !!(getAccount() || {}).demo;

function getAccount() {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null') || null; } catch (e) { return null; }
}
function setAccount(a) {
  try { if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a)); else localStorage.removeItem(ACCOUNT_KEY); } catch (e) { /* ignore */ }
}

/* Each account has its own data in this browser. Data from before sign-in existed goes to the
   first account that signs in here, so nobody loses it. '' means the original storage names. */
function accountSpace(email) {
  if (email === DEMO.email) return ':' + email;           // the test account never takes over older data
  const owner = localStorage.getItem(OWNER_KEY);
  if (!owner) localStorage.setItem(OWNER_KEY, email);
  return !owner || owner === email ? '' : ':' + email;
}

async function accountApi(action, opts = {}) {
  const acct = getAccount();
  const headers = { 'Content-Type': 'application/json' };
  if (acct && acct.token) headers.Authorization = 'Bearer ' + acct.token;
  const lost = 'Could not reach the account server. Check your connection and try again.';
  let res;
  try {
    res = await fetch('/api/account?action=' + encodeURIComponent(action), {
      method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) { throw new Error(lost); }
  const data = await res.json().catch(() => null);
  // a plain file preview (VS Code Live Preview and similar) shows the page but has no api/ functions
  if (!data && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('This preview shows the page only, so nobody can sign in. Run "npm run dev" and open http://localhost:8080.');
  if (!res.ok || !data) { const err = new Error((data && data.error) || lost); err.status = res.status; throw err; }
  return data;
}

let authMode = 'signup';
function setAuthMode(mode) {
  authMode = mode;
  const up = mode === 'signup';
  $('#auth-title').textContent = up ? 'Create your account' : localStorage.getItem(OWNER_KEY) ? 'Welcome back' : 'Sign in';
  $('#auth-submit').textContent = up ? 'Create account' : 'Sign in';
  $('#auth-hint').hidden = !up;
  $('#auth-password').autocomplete = up ? 'new-password' : 'current-password';
  $('#auth-demo').hidden = up;
  if (up && $('#auth-email').value === DEMO.email) { $('#auth-email').value = ''; $('#auth-password').value = ''; }
  $('#auth-switch').textContent = up ? 'I already have an account' : 'Create a new account';
  setErr('auth-err', '');
}

function fillDemo() { $('#auth-email').value = DEMO.email; $('#auth-password').value = DEMO.password; setErr('auth-err', ''); }

async function submitAuth(e) {
  e.preventDefault();
  const email = $('#auth-email').value.trim().toLowerCase();
  const password = $('#auth-password').value;
  const up = authMode === 'signup';
  if (!/^\S+@\S+\.\S+$/.test(email)) { setErr('auth-err', 'Enter a valid email address.'); return; }
  if (up && password.length < 8) { setErr('auth-err', 'Use a password with at least 8 characters.'); return; }
  setErr('auth-err', '');
  $('#auth-submit').disabled = true;
  setBusy(up ? 'Creating your account…' : 'Signing in…');
  try {
    const r = await accountApi(up ? 'signup' : 'login', { body: { email, password } });
    setAccount({ token: r.token, email: r.email, demo: !!r.demo });
    location.reload();          // starts the app on this account's own data
  } catch (err) {
    setErr('auth-err', err.message || String(err));
    $('#auth-submit').disabled = false;
  } finally { setBusy(''); }
}

function openGate(message) {
  document.body.classList.add('gated');
  $$('.panel').forEach((p) => { p.hidden = true; });
  $('#gate').hidden = false;
  setAuthMode('login');
  if (!localStorage.getItem(OWNER_KEY)) fillDemo();
  if (message) setErr('auth-err', message);
}

/* A saved sign-in opens the app at once. The server confirms it a moment later. */
async function confirmSession() {
  try { await loadAccountKey(); }
  catch (e) {
    if (e.status !== 401) return;             // offline or a server problem: keep working on local data
    await flushAll();
    setAccount(null);
    openGate('Your sign-in has expired. Sign in again: your data is still in this browser.');
  }
}

/* The Sarvam key saved on the account wins, so a key changed in one browser reaches the others. */
async function loadAccountKey() {
  const before = state.apiKey;
  const { apiKey } = await accountApi('key');
  if (!apiKey || apiKey === before || state.apiKey !== before) return;
  state.apiKey = apiKey;
  save();
  render();
}

/* Saves the key on the account; '' removes it. Returns false when only this browser has the change. */
async function storeAccountKey(apiKey) {
  if (isDemo()) return true;
  try { await accountApi('key', { body: { apiKey } }); return true; }
  catch (e) {
    setErr('key-err', (apiKey ? 'The key works in this browser but was not saved to your account. ' : 'The key is still saved on your account. ') + (e.message || e));
    return false;
  }
}

async function flushAll() {
  clearTimeout(saveTimer);
  for (let i = 0; i < 40 && (saveDirty || saveInFlight); i++) { await flushSave(); await new Promise((r) => setTimeout(r, 25)); }
}

async function accountSignOut() {
  stopSpeaking();
  await flushAll();
  try { await accountApi('logout', { method: 'POST' }); } catch (e) { /* the token expires on its own */ }
  setAccount(null);
  location.hash = '';
  location.reload();
}

async function accountUpload() {
  setBusy('Uploading your data…');
  try {
    const docs = DB.exportDocs().map((d) => {
      if (d._id === 'state' && d.data) {
        d.data.resumeText = scrubPii(d.data.resumeText || '');   // the name and contact details stay in this browser
        d.data.resumeName = '';
        d.data.guardLog = [];
        if (d.data.user) { d.data.user.name = ''; d.data.user.currentPackage = ''; }
      }
      if (d._id.startsWith('resume:')) d.text = scrubPii(d.text || '');
      return d;
    });
    const r = await accountApi('save', { body: { docs } });
    setErr('account-err', '');
    toast('Uploaded ' + r.saved + ' document' + (r.saved === 1 ? '' : 's') + ' to your account.');
  } catch (e) { setErr('account-err', e.message || String(e)); } finally { setBusy(''); }
}

async function accountDownload() {
  if (!window.confirm('Replace matching data in this browser with the copy saved on your account?')) return;
  setBusy('Downloading your data…');
  try {
    const r = await accountApi('load');
    if (!r.docs || !r.docs.length) { setErr('account-err', 'Nothing is saved on your account yet. Upload your data first.'); return; }
    await flushAll();
    const mine = state.user;
    const docs = r.docs.map((d) => (d._id === 'state' && d.data && d.data.user ? Object.assign({}, d, { data: Object.assign({}, d.data, { user: Object.assign({}, d.data.user, { name: d.data.user.name || mine.name, currentPackage: d.data.user.currentPackage || mine.currentPackage }) }) }) : d));
    await DB.importDocs(docs);
    setErr('account-err', '');
    toast('Restored ' + docs.length + ' documents. Reloading…');
    setTimeout(() => location.reload(), 700);
  } catch (e) { setErr('account-err', e.message || String(e)); } finally { setBusy(''); }
}

function renderAccount() {
  const acct = getAccount();
  if (acct && acct.demo) {
    $('#account-body').innerHTML = `<p class="small">Signed in with the <strong>shared test account</strong>. What you do stays in this browser. Create your own account to save a copy.</p>
      <div class="row"><button class="btn ghost" data-act="acct-signout">Sign out</button></div>`;
    return;
  }
  $('#account-body').innerHTML = acct ? `
    <p class="small">Signed in as <strong>${esc(acct.email)}</strong></p>
    <div class="row">
      <button class="btn primary" data-act="acct-upload">Upload my data</button>
      <button class="btn ghost" data-act="acct-download">Download my data</button>
      <button class="btn ghost" data-act="acct-signout">Sign out</button>
    </div>
    <p class="err" id="account-err" aria-live="polite" hidden></p>` : '';
}

/* ---------------- about you ---------------- */
function daysTo(date) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '')) return null;
  const now = new Date();
  return Math.round((new Date(date + 'T00:00') - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

function renderAbout() {
  const u = state.user;
  const first = u.name.trim().split(/\s+/)[0];
  const d = daysTo(u.date);
  $('#home-hello').innerHTML = first ? `Hello, <em class="o">${esc(first)}</em>` : 'Hello';
  $('#home-sub').textContent = d > 1 ? d + ' days to your interview. One answer a day beats ten the night before.'
    : d === 1 ? 'Your interview is tomorrow. Do one short warm-up, then rest.'
      : d === 0 ? 'Interview day. One warm-up answer aloud, then go.'
        : u.role ? 'Practising for ' + u.role + '.' : 'Tell us who is preparing, and for what.';
  const el = $('#home-about');
  el.classList.toggle('slim', !!u.savedAt && !ui.editAbout);
  if (u.savedAt && !ui.editAbout) {
    const facts = [u.role, u.level, u.city, u.mode !== 'Any' && u.mode, u.industry, u.date && 'Interview on ' + fmtDate(new Date(u.date + 'T00:00').getTime())].filter(Boolean);
    el.innerHTML = `<div class="cardhead"><h3>About you</h3><button class="btn ghost" data-act="edit-about">Edit</button></div>
      <p>${facts.length ? facts.map(esc).join(' · ') : '<span class="muted">Nothing filled in yet.</span>'}</p>`;
    return;
  }
  el.innerHTML = `<h3>About you</h3>
    <p class="muted small">This fills in your targets, interviews and job search. Your name stays in this browser, and it tells the guard which name to remove from everything sent to Sarvam.</p>
    <form id="about-form"><div class="grid2">
      <div><label for="u-name">Your name</label><input id="u-name" autocomplete="name" maxlength="80" value="${esc(u.name)}"></div>
      <div><label for="u-role">Job you want</label><input id="u-role" maxlength="80" placeholder="Any job title" value="${esc(u.role)}"></div>
      <div><label for="u-level">Experience</label><select id="u-level">${Array.from($('#t-level').options).map((o) => `<option${o.value === u.level ? ' selected' : ''}>${esc(o.value)}</option>`).join('')}</select></div>
      <div><label for="u-city">City</label><input id="u-city" maxlength="60" placeholder="e.g. Pune or Remote" value="${esc(u.city)}"></div>
      <div><label for="u-mode">Work mode</label><select id="u-mode">${Career.MODES.map((m) => `<option${m === u.mode ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
      <div><label for="u-industry">Industry (optional)</label><input id="u-industry" maxlength="60" placeholder="e.g. Healthcare" value="${esc(u.industry)}"></div>
      <div><label for="u-date">Interview date (if you have one)</label><input id="u-date" type="date" value="${esc(u.date)}"></div>
      <div><label for="u-lang">Language to practise in</label><select id="u-lang">${langOptions(Sarvam.LANG_SUPPORT.chat, state.language)}</select></div>
    </div><label for="u-aspiration">Where do you want to be in a few years? (optional)</label><input id="u-aspiration" maxlength="160" placeholder="e.g. Lead a small team" value="${esc(u.aspiration)}">
    <div class="row"><button class="btn primary" type="submit">Save</button></div></form>`;
}

function saveAbout(e) {
  e.preventDefault();
  const v = (k) => $('#u-' + k).value.trim();
  const old = state.user;
  state.user = { ...old, name: v('name'), role: v('role'), level: v('level'), city: v('city'), date: v('date'), mode: v('mode'), industry: v('industry'), aspiration: v('aspiration'), savedAt: Date.now() };
  if (v('lang') !== state.language) { state.language = v('lang'); state.langs = langsFrom(state.language, state.langs); }
  if (!state.practiceDraft.role || state.practiceDraft.role === old.role) state.practiceDraft.role = state.user.role;
  ui.editAbout = false;
  rescoreJobs(); save(); render(); prefillTarget();
  toast('Saved.');
}

/* What the resume text itself says, read in this browser: the city in its first lines, and any pay it states. */
const CITIES = 'Ahmedabad|Bengaluru|Bangalore|Bhopal|Bhubaneswar|Chandigarh|Chennai|Coimbatore|Delhi|Faridabad|Ghaziabad|Goa|Gurugram|Gurgaon|Guwahati|Hyderabad|Indore|Jaipur|Kanpur|Kochi|Kolkata|Lucknow|Madurai|Mumbai|Mysuru|Nagpur|Nashik|New Delhi|Noida|Patna|Pune|Raipur|Ranchi|Surat|Thane|Thiruvananthapuram|Vadodara|Varanasi|Vijayawada|Visakhapatnam';
function resumeFacts(text) {
  const city = text.split('\n').filter((l) => l.trim()).slice(0, 8).join('\n').match(new RegExp('\\b(' + CITIES + ')\\b', 'i'));
  const pay = (word) => { const m = text.match(new RegExp('\\b' + word + '\\s*(?:ctc|salary|package)[^\\d\\n]{0,15}(\\d{1,3}(?:\\.\\d+)?)\\s*(?:lpa|lakhs?|lacs?)\\b', 'i')); return m ? m[1] : ''; };
  return { city: city ? city[1] : '', now: pay('current'), expected: pay('expected') };
}
function readResumeFacts(text) {
  const f = resumeFacts(text);
  if (f.now && !state.user.currentPackage) { state.user.currentPackage = f.now; save(); }
  prefillTarget();
}

/* Fills the target form from "About you" and the resume. It never replaces something the person typed. */
function prefillTarget() {
  const u = state.user, p = state.profile, f = resumeFacts(state.resumeText), filled = [];
  const put = (id, mine, fromResume, label) => {
    const el = $(id), v = mine || fromResume;
    if (!v || (el.value && el.value !== el.dataset.auto)) return;
    el.value = el.dataset.auto = v;
    if (!mine) filled.push(label);
  };
  put('#t-role', u.role, p && p.roles[0], 'role');
  put('#t-loc', u.city, f.city, 'city');
  put('#t-pmin', '', f.expected, 'expected package');
  $('#t-now').value = u.currentPackage;
  if (f.now && f.now === u.currentPackage) filled.push('current package');
  if (!$('#t-level').dataset.touched) {
    const y = p ? p.yearsExperience : 0;
    if (y) { $('#t-level').value = y <= 1 ? 'Fresher (0-1 yrs)' : y < 3 ? '1-3 yrs' : y < 5 ? '3-5 yrs' : '5+ yrs'; filled.push('experience'); }
    else if (u.level) $('#t-level').value = u.level;
  }
  $('#t-filled').hidden = !filled.length;
  $('#t-filled').textContent = 'Filled from your resume: ' + filled.join(', ') + '. Check it, then add a company and your package.';
}

/* ---------------- what the guard removed ---------------- */
function guardNames() { return state.user.name ? [state.user.name] : []; }
function noteRemoved(hits, where) {
  if (!hits.length) return;
  Guard.record(state.guardLog, hits, where);
  save();
  renderGuard();
}
function scrubPii(text) {
  return Guard.scrubResume(text, { names: guardNames() }).text;
}
const GUARD_WHERE = { chat: 'Sarvam 105B', prism: 'Prism', saaras: 'Saaras', bulbul: 'Bulbul', translate: 'Translate', dictate: 'Dictate', docai: 'Document AI', resume: 'Resume' };

function renderGuard() {
  const el = $('#guard-card');
  if (!el) return;
  const text = state.resumeText.trim();
  const r = text ? Guard.scrubResume(text, { names: guardNames() }) : null;
  const uniq = r ? Array.from(new Map(r.hits.map((h) => [h.kind + h.sample, h])).values()) : [];
  const open = $('#guard-sent') && $('#guard-sent').open;
  el.innerHTML = `<h2>What we cut before sending</h2>
    <p class="muted">Before any text goes to Sarvam, a guard in this page cuts out your name, email, phone, address, links and ID numbers. It checks resumes, typed answers and transcripts.</p>
    ${r ? (uniq.length ? `<h4>Cut from your resume</h4><div class="chips">${uniq.map((h) => `<span class="chip cut"><b>${esc(h.kind)}</b> ${esc(h.sample)}</span>`).join('')}</div>`
      : '<p>Nothing personal was found in this resume. Read the text below to make sure.</p>') + `
    <details id="guard-sent"${open ? ' open' : ''}><summary>Read exactly what Sarvam receives</summary><pre class="sent">${esc(r.text.slice(0, 8000))}</pre></details>` : ''}
    ${state.guardLog.length ? `<details><summary>Removed so far (${state.guardLog.reduce((a, x) => a + x.count, 0)})</summary><div class="tablewrap"><table>
      <thead><tr><th>What</th><th>Masked</th><th>Times</th><th>Last removed before</th></tr></thead>
      <tbody>${state.guardLog.map((x) => `<tr><th>${esc(x.kind)}</th><td>${esc(x.sample)}</td><td>${x.count}</td><td>${esc(GUARD_WHERE[x.where] || x.where)}, ${fmtDate(x.at)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    <p class="small muted">Two things it cannot filter: your voice recordings and files you send to Document AI. Do not say your phone number or address in an answer. The guard follows patterns, so an unusual format can slip through.</p>`;
}
