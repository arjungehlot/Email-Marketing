# MailConnect REST API

Base URL: `/api`. All endpoints except `auth/register` and `auth/login` need `Authorization: Bearer <JWT>`.
List endpoints return `{ data, pagination: { page, limit, total, pages } }` and accept `page`, `limit` (max 100). Errors: `{ message, details? }` with 400/401/403/404/409/422/429/5xx.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | /auth/register | `{name,email,password}` → `{token,user}`; first user becomes admin; seeds 6 default templates |
| POST | /auth/login | `{email,password}` → `{token,user}` (rate limited) |
| GET | /auth/me | current user |
| GET/PUT | /settings | profile, workspace, company address, default time zone, tracking toggles, password change |
| GET | /notifications | recent important events |

## Contacts
| Method | Path | Notes |
|---|---|---|
| GET | /contacts | `search, listId, tag, status, consent, timeZone, sort, order` |
| POST | /contacts | `consentGranted` must be true for the contact to be mailable |
| POST | /contacts/import/preview | multipart `file` (.csv/.xlsx ≤ 10 MB) → headers, sample rows, suggested column mapping |
| POST | /contacts/import | multipart: `file, mapping (JSON {field: columnIndex, "custom:name": idx}), consentConfirmed=true, listId?, defaultTimeZone?, duplicateStrategy=skip\|update, consentSource?` |
| POST | /contacts/bulk | `{ids, action: addTags\|removeTags\|setTimeZone\|addToList\|removeFromList\|delete, tags?, timeZone?, listId?}` |
| GET | /contacts/export | CSV (same filters as list) |
| GET | /contacts/tags | distinct tags |
| PUT/DELETE | /contacts/:id | |

## Lists
`GET/POST /lists`, `PUT/DELETE /lists/:id`, `GET /lists/:id/members`, `POST|DELETE /lists/:id/members {contactIds}`.

## Templates
`GET/POST /templates`, `GET/PUT/DELETE /templates/:id`, `POST /templates/:id/duplicate`, `POST /templates/preview`, `POST /templates/:id/test {to, accountId?}`.
Variables: `{{firstName}} {{lastName}} {{email}} {{companyName}}` plus any custom field.

## Campaigns
| Method | Path | Notes |
|---|---|---|
| GET | /campaigns | `status` (comma list), `search`, `from`, `to`, `sort` |
| POST | /campaigns | creates a **draft** (see body below) |
| PUT | /campaigns/:id | drafts only |
| POST | /campaigns/:id/start | `{mode: "schedule"\|"now"}` validates, resolves recipients, creates jobs, enqueues |
| POST | /campaigns/:id/pause · resume · cancel · retry-failed · duplicate | |
| DELETE | /campaigns/:id | not while active |
| POST | /campaigns/estimate | live recipient counts |
| POST | /campaigns/preview-schedule | per-time-zone first/last send (local + UTC), notes, estimated completion |
| GET | /campaigns/:id/logs | delivery log |
| GET | /scheduled-emails | queued individual emails (UTC + recipient-local) |

Campaign body (key fields):
```json
{
  "name": "Spring promo", "recipientLists": ["<listId>"], "templateId": "<id>", "subject": "Hi {{firstName}}", "htmlBody": "<html>…",
  "accountId": "<emailAccountId>",
  "schedulingMode": "campaign_timezone | recipient_timezone",
  "campaignTimeZone": "Asia/Kolkata", "startDate": "2026-06-10", "startTime": "10:00", "localSendTime": "10:00",
  "batchSize": 20, "batchIntervalMinutes": 15, "dailyLimit": 200,
  "allowedDays": [1,2,3,4,5], "allowedStartTime": "09:00", "allowedEndTime": "18:00",
  "repeat": { "enabled": false, "everyDays": 7, "times": 1 }
}
```
Statuses: draft, scheduled, queued, running, paused, completed, failed, cancelled.

## Email accounts
`GET/POST /email-accounts`, `PUT/DELETE /email-accounts/:id`, `POST /email-accounts/test` (saved `{id}` or an unsaved config), `POST /email-accounts/:id/test-email {to}`, `POST /email-accounts/:id/default`, `POST /email-accounts/:id/verify-domain {dkimSelector?}`. `secret` is write-only.

## Time zones
| Method | Path | |
|---|---|---|
| GET | /timezones?search= | all IANA zones with abbreviation, UTC offset, DST flags, current time |
| POST | /timezones/convert | `{date,time,timeZone,toTimeZones[]}` |
| POST | /timezones/validate | `{date,time,timeZone}` → `status: ok\|nonexistent\|ambiguous\|invalid`, UTC instant, message |

## Analytics & logs
`GET /analytics?from&to&campaignId&listId&provider`, `GET /dashboard`, `GET /logs`, `GET /logs/:id`, `POST /logs/:id/retry`, `GET /logs/export`.

## Suppression & audit
`GET/POST /suppressions`, `DELETE /suppressions/:id` (hard bounces/complaints need `?force=true`), `GET /suppressions/export`, `GET /audit`.

## Public (no auth)
`GET /t/o/:jobId.gif` open pixel · `GET /t/c/:jobId?u&s` signed click redirect · `GET|POST /u/:token` unsubscribe (GET asks for confirmation, POST/one-click performs it) · `POST /webhooks/sendgrid|ses?token=`.

## Database indexes
Contact `{userId,email}` unique, `{userId,lists}`, `{userId,tags}`, `{userId,subscriptionStatus,consentStatus}` · EmailJob `{idempotencyKey}` unique, `{campaignId,status,scheduledAtUTC}` · EmailLog `{userId,sentAt}`, `{campaignId,status}`, `{providerMessageId}` · Suppression `{userId,email}` unique · Campaign `{userId,createdAt}`, `{status,startAtUTC}`.

## Attachments

| Method | Path | Notes |
|---|---|---|
| POST | `/api/attachments` | multipart field `file` (max `MAX_ATTACHMENT_MB`, default 5 MB; executables rejected). Returns `{ filename, storedName, mimeType, size }`. |
| GET | `/api/attachments/:storedName?name=` | Streams a file the user owns (images/PDF inline, others as download). |
| DELETE | `/api/attachments/:storedName` | Deletes the file unless a template/campaign still uses it. |

Templates and campaigns carry `attachments: [{ filename, storedName }]` (max 10 files, 8 MB total). Templates also store `editorMode` (`visual` or `html`) and `visualBody`. Files live in `UPLOAD_DIR/<userId>/`.


## Super admin (`/api/admin`, super admin only)

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/meta` | Feature (module) list |
| GET | `/admin/overview` | Totals, 30-day sign-ups, recent/pending users, admin activity |
| GET | `/admin/users` | List: `search`, `status`, `role`, `page`, `limit`, `sort`, `order`; returns `counts` and per-user `usage` |
| POST | `/admin/users` | Create `{name,email,password,role?,status?,permissions?}` |
| GET / PUT | `/admin/users/:id` | Read / update `{name,email,role,status,permissions}` |
| POST | `/admin/users/:id/reset-password` | `{password}`; invalidates the user's existing tokens |
| DELETE | `/admin/users/:id` | `{confirmEmail}`; deletes the user and all their data |
| GET / PUT | `/admin/settings` | `{allowRegistration, requireApproval, defaultPermissions}` |

Public: `GET /auth/config` -> `{allowRegistration, requireApproval}`. With approval on, `POST /auth/register` returns 202 `{pending:true}`.
Regular users are limited per feature: contacts, lists, templates, campaigns, scheduled, activity, analytics, emailAccounts, timezones, suppression, settings (403 when not allowed).
