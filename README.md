# ReachInbox – Email Job Scheduler

A full-stack email scheduler built for the ReachInbox / Outbox Labs assignment.
Users log in with Google, upload a list of leads, and schedule an email campaign. Emails are queued with **BullMQ delayed jobs** (no cron), sent through **Ethereal SMTP** from multiple senders, rate-limited per sender per hour, indexed in **Elasticsearch**, and a **Slack** alert is sent the moment a sender hits its hourly limit.

🎥 **Demo video:** _add link here_

---

## Tech Stack

| Layer | Tech |
|---|---|
| Backend | TypeScript, Express.js |
| Queue | BullMQ + Redis (AOF persistence enabled) |
| Database | PostgreSQL (`pg`, plain SQL) |
| Search | Elasticsearch 8 |
| SMTP | Ethereal Email (via Nodemailer) |
| Queue UI | Bull Board (`/admin/queues`) |
| Notifications | Slack OAuth v2 (incoming webhooks) |
| Frontend | React + TypeScript (Vite), Tailwind CSS |
| Auth | Google OAuth (`@react-oauth/google`) |
| Infra | Docker Compose (Redis, Postgres, Elasticsearch) |

---

## Project Structure

```
reachinbox-scheduler/
├── docker-compose.yml          # Redis, Postgres, Elasticsearch
├── backend/
│   └── src/
│       ├── config.ts           # all env config in one place
│       ├── db.ts               # Postgres pool + table creation
│       ├── queue.ts            # Redis connection + BullMQ queue
│       ├── server.ts           # Express API + Bull Board
│       ├── worker.ts           # BullMQ worker (separate process)
│       ├── routes/
│       │   ├── emails.ts       # schedule / list / search
│       │   └── slack.ts        # Slack OAuth connect / callback / status / disconnect
│       └── services/
│           ├── mailer.ts       # Ethereal transporters, sender round-robin
│           ├── rateLimiter.ts  # Redis hourly counters per sender
│           ├── search.ts       # Elasticsearch indexing + search
│           └── slack.ts        # store connection + send notification
└── frontend/
    └── src/
        ├── components/ui/      # reusable Button, Input, Modal, Spinner, EmptyState
        ├── components/         # Header, EmailTable, ComposeModal, StatusBadge
        ├── pages/              # LoginPage, DashboardPage
        ├── lib/                # api client, auth helpers, CSV email parser, formatters
        └── types.ts            # shared TypeScript interfaces
```

---

## How to Run

### Prerequisites
- Node.js 20+
- Docker Desktop

### 1. Start Redis, Postgres and Elasticsearch

```bash
docker compose up -d
```

### 2. Backend

```bash
cd backend
npm install
# create backend/.env (see below)
npm run dev       # terminal 1 – API server on http://localhost:4000
npm run worker    # terminal 2 – BullMQ worker
```

Tables are created automatically on startup.

**`backend/.env`**

```env
PORT=4000
FRONTEND_URL=http://localhost:5173
DATABASE_URL=postgres://postgres:postgres@localhost:5432/scheduler
REDIS_URL=redis://localhost:6379
ES_URL=http://localhost:9200

WORKER_CONCURRENCY=5
MIN_DELAY_BETWEEN_SENDS_MS=2000
MAX_EMAILS_PER_HOUR_PER_SENDER=50

# comma-separated list of Ethereal accounts in user:pass format
SENDERS=user1@ethereal.email:pass1,user2@ethereal.email:pass2

SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
SLACK_REDIRECT_URI=https://<your-ngrok-url>/api/slack/callback
```

### 3. Frontend

```bash
cd frontend
npm install
# create frontend/.env
npm run dev       # http://localhost:5173
```

**`frontend/.env`**

```env
VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
VITE_API_URL=http://localhost:4000
```

### 4. Useful URLs

| URL | What |
|---|---|
| http://localhost:5173 | Dashboard |
| http://localhost:4000/admin/queues | Live BullMQ dashboard |
| http://localhost:4000/api/health | Health check |

---

## Setting up Ethereal Email

Ethereal is a fake SMTP service: emails are accepted but never delivered, and you can view them in the Ethereal inbox.

Generate an account (run twice for two senders):

```bash
cd backend
node -e "require('nodemailer').createTestAccount().then(a=>console.log(a.user+':'+a.pass))"
```

Paste the outputs into `SENDERS`, separated by a comma. After every send, the worker logs a **preview URL** where you can see the actual email.

## Setting up Google Login

