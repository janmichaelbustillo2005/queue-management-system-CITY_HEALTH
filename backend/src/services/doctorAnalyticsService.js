// Doctor-only reporting. Never calls queue mutations, dispatch, fallback, or seed functions.
const { getBusinessDate, getBusinessDayRange, getDateFilterRange } = require("../lib/businessDay");
const DAY = 86400000, HOUR = 3600000, PAGE = 500, MAX_VISITS = 50000;
const PRIORITIES = ["regular", "senior", "pwd", "indigenous", "solo_parent", "pregnant"];
const OUTCOMES = ["completed", "unserved", "waiting", "serving", "incomplete", "undetermined"];
const LABELS = {
  completed: "Completed", unserved: "Unserved", waiting: "Waiting", serving: "Serving",
  incomplete: "Incomplete Consultation", undetermined: "Undetermined Outcome",
  not_confirmed: "Not Confirmed", not_called: "Not Called", consultation_not_started: "Consultation Not Started",
  cancelled_before_consultation: "Cancelled Before Consultation"
};
const SERVICE_LABELS = {
  medical_consultation: "Medical consultation", maternal_healthcare: "Maternal healthcare", family_planning: "Family planning",
  child_healthcare: "Child healthcare", dental_healthcare: "Dental healthcare", nutrition: "Nutrition",
  diagnostic_imaging: "Diagnostic imaging", womens_health: "Women's health", mental_healthcare: "Mental healthcare",
  medical_documentation: "Medical documentation", marriage_preparation: "Marriage preparation",
  environmental_health: "Environmental health", food_safety: "Food safety", consultation: "General Consultation",
  checkup: "Medical Check-up", prenatal: "Prenatal", maternity: "Maternity", laboratory: "Laboratory", dental: "Dental", obgyne: "Obstetrics and Gynecology"
};
const PRIORITY_LABELS = { regular: "Regular", senior: "Senior Citizen", pwd: "Person with Disability", indigenous: "Indigenous Person", solo_parent: "Solo Parent", pregnant: "Pregnant" };
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const time = value => value == null || value === "" ? null : Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
const dateOf = milliseconds => getBusinessDate(new Date(milliseconds));
const average = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const text = (query, key, max = 100) => {
  if (query[key] == null) return "";
  if (typeof query[key] !== "string" || query[key].length > max) throw fail(`Invalid ${key} parameter.`);
  return query[key].trim();
};

function readFilters(query = {}, account, now = new Date(), knownServices = Object.keys(SERVICE_LABELS)) {
  // Reject identity parameters, even when they name the caller: identity is never a filter.
  for (const key of ["doctor", "doctor_id", "doctorId", "doctor_name", "counter_id", "counterId", "account", "id_num"]) {
    if (query[key] != null && query[key] !== "") throw fail("Doctor identity cannot be supplied as a reporting filter.", 403);
  }
  const preset = text(query, "period", 12) || "today", today = getBusinessDate(now);
  let start, end;
  if (["today", "yesterday"].includes(preset)) {
    const date = preset === "today" ? today : dateOf(Date.parse(getBusinessDayRange(today).start) - DAY);
    ({ start, end } = getBusinessDayRange(date));
  } else if (["week", "month"].includes(preset)) {
    ({ start, end } = getDateFilterRange({ dateFilter: preset }, now));
  } else if (preset === "custom") {
    const from = text(query, "from", 10), to = text(query, "to", 10);
    if (!from || !to) throw fail("Choose both From Date and To Date.");
    start = getBusinessDayRange(from).start; end = getBusinessDayRange(to).end;
    if (from > to) throw fail("From Date must not exceed To Date.");
  } else throw fail("Invalid reporting period.");
  const days = (Date.parse(end) - Date.parse(start)) / DAY;
  if (days > 366) throw fail("Choose a date range of at most 366 days.");
  const service = text(query, "service"), priority = text(query, "priority") || "all";
  const outcome = text(query, "outcome") || "unserved", classification = text(query, "classification");
  if (service && !knownServices.includes(service)) throw fail("Invalid healthcare service.");
  if (priority !== "all" && !PRIORITIES.includes(priority)) throw fail("Invalid priority classification.");
  if (outcome !== "all" && !OUTCOMES.includes(outcome)) throw fail("Invalid patient outcome.");
  if (classification && !["not_confirmed", "not_called", "consultation_not_started", "cancelled_before_consultation"].includes(classification)) throw fail("Invalid unserved classification.");
  const numeric = (key, fallback, max) => {
    const value = text(query, key, 6) || String(fallback);
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) throw fail(`Invalid ${key}.`);
    return Number(value);
  };
  return { period: preset, from: dateOf(Date.parse(start)), to: dateOf(Date.parse(end) - 1), start, end, days,
    service, priority, outcome, classification, search: text(query, "search"), page: numeric("page", 1, 100000), limit: numeric("limit", 20, 100) };
}

