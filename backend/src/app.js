import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import routes from './routes/index.js';
import publicRoutes from './routes/public.js';
import mongoose from 'mongoose';
import { getRedis } from './config/redis.js';
import { notFound, errorHandler } from './middleware/error.js';

/** Strips Mongo operators ($ / dotted keys) from user input so it cannot be used for NoSQL injection. */
export function stripOperators(v, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 8) return v;
  for (const k of Object.keys(v)) {
    if (k.startsWith('$') || k.includes('.')) delete v[k];
    else stripOperators(v[k], depth + 1);
  }
  return v;
}
const sanitize = (req, _res, next) => { stripOperators(req.body); stripOperators(req.query); stripOperators(req.params); next(); };

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  const origins = env.CLIENT_URL.split(',').map((s) => s.trim());
  app.use(cors({ origin: origins, credentials: true }));
  app.use(compression());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url.startsWith('/t/o/') || req.url === '/health' } }));

  app.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString(), demoMode: env.EMAIL_DEMO_MODE }));
  // readiness: 200 only when MongoDB is connected (Redis is reported but does not fail the check, so the UI keeps working without it)
  app.get('/ready', async (_req, res) => {
    const mongo = mongoose.connection.readyState === 1;
    let redis = false;
    try { redis = (await Promise.race([getRedis().ping(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 1500))])) === 'PONG'; } catch { /* reported below */ }
    res.status(mongo ? 200 : 503).json({ ok: mongo, mongo, redis });
  });
  app.use(publicRoutes);

  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests' } }));
  app.use('/api', express.json({ limit: '2mb' }), sanitize, routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
