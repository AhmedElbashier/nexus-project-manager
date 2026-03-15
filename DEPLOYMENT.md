# Nexus — Vercel + Supabase Deployment Guide

Complete checklist for taking Nexus from `git push` to production.

---

## 1 · The Connection-Pooling Problem (read this first)

Vercel runs your code as **stateless serverless functions**.
Every request can land in a different function instance, and each instance has no shared memory with the others.

A vanilla Postgres driver opens a new TCP connection per instance and keeps it alive.
Under traffic this exhausts Supabase's `max_connections` limit (typically 60–100 on the free tier) in seconds.

**The solution is two URLs working together:**

```
DATABASE_URL   →  Supabase Transaction Pooler (PgBouncer, port 6543)
                  Runtime traffic.  Connections are returned to the pool
                  after every transaction, so 200 concurrent functions
                  share ~10 real Postgres connections.
                  Required suffix: ?pgbouncer=true&connection_limit=1

DIRECT_URL     →  Supabase Direct Connection (port 5432)
                  Migration-time only (prisma migrate deploy / db push).
                  DDL statements need a persistent session that PgBouncer
                  transaction mode cannot provide.
```

`prisma/schema.prisma` already declares both:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")   // pooler at runtime
  directUrl = env("DIRECT_URL")     // direct for migrations
}
```

`src/lib/db.ts` uses the singleton pattern so you get exactly one
PrismaClient instance per function cold-start (not one per request).

---

## 2 · Supabase Setup

### 2a · Create your project

1. Go to [supabase.com](https://supabase.com) → **New project**
2. Choose a region **close to your Vercel region** (latency matters)
   Vercel default region = `iad1` (US East) → choose Supabase **US East (N. Virginia)**

### 2b · Copy the two connection strings

| What | Where in Supabase Dashboard | Port |
|---|---|---|
| `DATABASE_URL` | Project Settings → Database → **Connection Pooling** → Mode: **Transaction** | **6543** |
| `DIRECT_URL` | Project Settings → Database → **Connection String** → **URI** | **5432** |

After copying `DATABASE_URL`, append:

```
?pgbouncer=true&connection_limit=1
```

Final `DATABASE_URL` format:
```
postgresql://postgres.PROJECTREF:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1
```

Final `DIRECT_URL` format:
```
postgresql://postgres.PROJECTREF:PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres
```

---

## 3 · Pusher Setup

1. [pusher.com](https://pusher.com) → **Create App** → choose **Channels**
2. Choose same region as Vercel/Supabase (e.g. `us2`)
3. Dashboard → **App Settings** → enable **"Client Events"**
   *(required for typing indicators — `client-typing-start/stop`)*
4. Copy from **App Keys**:
   - `app_id` → `PUSHER_APP_ID`
   - `key` → `NEXT_PUBLIC_PUSHER_KEY`
   - `secret` → `PUSHER_SECRET`
   - `cluster` → `NEXT_PUBLIC_PUSHER_CLUSTER`

### Pusher Webhook (optional — for future Pusher-triggered server events)

If you add a `/api/pusher/webhook` route later:

1. Pusher Dashboard → **Webhooks** → **Add**
2. URL: `https://YOUR-DOMAIN.vercel.app/api/pusher/webhook`
3. Events to subscribe: `channel_occupied`, `channel_vacated`, `member_added`, `member_removed`

The **Presence auth** endpoint is already wired:
`NEXT_PUBLIC_APP_URL/api/pusher/auth` — no Pusher dashboard config needed for this.

---

## 4 · Clerk Setup

