# Performance and accessibility audit

Two audits, both run against the optimized production build (`npm run build` then
`next start`), not the development server, so route compilation and HMR are out
of the numbers. The database was the local PostgreSQL instance with the seeded
demo organization (5 users, 51 collection points, 250 collections, 717 bin
readings) and the app connected through the least-privilege `wasteops_app` role,
so the row-level-security transaction wrapper is in every measured query.

## Page response times

Measured with `node scripts/measure-pages.mjs http://127.0.0.1:3001`, which signs
in through the credentials provider and then requests each page four times: one
warm-up (discarded) and three recorded runs, reported as the median. "TTFB" is
the time until response headers arrive; "total" includes reading the body; "HTML"
is the uncompressed response size.

| Page                 | Status | Median TTFB | Median total | HTML   |
| -------------------- | ------ | ----------- | ------------ | ------ |
| `/login`             | 307    | 12 ms       | 13 ms        | 7 kB   |
| `/dashboard`         | 200    | 57 ms       | 59 ms        | 61 kB  |
| `/collections`       | 200    | 93 ms       | 99 ms        | 527 kB |
| `/collection-points` | 200    | 85 ms       | 91 ms        | 511 kB |
| `/requests`          | 200    | 27 ms       | 29 ms        | 70 kB  |
| `/reports`           | 200    | 36 ms       | 37 ms        | 34 kB  |
| `/telemetry`         | 200    | 40 ms       | 43 ms        | 153 kB |
| `/recycling`         | 200    | 32 ms       | 33 ms        | 32 kB  |
| `/audit`             | 200    | 24 ms       | 27 ms        | 160 kB |
| `/settings`          | 200    | 28 ms       | 30 ms        | 42 kB  |

Every console page answers in under 100 ms on this machine. The 307 for `/login`
is correct: a signed-in administrator is redirected to `/dashboard`.

### Findings

1. **Two table pages carry most of the payload.** `/collections` and
   `/collection-points` render their full capped result set server-side (200
   collections, 51 points plus capacity and reading detail), which is 527 kB and
   511 kB of HTML. The queries already have `take` caps, so this is a page-size
   problem, not an unbounded query. If these pages get slower as the demo data
   grows, the fix is pagination or a virtualised table on the client; both change
   the interaction model, so they were not done as part of an audit.
2. **Row-level security did not show up as latency.** The 9-query dashboard, the
   busiest read path, answers in 57 ms with the context transaction in place. No
   before/after number is claimed here because the comparison was not measured on
   this build.
3. **The map is the heaviest client-side element** (`/collection-points`,
   `/telemetry`). Tiles are third-party images loaded from
   `tile.openstreetmap.org`; they are excluded from the page HTML and cannot be
   measured with the script above. Leaflet is loaded through a client component,
   so the console shell renders before it.
4. **Static assets are immutable and cached.** Next.js fingerprints its build
   output and serves it with long-lived cache headers; only the HTML pages are
   dynamic.

## Accessibility

`tests/e2e/roles.spec.ts` runs axe-core with the `wcag2a`, `wcag2aa`, `wcag21a`
and `wcag21aa` rule sets against all ten administrator console pages, and again
on the dashboard for the supervisor and collector roles. It also loads every
console page at a 390 × 844 viewport and fails on page-level horizontal overflow.

Current result: no axe violations on any audited page in any role, and no
horizontal overflow at 390 px.

Two real defects were found and fixed by this audit:

1. **Table column labels failed WCAG AA contrast.** `.data-table th` (and the
   per-cell labels used in the phone card layout) used `#6a7d78` at 10 px, which
   is about 4.4:1 on white — below the 4.5:1 requirement for small text. Changed
   to `#566a65` (5.7:1 on white, 5.2:1 on the row hover tint).
2. **The collection-point map announced itself as an image while containing
   focusable markers.** `role="img"` on the map frame produced a
   `nested-interactive` violation, and the Leaflet markers themselves are
   `role="button"` elements without an accessible name (`aria-command-name`).
   The frame is now `role="group"` with the same label, and every marker carries a
   `title` ("code · name", vehicle markers flagged as simulated) so it has a name.

Not covered by this audit: colour contrast inside third-party map tiles and
popups, keyboard-only traversal of the whole console (axe checks structure, not
flow), screen-reader output, and the public landing page beyond the checks in
`smoke.spec.ts`.
