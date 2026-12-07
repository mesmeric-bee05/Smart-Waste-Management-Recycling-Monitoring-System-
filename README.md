# WasteOps — Collection and Recycling Operations MVP

WasteOps is a software-only operational dashboard prototype for municipal waste collection teams. It provides organization-scoped staff access, collection-point management, scheduling and weight capture, a public request intake, operational reporting, OpenStreetMap views, and visibly simulated bin/vehicle records. It is a demo and workflow foundation; it is not an IoT, fleet-dispatch, environmental-measurement, or regulatory system.

## MVP boundary

The current build supports Admin, Supervisor and Collector roles; single-use invitation sign-up with self-service password changes and administrator role/suspension controls; collection-point registration and deactivation; guarded collection scheduling/status changes and per-category kilograms; dashboard/recycling summaries and filters; a limited public request intake; an append-only audit stream; filtered CSV/PDF reports; Leaflet/OpenStreetMap maps; a human-reviewed straight-line route-order preview; and optional, off-by-default 3D views (shader-driven bin fill and a circular-operations orb) with text/2D alternatives.

All seeded sites, users, weights, readings and vehicle pings are fictional. Telemetry and demo vehicle coordinates are marked `SIMULATED`. No physical devices, live GPS, MQTT, RFID, dispatch, road-network route optimization, SMS, carbon measurement, compliance filing, native mobile app or offline operation is connected. Invitation email is the only outbound channel, is optional, and sends nothing except the single-use invitation link. Carbon-equivalent values are provisional calculations using the illustrative `2.5 kg CO₂e/kg` factor for plastic, paper, glass and metal only; this is not a measured or independently verified outcome. See [the MVP boundary](docs/MVP-BOUNDARY.md) and [future work](docs/FUTURE-WORK.md).

## Stack

- Next.js App Router 16.4, React 19, strict TypeScript and Tailwind CSS
- PostgreSQL 16+; Prisma ORM 7.10.1 with the `pg` driver adapter
- Auth.js Credentials sessions, Argon2id password hashing, Zod validation, server-side RBAC and tenant filtering
- Leaflet/OpenStreetMap, Recharts, React Three Fiber/Drei with GLSL shader fill and spring/float motion (lazy, opt-in, reduced-motion aware), `@react-pdf/renderer`
- Vitest, Playwright, axe-core, ESLint, Prettier, GitHub Actions and Dependabot

Exact package versions are in `package.json` and `package-lock.json`. The current Auth.js v5 package is a prerelease. This software MVP is not cleared for production authentication until that dependency is replaced with a supported stable release or an approved identity provider, the deployment checklist is completed, and a security review is signed off.

## Local setup (Windows PowerShell)

Requirements: Node.js 22.13 or later, npm 10.9.9, Git, and Docker Desktop with Docker Compose. In PowerShell, run:

```powershell
Copy-Item .env.example .env
```

Open `.env` and replace `AUTH_SECRET` with a new random secret and all three `INITIAL_*_PASSWORD` values with unique, non-shared passwords of at least 12 characters. You can generate a secret without a third-party service:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

The values in `.env.example` are placeholders, not usable demo credentials. Do not use them as credentials on an internet-facing instance, do not copy a development `.env` to production, and never commit `.env`.

Start the local-only PostgreSQL service (its published port binds only to loopback):

```powershell
docker compose up -d postgres
npm ci
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Open `http://localhost:3000`. Sign in as `admin@example.test`, `supervisor@example.test`, or `collector@example.test`, using the password you set for that role in your own `.env`. All are fictional local demo users. The seed refuses to run until the administrator email and all three unique passwords are provided. Do not run the demo seed against shared or production data.

To stop only the local database container:

```powershell
docker compose down
```

Its local sample database persists in the `wasteops-postgres` named volume. To remove that volume, use `docker compose down -v` only if you intend to permanently delete that local fictional database.

## Useful commands

