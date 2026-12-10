import { z } from "zod";
import { pointSchema } from "@/domain/schemas";
import { tenantTransaction } from "@/server/db";
import { withActor } from "@/server/authorization";
import { writeAudit } from "@/server/audit";
import { UserFacingError } from "@/server/user-facing-error";

export async function createPoint(raw: unknown) {
  return withActor(["ADMIN", "SUPERVISOR"], async (actor) => {
    const { confirmCoordinatesReviewed: _confirm, ...input } = pointSchema.parse(raw);
    return tenantTransaction(async (tx) => {
      const duplicate = await tx.collectionPoint.findFirst({
        where: { organizationId: actor.organizationId, code: input.code },
        select: { id: true },
      });
      if (duplicate)
        throw new UserFacingError(
          `Another collection point already uses the code ${input.code}. Choose a different code.`,
        );
      const point = await tx.collectionPoint.create({
        data: {
          ...input,
          locationSource: "MANUAL",
          organizationId: actor.organizationId,
          createdById: actor.id,
        },
      });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "point.create",
        entityType: "CollectionPoint",
        entityId: point.id,
        metadata: { code: point.code },
      });
      return point;
    });
  });
}

export async function updatePoint(id: string, raw: unknown) {
  return withActor(["ADMIN", "SUPERVISOR"], async (actor) => {
    const pointId = z.string().uuid().parse(id);
    const { confirmCoordinatesReviewed, ...input } = pointSchema.parse(raw);
    return tenantTransaction(async (tx) => {
      const previous = await tx.collectionPoint.findFirst({
        where: { id: pointId, organizationId: actor.organizationId, isActive: true },
        select: { code: true, locationSource: true },
      });
      if (!previous) throw new UserFacingError("Collection point not found or inactive.");
      const duplicate = await tx.collectionPoint.findFirst({
        where: { organizationId: actor.organizationId, code: input.code, id: { not: pointId } },
        select: { id: true },
      });
      if (duplicate)
        throw new UserFacingError(
          `Another collection point already uses the code ${input.code}. Choose a different code.`,
        );
      const point = await tx.collectionPoint.update({
        where: { id: pointId },
        data: {
          ...input,
          ...(previous.locationSource === "SIMULATED" && confirmCoordinatesReviewed
            ? { locationSource: "MANUAL" as const }
            : {}),
        },
      });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "point.update",
        entityType: "CollectionPoint",
        entityId: pointId,
        metadata: { previousCode: previous.code, code: point.code },
      });
      return point;
    });
  });
}

export async function deactivatePoint(id: string) {
  return withActor(["ADMIN", "SUPERVISOR"], async (actor) => {
    const pointId = z.string().uuid().parse(id);
    return tenantTransaction(async (tx) => {
      const point = await tx.collectionPoint.findFirst({
        where: { id: pointId, organizationId: actor.organizationId, isActive: true },
      });
      if (!point) throw new UserFacingError("Collection point not found or inactive.");
      const updated = await tx.collectionPoint.update({ where: { id: pointId }, data: { isActive: false } });
      await writeAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "point.deactivate",
        entityType: "CollectionPoint",
        entityId: pointId,
        metadata: { code: point.code },
      });
      return updated;
    });
  });
}
