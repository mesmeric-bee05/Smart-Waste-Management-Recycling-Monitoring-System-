"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { changePasswordAction, type ActionState } from "@/server/actions";

const blank: ActionState = { ok: false, message: "" };

function Feedback({ state }: { state: ActionState }) {
  return state.message ? (
    <p className={`feedback${state.ok ? "" : " feedback-error"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
    </p>
  ) : null;
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, blank);
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Password &amp; session security</h2>
          <p className="panel-subtitle">
            Changing your password clears login lockouts and rotates the stored Argon2id hash.
          </p>
        </div>
        <span className="badge badge-neutral">
          <KeyRound size={12} /> Self-service
        </span>
      </div>
      <div className="panel-body">
        <form action={action} className="form-grid">
          <div className="field field-wide">
            <label htmlFor="current-password">Current password</label>
            <input
              id="current-password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </div>
          <div className="field">
            <label htmlFor="new-password">New password</label>
            <input
              id="new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
            <span className="field-help">At least 12 characters with a letter and a number.</span>
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Confirm new password</label>
            <input
              id="confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
          </div>
          <div className="form-actions field-wide">
            <button className="button button-primary" type="submit" disabled={pending}>
              {pending ? "Updating…" : "Update password"}
            </button>
          </div>
        </form>
        <Feedback state={state} />
      </div>
    </section>
  );
}
