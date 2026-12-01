const express = require('express');
const supabase = require('../lib/supabase');
const env = require('../config/env');
const { authenticateToken, authorizeRole } = require('../middleware/auth');
const { listUnservedPatients } = require('../services/unservedPatientsService');
const router = express.Router();
router.use(authenticateToken, authorizeRole(['superadmin']));

function csvCell(value) {
  const text = value == null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

router.get('/patients/unserved', async (req, res) => {
  try {
    const data = await listUnservedPatients(req.query);
    res.setHeader('Cache-Control', 'no-store');
    return res.json(data);
  } catch (error) {
    return res.status(error.statusCode || 503).json({ message: error.statusCode ? error.message : 'Unserved Patients reporting data is unavailable. Please retry.' });
  }
});

router.get('/patients/unserved/export', async (req, res) => {
  try {
    const data = await listUnservedPatients({ ...req.query, page: 1, limit: 100 });
    const headers = [['queue_number','Queue Ticket Number'],['patient_name','Patient Name'],['service_type','Healthcare Service'],['doctor','Assigned Doctor'],['created_at','Registration Time'],['status','Current Visit Status'],['classification_label','Service Outcome'],['cancellation_reason','Recorded Cancellation Reason']];
    const lines = [headers.map(([, label]) => csvCell(label)).join(',')];
    // Export all pages from this selected date and filter set.
    for (let page = 1; page <= Math.max(1, Math.ceil(data.total / 100)); page++) {
      const result = page === 1 ? data : await listUnservedPatients({ ...req.query, page, limit: 100 });
      for (const row of result.rows) lines.push(headers.map(([key]) => csvCell(row[key])).join(','));
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="unserved-visits_${data.date}.csv"`);
    return res.send(lines.join('\r\n'));
  } catch (error) {
    return res.status(error.statusCode || 503).json({ message: error.statusCode ? error.message : 'Unserved Patients reporting data is unavailable. Please retry.' });
  }
});

const FILTER_KEYS = ['search', 'status', 'service', 'doctor', 'date', 'role', 'presence', 'account', 'visit', 'position'];
// Same values get_central_records accepts (backend/scripts/20261023-phase-b2-records.sql).
const ALLOWED_VALUES = {
  status: ['waiting', 'serving', 'completed', 'cancelled'],
  role: ['admin', 'superadmin'],
  position: ['Super Admin', 'Doctor', 'Frontdesk'],
  presence: ['online', 'offline']
};
// The function raises 22023 for any invalid request (e.g. an unknown doctor); 22007/22008
// are PostgreSQL's own date errors.
const INVALID_REQUEST = new Set(['22023', '22007', '22008']);
// The Records SQL is not installed, or was written for another schema (original Phase B).
const NOT_INSTALLED = new Set(['PGRST202', 'PGRST205', '42883', '42P01', '42703']);

function isCalendarDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1000 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Server-side log line: route, category and an error code only. Database messages can echo
// filter values, so they are never logged or sent to the browser.
function logFailure(level, category, code) {
  const safeCode = /^(?:[0-9A-Z]{5}|PGRST\d{3}|transport|invalid-result)$/.test(String(code)) ? code : 'unknown';
  console[level](`[records] GET /api/records/${category} failed: ${safeCode}`);
}

// EP1 display names. The Records SQL labels staff by counter or user ID and patients by counter;
// it predates users.display_name. Rows keep every stored value (IDs, counters, history) and gain
// the account's current display name, read from users by the stable account ID. A counter is
// named only when exactly one active doctor account is assigned to it. Any failure (EP1 not
// installed, transport) leaves the rows exactly as the function returned them.
async function readDisplayNames() {
  const select = (columns) => supabase.from('users').select(columns);
  let { data, error } = await select('id_num, role, doctor_name, display_name, archived_at');
  if (error && /archived_at/.test(String(error.message || ''))) ({ data, error } = await select('id_num, role, doctor_name, display_name'));
  if (error || !Array.isArray(data)) return null;
  const byAccount = new Map();
  const byCounter = new Map();
  const assigned = new Map();
  for (const user of data) {
    const name = String(user.display_name ?? '').trim();
    if (name) byAccount.set(String(user.id_num), name);
    const number = String(user.doctor_name ?? '').trim().toLowerCase().match(/^(?:doctor\s*)?([123])$/)?.[1];
    if (user.role === 'admin' && !user.archived_at && number) {
      const counter = `Doctor ${number}`;
      assigned.set(counter, (assigned.get(counter) || 0) + 1);
      if (name) byCounter.set(counter, name);
    }
  }
  for (const [counter, count] of assigned) if (count !== 1) byCounter.delete(counter);
  return { byAccount, byCounter };
}

async function withDisplayNames(category, rows) {
  let names = null;
  try { names = await readDisplayNames(); } catch (_error) { names = null; }
  if (!names) return rows;
  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    if (category === 'staff') {
      const name = names.byAccount.get(String(row.id));
      return name ? { ...row, display_name: name } : row;
    }
    const name = typeof row.doctor === 'string' ? names.byCounter.get(row.doctor) : undefined;
    return name ? { ...row, doctor_display_name: name } : row;
  });
}

router.get('/:category', async (req, res) => {
  const { category } = req.params;
  // 'accounts' (the former User Accounts view) returned the same rows as 'staff' and is no
  // longer served; get_central_records still accepts it, so the database needs no change.
  if (!['patients', 'staff', 'activity'].includes(category)) return res.status(404).json({ message: 'Unknown records category' });
  const page = Number(req.query.page || 1), limit = Number(req.query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || page > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ message: 'Invalid pagination' });
  const filters = {};
  for (const key of FILTER_KEYS) {
    const value = req.query[key] || '';
    if (typeof value !== 'string' || value.length > 100) return res.status(400).json({ message: 'Invalid filter' });
    filters[key] = value.trim();
  }
  if (filters.date && !isCalendarDate(filters.date)) return res.status(400).json({ message: 'Invalid date' });
  for (const [key, allowed] of Object.entries(ALLOWED_VALUES)) {
    if (filters[key] && !allowed.includes(filters[key])) return res.status(400).json({ message: 'Invalid filter' });
  }
  if (filters.visit && !/^\d{1,18}$/.test(filters.visit)) return res.status(400).json({ message: 'Invalid filter' });
  // D1 shared dispatch: the D1-R function (20261029-d1r-records-shared.sql) reports never-called
  // visits as unassigned and keeps them out of a doctor filter. Phase B.2 refuses the extra key
  // (22023), so the request is repeated without it and the rows are relabelled below.
  const shared = category === 'patients' && ['shared', 'round_robin'].includes(env.doctorDispatchMode);
  const read = (extra) => supabase.rpc('get_central_records', { p_category: category, p_filters: { ...filters, ...extra }, p_page: page, p_limit: limit });
  let result;
  try {
    result = await read(shared ? { dispatch: 'shared' } : {});
    if (shared && result?.error?.code === '22023') result = await read({});
  } catch (_error) {
    logFailure('error', category, 'transport');
    return res.status(503).json({ message: 'Records storage unavailable. Please retry.' });
  }
  const { data, error } = result || {};
  if (error) {
    if (INVALID_REQUEST.has(error.code)) {
      logFailure('warn', category, error.code);
      return res.status(400).json({ message: 'Invalid records filter' });
    }
    logFailure('error', category, error.code);
    return res.status(503).json({ message: NOT_INSTALLED.has(error.code)
      ? 'Records storage unavailable. The Records database function is missing or incompatible; install Phase B.2.'
      : 'Records storage unavailable. Please retry.' });
  }
  if (!data || !Array.isArray(data.rows) || !Number.isSafeInteger(data.total)) {
    logFailure('error', category, 'invalid-result');
    return res.status(503).json({ message: 'Records storage unavailable. The Records database returned an unexpected result.' });
  }
  // D1 shared dispatch: a visit that was never called has no treating doctor. Phase B.2 still
  // labels it with its former service doctor ('service'); report it as unassigned instead.
  // (Without D1-R a doctor filter still matches those visits; see the D1 report.)
  if (shared) {
    data.rows = data.rows.map((row) => row?.doctor_source === 'service' ? { ...row, doctor: null, doctor_source: 'unassigned' } : row);
  }
  if (category !== 'activity') data.rows = await withDisplayNames(category, data.rows);
  res.setHeader('Cache-Control', 'no-store');
  return res.json(data);
});
module.exports = router;
