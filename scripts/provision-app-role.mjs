import "dotenv/config";
import pg from "pg";

/**
 * Creates (or rotates) the least-privilege runtime database role and grants it
 * the DML rights the application needs. Row-level security is only enforced for
 * a role that is neither the table owner nor a superuser, so the app must not
 * connect as the migration role.
 *
 * Usage:
 *   POSTGRES_APP_PASSWORD=<password> npm run db:app-role
 *
 * Reads the owner connection from POSTGRES_MIGRATION_DATABASE_URL (falling back
 * to POSTGRES_DATABASE_URL when the runtime URL is still the owner URL).
 */

const adminUrl = process.env.POSTGRES_MIGRATION_DATABASE_URL?.trim() || process.env.POSTGRES_DATABASE_URL;
const appUser = process.env.POSTGRES_APP_ROLE?.trim() || "wasteops_app";
const appPassword = process.env.POSTGRES_APP_PASSWORD;

if (!adminUrl) throw new Error("POSTGRES_MIGRATION_DATABASE_URL or POSTGRES_DATABASE_URL is required.");
if (!appPassword || appPassword.length < 12)
  throw new Error("POSTGRES_APP_PASSWORD (at least 12 characters) is required.");
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(appUser)) throw new Error("POSTGRES_APP_ROLE is not a valid role name.");

const database = decodeURIComponent(new URL(adminUrl).pathname.replace(/^\/+/, ""));
const { Client } = pg;

const client = new Client({ connectionString: adminUrl });

try {
  await client.connect();
  const exists = await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [appUser]);
  if (exists.rowCount === 0) {
    await client.query(
      `CREATE ROLE ${quoteIdent(appUser)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
  }
  // Set (or rotate) the password without ever printing it. Managed PostgreSQL
  // services such as Supabase let their owner role set a password but refuse an
  // attribute change (SQLSTATE 42501), so the attributes are only tightened
  // where permitted and then verified explicitly below.
  try {
    await client.query(
      `ALTER ROLE ${quoteIdent(appUser)} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
  } catch (error) {
    if (error?.code !== "42501") throw error;
  }
  const passwordLiteral = await client.query("SELECT quote_literal($1) AS literal", [appPassword]);
  await client.query(`ALTER ROLE ${quoteIdent(appUser)} PASSWORD ${passwordLiteral.rows[0].literal}`);

  const attributes = await client.query(
    "SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = $1",
    [appUser],
  );
  const role = attributes.rows[0];
  if (
    !role ||
    !role.rolcanlogin ||
    role.rolsuper ||
    role.rolcreatedb ||
    role.rolcreaterole ||
    role.rolbypassrls
  ) {
    throw new Error(`The runtime role ${appUser} has privileges it must not have; refusing to continue.`);
  }

  await client.query(`GRANT CONNECT ON DATABASE ${quoteIdent(database)} TO ${quoteIdent(appUser)}`);
  await client.query(`GRANT USAGE ON SCHEMA public TO ${quoteIdent(appUser)}`);
  await client.query(`REVOKE CREATE ON SCHEMA public FROM ${quoteIdent(appUser)}`);
  await client.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quoteIdent(appUser)}`,
  );
  await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quoteIdent(appUser)}`);
  await client.query(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${quoteIdent(appUser)}`,
  );
  await client.query(
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${quoteIdent(appUser)}`,
  );
  // The runtime role never needs to change the migration ledger.
  await client
    .query(`REVOKE ALL ON TABLE "_prisma_migrations" FROM ${quoteIdent(appUser)}`)
    .catch(() => undefined);

  console.log(`Runtime role ${appUser} is ready with DML rights and no bypass of row-level security.`);
} finally {
  await client.end();
}

function quoteIdent(value) {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(value)) throw new Error("Unsafe SQL identifier.");
  return `"${value}"`;
}
