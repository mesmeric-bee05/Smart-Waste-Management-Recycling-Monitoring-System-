"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { signupAction, type ActionState } from "@/server/actions";

const blank: ActionState = { ok: false, message: "" };

export function SignupForm({
  token,
  defaultName,
  email,
}: {
  token: string;
  defaultName: string;
  email: string;
}) {
  const [state, action, pending] = useActionState(signupAction, blank);
  const [visible, setVisible] = useState(false);

  return (
    <form className="login-form" action={action}>
      <input type="hidden" name="token" value={token} />
      <div className="field">
        <label htmlFor="signup-email">Work email</label>
        <input id="signup-email" value={email} readOnly disabled autoComplete="username" />
        <span className="field-help">Set by your administrator invitation and cannot be changed.</span>
      </div>
      <div className="field">
        <label htmlFor="signup-name">Full name</label>
        <input
          id="signup-name"
          name="fullName"
          defaultValue={defaultName}
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
        />
      </div>
      <div className="field">
        <label htmlFor="signup-password">Create password</label>
        <div className="password-control">
          <input
            id="signup-password"
            name="password"
            type={visible ? "text" : "password"}
            required
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
          <button
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            className="password-visibility"
            onClick={() => setVisible((current) => !current)}
            type="button"
          >
            {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
          </button>
        </div>
        <span className="field-help">
          At least 12 characters, including a letter and a number. Stored with Argon2id.
        </span>
      </div>
      <div className="field">
        <label htmlFor="signup-confirm">Confirm password</label>
        <input
          id="signup-confirm"
          name="confirmPassword"
          type={visible ? "text" : "password"}
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
        />
      </div>
      {state.message && (
        <p className="feedback feedback-error" role="alert">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="button button-primary login-submit"
      >
        <UserPlus size={15} aria-hidden="true" />
        {pending ? "Creating account…" : "Create secure account"}
      </button>
    </form>
  );
}
