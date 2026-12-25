/* Where accounts are kept. One small key-value interface: get, set (with an optional lifetime), del.

   - On Vercel: Upstash Redis, over its REST API. Add it from the Vercel Marketplace; it sets the
     KV_REST_API_* or UPSTASH_REDIS_REST_* variables.
   - Locally: a JSON file. In tests: memory. Both are set with useStore(). */
const fs = require('fs');
const path = require('path');

function redisStore(url, token) {
  const run = async (...cmd) => {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error('Account storage error ' + res.status);
    return data.result;
  };
  return {
    get: async (key) => { const v = await run('GET', key); return v == null ? null : JSON.parse(v); },
    set: (key, value, ttlSeconds) => run('SET', key, JSON.stringify(value), ...(ttlSeconds ? ['EX', ttlSeconds] : [])),
    del: (key) => run('DEL', key),
  };
}

function localStore(file) {
  let all = {};
  if (file) { try { all = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* first run */ } }
  const write = () => { if (file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(all)); } };
  return {
    get: async (key) => { const r = all[key]; return r && (!r.until || r.until > Date.now()) ? structuredClone(r.value) : null; },
    set: async (key, value, ttlSeconds) => { all[key] = { value: structuredClone(value), until: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 }; write(); },
    del: async (key) => { delete all[key]; write(); },
  };
}

let current = null;
function useStore(store) { current = store; }
/* null when no storage is connected */
function getStore() {
  if (current) return current;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) current = redisStore(url, token);
  return current;
}

module.exports = { getStore, useStore, localStore, redisStore };
