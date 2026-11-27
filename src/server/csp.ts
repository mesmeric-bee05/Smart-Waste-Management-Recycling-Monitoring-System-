export type ContentSecurityPolicyOptions = {
  nonce: string;
  development: boolean;
  frameAncestors: string;
};

/**
 * Builds the nonce-based Content-Security-Policy for HTML documents.
 * `strict-dynamic` lets the nonce-loaded Next.js runtime load its own chunks
 * without an origin allowlist or 'unsafe-inline' for scripts.
 */
export function buildContentSecurityPolicy({
  nonce,
  development,
  frameAncestors,
}: ContentSecurityPolicyOptions): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Next.js and the map/chart libraries inject inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org",
    "font-src 'self' data:",
    development
      ? "connect-src 'self' ws: wss: https://*.tile.openstreetmap.org"
      : "connect-src 'self' https://*.tile.openstreetmap.org",
    "media-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ];
  if (!development) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
