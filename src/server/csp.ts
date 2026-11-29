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
  // Styles are split by kind. Production no longer allows arbitrary inline
  // <style> elements: a stylesheet element must carry the per-request nonce,
  // so injected CSS (which could exfiltrate data through attribute selectors)
  // is rejected. The dev server injects HMR styles without a nonce, so the
  // relaxation below stays development-only.
  const styleDirectives = development
    ? ["style-src 'self' 'unsafe-inline'"]
    : [
        `style-src 'self' 'nonce-${nonce}'`,
        // The React `style` prop compiles to a style attribute, which cannot
        // carry a nonce. Attributes can set declarations but cannot execute
        // script, so this is the narrowest allowance available.
        "style-src-attr 'unsafe-inline'",
      ];
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Next.js and the map/chart libraries set inline style attributes.
    ...styleDirectives,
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
