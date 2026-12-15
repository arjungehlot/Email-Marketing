import { Router } from 'express';
import express from 'express';
import * as p from '../controllers/publicController.js';

// Unauthenticated endpoints: tracking pixel, click redirect, unsubscribe, provider webhooks
const router = Router();
router.get('/t/o/:jobId', p.trackOpen);
router.get('/t/c/:jobId', p.trackClick);
router.get('/u/:token', p.unsubscribeGet);
router.post('/u/:token', express.urlencoded({ extended: false, limit: '4kb' }), p.unsubscribePost);
// SNS posts JSON with a text/plain content type
const hookBody = express.json({ type: ['application/json', 'text/plain'], limit: '2mb' });
router.post('/webhooks/sendgrid', hookBody, p.sendgridWebhook);
router.post('/webhooks/ses', hookBody, p.sesWebhook);
export default router;
