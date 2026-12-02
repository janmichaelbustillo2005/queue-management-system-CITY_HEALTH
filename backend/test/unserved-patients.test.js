const test = require("node:test");
const assert = require("node:assert/strict");
const { classify, dayBounds, readFilters } = require("../src/services/unservedPatientsService");

const date = "2026-11-30";
const bounds = dayBounds(date);
const instant = (time, day = date) => `${day}T${time}:00+08:00`;
const row = overrides => ({ id: 1, status: "waiting", created_at: instant("08:00"), called_at: null,
  consultation_started_at: null, completed_at: null, confirmed_at: null, confirmed_by: null, reason: null, ...overrides });
const observed = Date.parse(instant("23:59"));

test("business-date bounds use exclusive Manila midnight", () => {
  assert.deepEqual(bounds, { start: Date.parse("2026-11-29T16:00:00.000Z"), end: Date.parse("2026-11-30T16:00:00.000Z") });
});

test("classifies pending, confirmed, called, cancelled and incomplete visits from recorded evidence", () => {
  assert.equal(classify(row(), bounds, observed, false).classification, "not_confirmed");
  assert.equal(classify(row({ confirmed_at: instant("08:10"), confirmed_by: "desk" }), bounds, observed, false).classification, "not_called");
  assert.equal(classify(row({ status: "serving", confirmed_at: instant("08:10"), confirmed_by: "desk", called_at: instant("08:20") }), bounds, observed, false).classification, "consultation_not_started");
  assert.equal(classify(row({ status: "cancelled", completed_at: instant("09:00"), reason: "Patient left" }), bounds, observed, false).classification, "cancelled_before_consultation");
  assert.equal(classify(row({ status: "cancelled", called_at: instant("08:20"), consultation_started_at: instant("08:30"), completed_at: instant("09:00") }), bounds, observed, false).classification, "incomplete_consultation");
  assert.equal(classify(row({ status: "completed", called_at: instant("08:20"), consultation_started_at: instant("08:30"), completed_at: instant("09:00") }), bounds, observed, false).classification, "completed");
});

test("today's active visits remain provisional and started visits stay distinct", () => {
  assert.equal(classify(row(), bounds, observed, true).classification, "currently_waiting");
  assert.equal(classify(row({ status: "serving", confirmed_at: instant("08:10"), called_at: instant("08:20") }), bounds, observed, true).classification, "currently_serving");
  assert.equal(classify(row({ status: "serving", confirmed_at: instant("08:10"), called_at: instant("08:20"), consultation_started_at: instant("08:30") }), bounds, observed, true).classification, "currently_serving");
  assert.equal(classify(row({ status: "serving", confirmed_at: instant("08:10"), called_at: instant("08:20"), consultation_started_at: instant("08:30") }), bounds, observed, true).classification, "currently_serving");
});

test("cross-day completions and contradictory or missing outcome timestamps stay undetermined", () => {
  assert.equal(classify(row({ status: "completed", called_at: instant("08:20"), consultation_started_at: instant("08:30"), completed_at: instant("00:30", "2026-12-01") }), bounds, observed, false).classification, "incomplete_consultation");
  assert.equal(classify(row({ status: "completed", completed_at: instant("09:00") }), bounds, observed, false).classification, "undetermined");
  assert.equal(classify(row({ status: "cancelled" }), bounds, observed, false).classification, "undetermined");
  assert.equal(classify(row({ status: "completed", called_at: instant("08:20"), consultation_started_at: instant("08:30"), completed_at: instant("09:00", "2026-12-01") }), bounds, observed, false).classification, "incomplete_consultation");
  assert.equal(classify(row({ status: "cancelled", confirmed_at: instant("08:10"), confirmed_by: "desk", completed_at: instant("09:00", "2026-12-01") }), bounds, Date.parse(instant("10:00", "2026-12-01")), false).classification, "not_called");
});

test("validates calendar dates, filters and bounded pagination", () => {
  assert.equal(readFilters({}, new Date("2026-11-29T16:00:00Z")).date, date);
  assert.throws(() => readFilters({ date: "2026-02-31" }), /Invalid date/);
  assert.throws(() => readFilters({ classification: "no-show" }), /Invalid outcome filter/);
  assert.throws(() => readFilters({ page: "0" }), /Invalid pagination/);
});
