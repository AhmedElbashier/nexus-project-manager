/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Nexus — Production-hardened PrismaClient for Vercel + Supabase (Prisma 7)
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Prisma 7 removed datasource `url` / `directUrl` from schema.prisma.
 * Connection strings are now provided via a driver adapter:
 *
 *  DATABASE_URL  → Transaction Pooler  (port 6543, PgBouncer)
 *                  Used at *runtime* by Vercel serverless functions.
 *                  max:1 on the Pool keeps total connections predictable:
 *                    total = concurrent_invocations × 1
 *
 *  DIRECT_URL    → Direct Connection   (port 5432, plain Postgres)
 *                  Used only by `prisma migrate deploy` / `prisma db push`,
 *                  configured in prisma.config.ts.
 *
 * WHY the globalThis singleton?
 * ──────────────────────────────
 * Next.js HMR re-evaluates every module on save during `next dev`.
 * Without the singleton guard, each save creates a new PrismaClient and leaks
 * open connections.  In production each Vercel function instance is isolated,
 * so the singleton simply means "one client per cold-start".
 */

import { PrismaClient } from '@prisma/client';
import { PrismaPg }     from '@prisma/adapter-pg';

// ─── Type augmentation ────────────────────────────────────────────────────────

declare global {
  // eslint-disable-next-line no-var
  var __nexus_prisma: PrismaClient | undefined;
}

// ─── Log levels ───────────────────────────────────────────────────────────────

type PrismaLogLevel = 'query' | 'info' | 'warn' | 'error';

function getLogLevels(): PrismaLogLevel[] {
  if (process.env.NODE_ENV === 'development') return ['warn', 'error'];
  if (process.env.PRISMA_DEBUG === 'true') return ['query', 'warn', 'error'];
  return ['error'];
}

// ─── Factory ──────────────────────────────────────────────────────────────────

function createPrismaClient(): PrismaClient {
  // PrismaPg accepts a PoolConfig directly — avoids @types/pg version conflicts
  // between the top-level package and @prisma/adapter-pg's bundled types.
  // max:1 keeps total_connections = concurrent_invocations × 1 in serverless.
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 1,
  });

  return new PrismaClient({
    adapter,
    log: getLogLevels(),
  });
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const db: PrismaClient =
  globalThis.__nexus_prisma ?? createPrismaClient();

// In non-production environments, persist the instance across HMR reloads.
if (process.env.NODE_ENV !== 'production') {
  globalThis.__nexus_prisma = db;
}

// ─── Graceful shutdown ────────────────────────────────────────────────────────
// Vercel functions terminate abruptly, but local dev servers send SIGTERM.
// Disconnecting cleanly returns connections to the pool.

if (process.env.NODE_ENV !== 'production') {
  process.on('beforeExit', async () => {
    await db.$disconnect();
  });
}
