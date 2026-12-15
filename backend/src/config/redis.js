import IORedis from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

// BullMQ requires maxRetriesPerRequest = null for blocking connections.
export function createRedis() {
  const c = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true });
  // Log once a minute instead of on every reconnect attempt
  let last = 0;
  c.on('error', (e) => {
    if (Date.now() - last < 60_000) return;
    last = Date.now();
    logger.error({ err: e.message }, 'Redis is not reachable. Sending emails needs Redis: start Redis/Memurai on the REDIS_URL address. Everything else keeps working.');
  });
  return c;
}

let shared;
export function getRedis() {
  if (!shared) shared = createRedis();
  return shared;
}
