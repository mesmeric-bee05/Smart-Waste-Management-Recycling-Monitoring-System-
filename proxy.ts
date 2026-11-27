import { NextRequest, NextResponse } from "next/server";
import { isHostAllowed, parseAllowedHosts } from "./src/server/allowed-hosts";
import { clientAddress } from "./src/server/client-address";
import { buildContentSecurityPolicy } from "./src/server/csp";
import { checkEdgeRateLimit, matchEdgeRateLimitRule } from "./src/server/edge-rate-limit";

// Preview hosts are only needed while developing inside an embedded preview.
const DEVELOPMENT_FRAME_ANCESTORS =
  "'self' https://*.agent37.app https://*.manus.computer https://*.freebuff.site";

// Optional deployment allowlist: a forged Host header must never reach Auth.js,
// because callback and redirect URLs are derived from it.
const ALLOWED_HOSTS = parseAllowedHosts(process.env.ALLOWED_HOSTS);

function applySecurityHeaders(response: NextResponse, policy?: string) {
  if (policy) response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export function proxy(request: NextRequest) {
  if (!isHostAllowed(request.headers.get("host"), ALLOWED_HOSTS)) {
    const rejected = new NextResponse(
      JSON.stringify({ error: "This hostname is not configured for this deployment." }),
      {
        status: 421,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      },
    );
    return applySecurityHeaders(rejected);
  }

  // Coarse per-instance barrier before the request reaches a route handler.
  // The shared (database-backed) limits inside the handlers remain authoritative.
  const rule = matchEdgeRateLimitRule(request.method, request.nextUrl.pathname);
  if (rule) {
    const decision = checkEdgeRateLimit(rule, clientAddress(request));
    if (!decision.allowed) {
      const limited = new NextResponse(
        JSON.stringify({ error: "Too many requests. Please wait a moment and try again." }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": String(decision.retryAfterSeconds),
          },
        },
      );
      return applySecurityHeaders(limited);
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const development = process.env.NODE_ENV !== "production";
  const frameAncestors =
    process.env.CSP_FRAME_ANCESTORS?.trim() || (development ? DEVELOPMENT_FRAME_ANCESTORS : "'self'");
  const policy = buildContentSecurityPolicy({ nonce, development, frameAncestors });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  return applySecurityHeaders(response, policy);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_next/hmr|_next/webpack-hmr|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|woff2?|ttf)$).*)",
  ],
};
