import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/server/db";
import { runAsSystem, runWithTenant } from "@/server/tenant-context";

export type AuthorizationFailure = "UNAUTHENTICATED" | "FORBIDDEN";

export class AuthorizationError extends Error {
  readonly code: AuthorizationFailure;

  constructor(
    message = "You do not have permission to perform this action.",
    code: AuthorizationFailure = "FORBIDDEN",
  ) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

/**
 * Revalidates the signed-in user against the database. Callers then run their
 * work through `withActor`/`withPageActor`, which declare the tenant for every
 * query in that work so PostgreSQL row-level security applies as well as the
 * query filters.
 */
export async function currentActor() {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  // The actor lookup itself is keyed by the session's user id and runs before
  // the tenant is known, so it is the one read on the trusted system path.
  const actor = await runAsSystem(() =>
    prisma.user.findFirst({
      where: { id, isActive: true },
      select: { id: true, email: true, fullName: true, role: true, organizationId: true },
    }),
  );
  return actor;
}

export async function requirePageActor(roles?: readonly Role[]) {
  const actor = await currentActor();
  if (!actor) redirect("/login");
  if (roles && !roles.includes(actor.role)) redirect("/dashboard?notice=not-authorized");
  return actor;
}

export async function requireActor(roles?: readonly Role[]) {
  const actor = await currentActor();
  if (!actor) throw new AuthorizationError("Please sign in to continue.", "UNAUTHENTICATED");
  if (roles && !roles.includes(actor.role)) throw new AuthorizationError();
  return actor;
}

export type Actor = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  organizationId: string;
};

/**
 * Authorizes the caller, then runs `operation` with its organization declared,
 * so every query inside is tenant-scoped in PostgreSQL.
 */
export async function withActor<T>(
  roles: readonly Role[] | undefined,
  operation: (actor: Actor) => Promise<T>,
): Promise<T> {
  const actor = await requireActor(roles);
  return runWithTenant(actor.organizationId, () => operation(actor));
}

export async function withPageActor<T>(
  roles: readonly Role[] | undefined,
  operation: (actor: Actor) => Promise<T>,
): Promise<T> {
  const actor = await requirePageActor(roles);
  return runWithTenant(actor.organizationId, () => operation(actor));
}
