# Tests

```bash
npm test                 # unit tests, no packages needed
npm install              # once, for puppeteer-core
npm run test:browser     # starts a local server and runs the three browser suites side by side
```

- `test_app.js`: resume, jobs, quick interview, targets, gap report, skill quiz and account upload and download.
- `test_platform.js`: interview plans, rounds, languages, studio, Document AI, live interview, history, API errors, the personal-data guard, the motion walkthrough and separate accounts.
- `smoke_desktop.js`: every section at 320, 768 and 1280 pixels.

These suites simulate Sarvam replies. They prove the app's logic, not that Sarvam works. For real requests, use `npm run verify:live` or `SARVAM_TEST_KEY=... node tests/test_e2e_real.js` while `npm run dev` runs.

The tests look for Chrome in the usual places. Set `CHROME`, `BASE` or `SHOTS` to change the browser, the address or the screenshot folder. The `capture_*` and `shot_*` scripts make animation frames and still use fixed paths.
