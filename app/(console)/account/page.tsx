import { UserRound } from "lucide-react";
import { requirePageActor } from "@/server/authorization";
import { PageHeading } from "@/components/page-heading";
import { ChangePasswordForm } from "@/components/account-forms";

export default async function AccountPage() {
  const actor = await requirePageActor();
  const initials = actor.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  return (
    <>
      <PageHeading
        eyebrow="Your account"
        title="Profile & security"
        description="Review the identity attached to your sessions and rotate your own password. Role and account status are managed by an administrator."
        actions={
          <span className="badge badge-neutral">
            <UserRound size={12} /> {actor.role.toLowerCase()}
          </span>
        }
      />
      <section className="panel profile-panel">
        <div className="profile-avatar" aria-hidden="true">
          {initials}
        </div>
        <div>
          <h2 className="panel-title">{actor.fullName}</h2>
          <p className="panel-subtitle">{actor.email}</p>
          <p className="field-help">
            Role: {actor.role} · Sessions use short-lived, HTTP-only cookies and expire after 20 minutes of
            inactivity.
          </p>
        </div>
      </section>
      <div style={{ marginTop: 14 }}>
        <ChangePasswordForm />
      </div>
      <div className="simulation-banner" style={{ marginTop: 14 }}>
        <span className="badge badge-neutral">ACCESS POLICY</span>
        <span>
          Passwords are never emailed or displayed. If you lose access, ask an administrator to suspend and
          re-invite your account. Multi-factor authentication and SSO are scheduled future-phase work.
        </span>
      </div>
    </>
  );
}
