const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHarness, createDatabase } = require("./helpers/queueHarness");
const NOW = Date.parse("2026-11-30T12:00:00+08:00");
const doctor = n => ({ id_num: `admin${n}`, role: "admin", doctor_name: `Doctor ${n}` });
function setup() {
  const database = createDatabase(); database.patient_assignment_history = []; database.patient_records = [];
  for (let n = 1; n <= 3; n++) for (let i = 1; i <= 23; i++) database.patients.push({ id: n * 100 + i, id_num: `Synthetic doctor ${n} patient ${i}`, queue_number: `D${n}-${i}`, counter_id: `Doctor ${n}`, status: "cancelled", created_at: "2026-11-30T00:00:00Z", completed_at: "2026-11-30T01:00:00Z", service_type: "medical_consultation", vulnerability_flags: [], reason: "Recorded reason" });
  return createHarness({ database, clock: { now: NOW } });
}
test("each doctor can read/export only its own analytics; pagination/search are backend scoped", async () => {
  const h = setup();
  for (let n = 1; n <= 3; n++) {
    const summary = await h.request("GET", "/doctor/analytics", {}, doctor(n));
    assert.equal(summary.status, 200, JSON.stringify(summary.body)); assert.equal(summary.body.data.metrics.assigned, 23);
    assert.equal(summary.headers["Cache-Control"], "no-store"); assert.equal(summary.body.data.entries, undefined);
    assert.equal(JSON.stringify(summary.body).includes("Synthetic doctor"), false, "summary never loads patient identities");
    const records = await h.request("GET", "/doctor/analytics/records", {}, doctor(n), { page: "2", limit: "20" });
    assert.equal(records.status, 200); assert.equal(records.body.data.rows.length, 3); assert.equal(records.body.data.total, 23);
    assert.ok(records.body.data.rows.every(row => row.queue_number.startsWith(`D${n}-`)));
    const searched = await h.request("GET", "/doctor/analytics/records", {}, doctor(n), { search: `D${n}-23` });
    assert.equal(searched.body.data.rows.length, 1);
    const csv = await h.request("GET", "/doctor/analytics/export", {}, doctor(n));
    assert.equal(csv.status, 200); assert.match(csv.headers["Content-Type"], /text\/csv/); assert.ok(csv.body.includes(`Synthetic doctor ${n} patient 23`));
    for (let other = 1; other <= 3; other++) if (other !== n) assert.equal(csv.body.includes(`Synthetic doctor ${other} patient`), false);
  }
  assert.ok(h.database.calls.every(call => call.action === "select"), "reporting never issues writes or RPCs");
});
test("identity tampering, Front Desk, Superadmin, unauthenticated and changed account assignments are denied", async () => {
  const h = setup();
  for (const path of ["/doctor/analytics", "/doctor/analytics/records", "/doctor/analytics/export"]) {
    assert.equal((await h.request("GET", path, {}, null)).status, 401);
    assert.equal((await h.request("GET", path, {}, { id_num: "frontdesk", role: "admin", doctor_name: null })).status, 403);
    assert.equal((await h.request("GET", path, {}, { id_num: "superadmin", role: "superadmin" })).status, 403);
    assert.equal((await h.request("GET", path, {}, doctor(1), { doctorId: "Doctor 2" })).status, 403);
  }
  h.database.users.find(user => user.id_num === "admin1").doctor_name = "Doctor 2";
  assert.equal((await h.request("GET", "/doctor/analytics", {}, doctor(1))).status, 403);
});
test("database failure is sanitized and never replaced by zero/fallback; invalid filters return 400", async () => {
  const h = setup();
  assert.equal((await h.request("GET", "/doctor/analytics", {}, doctor(1), { priority: "invalid" })).status, 400);
  h.database.beforeQuery = query => query.table === "patients" ? { data: null, error: { message: "SQL SECRET" } } : null;
  const response = await h.request("GET", "/doctor/analytics", {}, doctor(1));
  assert.equal(response.status, 503); assert.equal(response.body.success, false); assert.equal(JSON.stringify(response.body).includes("SECRET"), false);
  assert.equal(h.service.getQueueStorageMode(), "supabase");
});
test("linked names are authorized and records omit unrelated confidential fields", async () => {
  const h = setup(); h.database.patients[0].patient_record_id = 99; h.database.patient_records.push({ id: 99, full_name: "Linked Synthetic Name" });
  const response = await h.request("GET", "/doctor/analytics/records", {}, doctor(1), { search: "Linked Synthetic Name" });
  assert.equal(response.status, 200); assert.equal(response.body.data.rows.length, 1);
  for (const key of ["mobile_number", "philhealth_id", "birthdate", "vulnerability_flags", "confirmed_by", "patient_record_id"]) assert.equal(key in response.body.data.rows[0], false);
});
