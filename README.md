# Interview Prep

Say it out loud before it counts. Interview Prep lets you rehearse the rounds a company is likely to run, for any profession, in English or an Indian language. Your readiness score comes only from answers you gave.

**Live app:** [interview-prep-one-lovat.vercel.app](https://interview-prep-one-lovat.vercel.app). To look around without an account, choose **Fill in the test account** on the sign-in form. Everyone shares that account, so do not use your real resume with it.

![Sign-in page: the form on the left, two raised hands on an orange panel on the right](docs/screenshots/sign-in.png)

| Dashboard | Interview |
|---|---|
| ![Dashboard with a readiness score of 52, next steps and recent practice](docs/screenshots/dashboard.png) | ![An interviewer asks a question in a speech bubble, with a Record button below](docs/screenshots/interview.png) |

The screenshots show sample data.

## What it does

- **Interview plans:** one plan for each company and role, with its own rounds, skills and readiness. Each round shows its source: a public company page, your job description, your notes, or an AI estimate.
- **Interviews by time:** you choose how long you have, from 5 to 60 minutes. The interviewer writes each question live, from a random skill and angle, and does not repeat questions from your recent interviews. After each answer it decides whether to follow up on what you said or to move on. Also a full mock interview and a live voice interview.
- **Roles:** 19 professional templates with their own skills, rounds and scoring rubrics. Any other title works too: Sarvam 105B adapts a general template to it.
- **Skills and progress:** the resume gives a first estimate for each skill, and every interview answer, skill check and assessment updates it. Company readiness uses scored answers only. Study plans use your gaps and your shortlisted openings.
- **Practical assessments:** a new task for your profession each time, marked on its own rubric. The app computes the total.
- **Languages:** separate choices for questions, speech recognition, voice, translation, feedback and lessons. Modes: my language, English, bilingual, code-mixed and English improvement.
- **Learning studio:** lessons that you can listen to, translate or dub, and a story bank that turns a spoken memory into a STAR draft.
- **Resume:** upload a PDF, DOCX or TXT and the app fills in your details and target from it. You also get an ATS estimate with reasons and fixes, resume versions, gap analysis, and Document AI for scans and certificates.
- **Jobs:** openings from Adzuna India, Arbeitnow, Remotive and Jobicy. Sarvam 105B reads the 15 closest and lists what each one asks for. The match score has six parts, and you set how much each part counts. Parts that a post does not state, such as pay, are left out. The shortlist tracks each application and names your best resume version for it.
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

## Design

A light grey sheet and a burnt orange panel, with ink line drawings, one hand-circled word in each heading and hard shadows on the main actions. On a desktop the menu runs across the top; on a phone or tablet it is a bar at the bottom.

- Colours, spacing and shadows are variables in the `:root` blocks of `styles.css`.
- The drawings are inline SVG in `js/art.js`. They are decoration, so screen readers skip them. The number between the hands on the dashboard is your real readiness for your latest plan. Before you have one, it shows the 11 languages.
- The browser tests open every section at 320, 768 and 1280 px and fail on sideways scrolling, unnamed controls or small buttons.

## Tech stack

- **Frontend:** HTML, CSS and vanilla JavaScript without a framework. PouchDB with IndexedDB for documents.
- **Libraries:** PDF.js, Mammoth, the Sarvam Voice Agents SDK and the Red Hat Display font, loaded from jsDelivr.
- **Server:** Vercel Functions, and Upstash Redis for accounts. Passwords are hashed with PBKDF2-SHA256.

## Accounts

Sign-up needs an email and a password of at least 8 characters. Emails are not verified and there is no password reset. A sign-in lasts 30 days, and eight wrong passwords lock an account for 15 minutes.

The sign-in screen hides the app, but the page code is public, as on any website. The server checks the session for saved data, job search, Document AI and dubbing. The Sarvam key is saved to the account when you press **Save key**. Uploading other data is manual.

### The shared test account

The sign-in form offers a test account (`demo@example.com`), so that anyone can try the app without an email or a key. Its password is public on purpose. Its Sarvam key is never in the page, in this repository or in a reply: `api/sarvam.js` makes the calls on the server, for a short list of Sarvam endpoints. All visitors share one daily limit. The account saves nothing on the server, and work stays in each visitor's browser.

| Variable | Meaning |
|---|---|
| `DEMO_SARVAM_KEY` | The Sarvam key for the test account. Without it, the encrypted key stored for that account is used. |
| `DEMO_DAILY` | Sarvam calls a day for all visitors together. 800 by default. |
| `DEMO_LOGIN=off` | Turns the test account off. |

Anyone can spend this key's credits up to the daily limit. Use a separate key with a small balance.

## Project folders

- `index.html`, `styles.css`, `app.js`, `db.js`: page, styles, app shell and storage.
- `js/sarvam.js`: the only client for Sarvam APIs. `js/integrations.js`: the integration registry.
- `js/career.js`: the rules for ATS, skill levels, opening scores and assessments. They work for any profession and have no list of professions.
- `js/roles.js`, `js/companies.js`, `js/progress.js`: role templates, public company facts and readiness.
- `js/interview.js`, `js/voice.js`, `js/platform.js`, `js/growth.js`: interviews, live voice, plans and history, and everything that starts from the resume.
- `js/home.js`, `js/guard.js`: sign-in and home, and the personal-data guard.
- `js/art.js`: the line drawings.
- `api/`: accounts, job search and the Sarvam function. `server/`: storage and request handling.
- `scripts/`: local server, build, live verification and documentation.
- `data/sarvam-verification.json`: the recorded results of real Sarvam requests.

## Deploy on Vercel

1. Import the GitHub repository in Vercel. `vercel.json` sets the build and the output folder.
2. Under **Storage**, add **Upstash for Redis** and connect it to the project. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Without it nobody can sign in.
3. Optional: for openings in India, get a free key at [developer.adzuna.com](https://developer.adzuna.com/) and set `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`.
4. Redeploy, so that the functions see the new variables.

Each user enters their own Sarvam key in Settings. The only key that belongs on Vercel is `DEMO_SARVAM_KEY`, for the shared test account.

## Limits

- Scores are AI judgements to guide practice. They are not employer scores.
- The ATS score is an estimate. Employers use different systems, and none publishes its formula.
- Company rounds change. Confirm yours with the recruiter.
- Job listings come from external boards and may not be specific to India.