// Reporting classifications, not new queue statuses. Current-day unfinished visits stay active.
function classifyVisit(row, now) {
  const created = time(row.created_at), called = time(row.called_at), started = time(row.consultation_started_at), ended = time(row.completed_at), confirmed = time(row.confirmed_at);
  const valid = at => at != null && created != null && at >= created && at <= now;
  const unknown = { outcome: "undetermined", classification: "undetermined" };
  if (!valid(created) || (row.called_at != null && !valid(called)) || (row.consultation_started_at != null && !valid(started)) ||
      (row.confirmed_at != null && !valid(confirmed)) || (called != null && started != null && started < called)) return unknown;
  if (row.status === "completed") return valid(started) && valid(ended) && ended > started
    ? { outcome: "completed", classification: "completed" } : unknown;
  if (row.status === "cancelled") {
    if (!valid(ended) || (started != null && ended <= started) || (called != null && ended < called)) return unknown;
    return started != null ? { outcome: "incomplete", classification: "incomplete" }
      : { outcome: "unserved", classification: "cancelled_before_consultation" };
  }
  if (!["waiting", "serving"].includes(row.status) || row.completed_at != null) return unknown;
  const currentDay = dateOf(created) === dateOf(now);
  // A consultation actually started/called today can carry in from an earlier registration day.
  if (row.status === "serving" && ((started != null && dateOf(started) === dateOf(now)) || (called != null && dateOf(called) === dateOf(now)) || currentDay)) {
    return called != null ? { outcome: "serving", classification: "serving" } : unknown;
  }
  if (started != null) return row.status === "serving" ? { outcome: "incomplete", classification: "incomplete" } : unknown;
  if (currentDay) return row.status === "waiting" ? { outcome: "waiting", classification: "waiting" } : unknown;
  return { outcome: "unserved", classification: called != null ? "consultation_not_started" : confirmed != null ? "not_called" : "not_confirmed" };
}

function priorityFlags(row) {
  let flags = row.vulnerability_flags;
  if (typeof flags === "string") { try { flags = JSON.parse(flags); } catch { return null; } }
  if (flags == null) return null;
  if (!Array.isArray(flags)) return null;
  const known = PRIORITIES.filter(flag => flag !== "regular" && flags.includes(flag));
  // Legacy cancellation metadata is not a priority category. Unknown flags are not Regular.
  if (flags.some(flag => typeof flag === "string" ? !PRIORITIES.includes(flag) : !flag || typeof flag !== "object" || flag.type !== "cancel_meta")) return known.length ? known : null;
  return known.length ? known : ["regular"];
}

