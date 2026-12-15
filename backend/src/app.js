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
import { notFound, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  const origins = env.CLIENT_URL.split(',').map((s) => s.trim());
  app.use(cors({ origin: origins, credentials: true }));
  app.use(compression());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url.startsWith('/t/o/') || req.url === '/health' } }));

  app.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString(), demoMode: env.EMAIL_DEMO_MODE }));
  app.use(publicRoutes);

  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests' } }));
  app.use('/api', express.json({ limit: '2mb' }), routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
