# Handover — live deployment of 13 December 2026

This page is the short starting point for whoever runs the deployed instance. The long reference is in [OPERATIONS.md](OPERATIONS.md) and [DEPLOYMENT.md](DEPLOYMENT.md).

## The running service

| Item            | Value                                                                             |
| --------------- | --------------------------------------------------------------------------------- |
| Public address  | `https://wasteops.onrender.com`                                                   |
| Host            | Render web service from `render.yaml` (free plan: idle sleep, about 45 s to wake) |
| Database        | Supabase PostgreSQL, session pooler, `eu-west-1`                                  |
| Source of truth | GitHub `main`; every push triggers a Render build                                 |
| Health          | `GET /api/health` returns `{"status":"ok"}` when PostgreSQL answers               |

## Accounts

One organisation, `WasteOps` (slug `wasteops-demo`). Accounts exist only by administrator invitation; there is no public sign-up.

- Administrator: the owner's university address. Password set by the owner and not stored here.
- Demo supervisor and demo collector accounts exist for the walkthrough. Suspend them in **Administration** before real use.

Old test accounts were suspended and anonymised rather than deleted, because the audit trail references them. They are hidden from the team list.

## Role boundaries

| Route                                                          | ADMIN | SUPERVISOR | COLLECTOR |
| -------------------------------------------------------------- | ----- | ---------- | --------- |
| `/dashboard`, `/collection-points`, `/collections`, `/account` | yes   | yes        | yes       |
| `/recycling`, `/telemetry`, `/requests`, `/reports`            | yes   | yes        | no        |
| `/audit`, `/settings`                                          | yes   | no         | no        |

Collectors see only collections assigned to them and cannot schedule work. `requirePageActor` and the service layer enforce the same table, so hiding a link is not the only control.

## Invitation email

`src/server/mail.ts` sends through Brevo with `BREVO_API_KEY`. It reads the account's verified senders, uses `MAIL_FROM` when that address is verified, and otherwise falls back to the account's own verified sender with a logged warning. Delivery status is read from the Brevo event log rather than assumed from an accepted HTTP call.

Current account state: one verified sender, zero verified domains. Mail leaves through Brevo's shared `brevosend.com` host, so strict filters may score it as spam. To send from an owned domain, verify it under **Senders, Domains** in Brevo, add the DNS records, then set `MAIL_FROM`.

## Operational notes

- Demo data is seeded directly against Supabase (the Prisma seed cannot reach the pooler over TLS from this workspace). Rows are marked `SIMULATED`.
- `BREVO_API_KEY` and `MAIL_FROM` are `sync: false` in `render.yaml`, so they can only be set in the Render dashboard.
- Reports and audit events are append-only; the database trigger rejects updates and deletes.
- The free Supabase project pauses after about a week without traffic.

## Routine checks

Before a push: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. After a deploy: open `/api/health`, sign in as each role, and send one invitation.
