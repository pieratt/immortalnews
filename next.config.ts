import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // When this build was made, for IMMORTAL's footer.
  env: { IMMORTAL_BUILT: new Date().toISOString() },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // Keep Prisma out of per-route webpack bundles. Without this, large API
  // routes (e.g. artifact generate) can ship a stale generated client while
  // newer routes see the schema from `prisma generate`.
  serverExternalPackages: ['@prisma/client', 'prisma'],
  // Potluck's link cards are drawn on request in the site's own face,
  // read from /public: ship the font files with those functions.
  outputFileTracingIncludes: {
    '/potluck/**': ['./public/Relative Bold/**', './public/Relative Book/**'],
  },
  async rewrites() {
    return {
      beforeFiles: [
        // Public /wvrld is the house profile. Home lives at /wvrld/home
        // (middleware rewrite from /) so this URL is free.
        { source: '/wvrld', destination: '/wvrld/wvrld' },
      ],
    }
  },
  async redirects() {
    // The public maker surface was renamed from /things to Sand, then
    // parked under /wwwishyouwerehere when wvrld.com became the root site.
    return [
      {
        source: "/followsofia",
        destination: "/followsophia",
        permanent: false,
      },
      {
        source: "/soul",
        destination: "/followsophia",
        permanent: false,
      },
      {
        source: "/brewmaker",
        destination: "/drstrangeloop",
        permanent: false,
      },
      {
        source: "/mind",
        destination: "/drstrangeloop",
        permanent: false,
      },
      {
        source: "/beauty",
        destination: "/dienew",
        permanent: false,
      },
      {
        source: "/art",
        destination: "/dienew",
        permanent: false,
      },
      {
        source: "/things",
        destination: "/wwwishyouwerehere",
        permanent: false,
      },
      {
        source: "/things/:path*",
        destination: "/wwwishyouwerehere/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
