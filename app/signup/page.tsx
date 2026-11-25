import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, MailCheck, Recycle, ShieldCheck, TriangleAlert } from "lucide-react";
import { getInvitationPreview } from "@/server/services/invitations";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = { title: "Accept invitation" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const invitation = await getInvitationPreview(params.token);

  return (
    <div className="signin-page">
      <header className="signin-header">
        <Link className="signin-brand" href="/" aria-label="WasteOps home">
          <span className="signin-brand__mark" aria-hidden="true">
            <Recycle size={18} />
          </span>
          <span>WasteOps</span>
        </Link>
        <Link className="signin-header__back" href="/login">
          <ArrowLeft size={14} aria-hidden="true" /> Back to sign in
        </Link>
      </header>

      <main className="signin-main">
        <section className="signin-card" aria-labelledby="signup-title">
          <div className="signin-card__icon" aria-hidden="true">
            <MailCheck size={20} />
          </div>
          <p className="signin-card__eyebrow">SECURE ACCOUNT SET-UP</p>
          <h1 id="signup-title">Accept your invitation</h1>
          <p className="signin-card__intro">
            Staff accounts are created only from a single-use invitation issued by an organization
            administrator. There is no public self-registration.
          </p>

          {invitation ? (
            <>
              <div className="invitation-summary">
                <span className="badge badge-green">VALID INVITATION</span>
                <p>
                  <strong>{invitation.organization.name}</strong> invited this address as{" "}
                  <strong>{invitation.role.toLowerCase()}</strong>. The link expires{" "}
                  {invitation.expiresAt.toISOString().slice(0, 16).replace("T", " ")} UTC.
                </p>
              </div>
              <SignupForm
                token={params.token!}
                defaultName={invitation.fullName}
                email={invitation.email}
              />
            </>
          ) : (
            <div className="signup-empty">
              {params.token ? (
                <>
                  <p className="feedback feedback-error" role="alert">
                    <TriangleAlert size={15} aria-hidden="true" /> This invitation link is invalid, already
                    used, or has expired.
                  </p>
                  <p>Ask your administrator for a new invitation link.</p>
                </>
              ) : (
                <p>Enter the invitation link you received, or paste its token below.</p>
              )}
              <form method="get" className="field" style={{ marginTop: 14 }}>
                <label htmlFor="invitation-token">Invitation token</label>
                <input
                  id="invitation-token"
                  name="token"
                  minLength={20}
                  maxLength={128}
                  autoComplete="off"
                  placeholder="Paste the token from your invitation link"
                  required
                />
                <button className="button button-primary" type="submit" style={{ marginTop: 10 }}>
                  Check invitation <ArrowRight size={14} aria-hidden="true" />
                </button>
              </form>
            </div>
          )}

          <div className="signin-access-note">
            <ShieldCheck size={17} aria-hidden="true" />
            <p>
              <strong>Security:</strong> invitation tokens are stored only as SHA-256 hashes, expire after 7
              days, and can be redeemed once. Passwords are hashed with Argon2id before storage.
            </p>
          </div>
        </section>
      </main>

      <footer className="signin-footer">
        <span>WasteOps</span>
        <span>Invitation-only staff access.</span>
      </footer>
    </div>
  );
}
