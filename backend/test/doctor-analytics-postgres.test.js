// Disposable PostgreSQL only. The real routes/JWT/session validation and report queries run
// over PGlite. No .env, Supabase connection or application seed script is loaded.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { liveKnownDatabase } = require("./helpers/liveKnownSchema");
const { createPgBackendHarness } = require("./helpers/pgBackendHarness");
let PGlite, unavailable;
try { ({ PGlite } = require(process.env.PHASE2_PGLITE_MODULE || "@electric-sql/pglite")); }
catch (error) { if (error.code !== "MODULE_NOT_FOUND") throw error; unavailable = "Optional isolated PGlite is unavailable."; }

test("Doctor Analytics: real SQL scoping, real JWT/session guards, filters, exports and read-only queries", { skip: unavailable }, async () => {
  const db = await liveKnownDatabase(PGlite);
  try {
    await db.exec(`ALTER TABLE public.users ADD COLUMN display_name text, ADD COLUMN archived_at timestamptz, ADD COLUMN must_change_password boolean DEFAULT false;
      ALTER TABLE public.patients ADD COLUMN confirmed_at timestamptz, ADD COLUMN patient_record_id bigint;
      CREATE TABLE public.patient_records (id bigint PRIMARY KEY, full_name text);
      CREATE TABLE public.patient_assignment_history (id bigint PRIMARY KEY, patient_id bigint, previous_doctor text, new_doctor text, reason text, created_at timestamptz);
      ALTER ROLE service_role BYPASSRLS; GRANT ALL ON public.patient_records, public.patient_assignment_history TO service_role;
      SET TIME ZONE 'UTC'; SET ROLE service_role;`);
    for (const [id, role, doctor] of [["admin1", "admin", "Doctor 1"], ["admin2", "admin", "Doctor 2"], ["admin3", "admin", "Doctor 3"], ["frontdesk", "admin", null], ["superadmin", "superadmin", null]]) {
      await db.query("INSERT INTO public.users(id_num,password,role,doctor_name) VALUES ($1,$2,$3,$4)", [id, bcrypt.hashSync(`synthetic-${id}-password`, 4), role, doctor]);
    }
    const log = [], h = createPgBackendHarness({ query: (sql, values) => db.query(sql, values) }, { onRequest: request => log.push(request) });
    const tokens = {};
    for (const id of ["admin1", "admin2", "admin3", "frontdesk", "superadmin"]) tokens[id] = (await h.login(id, `synthetic-${id}-password`)).token;
    // Yesterday's timestamps work regardless of host timezone or test execution date.
    const { rows: [{ date }] } = await db.query("SELECT ((now() AT TIME ZONE 'Asia/Manila')::date - 1)::text AS date");
    for (let n = 1; n <= 3; n++) {
      await db.query("INSERT INTO public.patients(id_num,queue_number,counter_id,status,service_type,created_at,called_at,consultation_started_at,completed_at,vulnerability_flags) VALUES ($1,$2,$3,'completed','medical_consultation',$4,$5,$6,$7,$8)",
        [`Synthetic SQL doctor ${n}`, `MC-${n}`, `Doctor ${n}`, `${date}T08:00:00+08:00`, `${date}T08:10:00+08:00`, `${date}T08:20:00+08:00`, `${date}T08:40:00+08:00`, '["senior","pwd"]']);
      await db.query("INSERT INTO public.patients(id_num,queue_number,counter_id,status,service_type,created_at,vulnerability_flags) VALUES ($1,$2,$3,'waiting','nutrition',$4,'[]')", [`Synthetic unserved ${n}`, `N-${n}`, `Doctor ${n}`, `${date}T09:00:00+08:00`]);
    }
    log.length = 0;
    for (let n = 1; n <= 3; n++) {
      const token = tokens[`admin${n}`];
      const result = await h.request("GET", "/doctor/analytics", { token, query: { period: "yesterday" } });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.deepEqual([result.body.data.metrics.assigned, result.body.data.metrics.completed, result.body.data.metrics.unserved, result.body.data.metrics.completion_rate], [2, 1, 1, 50]);
      assert.equal(result.body.data.metrics.avg_wait_minutes, 20); assert.equal(result.body.data.metrics.avg_consultation_minutes, 20);
      const rows = await h.request("GET", "/doctor/analytics/records", { token, query: { period: "yesterday" } });
      assert.equal(rows.status, 200); assert.equal(rows.body.data.total, 1); assert.equal(rows.body.data.rows[0].patient_name, `Synthetic unserved ${n}`);
      const csv = await h.request("GET", "/doctor/analytics/export", { token, query: { period: "yesterday", outcome: "all" } });
      assert.equal(csv.status, 200); assert.ok(csv.body.includes(`Synthetic SQL doctor ${n}`)); assert.equal(csv.body.includes(`Synthetic SQL doctor ${n % 3 + 1}`), false);
      assert.equal((await h.request("GET", "/doctor/analytics", { token, query: { doctor: `Doctor ${n % 3 + 1}` } })).status, 403);
    }
    assert.equal((await h.request("GET", "/doctor/analytics")).status, 401);
    assert.equal((await h.request("GET", "/doctor/analytics", { token: "invalid" })).status, 403);
    for (const id of ["frontdesk", "superadmin"]) assert.equal((await h.request("GET", "/doctor/analytics", { token: tokens[id] })).status, 403);
    assert.ok(log.filter(request => request.table === "patients").length > 0);
    assert.ok(log.filter(request => request.table).every(request => request.action === "select"), "all report table operations are SELECT");
    await db.query("UPDATE public.users SET doctor_name='Doctor 2' WHERE id_num='admin1'");
    assert.equal((await h.request("GET", "/doctor/analytics", { token: tokens.admin1 })).status, 401, "persisted session validation rejects a changed assignment");
  } finally { await db.close(); }
});
