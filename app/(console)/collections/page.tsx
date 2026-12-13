import { CalendarClock } from "lucide-react";
import { formatUtcDate, formatUtcDateTime } from "@/domain/date-format";
import { requirePageActor } from "@/server/authorization";
import {
  getActiveCollectors,
  getCollectionPoints,
  getCollections,
  getScheduledRouteStops,
} from "@/server/services/queries";
import { parsePageParams, type RawSearchParams } from "@/domain/pagination";
import { CollectionControls, ScheduleForm } from "@/components/forms";
import { PageHeading } from "@/components/page-heading";
import { Pagination } from "@/components/pagination";
import { RoutePreview } from "@/components/route-preview";

const statusTone: Record<string, string> = {
  SCHEDULED: "badge-neutral",
  IN_PROGRESS: "badge-amber",
  COMPLETED: "badge-green",
  MISSED: "badge-red",
  CANCELLED: "badge-neutral",
};

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const pageParams = parsePageParams(params);
  const actor = await requirePageActor();
  const [collectionsPage, points, collectors, routeStops] = await Promise.all([
    getCollections(pageParams),
    getCollectionPoints(),
    actor.role === "COLLECTOR" ? Promise.resolve([]) : getActiveCollectors(),
    getScheduledRouteStops(),
  ]);
  const collections = collectionsPage.items;
  return (
    <>
      <PageHeading
        eyebrow="Route & crew operations"
        title="Collection work"
        description="Schedule and assign collections, then record the work actually completed. This is an administrative queue—not live dispatch."
        actions={
          <span className="badge badge-simulated">
            <CalendarClock size={12} />
            No automatic dispatch
          </span>
        }
      />
      {actor.role !== "COLLECTOR" && (
        <ScheduleForm
          points={points.map(({ id, code, name, zone }) => ({ id, code, name, zone }))}
          collectors={collectors}
        />
      )}
      {actor.role !== "COLLECTOR" && (
        <div style={{ marginTop: 14 }}>
          <RoutePreview points={routeStops} />
        </div>
      )}
      <section className="panel" style={{ marginTop: 14 }}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Collection ledger</h2>
            <p className="panel-subtitle">
              {actor.role === "COLLECTOR"
                ? "Only work assigned to you is listed, newest scheduled first."
                : "Newest scheduled work first; collectors see only their assigned work."}
            </p>
          </div>
          <span className="badge badge-neutral">
            {collectionsPage.total} record{collectionsPage.total === 1 ? "" : "s"}
          </span>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Schedule / completed</th>
                <th>Collection point</th>
                <th>Assigned to</th>
                <th>Recorded weight</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {collections.map((collection) => {
                const weight = collection.materials.reduce((sum, item) => sum + item.weightKg, 0);
                return (
                  <tr key={collection.id}>
                    <td data-label="Status">
                      <span className={`badge ${statusTone[collection.status] ?? "badge-neutral"}`}>
                        {collection.status.replaceAll("_", " ")}
                      </span>
                      {collection.isSimulated && (
                        <div style={{ marginTop: 4 }}>
                          <span className="badge badge-simulated">SIMULATED</span>
                        </div>
                      )}
                    </td>
                    <td data-label="Schedule">
                      {formatUtcDate(collection.scheduledAt)}
                      <br />
                      <span className="field-help">
                        {collection.completedAt
                          ? `Completed ${formatUtcDateTime(collection.completedAt)}`
                          : `Created ${formatUtcDate(collection.createdAt)}`}
                      </span>
                    </td>
                    <td data-label="Collection point">
                      <strong>{collection.point.code}</strong>
                      <br />
                      <span className="muted">
                        {collection.point.name} · {collection.point.zone}
                      </span>
                    </td>
                    <td data-label="Assigned to">
                      {collection.assignedCollector?.fullName ?? <span className="muted">Unassigned</span>}
                    </td>
                    <td data-label="Recorded weight" className="mono">
                      {weight ? `${weight.toFixed(1)} kg` : "—"}
                    </td>
                    <td data-label="Actions">
                      <CollectionControls id={collection.id} status={collection.status} role={actor.role} />
                    </td>
                  </tr>
                );
              })}
              {collections.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-state">
                    {actor.role === "COLLECTOR"
                      ? "No collection work is assigned to you yet. Your supervisor assigns collections."
                      : "No collection records yet. Schedule the first collection above."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          basePath="/collections"
          result={collectionsPage}
          searchParams={params}
          label="collections"
        />
      </section>
      <div className="simulation-banner" style={{ marginTop: 14 }}>
        <span className="badge badge-simulated">PROVENANCE</span>
        <span>
          For each completion, material weights are entered in kilograms. The CO₂e value shown in reports uses
          the blueprint’s provisional factor of 2.5 kg per kg of recyclable material and is an estimate only.
        </span>
      </div>
    </>
  );
}
