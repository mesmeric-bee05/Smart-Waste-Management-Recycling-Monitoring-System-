import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Regression cover for the invitation panel summary. The panel has to describe
 * the channel invitations really use, and the Render setup guide has to stay
 * hidden once the Brevo HTTPS API is in place.
 */

vi.mock("@/server/actions", () => {
  const action = async () => ({ ok: true, message: "" });
  return {
    advanceSimulationAction: action,
    completeCollectionAction: action,
    createInvitationAction: action,
    createPointAction: action,
    deactivatePointAction: action,
    inviteUserAction: action,
    markCollectionExceptionAction: action,
    rejectRequestAction: action,
    scheduleCollectionAction: action,
    setUserActiveAction: action,
    startCollectionAction: action,
    updatePointAction: action,
    updateRequestAction: action,
    updateUserRoleAction: action,
  };
});

const { InvitationForm } = await import("@/components/forms");

function render(mailTransport: "brevo" | "smtp" | "none") {
  return renderToStaticMarkup(<InvitationForm mailTransport={mailTransport} />);
}

describe("invitation panel delivery summary", () => {
  it("reports email delivery and hides the Render setup guide when Brevo is in use", () => {
    const html = render("brevo");
    expect(html).toContain("Emailed single-use link · expires in 7 days");
    expect(html).not.toContain("Turn on invitation emails");
    expect(html).not.toContain("Switch invitation email to the Brevo HTTPS API");
  });

  it("names SMTP and points at the HTTPS switch without claiming an email was sent", () => {
    const html = render("smtp");
    expect(html).toContain("Single-use link · email set to SMTP · expires in 7 days");
    expect(html).toContain("Switch invitation email to the Brevo HTTPS API");
    expect(html).toContain("Free Render instances cannot reach ports 25, 465 or");
    expect(html).not.toContain("Emailed single-use link");
  });

  it("asks for mail configuration when nothing is set up", () => {
    const html = render("none");
    expect(html).toContain("Single-use link · email not configured");
    expect(html).toContain("Turn on invitation emails (Render setup)");
    expect(html).not.toContain("Emailed single-use link");
  });
});
