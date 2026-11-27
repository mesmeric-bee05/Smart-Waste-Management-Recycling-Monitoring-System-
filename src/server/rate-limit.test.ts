import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allowRequest,
  clientAddress,
  rateLimitKey,
  resetRateLimitStateForTests,
  trustedProxyHops,
} from "./rate-limit";

function requestWith(headers: Record<string, string>) {
  return new Request("https://wasteops.example/api/test", { method: "POST", headers });
}

describe("clientAddress", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the hop appended by the trusted proxy, not the client-supplied prefix", () => {
    const request = requestWith({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" });
    expect(clientAddress(request)).toBe("198.51.100.7");
  });

  it("ignores a spoofed left-hand value", () => {
    const request = requestWith({ "x-forwarded-for": "1.1.1.1, 198.51.100.7" });
    expect(clientAddress(request)).toBe("198.51.100.7");
  });

  it("honours a configured multi-hop ingress chain", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    const request = requestWith({ "x-forwarded-for": "203.0.113.9, 10.0.0.4, 10.0.0.5" });
    expect(clientAddress(request)).toBe("10.0.0.4");
  });

  it("falls back to x-real-ip and then to unknown", () => {
    expect(clientAddress(requestWith({ "x-real-ip": "198.51.100.7:443" }))).toBe("198.51.100.7");
    expect(clientAddress(requestWith({}))).toBe("unknown");
  });

  it("rejects unparseable values", () => {
    expect(clientAddress(requestWith({ "x-forwarded-for": "<script>" }))).toBe("unknown");
  });

  it("clamps an invalid hop configuration to the single-proxy default", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "99");
    expect(trustedProxyHops()).toBe(1);
  });
});

describe("allowRequest", () => {
  beforeEach(() => {
    resetRateLimitStateForTests();
    // Force the in-memory fallback so the suite never needs a database.
    vi.stubEnv("POSTGRES_DATABASE_URL", "");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("allows requests up to the ceiling and then denies", async () => {
    const request = requestWith({ "x-forwarded-for": "198.51.100.7" });
    expect(await allowRequest(request, "test", 3, 60_000)).toBe(true);
    expect(await allowRequest(request, "test", 3, 60_000)).toBe(true);
    expect(await allowRequest(request, "test", 3, 60_000)).toBe(true);
    expect(await allowRequest(request, "test", 3, 60_000)).toBe(false);
  });

  it("keeps buckets separate per scope and per client address", async () => {
    const first = requestWith({ "x-forwarded-for": "198.51.100.7" });
    const second = requestWith({ "x-forwarded-for": "203.0.113.9" });
    expect(await allowRequest(first, "scope-a", 1, 60_000)).toBe(true);
    expect(await allowRequest(first, "scope-b", 1, 60_000)).toBe(true);
    expect(await allowRequest(second, "scope-a", 1, 60_000)).toBe(true);
    expect(await allowRequest(first, "scope-a", 1, 60_000)).toBe(false);
  });

  it("never puts the raw address in the bucket key", () => {
    const key = rateLimitKey("login", "198.51.100.7");
    expect(key).toHaveLength(40);
    expect(key).not.toContain("198.51.100.7");
  });

  it("starts a fresh window after expiry", async () => {
    // Control the clock instead of sleeping: a 1 ms window with real timers can
    // expire between two calls on a loaded machine and make this test flaky.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
      const request = requestWith({ "x-forwarded-for": "198.51.100.7" });
      expect(await allowRequest(request, "window", 1, 1_000)).toBe(true);
      expect(await allowRequest(request, "window", 1, 1_000)).toBe(false);
      vi.setSystemTime(new Date("2026-01-01T00:00:02.000Z"));
      expect(await allowRequest(request, "window", 1, 1_000)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
