import { readFile } from "node:fs/promises";
import pg from "pg";

// Only the approved Finance production build may apply this isolated migration.
// Keep the connection inside Vercel; never emit its URL, keys or raw DB errors.
if (process.env.VERCEL === "1" && process.env.VERCEL_ENV === "production" &&
    process.env.APP_URL?.replace(/\/$/, "") === "https://notion-expense-app-nine.vercel.app") {
  let db;
  try {
    const url = new URL(process.env.DATABASE_URL);
    if (!url.hostname.endsWith(".supabase.co") && !url.hostname.endsWith(".pooler.supabase.com")) throw new Error();
    if (url.searchParams.has("sslcert") || url.searchParams.has("sslkey")) throw new Error();
    const caModule = await readFile(new URL("../lib/supabase-ca.ts", import.meta.url), "utf8");
    const ca = caModule.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)?.[0];
    if (!ca || !process.env.CRON_SECRET || !process.env.FINANCE_VAPID_PUBLIC ||
        !process.env.FINANCE_VAPID_PRIVATE || !process.env.FINANCE_VAPID_SUBJECT) throw new Error();
    url.searchParams.delete("sslmode");
    url.searchParams.delete("sslrootcert");
    db = new pg.Client({
      connectionString: url.toString(), ssl: {ca, rejectUnauthorized: true},
      connectionTimeoutMillis: 8000, statement_timeout: 8000
    });
    await db.connect();
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(84501325)");
    const {rows:[check]} = await db.query(`SELECT
      to_regclass('public.finance_push_devices') IS NOT NULL AS companion,
      to_regclass('public.finance_balance_reminder_devices') IS NOT NULL AS weekly`);
    if (!check.companion) throw new Error();
    if (!check.weekly) await db.query(await readFile(
      new URL("../supabase/migrations/20261215160000_weekly_balance_reminder.sql", import.meta.url), "utf8"));
    const {rows:[schema]} = await db.query(`SELECT relrowsecurity,
      has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE') AS anon_access,
      has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE,DELETE') AS client_access,
      has_table_privilege(current_user, oid, 'SELECT') AND has_table_privilege(current_user, oid, 'INSERT')
        AND has_table_privilege(current_user, oid, 'UPDATE') AND has_table_privilege(current_user, oid, 'DELETE') AS server_access
      FROM pg_class WHERE oid=to_regclass('public.finance_balance_reminder_devices')`);
    if (!schema?.relrowsecurity || schema.anon_access || schema.client_access || !schema.server_access) throw new Error();
    await db.query("COMMIT");
    console.log("Weekly balance reminder schema verified.");
  } catch {
    if (db) await db.query("ROLLBACK").catch(() => {});
    console.error("Weekly balance reminder schema could not be verified; refusing to release this build.");
    process.exitCode = 1;
  } finally {
    if (db) await db.end().catch(() => {});
  }
}
