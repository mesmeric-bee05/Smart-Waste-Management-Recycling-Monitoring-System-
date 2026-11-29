-- Tenant isolation, defence in depth.
--
-- Two independent database-level controls are added here:
--
-- 1. Composite (organizationId, id) foreign keys. A row in one tenant can no
--    longer reference a row that belongs to another tenant, even if application
--    code forgets a filter. The existing single-column foreign keys stay in
--    place; these constraints add the tenant column to the reference.
--
-- 2. Row-level security on every tenant-owned table, forced on so the owning
--    role is subject to it as well, with policies that fail closed: a session
--    that has not declared a tenant sees no tenant rows at all.
--
-- The application declares its tenant per transaction with
-- `set_config('app.current_organization_id', <uuid>, true)`. Trusted
-- provisioning paths (authentication lookups, first-admin bootstrap, the demo
-- seed) declare `set_config('app.rls_bypass', 'on', true)` instead. Both are
-- set by src/server/db.ts, never from request input.

-- 1. Composite keys ---------------------------------------------------------

ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_id_key" UNIQUE ("organizationId", "id");
ALTER TABLE "CollectionPoint" ADD CONSTRAINT "CollectionPoint_organizationId_id_key" UNIQUE ("organizationId", "id");
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_organizationId_id_key" UNIQUE ("organizationId", "id");
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_organizationId_id_key" UNIQUE ("organizationId", "id");

-- A collection must point at a bin in the same organization.
ALTER TABLE "Collection"
  ADD CONSTRAINT "Collection_organization_point_fkey"
  FOREIGN KEY ("organizationId", "pointId") REFERENCES "CollectionPoint"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- A collection may only be assigned to, or created by, a member of its own organization.
ALTER TABLE "Collection"
  ADD CONSTRAINT "Collection_organization_assignee_fkey"
  FOREIGN KEY ("organizationId", "assignedCollectorId") REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Collection"
  ADD CONSTRAINT "Collection_organization_creator_fkey"
  FOREIGN KEY ("organizationId", "createdById") REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CollectionPoint"
  ADD CONSTRAINT "CollectionPoint_organization_creator_fkey"
  FOREIGN KEY ("organizationId", "createdById") REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- A request may only name a bin, or be handled by a member, of its own organization.
-- NO ACTION keeps the tenant column non-null; points are deactivated, never deleted.
ALTER TABLE "CollectionRequest"
  ADD CONSTRAINT "CollectionRequest_organization_point_fkey"
  FOREIGN KEY ("organizationId", "pointId") REFERENCES "CollectionPoint"("organizationId", "id")
  ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "CollectionRequest"
  ADD CONSTRAINT "CollectionRequest_organization_handler_fkey"
  FOREIGN KEY ("organizationId", "handledById") REFERENCES "User"("organizationId", "id")
  ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "Invitation"
  ADD CONSTRAINT "Invitation_organization_creator_fkey"
  FOREIGN KEY ("organizationId", "createdById") REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog"
  ADD CONSTRAINT "AuditLog_organization_actor_fkey"
  FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id")
  ON DELETE NO ACTION ON UPDATE CASCADE;

-- 2. Row-level security -----------------------------------------------------

-- One predicate for every policy, so the bypass and tenant rules cannot drift.
CREATE OR REPLACE FUNCTION "tenant_visible"("row_organization_id" uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT current_setting('app.rls_bypass', true) = 'on'
      OR "row_organization_id" = nullif(current_setting('app.current_organization_id', true), '')::uuid
$$;

ALTER TABLE "Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Invitation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CollectionPoint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Collection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CollectionRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Vehicle" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CollectionMaterial" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BinReading" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VehiclePing" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "Organization" FORCE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Invitation" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CollectionPoint" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Collection" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CollectionRequest" FORCE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "Vehicle" FORCE ROW LEVEL SECURITY;
ALTER TABLE "CollectionMaterial" FORCE ROW LEVEL SECURITY;
ALTER TABLE "BinReading" FORCE ROW LEVEL SECURITY;
ALTER TABLE "VehiclePing" FORCE ROW LEVEL SECURITY;

CREATE POLICY "Organization_tenant_isolation" ON "Organization"
  USING ("tenant_visible"("id")) WITH CHECK ("tenant_visible"("id"));

CREATE POLICY "User_tenant_isolation" ON "User"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "Invitation_tenant_isolation" ON "Invitation"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "CollectionPoint_tenant_isolation" ON "CollectionPoint"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "Collection_tenant_isolation" ON "Collection"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "CollectionRequest_tenant_isolation" ON "CollectionRequest"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "AuditLog_tenant_isolation" ON "AuditLog"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

CREATE POLICY "Vehicle_tenant_isolation" ON "Vehicle"
  USING ("tenant_visible"("organizationId")) WITH CHECK ("tenant_visible"("organizationId"));

-- Child rows inherit the tenant of their parent row.
CREATE POLICY "CollectionMaterial_tenant_isolation" ON "CollectionMaterial"
  USING (
    "tenant_visible"(
      (SELECT parent."organizationId" FROM "Collection" parent WHERE parent."id" = "CollectionMaterial"."collectionId")
    )
  )
  WITH CHECK (
    "tenant_visible"(
      (SELECT parent."organizationId" FROM "Collection" parent WHERE parent."id" = "CollectionMaterial"."collectionId")
    )
  );

CREATE POLICY "BinReading_tenant_isolation" ON "BinReading"
  USING (
    "tenant_visible"(
      (SELECT parent."organizationId" FROM "CollectionPoint" parent WHERE parent."id" = "BinReading"."pointId")
    )
  )
  WITH CHECK (
    "tenant_visible"(
      (SELECT parent."organizationId" FROM "CollectionPoint" parent WHERE parent."id" = "BinReading"."pointId")
    )
  );

CREATE POLICY "VehiclePing_tenant_isolation" ON "VehiclePing"
  USING (
    "tenant_visible"((SELECT parent."organizationId" FROM "Vehicle" parent WHERE parent."id" = "VehiclePing"."vehicleId"))
  )
  WITH CHECK (
    "tenant_visible"((SELECT parent."organizationId" FROM "Vehicle" parent WHERE parent."id" = "VehiclePing"."vehicleId"))
  );

-- 3. Shared rate-limit counter ----------------------------------------------
--
-- The table was previously created lazily by the application, which a
-- least-privilege role cannot do. Creating it here keeps the shared limiter
-- working for a runtime role that has DML rights but no DDL rights.

CREATE TABLE IF NOT EXISTS "rate_limit_bucket" (
  "key" text PRIMARY KEY,
  "count" integer NOT NULL,
  "reset_at" timestamptz NOT NULL
);
