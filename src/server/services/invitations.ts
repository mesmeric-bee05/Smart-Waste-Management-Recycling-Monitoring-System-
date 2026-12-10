import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { invitationCreateSchema, signupSchema } from "@/domain/schemas";
import { prisma, tenantTransaction } from "@/server/db";
import { withActor } from "@/server/authorization";
import { writeAudit } from "@/server/audit";
import { runAsSystem } from "@/server/tenant-context";
import { UserFacingError } from "@/server/user-facing-error";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeToken(token: unknown) {
  if (typeof token !== "string") return null;
  const trimmed = token.trim();
  if (trimmed.length < 20 || trimmed.length > 128) return null;
  return trimmed;
}

/** Creates a single-use invitation and returns the raw token exactly once. */
export async function createInvitation(raw: unknown) {
  return withActor(["ADMIN"], async (actor) => {
    const input = invitationCreateSchema.parse(raw);
    const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) throw new UserFacingError("An account with this email already exists.");
    const token = randomBytes(32).toString("base64url");
    const invitation = await tenantTransaction(async (tx) => {
      await tx.invitation.deleteMany({
        where: { organizationId: actor.organizationId, email: input.email, acceptedAt: null },
      });
      const created = await tx.invitation.create({
        data: {
          organizationId: actor.organizationId,
          fullName: input.fullName,
          email: input.email,
          role: input.role,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
          createdById: actor.id,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          expiresAt: true,
          organization: { select: { name: true } },
          createdBy: { select: { fullName: true } },
        },
      });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "invitation.create",
        entityType: "Invitation",
        entityId: created.id,
        metadata: { role: created.role },
      });
      return created;
    });
    return {
      id: invitation.id,
      email: invitation.email,
      fullName: invitation.fullName,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      organizationName: invitation.organization.name,
      inviterName: invitation.createdBy.fullName,
      token,
    };
  });
}

/** Resolves a raw token to a pending invitation without exposing the stored hash. */
export async function getInvitationPreview(rawToken: unknown) {
  const token = normalizeToken(rawToken);
  if (!token) return null;
  // Redemption is authorised by the single-use token, not by a session, so the
  // invitation is resolved on the trusted system path.
  const invitation = await runAsSystem(() =>
    prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        organization: { select: { name: true } },
      },
    }),
  );
  if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date()) return null;
  return invitation;
}

/** Redeems an invitation: creates the user, burns the token and records the audit event. */
export async function acceptInvitation(raw: unknown) {
  const input = signupSchema.parse(raw);
  const token = normalizeToken(input.token);
  if (!token) throw new UserFacingError("This invitation link is invalid, already used, or has expired.");
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  return runAsSystem(() =>
    tenantTransaction(async (tx) => {
      const invitation = await tx.invitation.findUnique({
        where: { tokenHash: hashToken(token) },
        select: {
          id: true,
          organizationId: true,
          email: true,
          role: true,
          expiresAt: true,
          acceptedAt: true,
        },
      });
      if (!invitation || invitation.acceptedAt || invitation.expiresAt <= new Date())
        throw new UserFacingError("This invitation link is invalid, already used, or has expired.");
      const existing = await tx.user.findUnique({ where: { email: invitation.email }, select: { id: true } });
      if (existing) throw new UserFacingError("An account with this email already exists. Sign in instead.");
      const user = await tx.user.create({
        data: {
          organizationId: invitation.organizationId,
          email: invitation.email,
          fullName: input.fullName,
          role: invitation.role,
          passwordHash,
        },
        select: { id: true, email: true, fullName: true, role: true },
      });
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw new UserFacingError("This invitation was already used.");
      await writeAudit(tx, {
        organizationId: invitation.organizationId,
        actorId: user.id,
        action: "invitation.accept",
        entityType: "User",
        entityId: user.id,
        metadata: { role: user.role },
      });
      return user;
    }),
  );
}

/** Housekeeping helper: removes expired, unclaimed invitations. */
export async function purgeExpiredInvitations() {
  return runAsSystem(() =>
    prisma.invitation.deleteMany({
      where: { acceptedAt: null, expiresAt: { lte: new Date(Date.now() - INVITATION_TTL_MS) } },
    }),
  );
}
