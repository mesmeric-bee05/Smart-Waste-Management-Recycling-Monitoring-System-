/**
 * Client address resolution shared by the proxy (edge) limiter and the
 * database-backed route limiter. Kept dependency-free so the proxy can import it
 * without pulling database code into its bundle.
 */

/**
 * Number of proxy hops that are trusted to append to X-Forwarded-For.
 * Set TRUSTED_PROXY_HOPS to the real ingress chain length; the default assumes one
 * proxy in front of the app. Values outside 0-10 are ignored.
 */
export function trustedProxyHops(): number {
  const parsed = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "1", 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 10 ? parsed : 1;
}

function normalizeAddress(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  const withoutPort = trimmed
    .replace(/^\[([0-9a-f:.]+)\](?::\d{1,5})?$/, "$1")
    .replace(/^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/, "$1");
  return /^[0-9a-f:.]{3,45}$/.test(withoutPort) ? withoutPort : null;
}

/**
 * Resolves the client address from proxy headers. Only the hop appended by the
 * nearest trusted proxy is used, so a client-supplied X-Forwarded-For prefix
 * cannot rotate the bucket.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    if (hops.length) {
      const index = Math.min(hops.length - 1, Math.max(0, hops.length - trustedProxyHops()));
      const address = normalizeAddress(hops[index] ?? "");
      if (address) return address;
    }
  }
  const realIp = normalizeAddress(request.headers.get("x-real-ip") ?? "");
  return realIp ?? "unknown";
}
