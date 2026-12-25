# Interview Prep — website

Resume → live job openings → targets & gap analysis → voice mock interview, powered by the Sarvam API.

A plain static website (no build step, no framework). Everything runs in the browser; data lives in a local
document database. (An app/PWA layer — manifest + service worker — is kept in the folder but switched off.)

## What it does (6 tabs)

1. **Home** — a checklist (API key → resume → analyse → jobs → targets → mock interview), stats and recent practice.
2. **Resume** — paste text or upload PDF / DOCX / TXT. "Analyse resume" asks Sarvam `sarvam-105b` for target roles,
   skills, strengths, gaps and search keywords.
3. **Jobs** — pulls three free, keyless job feeds (Arbeitnow, Remotive, Jobicy) and ranks them against your resume;
   target companies are pinned on top with a "Target" badge, filter chips (All / ★ Targets / each company), and
   official search links (LinkedIn Jobs, Naukri, Indeed India, Google Jobs).
4. **Targets** — role, target companies, package range (₹ LPA), location, experience level. **Gap analysis** compares
   the resume with that target: 0–100 strength score with the criteria it was scored on, per-skill status
   (strong / partial / missing, with resume evidence and how to close it), next steps and market trends.
5. **Practice** — Sarvam writes interview questions from the resume + job, speaks them (`bulbul:v3`), records and
   transcribes your spoken answer (`saaras:v4`), then scores the answer /10 with what worked, what to improve, a
   model answer and a follow-up. Weak answers (< 7/10) offer **"Explain this topic — animated"**: a short explainer
   (topic, 3–4 points, example, what to do next) played as a motion graphic. Sessions are saved.
6. **Settings** — Sarvam API key, interview language (11 Indian languages + English), interviewer voice, auto-read,
   Account & sync (sign in, upload/download your data), Database (export/import JSON), delete all data.

## Files

```
index.html              the site (6 tabs)
prep.html               redirect to index.html (old links)
styles.css              styles (mobile-first, desktop layout ≥ 820px)
app.js                  all logic: Sarvam calls, resume parsing, job feeds, targets, gap analysis, practice, account
db.js                   document database (PouchDB) — documents, export/import
icons/                  app icons (192, 512, maskable 512)
img/                    illustrations
sw.js, manifest.webmanifest   kept for a later PWA layer — NOT loaded (no service worker is registered)
netlify/functions/account.js  (source in the deploy bundle) sign-in + sync function → Netlify Blobs
```

## Account & sync

Settings → **Account & sync**: create an account with email + password, then **Upload my data** / **Download my data**
(the documents are stored per account in Netlify Blobs via the `account` function at `/.netlify/functions/account`).
Passwords are stored only as PBKDF2-SHA256 hashes; the Sarvam API key is never uploaded. Sync is manual (push/pull).

## Run it locally

```bash
cd interview-prep
python3 -m http.server 8080
# open http://localhost:8080
```

(A local server is needed for the microphone. The account function does not exist locally — sign-in only works on the
deployed site.)

## Deploy

Any static host over HTTPS. This site is deployed on Netlify:
https://interview-prep-bx37.netlify.app — the `account` function is uploaded with the deploy.

## Your Sarvam API key

- Create one at dashboard.sarvam.ai → API keys.
- Paste it into Settings → **Test key**. It is stored only in this browser (localStorage) and sent only to `api.sarvam.ai`.
- Calls: `POST /v2/chat/completions` (model `sarvam-105b`, `reasoning_effort: "none"`), `POST /text-to-speech`
  (`bulbul:v3`), `POST /speech-to-text` (`saaras:v4`), header `api-subscription-key`.

## Limits

- Speech-to-text takes one recording of up to 30 s; the app stops the mic at 28 s — record again to append.
- The job feeds are global/remote boards; India-specific openings come via the LinkedIn / Naukri / Indeed / Google Jobs links.
- Feed terms: link back / credit the source (shown on every card); do not republish the listings.
- The gap analysis / ATS-style scores are estimates, not a real ATS.

## Build

`v3.9 · 2026-12-25` — shown in the footer. When editing, bump the `?v=` query strings in index.html and the `BUILD`
constant in app.js.
