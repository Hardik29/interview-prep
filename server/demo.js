/* The shared test account that the sign-in form offers to visitors.
   Its password is public on purpose. Its Sarvam key is not: the key stays on the server,
   and api/sarvam.js makes the calls, up to a daily limit.

   DEMO_SARVAM_KEY  the key to use (otherwise the encrypted one saved in the account storage)
   DEMO_DAILY       Sarvam calls a day for all visitors together (800 by default)
   DEMO_LOGIN=off   turns the account off */
const { getStore } = require('./store.js');
const { decrypt } = require('./secret.js');

const DEMO = { email: 'demo@example.com', password: 'demo-1234' };
const demoOn = () => process.env.DEMO_LOGIN !== 'off';
const isDemo = (email) => email === DEMO.email;

async function demoKey() {
  if (process.env.DEMO_SARVAM_KEY) return process.env.DEMO_SARVAM_KEY;
  const saved = await getStore().get('key:' + DEMO.email);
  return saved ? decrypt(saved.enc, DEMO.email) : '';
}

/* Counts one call. False when today's calls are used up. */
async function demoAllows() {
  const day = new Date().toISOString().slice(0, 10);
  return (await getStore().incr('demo:' + day, 2 * 24 * 3600)) <= (Number(process.env.DEMO_DAILY) || 800);
}

module.exports = { DEMO, demoOn, isDemo, demoKey, demoAllows };
