import { Queue } from 'bullmq';
import { createRedis, getRedis } from '../config/redis.js';
import { HttpError } from '../utils/helpers.js';
import { env } from '../config/env.js';

export const EMAIL_QUEUE = 'mailflow-emails';

let queue;
export function getEmailQueue() {
  if (!queue) {
    queue = new Queue(EMAIL_QUEUE, {
      connection: createRedis(),
      defaultJobOptions: {
        attempts: env.JOB_MAX_ATTEMPTS,
        backoff: { type: 'exponential', delay: env.JOB_BACKOFF_MS },
        removeOnComplete: { age: 3600, count: 5000 },
        removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
      },
    });
  }
  return queue;
}

/**
 * Enqueue delayed jobs. jobId = `<emailJobId>-<seq>` gives idempotency per (re)enqueue, so a double
 * click on "Start" can never produce duplicate sends. Stale jobs (older seq) are ignored by the worker.
 */
export async function enqueueEmailJobs(rows) {
  const q = getEmailQueue();
  const now = Date.now();
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000).map((r) => ({
      name: 'send',
      data: { emailJobId: String(r._id), seq: r.seq },
      opts: { jobId: `${r._id}-${r.seq}`, delay: Math.max(0, new Date(r.scheduledAtUTC).getTime() - now) },
    }));
    await q.addBulk(chunk);
  }
}

/** Fail fast with a friendly message when Redis is down (instead of hanging on enqueue). */
export async function assertQueueReady() {
  try {
    await Promise.race([getRedis().ping(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))]);
  } catch {
    throw new HttpError(503, 'Redis is not running. Start Redis (or Memurai) and try again - it is required to queue and send emails.');
  }
}
