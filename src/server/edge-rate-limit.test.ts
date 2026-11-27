import { beforeEach, describe, expect, it } from "vitest";
import {
  checkEdgeRateLimit,
  edgeBucketKey,
  matchEdgeRateLimitRule,
  resetEdgeRateLimitStateForTests,
  type EdgeRateLimitRule,
} from "./edge-rate-limit";

const rule: EdgeRateLimitRule = {
  scope: "edge:test",
  method: "POST",
  pattern: /^\/api\/test\/?$/,
  maximum: 2,
  windowMs: 60_000,
};

beforeEach(() => resetEdgeRateLimitStateForTests());

describe("matchEdgeRateLimitRule", () => {
  it("matches protected endpoints by method and path", () => {
    expect(matchEdgeRateLimitRule("POST", "/api/auth/callback/credentials")?.scope).toBe("edge:auth");
    expect(matchEdgeRateLimitRule("POST", "/api/requests")?.scope).toBe("edge:intake");
    expect(matchEdgeRateLimitRule("GET", "/api/reports/export")?.scope).toBe("edge:export");
    expect(matchEdgeRateLimitRule("POST", "/api/admin/bootstrap")?.scope).toBe("edge:bootstrap");
  });

  it("keeps the configured ceilings aligned with the shared limits", () => {
    expect(matchEdgeRateLimitRule("POST", "/api/auth/callback/credentials")?.maximum).toBe(12);
    expect(matchEdgeRateLimitRule("POST", "/api/requests")?.maximum).toBe(8);
    expect(matchEdgeRateLimitRule("GET", "/api/reports/export")?.maximum).toBe(30);
    expect(matchEdgeRateLimitRule("POST", "/api/admin/bootstrap")?.maximum).toBe(5);
  });

  it("ignores unrelated routes and wrong methods", () => {
    expect(matchEdgeRateLimitRule("GET", "/dashboard")).toBeNull();
    expect(matchEdgeRateLimitRule("GET", "/api/requests")).toBeNull();
    expect(matchEdgeRateLimitRule("POST", "/api/reports/export")).toBeNull();
    expect(matchEdgeRateLimitRule("POST", "/api/health")).toBeNull();
  });
});

describe("checkEdgeRateLimit", () => {
  it("allows up to the maximum and then denies with a retry hint", () => {
    const now = 1_000_000;
    expect(checkEdgeRateLimit(rule, "198.51.100.7", now).allowed).toBe(true);
    expect(checkEdgeRateLimit(rule, "198.51.100.7", now).allowed).toBe(true);
    const denied = checkEdgeRateLimit(rule, "198.51.100.7", now);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBe(60);
  });

  it("keeps separate windows per address and per scope", () => {
    const now = 1_000_000;
    checkEdgeRateLimit(rule, "198.51.100.7", now);
    checkEdgeRateLimit(rule, "198.51.100.7", now);
    expect(checkEdgeRateLimit(rule, "198.51.100.7", now).allowed).toBe(false);
    expect(checkEdgeRateLimit(rule, "203.0.113.9", now).allowed).toBe(true);
    expect(checkEdgeRateLimit({ ...rule, scope: "edge:other" }, "198.51.100.7", now).allowed).toBe(true);
  });

  it("resets once the window has elapsed", () => {
    const now = 1_000_000;
    checkEdgeRateLimit(rule, "198.51.100.7", now);
    checkEdgeRateLimit(rule, "198.51.100.7", now);
    expect(checkEdgeRateLimit(rule, "198.51.100.7", now + 1).allowed).toBe(false);
    expect(checkEdgeRateLimit(rule, "198.51.100.7", now + 60_001).allowed).toBe(true);
  });

  it("never stores the raw address in the bucket key", () => {
    const key = edgeBucketKey("edge:test", "198.51.100.7");
    expect(key).toBe(edgeBucketKey("edge:test", "198.51.100.7"));
    expect(key).not.toContain("198.51.100.7");
    expect(edgeBucketKey("edge:test", "203.0.113.9")).not.toBe(key);
  });
});
