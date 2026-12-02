const supabase = require("../lib/supabase");
const env = require("../config/env");

const ZONE = "Asia/Manila";
const PAGE_SIZE = 500;
const CLASSIFICATIONS = Object.freeze(["not_confirmed", "not_called", "consultation_not_started", "cancelled_before_consultation", "incomplete_consultation", "completed", "currently_waiting", "currently_serving", "undetermined"]);
const LABELS = Object.freeze({
  not_confirmed: "Not Confirmed", not_called: "Not Called", consultation_not_started: "Consultation Not Started",
  cancelled_before_consultation: "Cancelled Before Consultation", incomplete_consultation: "Incomplete Consultation",
  completed: "Completed Consultation", currently_waiting: "Currently Waiting", currently_serving: "Currently Serving", undetermined: "Undetermined Outcome"
});
const MANILA_DAY_MS = 86400000;
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

function isCalendarDate(value) {
  const match = datePattern.exec(String(value || ""));
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function manilaDate(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time + 8 * 3600000).toISOString().slice(0, 10) : null;
}

function readFilters(query = {}, now = new Date()) {
  const today = manilaDate(now);
  const date = query.date == null || query.date === "" ? today : String(query.date);
  if (!isCalendarDate(date)) throw fail("Invalid date");
  const classification = String(query.classification || "all_unserved");
  const validClassifications = ["all_unserved", "all_outcomes", ...CLASSIFICATIONS];
  if (!validClassifications.includes(classification)) throw fail("Invalid outcome filter");
  const search = String(query.search || "").trim();
  const service = String(query.service || "").trim();
  const doctor = String(query.doctor || "").trim();
  const status = String(query.status || "").trim();
  if ([search, service, doctor, status].some(value => value.length > 100)) throw fail("Invalid filter");
  if (status && !["waiting", "serving", "completed", "cancelled"].includes(status)) throw fail("Invalid queue status");
  const page = Number(query.page || 1), limit = Number(query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || page > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) throw fail("Invalid pagination");
  return { date, classification, search, service, doctor, status, page, limit, live: date === today };
}

function dayBounds(date) {
  const start = Date.parse(`${date}T00:00:00.000Z`) - 8 * 3600000;
  return { start, end: start + MANILA_DAY_MS };
}

function validInstant(value, start, end, observed) {
  const time = Date.parse(value);
  return Number.isFinite(time) && time >= start && time < end && time <= observed;
}

function classify(row, bounds, observed, live) {
  const created = Date.parse(row.created_at);
  const registrationStart = bounds.start;
  const registrationEnd = bounds.end;
  if (!Number.isFinite(created) || created < registrationStart || created >= registrationEnd || created > observed) return null;
  const called = row.called_at == null ? null : Date.parse(row.called_at);
  const started = row.consultation_started_at == null ? null : Date.parse(row.consultation_started_at);
  const ended = row.completed_at == null ? null : Date.parse(row.completed_at);
  const eventValid = time => Number.isFinite(time) && time >= created && time <= observed;
  const calledToday = validInstant(row.called_at, registrationStart, registrationEnd, observed) && eventValid(called);
  const startedToday = validInstant(row.consultation_started_at, registrationStart, registrationEnd, observed) && eventValid(started);
  const endedToday = validInstant(row.completed_at, registrationStart, registrationEnd, observed) && eventValid(ended);
  const consultationEvidence = row.consultation_started_at != null;
  if (consultationEvidence && !eventValid(started)) return { classification: "undetermined", reason: null };
  if (row.status === "completed") {
    if (consultationEvidence && endedToday && ended > started) return { classification: "completed", reason: null };
    if (consultationEvidence && startedToday && (!Number.isFinite(ended) || ended >= registrationEnd || ended > observed)) return { classification: "incomplete_consultation", reason: null };
    if (consultationEvidence) return { classification: "undetermined", reason: null };
    if (endedToday && row.called_at != null && !eventValid(called)) return { classification: "undetermined", reason: null };
    return { classification: "undetermined", reason: null };
  }
  if (row.status === "cancelled") {
    if (eventValid(ended) && ended >= registrationEnd) {
      if (consultationEvidence) return startedToday
        ? { classification: "incomplete_consultation", reason: null }
        : { classification: "undetermined", reason: null };
      if (calledToday) return { classification: "consultation_not_started", reason: null };
      if (!row.confirmed_at) return { classification: live ? "currently_waiting" : "not_confirmed", reason: null };
      const confirmed = Date.parse(row.confirmed_at);
      return eventValid(confirmed) ? { classification: live ? "currently_waiting" : "not_called", reason: null }
        : { classification: "undetermined", reason: null };
    }
    if (!endedToday || !eventValid(ended)) return { classification: "undetermined", reason: null };
    if (consultationEvidence) {
      if (startedToday && started < ended) return { classification: "incomplete_consultation", reason: row.reason || null };
      return { classification: "undetermined", reason: row.reason || null };
    }
    if (row.called_at != null && !eventValid(called)) return { classification: "undetermined", reason: row.reason || null };
    return { classification: "cancelled_before_consultation", reason: row.reason || null };
  }
  if (row.status === "waiting" || row.status === "serving") {
    if (row.status === "serving" && live) return { classification: "currently_serving", reason: null };
    if (consultationEvidence) {
      if (startedToday) return { classification: "incomplete_consultation", reason: null };
      return { classification: "undetermined", reason: null };
    }
    if (row.called_at != null && !eventValid(called)) return { classification: "undetermined", reason: null };
    if (row.status === "serving" || calledToday) return { classification: "consultation_not_started", reason: null };
    if (!row.confirmed_at) return { classification: live ? "currently_waiting" : "not_confirmed", reason: null };
    const confirmed = Date.parse(row.confirmed_at);
    if (!eventValid(confirmed)) return { classification: "undetermined", reason: null };
    return { classification: live ? "currently_waiting" : "not_called", reason: null };
  }
  return { classification: "undetermined", reason: null };
}

