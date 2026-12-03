import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    // Serve optimized variants from Vercel's cache for a day before re-fetching
    // an origin image — stored filenames are timestamped/random (effectively
    // immutable), so this dramatically cuts repeat fetches from Supabase.
    minimumCacheTTL: 60 * 60 * 24,
    // In development the optimizer would have to fetch Supabase from this
    // machine; let the browser load originals directly instead (production
    // keeps full optimization — that is where the egress savings happen).
    unoptimized: process.env.NODE_ENV === "development",
    // Seed branding and some uploads are SVG; allow them through the optimizer
    // (with a restrictive CSP so they cannot run scripts or fetch anything).
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline';",
  },
  serverExternalPackages: ["pg", "sharp"],
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
    // Zero client router caching for both dynamic and static/prefetched segments
    // so deleted products or storefronts vanish everywhere immediately.
    staleTimes: { dynamic: 0, static: 0 },
  },
};

export default nextConfig;
