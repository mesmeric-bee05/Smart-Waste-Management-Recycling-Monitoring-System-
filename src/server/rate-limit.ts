import { createHash } from "node:crypto";
import { clientAddress, trustedProxyHops } from "./client-address";

export { clientAddress, trustedProxyHops };

/**
 * Fixed-window rate limiting shared through PostgreSQL, with a bounded in-memory
 * fallback for single-process development and test runs.
 *
 * Design notes:
 * - The counter table is created lazily so no migration is required; a deployment
 *   role without DDL rights simply falls back to the in-process limiter.
 * - When the shared store errors, it is disabled for a short cooldown so a broken
 *   database does not add a connection timeout to every request.
 * - Buckets are keyed by a hash of scope + client address and never store raw IPs.
 */

const DEFAULT_MAXIMUM = 8;
const DEFAULT_WINDOW_MS = 60_000;
const MEMORY_CAPACITY = 20_000;
const SHARED_COOLDOWN_MS = 30_000;
const RATE_LIMIT_TABLE = "rate_limit_bucket";

type Bucket = { count: number; resetAt: number };
type SharedStore = { increment(key: string, windowMs: number): Promise<number> };

const memoryBuckets = new Map<string, Bucket>();
let sharedStore: Promise<SharedStore | null> | null = null;
let sharedCoolingUntil = 0;

export function rateLimitKey(scope: string, address: string): string {
  return createHash("sha256").update(`${scope}\u0000${address}`).digest("hex").slice(0, 40);
}

function memoryIncrement(key: string, windowMs: number): number {
  const now = Date.now();
  if (memoryBuckets.size >= MEMORY_CAPACITY) {
    for (const [bucketKey, bucket] of memoryBuckets)
      if (bucket.resetAt <= now) memoryBuckets.delete(bucketKey);
    if (memoryBuckets.size >= MEMORY_CAPACITY) memoryBuckets.clear();
  }
  const current = memoryBuckets.get(key);
  if (!current || current.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return 1;
  }
  current.count += 1;
  return current.count;
}

async function loadSharedStore(): Promise<SharedStore | null> {
  const connectionString = process.env.POSTGRES_DATABASE_URL;
  if (!connectionString) return null;
  try {
    const [{ prisma }, { getPostgresSchema }] = await Promise.all([
      import("@/server/db"),
      import("@/server/postgres-schema"),
    ]);
    const schema = getPostgresSchema(connectionString);
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(schema)) return null;
    const table = `"${schema}"."${RATE_LIMIT_TABLE}"`;
    // Check before attempting DDL: the least-privilege runtime role is deliberately
    // denied CREATE on the schema, and a failed statement would be logged as an
    // error on every cold start. The migration creates the table up front.
    const existing = await prisma.$queryRawUnsafe<Array<{ present: string | null }>>(
      `SELECT to_regclass('${schema}.${RATE_LIMIT_TABLE}')::text AS present`,
    );
    if (!existing[0]?.present) {
      try {
        await prisma.$executeRawUnsafe(
          `CREATE TABLE IF NOT EXISTS ${table} (` +
            `"key" text PRIMARY KEY, "count" integer NOT NULL, "reset_at" timestamptz NOT NULL)`,
        );
      } catch {
        // No DDL rights and no table (for example a fresh database): fall back to
        // the in-process limiter rather than failing requests.
        return null;
      }
    }
    return {
      async increment(key, windowMs) {
        const rows = await prisma.$queryRawUnsafe<Array<{ count: number }>>(
          `INSERT INTO ${table} AS bucket ("key", "count", "reset_at")
           VALUES ($1, 1, now() + ($2::bigint * interval '1 millisecond'))
           ON CONFLICT ("key") DO UPDATE SET
             "count" = CASE WHEN bucket."reset_at" <= now() THEN 1 ELSE bucket."count" + 1 END,
             "reset_at" = CASE WHEN bucket."reset_at" <= now() THEN EXCLUDED."reset_at" ELSE bucket."reset_at" END
           RETURNING bucket."count" AS "count"`,
          key,
          windowMs,
        );
        const count = rows[0]?.count;
        if (typeof count !== "number") throw new Error("rate limit counter unavailable");
        // Opportunistic cleanup of expired rows; failures must never block a request.
        if (Math.random() < 0.01) {
          void prisma
            .$executeRawUnsafe(`DELETE FROM ${table} WHERE "reset_at" < now() - interval '1 hour'`)
            .catch(() => undefined);
        }
        return count;
      },
    };
  } catch {
    return null;
  }
}

/**
 * Returns true when the request is within its limit. Callers must await this and
 * fail closed (deny) when it returns false.
 */
export async function allowRequest(
  request: Request,
  scope: string,
  maximum = DEFAULT_MAXIMUM,
  windowMs = DEFAULT_WINDOW_MS,
): Promise<boolean> {
  const key = rateLimitKey(scope, clientAddress(request));
  if (Date.now() >= sharedCoolingUntil) {
    sharedStore ??= loadSharedStore();
    const store = await sharedStore;
    if (store) {
      try {
        return (await store.increment(key, windowMs)) <= maximum;
      } catch {
        sharedCoolingUntil = Date.now() + SHARED_COOLDOWN_MS;
        sharedStore = null;
      }
    }
  }
  return memoryIncrement(key, windowMs) <= maximum;
}

/** Test helper: clears in-process state between cases. */
export function resetRateLimitStateForTests() {
  memoryBuckets.clear();
  sharedStore = null;
  sharedCoolingUntil = 0;
}