async function readPages(table, columns, bounds) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase.from(table).select(columns);
    if (bounds) query = query.gte("created_at", new Date(bounds.start).toISOString()).lt("created_at", new Date(bounds.end).toISOString());
    const { data, error } = await query.order("created_at", { ascending: true }).order("id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("The database returned invalid report records.");
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

function normalizeDoctor(value) {
  const found = String(value || "").trim().toLowerCase().match(/^(?:doctor\s*)?([123])$/);
  return found ? `Doctor ${found[1]}` : String(value || "").trim();
}

async function loadVisits(bounds) {
  const columns = "id,status,queue_number,id_num,service_type,counter_id,patient_record_id,created_at,called_at,consultation_started_at,completed_at,confirmed_at,confirmed_by,reason";
  return readPages("patients", columns, bounds);
}

async function listUnservedPatients(query = {}, now = new Date()) {
  const filters = readFilters(query, now);
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) throw fail("Unserved Patients reporting requires the configured queue database.", 503);
  const bounds = dayBounds(filters.date), observed = now.getTime();
  try {
    const visits = await loadVisits(bounds);
    const linkedIds = [...new Set(visits.map(row => row.patient_record_id).filter(id => id != null))];
    const linkedRecords = new Map();
    for (let offset = 0; offset < linkedIds.length; offset += 100) {
      const ids = linkedIds.slice(offset, offset + 100);
      const { data, error } = await supabase.from("patient_records").select("id,full_name").in("id", ids);
      if (error) throw error;
      for (const record of data || []) linkedRecords.set(String(record.id), record.full_name);
    }
    const ids = visits.map(row => row.id);
    const history = [];
    const attributions = [];
    for (let offset = 0; offset < ids.length; offset += 100) {
      const chunk = ids.slice(offset, offset + 100);
      const [assignments, outcomes] = await Promise.all([
        supabase.from("patient_assignment_history").select("patient_id,previous_doctor,new_doctor,created_at").in("patient_id", chunk).order("created_at", { ascending: true }),
        supabase.from("patient_outcome_attribution").select("patient_id,outcome,outcome_at,actor_role,actor_doctor,actor_id_num").in("patient_id", chunk)
      ]);
      if (assignments.error || outcomes.error) throw assignments.error || outcomes.error;
      history.push(...(assignments.data || [])); attributions.push(...(outcomes.data || []));
    }
    const eventsByVisit = new Map();
    for (const event of history) {
      if (!eventsByVisit.has(String(event.patient_id))) eventsByVisit.set(String(event.patient_id), []);
      eventsByVisit.get(String(event.patient_id)).push(event);
    }
    const outcomeByVisit = new Map(attributions.map(item => [`${item.patient_id}:${item.outcome}:${Date.parse(item.outcome_at)}`, item]));
    const rows = visits.map(row => {
      const outcome = classify(row, bounds, observed, filters.live);
      if (!outcome) return null;
      const queueEvents = eventsByVisit.get(String(row.id)) || [];
      const linkedName = linkedRecords.get(String(row.patient_record_id));
      const doctor = normalizeDoctor(row.counter_id || [...queueEvents].reverse().find(item => item.new_doctor)?.new_doctor);
      const attribution = row.status === "cancelled" && row.completed_at
        ? outcomeByVisit.get(`${row.id}:cancelled:${Date.parse(row.completed_at)}`) || null : null;
      return { id: row.id, queue_number: row.queue_number, patient_name: linkedName || row.id_num || null,
        service_type: row.service_type, doctor: doctor || null, created_at: row.created_at,
        status: row.status, classification: outcome.classification, classification_label: LABELS[outcome.classification],
        cancellation_reason: outcome.reason, cancellation_actor_role: attribution?.actor_role || null,
        confirmation_at: row.confirmed_at || null, called_at: row.called_at || null,
        consultation_started_at: row.consultation_started_at || null, completed_at: row.completed_at || null };
    }).filter(Boolean).filter(row => {
      if (filters.search && !`${row.patient_name || ""} ${row.queue_number || ""}`.toLowerCase().includes(filters.search.toLowerCase())) return false;
      if (filters.service && row.service_type !== filters.service) return false;
      if (filters.doctor && normalizeDoctor(filters.doctor) !== row.doctor) return false;
      if (filters.status && filters.status !== row.status) return false;
      if (filters.classification === "all_unserved") return ["not_confirmed", "not_called", "consultation_not_started", "cancelled_before_consultation"].includes(row.classification);
      if (filters.classification === "all_outcomes") return true;
      return filters.classification === row.classification;
    });
    const commonRows = visits.map(row => {
      const outcome = classify(row, bounds, observed, filters.live);
      if (!outcome) return null;
      const queueEvents = eventsByVisit.get(String(row.id)) || [];
      const linkedName = linkedRecords.get(String(row.patient_record_id));
      const doctor = normalizeDoctor(row.counter_id || [...queueEvents].reverse().find(item => item.new_doctor)?.new_doctor);
      return { row, outcome, patientName: linkedName || row.id_num || null, doctor: doctor || null };
    }).filter(Boolean).filter(({row,patientName,doctor})=>
      (!filters.search||`${patientName||""} ${row.queue_number||""}`.toLowerCase().includes(filters.search.toLowerCase()))&&
      (!filters.service||row.service_type===filters.service)&&(!filters.doctor||normalizeDoctor(filters.doctor)===doctor)&&(!filters.status||filters.status===row.status));
    const counts = Object.fromEntries(CLASSIFICATIONS.map(key => [key, commonRows.filter(({outcome}) => outcome.classification === key).length]));
    const totalRegisteredVisits = commonRows.length;
    const filtered = commonRows.map(({outcome})=>outcome);
    const classifiedTotal = filtered.length;
    const totals = {
      total_registered_visits: totalRegisteredVisits,
      completed_visits: filtered.filter(row => row.classification === "completed").length,
      unserved_visits: filtered.filter(row => ["not_confirmed", "not_called", "consultation_not_started", "cancelled_before_consultation"].includes(row.classification)).length,
      incomplete_consultations: filtered.filter(row => row.classification === "incomplete_consultation").length,
      currently_waiting: filters.live ? filtered.filter(row => row.classification === "currently_waiting").length : null,
      currently_serving: filters.live ? filtered.filter(row => row.classification === "currently_serving").length : null,
      undetermined_outcomes: filtered.filter(row => row.classification === "undetermined").length,
      classified_visits: classifiedTotal
    };
    const offset = (filters.page - 1) * filters.limit;
    return { time_zone: ZONE, observed_at: new Date(observed).toISOString(), date: filters.date,
      classification: filters.classification, totals, total: rows.length, page: filters.page, limit: filters.limit,
      rows: rows.slice(offset, offset + filters.limit) };
  } catch (error) {
    if (error.statusCode) throw error;
    const unavailable = fail("Unserved Patients reporting data is unavailable. Please retry.", 503);
    unavailable.cause = error;
    throw unavailable;
  }
}

module.exports = { listUnservedPatients, readFilters, classify, dayBounds, CLASSIFICATIONS, LABELS };
