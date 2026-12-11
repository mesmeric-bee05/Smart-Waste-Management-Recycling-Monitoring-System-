import Link from "next/link";
import { Users, UserCog } from "lucide-react";
import { formatUtcDateTime } from "@/domain/date-format";
import { getUsers } from "@/server/services/queries";
import { requirePageActor } from "@/server/authorization";
import { parsePageParams, type RawSearchParams } from "@/domain/pagination";
import { InvitationForm, UserAccountControls } from "@/components/forms";
import { PageHeading } from "@/components/page-heading";
import { Pagination } from "@/components/pagination";
import { mailTransport } from "@/server/mail";
import { isMailConfigured } from "@/server/mail";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  const params = await searchParams;
  const actor = await requirePageActor(["ADMIN"]);
  const showSuspended = params.status === "all";
  const usersPage = await getUsers(parsePageParams(params), { includeSuspended: showSuspended });
  const users = usersPage.items;
  return (
    <>
      <PageHeading
        eyebrow="Access control"
        title="Administration"
        description="Invite staff with single-use links, manage least-privilege roles and suspend access. New members set their own password when they accept the invitation."
        actions={
          <span className="badge badge-neutral">
            <UserCog size={12} />
            Administrator only
          </span>
        }
      />
      <InvitationForm mailTransport={mailTransport()} />
      <section className="panel" style={{ marginTop: 14 }}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Team accounts</h2>
            <p className="panel-subtitle">
              Role changes and suspensions are audited. You cannot change or suspend your own account.{" "}
              {usersPage.suspendedTotal > 0 &&
                (showSuspended ? (
                  <>
                    {" "}
                    Suspended accounts are included. <Link href="/settings">Show active accounts only</Link>
                  </>
                ) : (
                  <>
                    {" "}
                    Suspended accounts are hidden.{" "}
                    <Link href="/settings?status=all">Show suspended ({usersPage.suspendedTotal})</Link>
                  </>
                ))}
            </p>
          </div>
          <span className="badge badge-neutral">
            <Users size={12} />
            {usersPage.total} account{usersPage.total === 1 ? "" : "s"}
          </span>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th>Access controls</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td data-label="Name">
                    <strong>{user.fullName}</strong>
                  </td>
                  <td data-label="Email">{user.email}</td>
                  <td data-label="Role">
                    <span className="badge badge-neutral">{user.role}</span>
                  </td>
                  <td data-label="Status">
                    {user.isActive ? (
                      <span className="badge badge-green">Active</span>
                    ) : (
                      <span className="badge badge-red">Suspended</span>
                    )}
                  </td>
                  <td data-label="Last sign-in">
                    {user.lastLoginAt ? (
                      formatUtcDateTime(user.lastLoginAt)
                    ) : (
                      <span className="muted">Never</span>
                    )}
                  </td>
                  <td data-label="Access controls">
                    <UserAccountControls
                      userId={user.id}
                      role={user.role}
                      isActive={user.isActive}
                      isSelf={user.id === actor.id}
                    />
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-state">
                    No team accounts found.{" "}
                    {usersPage.suspendedTotal > 0 && !showSuspended ? "Suspended accounts are hidden." : ""}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination basePath="/settings" result={usersPage} searchParams={params} label="accounts" />
      </section>
      <div className="simulation-banner" style={{ marginTop: 14 }}>
        <span className="badge badge-amber">SECURITY NOTE</span>
        <span>
          Invitation links are single-use, expire after 7 days and are stored only as SHA-256 hashes. When
          email is configured the invitee receives the link directly; otherwise the link is shown once here so
          you can deliver it yourself. This software never emails passwords. MFA, SSO, bulk import and
          self-service password reset are future-phase work; administer them through your organization’s
          identity provider.
        </span>
      </div>
    </>
  );
}
