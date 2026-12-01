const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHarness } = require("./helpers/queueHarness");
const { readFilters, buildReport, classifyVisit, priorityFlags, csvCell, buildCsv, recordRows } = require("../src/services/doctorAnalyticsService");
const helpers = createHarness().service;
const NOW = new Date("2026-11-30T12:00:00+08:00"), account = { id_num: "admin1", doctor: "Doctor 1" };
const at = (clock, date = "2026-11-30") => `${date}T${clock}:00+08:00`;
const row = (id, extra = {}) => ({ id, counter_id: "Doctor 1", service_type: "medical_consultation", created_at: at("08:00"), status: "waiting", vulnerability_flags: [], ...extra });
const complete = (id, extra = {}) => row(id, { status: "completed", called_at: at("08:10"), consultation_started_at: at("08:20"), completed_at: at("08:40"), ...extra });
const report = (visits, query = {}, assignments = []) => buildReport({ visits, assignments, account, filters: readFilters(query, account, NOW), now: NOW, helpers, offeredServices: helpers.OFFERED_SERVICES });

test("six metrics use distinct visit ids, one registration cohort, valid durations and exclusive outcomes", () => {
  const r = report([complete(1), complete(1), complete(2, { consultation_started_at: at("08:30"), completed_at: at("09:10"), vulnerability_flags: ["senior", "pwd"] }),
    row(3), row(4, { status: "cancelled", completed_at: at("09:00"), reason: "Left" }), complete(5, { counter_id: "Doctor 2" }), row(6, { counter_id: null }),
    row(7, { status: "serving", called_at: at("10:00"), consultation_started_at: at("10:05") })]);
  assert.equal(r.metrics.assigned, 5); assert.equal(r.metrics.completed, 2); assert.equal(r.metrics.unserved, 1);
  assert.equal(r.metrics.avg_consultation_minutes, 30); assert.equal(r.metrics.consultation_samples, 2);
  assert.equal(r.metrics.avg_wait_minutes, (20 + 30 + 125) / 3); assert.equal(r.metrics.wait_samples, 3);
  assert.equal(r.metrics.completion_rate, 40);
  assert.equal(r.charts.outcomes.reduce((sum, item) => sum + item.count, 0), r.metrics.assigned);
  assert.equal(r.charts.services.length, 13); assert.equal(r.charts.services.reduce((sum, item) => sum + item.count, 0), 2);
  assert.equal(r.charts.priorities.find(item => item.key === "senior").count, 1);
  assert.equal(r.charts.priorities.find(item => item.key === "pwd").count, 1);
  assert.equal(r.charts.priorities.find(item => item.key === "regular").count, 4);
});

test("no valid duration records means null, and empty completion rate is not zero", () => {
  const empty = report([]);
  assert.equal(empty.metrics.assigned, 0); assert.equal(empty.metrics.completion_rate, null);
  assert.equal(empty.metrics.avg_wait_minutes, null); assert.equal(empty.metrics.avg_consultation_minutes, null);
  assert.equal(empty.charts.trend.length, 24); assert.equal(empty.charts.arrivals.length, 24); assert.deepEqual(empty.charts.busiest_hours, []);
  const r = report([complete(1, { consultation_started_at: null }), complete(2, { completed_at: at("08:15") }), complete(3, { consultation_started_at: at("07:55") }), row(4, { status: "cancelled" })]);
  assert.equal(r.metrics.completed, 0); assert.equal(r.metrics.consultation_samples, 0); assert.equal(r.metrics.avg_consultation_minutes, null);
  assert.equal(r.charts.outcomes.find(item => item.key === "undetermined").count, 4);
});

