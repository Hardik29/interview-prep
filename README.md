# Interview Prep

A browser based interview preparation app. It helps you review your resume, find relevant jobs, plan target roles, and practise interviews.

## Run locally

You need Python 3. From this folder, start a local web server:

```bash
python -m http.server 8080
```

Then open <http://localhost:8080>. The local server is needed for microphone access. The account and sync feature needs a Netlify deployment.

## Set up the app

1. Get an API key from [Sarvam](https://dashboard.sarvam.ai/).
2. Open **Settings** in the app and enter the key.
3. Add or upload your resume, then explore jobs, set a target role, or start a practice session.

The key is saved in this browser and sent to Sarvam for API requests. It is not included in account data uploads.

## Features

- **Resume analysis:** paste text or upload a PDF, DOCX, or TXT file to identify roles, skills, strengths, and gaps.
- **Job search:** view and rank listings from Arbeitnow, Remotive, and Jobicy, with links to other job boards.
- **Targets and gap analysis:** compare your resume with a role and see skill gaps and suggested next steps.
- **Interview practice:** generate questions, answer by voice, and get feedback with a sample answer and follow-up question.
- **Animated explainers:** review a short visual explanation after a low-scoring practice answer.
- **Settings and data:** choose language and voice, export or import your data, and optionally use account sync.

## Account sync

The account feature is a Netlify Function backed by Netlify Blobs. Deploy the site to Netlify to enable sign-in and manual upload or download of account data. Passwords are stored as PBKDF2-SHA256 hashes. Sync does not upload your Sarvam API key.

## Project folders

- `index.html`, `styles.css`, `app.js`, `db.js` — the website and browser-side data handling.
- `netlify/functions/` — account and sync function.
- `docs/` — research, planning, and feature/design specifications.
- `tests/` — regression, end-to-end, and visual capture scripts.
- `icons/`, `img/` — app icons and illustrations.

There is no build step or framework. `prep.html` redirects older links to the main page. The manifest and service worker files are present for a future PWA layer and are not currently loaded.

## Deploy

The site can run on a static HTTPS host. Use Netlify to enable the account function. The existing deployment is <https://interview-prep-bx37.netlify.app>.

## Notes

- Speech recording is limited to about 28 seconds per take; record another take to continue an answer.
- Job listings come from external boards and may not be India specific. Use the links in the app for India-focused searches.
- Resume and gap scores are estimates, not official ATS results.
