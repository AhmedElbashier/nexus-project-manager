/**
 * Prisma 7 configuration file.
 *
 * In Prisma 7, datasource `url` / `directUrl` were removed from schema.prisma.
 * Connection strings are now supplied here:
 *
 *  datasource.url  →  DIRECT_URL (port 5432, plain Postgres)
 *                     Used by `prisma migrate deploy` and `prisma db push`.
 *                     These commands need a persistent session that PgBouncer
 *                     transaction mode cannot provide.
 *
 *  Runtime PrismaClient  →  DATABASE_URL (port 6543, PgBouncer Transaction Pooler)
 *                           Configured in src/lib/db.ts via PrismaPg adapter.
 *
 * NOTE: Prisma CLI auto-loads `.env` but NOT `.env.local`.
 * We load `.env.local` explicitly so the same file used by Next.js dev works here too.
 */

import { defineConfig } from 'prisma/config';
import { config }       from 'dotenv';
import { resolve }      from 'path';

// Load .env.local first (Next.js convention), then .env as fallback.
config({ path: resolve(process.cwd(), '.env.local') });
config({ path: resolve(process.cwd(), '.env') });

export default defineConfig({
  schema: 'prisma/schema.prisma',

  datasource: {
    url: process.env.DIRECT_URL,
  },

  migrations: {
    seed: 'ts-node -P tsconfig.seed.json prisma/seed.ts',
  },
});
