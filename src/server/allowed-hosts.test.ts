import { describe, expect, it } from "vitest";
import { isHostAllowed, normalizeHostname, parseAllowedHosts } from "./allowed-hosts";

describe("parseAllowedHosts", () => {
  it("normalizes case, ports, spaces and duplicates", () => {
    expect(parseAllowedHosts(" WasteOps.example.com:443 , app.example.com,wasteops.example.com ")).toEqual([
      "wasteops.example.com",
      "app.example.com",
    ]);
  });

  it("returns an empty list for blank input", () => {
    expect(parseAllowedHosts(undefined)).toEqual([]);
    expect(parseAllowedHosts("   ")).toEqual([]);
  });
});

describe("normalizeHostname", () => {
  it("strips ports and trailing dots", () => {
    expect(normalizeHostname("Example.COM:3000")).toBe("example.com");
    expect(normalizeHostname("example.com.")).toBe("example.com");
  });

  it("handles IPv6 literals", () => {
    expect(normalizeHostname("[::1]:3000")).toBe("::1");
  });
});

describe("isHostAllowed", () => {
  const allowed = parseAllowedHosts("wasteops.example.com");

  it("allows everything when no allowlist is configured", () => {
    expect(isHostAllowed("anything.test", [])).toBe(true);
    expect(isHostAllowed(null, [])).toBe(true);
  });

  it("allows the configured host and its subdomains", () => {
    expect(isHostAllowed("wasteops.example.com", allowed)).toBe(true);
    expect(isHostAllowed("app.wasteops.example.com:443", allowed)).toBe(true);
  });

  it("rejects look-alike, foreign and missing hosts", () => {
    expect(isHostAllowed("wasteops.example.com.evil.test", allowed)).toBe(false);
    expect(isHostAllowed("evil.test", allowed)).toBe(false);
    expect(isHostAllowed("notwasteops.example.com", allowed)).toBe(false);
    expect(isHostAllowed(null, allowed)).toBe(false);
    expect(isHostAllowed("", allowed)).toBe(false);
  });
});
