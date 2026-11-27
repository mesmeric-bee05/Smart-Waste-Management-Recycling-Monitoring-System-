/**
 * Host header allowlist.
 *
 * Auth.js derives callback URLs from the request host, and a forged `Host`
 * header can point redirects at an attacker-controlled origin. Deployments can
 * set `ALLOWED_HOSTS` to the public hostname(s); the proxy then rejects any
 * request whose `Host` is not on the list with `421 Misdirected Request`.
 *
 * An empty allowlist disables the check, which keeps local development and
 * ephemeral preview hosts working. An entry also matches its subdomains, so
 * `example.com` allows `app.example.com` but not `example.com.evil.test`.
 */

/** Splits the comma-separated allowlist into normalized hostnames. */
export function parseAllowedHosts(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const hosts = raw
    .split(",")
    .map((entry) => normalizeHostname(entry))
    .filter((entry): entry is string => Boolean(entry));
  return [...new Set(hosts)];
}

/** Lowercases a hostname, drops any port and a trailing root dot. */
export function normalizeHostname(host: string): string {
  let value = host.trim().toLowerCase();
  if (value.startsWith("[")) {
    // IPv6 literal, optionally with a port: [::1]:3000
    const end = value.indexOf("]");
    if (end !== -1) value = value.slice(1, end);
  } else if (value.split(":").length === 2) {
    value = value.slice(0, value.indexOf(":"));
  }
  return value.replace(/\.+$/, "");
}

/** Reports whether a request host is allowed by the configured allowlist. */
export function isHostAllowed(
  hostHeader: string | null | undefined,
  allowedHosts: readonly string[],
): boolean {
  if (allowedHosts.length === 0) return true;
  if (!hostHeader) return false;
  const hostname = normalizeHostname(hostHeader);
  if (!hostname) return false;
  return allowedHosts.some((allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`));
}
