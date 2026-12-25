# Tests

Headless checks for Interview Prep. All use `puppeteer-core` + the sandbox Chromium.

```bash
# serve the site locally
python3 -m http.server 8765 --directory interview-prep

# stubbed e2e (no API key needed) — BASE http://localhost:8765/
NODE_PATH=/usr/lib/node_modules node tests/test_app.js

# real end-to-end (needs a Sarvam key in the env)
SARVAM_TEST_KEY=sk_... NODE_PATH=/usr/lib/node_modules node tests/test_e2e_real.js

# desktop smoke
NODE_PATH=/usr/lib/node_modules node tests/smoke_desktop.js

# animation captures (frames → GIF)
NODE_PATH=/usr/lib/node_modules node tests/capture_motion.js   # explainer stepper
NODE_PATH=/usr/lib/node_modules node tests/capture_sim.js      # partitions mini-sim
```

`test_app.js` stubs `window.fetch` for `/v2/chat/completions` and the job feeds, so it runs with no key and no network.
The Chromium path is `/usr/local/bin/chromium` and puppeteer-core lives in the global node_modules (`NODE_PATH=/usr/lib/node_modules`).
