const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const scripts = path.join(__dirname, "../scripts");
const read = name => fs.readFileSync(path.join(scripts, name), "utf8");
const withoutComments = source => source.replace(/--[^\r\n]*/gu, "").replace(/\/\*[\s\S]*?\*\//gu, "");
let PGlite;
let pgliteUnavailable;
try {
  ({ PGlite } = require(process.env.PHASE2_PGLITE_MODULE || "@electric-sql/pglite"));
} catch (error) {
  if (error.code !== "MODULE_NOT_FOUND") throw error;
  pgliteUnavailable = "Optional isolated PGlite is unavailable; set PHASE2_PGLITE_MODULE to the installed package.";
}

test("AR1, PM1, and ER1 catalog reports are transactionally read-only", () => {
  for (const name of [
    "20261203-account-cancellation-prerequisite-preflight.sql",
    "20261110-ar1-verify.sql",
    "20261127-pm1-verify.sql",
    "20261201-er1-preflight.sql",
    "20261201-er1-verify.sql"
  ]) {
    const sql = withoutComments(read(name)).toUpperCase();
    assert.match(sql, /BEGIN\s+READ\s+ONLY/u, name);
    assert.match(sql, /ROLLBACK\s*;/u, name);
    assert.doesNotMatch(sql, /\b(?:INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|DROP|GRANT|REVOKE|NOTIFY)\s+(?:INTO|FROM|TABLE|FUNCTION|INDEX|TYPE|POLICY|ROLE|PUBLIC|PGREST|ON|SCHEMA|SEQUENCE|TRIGGER)?/u, name);
  }
});

test("the cancellation prerequisite matches the canonical baseline table definition", () => {
  const baseline = fs.readFileSync(path.join(__dirname, "../supabase/City_health--Queuing.sql"), "utf8");
  const prerequisite = read("add-account-cancellation-requests.sql");
  for (const declaration of [
    "CREATE TYPE cancellation_request_status AS ENUM ('pending', 'approved', 'rejected')",
    "id bigint generated always as identity primary key",
    "doctor_id_num varchar(100) not null",
    "reason text not null",
    "status cancellation_request_status not null default 'pending'",
    "processed_by varchar(100)",
    "admin_notes text"
  ]) {
    assert.ok(baseline.toLowerCase().includes(declaration.toLowerCase()), `baseline missing ${declaration}`);
    assert.ok(prerequisite.toLowerCase().includes(declaration.toLowerCase()), `standalone prerequisite missing ${declaration}`);
  }
  assert.match(baseline, /TRUNCATE\s+TABLE\s+public\.counters/iu,
    "the canonical full installer is destructive and must not be used as the live prerequisite patch");
});

test("the isolated recovery database validates prerequisites and migration outputs in dependency order", () => {
  const helper = fs.readFileSync(path.join(__dirname, "helpers/recoveryDatabase.js"), "utf8");
  const ordered = [
    "add-account-cancellation-requests.sql",
    "20261110-ar1-preflight.sql",
    "20261110-ar1-staff-archive.sql",
    "20261110-ar1-verify.sql",
    "20261127-pm1-password-management.sql",
    "20261127-pm1-verify.sql",
    "20261201-er1-preflight.sql",
    "20261201-er1-email-recovery.sql",
    "20261201-er1-verify.sql"
  ].map(name => helper.indexOf(name));
  assert.ok(ordered.every(index => index >= 0));
  assert.deepEqual([...ordered].sort((a, b) => a - b), ordered);
  assert.match(read("20261201-er1-rollback.sql"), /ER1 rollback stopped/);
  assert.match(read("20261201-er1-rollback.sql"), /staff_recovery_audit/);
});

test("the guarded ER1 rollback refuses populated recovery data and preserves AR1/PM1", { skip: pgliteUnavailable }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qms-er1-rollback-"));
  let db;
  try {
    const isolated = await require("./helpers/recoveryDatabase").recoveryDatabase({ PGlite, dir });
    db = isolated.db;
    const rollback = read("20261201-er1-rollback.sql");

    await assert.rejects(db.exec(rollback), /ER1 rollback stopped: staff email data exists/u);
    await db.exec("ROLLBACK");
    const recoveryState = await db.query("SELECT pg_catalog.to_regclass('public.staff_recovery_challenges') AS table_name");
    assert.equal(recoveryState.rows[0].table_name, "staff_recovery_challenges");

    await db.query("UPDATE public.users SET email=NULL, email_verified_at=NULL");
    await db.exec("RESET ROLE");
    await db.exec(rollback);
    const objects = await db.query(`
      SELECT pg_catalog.to_regclass('public.staff_recovery_challenges') AS recovery_table,
             pg_catalog.to_regclass('public.staff_recovery_audit') AS recovery_audit,
             pg_catalog.to_regclass('public.staff_auth_sessions') AS sessions,
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
               AND table_name='users' AND column_name='must_change_password') AS pm1_column,
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
               AND table_name='users' AND column_name='archived_at') AS ar1_column
    `);
    assert.equal(objects.rows[0].recovery_table, null);
    assert.equal(objects.rows[0].recovery_audit, "staff_recovery_audit");
    assert.equal(objects.rows[0].sessions, "staff_auth_sessions");
    assert.equal(objects.rows[0].pm1_column, true);
    assert.equal(objects.rows[0].ar1_column, true);
  } finally {
    if (db) await db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
