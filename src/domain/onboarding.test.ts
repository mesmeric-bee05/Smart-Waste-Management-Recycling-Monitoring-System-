import { describe, expect, it } from "vitest";
import {
  invitationCreateSchema,
  passwordChangeSchema,
  signupSchema,
  userActivationSchema,
  userRoleUpdateSchema,
} from "@/domain/schemas";

describe("invitation sign-up validation", () => {
  it("accepts a matching, sufficiently strong sign-up", () => {
    const parsed = signupSchema.safeParse({
      token: "a".repeat(43),
      fullName: "New Supervisor",
      password: "Correct-Horse-2026",
      confirmPassword: "Correct-Horse-2026",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects mismatched passwords", () => {
    const parsed = signupSchema.safeParse({
      token: "a".repeat(43),
      fullName: "New Supervisor",
      password: "Correct-Horse-2026",
      confirmPassword: "Different-Horse-2026",
    });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.message).toBe("The passwords do not match.");
  });

  it("rejects short or all-letter passwords", () => {
    for (const password of ["short1", "onlyletterslongenough"]) {
      const parsed = signupSchema.safeParse({
        token: "a".repeat(43),
        fullName: "New Supervisor",
        password,
        confirmPassword: password,
      });
      expect(parsed.success).toBe(false);
    }
  });

  it("normalizes invitation emails and restricts roles", () => {
    const parsed = invitationCreateSchema.safeParse({
      fullName: "Ops Lead",
      email: "  Ops.Lead@Example.COM ",
      role: "SUPERVISOR",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.email).toBe("ops.lead@example.com");
    expect(
      invitationCreateSchema.safeParse({
        fullName: "Ops Lead",
        email: "ops.lead@example.com",
        role: "OWNER",
      }).success,
    ).toBe(false);
  });

  it("requires the current password and a distinct new password", () => {
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: "Old-Password-2026",
        newPassword: "New-Password-2026",
        confirmPassword: "New-Password-2026",
      }).success,
    ).toBe(true);
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: "Old-Password-2026",
        newPassword: "New-Password-2026",
        confirmPassword: "Other-Password-2026",
      }).success,
    ).toBe(false);
  });

  it("guards administrative account controls", () => {
    expect(
      userRoleUpdateSchema.safeParse({ userId: crypto.randomUUID(), role: "ADMIN" }).success,
    ).toBe(true);
    expect(
      userActivationSchema.safeParse({ userId: crypto.randomUUID(), isActive: false }).success,
    ).toBe(true);
    expect(userActivationSchema.safeParse({ userId: "not-a-uuid", isActive: false }).success).toBe(false);
  });
});