function buildReport({ visits, assignments = [], account, filters, now = new Date(), helpers, offeredServices }) {
  const observed = now.getTime(), from = Date.parse(filters.start), end = Date.parse(filters.end);
  const events = new Map();
  for (const event of assignments) {
    const at = time(event.created_at);
    if (at == null || at > observed) continue;
    const id = String(event.patient_id);
    if (!events.has(id)) events.set(id, []);
    events.get(id).push(event);
  }
  const seen = new Set(), eligible = [];
  let conflicts = 0, transferExcluded = 0, unknownPriority = 0;
  for (const row of visits) {
    const id = String(row.id), created = time(row.created_at);
    if (row.id == null || seen.has(id) || created == null || created < from || created >= end || created > observed || helpers.doctorCounterOf(row.counter_id) !== account.doctor) continue;
    seen.add(id);
    if (filters.service && filters.service !== row.service_type) continue;
    const history = (events.get(id) || []).filter(event => event.reason !== "intervention_required")
      .sort((a, b) => time(a.created_at) - time(b.created_at) || Number(a.id || 0) - Number(b.id || 0));
    const last = history[history.length - 1];
    // Never use an earlier non-null event to revive an assignment that was released.
    if (last && (last.new_doctor == null || helpers.doctorCounterOf(last.new_doctor) !== account.doctor)) { conflicts++; continue; }
    const flags = priorityFlags(row);
    if (filters.priority !== "all" && !flags?.includes(filters.priority)) continue;
    if (!flags) unknownPriority++;
    const state = classifyVisit(row, observed);
    const started = helpers.timestampMicroseconds(row.consultation_started_at), registered = helpers.timestampMicroseconds(row.created_at);
    const transferredAfterStart = started != null && history.some(event => event.reason === "staff_transfer" &&
      helpers.timestampMicroseconds(event.created_at) >= started && event.previous_doctor && event.previous_doctor !== event.new_doctor);
    if (transferredAfterStart && state.outcome === "completed") transferExcluded++;
    const duration = state.outcome === "completed" && !transferredAfterStart ? helpers.getServiceDurationSeconds(row) : null;
    const wait = started != null && registered != null && started >= registered && Number(started / 1000n) <= observed &&
      !transferredAfterStart && state.outcome !== "undetermined" ? Number(started - registered) / 60000000 : null;
    eligible.push({ row, ...state, flags, wait, consultation: duration == null ? null : duration / 60 });
  }
  const completed = eligible.filter(item => item.outcome === "completed");
  const waits = eligible.map(item => item.wait).filter(value => value != null), durations = eligible.map(item => item.consultation).filter(value => value != null);
  const granularity = filters.days === 1 ? "hour" : filters.days <= 62 ? "day" : "month";
  const bucketKey = instant => granularity === "hour" ? new Date(instant + 8 * HOUR).toISOString().slice(0, 13) : granularity === "day" ? dateOf(instant) : dateOf(instant).slice(0, 7);
  const buckets = new Map();
  for (let instant = from; instant < end; instant += granularity === "hour" ? HOUR : DAY) {
    const key = bucketKey(instant);
    if (!buckets.has(key)) buckets.set(key, { key, start_at: new Date(instant).toISOString(), future: instant > observed, assigned: 0, completed: 0, waits: [], durations: [] });
  }
  const arrivals = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  for (const entry of eligible) {
    const bucket = buckets.get(bucketKey(time(entry.row.created_at)));
    bucket.assigned++; if (entry.outcome === "completed") bucket.completed++;
    if (entry.wait != null) bucket.waits.push(entry.wait);
    if (entry.consultation != null) bucket.durations.push(entry.consultation);
    arrivals[new Date(time(entry.row.created_at) + 8 * HOUR).getUTCHours()].count++;
  }
  const trend = [...buckets.values()].map(bucket => ({ key: bucket.key, start_at: bucket.start_at, future: bucket.future,
    assigned: bucket.future ? null : bucket.assigned, completed: bucket.future ? null : bucket.completed,
    avg_wait_minutes: average(bucket.waits), wait_samples: bucket.waits.length,
    avg_consultation_minutes: average(bucket.durations), consultation_samples: bucket.durations.length }));
  const serviceKeys = filters.service ? [filters.service] : [...offeredServices, ...new Set(eligible.map(item => item.row.service_type).filter(key => !offeredServices.includes(key)))];
  return {
    account, observed_at: now.toISOString(), time_zone: "Asia/Manila",
    period: { preset: filters.period, from: filters.from, to: filters.to, start_at: filters.start, end_at: filters.end, granularity,
      live: from <= observed && observed < end },
    filters: { service: filters.service, priority: filters.priority },
    metrics: { assigned: eligible.length, completed: completed.length, unserved: eligible.filter(item => item.outcome === "unserved").length,
      avg_consultation_minutes: average(durations), consultation_samples: durations.length, avg_wait_minutes: average(waits), wait_samples: waits.length,
      completion_rate: eligible.length ? completed.length * 100 / eligible.length : null },
    charts: { trend, outcomes: OUTCOMES.map(key => ({ key, label: LABELS[key], count: eligible.filter(item => item.outcome === key).length })),
      services: serviceKeys.map(key => ({ key, label: SERVICE_LABELS[key] || key || "Service not recorded", count: completed.filter(item => item.row.service_type === key).length })),
      priorities: PRIORITIES.map(key => ({ key, label: PRIORITY_LABELS[key], count: eligible.filter(item => item.flags?.includes(key)).length })),
      arrivals, busiest_hours: eligible.length ? arrivals.filter(item => item.count === Math.max(...arrivals.map(item => item.count))).map(item => item.hour) : [] },
    quality: { assignment_conflicts_excluded: conflicts, transferred_durations_excluded: transferExcluded, priority_unavailable: unknownPriority },
    notes: [
      "Counts are patient visits, not unique individuals. All metrics use the same registration-date cohort and its retained outcomes at report generation time.",
      "Each visit belongs to its explicit current/final doctor. Reassigned-away and unassigned visits are excluded; assignment history is never used to invent ownership.",
      "Waiting time is registration to consultation start. Existing Superadmin reports measure registration to call; those measurements are different.",
      "Consultation time uses valid completed start-to-finish records. Durations spanning a recorded transfer after start are excluded because doctor-specific segments are unavailable.",
      "Priority categories overlap. Regular requires recorded flags with no applicable priority. Missing or malformed classifications are not assumed Regular.",
      "No verified operating schedule is recorded. Arrivals include all 24 Manila hours. Unresolved visits from earlier calendar days are reported separately from current-day activity.",
      "Historical figures use retained records and can change after a later completion or recovery. Deleted records and missing event history cannot be reconstructed. Unserved classifications do not establish responsibility or negligence.",
      "Outcome, classification and search filters apply only to detailed records; they never change summary denominators or chart distributions."
    ],
    // Internal only: never send these source rows as part of the summary response.
    entries: eligible
  };
}

