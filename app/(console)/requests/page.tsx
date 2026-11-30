import { Inbox } from "lucide-react";
import { formatUtcDateTime } from "@/domain/date-format";
import { getRequests } from "@/server/services/queries";
import { parsePageParams, type RawSearchParams } from "@/domain/pagination";
import { RequestControls } from "@/components/forms";
import { PageHeading } from "@/components/page-heading";
import { Pagination } from "@/components/pagination";

const tones: Record<string, string> = {
  OPEN: "badge-amber",
  ACKNOWLEDGED: "badge-neutral",
  RESOLVED: "badge-green",
  REJECTED: "badge-red",
};

export default async function RequestsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const requestsPage = await getRequests(parsePageParams(params));
  const requests = requestsPage.items;
  return (
    <>
      <PageHeading
        eyebrow="Community intake"
        title="Collection requests"
        description="Review public reports and move them through the recorded acknowledgement and resolution workflow."
        actions={
          <span className="badge badge-neutral">
            <Inbox size={12} />
            {
              requests.filter((request) => request.status === "OPEN" || request.status === "ACKNOWLEDGED")
                .length
            }{" "}
            open on this page
          </span>
        }
      />
      <div className="simulation-banner">
        <span className="badge badge-neutral">PRIVACY</span>
        <span>
          Requester contact details are optional. Collect only information needed to respond; audit records
          intentionally avoid copying names, email addresses or message bodies.
        </span>
      </div>
      <section className="panel" style={{ marginTop: 14 }}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Intake ledger</h2>
            <p className="panel-subtitle">
              Requests are organization-scoped and limited to 1,000 characters. Newest first.
            </p>
          </div>
          <span className="badge badge-neutral">
            {requestsPage.total} request{requestsPage.total === 1 ? "" : "s"}
          </span>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Received</th>
                <th>Point</th>
                <th>Request details</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td data-label="Status">
                    <span className={`badge ${tones[request.status] ?? "badge-neutral"}`}>
                      {request.status}
                    </span>
                  </td>
                  <td data-label="Received">{formatUtcDateTime(request.createdAt)}</td>
                  <td data-label="Point">
                    {request.point ? (
                      <>
                        <strong>{request.point.code}</strong>
                        <br />
                        <span className="muted">{request.point.name}</span>
                      </>
                    ) : (
                      <span className="muted">Not specified</span>
                    )}
                  </td>
                  <td data-label="Request details" style={{ maxWidth: 360 }}>
                    <strong>{request.requesterName || "Anonymous"}</strong>
                    {request.contactEmail && (
                      <>
                        <br />
                        <span className="field-help">Contact address provided</span>
                      </>
                    )}
                    <p style={{ margin: "5px 0 0", color: "#435650", overflowWrap: "anywhere" }}>
                      {request.message}
                    </p>
                    {request.resolutionNote && (
                      <span className="field-help">Note: {request.resolutionNote}</span>
                    )}
                  </td>
                  <td data-label="Actions">
                    <RequestControls requestId={request.id} status={request.status} />
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    No requests have been received yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination basePath="/requests" result={requestsPage} searchParams={params} label="requests" />
      </section>
    </>
  );
}
