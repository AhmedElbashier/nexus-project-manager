import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ── React Compiler (Next.js 15 experimental) ────────────────────────────────
  reactCompiler: true,

  // ── Prisma on Vercel ────────────────────────────────────────────────────────
  // Tell Next.js to treat these packages as server-side only and skip bundling
  // them into the Edge or client bundles.  Prisma uses native binaries that
  // cannot be bundled by webpack/turbopack.
  serverExternalPackages: ['@prisma/client', 'prisma'],

  // ── Image domains (add your CDN / avatar host here) ────────────────────────
  images: {
    remotePatterns: [
      {
        // DiceBear avatars used in seed data
        protocol: 'https',
        hostname: 'api.dicebear.com',
      },
    ],
  },

  // ── Vercel security headers ─────────────────────────────────────────────────
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