1. Google Cloud Console → Google Auth Platform → configure consent screen (External) and add yourself as a test user.
2. Clients → Create client → Web application.
3. Authorized JavaScript origins: `http://localhost:5173` and `http://localhost`.
4. Copy the Client ID into `frontend/.env`.

## Setting up Slack

Slack requires an HTTPS redirect URL, so I used ngrok to expose the backend:

```bash
ngrok http 4000
```

1. api.slack.com/apps → Create app (blank).
2. Enable **Incoming Webhooks**.
3. OAuth & Permissions → add redirect URL `https://<ngrok-url>/api/slack/callback` and the `incoming-webhook` scope.
4. Copy Client ID / Secret into `backend/.env`.
5. In the dashboard, click **Connect Slack**, pick a channel and allow.

---

## Architecture

```
 React dashboard ──► Express API ──► Postgres (source of truth)
                         │      └──► Elasticsearch (search index)
                         ▼
                 BullMQ queue (Redis, delayed jobs)
                         │
                         ▼
                   BullMQ Worker ──► Redis rate-limit counters
                         │       └──► Slack webhook (on limit hit)
                         ▼
                  Ethereal SMTP (multiple senders)
```

### How scheduling works

1. `POST /api/emails/schedule` receives subject, body, recipients, start time, delay between emails and hourly limit.
2. For each recipient, the API:
   - picks a sender round-robin from `SENDERS`,
   - calculates `scheduledAt = startTime + index × gap` (the gap is the larger of "delay between emails" and `3600 / hourlyLimit` seconds, so a campaign never tries to exceed its own hourly limit),
   - inserts a row into Postgres with status `scheduled`,
   - adds a BullMQ **delayed job** with `delay = scheduledAt - now` and **`jobId = email.id`**,
   - indexes the email in Elasticsearch.
3. When the delay expires, the worker picks up the job and sends the email.

**No cron is used anywhere.** Timing is handled completely by BullMQ delayed jobs stored in Redis.

### How persistence on restart works

- **Jobs live in Redis**, not in memory. Redis runs with `--appendonly yes` and a Docker volume, so the queue survives Redis restarts too.
- **Postgres is the source of truth** for every email's status (`scheduled → sending → sent / failed`).
- If the API or worker stops, delayed jobs just stay in Redis. When the worker comes back, BullMQ moves every job whose time has passed to "waiting" and processes it. Future jobs keep their original timestamps, so nothing restarts from scratch.
- On startup, the worker resets emails stuck in `sending` (the worker crashed mid-send) back to `scheduled` so they are retried.

### Idempotency (no duplicate sends)

Three layers:

1. **`jobId = email.id`**: BullMQ ignores a second job with the same id, so an email can't be queued twice.
2. **Status check**: the worker skips any email whose status isn't `scheduled`.
3. **Atomic claim**: before sending, the worker runs
   `UPDATE emails SET status='sending' WHERE id=$1 AND status='scheduled' RETURNING id`.
   Only one worker can win this update, so even with high concurrency or multiple worker instances, an email is sent once.

### Rate limiting & concurrency

**Worker concurrency.** Configurable with `WORKER_CONCURRENCY` (default 5). All shared state (counters, email status) is in Redis/Postgres, so parallel jobs are safe.

**Minimum delay between sends.** I used BullMQ's built-in limiter: `limiter: { max: 1, duration: MIN_DELAY_BETWEEN_SENDS_MS }`. With the default `2000`, the worker sends **at most 1 email every 2 seconds**. Because the BullMQ limiter is stored in Redis, this holds across multiple worker processes too. The compose form also lets the user set a delay between emails, which spaces out the scheduled times.

**Emails per hour (per sender).** Configured by `MAX_EMAILS_PER_HOUR_PER_SENDER`.

- Each send does `INCR ratelimit:<sender>:<hourWindow>` in Redis (with a ~1h TTL). `INCR` is atomic, so the count is correct across any number of workers or instances. Nothing is counted in memory.
- If the count goes over the limit, the slot is given back (`DECR`) and the job is **not failed or dropped**. It's moved with `job.moveToDelayed()` to the **start of the next hour window**, plus a small offset from its original delay so the original order is mostly kept. The new time is also saved in Postgres so the dashboard shows it.
- Hour windows are computed as `floor(now / 1h)` in UTC.

**Slack notification on limit hit.**

- The first time a sender hits its limit in an hour (tracked with `SET ratelimit-notified:<sender>:<hour> NX`), the worker posts a message to the user's Slack channel via the webhook saved during OAuth. It fires once per sender per hour, not once per email, to avoid spam.
- If the user never connected Slack, the worker logs "Slack not connected" and moves on, without crashing.
- Connections are read from Postgres on every hit, so connecting, disconnecting and reconnecting take effect immediately without a restart or redeploy.