function recordRows(report, filters) {
  return report.entries.filter(entry => (filters.outcome === "all" || entry.outcome === filters.outcome) &&
    (!filters.classification || entry.classification === filters.classification) &&
    (!filters.search || `${entry.row.patient_name || entry.row.id_num || ""} ${entry.row.queue_number || ""}`.toLowerCase().includes(filters.search.toLowerCase())))
    .sort((a, b) => time(b.row.created_at) - time(a.row.created_at) || Number(b.row.id) - Number(a.row.id))
    .map(entry => ({ id: entry.row.id, queue_number: entry.row.queue_number, patient_name: entry.row.patient_name || entry.row.id_num || null,
      service_type: entry.row.service_type, created_at: entry.row.created_at, status: entry.row.status, outcome: entry.outcome,
      classification: entry.classification, classification_label: LABELS[entry.classification],
      cancellation_reason: entry.row.status === "cancelled" ? entry.row.reason || null : null }));
}

function csvCell(value) {
  let valueText = value == null ? "N/A" : String(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(valueText) || /^[\t\r\n]/.test(valueText)) valueText = "'" + valueText;
  return `"${valueText.replace(/"/g, '""')}"`;
}

function buildCsv(report, filters, records) {
  const lines = [], block = (title, headers, rows) => {
    lines.push([title], headers, ...rows, []);
  };
  block("Doctor Analytics", ["Field", "Value"], [["Doctor", report.account.doctor], ["Account", report.account.id_num],
    ["Generated at", report.observed_at], ["Timezone", "Asia/Manila"], ["From", filters.from], ["To", filters.to],
    ["Service", SERVICE_LABELS[filters.service] || filters.service || "All Services"], ["Priority", PRIORITY_LABELS[filters.priority] || "All Classifications"],
    ["Records outcome", filters.outcome], ["Records classification", LABELS[filters.classification] || "All classifications"], ["Records search", filters.search || "None"]]);
  block("Summary: registration cohort", ["Metric", "Value"], Object.entries(report.metrics).map(([key, value]) => [key, value]));
  for (const key of ["outcomes", "services", "priorities"]) block(key, ["Category", "Visits"], report.charts[key].map(row => [row.label, row.count]));
  block("Consultation and duration trend (by registration interval)", ["Period", "Assigned", "Completed", "Average wait (min)", "Wait samples", "Average consultation (min)", "Consultation samples"],
    report.charts.trend.map(row => [row.key, row.assigned, row.completed, row.avg_wait_minutes, row.wait_samples, row.avg_consultation_minutes, row.consultation_samples]));
  block("Arrivals by Manila hour", ["Hour (0-23)", "Visits"], report.charts.arrivals.map(row => [row.hour, row.count]));
  block("Detailed records (selected outcome)", ["Queue Ticket Number", "Patient Name", "Healthcare Service", "Registration Time (Asia/Manila)", "Visit Status", "Classification", "Recorded Cancellation Reason"],
    records.map(row => [row.queue_number, row.patient_name, SERVICE_LABELS[row.service_type] || row.service_type, new Date(row.created_at).toLocaleString("en-GB", { timeZone: "Asia/Manila", hour12: true }), row.status, row.classification_label, row.cancellation_reason]));
  block("Data quality", ["Measure", "Count"], Object.entries(report.quality));
  block("Definitions and limitations", ["Note"], report.notes.map(note => [note]));
  return "\uFEFF" + lines.map(row => row.map(csvCell).join(",")).join("\r\n");
}

