# Interview Prep

Say it out loud before it counts. Interview Prep lets you rehearse the rounds a company is likely to run, for any profession, in English or an Indian language. Your readiness score comes only from answers you gave.

## What it does

- **Interview plans:** one plan for each company and role, with its own rounds, skills and readiness. Each round shows its source: a public company page, your job description, your notes, or an AI estimate.
- **Interviews:** single rounds, a full mock interview, a quick interview for any role, and a live voice interview. Difficulty follows your answers.
- **Roles:** 14 professional families with their own skills, rounds and scoring rubrics. Any other title uses a general template that Sarvam 105B adapts.
- **Skills and progress:** levels, trends, weak subskills, next steps, weekly plans and interview history.
- **Languages:** separate choices for questions, speech recognition, voice, translation, feedback and lessons. Modes: my language, English, bilingual, code-mixed and English improvement.
- **Learning studio:** lessons that you can listen to, translate or dub, and a story bank that turns a spoken memory into a STAR draft.
- **Resume and scans:** resume analysis, gap analysis, and Document AI for scans and certificates.
- **Jobs:** openings from Adzuna India, Arbeitnow, Remotive and Jobicy. Sarvam 105B reads the 15 closest against the resume and gives each a fit score, a reason and the main gap. Sarvam has no web browsing product, so the job sites do the searching.
- **Better answers in motion:** after any answer, the app marks each weak phrase and moves a stronger line into place, with optional narration. A 3D bridge shows the same repair: vague parts sag, missing parts are gaps.
- **Accounts:** the app opens after sign-in. Each account has its own data in the browser.

## Sarvam AI

See [docs/SARVAM_INTEGRATIONS.md](docs/SARVAM_INTEGRATIONS.md) for each product, its purpose, its limits and whether a real request has verified it. The app shows the same information under **Sarvam AI**.

To verify the products with your own key:

```bash
SARVAM_API_KEY=your-key npm run verify:live            # small requests, a few rupees
SARVAM_API_KEY=your-key npm run verify:live -- --dub   # also tests Content Studio dubbing
```

## Run locally

You need Node.js 20 or later. The app itself has no packages to install.

```bash
npm run dev      # http://localhost:8080, with local accounts and every server function
npm test         # unit tests
npm run build    # checks the scripts and copies the site to dist/
```

For the browser tests, see [tests/README.md](tests/README.md).

Open **Settings**, enter a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai/), then add a target company.

## Privacy

- Your Sarvam key is saved in this browser and on your account, encrypted with AES-256-GCM (`server/secret.js`). It is sent only to Sarvam and this site's own server. The site owner holds the encryption secret, so the owner could technically read it. **Remove key** in Settings deletes both copies.
- The secret is `KEY_SECRET` if you set it, otherwise the database token. After it changes, people enter their key again.
- `js/guard.js` removes names, emails, phone numbers, addresses, profile links and ID numbers from every text sent to Sarvam. The Resume & target page shows what was cut and the exact text that is sent. The log holds masked samples only.
- The guard follows patterns, so an unusual format can slip through. It cannot filter voice recordings, or files sent to Document AI. The app asks before it sends a file.
- Your data stays in the browser unless you upload it to an account.

## Tech stack

- **Frontend:** HTML, CSS and vanilla JavaScript without a framework. PouchDB with IndexedDB for documents.
- **Libraries:** PDF.js, Mammoth, anime.js, three.js (loaded only for the 3D bridge), the Sarvam Voice Agents SDK and the Bai Jamjuree font, loaded from jsDelivr.
- **Server:** Vercel Functions, and Upstash Redis for accounts. Passwords are hashed with PBKDF2-SHA256.

## Accounts

Sign-up needs an email and a password of at least 8 characters. Emails are not verified and there is no password reset. A sign-in lasts 30 days, and eight wrong passwords lock an account for 15 minutes.

The sign-in screen hides the app, but the page code is public, as on any website. The server checks the session for saved data, job search, Document AI and dubbing. The Sarvam key is saved to the account when you press **Save key**. Uploading other data is manual.

## Project folders

- `index.html`, `styles.css`, `app.js`, `db.js`: page, styles, app shell and storage.
- `js/sarvam.js`: the only client for Sarvam APIs. `js/integrations.js`: the integration registry.
- `js/roles.js`, `js/companies.js`, `js/progress.js`: role templates, public company facts and scoring.
- `js/interview.js`, `js/voice.js`, `js/platform.js`: interviews, live voice, and plans, skills, studio and history.
- `js/home.js`, `js/guard.js`, `js/motion.js`, `js/bridge.js`: sign-in and home, the personal-data guard, the motion walkthrough and its 3D bridge.
- `api/`: accounts, job search and the Sarvam function. `server/`: storage and request handling.
- `scripts/`: local server, build, live verification and documentation.
- `data/sarvam-verification.json`: the recorded results of real Sarvam requests.

## Deploy on Vercel

1. Import the GitHub repository in Vercel. `vercel.json` sets the build and the output folder.
2. Under **Storage**, add **Upstash for Redis** and connect it to the project. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Without it nobody can sign in.
3. Optional: for openings in India, get a free key at [developer.adzuna.com](https://developer.adzuna.com/) and set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`.
4. Redeploy, so that the functions see the new variables.

Do not add your Sarvam key to Vercel. Each user enters their own key in Settings.

## Limits

- Scores are AI judgements to guide practice. They are not employer scores.
- Company rounds change. Confirm yours with the recruiter.
- Job listings come from external boards and may not be specific to India.
