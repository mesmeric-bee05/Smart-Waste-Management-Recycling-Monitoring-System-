# Deployment and release readiness

## Status

The repository includes a standalone Next.js Node Dockerfile and a gated migration path. The exact audited GitHub commit [`44623545361b13e09819cc3239c513276d2ede88`](https://github.com/mesmeric-bee05/Smart-Waste-Management-Recycling-Monitoring-System-/commit/44623545361b13e09819cc3239c513276d2ede88) passed all three required jobs in [GitHub Actions run 45243981167](https://github.com/mesmeric-bee05/Smart-Waste-Management-Recycling-Monitoring-System-/actions/runs/45243981167): Application checks (including isolated PostgreSQL first-admin concurrency, browser E2E, production build, and moderate-or-higher npm audit), full-history Gitleaks, and the gated runtime-container smoke. This supersedes the historical failures described in earlier audit notes. At the time of this documentation commit, the bound Manus canonical checkpoint has not yet advanced for this release, so no new auto-publication, Production migration, seed, administrator provisioning, or successful live health check is claimed. CI remains isolated test evidence, not Production evidence.

Earlier attempts to start checkpoint `fa209835d14a5bc95a72cf0770e89464bd755f4b` failed while parsing the then-configured runtime URL and, on a later attempt, the migration URL. They failed before any database connection; no Production migration, seed, administrator creation, or successful health check was observed from those attempts. On 2026-11-03, the user replaced both Production PostgreSQL URL values using the protected input card and explicitly authorized a new Production publication with exactly the three approved additive migrations, despite the open security and operations gates listed below. The replacement values have not been exposed to the application in a verified deployment yet, so their actual syntax, endpoint, credentials, TLS, and role privileges remain unverified. No outcome for the newly authorized attempt is claimed in this guide until deployment evidence is available.

The bound WebDev project stores the container declaration (`Dockerfile`, health path `/api/health`) and has `publishing.auto_publish` enabled. Advancing canonical `main` records a checkpoint and triggers automatic publication. The specified public GitHub repository is a separate destination; the WebDev project remains bound to its Manus-managed repository. Do not confuse a GitHub push, local build, or Preview health response with a successful Production deployment.

The application expects a customer-provisioned external PostgreSQL database. It does not provision PostgreSQL. The WebDev managed database capability is MySQL-compatible and is not connected to this PostgreSQL application; it must not be substituted.

## Container

`Dockerfile` uses Node 22 on Debian, installs locked dependencies, generates Prisma and compiles Next standalone output, then runs the startup entrypoint as the unprivileged Node image user on `0.0.0.0:$PORT` (default 3000). The final image must include `scripts/run-initial-migrations.mjs` and its imported `scripts/migration-ledger.mjs` helper as well as `scripts/start-container.sh`; the fixed CI smoke asserts the helper is present and readable. It supplies a dummy build-only `POSTGRES_DATABASE_URL` and a non-secret build-only Auth value; image construction performs no live DB query. Do not change those build placeholders into customer credentials. `/api/health` is unauthenticated and returns a constant-status success only when PostgreSQL responds to a bounded `SELECT 1`; it does not expose the error, URL or secret and does not verify application migrations or account provisioning. Local Preview returned `status: ok`; this is Development-only evidence, not Production health evidence.

## Gated first-run schema initialization

`WASTEOPS_RUN_INITIAL_MIGRATIONS` is off by default. Only the exact value `true` enables the initial migration gate. For the newly authorized Production attempt, the user-enabled gate is present. An enabled gate requires both `POSTGRES_DATABASE_URL` and the separate `POSTGRES_MIGRATION_DATABASE_URL`. They must identify the same host, port, database, and schema; Production also requires explicit, distinct database role names. The newly supplied protected URL values have not yet been validated against PostgreSQL.

Before applying anything, the runner verifies the exact three approved migration directories, their pinned SQL SHA-256 hashes, and PostgreSQL migration provider. It rejects unknown, partial, duplicate, failed, or rolled-back ledger history and an uninitialized schema containing unrelated tables, views, or sequences. It compares each successful applied `_prisma_migrations.checksum` with the pinned hash before accepting an already-complete baseline; mismatches fail closed. It invokes only `prisma migrate deploy` using the migration URL in a short-lived CLI subprocess, never calls a seed or executes custom data SQL, and verifies all three successful ledger rows before starting Next.js. Once the approved baseline is complete, later gated starts skip migration only after that checksum comparison. Any unexpected or changed migration set fails closed. The container entrypoint removes the gate flag, migration URL, and unused managed-MySQL `DATABASE_URL`/`DRIZZLE_DATABASE_URL` from the Next.js process environment before launching the app.

The gate does not provision database roles or application-table grants. The runtime role must have only the required DML and sequence access on application tables, no schema DDL or ownership privileges, and no access to `public._prisma_migrations`. CI proves this boundary in an isolated database; Production role grants remain unverified. After a successful approved baseline, remove the Production-only migration gate and stored migration URL and revoke the temporary migration role through the database operator. Keep the runtime URL in place.

## Runtime values and cookie policy

Production values must be supplied through the protected secret manager; never commit them or put them in a public compose file:

- `POSTGRES_DATABASE_URL`: the application's PostgreSQL URL, using certificate-validated TLS, network ACLs, connection-pool limits compatible with live instances, and a least-privilege runtime role with DML/sequence access only on application tables. It must not own schemas, create DDL, or read/write `public._prisma_migrations`.
- `POSTGRES_MIGRATION_DATABASE_URL`: a separate, protected Production-only URL for the one-time migration role. Its role must be distinct from the runtime role, have only required schema-migration privileges, and target the exact same host, port, database, and schema. The replacement value was supplied via protected input on 2026-11-03; its endpoint and privileges have not yet been verified.
- `AUTH_SECRET`: at least 32 random bytes generated and stored outside the image. Rotate through a controlled session-invalidation procedure.
- `WASTEOPS_RUN_INITIAL_MIGRATIONS`: optional protected Production-only exact string `true` for the one-time approved baseline; keep unset/off otherwise and remove it after success.
- `WASTEOPS_FIRST_ADMIN_BOOTSTRAP_TOKEN`: optional Production-only bearer secret for the one-time `POST /api/admin/bootstrap` endpoint. Generate at least 32 random bytes with a cryptographic RNG, store only through protected secret input, never place it in source, logs, chat, or a URL, and remove it from every running environment immediately after successful provisioning. Rotate it immediately if exposed.
- Any reverse proxy or tunnel in front of the app must preserve the public `Host` header. Next.js validates Server Actions by comparing the browser `Origin` with the forwarded host; if a proxy rewrites `Host`/`X-Forwarded-Host` to an internal address, every form action fails with `Invalid Server Actions request`. Development preview tunnels are handled by the `experimental.serverActions.allowedOrigins` allowlist built from `ALLOWED_DEV_ORIGINS` in `next.config.ts`; that allowlist is deliberately disabled when `NODE_ENV=production`, so production must forward the real host rather than widen it.
- Hosted production defaults to `AUTH_COOKIE_SECURE=true` and `AUTH_COOKIE_SAME_SITE=lax`. The embedded public-HTTPS Preview uses explicit `AUTH_COOKIE_SECURE=true` and `AUTH_COOKIE_SAME_SITE=none`; plain-HTTP localhost may opt out using the example's local-only `false/lax` values. Never infer cookie policy from `NODE_ENV` or an internal proxy request.
- `PORT`: container port if the platform supplies one (defaults to 3000); monitor `/api/health`.

A database URL must be a direct URI such as `postgresql://<role>:<percent-encoded-password>@<host>:5432/<database>?sslmode=require&schema=public` (or a provider-supported `postgres://` form). Enter the raw URI value only—do not include `POSTGRES_DATABASE_URL=`, `POSTGRES_MIGRATION_DATABASE_URL=`, quotes, shell commands, or whitespace. Percent-encode reserved characters in the username/password. Do not send credentials in chat. The runtime and migration URIs must use different Production roles but target the same database/schema.

Do not run `npm run db:seed` in Production. The initial administrator can be provisioned only through the guarded, production-only one-time bootstrap endpoint after deployment: send the minimum required identity fields in a bounded JSON body, authenticate with the protected bearer token, verify the generic `201 {"status":"created"}` result, and immediately remove the token from the secret manager and all instances. The endpoint is disabled without the token, uses a PostgreSQL advisory transaction lock, stores an Argon2id password hash, and records an audit event. Do not send the token or password through chat, query strings, logs, or an unprotected shell history. Invitation email is optional and configured with `BREVO_API_KEY` and `MAIL_FROM` (or the `SMTP_*` values on a host that allows outbound SMTP) in the section above; without them invitations are created but must be delivered manually. There is still no account-verification or password-reset channel. Public self-registration is intentionally disabled.

## Render + Supabase (recommended setup)

`render.yaml` deploys the Docker web service to Render and uses a Supabase PostgreSQL database. Render no longer provisions a database; `postgresql://` URLs come from Supabase.

Supabase exposes the same database through two connection shapes. The startup gate requires the runtime and migration URLs to share host, port, database and schema, so both values must use the **session-mode pooler** (port `5432`), not the direct `db.<ref>.supabase.co` host and not the transaction pooler on `6543`.

1. Create a Supabase project (Postgres 17, any region close to the Render region). Wait for it to finish provisioning.
2. In Supabase open **Project → Connect** and copy the **Session pooler** URI. It looks like `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`. Append `?schema=public` if the URI has no query string. This is `POSTGRES_MIGRATION_DATABASE_URL` — the owner connection, used only for the one-time migration and for creating the runtime role.
3. Choose a `POSTGRES_APP_PASSWORD` now (at least 12 characters, ideally 32+ random) and build `POSTGRES_DATABASE_URL` from the same URI by replacing the username with `wasteops_app.<ref>` and the password with that value, percent-encoded. Host, port, database and `schema` must stay byte-identical to step 2; the gate rejects a mismatch, and also rejects two URLs that name the same role.
4. Push the repository to GitHub, then in Render choose **New → Blueprint** → select the repository → **Apply**.
5. When Render asks for the `sync: false` values, paste `POSTGRES_APP_PASSWORD`, `POSTGRES_MIGRATION_DATABASE_URL` and `POSTGRES_DATABASE_URL` from steps 2–3. Leave `AUTH_URL` empty for now (it must be the final public origin) and leave the email values empty to deploy without email first.
6. After the first deploy, copy the service URL (`https://<service>.onrender.com`), set `AUTH_URL` to it, and redeploy. Auth.js requires this in production and refuses to guess its origin from the request host.
7. Provision the first administrator through the guarded `POST /api/admin/bootstrap` endpoint, then remove `WASTEOPS_FIRST_ADMIN_BOOTSTRAP_TOKEN`.
8. Optional: add `BREVO_API_KEY` and `MAIL_FROM` from the next section to turn on invitation email. A free instance must use the HTTPS API because it cannot reach SMTP ports.

On boot `scripts/start-container.sh` applies the approved migration bundle as the Supabase owner role, then creates or rotates `wasteops_app` with DML rights only, and finally starts the standalone server on `$PORT`. Row-level security is enforced because the runtime role is neither the table owner nor a superuser.

Two Supabase specifics matter here: the runtime role is created inside the project, so it must be re-provisioned by a redeploy whenever the database is reset or the password is rotated (`POSTGRES_APP_PASSWORD` rotation rotates it automatically); and the session pooler keeps a server connection per client, which is what Prisma needs — do not switch the runtime URL to the transaction pooler on port 6543. The free Render plan sleeps idle services, and the free Supabase plan pauses inactive projects: the first request after a pause is slow but recovers on its own.

The Blueprint has not been executed against a live Render or Supabase account from this environment, so treat steps 5–8 as untested until the first deploy completes.

## Invitation email

Staff accounts are invitation-only. When email is configured, creating an invitation emails a single-use link to the invitee; the same link is still shown once in the console as a backup. Without email the invitation is created and only the copyable link is produced — nothing is silently dropped, because the console states that email is not configured.

**Free Render instances cannot send SMTP.** They refuse outbound connections on ports 25, 465 and 587 (port 25 on every plan), so a mailbox login — Gmail included — can never deliver from a free service, however correct the password is. Use an HTTPS email API instead: it needs one API key and travels over port 443.

| Variable        | Notes                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `BREVO_API_KEY` | API key from Brevo → **SMTP & API → API keys**. When set, the app posts to `https://api.brevo.com/v3/smtp/email` and ignores the SMTP values.          |
| `MAIL_FROM`     | Required. A sender verified with the provider, e.g. `WasteOps <you@example.com>`; `Name <address>` is split into the name and address the API expects. |

Brevo's free plan allows 300 messages a day and needs no custom domain: one verified sender address is enough, and the sender must be that exact address or the API answers `400`. Check the settings before deploying with `npm run mail:check` (validates the key and reports the account) or `npm run mail:check you@example.com` (also sends a test message). Credentials are never printed.

Only the Brevo endpoint is implemented. Another provider with a JSON send API needs a small change to `sendViaBrevo` in `src/server/mail.ts`.

### SMTP fallback (paid instances)

On a paid instance, or any host that permits outbound SMTP, the `SMTP_*` values are used whenever `BREVO_API_KEY` is empty. `SMTP_HOST` empty disables email; port `587` uses STARTTLS and port `465` requires `SMTP_SECURE=true`.

Any provider that speaks SMTP works. For Resend use `smtp.resend.com`, port `587`, user `resend`, password = the API key. For SendGrid use `smtp.sendgrid.net`, port `587`, user `apikey`.

Gmail and Google Workspace no longer accept the account password for SMTP: authentication fails with `535-5.7.8 Username and Password not accepted`. Use `smtp.gmail.com`, port `587`, the full Gmail address as `SMTP_USER`, and a 16-character app password generated at Google Account → Security → 2-Step Verification → App passwords (2-Step Verification must be on). Revoke that app password to disable sending.

Delivery failures never block the invitation: the error is logged without credentials or the token, and the console names the cause — rejected key, unverified sender, blocked port, rejected sign-in — so the administrator knows what to change.

## Remaining Production security and operations gates

The user explicitly authorized the current release attempt despite these open items. Their acceptance authorizes the requested attempt; it does not mean the items below have been verified or remediated:

- Approve a supported identity path and its callback URLs, MFA for privileged users where supported, recovery, revocation, and account lifecycle. The current Auth.js dependency is a beta prerelease and has no self-service password reset or account verification.
- Provision distinct least-privilege runtime and migration roles. Verify both protected URLs target the same intended PostgreSQL endpoint/schema and use certificate-validated TLS and appropriate network ACLs. Confirm runtime access excludes `_prisma_migrations`. Confirm backups and a restore exercise.
- Production administrator provisioning remains pending. The guarded one-time endpoint is implemented and tested, but no Production bootstrap token or customer administrator credentials have been provisioned; do not use fictional demo accounts or the seed command in Production.
- Replace the process-local limiter with shared enforcement and test client-IP handling behind the actual trusted proxy. The bootstrap route adds only a process-local global attempt ceiling as defense-in-depth; it does not satisfy distributed rate limiting or trusted-proxy validation.
- Verify embedded-Preview cookies separately from ordinary same-site hosting; test CSP against actual map-tile and deployment origins.
- Confirm OpenStreetMap tile usage, attribution, and any commercial SLA before Production traffic.
- Review audit-trigger/role ownership and immutability needs; add external archival/retention if required.
- Complete customer-specific privacy and security review, WCAG review, load/connection-budget testing, user acceptance using customer-approved data, and operator training. Agree how simulation labels and the illustrative CO₂ factor will be presented.
- Set up deployment-secret rotation, CI protection/approval policy, schema migration ordering, logs/metrics/error alerts, backup/restore, rollback and incident-contact ownership.

The audited lockfile passes `npm audit --audit-level=moderate` with zero vulnerabilities. It retains the `minimatch` `11.0.3` override and updates Next.js / `eslint-config-next` to `16.4.6` plus Effect to `3.22.1` for the reviewed advisories. The exact current lockfile is checked by the CI audit job; rerun the moderate-or-higher audit before later releases.

## Release sequence and current attempt

1. Build and test a commit against isolated PostgreSQL using distinct runtime/migration roles (`npm ci`, `npm run db:generate`, `npm run db:deploy`, and the checks in `docs/TESTING.md`).
2. The user has replaced both protected Production URL values and reauthorized the current publication with exactly the three approved additive migrations on 2026-11-03. The next accepted canonical-main checkpoint will trigger auto-publication. The runner must continue to fail closed if URLs do not parse or match, roles are not distinct, endpoint access fails, the schema is unsafe, or migration history/hashes differ.
3. If all gate conditions pass and the migration completes, verify its exact ledger/checksum result and Production health. Then remove the Production-only gate and stored migration-role URL, and revoke that temporary database role through the database operator. Never run local test commands or seed data against Production.
4. Verify authentication and tenant boundaries, map attribution, reports, and audit outcomes using a designated non-Production tenant.
5. Promote operational use only after identity, acceptance and restore/recovery requirements have been addressed; preserve a previous image and compatible schema for rollback.

At the time of this revision, the current Production attempt is authorized but has not yet been verified. The old failed attempt made no database changes. No Production connection, migration, seed, initial-Admin provisioning, successful health check, or live deployment is claimed until evidence from the new attempt confirms it.

## Audit and CI update — 2026-11-23

The audited source hardens the one-time first-administrator endpoint, serializes concurrent bootstrap with a PostgreSQL advisory transaction lock and a fresh post-lock `READ COMMITTED` check, aligns PrismaPg model queries and explicit seeding with the connection URL's schema, applies explicit Preview cookie policy to Auth.js session/CSRF/callback cookies, and generates test-only bearer tokens at runtime. It adds no migration beyond the three pre-authorized additive migrations. Local evidence is 47/47 unit tests across 13 files, passing typecheck, lint, formatting, zero moderate-or-higher npm advisories, and an optimized production build using only loopback/dummy values. GitHub Actions run [45243981167](https://github.com/mesmeric-bee05/Smart-Waste-Management-Recycling-Monitoring-System-/actions/runs/45243981167) for exact commit `44623545361b13e09819cc3239c513276d2ede88` passed the isolated PostgreSQL concurrency test, Playwright suite, production build, audit, full-history Gitleaks scan/root canary, and container migration-gate smoke. No Production URL was used by these tests. The authorized release still requires the bound Manus checkpoint and subsequent direct deployment/migration verification; neither is claimed at this point-in-time note.
