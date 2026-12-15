# MailConnect deployment guide

## 1. Before you deploy (checklist)
- [ ] Domain name and HTTPS (Caddy, Cloudflare, or your host's load balancer). The API refuses to start in production without an `https://` `PUBLIC_API_URL`.
- [ ] Managed MongoDB (Atlas recommended) with automatic backups, or the bundled container with your own backups.
- [ ] Redis with persistence (Upstash, ElastiCache or the bundled container). The worker cannot send without it.
- [ ] Real secrets in `.env.production` (see `production.env.example`). **Back up `ENCRYPTION_KEY`**: without it saved SMTP/SES passwords cannot be decrypted.
- [ ] Real email provider connected (SES / SendGrid / SMTP) and `EMAIL_DEMO_MODE=false`.
- [ ] Sending domain DNS: SPF, DKIM and DMARC records, plus a verified sender (SES sandbox exit if using SES).
- [ ] Bounce/complaint webhooks pointed at `https://YOUR_DOMAIN/api/...?token=WEBHOOK_SECRET` (see `backend/docs/API.md`).
- [ ] Super admin created and its password changed after first login.
- [ ] Public sign-up and approval settings chosen under *Admin > Sign-up settings*.

## 2. One-server deploy with Docker
```bash
cp production.env.example .env.production      # fill in the secrets
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml exec api node src/utils/createSuperAdmin.js you@company.com "StrongPassword"
```
The web container (nginx) serves the React app on `WEB_PORT` (default 8080) and proxies `/api`, `/t`, `/u`, `/health` to the API, so the browser needs one domain only. Put HTTPS in front and forward to that port.

Services: `api` (HTTP), `worker` (sends emails, scale with `--scale worker=2`), `web`, `mongo`, `redis`.

## 3. Health checks
- `GET /health` liveness (always 200 while the process is up).
- `GET /ready` readiness: 503 when MongoDB is down; also reports Redis.

## 4. Updating
```bash
git pull && docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

## 5. Backups
- MongoDB: Atlas snapshots, or `docker compose exec mongo mongodump --archive > backup.archive` on a schedule.
- `uploads` volume (attachments) and your `.env.production`.

## 6. Not included yet (plan these for a public SaaS)
Self-service password reset by email, email verification on sign-up, billing/plans and per-plan quotas, 2FA, error monitoring (Sentry), Terms/Privacy pages. The super admin can already reset any user's password.