function createDoctorAnalyticsService({ db, helpers, resolveDoctor = helpers.resolveHistoryDoctor, offeredServices = helpers.OFFERED_SERVICES, now = () => new Date() }) {
  async function pages(table, columns, configure) {
    const rows = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await configure(db.from(table).select(columns)).range(offset, offset + PAGE - 1);
      if (error || !Array.isArray(data)) throw fail("Doctor Analytics data is unavailable. Please retry.", 503);
      rows.push(...data);
      if (rows.length > MAX_VISITS) throw fail("Too many records. Choose a shorter reporting period.", 400);
      if (data.length < PAGE) return rows;
    }
  }
  async function load(query, actor, withNames) {
    const account = await resolveDoctor(actor), observed = now();
    const filters = readFilters(query, account, observed);
    const visits = await pages("patients", "id,counter_id,status,service_type,created_at,called_at,consultation_started_at,completed_at,confirmed_at,reason,vulnerability_flags" + (withNames ? ",queue_number,id_num,patient_record_id" : ""),
      q => {
        q = q.in("counter_id", helpers.doctorCounterSpellings(account.doctor)).gte("created_at", filters.start).lt("created_at", filters.end).lte("created_at", observed.toISOString());
        if (filters.service) q = q.eq("service_type", filters.service);
        return q.order("created_at", { ascending: true }).order("id", { ascending: true });
      });
    const assignments = [];
    for (let offset = 0; offset < visits.length; offset += 100) assignments.push(...await pages("patient_assignment_history", "id,patient_id,previous_doctor,new_doctor,reason,created_at",
      q => q.in("patient_id", visits.slice(offset, offset + 100).map(row => row.id)).lte("created_at", observed.toISOString()).order("id", { ascending: true })));
    const report = buildReport({ visits, assignments, account, filters, now: observed, helpers, offeredServices });
    if (withNames) {
      const ids = [...new Set(report.entries.map(entry => entry.row.patient_record_id).filter(id => id != null))], names = new Map();
      for (let offset = 0; offset < ids.length; offset += 100) {
        const records = await pages("patient_records", "id,full_name", q => q.in("id", ids.slice(offset, offset + 100)).order("id", { ascending: true }));
        records.forEach(record => names.set(String(record.id), record.full_name));
      }
      report.entries.forEach(entry => { entry.row.patient_name = names.get(String(entry.row.patient_record_id)) || null; });
    }
    // Revalidate after reads: account revocation/reassignment cannot leave an authorized response.
    const current = await resolveDoctor(actor);
    if (current.doctor !== account.doctor || current.id_num !== account.id_num) throw fail("Your doctor assignment changed. Sign in again.", 403);
    return { report, filters };
  }
  return {
    async summary(query, actor) { const { report } = await load(query, actor, false); const { entries, ...response } = report; return response; },
    async records(query, actor) {
      const { report, filters } = await load(query, actor, true), rows = recordRows(report, filters);
      const pageCount = Math.max(1, Math.ceil(rows.length / filters.limit)), page = Math.min(filters.page, pageCount);
      return { account: report.account, observed_at: report.observed_at, period: report.period, filters, total: rows.length, page, page_count: pageCount, limit: filters.limit,
        rows: rows.slice((page - 1) * filters.limit, page * filters.limit) };
    },
    async export(query, actor) { const { report, filters } = await load(query, actor, true); return { csv: buildCsv(report, filters, recordRows(report, filters)), from: filters.from, to: filters.to }; }
  };
}

let defaultService;
function service() {
  const env = require("../config/env");
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) throw fail("Doctor Analytics requires the configured queue database.", 503);
  if (!defaultService) defaultService = createDoctorAnalyticsService({ db: require("../lib/supabase"), helpers: require("./queueService") });
  return defaultService;
}
module.exports = { readFilters, classifyVisit, priorityFlags, buildReport, recordRows, csvCell, buildCsv, createDoctorAnalyticsService,
  summary: (...args) => service().summary(...args), records: (...args) => service().records(...args), export: (...args) => service().export(...args) };
