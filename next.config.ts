import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "accelerometer=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-site" },
  { key: "Origin-Agent-Cluster", value: "?1" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

// Extra origins allowed to load the dev server (preview proxy hostnames).
// Production has no need for this list; it only affects `next dev`.
const extraDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// The dev preview tunnel forwards `x-forwarded-host` as an internal address, so
// Next.js rejects Server Actions unless the browser origin is explicitly
// allowed. Only apply this in development: a production deployment pins
// AUTH_URL and forwards the real Host header, so the built-in same-origin
// check must stay strict there.
const devServerActions =
  process.env.NODE_ENV === "production"
    ? undefined
    : {
        allowedOrigins: [
          "localhost:3000",
          "127.0.0.1:3000",
          "*.freebuff.site",
          "*.agent37.app",
          ...extraDevOrigins,
        ],
      };

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ["localhost", "127.0.0.1", "*.freebuff.site", "*.agent37.app", ...extraDevOrigins],
  experimental: { serverActions: devServerActions },
  output: "standalone",
  serverExternalPackages: ["argon2", "@prisma/client", "@prisma/adapter-pg", "pg", "nodemailer"],
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
