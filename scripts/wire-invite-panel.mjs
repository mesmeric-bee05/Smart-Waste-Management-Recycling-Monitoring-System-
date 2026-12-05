/*
 * Put the copy-link button and the Render email guide on the invitation panel.
 * Idempotent: once the form receives `mailConfigured`, nothing changes.
 */
import { readFileSync, writeFileSync } from "node:fs";

const formsFile = "src/components/forms.tsx";
const settingsFile = "app/(console)/settings/page.tsx";
const cssFile = "app/(console)/console.css";

const form = `export function InvitationForm({ mailConfigured }: { mailConfigured: boolean }) {
  const [state, action, pending] = useActionState(createInvitationAction, blank);
  const linkRef = useRef<HTMLInputElement>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const absoluteLink =
    state.link && typeof window !== "undefined" ? \`\${window.location.origin}\${state.link}\` : state.link;

  // A finished copy confirmation returns to its resting label, and nothing is left
  // running once the panel unmounts.
  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  async function copyLink() {
    const field = linkRef.current;
    if (!field) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(field.value);
      setCopyState("copied");
    } catch {
      // Older or restricted browsers: select the text so it can be copied by hand.
      field.focus();
      field.select();
      setCopyState("manual");
    }
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopyState("idle"), 8000);
  }

  return (
    <details className="panel" open={Boolean(state.link)}>
      <summary className="panel-head" style={{ cursor: "pointer", listStyle: "none" }}>
        <strong className="panel-title">
          <UserPlus size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />
          Invite team member
        </strong>
        <span className="muted" style={{ fontSize: 11 }}>
          {mailConfigured
            ? "Emailed single-use link · expires in 7 days"
            : "Single-use link · email not configured"}
        </span>
      </summary>
      <div className="panel-body">
        <form action={action}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="invite-name">Full name</label>
              <input id="invite-name" name="fullName" required minLength={2} maxLength={80} />
            </div>
            <div className="field">
              <label htmlFor="invite-email">Work email</label>
              <input id="invite-email" name="email" type="email" required maxLength={254} />
            </div>
            <div className="field">
              <label htmlFor="invite-role">Role</label>
              <select id="invite-role" name="role" defaultValue="COLLECTOR">
                <option value="COLLECTOR">Collector</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="ADMIN">Administrator</option>
              </select>
              <span className="field-help">The new member chooses their own password when redeeming.</span>
            </div>
          </div>
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={pending}>
              <KeyRound size={14} />
              {pending ? "Sending invitation…" : "Send invitation"}
            </button>
          </div>
          <Feedback state={state} />
        </form>
        {state.link && (
          <div className="invite-link">
            <p className="field-help">
              This link is shown once and cannot be recovered. The invitation email carries the same link; use
              this copy if the mail does not arrive.
            </p>
            <input
              ref={linkRef}
              readOnly
              value={absoluteLink ?? state.link}
              aria-label="Invitation link"
              onFocus={(event) => event.currentTarget.select()}
            />
            <button className="button button-primary" type="button" onClick={copyLink}>
              {copyState === "copied" ? <Check size={14} /> : <Copy size={14} />}
              {copyState === "copied" ? "Link copied" : "Copy invite link"}
            </button>
            <a className="button" href={state.link} target="_blank" rel="noreferrer">
              Open sign-up page
            </a>
            <p className="field-help" role="status">
              {copyState === "copied"
                ? "Copied. Paste it into the message you send to the new member."
                : copyState === "manual"
                  ? "This browser blocked the clipboard. The link is selected — press Ctrl+C (⌘C on a Mac)."
                  : "Send it by email or a secure chat; it signs the recipient up once, then stops working."}
            </p>
          </div>
        )}
        {!mailConfigured && (
          <details className="render-guide">
            <summary>
              <Mail size={14} /> Turn on invitation emails (Render setup)
            </summary>
            <ol>
              <li>
                In your Google Account open <strong>Security → 2-Step Verification → App passwords</strong>{" "}
                and create a 16-character app password for “Mail”.
              </li>
              <li>
                In Render open the <strong>wasteops</strong> service, then <strong>Environment</strong>.
              </li>
              <li>
                Add <code>SMTP_PASSWORD</code> with that app password, and check <code>SMTP_HOST</code> is{" "}
                <code>smtp.gmail.com</code>, <code>SMTP_PORT</code> is <code>587</code>,{" "}
                <code>SMTP_SECURE</code> is <code>false</code>, and <code>SMTP_USER</code> and{" "}
                <code>MAIL_FROM</code> are filled in.
              </li>
              <li>
                Save the change and let Render redeploy (about two minutes). This panel then reports that
                invitation email is ready.
              </li>
            </ol>
            <p className="field-help">
              Until then invitations still work: the single-use link appears above once and you can copy it.
              Passwords are never emailed.
            </p>
          </details>
        )}
      </div>
    </details>
  );
}

`;

let forms = readFileSync(formsFile, "utf8");
if (forms.includes("mailConfigured")) {
  console.log("Invitation panel already has the copy button.");
} else {
  const start = forms.indexOf("export function InvitationForm(");
  const end = forms.indexOf("export function UserAccountControls(");
  if (start < 0 || end < 0) {
    throw new Error("Could not locate the invitation form in src/components/forms.tsx");
  }
  forms = forms.slice(0, start) + form + forms.slice(end);
  forms = forms.replace(
    'import { useActionState } from "react";',
    'import { useActionState, useEffect, useRef, useState } from "react";',
  );
  forms = forms.replace(
    'import { Activity, Archive, Check, Edit3, KeyRound, Plus, UserPlus, UserX } from "lucide-react";',
    'import { Activity, Archive, Check, Copy, Edit3, KeyRound, Mail, Plus, UserPlus, UserX } from "lucide-react";',
  );
  writeFileSync(formsFile, forms);
  console.log("Invitation panel updated.");
}

let settings = readFileSync(settingsFile, "utf8");
if (!settings.includes("mailConfigured")) {
  const lastImport = settings.lastIndexOf("\nimport ");
  const importEnd = settings.indexOf("\n", lastImport + 1) + 1;
  settings = `${settings.slice(0, importEnd)}import { isMailConfigured } from "@/server/mail";\n${settings.slice(importEnd)}`;
  settings = settings.replace("<InvitationForm />", "<InvitationForm mailConfigured={isMailConfigured()} />");
  writeFileSync(settingsFile, settings);
  console.log("Settings page passes the mail configuration.");
}

let css = readFileSync(cssFile, "utf8");
const marker = "/* Invitation panel: single-use link and Render email guide. */";
if (!css.includes(marker)) {
  css += `
${marker}
.invite-link {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}
.invite-link input {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}
.render-guide {
  margin-top: 16px;
  border-top: 1px solid #e3e8e6;
  padding-top: 12px;
}
.render-guide summary {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
}
.render-guide ol {
  display: grid;
  gap: 7px;
  margin: 10px 0 8px;
  padding-left: 20px;
  list-style: decimal outside;
  color: #4c5f59;
  font-size: 12px;
  line-height: 1.55;
}
.render-guide code {
  border-radius: 4px;
  background: #f2f6f4;
  padding: 1px 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
}
@media (max-width: 520px) {
  .invite-link .button {
    width: 100%;
    justify-content: center;
  }
}
`;
  writeFileSync(cssFile, css);
  console.log("Console styles for the invitation panel added.");
}
