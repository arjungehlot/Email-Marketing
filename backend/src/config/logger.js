import pino from 'pino';

// Structured JSON logs. Secrets are redacted wherever they could appear.
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.secret',
      '*.apiKey',
      '*.secretEnc',
      '*.passwordHash',
    ],
    censor: '[redacted]',
  },
});
