/* Starts the local server and runs the browser suites side by side. No Sarvam key is needed: replies are simulated. */
const { spawn } = require('child_process');
const path = require('path');
const { serve } = require('../scripts/dev-server.js');

const SUITES = ['test_app.js', 'test_platform.js', 'smoke_desktop.js'];
(async () => {
  const server = await serve(0);
  const env = Object.assign({}, process.env, { BASE: 'http://localhost:' + server.address().port + '/' });
  const codes = await Promise.all(SUITES.map((f) => new Promise((done) => {
    const p = spawn(process.execPath, ['--experimental-require-module', '--no-warnings', path.join(__dirname, f)], { env });
    let out = '';
    const keep = (d) => { out += d; };
    p.stdout.on('data', keep); p.stderr.on('data', keep);
    p.on('close', (code) => { console.log('\n===== ' + f + ': ' + (code ? 'FAILED' : 'passed') + ' =====\n' + out); done(code); });
  })));
  server.close(); server.closeAllConnections();
  process.exitCode = codes.some(Boolean) ? 1 : 0;
})();
