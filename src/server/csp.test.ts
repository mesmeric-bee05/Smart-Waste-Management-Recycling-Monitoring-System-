import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy } from "./csp";

describe("buildContentSecurityPolicy", () => {
  const production = buildContentSecurityPolicy({
    nonce: "abc123",
    development: false,
    frameAncestors: "'self'",
  });

  it("locks down plugin, frame and base URLs", () => {
    expect(production).toContain("object-src 'none'");
    expect(production).toContain("frame-src 'none'");
    expect(production).toContain("base-uri 'self'");
    expect(production).toContain("form-action 'self'");
    expect(production).toContain("frame-ancestors 'self'");
  });

  it("uses a nonce with strict-dynamic and no unsafe script allowances in production", () => {
    expect(production).toContain("'nonce-abc123'");
    expect(production).toContain("'strict-dynamic'");
    expect(production).not.toContain("'unsafe-eval'");
    expect(production).toContain("upgrade-insecure-requests");
  });

  it("never allows inline style elements in production", () => {
    expect(production).not.toMatch(/(?:^|;\s*)style-src [^;]*'unsafe-inline'/);
    expect(production).toContain(`style-src 'self' 'nonce-abc123'`);
    expect(production).toContain("style-src-attr 'unsafe-inline'");
  });

  it("keeps the nonce off style attributes and off stylesheets in development", () => {
    const development = buildContentSecurityPolicy({
      nonce: "abc123",
      development: true,
      frameAncestors: "'self'",
    });
    expect(development).toContain("style-src 'self' 'unsafe-inline'");
    expect(development).not.toContain("style-src-attr");
  });

  it("only relaxes for development", () => {
    const development = buildContentSecurityPolicy({
      nonce: "abc123",
      development: true,
      frameAncestors: "'self' https://*.freebuff.site",
    });
    expect(development).toContain("'unsafe-eval'");
    expect(development).toContain("ws: wss:");
    expect(development).not.toContain("upgrade-insecure-requests");
    expect(development).toContain("frame-ancestors 'self' https://*.freebuff.site");
  });
});
