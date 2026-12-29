import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://telegram.org; worker-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https:; frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com; frame-ancestors 'self' https://web.telegram.org https://*.telegram.org; object-src 'none'; base-uri 'self';",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  cacheMaxMemorySize: 8 * 1024 * 1024,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    root: process.cwd(),
  },
  output: "standalone",
  outputFileTracingIncludes: {
    "/api/projects/[id]/export/r": ["./scripts/write_rds.py"],
    "/api/studies/[id]/export/r": ["./scripts/write_rds.py"],
    "/api/studies/[id]/export/spss": ["./scripts/write_spss.py"],
  },
  serverExternalPackages: ["fayda-decoder"],
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve = config.resolve || {};
      config.resolve.fallback = {
        ...config.resolve.fallback,
        module: false,
        fs: false,
        "fs/promises": false,
        url: false,
        dns: false,
        "node:dns/promises": false,
        "node:https": false,
        "node:zlib": false,
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/workers/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self' https://cdn.jsdelivr.net; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob: https://cdn.jsdelivr.net; connect-src 'self' https: blob: data:;",
          },
          {
            key: "Cache-Control",
            value: "no-store, must-revalidate",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        destination: "https://tinat.et/:path*",
        permanent: true,
        has: [
          {
            type: "header",
            key: "x-forwarded-proto",
            value: "http",
          },
        ],
      },
      ...["www.tinat.et", "tinat.org", "www.tinat.org", "tinat.app.aletcloud.com"].map(
        (host) => ({
          source: "/:path*",
          destination: "https://tinat.et/:path*",
          permanent: true,
          has: [{ type: "host" as const, value: host }],
        })
      ),
      {
        source: "/api/auth/admin/studies/:id/status",
        destination: "/api/admin/studies/:id/status",
        permanent: false,
      },
      {
        source: "/api/auth/studies",
        destination: "/api/studies",
        permanent: false,
      },
      {
        source: "/api/auth/studies/:path*",
        destination: "/api/studies/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
