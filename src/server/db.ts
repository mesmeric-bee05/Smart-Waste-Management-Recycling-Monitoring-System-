import { PrismaPg } from "@prisma/adapter-pg";
import { type Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPostgresSchema } from "@/server/postgres-schema";
import {
  currentTenantContext,
  runInsideTenantTransaction,
  type TenantContext,
} from "@/server/tenant-context";

/**
 * Application database access.
 *
 * PostgreSQL enforces organization isolation with row-level security, so every
 * statement has to run in a transaction that first declares the tenant:
 *
 * - `prisma.<model>.<operation>()` opens a short transaction, declares the
 *   tenant taken from the request context, and runs the operation inside it.
 *   A statement without a context declares nothing and the database returns
 *   zero rows (fail closed).
 * - `tenantTransaction(async (tx) => ...)` is the multi-statement equivalent;
 *   the declaration happens once and nested operations reuse that transaction.
 * - `runWithTenant`/`runAsSystem` (tenant-context.ts) choose the context.
 *
 * The extra round trip per single-statement query is the price of enforcing the
 * boundary in the database; measured page latencies are recorded in
 * docs/PERFORMANCE.md.
 */

const globalForPrisma = globalThis as unknown as { wasteOpsPrismaBase?: PrismaClient };

function createPrismaClient() {
  const connectionString = process.env.POSTGRES_DATABASE_URL;
  if (!connectionString)
    throw new Error("POSTGRES_DATABASE_URL is required to use the application database.");
  const adapter = new PrismaPg(
    {
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
    },
    { schema: getPostgresSchema(connectionString) },
  );
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

const baseClient = globalForPrisma.wasteOpsPrismaBase ?? createPrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.wasteOpsPrismaBase = baseClient;

export type TenantTransactionClient = Prisma.TransactionClient;

async function declareTenant(tx: TenantTransactionClient, context: TenantContext | undefined): Promise<void> {
  if (context?.bypass) {
    await tx.$executeRawUnsafe("SELECT set_config('app.rls_bypass', 'on', true)");
    return;
  }
  await tx.$executeRawUnsafe("SELECT set_config('app.rls_bypass', 'off', true)");
  if (context?.organizationId)
    await tx.$executeRawUnsafe(
      "SELECT set_config('app.current_organization_id', $1, true)",
      context.organizationId,
    );
}

export const prisma = baseClient.$extends({
  name: "tenant-scope",
  query: {
    async $allOperations({ model, operation, args, query }) {
      const context = currentTenantContext();
      // No context, a model-less operation, or a transaction that already
      // declared the tenant: run the statement as-is.
      if (!context || context.inTransaction || !model) return query(args);
      const delegate = model.charAt(0).toLowerCase() + model.slice(1);
      return baseClient.$transaction(async (tx) => {
        await declareTenant(tx, context);
        const scoped = (
          tx as unknown as Record<string, Record<string, (input: unknown) => Promise<unknown>>>
        )[delegate];
        return runInsideTenantTransaction(context, () => scoped![operation]!(args));
      }) as never;
    },
  },
});

/** Runs several statements in one transaction with the request's tenant declared once. */
export async function tenantTransaction<T>(
  operation: (tx: TenantTransactionClient) => Promise<T>,
): Promise<T> {
  const context = currentTenantContext();
  return baseClient.$transaction(async (tx) => {
    await declareTenant(tx, context);
    return runInsideTenantTransaction(context ?? { bypass: false, inTransaction: false }, () =>
      operation(tx),
    );
  });
}

export function databaseConfigured(): boolean {
  return Boolean(process.env.POSTGRES_DATABASE_URL);
}
