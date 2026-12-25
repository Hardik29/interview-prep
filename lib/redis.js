/* The Upstash Redis client, or null when no database is connected.
   Vercel's Upstash integration sets KV_REST_API_*; the Upstash console gives UPSTASH_REDIS_REST_*. */
const { Redis } = require('@upstash/redis');

function createRedis(url, token) {
  return new Redis({ url, token, enableAutoPipelining: false, retry: { retries: 2 }, signal: () => AbortSignal.timeout(15000) });
}

function redisFromEnv(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? createRedis(url, token) : null;
}

module.exports = { createRedis, redisFromEnv };
