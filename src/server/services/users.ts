import * as argon2 from "argon2";
import { UserFacingError } from "@/server/user-facing-error";
import {
  passwordChangeSchema,
  userActivationSchema,
  userInviteSchema,
  userRoleUpdateSchema,
} from "@/domain/schemas";
import { prisma, tenantTransaction } from "@/server/db";
import { AuthorizationError, withActor } from "@/server/authorization";
import { writeAudit } from "@/server/audit";

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export async function inviteUser(raw: unknown) {
  return withActor(["ADMIN"], async (actor) => {
    const input = userInviteSchema.parse(raw);
    if (input.email === actor.email)
      throw new UserFacingError("Use a separate account for another team member.");
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
    return tenantTransaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          organizationId: actor.organizationId,
          email: input.email,
          fullName: input.fullName,
          role: input.role,
          passwordHash,
        },
        select: { id: true, email: true, fullName: true, role: true },
      });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "user.invite",
        entityType: "User",
        entityId: user.id,
        metadata: { role: user.role },
      });
      return user;
    });
  });
}

/** Self-service password change; requires the current password and records an audit event. */
export async function changeOwnPassword(raw: unknown) {
  return withActor(undefined, async (actor) => {
    const input = passwordChangeSchema.parse(raw);
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, organizationId: true, passwordHash: true },
    });
    if (!user) throw new AuthorizationError("Please sign in again.");
    let valid = false;
    try {
      valid = await argon2.verify(user.passwordHash, input.currentPassword);
    } catch {
      valid = false;
    }
    if (!valid) throw new UserFacingError("The current password is not correct.");
    if (input.currentPassword === input.newPassword)
      throw new UserFacingError("Choose a password different from the current one.");
    const passwordHash = await argon2.hash(input.newPassword, ARGON2_OPTIONS);
    return tenantTransaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
      });
      await writeAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "account.password_change",
        entityType: "User",
        entityId: user.id,
      });
      return { ok: true };
    });
  });
}

/** Administrator role change with last-active-administrator protection. */
export async function updateUserRole(raw: unknown) {
  return withActor(["ADMIN"], async (actor) => {
    const input = userRoleUpdateSchema.parse(raw);
    if (input.userId === actor.id) throw new UserFacingError("You cannot change your own role.");
    return tenantTransaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id: input.userId, organizationId: actor.organizationId },
        select: { id: true, role: true, isActive: true },
      });
      if (!target) throw new UserFacingError("Team member not found in your organization.");
      if (target.role === input.role) return { ok: true };
      if (target.role === "ADMIN" && target.isActive) {
        const remainingAdmins = await tx.user.count({
          where: {
            organizationId: actor.organizationId,
            role: "ADMIN",
            isActive: true,
            id: { not: target.id },
          },
        });
        if (remainingAdmins < 1) throw new UserFacingError("Keep at least one active administrator.");
      }
      await tx.user.update({ where: { id: target.id }, data: { role: input.role } });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "user.role_update",
        entityType: "User",
        entityId: target.id,
        metadata: { from: target.role, to: input.role },
      });
      return { ok: true };
    });
  });
}

/** Administrator suspension/reactivation with self-lockout protection. */
export async function setUserActive(raw: unknown) {
  return withActor(["ADMIN"], async (actor) => {
    const input = userActivationSchema.parse(raw);
    if (input.userId === actor.id) throw new UserFacingError("You cannot suspend your own account.");
    return tenantTransaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id: input.userId, organizationId: actor.organizationId },
        select: { id: true, role: true, isActive: true },
      });
      if (!target) throw new UserFacingError("Team member not found in your organization.");
      if (target.isActive === input.isActive) return { ok: true };
      if (!input.isActive && target.role === "ADMIN") {
        const remainingAdmins = await tx.user.count({
          where: {
            organizationId: actor.organizationId,
            role: "ADMIN",
            isActive: true,
            id: { not: target.id },
          },
        });
        if (remainingAdmins < 1) throw new UserFacingError("Keep at least one active administrator.");
      }
      await tx.user.update({
        where: { id: target.id },
        data: { isActive: input.isActive, ...(input.isActive ? {} : { lockedUntil: null }) },
      });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: input.isActive ? "user.reactivate" : "user.suspend",
        entityType: "User",
        entityId: target.id,
      });
      return { ok: true };
    });
  });
}
