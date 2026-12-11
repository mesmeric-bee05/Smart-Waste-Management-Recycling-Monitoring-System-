import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Regression cover for the invitation panel summary. The panel has to describe
 * the channel invitations really use, and the Render setup guide has to stay
 * hidden once email delivery is configured.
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

function render(mailConfigured: boolean) {
  return renderToStaticMarkup(<InvitationForm mailConfigured={mailConfigured} />);
}

describe("invitation panel delivery summary", () => {
  it("reports email delivery and hides the Render setup guide when mail is configured", () => {
    const html = render(true);
    expect(html).toContain("Emailed single-use link · expires in 7 days");
    expect(html).not.toContain("Turn on invitation emails");
    expect(html).not.toContain("Switch invitation email to the Brevo HTTPS API");
  });

  it("asks for mail configuration when nothing is set up", () => {
    const html = render(false);
    expect(html).toContain("Single-use link · email not configured");
    expect(html).toContain("Turn on invitation emails (Render setup)");
    expect(html).not.toContain("Emailed single-use link");
  });
});