test("calendar presets, Monday week, Manila midnight, custom bounds and invalid inputs", () => {
  assert.equal(readFilters({}, account, new Date("2026-11-29T16:00:00Z")).from, "2026-11-30");
  assert.equal(readFilters({ period: "yesterday" }, account, NOW).from, "2026-11-29");
  assert.equal(readFilters({ period: "week" }, account, NOW).from, "2026-11-30");
  assert.equal(readFilters({ period: "week" }, account, NOW).to, "2026-12-06");
  assert.equal(readFilters({ period: "month" }, account, NOW).from, "2026-11-01");
  const range = readFilters({ period: "custom", from: "2026-11-01", to: "2026-11-30" }, account, NOW);
  assert.equal(range.start, "2026-10-31T16:00:00.000Z"); assert.equal(range.end, "2026-11-30T16:00:00.000Z");
  for (const query of [{ period: "custom", from: "2026-02-30", to: "2026-03-01" }, { period: "custom", from: "2026-11-30", to: "2026-11-01" },
    { period: "custom", from: "2020-01-01", to: "2026-11-30" }, { service: "injection" }, { priority: "x" }, { outcome: "no-show" }, { page: "0" }, { limit: "101" }, { period: ["today"] }, { search: "x".repeat(101) }]) assert.throws(() => readFilters(query, account, NOW));
  for (const key of ["doctor", "doctor_id", "doctorId", "doctor_name", "counter_id", "counterId", "account", "id_num"]) assert.throws(() => readFilters({ [key]: "Doctor 2" }, account, NOW), error => error.statusCode === 403);
});

test("current-day waiting and serving stay active; historical unserved uses recorded evidence", () => {
  const classify = value => classifyVisit(value, NOW.getTime());
  assert.equal(classify(row(1)).outcome, "waiting");
  assert.equal(classify(row(1, { status: "serving", called_at: at("09:00") })).outcome, "serving");
  assert.equal(classify(row(1, { status: "serving", called_at: at("09:00"), consultation_started_at: at("09:05") })).outcome, "serving");
  const yesterday = row(1, { created_at: at("08:00", "2026-11-29") });
  assert.equal(classify(yesterday).classification, "not_confirmed");
  assert.equal(classify({ ...yesterday, confirmed_at: at("08:10", "2026-11-29") }).classification, "not_called");
  assert.equal(classify({ ...yesterday, status: "serving", called_at: at("08:20", "2026-11-29") }).classification, "consultation_not_started");
  assert.equal(classify({ ...yesterday, status: "serving", called_at: at("08:20", "2026-11-29"), consultation_started_at: at("08:25", "2026-11-29") }).outcome, "incomplete");
  assert.equal(classify(row(1, { status: "cancelled", completed_at: at("10:00") })).classification, "cancelled_before_consultation");
  assert.equal(classify(row(1, { status: "cancelled", consultation_started_at: at("09:00"), completed_at: at("10:00") })).outcome, "incomplete");
});

test("cross-date completions stay in their registration cohort and do not include unrelated completions", () => {
  const yesterday = complete(1, { created_at: at("23:00", "2026-11-29"), called_at: at("23:40", "2026-11-29"), consultation_started_at: at("23:50", "2026-11-29"), completed_at: at("00:10") });
  const r = report([yesterday, complete(2)], { period: "yesterday" });
  assert.equal(r.metrics.assigned, 1); assert.equal(r.metrics.completed, 1); assert.equal(r.metrics.avg_consultation_minutes, 20); assert.equal(r.metrics.completion_rate, 100);
});

test("transfers, release events and assignment conflicts cannot duplicate a visit or claim another doctor's duration", () => {
  const assignment = (patient_id, new_doctor, reason = "round_robin_assignment", clock = "08:00") => ({ id: patient_id, patient_id, new_doctor, previous_doctor: "Doctor 2", reason, created_at: at(clock) });
  const r = report([complete(1), complete(2), row(3), row(4), row(5, { counter_id: null })], {}, [assignment(1, "Doctor 1", "staff_transfer", "08:30"),
    assignment(2, "Doctor 2"), assignment(3, null, "doctor_unavailable"), assignment(4, "Doctor 2", "intervention_required")]);
  assert.equal(r.metrics.assigned, 2); assert.equal(r.metrics.completed, 1); assert.equal(r.metrics.consultation_samples, 0); assert.equal(r.metrics.wait_samples, 0);
  assert.equal(r.quality.transferred_durations_excluded, 1); assert.equal(r.quality.assignment_conflicts_excluded, 2);
});

