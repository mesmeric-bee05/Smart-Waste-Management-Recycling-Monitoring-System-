/**
 * Coarse, per-instance rate limiting that runs in the proxy (edge) layer before a
 * request reaches a route handler or a server action.
 *
 * This is deliberately dependency-free: the proxy cannot wait on PostgreSQL, so
 * this window lives in the process memory of each server instance. It is a cheap
 * first barrier for unauthenticated endpoints (credential stuffing, public intake
 * spam, export scraping); the authoritative, shared limits still live in
 * `src/server/rate-limit.ts` and are enforced inside the route handlers.
 *
 * Keys are an FNV-1a hash of scope + client address, so raw addresses are never
 * retained in memory.
 */

export type EdgeRateLimitRule = {
  scope: string;
  method: string;
  pattern: RegExp;
  maximum: number;
  windowMs: number;
};

const MINUTE = 60_000;
const MEMORY_CAPACITY = 10_000;

/**
 * Ordered list of protected endpoints. Sign-in and public intake match the
 * shared limits so a flood is dropped before Node and PostgreSQL are touched;
 * the export limit stays looser than the per-user check because the edge can
 * only key on an address (a shared office NAT must not lose its downloads).
 */
export const EDGE_RATE_LIMIT_RULES: readonly EdgeRateLimitRule[] = [
  {
    scope: "edge:auth",
    method: "POST",
    pattern: /^\/api\/auth\/(?:callback|signin|csrf|session)/,
    maximum: 12,
    windowMs: MINUTE,
  },
  {
    scope: "edge:intake",
    method: "POST",
    pattern: /^\/api\/requests\/?$/,
    maximum: 8,
    windowMs: MINUTE,
  },
  {
    scope: "edge:export",
    method: "GET",
    pattern: /^\/api\/reports\/export\/?$/,
    maximum: 30,
    windowMs: MINUTE,
  },
  {
    scope: "edge:bootstrap",
    method: "POST",
    pattern: /^\/api\/admin\/bootstrap\/?$/,
    maximum: 5,
    windowMs: MINUTE,
  },
];

type Window = { count: number; resetAt: number };

const windows = new Map<string, Window>();

/** Finds the rule that applies to a request, if any. */
export function matchEdgeRateLimitRule(method: string, pathname: string): EdgeRateLimitRule | null {
  const normalizedMethod = method.toUpperCase();
  for (const rule of EDGE_RATE_LIMIT_RULES) {
    if (rule.method === normalizedMethod && rule.pattern.test(pathname)) return rule;
  }
  return null;
}

/** Hashes a scope and address into a short, non-reversible bucket key. */
export function edgeBucketKey(scope: string, address: string): string {
  const input = `${scope}\u0000${address}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function prune(now: number) {
  if (windows.size < MEMORY_CAPACITY) return;
  for (const [key, window] of windows) if (window.resetAt <= now) windows.delete(key);
  if (windows.size >= MEMORY_CAPACITY) windows.clear();
}

export type EdgeRateLimitDecision = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Records a hit for the rule and reports whether the request may continue.
 * `now` is injectable so the window behaviour can be unit tested.
 */
export function checkEdgeRateLimit(
  rule: EdgeRateLimitRule,
  address: string,
  now = Date.now(),
): EdgeRateLimitDecision {
  prune(now);
  const key = edgeBucketKey(rule.scope, address);
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + rule.windowMs });
    return { allowed: true, remaining: rule.maximum - 1, retryAfterSeconds: 0 };
  }
  current.count += 1;
  if (current.count > rule.maximum) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, remaining: rule.maximum - current.count, retryAfterSeconds: 0 };
}

/** Test helper: clears in-process state between cases. */
export function resetEdgeRateLimitStateForTests() {
  windows.clear();
}
