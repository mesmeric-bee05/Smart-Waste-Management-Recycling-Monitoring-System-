import { createHash, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression cover for the invitation link that was verified by hand against the
 * live deployment: the link is single use, it never carries a role the invitee
 * can change, it stops working once redeemed or expired, and a bad token is
 * indistinguishable from a used one so the page cannot be used to discover
 * which addresses have pending invitations.
 */

const tx = {
  invitation: { findUnique: vi.fn(), updateMany: vi.fn() },
  user: { findUnique: vi.fn(), create: vi.fn() },
  auditLog: { create: vi.fn() },
};

const prismaMock = { invitation: { findUnique: vi.fn(), deleteMany: vi.fn() } };

vi.mock("@/server/db", () => ({
  prisma: prismaMock,
  tenantTransaction: <T>(operation: (client: typeof tx) => Promise<T>) => operation(tx),
}));

vi.mock("@/server/authorization", () => ({
  withActor: vi.fn(() => {
    throw new Error("Invitation redemption must not require a signed-in actor.");
  }),
}));

const { acceptInvitation, getInvitationPreview } = await import("@/server/services/invitations");

const TOKEN = randomBytes(32).toString("base64url");
const INVALID_LINK = "This invitation link is invalid, already used, or has expired.";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const future = new Date(Date.now() + 60_000);
const past = new Date(Date.now() - 60_000);
const invitation = {
  id: "invitation-1",
  organizationId: "org-1",
  email: "new.collector@example.com",
  fullName: "New Collector",
  role: "COLLECTOR" as const,
  expiresAt: future,
  acceptedAt: null as Date | null,
  organization: { name: "WasteOps Demo" },
};

const signUp = {
  token: TOKEN,
  fullName: "New Collector",
  password: "Correct-Horse-2026",
  confirmPassword: "Correct-Horse-2026",
};

beforeEach(() => {
  vi.clearAllMocks();
  tx.invitation.updateMany.mockResolvedValue({ count: 1 });
  tx.user.findUnique.mockResolvedValue(null);
  tx.user.create.mockResolvedValue({
    id: "user-1",
    email: invitation.email,
    fullName: "New Collector",
    role: "COLLECTOR",
  });
});

describe("invitation link preview", () => {
  it("ignores malformed tokens without touching the database", async () => {
    for (const bad of ["", "   ", "too-short", "x".repeat(129), 42, null, undefined]) {
      expect(await getInvitationPreview(bad)).toBeNull();
    }
    expect(prismaMock.invitation.findUnique).not.toHaveBeenCalled();
  });

  it("looks the invitation up by hash, never by the raw token", async () => {
    prismaMock.invitation.findUnique.mockResolvedValue(invitation);

    const preview = await getInvitationPreview(`  ${TOKEN}  `);

    expect(prismaMock.invitation.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashToken(TOKEN) } }),
    );
    expect(preview?.email).toBe(invitation.email);
  });

  it("hides invitations that are already redeemed or expired", async () => {
    prismaMock.invitation.findUnique.mockResolvedValueOnce({ ...invitation, acceptedAt: new Date() });
    expect(await getInvitationPreview(TOKEN)).toBeNull();

    prismaMock.invitation.findUnique.mockResolvedValueOnce({ ...invitation, expiresAt: past });
    expect(await getInvitationPreview(TOKEN)).toBeNull();
  });
});

describe("invitation redemption", () => {
  it("creates the invited account with the invited role and burns the link", async () => {
    tx.invitation.findUnique.mockResolvedValue(invitation);

    const user = await acceptInvitation(signUp);

    expect(user).toEqual({
      id: "user-1",
      email: invitation.email,
      fullName: "New Collector",
      role: "COLLECTOR",
    });
    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: invitation.organizationId,
          email: invitation.email,
          role: "COLLECTOR",
        }),
      }),
    );
    expect(tx.invitation.updateMany).toHaveBeenCalledWith({
      where: { id: invitation.id, acceptedAt: null },
      data: { acceptedAt: expect.any(Date) },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "invitation.accept", actorId: "user-1" }),
      }),
    );
  });

  it("refuses a link that was already redeemed", async () => {
    tx.invitation.findUnique.mockResolvedValue({ ...invitation, acceptedAt: new Date() });

    await expect(acceptInvitation(signUp)).rejects.toThrow(INVALID_LINK);
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it("refuses an expired link", async () => {
    tx.invitation.findUnique.mockResolvedValue({ ...invitation, expiresAt: past });

    await expect(acceptInvitation(signUp)).rejects.toThrow(INVALID_LINK);
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it("refuses a second redemption that loses the single-use claim", async () => {
    tx.invitation.findUnique.mockResolvedValue(invitation);
    tx.invitation.updateMany.mockResolvedValue({ count: 0 });

    await expect(acceptInvitation(signUp)).rejects.toThrow("This invitation was already used.");
  });

  it("reports an unknown token exactly like a used one", async () => {
    tx.invitation.findUnique.mockResolvedValue(null);

    await expect(acceptInvitation(signUp)).rejects.toThrow(INVALID_LINK);
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it("cannot choose its own role at sign-up", async () => {
    tx.invitation.findUnique.mockResolvedValue(invitation);

    await expect(acceptInvitation({ ...signUp, role: "ADMIN" })).rejects.toThrow();
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});
