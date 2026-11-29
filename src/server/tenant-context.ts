import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Request-scoped tenant context.
 *
 * The database enforces organization isolation with row-level security
 * (prisma/migrations/20261128190000_tenant_isolation_rls). Every query therefore
 * has to declare which tenant it acts for. Doing that once per request keeps the
 * declaration out of hundreds of call sites and makes a forgotten filter a
 * database-level non-event rather than a data leak.
 *
 * - `organizationId`: rows of this organization are visible, nothing else is.
 * - `bypass`: trusted provisioning paths only (sign-in lookup, first-admin
 *   bootstrap, invitation redemption, the demo seed). Never request input.
 * - `inTransaction`: set while a transaction has already declared the context,
 *   so nested work does not open a second transaction.
 */
export type TenantContext = {
  organizationId?: string;
  bypass: boolean;
  inTransaction: boolean;
};

const storage = new AsyncLocalStorage<TenantContext>();

export function currentTenantContext(): TenantContext | undefined {
  return storage.getStore();
}

// The inner `async`/`await` matters: a Prisma query is lazy, so it must be
// awaited while the scope is still active, not after the scope has closed.
export function runWithTenant<T>(organizationId: string, operation: () => Promise<T>): Promise<T> {
  return storage.run({ organizationId, bypass: false, inTransaction: false }, async () => operation());
}

export function runAsSystem<T>(operation: () => Promise<T>): Promise<T> {
  return storage.run({ bypass: true, inTransaction: false }, async () => operation());
}

/**
 * Declares the tenant for the remainder of the current request chain. Used after
 * the signed-in actor has been revalidated against the database, so every later
 * query in that request (including parallel branches) is tenant-scoped.
 */
export function enterTenantContext(organizationId: string): void {
  storage.enterWith({ organizationId, bypass: false, inTransaction: false });
}

/** Runs `operation` with the context marked as already declared by a transaction. */
export function runInsideTenantTransaction<T>(
  context: TenantContext,
  operation: () => Promise<T>,
): Promise<T> {
  return storage.run({ ...context, inTransaction: true }, async () => operation());
}