### Behavior under load (1000+ emails at the same time)

- All 1000 rows are inserted and all 1000 delayed jobs are created. Redis handles this easily.
- When they become due, the worker processes them with the configured concurrency, but the limiter lets through **1 send every 2 seconds** (~1800/hour max from throughput alone).
- Each sender can only send `MAX_EMAILS_PER_HOUR_PER_SENDER` per hour. For example, with 2 senders and a limit of 50, 100 go out in the first hour. The remaining 900 are moved to the next hour window, then the next, until everything is sent.
- Nothing is dropped, and the Slack alert tells the user it happened.

### Search (Elasticsearch)

Every email is indexed when it's scheduled and re-indexed when it's sent or fails. `GET /api/emails/search?userEmail=&q=` runs a fuzzy `multi_match` on recipient, subject and body, filtered by user. The search box on the dashboard uses this endpoint. Indexing is best-effort: if Elasticsearch is down, scheduling and sending still work.

---

## API

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/emails/schedule` | Schedule a campaign |
| GET | `/api/emails?userEmail=&type=scheduled\|sent` | List scheduled or sent emails |
| GET | `/api/emails/search?userEmail=&q=` | Elasticsearch search |
| GET | `/api/slack/connect?userEmail=` | Start Slack OAuth |
| GET | `/api/slack/callback` | Slack OAuth callback |
| GET | `/api/slack/status?userEmail=` | Is Slack connected? |
| POST | `/api/slack/disconnect` | Remove Slack connection |
| GET | `/admin/queues` | Bull Board dashboard |

---

## Features Implemented

### Backend
- ✅ Scheduling with BullMQ delayed jobs, no cron
- ✅ Postgres storage of all emails and statuses
- ✅ Persistence across restarts (Redis AOF + DB as source of truth + stuck-job recovery)
- ✅ Idempotency (jobId = emailId, status check, atomic DB claim)
- ✅ Multiple Ethereal senders (round-robin)
- ✅ Configurable worker concurrency
- ✅ Minimum delay between sends (BullMQ limiter, 2s default)
- ✅ Per-sender hourly rate limit with Redis counters, safe across workers
- ✅ Over-limit jobs rescheduled to the next hour (not dropped)
- ✅ Slack OAuth connect / disconnect and live notification on limit hit
- ✅ Elasticsearch indexing + search endpoint
- ✅ Live BullMQ dashboard (Bull Board)
- ✅ Retries with exponential backoff (3 attempts)

### Frontend
- ✅ Real Google OAuth login, with name, email and avatar in the header, and logout
- ✅ Dashboard with Scheduled / Sent tabs
- ✅ Compose modal: subject, body, CSV/TXT upload with detected email count, start time, delay, hourly limit
- ✅ Scheduled table (email, subject, scheduled time, status)
- ✅ Sent table (email, subject, sent time, sent/failed status, error on hover)
- ✅ Loading spinners, empty states, toast error messages
- ✅ Search box (Elasticsearch)
- ✅ Connect / Disconnect Slack button
- ✅ Auto-refresh every 5 seconds
- ✅ Reusable UI components and typed API layer

---

## Assumptions, Shortcuts & Trade-offs

- **Auth:** Google login happens on the frontend and the user's email is sent with each API call. There's no backend token verification or session. In production I'd verify the Google ID token on the server and use a session/JWT.
- **Hour windows are fixed UTC hours**, not a rolling 60 minutes. That's simpler and cheap in Redis, but a burst can happen at the boundary (e.g. 50 at 10:59 and 50 at 11:00).
- **The min-delay limiter is global** (1 send / 2s for the whole queue), not per sender. That's simpler and matches "provider throttling"; per-sender throttling would need separate queues or a custom limiter.
- **Order after a rate limit is "mostly" preserved**, not strictly: moved jobs keep a small offset from their original delay.
- **Stuck `sending` recovery** runs on worker startup and assumes one worker process. With many workers, this should use a timeout (e.g. "sending for more than 5 minutes") instead.
- **Slack uses the incoming-webhook scope** (one channel chosen at install) instead of a bot token. It's enough for notifications.
- **ngrok** is needed locally because Slack only accepts HTTPS redirect URLs.
- **Figma:** I followed the layout and flow (header with user info, tabs, compose, tables) but didn't match it pixel-perfect because of time.
- Not deployed. Everything runs locally with Docker.