| Command                                   | Purpose                                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                             | Start the development server on port 3000                                    |
| `npm run build`                           | Regenerate Prisma client and build Next.js production output                 |
| `npm run start`                           | Start the production build; honors `PORT`                                    |
| `npm run db:generate`                     | Regenerate the Prisma 7 client                                               |
| `npm run db:migrate`                      | Create/apply a development migration; review generated SQL before committing |
| `npm run db:deploy`                       | Apply committed migrations; do not use on an unverified live database        |
| `npm run db:seed`                         | Idempotently add/update the fictional local demo records and Argon2id users  |
| `npm run db:studio`                       | Open Prisma Studio; treat displayed resident-request data as sensitive       |
| `npm run format` / `npm run format:check` | Format / check authored files                                                |
| `npm run lint`                            | Run ESLint                                                                   |
| `npm run typecheck`                       | Run strict TypeScript checks                                                 |
| `npm test`                                | Run domain/unit tests                                                        |
| `npm run mail:check`                      | Validate the invitation email settings, optionally sending a test message    |
| `npm run e2e`                             | Run serial Chromium browser and axe accessibility smoke tests                |
| `npm audit --audit-level=high`            | Check dependency advisories                                                  |

The browser suite needs a migrated and seeded disposable PostgreSQL database, the environment variables above, and Chromium. It starts the local app automatically unless a healthy local app already listens on port 3000.

## Key routes

Public: `/` (operations overview), `/login` (staff sign-in), `/signup` (invitation redemption), `/report` (resident request). Staff accounts are created only from an administrator invitation; there is no public self-registration. Authenticated: `/dashboard`, `/collection-points`, `/collections`, `/recycling`, `/telemetry`, `/requests`, `/reports`, `/audit` (Admin only), `/settings` (Admin only) and `/account` (profile and password change for every role). APIs include `POST /api/requests`, authorized `GET /api/reports/export`, simulation controls and the non-sensitive `/api/health`. Page routes are listed in `public/manus-routes.json`; APIs are intentionally excluded from that page manifest.

## Sign-up, invitations and accounts

1. An Administrator opens **Administration → Invite team member**, enters the person's name, work email and role, and copies the generated single-use link. When the deployment has invitation email configured, the same link is also emailed to that address; if delivery fails, the console states why and the copied link still works.
2. The invited person opens `/signup?token=…`, confirms their name and creates a password of at least 12 characters (letters and a number). The token is stored only as a SHA-256 hash, expires after 7 days and is burned on first redemption; every attempt is rate-limited and audited.
3. The new account is active immediately with the invited role. Anyone can open `/account` to change their password; Administrators can change roles or suspend accounts in **Administration**, with protection against removing the last active administrator or locking themselves out.

Invitations require migration `20261125120000_invitations`; apply it with `npm run db:deploy` before starting the application.

## Environment

See `.env.example`. The app expects `POSTGRES_DATABASE_URL`, `AUTH_SECRET`, explicit `AUTH_COOKIE_SECURE`/`AUTH_COOKIE_SAME_SITE` settings and the initial seed account values. `POSTGRES_MIGRATION_DATABASE_URL` is optional and must only be used with the explicit initial-migration gate for an approved isolated/new database; it uses a separate migration role, must target the same database/schema as the runtime URL, and is removed from the Next.js process environment before startup. Never run the gate or seed against Production without a separate approved release. For local HTTP use secure `false` and same-site `lax`. For public HTTPS inside the cross-site Manus Preview frame, set secure `true` and same-site `none` in that preview environment; for a normal first-party HTTPS production site, use secure cookies and an appropriate first-party SameSite policy. Never infer these cookie settings from `NODE_ENV` or an internal proxy request. Third-party-cookie restrictions may still affect embedded Preview.

Invitation email is optional and off until a deployment is given credentials. Use `BREVO_API_KEY` with a verified `MAIL_FROM` sender: it posts over HTTPS, which is the only path that works on a free Render instance because ports 25, 465 and 587 are blocked there. The `SMTP_*` values remain for paid instances. Without either, invitations are created and only the copyable link is produced. See [deployment readiness](docs/DEPLOYMENT.md).

## Architecture and operations

See [architecture and data model](docs/ARCHITECTURE.md), [security and residual risks](docs/SECURITY.md), [deployment readiness](docs/DEPLOYMENT.md), [testing and CI](docs/TESTING.md), [operations runbook](docs/OPERATIONS.md), [API surface](docs/API.md), and [technical references](docs/TECHNICAL-REFERENCES.md).

This repo contains a standalone Docker recipe for a separately managed Node/PostgreSQL deployment. No production database, identity provider, domain, secret store, backup policy, or internet-facing instance is configured by this code delivery. The Manus-managed application database is MySQL-compatible; this code intentionally uses PostgreSQL and has not been connected to that managed database.
