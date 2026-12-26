/* Where accounts are kept. One small key-value interface: get, set (with an optional lifetime), del,
   and incr (adds one and returns the new count).

   - On Vercel: Upstash Redis, over its REST API. Add it from the Vercel Marketplace; it sets the
     KV_REST_API_* or UPSTASH_REDIS_REST_* variables.
   - Locally: a JSON file. In tests: memory. Both are set with useStore(). */
const fs = require('fs');
const path = require('path');
const { redisFromEnv } = require('../lib/redis.js');

/* The client turns values into JSON and back. */
function redisStore(redis) {
  return {
    get: (key) => redis.get(key),
    set: (key, value, ttlSeconds) => redis.set(key, value, ttlSeconds ? { ex: ttlSeconds } : undefined),
    del: (key) => redis.del(key),
    incr: async (key, ttlSeconds) => { const n = await redis.incr(key); if (n === 1) await redis.expire(key, ttlSeconds); return n; },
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
    incr: async (key, ttlSeconds) => { const r = all[key], live = r && r.until > Date.now(); all[key] = { value: live ? r.value + 1 : 1, until: live ? r.until : Date.now() + ttlSeconds * 1000 }; write(); return all[key].value; },
  };
}

let current = null;
function useStore(store) { current = store; }
/* null when no storage is connected */
function getStore() {
  if (current) return current;
  const redis = redisFromEnv();
  if (redis) current = redisStore(redis);
  return current;
}

module.exports = { getStore, useStore, localStore, redisStore };
