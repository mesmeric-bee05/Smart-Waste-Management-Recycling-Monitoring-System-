#!/bin/sh
set -eu

# Applies the approved initial migration bundle through the owner connection and
# verifies the ledger before the application starts.
node /app/scripts/run-initial-migrations.mjs

# Create or rotate the least-privilege runtime role so row-level security is
# actually enforced. Without this the app would connect as the table owner,
# which bypasses its own policies in PostgreSQL.
if [ -n "${POSTGRES_APP_PASSWORD:-}" ]; then
  node /app/scripts/provision-app-role.mjs
else
  echo "[wasteops-db] POSTGRES_APP_PASSWORD is not set; skipping runtime role provisioning." >&2
fi

# This application intentionally uses external PostgreSQL, not the platform's MySQL database.
unset POSTGRES_MIGRATION_DATABASE_URL WASTEOPS_RUN_INITIAL_MIGRATIONS DATABASE_URL DRIZZLE_DATABASE_URL POSTGRES_APP_PASSWORD
exec node /app/server.js