test("service and overlapping priority filters affect the cohort while outcome/search affect only records", () => {
  const visits = [complete(1, { vulnerability_flags: ["senior", "pwd"], queue_number: "MC-001", id_num: "Synthetic A" }), row(2, { vulnerability_flags: ["senior"], status: "cancelled", completed_at: at("10:00"), queue_number: "MC-002", id_num: "Synthetic B" }), complete(3, { service_type: "nutrition", vulnerability_flags: ["senior"] })];
  const r = report(visits, { priority: "senior", service: "medical_consultation", outcome: "unserved" });
  assert.equal(r.metrics.assigned, 2); assert.equal(r.metrics.completion_rate, 50);
  assert.equal(r.charts.services.length, 1);
  const filters = readFilters({ priority: "senior", service: "medical_consultation", outcome: "unserved", search: "MC-002" }, account, NOW);
  assert.equal(recordRows(r, filters).length, 1); assert.equal(recordRows(r, filters)[0].classification, "cancelled_before_consultation");
  assert.equal(report(visits, { priority: "pwd" }).metrics.assigned, 1);
  assert.equal(report(visits, { priority: "regular" }).metrics.assigned, 0);
});

test("priority parsing ignores cancellation metadata, deduplicates classifications and never invents Regular", () => {
  assert.deepEqual(priorityFlags({ vulnerability_flags: ["senior", "senior", "pwd"] }), ["senior", "pwd"]);
  assert.deepEqual(priorityFlags({ vulnerability_flags: [{ type: "cancel_meta", reason: "Left" }] }), ["regular"]);
  assert.equal(priorityFlags({ vulnerability_flags: null }), null);
  assert.equal(priorityFlags({ vulnerability_flags: "broken" }), null);
  assert.equal(priorityFlags({ vulnerability_flags: ["unknown"] }), null);
});

test("arrivals include overnight registrations and zero hours; averages use sample counts rather than averages of buckets", () => {
  const r = report([complete(1, { created_at: at("00:00") }), complete(2), complete(3, { created_at: at("09:00"), called_at: at("09:05"), consultation_started_at: at("09:10"), completed_at: at("10:10") })]);
  assert.equal(r.charts.arrivals[0].count, 1); assert.equal(r.charts.arrivals[8].count, 1); assert.equal(r.charts.arrivals[7].count, 0);
  assert.equal(r.metrics.avg_consultation_minutes, 100 / 3);
  assert.equal(r.charts.trend.find(item => item.key.endsWith("T13")).assigned, null);
  assert.equal(r.charts.trend.find(item => item.key.endsWith("T07")).assigned, 0);
});

test("export contains scoped metrics, notes and records, distinguishes unavailable values, and escapes formula injection", () => {
  const r = report([row(1, { id_num: "=HYPERLINK(\"bad\")", queue_number: "+ticket", status: "cancelled", completed_at: at("09:00"), reason: "\t=cmd" })]);
  const filters = readFilters({}, account, NOW), csv = buildCsv(r, filters, recordRows(r, filters));
  assert.ok(csv.includes("Doctor 1")); assert.ok(csv.includes("N/A")); assert.ok(csv.includes("'\t=cmd")); assert.ok(csv.includes("'+ticket")); assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("registration cohort")); assert.ok(csv.includes("valid completed"));
  assert.equal(csvCell('hello,"world"'), '"hello,""world"""');
  for (const prefix of ["=", "+", "-", "@", " \t=", "\r="]) assert.ok(csvCell(`${prefix}test`).startsWith('"\''));
});