1. [clerk.com](https://clerk.com) → **Create Application**
2. Enable **Email + Password** (+ any social providers you want)
3. Copy from **Dashboard → API Keys**:
   - Publishable key → `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - Secret key → `CLERK_SECRET_KEY`

### After first Vercel deploy

1. Clerk Dashboard → **Your App → Settings → Domains**
2. Add: `https://your-app.vercel.app` to **Allowed origins**
3. If you use Preview deployments, also add: `https://*.vercel.app`

---

## 5 · Gemini AI Setup

1. Go to [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)
2. **Create API key** → select a Google Cloud project
3. Copy the key → `GEMINI_API_KEY`

> Free tier: 15 requests/minute, 1 million tokens/day.
> For production volume, enable billing in Google Cloud Console.

---

## 6 · Environment Variables Checklist

Add every variable below in:
**Vercel Dashboard → Your Project → Settings → Environment Variables**

Set the **Environment** scope to `Production` for each.
For staging/preview deploys, also add them to `Preview`.

### Required — will crash on missing

| Variable | Scope | Description |
|---|---|---|
| `DATABASE_URL` | Server | Supabase Transaction Pooler URL (port 6543, `?pgbouncer=true&connection_limit=1`) |
| `DIRECT_URL` | Server | Supabase Direct Connection URL (port 5432, no extra params) |
| `PUSHER_APP_ID` | Server | Pusher app ID (server-side only) |
| `NEXT_PUBLIC_PUSHER_KEY` | Client + Server | Pusher publishable key |
| `PUSHER_SECRET` | Server | Pusher secret key |
| `NEXT_PUBLIC_PUSHER_CLUSTER` | Client + Server | Pusher cluster code (e.g. `us2`) |
| `GEMINI_API_KEY` | Server | Google Gemini API key |
| `NEXT_PUBLIC_APP_URL` | Client + Server | Your production URL (`https://your-app.vercel.app`) |

### Required for auth (when you wire Clerk)

| Variable | Scope | Description |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Client + Server | Clerk publishable key |
| `CLERK_SECRET_KEY` | Server | Clerk secret key |

### Optional

| Variable | Scope | Default | Description |
|---|---|---|---|
| `PRISMA_DEBUG` | Server | `false` | Set to `"true"` to log all SQL queries |
| `LOGTAIL_SOURCE_TOKEN` | Server | — | Logtail ingest token for structured logs |
| `PLAYWRIGHT_BASE_URL` | CI only | `http://localhost:3000` | E2E test target URL |

---

## 7 · Vercel Deploy Steps

### First deploy

```bash
# 1. Install Vercel CLI
npm i -g vercel

# 2. Link project
vercel link

# 3. Push env vars from .env to Vercel (one-time convenience)
#    Review the output — never push secrets you don't intend to share
vercel env pull            # pulls Vercel env back to .env.local (safe)

# 4. Deploy to preview
vercel

# 5. Deploy to production
vercel --prod
```

Or: import from GitHub at [vercel.com/new](https://vercel.com/new).
Vercel auto-detects Next.js and runs the correct build command.

### Build command Vercel will use

```
prisma generate && next build
```

This is set in `package.json → scripts.build`.
Prisma also runs via `postinstall` — both hooks ensure the generated client is always present.

### Run migrations after deploy

Vercel does **not** run migrations automatically.
Run this once from your local machine (or in CI) after each schema change:

```bash
# Uses DIRECT_URL internally (set in schema.prisma directUrl field)
npx prisma migrate deploy
```

Or add a one-shot GitHub Actions step:

```yaml
- name: Run DB migrations
  run: npx prisma migrate deploy
  env:
    DIRECT_URL: ${{ secrets.DIRECT_URL }}
    DATABASE_URL: ${{ secrets.DATABASE_URL }}
```

---

## 8 · Webhook URL Mapping

| Service | Callback URL | Notes |
|---|---|---|
| Pusher Presence auth | `https://YOUR-DOMAIN/api/pusher/auth` | Already implemented — Pusher calls this when a client subscribes to a presence channel |
| Pusher Webhooks (optional) | `https://YOUR-DOMAIN/api/pusher/webhook` | Add a route handler if you need server-side member events |
| Clerk Webhooks (optional) | `https://YOUR-DOMAIN/api/clerk/webhook` | Use to sync Clerk user records to the `users` table on sign-up |
| Stripe Webhooks (if added) | `https://YOUR-DOMAIN/api/stripe/webhook` | Raw body required — add `export const config = { api: { bodyParser: false } }` to the route |

### Replacing the demo auth stub

All Server Actions currently call `getDemoUserId()` which returns the first user in the database.
To wire real Clerk auth, replace that function in `src/actions/task-actions.ts`:

```typescript
// BEFORE (demo)
async function getDemoUserId(): Promise<string> {
  const user = await db.user.findFirst();
  return user?.id ?? 'unknown';
}

// AFTER (Clerk — add @clerk/nextjs to dependencies first)
import { auth } from '@clerk/nextjs/server';

async function getAuthenticatedUserId(): Promise<string> {
  const { userId: clerkId } = await auth();
  if (!clerkId) throw new Error('Unauthenticated');

  const user = await db.user.findUniqueOrThrow({ where: { clerkId } });
  return user.id;
}
```

---

## 9 · Connection Limits by Supabase Plan

| Plan | Direct max_connections | Pooler max clients |
|---|---|---|
| Free | 60 | 200 |
| Pro | 200 | 1 000 |
| Team / Enterprise | Custom | Custom |

With `connection_limit=1` in `DATABASE_URL`, the formula for safety is:

```
required_connections = peak_concurrent_vercel_functions × 1
```

On Vercel's Hobby plan, functions are limited to 10 concurrent executions, so you need at most **10 Postgres connections** — well within Supabase Free tier limits.

---

## 10 · Vercel Function Timeouts

Default limits (Hobby):

| Function type | Default timeout | Max |
|---|---|---|
| Serverless | 10 s | 60 s |
| Edge | 30 s | 30 s |

`vercel.json` in this repo sets:

```json
{
  "functions": {
    "src/app/api/**": { "maxDuration": 30 },
    "src/app/**":     { "maxDuration": 15 }
  }
}
```

Gemini API calls (summarisation, magic input) typically take 2–5 s.
If you hit timeouts, upgrade to Vercel Pro (60 s max).

---

## 11 · Post-Deploy Smoke Test

After deploying, verify each system in order:

```
[ ] Page loads at https://your-app.vercel.app
[ ] Kanban columns and tasks render (database connected)
[ ] Open a task → TaskSheet slides in (client-side render OK)
[ ] Edit description → "Saving…" appears then disappears (Server Action OK)
[ ] Drag a task → it moves (DnD + optimistic update OK)
[ ] Open two browser tabs → drag in one → updates in the other (Pusher OK)
[ ] Presence avatars appear in the header (Pusher Presence OK)
[ ] Click "✦ Magic Input" → type a task → click "Parse with AI" (Gemini OK)
[ ] Check Vercel Function Logs for any errors
[ ] Check Supabase Dashboard → Database → Connections (pool usage normal)
```

---

## 12 · Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `PrismaClientInitializationError` | Missing `DATABASE_URL` on Vercel | Add the variable in Vercel → Environment Variables → redeploy |
| `prepared statement already exists` | Using direct connection (port 5432) at runtime instead of pooler | Switch to port 6543 URL with `?pgbouncer=true` |
| `too many connections` | `connection_limit` not set | Append `&connection_limit=1` to `DATABASE_URL` |
| `Cannot find module '@prisma/client'` | `postinstall` didn't run | Verify `"postinstall": "prisma generate"` in `package.json` |
| Pusher Presence shows 0 members | Auth endpoint not reachable | Check `/api/pusher/auth` returns 200; verify `PUSHER_APP_ID`, `PUSHER_SECRET` |
| Gemini returns 403 | API key invalid or quota exceeded | Re-check `GEMINI_API_KEY` in Vercel; check Google Cloud console quota |
| Clerk redirect loop | Domain not added to Clerk allowlist | Clerk Dashboard → Settings → Domains → add your Vercel URL |
| `prisma migrate deploy` fails | Using pooler URL (PgBouncer blocks DDL) | Ensure `DIRECT_URL` is set; `schema.prisma` uses it via `directUrl` |
