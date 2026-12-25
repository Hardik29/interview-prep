# Interview Prep

Say it out loud before it counts. Interview Prep lets you rehearse the rounds a company is likely to run, for any profession, in English or an Indian language. Your readiness score comes only from answers you gave.

## What it does

- **Interview plans:** one plan for each company and role, with its own rounds, skills and readiness. Each round shows its source: a public company page, your job description, your notes, or an AI estimate.
- **Interviews:** single rounds, a full mock interview, a quick interview for any role, and a live voice interview. Difficulty follows your answers.
- **Roles:** 14 professional families with their own skills, rounds and scoring rubrics. Any other title uses a general template that Sarvam 105B adapts.
- **Skills and progress:** levels, trends, weak subskills, next steps, weekly plans and interview history.
- **Languages:** separate choices for questions, speech recognition, voice, translation, feedback and lessons. Modes: my language, English, bilingual, code-mixed and English improvement.
- **Learning studio:** lessons that you can listen to, translate or dub, and a story bank that turns a spoken memory into a STAR draft.
- **Resume, scans and jobs:** resume analysis, Document AI for scans and certificates, gap analysis, and live openings from Arbeitnow, Remotive and Jobicy.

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
npm run dev      # http://localhost:8080, including the Document AI and dubbing function
npm test         # unit tests
npm run build    # checks the scripts and copies the site to dist/
```

For the browser tests, see [tests/README.md](tests/README.md).

Open **Settings**, enter a key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai/), then add a target company.

## Privacy

- Your key stays in this browser. It is sent only to Sarvam. Document AI and dubbing requests pass through `netlify/functions/sarvam.js`, which does not store or log it.
- Contact details are removed from resume text before analysis. A file that you send to Document AI goes complete, and the app asks first.
- Your data stays in the browser unless you upload it to an account.

## Tech stack

- **Frontend:** HTML, CSS and vanilla JavaScript without a framework. PouchDB with IndexedDB for documents.
- **Libraries:** PDF.js, Mammoth, anime.js, the Sarvam Voice Agents SDK and the Red Hat Display font, loaded from jsDelivr.
- **Server:** Netlify Functions, and Netlify Blobs for account sync. Passwords are hashed with PBKDF2-SHA256.

## Account sync

The account feature is a Netlify Function backed by Netlify Blobs. Deploy the site to Netlify to enable sign-in and manual upload or download of account data. Passwords are stored as PBKDF2-SHA256 hashes. Sync does not upload your Sarvam API key.

## Project folders

- `index.html`, `styles.css`, `app.js`, `db.js`: page, styles, app shell and storage.
- `js/sarvam.js`: the only client for Sarvam APIs. `js/integrations.js`: the integration registry.
- `js/roles.js`, `js/companies.js`, `js/progress.js`: role templates, public company facts and scoring.
- `js/interview.js`, `js/voice.js`, `js/platform.js`: interviews, live voice, and plans, skills, studio and history.
- `netlify/functions/`: account sync and the Sarvam function.
- `scripts/`: local server, build, live verification and documentation.
- `data/sarvam-verification.json`: the recorded results of real Sarvam requests.

## Deploy

Netlify runs the build in `netlify.toml` and publishes `dist/`. A static host also works, but without account sync, Document AI and dubbing. The existing deployment is <https://interview-prep-bx37.netlify.app>.

## Limits

- Scores are AI judgements to guide practice. They are not employer scores.
- Company rounds change. Confirm yours with the recruiter.
- Job listings come from external boards and may not be specific to India.
