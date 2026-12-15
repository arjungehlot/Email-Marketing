# MailConnect — Email Marketing & Campaign Automation (MERN)

```
Email Marketing/
├── backend/    Node.js + Express + MongoDB + Redis/BullMQ  (API + background worker)
└── frontend/   React + Vite + Tailwind                      (web app)
```

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for production deployment (Docker, HTTPS, DNS, backups).

## Quick start (development)

Requirements: Node 18.18+, MongoDB, Redis (Docker Compose file included).

```bash
# 1. databases
cd backend
docker compose up -d            # MongoDB :27017 and Redis :6379

# 2. backend
cp .env.example .env            # then edit the secrets (see below)
npm install
npm run seed                    # optional demo data: demo@mailflow.local / Demo@12345
npm run create-superadmin -- you@company.com "StrongPassword"   # creates the super admin (add --reset to change an existing password)
npm run dev                     # API on :5000 (the worker runs inside the API process in dev)

# 3. frontend (new terminal)
cd ../frontend
npm install
npm run dev                     # http://localhost:5173  (proxies /api to :5000)
```

Generate real secrets before first run:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # use for ENCRYPTION_KEY (64 hex chars), JWT_SECRET, LINK_SIGNING_SECRET, WEBHOOK_SECRET
```

### Demo mode
With `EMAIL_DEMO_MODE=true` a **Demo provider** can be added under *Email Accounts*. The full pipeline runs (queue → worker → logs → analytics) but **nothing is delivered**, every log is flagged `DEMO` and the UI shows a DEMO badge. Set it to `false` in production and connect SMTP, Amazon SES or SendGrid.

## How scheduling works (the important part)

* Time zones are **IANA ids** (`Asia/Kolkata`, `America/New_York`, …) handled by Luxon. No fixed offsets are used anywhere, so US daylight-saving changes are automatic.
* The campaign stores the local wall-clock config (`startDateTime`, `campaignTimeZone`, `localSendTime`) **and** the resolved UTC instants. Every queued email (`EmailJob.scheduledAtUTC`) is UTC; BullMQ delays are computed from UTC.
* **Mode A – campaign time zone:** all recipients follow one zone ("10:00 AM IST, 20 emails every 15 min").
* **Mode B – recipient local time:** contacts are grouped by their own `timeZone`; each group is sent `localSendTime` in *its* zone. Contacts with no/invalid zone use the campaign's fallback zone. If the local time has already passed for a zone, that group rolls to the next day (shown in the review step).
* Batches, intervals, **daily limit**, allowed weekdays and an allowed hours window are applied in the relevant zone (`services/scheduler/scheduleCalculator.js`).
* Nonexistent (spring-forward) and ambiguous (fall-back) local times are detected, explained in the UI and resolved predictably (nonexistent → shifted forward, ambiguous → first occurrence).
* Closing the browser never stops a campaign: the API/worker process owns the queue. Pause / resume / cancel / retry-failed are supported; a reconcile job (every 5 min) recovers stuck jobs.

## Compliance & safety built in
* Contacts need recorded **consent** (`consentStatus=granted`) *and* `subscriptionStatus=subscribed` to be mailed; imports require an explicit consent confirmation (stored for audit).
* Global **suppression list** (unsubscribe, hard bounce, complaint, manual) is re-checked at send time.
* Every email gets your physical address + unsubscribe link, `List-Unsubscribe` and one-click `List-Unsubscribe-Post` headers. Real (non-demo) campaigns cannot launch without a mailing address (Settings → General).
* Provider credentials are encrypted with AES-256-GCM and are never returned by the API or written to logs.
* "Delivered" means *provider-reported* delivery (webhooks), not inbox placement; opens are approximate. The UI says so.

## Provider webhooks (optional but recommended)
Point your provider at (replace the token with `WEBHOOK_SECRET`):
* SendGrid Event Webhook → `POST https://YOUR_API/webhooks/sendgrid?token=…`
* Amazon SES → SNS topic (HTTPS subscription) → `POST https://YOUR_API/webhooks/ses?token=…`

## Production deployment
1. Run MongoDB and Redis (managed services recommended; Redis needs `maxmemory-policy noeviction`).
2. Backend: set `NODE_ENV=production`, real secrets, `PUBLIC_API_URL` (public HTTPS URL of the API, used in tracking/unsubscribe links) and `CLIENT_URL`. Start the API with `npm start` and the worker separately with `npm run worker` (set `RUN_WORKER_IN_API=false`). Scale workers horizontally if needed; each job is claimed atomically.
3. Frontend: set `VITE_API_URL` to the API URL, run `npm run build` and serve `frontend/dist` from any static host / CDN (add an SPA fallback to `index.html`).
4. Put both behind HTTPS (reverse proxy such as Nginx/Caddy). Configure SPF, DKIM and DMARC for your sending domain (Email Accounts → Verify domain checks them).

## Tests
`cd backend && npm test` — time zone / DST conversion, batching, daily limits, weekday windows and Mode A/B planning.

See `backend/docs/API.md` for the REST reference.


## Super admin panel

A super admin signs in at the normal login page and lands on `/admin`:

- **Overview** - user totals, sign-ups, pending approvals, recent admin actions.
- **Users & access** - create users (email + password, copyable login details), edit name/email/role, choose which of the 11 features each user can use, approve/suspend/re-activate, reset password (signs the user out everywhere), delete user and all their data (typed-email confirmation).
- **Sign-up settings** - open/close public sign-up, require approval, default access for self-registered users.

Create the first super admin with `npm run create-superadmin -- <email> <password>` in `backend/`
(or set `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` in `.env` to create it on server start). Credentials are never stored in source.
Safety rules: you cannot suspend, demote or delete yourself, and at least one active super admin always remains.
