import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import SiteFrame from "../components/SiteFrame";
import SettingsModal, { defaultQueueSettings } from "../components/SettingsModal";
import { StaffArchivesModal, StaffConfirmDialog } from "../components/StaffArchives";
import { StaffProfileDialog } from "../components/StaffProfileDialog";
import { StaffPasswordResetDialog } from "../components/StaffPasswordResetDialog";
import QueuePagination from "../components/QueuePagination";
import { request } from "../lib/api";
import { OFFERED_SERVICES, serviceName } from "../lib/services";
import ResidencySearch from "../components/ResidencySearch";
import { RESIDENCY_NOT_SELECTED, normalizeResidency, residencyProblem } from "../lib/residency";
import {
  QUEUE_SEARCH_PLACEHOLDER,
  QUEUE_SERVICE_BADGE_CLASS,
  QUEUE_STATUS_COUNTERS,
  QUEUE_STATUS_FILTERS,
  CONFIRMATION_CONFIRMED_CLASS,
  CONFIRMATION_PENDING_CLASS,
  CONFIRMATION_PENDING_LABEL,
  confirmationDetail,
  countQueueStatuses,
  formatQueueDate,
  formatQueueTime,
  doctorDisplayName,
  isAwaitingConfirmation,
  isConfirmedWaiting,
  isDoctorOnline,
  matchesQueueDoctor,
  matchesQueueSearch,
  matchesQueueStatus,
  paginateQueueRows,
  queueDoctorLabel,
  queueDoctorName,
  queuePageKey,
  queueRequestedPage,
  queuePriorityClass,
  queueStatusClass,
  QUEUE_AGING_BADGE_CLASS,
  WPS_AGING_HEADER_LABEL,
  WPS_AGING_HEADER_TITLE,
  isWpsAgingOn,
  queueAgingBonus,
  queueAgingTitle
} from "../lib/queueView";
import {
  captureDoctorPresence,
  doctorPresenceStatus,
  presenceClock,
  DOCTOR_NAMES,
  PRESENCE_REFRESH_MS
} from "../lib/doctorPresence";
import {
  applyCounterAvailability,
  clearActiveQueues,
  exportQueueData,
  fetchQueueSettings,
  loadLocalQueueSettings,
  saveQueueSettings as persistQueueSettings
} from "../lib/queueSettings";

const defaultSettings = defaultQueueSettings;
// Queue Management's default view (the Settings "show completed" and "max queues" rules), then
// the status choices shared with Front Desk Patient Management.
const QUEUE_DEFAULT_VIEW = "default";
const QUEUE_STATUS_OPTIONS = [{ value: QUEUE_DEFAULT_VIEW, label: "Queue view (per Settings)" }, ...QUEUE_STATUS_FILTERS];
// Final visit outcomes: Cancel does not apply.
const TERMINAL_QUEUE_STATUSES = ["completed", "cancelled"];

// The 13 Types of Services offered at registration (lib/services.js).
const serviceOptions = OFFERED_SERVICES;

const vulnerabilityOptions = [
  { value: "senior", label: "Senior Citizen (60+)", weight: 4 },
  { value: "pwd", label: "PWD", weight: 3 },
  { value: "pregnant", label: "Pregnant", weight: 3 },
  { value: "indigenous", label: "Indigenous Person", weight: 2 },
  { value: "solo_parent", label: "Solo Parent", weight: 1 }
];

function computePreviewScore(flags) {
  const weights = { senior: 4, pwd: 3, pregnant: 3, indigenous: 2, solo_parent: 1 };
  return flags.reduce((s, f) => s + (weights[f] || 0), 0) || 1;
}

// Match the existing backend service mapping and weighted queue order.
function getServiceDoctor(serviceType) {
  if (["prenatal", "maternity"].includes(serviceType)) return "Doctor 2";
  if (serviceType === "family_planning") return "Doctor 3";
  return "Doctor 1";
}

// The backend's WPS rank key (effective_priority includes WPS-A aging when enabled).
const wpsRank = (row) => row.effective_priority ?? row.priority_score ?? 0;

function compareQueuePriority(a, b) {
  return wpsRank(b) - wpsRank(a) || (b.priority_score || 0) - (a.priority_score || 0) ||
    new Date(a.created_at) - new Date(b.created_at) || Number(a.id) - Number(b.id);
}

// D1 shared dispatch (the backend's dispatch_mode "shared", provisional): one Weighted-Priority
// queue for the three general doctors; a waiting visit has no doctor until it is called.
const SHARED_DISPATCH = "shared";
const SHARED_SERVICES = ["consultation", "checkup", "prenatal", "maternity", "family_planning"];

// The backend's shared-queue head for one doctor (unassigned visits plus its own legacy reservation).
// FC1: only visits the Front Desk confirmed are callable, so every queue head is a confirmed visit.
function getSharedHead(rows, doctorName) {
  return rows.filter((row) => isConfirmedWaiting(row) && !row.isOptimistic && SHARED_SERVICES.includes(row.service_type) &&
    (!String(row.counter_id ?? "").trim() || row.counter_id === doctorName)).sort(compareQueuePriority)[0];
}

function areSettingsEqual(left = {}, right = {}) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => left[key] === right[key]);
}

function formatDashboardChange(current, previous) {
  if (!Number.isFinite(current)) return "No data yet";
  if (!Number.isFinite(previous) || (previous === 0 && current !== 0)) return "No prior baseline";
  const change = previous === 0 ? 0 : ((current - previous) / previous) * 100;
  const rounded = Number(change.toFixed(1));
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}% vs yesterday`;
}

function isDashboardSummary(data) {
  if (data?.time_zone !== "Asia/Manila" || !Number.isFinite(Date.parse(data?.observed_at)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data?.today_date || "") ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data?.yesterday_date || "")) return false;
  return [data.today, data.yesterday].every((day) => day &&
    ["total_tokens", "served_tokens", "walk_ins", "wait_samples"].every((key) =>
      Number.isInteger(day[key]) && day[key] >= 0) &&
    (day.average_wait_minutes === null ||
      (Number.isFinite(day.average_wait_minutes) && day.average_wait_minutes >= 0))) &&
    // Waiting Patients: a count, or null/absent when the backend cannot read confirmations.
    (data.awaiting_confirmation == null ||
      (Number.isInteger(data.awaiting_confirmation) && data.awaiting_confirmation >= 0));
}

function buildDashboardCards(summary, counters, doctorPresence, now) {
  const today = summary?.today;
  const yesterday = summary?.yesterday;
  const countValue = (value) => Number.isFinite(value) ? value.toLocaleString("en-US") : "—";
  const comparison = (key) => today ? formatDashboardChange(today[key], yesterday?.[key]) : "Awaiting statistics";
  const enabledCounters = Array.isArray(counters) ? counters.filter((counter) => counter.is_online === true) : [];
  const counterPresence = enabledCounters.map((counter) =>
    doctorPresenceStatus(doctorPresence, counter.id_num || counter.name, now).label);
  const countersKnown = Array.isArray(counters) && !counterPresence.includes("Unknown");
  const active = counterPresence.filter((label) => label === "Online").length;
  const total = Array.isArray(counters) ? counters.length : null;
  const operational = total ? (active / total) * 100 : 0;

  // Labels name what the backend counts (queueService summarizeDashboardDay): one "patients" row
  // is one visit holding one queue ticket, so a returning patient is counted once per visit.
  return [
    {
      key: "total", title: "Total Queue Tickets Today", value: countValue(today?.total_tokens),
      comparison: comparison("total_tokens"), icon: "fas fa-file-lines",
      tone: "blue",
      description: "Queue tickets generated today (one per patient visit), including visits later cancelled. " +
        "Compared with the full previous day; dates use Asia/Manila."
    },
    {
      key: "served", title: "Completed Visits Today", value: countValue(today?.served_tokens),
      comparison: comparison("served_tokens"), icon: "fas fa-circle-check",
      tone: "green",
      description: "Consultations or services completed today, by completion time, including visits registered on " +
        "earlier days. Waiting, serving and cancelled visits are not counted."
    },
    {
      key: "waiting", title: "Average Patient Wait Time",
      value: Number.isFinite(today?.average_wait_minutes) ? `${today.average_wait_minutes.toFixed(1)} min` : "—",
      comparison: today ? (Number.isFinite(today.average_wait_minutes)
        ? formatDashboardChange(today.average_wait_minutes, yesterday?.average_wait_minutes) : "No patients called yet") : "Awaiting statistics",
      icon: "fas fa-clock", tone: "orange",
      description: "Minutes from registration to being called by a doctor, averaged over patients called today who are " +
        "being served or completed. Cancelled visits and visits with missing timestamps are excluded."
    },
    {
      key: "counters", title: "Active Doctor Counters",
      value: countersKnown ? `${countValue(active)}/${countValue(total)}` : total === null ? "—" : `—/${countValue(total)}`,
      comparison: countersKnown ? `${operational.toFixed(1)}% operational` : total === null ? "Counters unavailable" : "Presence unavailable",
      icon: "fas fa-users", tone: "purple",
      description: "Doctor counters (Doctor 1–3) that are enabled and have a verified online doctor session. " +
        "A doctor serving a patient still counts as active."
    },
    {
      // The current Front Desk confirmation workload (queueService countPendingFrontDeskConfirmations):
      // waiting visits in today's queue without confirmed_at, the rows Front Desk Patient Management
      // marks "Pending Confirmation". Not a daily total, so there is no comparison with yesterday.
      key: "awaiting", title: "Waiting Patients", value: countValue(summary?.awaiting_confirmation),
      comparison: "Awaiting Front Desk confirmation", icon: "fas fa-user-clock",
      tone: "teal",
      description: "Registered patients awaiting confirmation by the Front Desk. Counts pending queue visits " +
        "(one per ticket) in today's queue; registration allows one active visit per patient. Patients already " +
        "confirmed and waiting for a doctor, being served, completed or cancelled are not counted."
    }
  ];
}

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState("home");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(defaultSettings);
  const [stats, setStats] = useState({ waiting: 0, serving: 0, completed: 0, today_total_patients: 0 });
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardStatsError, setDashboardStatsError] = useState("");
  const [dashboardCountersReady, setDashboardCountersReady] = useState(false);
  const dashboardGenerationRef = useRef(0);
  const dashboardRequestRef = useRef(null);
  const [queueRows, setQueueRows] = useState([]);
  const [counters, setCounters] = useState([]);
  // EP1: counter id -> the assigned account's display name, from GET /queue. Counter ids remain
  // the values for filters, calls and transfers; `doctorLabel` only changes the text shown.
  const [doctorNames, setDoctorNames] = useState({});
  const doctorLabel = (doctorName) => doctorDisplayName(doctorNames, doctorName);
  const [dispatchMode, setDispatchMode] = useState("service");
  const sharedDispatch = dispatchMode === SHARED_DISPATCH;
  // RR1 round-robin dispatch: the backend assigns visits to doctors; staff monitor and intervene.
  const [roundRobin, setRoundRobin] = useState(null);
  // WPS-A: whether the backend ranks waiting visits with aging (GET /queue wps.aging).
  const [wpsAging, setWpsAging] = useState(false);
  // Shared/round-robin dispatch: the services the general doctors are approved to take (else null).
  const [approvedServices, setApprovedServices] = useState(null);
  const [doctorPresence, setDoctorPresence] = useState(null);
  const [presenceNow, setPresenceNow] = useState(() => presenceClock());
  const presenceGenerationRef = useRef(0);
  const presenceRequestRef = useRef(null);
  const [generatedQueue, setGeneratedQueue] = useState("");
  const [error, setError] = useState("");
  const pendingActionsRef = useRef(new Map());
  const [pendingActions, setPendingActions] = useState(() => new Map());
  const [loadingData, setLoadingData] = useState(false);
  const registrationPendingRef = useRef(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [residencyError, setResidencyError] = useState("");
  // RES2: how the address in the bar was entered ({ chosen, place }); typing clears it.
  const [residencySelection, setResidencySelection] = useState(null);
  const [users, setUsers] = useState([]);
  const [showUserForm, setShowUserForm] = useState(false);
  const [userForm, setUserForm] = useState({ id_num: "", password: "", role: "staff", doctor_name: "" });
  const [cancellationRequests, setCancellationRequests] = useState([]);
  const [processingRequestId, setProcessingRequestId] = useState(null);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [profileTarget, setProfileTarget] = useState(null);
  const [passwordResetTarget, setPasswordResetTarget] = useState(null);
  const [profileNotice, setProfileNotice] = useState("");
  const [queueDoctorFilter, setQueueDoctorFilter] = useState("all");
  const [queueStatusFilter, setQueueStatusFilter] = useState(QUEUE_DEFAULT_VIEW);
  const [queueSearch, setQueueSearch] = useState("");
  // Queue Management's page and the filters it was chosen under (lib/queueView.js queueRequestedPage).
  const [queuePageChoice, setQueuePageChoice] = useState({ key: null, page: 1 });
  const [form, setForm] = useState({
    fullName: "",
    service_type: "",
    mobile_number: "",
    // RES1: the Residency search bar's text, an address within Cabadbaran City, Agusan del Norte.
    residency: "",
    philhealth_id: "",
    birthdate: "",
    sex: "",
    vulnerabilityFlags: []
  });

  const hasUnsavedRegistration = Object.values(form).some((value) =>
    Array.isArray(value) ? value.length > 0 : String(value).length > 0
  );
  useEffect(() => {
    if (!hasUnsavedRegistration || user?.role !== "superadmin") return undefined;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasUnsavedRegistration, user?.role]);

  const filteredRows = useMemo(() => {
    let rows = queueRows ?? [];
    if (queueStatusFilter === QUEUE_DEFAULT_VIEW) {
      if (!settings.showCompleted) {
        rows = rows.filter((row) => !TERMINAL_QUEUE_STATUSES.includes(row.status));
      }
    } else {
      rows = rows.filter((row) => matchesQueueStatus(row, queueStatusFilter));
    }
    return rows
      .filter((row) => matchesQueueDoctor(row, queueDoctorFilter, sharedDispatch) && matchesQueueSearch(row, queueSearch))
      .sort(compareQueuePriority);
  }, [queueRows, settings, queueStatusFilter, queueDoctorFilter, queueSearch, sharedDispatch]);
  // 10 records per page over every matching record (not a cap on the total). A new doctor,
  // status, search or Show completed setting starts again at page 1; a refresh keeps the page.
  const queuePageKeyValue = queuePageKey(queueDoctorFilter, queueStatusFilter, queueSearch,
    queueStatusFilter === QUEUE_DEFAULT_VIEW && !settings.showCompleted);
  const queuePagination = useMemo(
    () => paginateQueueRows(filteredRows, queueRequestedPage(queuePageChoice, queuePageKeyValue)),
    [filteredRows, queuePageChoice, queuePageKeyValue]
  );
  const goToQueuePage = (page) => setQueuePageChoice({ key: queuePageKeyValue, page });
  const queueFiltersActive = queueDoctorFilter !== "all" || queueStatusFilter !== QUEUE_DEFAULT_VIEW || queueSearch.trim() !== "";
  // Same counting rules and scope as Front Desk Patient Management's counters.
  const queueStatusCounts = useMemo(
    () => countQueueStatuses(queueRows, queueDoctorFilter === "all" ? DOCTOR_NAMES : [queueDoctorFilter], sharedDispatch),
    [queueRows, queueDoctorFilter, sharedDispatch]
  );

  const doctorQueues = useMemo(() => {
    const states = {};
    for (const doctorName of DOCTOR_NAMES) {
      const counter = counters.find((item) => (item.id_num || item.name) === doctorName);
      const head = sharedDispatch ? getSharedHead(queueRows, doctorName) : queueRows.filter((row) => isConfirmedWaiting(row) &&
        !row.isOptimistic && getServiceDoctor(row.service_type) === doctorName)
        .slice().sort(compareQueuePriority)[0];
      const reservedForHead = head?.counter_id === doctorName && counter?.current_patient_id != null &&
        String(counter.current_patient_id) === String(head.id);
      const hasServing = queueRows.some((row) => row.status === "serving" &&
        (row.counter_id === doctorName || (!row.counter_id && getServiceDoctor(row.service_type) === doctorName)));
      states[doctorName] = {
        head,
        enabled: counter?.is_online === true,
        occupied: hasServing || (counter?.current_patient_id != null && !reservedForHead)
      };
    }
    return states;
  }, [queueRows, counters, sharedDispatch]);

  // Shared dispatch: the next visit and the first free doctor that may take it. The Superadmin
  // dashboard calls it to that doctor; Patient Management lets Frontdesk choose the doctor.
  const sharedNext = sharedDispatch ? queueRows.filter((row) => isConfirmedWaiting(row) && !row.isOptimistic &&
    !String(row.counter_id ?? "").trim()).sort(compareQueuePriority)[0] : null;
  const sharedCallDoctor = sharedNext ? DOCTOR_NAMES.find((doctorName) => {
    const state = doctorQueues[doctorName];
    return state?.enabled && !state.occupied && state.head?.id === sharedNext.id;
  }) || null : null;

  const rrDoctors = roundRobin?.available ? roundRobin.doctors || [] : null;
  const rrDoctor = (doctorName) => rrDoctors?.find((doctor) => doctor.doctor_name === doctorName) || null;
  const doctorStatuses = DOCTOR_NAMES.map((doctorName) => {
    const rr = rrDoctor(doctorName);
    return rr
      ? { doctorName, label: rr.signed_in ? "Online" : "Offline", lastSeenAt: rr.last_seen_at || null }
      : { doctorName, ...doctorPresenceStatus(doctorPresence, doctorName, presenceNow) };
  });
  const rrInterventions = new Map((roundRobin?.interventions || []).map((item) => [String(item.patient_id), item]));
  const rrReassigned = new Set((roundRobin?.history || []).filter((item) => item.reason === "round_robin_reassignment" ||
    item.reason === "doctor_unavailable" || item.reason === "released_for_transfer" || item.reason === "staff_transfer")
    .map((item) => String(item.patient_id)));
  // Waiting visits released from an unavailable doctor while no doctor was available; the backend
  // assigns them in rotation as soon as a doctor is online and available.
  const rrPending = new Map((roundRobin?.pending_reassignment || []).map((item) => [String(item.patient_id), item]));
  // Doctors a consultation may be handed to: signed in, counter enabled, not serving anyone.
  const rrTransferTargets = (rrDoctors || []).filter((doctor) => doctor.signed_in && doctor.enabled && doctor.serving_patient_id == null)
    .map((doctor) => doctor.doctor_name);
  const verifiedPresence = doctorStatuses.every((doctor) => doctor.label !== "Unknown");
  const onlineDoctorCount = doctorStatuses.filter((doctor) => doctor.label === "Online").length;
  const dashboardCards = buildDashboardCards(
    dashboardSummary, dashboardCountersReady ? counters : null, doctorPresence, presenceNow
  );

  const inconsistentServing = queueRows.filter((patient) => {
    if (patient.status !== "serving") return false;
    const counter = counters.find((item) => (item.id_num || item.name) === patient.counter_id);
    return !patient.counter_id || !patient.called_at || !counter ||
      String(counter.current_patient_id) !== String(patient.id);
  });

  // The URL decides the section, so sidebar links, Back/Forward and refresh agree.
  // Settings opens over the current section; any other value is the dashboard.
  useEffect(() => {
    if (router.isReady) {
      if (router.query.section === "settings") { setSettingsOpen(true);
      } else if (router.query.section === "queue") {
        setActiveSection("queue");
      } else if (router.query.section === "staff") {
        setActiveSection("staff");
      } else {
        setActiveSection("home");
      }
    }
  }, [router.isReady, router.query.section]);

  // A link to an anchor inside the queue section (e.g. a bookmarked #doctor-monitoring)
  // points at content hidden until that section is shown; scroll once it is.
  const urlHash = String(router.asPath || "").split("#")[1] || "";
  useEffect(() => {
    if (activeSection === "queue" && urlHash) document.getElementById?.(urlHash)?.scrollIntoView({ block: "start" });
  }, [activeSection, urlHash]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = loadLocalQueueSettings();
      if (!cancelled) setSettings(local);
      const remote = await fetchQueueSettings();
      if (!cancelled) setSettings(remote);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push("/login");
      } else if (user.role !== "superadmin") {
        if (user.id_num === "admin1") router.push("/admin1");
        else if (user.id_num === "admin2") router.push("/admin2");
        else if (user.id_num === "admin3") router.push("/admin3");
        else router.push("/login");
      }
    }
}, [user, loading, router]);

  const isAuthLoading = loading || !user || user.role !== "superadmin";

  useEffect(() => {
    function handleClickOutside(event) {
      if (openMenuId && !event.target.closest(".action-menu-container")) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenuId]);

  useEffect(() => {
    if (!settings.autoRefresh || user?.role !== "superadmin") {
      return undefined;
    }

    const timer = setInterval(refreshAll, Number(settings.refreshInterval || 5) * 1000);
    return () => clearInterval(timer);
  }, [settings.autoRefresh, settings.refreshInterval, user?.id_num, user?.role]);

  useEffect(() => {
    dashboardGenerationRef.current += 1;
    setDashboardSummary(null);
    setDashboardStatsError("");
    setDashboardCountersReady(false);
    if (user?.role !== "superadmin") return undefined;
    refreshDashboardStats();
    // Only the new summary cards keep refreshing when queue auto-refresh is paused.
    const timer = setInterval(refreshDashboardStats, 5000);
    return () => {
      dashboardGenerationRef.current += 1;
      dashboardRequestRef.current?.controller.abort();
      clearInterval(timer);
    };
  }, [user?.id_num, user?.role]);

  useEffect(() => {
    presenceGenerationRef.current += 1;
    setDoctorPresence(null);
    if (user?.role !== "superadmin") return undefined;
    // Presence monitoring remains live even when automatic queue refresh is off.
    const timer = setInterval(() => {
      setPresenceNow(presenceClock());
      refreshDoctorPresence();
    }, PRESENCE_REFRESH_MS);
    return () => {
      presenceGenerationRef.current += 1;
      presenceRequestRef.current?.controller.abort();
      clearInterval(timer);
    };
  }, [user?.id_num, user?.role]);

  useEffect(() => {
    if (user && user.role === "superadmin") {
      refreshAll();
      if (activeSection === "staff") {
        fetchUsers();
        fetchCancellationRequests();
      }
    }
  }, [user, activeSection]);

  async function refreshAll() {
    refreshDoctorPresence();
    refreshDashboardStats();
    try {
      const [queueData, statsData] = await Promise.all([request("/queue"), request("/stats")]);
      
      if (queueData.error) {
        setError(queueData.error);
        setQueueRows([]);
        setCounters([]);
        setDashboardCountersReady(false);
        return;
      }
      
      setQueueRows(queueData.patients || []);
      setCounters(queueData.counters || []);
      setDoctorNames(queueData.doctor_display_names || {});
      setDispatchMode(queueData.dispatch_mode === SHARED_DISPATCH ? SHARED_DISPATCH : "service");
      setRoundRobin(queueData.dispatch_strategy === "round_robin" ? (queueData.dispatch || { available: false }) : null);
      setWpsAging(isWpsAgingOn(queueData));
      setApprovedServices(Array.isArray(queueData.approved_services) ? queueData.approved_services : null);
      setDashboardCountersReady(Array.isArray(queueData.counters));
      if (queueData.queue_settings) {
        setSettings((prev) => {
          const next = applyCounterAvailability(
            { ...prev, ...queueData.queue_settings },
            queueData.counters || []
          );
          return areSettingsEqual(prev, next) ? prev : next;
        });
      } else if (queueData.counters?.length) {
        setSettings((prev) => {
          const next = applyCounterAvailability(prev, queueData.counters);
          return areSettingsEqual(prev, next) ? prev : next;
        });
      }
      setStats(statsData.data || {});
    } catch (fetchError) {
      setError(fetchError.message);
    }
  }

  async function refreshDashboardStats() {
    if (user?.role !== "superadmin") return;
    const generation = dashboardGenerationRef.current;
    if (dashboardRequestRef.current?.generation === generation) return;
    const controller = new AbortController();
    const pending = { generation, controller };
    dashboardRequestRef.current = pending;
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await request("/stats/dashboard", { signal: controller.signal, cache: "no-store" });
      if (generation !== dashboardGenerationRef.current) return;
      if (response?.success !== true || !isDashboardSummary(response.data)) {
        throw new Error(response?.error || response?.message || "Dashboard statistics are unavailable. Retrying automatically.");
      }
      setDashboardSummary(response.data);
      setDashboardStatsError("");
    } catch (statsError) {
      if (generation === dashboardGenerationRef.current) {
        setDashboardSummary(null);
        setDashboardStatsError(statsError?.name === "AbortError"
          ? "Dashboard statistics timed out. Retrying automatically."
          : statsError.message || "Dashboard statistics are unavailable. Retrying automatically.");
      }
    } finally {
      clearTimeout(timeout);
      if (dashboardRequestRef.current === pending) dashboardRequestRef.current = null;
    }
  }

  async function refreshDoctorPresence() {
    if (user?.role !== "superadmin") return;
    const generation = presenceGenerationRef.current;
    if (presenceRequestRef.current?.generation === generation) return;
    const controller = new AbortController();
    const pending = { generation, controller };
    presenceRequestRef.current = pending;
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const data = await request("/doctors/presence", { signal: controller.signal, cache: "no-store" });
      if (generation !== presenceGenerationRef.current) return;
      const now = presenceClock();
      setPresenceNow(now);
      const snapshot = captureDoctorPresence(data, now);
      setDoctorPresence(snapshot);
      if (snapshot && Array.isArray(data.counters)) {
        setCounters(data.counters);
        setDashboardCountersReady(true);
      }
    } catch {
      if (generation === presenceGenerationRef.current) setDoctorPresence(null);
    } finally {
      clearTimeout(timeout);
      if (presenceRequestRef.current === pending) presenceRequestRef.current = null;
    }
  }

  async function fetchUsers() {
    try {
      const data = await request("/users");
      if (data.success) {
        setUsers(data.users);
      }
    } catch (err) {
      setError("Failed to fetch users");
    }
  }

  async function fetchCancellationRequests() {
    try {
      const data = await request("/account-cancellation-requests");
      if (data.success) {
        setCancellationRequests(data.requests || []);
      } else if (data.error) {
        setError(data.error);
      }
    } catch (err) {
      setError("Failed to fetch cancellation requests");
    }
  }

  async function handleProcessCancellationRequest(id, action) {
    const confirmMessage = action === "approve"
      ? "Approve this cancellation request? The doctor account will be archived: it can no longer sign in and moves to Archives."
      : "Reject this cancellation request? The doctor account will remain active.";

    if (!window.confirm(confirmMessage)) {
      return;
    }

    setProcessingRequestId(id);
    try {
      const data = await request(`/account-cancellation-requests/${id}/process`, {
        method: "POST",
        body: JSON.stringify({ action })
      });

      if (data.error || !data.success) {
        setError(data.error || data.message || "Failed to process cancellation request");
        return;
      }

      await Promise.all([fetchCancellationRequests(), fetchUsers()]);
    } catch (err) {
      setError(err.message || "Failed to process cancellation request");
    } finally {
      setProcessingRequestId(null);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    try {
      const data = await request("/users", {
        method: "POST",
        body: JSON.stringify(userForm)
      });
      if (data.success) {
        fetchUsers();
        setShowUserForm(false);
        setUserForm({ id_num: "", password: "", role: "staff", doctor_name: "" });
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError("Failed to create user");
    }
  }

  // Archive (soft delete). Permanent deletion is only offered inside the Archives modal.
  function openArchiveConfirm(account) {
    setArchiveError("");
    setArchiveTarget(account);
  }

  async function handleArchiveUser() {
    if (!archiveTarget || archiveBusy) return;
    setArchiveBusy(true);
    setArchiveError("");
    const data = await request(`/users/${encodeURIComponent(archiveTarget.id_num)}/archive`, { method: "POST" })
      .catch((err) => ({ error: err.message }));
    setArchiveBusy(false);
    if (!data?.success) {
      setArchiveError(data?.error || data?.message || "Failed to archive the account. Nothing was changed.");
      return;
    }
    setArchiveTarget(null);
    fetchUsers();
  }

  // EP1 Edit Profile: the modal saves the display name; the row updates from the saved profile
  // and the list is re-read from the database.
  function handleProfileSaved(profile) {
    setUsers((current) => current.map((account) => (account.id_num === profile.id_num
      ? { ...account, display_name: profile.display_name } : account)));
    setProfileTarget(null);
    setProfileNotice(profile.id_num);
    fetchUsers();
    refreshAll(); // doctor labels on the dashboard and Queue Management, even with auto-refresh off
  }

  useEffect(() => {
    if (!profileNotice) return undefined;
    const timer = setTimeout(() => setProfileNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [profileNotice]);

  const handleResidencyChange = (text, selection) => {
    setForm((prev) => ({ ...prev, residency: text }));
    setResidencySelection(selection || null);
    setResidencyError("");
  };

  const handleVulnerabilityToggle = (flag) => {
    const flags = form.vulnerabilityFlags.includes(flag)
      ? form.vulnerabilityFlags.filter(f => f !== flag)
      : [...form.vulnerabilityFlags, flag];
    setForm({ ...form, vulnerabilityFlags: flags });
  };

  async function handleSubmit(event) {
    event.preventDefault();
    if (registrationPendingRef.current) return;
    const residencyMessage = residencyProblem(form.residency) || (residencySelection?.chosen ? "" : RESIDENCY_NOT_SELECTED);
    setResidencyError(residencyMessage);
    if (residencyMessage) return;
    registrationPendingRef.current = true;
    setLoadingData(true);
    setError("");

    try {
      const data = await request("/queue", {
        method: "POST",
        body: JSON.stringify({ ...form, residency: normalizeResidency(form.residency) })
      });

      if (data.error || data.success === false || !data.queue_number) {
        setError(data.error || data.message || "Registration could not be confirmed. Check Patient Management before retrying.");
        refreshAll();
        return;
      }

      setGeneratedQueue({ number: data.queue_number, score: data.priority_score || 0 });
      setForm({ fullName: "", service_type: "", mobile_number: "", residency: "", philhealth_id: "", birthdate: "", sex: "", vulnerabilityFlags: [] });
      setResidencySelection(null);
      setShowAddForm(false);
      refreshAll();

      window.setTimeout(() => {
        setGeneratedQueue("");
      }, 5000);
    } catch (submitError) {
      setError(submitError.message);
      refreshAll();
    } finally {
      registrationPendingRef.current = false;
      setLoadingData(false);
    }
  }

  async function queueAction(path, patientId, extra = {}) {
    const patient = queueRows.find((row) => row.id === patientId);
    if (!patient) { setError("Patient not found. Refresh the queue."); return; }
    const doctorName = patient.counter_id || (sharedDispatch && path === "/queue/call" ? sharedCallDoctor
      : sharedDispatch ? null : getServiceDoctor(patient.service_type));
    if (pendingActionsRef.current.has(patientId) ||
        (doctorName && Array.from(pendingActionsRef.current.values()).includes(doctorName))) return;
    const body = { patient_id: patientId };

    if (path === "/queue/call" && sharedDispatch) {
      // A legacy reservation is called only to its own doctor; anything else is the shared head.
      const reserved = patient.counter_id ? doctorQueues[patient.counter_id] : null;
      const callable = patient.counter_id
        ? reserved?.head?.id === patient.id && reserved.enabled && !reserved.occupied
        : patient.id === sharedNext?.id && Boolean(sharedCallDoctor);
      if (patient.status !== "waiting" || !callable) {
        setError("Only the next patient in the shared queue can be called, and only when a doctor is available.");
        return;
      }
      body.counterId = patient.counter_id || sharedCallDoctor;
    } else if (path === "/queue/call") {
      const mappedDoctor = getServiceDoctor(patient.service_type);
      const state = doctorQueues[mappedDoctor];
      if (patient.status !== "waiting" || patient.id !== state?.head?.id ||
          !state.enabled || state.occupied ||
          (patient.counter_id && patient.counter_id !== mappedDoctor)) {
        setError(`Only the next eligible waiting patient for an available ${mappedDoctor} can be called.`);
        return;
      }
      body.counterId = mappedDoctor;
    }
    if (path === "/queue/transfer") {
      if (!window.confirm(`Transfer ${patient.id_num} (${patient.queue_number}) from ${doctorLabel(patient.counter_id)} to ${doctorLabel(extra.doctor)}? The consultation record is kept.`)) return;
      body.doctor = extra.doctor;
    }
    if (path === "/queue/complete") {
      setError("The assigned doctor must start and complete the consultation in the Doctor Dashboard.");
      return;
    }
    if (path === "/queue/cancel") {
      // Completed and cancelled visits are final. A cancellation is permanent; the backend still decides.
      if (TERMINAL_QUEUE_STATUSES.includes(patient.status)) { setError(`This patient is already ${patient.status}.`); return; }
      const reason = window.prompt(`Reason for cancelling ${patient.id_num} (${patient.queue_number}):`);
      if (reason == null) return;
      if (!reason.trim()) { setError("A reason for cancel is required."); return; }
      body.reason = reason.trim();
      body.counter_id = patient.counter_id || null;
    }

    pendingActionsRef.current.set(patientId, doctorName);
    setPendingActions(new Map(pendingActionsRef.current));
    try {
      setError("");
      const data = await request(path, {
        method: "POST",
        body: JSON.stringify(body)
      });
      if (data.error || data.success === false) throw new Error(data.error || data.message || "Queue action failed");
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      // Status, assignment, timestamps and acceptance are owned by the backend.
      await refreshAll();
      pendingActionsRef.current.delete(patientId);
      setPendingActions(new Map(pendingActionsRef.current));
    }
  }

  async function clearAllQueues() {
    const data = await clearActiveQueues();
    await refreshAll();
    return data;
  }

  async function exportData(filters = {}) {
    await exportQueueData(filters);
  }

  async function saveSettings(nextSettings = settings) {
    const saved = await persistQueueSettings(nextSettings || settings);
    setSettings(saved);
    await refreshAll();
    return saved;
  }

  const lastActionId = useMemo(() => {
    const actionRows = (queueRows ?? [])
      .filter((row) => ["completed", "cancelled"].includes(row.status) && row.completed_at)
      .sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
    return actionRows[0]?.id;
  }, [queueRows]);

  if (isAuthLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <SiteFrame
      onSettings={() => setSettingsOpen(true)}
    >
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        setSettings={setSettings}
        onSave={saveSettings}
        onClearAll={clearAllQueues}
        onExport={exportData}
      />

      <div className={`container mx-auto max-w-6xl px-3 md:px-4 ${activeSection === "home" ? "" : "hidden"}`}>
        <div className="mb-4 md:mb-8">
          <div className="dashboard-stat-grid" aria-label="Today's queue statistics">
            {dashboardCards.map((card) => (
              <article key={card.key} className={`dashboard-stat-card dashboard-stat-${card.tone}`} aria-label={card.title}
                title={card.description}>
                <div className="dashboard-stat-top">
                  <h3 className="dashboard-stat-title">{card.title}</h3>
                  <span className="dashboard-stat-icon" aria-hidden="true"><i className={card.icon} /></span>
                </div>
                <p className="dashboard-stat-value">{card.value}</p>
                <p className="dashboard-stat-comparison">
                  {dashboardStatsError && card.key !== "counters" ? "Statistics unavailable" : card.comparison}
                </p>
              </article>
            ))}
          </div>
          {dashboardStatsError ? <p className="dashboard-stat-error" role="status">{dashboardStatsError}</p> : null}
          <style jsx>{`
            .dashboard-stat-grid {
              display: grid;
              grid-template-columns: repeat(5, minmax(0, 1fr));
              gap: 12px;
            }
            /* Pastel card look shared with the Status Analytics summary cards (StatusAnalytics.module.css). */
            .dashboard-stat-card {
              min-width: 0;
              padding: 14px 13px 12px;
              border: 1px solid var(--stat-border);
              border-radius: 12px;
              background: var(--stat-bg);
            }
            .dashboard-stat-blue { --stat-bg: #eff6ff; --stat-border: #dceafe; --stat-color: #2563eb; --stat-icon: #dbeafe; }
            .dashboard-stat-green { --stat-bg: #effbf5; --stat-border: #d9f4e5; --stat-color: #059669; --stat-icon: #d8f5e6; }
            .dashboard-stat-orange { --stat-bg: #fff7ed; --stat-border: #ffead2; --stat-color: #ea580c; --stat-icon: #ffedd5; }
            .dashboard-stat-purple { --stat-bg: #f6f2ff; --stat-border: #eae0ff; --stat-color: #7c3aed; --stat-icon: #ebe0ff; }
            .dashboard-stat-teal { --stat-bg: #ecfcfd; --stat-border: #d3f3f6; --stat-color: #0891b2; --stat-icon: #d4f5f9; }
            .dashboard-stat-top {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              gap: 6px;
              min-height: 34px;
            }
            .dashboard-stat-title {
              margin: 2px 0 0;
              min-width: 0;
              color: #536176;
              font-size: 10px;
              font-weight: 650;
              line-height: 1.5;
            }
            .dashboard-stat-icon {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              flex-shrink: 0;
              width: 28px;
              height: 28px;
              border-radius: 8px;
              background: var(--stat-icon);
              color: var(--stat-color);
              font-size: 12px;
            }
            .dashboard-stat-value {
              margin: 6px 0 8px;
              color: #22314a;
              font-size: clamp(24px, 2.5vw, 31px);
              font-weight: 750;
              letter-spacing: -0.8px;
              line-height: 1.3;
              font-variant-numeric: tabular-nums;
              overflow-wrap: anywhere;
            }
            .dashboard-stat-comparison {
              margin: 0;
              min-height: 29px;
              color: #64748b;
              font-size: 10px;
              line-height: 1.6;
              overflow-wrap: anywhere;
            }
            .dashboard-stat-error { margin: 8px 0 0; color: #b91c1c; font-size: 12px; }
            @media (max-width: 1100px) {
              .dashboard-stat-card { padding: 12px 10px; }
              .dashboard-stat-icon { width: 23px; height: 23px; font-size: 10px; }
            }
            @media (max-width: 900px) {
              .dashboard-stat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
              .dashboard-stat-value { font-size: 29px; }
            }
            @media (max-width: 620px) {
              .dashboard-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
              .dashboard-stat-card { padding: 12px; }
            }
            @media (max-width: 380px) {
              .dashboard-stat-card { padding: 11px 9px; }
              .dashboard-stat-value { font-size: 27px; }
            }
            @media (max-width: 359px) {
              .dashboard-stat-grid { grid-template-columns: minmax(0, 1fr); }
            }
          `}</style>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-6 md:mb-8">
          <div className="bg-white rounded-lg shadow-md p-4 md:p-6 card-hover border brand-border">
            <h3 className="text-base md:text-lg font-bold brand-text mb-4 flex items-center gap-2">
              <i className="fas fa-history brand-text-primary" />
              Recent Activity
            </h3>
            <div className="space-y-3">
              {(queueRows ?? []).slice(0, 5).map((row) => (
                <div key={row.id} className="flex items-center justify-between text-xs md:text-sm border-b brand-border pb-2">
                  <div className="flex flex-col">
                    <span className="font-semibold brand-text">{row.id_num}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] md:text-xs brand-text-muted">{serviceName(row.service_type)}</span>
                      {row.residency && (
                        <span className="text-[9px] brand-text-muted truncate max-w-[120px]">
                          <i className="fas fa-map-marker-alt mr-1" />
                          {row.residency}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${row.status === "completed" ? "bg-green-100 text-green-700" : row.status === "serving" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>
                    {row.status}
                  </span>
                </div>
              ))}
              {(queueRows ?? []).length === 0 && <p className="brand-text-muted text-center py-4 italic text-sm">No recent activity</p>}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-md p-4 md:p-6 card-hover border brand-border">
            <h3 className="text-base md:text-lg font-bold brand-text mb-4 flex items-center gap-2">
              <i className="fas fa-server brand-text-primary" />
              System Status
            </h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs md:text-sm brand-text-muted">Doctor Sessions</span>
                <span className={`flex items-center text-xs font-bold ${verifiedPresence ? "text-green-700" : "brand-text-muted"}`}>
                  <span className={`w-2 h-2 rounded-full mr-2 ${verifiedPresence ? "bg-green-500" : "bg-gray-400"}`} />
                  {verifiedPresence ? `${onlineDoctorCount} / 3 ONLINE` : "UNKNOWN"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs md:text-sm brand-text-muted">Queue Backend</span>
                <span className="flex items-center text-xs font-bold text-green-700">
                  <span className="w-2 h-2 bg-green-500 rounded-full mr-2" />
                  RUNNING
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`container mx-auto max-w-6xl px-3 md:px-4 ${activeSection === "staff" ? "" : "hidden"}`}>
        <div className="mb-8 flex items-center justify-end">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button 
              onClick={() => setShowUserForm(!showUserForm)}
              className="brand-button px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              <i className={`fas ${showUserForm ? 'fa-times' : 'fa-plus'}`} />
              {showUserForm ? 'Cancel' : 'Add New Staff'}
            </button>
            <button
              type="button"
              onClick={() => setArchivesOpen(true)}
              className="brand-button px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              <i className="fas fa-archive" />
              Archives
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-md border brand-border overflow-hidden mb-8">
          <div className="px-6 py-4 border-b brand-border flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold brand-text flex items-center gap-2 m-0">
                <i className="fas fa-user-times text-red-600" />
                Doctor Cancellation Requests
              </h3>
              <p className="text-xs brand-text-muted mt-1 mb-0">
                Review doctor account cancellation requests. Approving archives the account; rejecting keeps it active.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchCancellationRequests}
              className="text-sm px-3 py-1.5 rounded-lg border brand-border brand-text hover:bg-gray-50"
            >
              <i className="fas fa-sync-alt mr-1" />
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 brand-text-muted text-xs font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Doctor</th>
                  <th className="px-6 py-3">Reason</th>
                  <th className="px-6 py-3">Requested</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--brand-border)]">
                {cancellationRequests.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-6 py-10 text-center brand-text-muted italic">
                      No cancellation requests yet
                    </td>
                  </tr>
                ) : (
                  cancellationRequests.map((reqItem) => (
                    <tr key={reqItem.id} className="hover:bg-gray-50 transition-colors align-top">
                      <td className="px-6 py-4">
                        <div className="font-bold brand-text">{reqItem.doctor_id_num}</div>
                        <div className="text-sm brand-text-muted">{reqItem.doctor_name || "—"}</div>
                        <div className="text-[10px] uppercase font-bold brand-text-muted mt-1">{reqItem.doctor_role || "admin"}</div>
                      </td>
                      <td className="px-6 py-4 text-sm brand-text max-w-xs whitespace-pre-wrap">
                        {reqItem.reason}
                      </td>
                      <td className="px-6 py-4 text-xs brand-text-muted whitespace-nowrap">
                        {reqItem.requested_at ? new Date(reqItem.requested_at).toLocaleString() : "—"}
                        {reqItem.processed_at ? (
                          <div className="mt-1 text-[11px] brand-text-muted">
                            Processed: {new Date(reqItem.processed_at).toLocaleString()}
                            {reqItem.processed_by ? ` by ${reqItem.processed_by}` : ""}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                          reqItem.status === "pending" ? "bg-amber-100 text-amber-700" :
                          reqItem.status === "approved" ? "bg-red-100 text-red-700" :
                          "bg-gray-100 text-gray-600"
                        }`}>
                          {reqItem.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {reqItem.status === "pending" ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleProcessCancellationRequest(reqItem.id, "approve")}
                              disabled={processingRequestId === reqItem.id}
                              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleProcessCancellationRequest(reqItem.id, "reject")}
                              disabled={processingRequestId === reqItem.id}
                              className="px-3 py-1.5 rounded-lg bg-gray-700 text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs brand-text-muted">No actions</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {showUserForm && (
          <div className="bg-white p-6 rounded-xl shadow-md border brand-border mb-8 max-w-2xl">
            <h3 className="text-lg font-bold brand-text mb-4">Create New Account</h3>
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold brand-text mb-1">User ID (Username)</label>
                  <input
                    type="text"
                    required
                    className="w-full px-4 py-2 rounded-lg brand-input border outline-none"
                    value={userForm.id_num}
                    onChange={(e) => setUserForm({...userForm, id_num: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold brand-text mb-1">Password</label>
                  <input
                    type="password"
                    required
                    className="w-full px-4 py-2 rounded-lg brand-input border outline-none"
                    value={userForm.password}
                    onChange={(e) => setUserForm({...userForm, password: e.target.value})}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold brand-text mb-1">Role</label>
                  <select
                    className="w-full px-4 py-2 rounded-lg brand-input border outline-none"
                    value={userForm.role}
                    onChange={(e) => setUserForm({...userForm, role: e.target.value})}
                  >
                    <option value="staff">Frontdesk</option>
                    <option value="doctor">Doctor</option>
                    <option value="superadmin">Superadmin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold brand-text mb-1">Display Name / Doctor Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Smith"
                    className="w-full px-4 py-2 rounded-lg brand-input border outline-none"
                    value={userForm.doctor_name}
                    onChange={(e) => setUserForm({...userForm, doctor_name: e.target.value})}
                  />
                </div>
              </div>
              <button 
                type="submit"
                className="w-full brand-button py-3 rounded-lg font-bold transition-all"
              >
                Create Account
              </button>
            </form>
          </div>
        )}

        {profileNotice ? (
          <div role="status" className="mb-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm flex items-start gap-3">
            <i className="fas fa-check-circle mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="m-0 font-bold">Profile Updated Successfully</p>
              <p className="m-0">The user&apos;s profile information has been saved successfully.</p>
            </div>
            <button type="button" onClick={() => setProfileNotice("")} aria-label="Dismiss message"
              className="text-green-800 hover:text-green-900">
              <i className="fas fa-times" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="bg-white rounded-xl shadow-md border brand-border overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 brand-text-muted text-xs font-bold uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">User ID</th>
                <th className="px-6 py-4">Display Name</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Created</th>
                <th className="px-6 py-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--brand-border)]">
              {users.map((u) => (
                <tr key={u.id_num} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-bold brand-text">{u.id_num}</td>
                  <td className="px-6 py-4 brand-text">{u.display_name || u.doctor_name || "—"}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                      u.role === 'superadmin' ? 'bg-purple-100 text-purple-700' : 
                      u.role === 'doctor' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                    }`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs brand-text-muted">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString() : "Not recorded"}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setProfileTarget(u)}
                        className="brand-text-primary hover:opacity-75 transition-colors"
                        title="Edit Profile"
                        aria-label={`Edit Profile ${u.id_num}`}
                      >
                        <i className="fas fa-pen" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPasswordResetTarget(u)}
                        disabled={u.id_num === user.id_num}
                        className="text-red-600 hover:text-red-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        title={u.id_num === user.id_num ? "Use Change Password for your own account" : "Reset Password"}
                        aria-label={`Reset Password ${u.id_num}`}
                      >
                        <i className="fas fa-key" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openArchiveConfirm(u)}
                        className="text-amber-600 hover:text-amber-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={u.id_num === user.id_num}
                        title={u.id_num === user.id_num ? "You cannot archive your own account" : "Archive account"}
                        aria-label={`Archive ${u.id_num}`}
                      >
                        <i className="fas fa-archive" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && (
            <div className="p-12 text-center brand-text-muted italic">No staff accounts found</div>
          )}
        </div>

        <StaffConfirmDialog
          open={Boolean(archiveTarget)}
          tone="archive"
          title="Archive Staff Account?"
          confirmLabel="Archive Account"
          busyLabel="Archiving…"
          busy={archiveBusy}
          error={archiveError}
          onConfirm={handleArchiveUser}
          onCancel={() => { if (!archiveBusy) setArchiveTarget(null); }}
        >
          <p className="m-0">
            Are you sure you want to archive <strong className="brand-text">{archiveTarget?.id_num}</strong>?
          </p>
          <p className="m-0">
            The account will be removed from the active staff list and will no longer be allowed to log in.
            You can restore or permanently delete it from Archives.
          </p>
        </StaffConfirmDialog>

        <StaffProfileDialog
          open={Boolean(profileTarget)}
          account={profileTarget}
          onClose={() => setProfileTarget(null)}
          onSaved={handleProfileSaved}
        />

        <StaffPasswordResetDialog
          open={Boolean(passwordResetTarget)}
          account={passwordResetTarget}
          onClose={() => setPasswordResetTarget(null)}
        />

        <StaffArchivesModal
          open={archivesOpen}
          onClose={() => setArchivesOpen(false)}
          onChanged={fetchUsers}
        />
      </div>

      <div className={`container mx-auto max-w-6xl px-3 md:px-4 ${activeSection === "queue" ? "" : "hidden"}`}>
        {error ? (
          <div className="fixed top-4 right-3 md:right-4 bg-red-500 text-white px-3 py-2 rounded-lg shadow-lg z-50 max-w-[90vw] text-sm">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle mr-2" />
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} className="ml-3 text-white hover:text-gray-200">
                <i className="fas fa-times" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 md:gap-3 mb-4">
          <div className="bg-white rounded-lg shadow-md p-2.5 md:p-3 card-hover">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 rounded-full brand-bg-subtle brand-text-primary shrink-0">
                <i className="fas fa-clock text-base md:text-lg" />
              </div>
              <div className="min-w-0">
                <p className="text-base md:text-lg font-bold brand-text leading-tight tabular-nums">{stats.waiting}</p>
                <p className="text-[11px] md:text-xs brand-text-muted leading-snug">Waiting</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-md p-2.5 md:p-3 card-hover">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 rounded-full bg-teal-100 text-teal-800 shrink-0">
                <i className="fas fa-user-check text-base md:text-lg" />
              </div>
              <div className="min-w-0">
                <p className="text-base md:text-lg font-bold brand-text leading-tight tabular-nums">{stats.serving}</p>
                <p className="text-[11px] md:text-xs brand-text-muted leading-snug">Serving</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-md p-2.5 md:p-3 card-hover">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 rounded-full bg-green-100 text-green-600 shrink-0">
                <i className="fas fa-check-circle text-base md:text-lg" />
              </div>
              <div className="min-w-0">
                <p className="text-base md:text-lg font-bold brand-text leading-tight tabular-nums">{stats.completed}</p>
                <p className="text-[11px] md:text-xs brand-text-muted leading-snug">Completed</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-md p-2.5 md:p-3 card-hover">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-2 rounded-full bg-amber-100 text-amber-900 shrink-0">
                <i className="fas fa-calendar-day text-base md:text-lg" />
              </div>
              <div className="min-w-0">
                <p className="text-base md:text-lg font-bold brand-text leading-tight tabular-nums">{stats.today_total_patients}</p>
                <p className="text-[11px] md:text-xs brand-text-muted leading-snug">Total Patients</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <div className="bg-white rounded-lg shadow-md p-3 md:p-4 card-hover">
              <div className="flex flex-wrap gap-2 justify-between items-center mb-3">
                <h2 className="text-base md:text-lg font-bold brand-text flex items-center gap-2">
                  <i className="fas fa-list brand-text-primary" />
                  Queue Management
                </h2>
                <div className="flex gap-2 w-full sm:w-auto">
                  <button type="button" disabled={loadingData} onClick={() => {
                    if (!registrationPendingRef.current) setShowAddForm(!showAddForm);
                  }} className="brand-button text-sm px-3 py-1.5 rounded-md transition flex-1 sm:flex-none flex items-center justify-center gap-2">
                    <i className={`fas fa-${showAddForm ? "times" : "plus"}`} />
                    {showAddForm ? "Cancel" : "Add Patient"}
                  </button>
                  <button type="button" onClick={refreshAll} className="brand-button text-sm px-3 py-1.5 rounded-md transition flex-1 sm:flex-none flex items-center justify-center gap-2">
                    <i className="fas fa-sync-alt" />
                    Refresh
                  </button>
                </div>
              </div>

              {showAddForm && (
                <div className="mb-6 p-4 bg-gray-50 rounded-lg border brand-border">
                  <h3 className="text-sm font-bold brand-text mb-3 flex items-center gap-2">
                    <i className="fas fa-user-plus brand-text-primary" />
                    Manual Queue Entry
                  </h3>
                  <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder="Enter full name"
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.fullName}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Service Type</label>
                      <select
                        required
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.service_type}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, service_type: e.target.value })}
                        suppressHydrationWarning
                      >
                        <option value="">Select Service</option>
                        {serviceOptions.map(opt => (
                          <option key={opt.value} value={opt.value} disabled={Boolean(approvedServices) && !approvedServices.includes(opt.value)}>{opt.label}{approvedServices && !approvedServices.includes(opt.value) ? " (not yet approved for general doctors)" : ""}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Mobile Number</label>
                      <input
                        type="text"
                        placeholder="9123456789"
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.mobile_number}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, mobile_number: e.target.value.replace(/[^0-9]/g, "").slice(0, 10) })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">PhilHealth ID</label>
                      <input
                        type="text"
                        placeholder="Enter PhilHealth ID"
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.philhealth_id}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, philhealth_id: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Birthdate</label>
                      <input
                        type="date"
                        required
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.birthdate}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, birthdate: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Sex</label>
                      <select
                        required
                        className="w-full px-3 py-2 text-sm brand-input border rounded-md"
                        value={form.sex}
                        disabled={loadingData}
                        onChange={(e) => setForm({ ...form, sex: e.target.value })}
                      >
                        <option value="">Select</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <ResidencySearch
                        id="manual-residency"
                        labelClassName="block text-[10px] font-bold brand-text-muted uppercase mb-1"
                        value={form.residency}
                        selection={residencySelection}
                        onChange={handleResidencyChange}
                        mapSearch
                        error={residencyError}
                        disabled={loadingData}
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[10px] font-bold brand-text-muted uppercase mb-1">Vulnerability (Priority Score Computed Automatically)</label>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 bg-gray-50 p-2.5 rounded-md border brand-border">
                        {vulnerabilityOptions.map((opt) => (
                          <label key={opt.value} className="flex items-center gap-1.5 text-xs cursor-pointer select-none">
                            <input
                              type="checkbox"
                              className="brand-focus-ring rounded accent-[var(--brand-primary)]"
                              checked={form.vulnerabilityFlags.includes(opt.value)}
                              onChange={() => handleVulnerabilityToggle(opt.value)}
                              disabled={loadingData}
                            />
                            <span>{opt.label}</span>
                            <span className="brand-text-muted">(+{opt.weight})</span>
                          </label>
                        ))}
                        {form.vulnerabilityFlags.length > 0 && (
                          <span className="brand-text-primary font-semibold text-xs ml-auto">
                            Score: {computePreviewScore(form.vulnerabilityFlags)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={loadingData}
                        className="brand-button px-4 py-2 rounded-md text-sm font-bold transition disabled:opacity-50"
                      >
                        {loadingData ? "Adding..." : "Add to Queue"}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <div className="mb-3">
                <h3 id="doctor-monitoring" className="text-sm font-semibold brand-text mb-2">Doctor / Counter Status</h3>
                {!verifiedPresence && <p className="text-xs brand-text-muted mb-2">Doctor session status cannot currently be verified. Presence is shown as Unknown until a fresh server update arrives.</p>}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 md:gap-4">
                  {doctorStatuses.map(({ doctorName, label, lastSeenAt }) => {
                    const counter = counters.find((item) => (item.id_num || item.name) === doctorName);
                    const hasPointer = counter?.current_patient_id != null;
                    const assigned = hasPointer
                      ? queueRows.find((row) => String(row.id) === String(counter.current_patient_id))
                      : !counter ? queueRows.find((row) => row.status === "serving" && row.counter_id === doctorName) : null;
                    const occupied = hasPointer || !!assigned;
                    const missingAssigned = hasPointer && !assigned;
                    const currentName = occupied ? counter?.current_patient_name || assigned?.id_num || "—" : "—";
                    const currentQueue = occupied ? counter?.current_patient_queue_number || assigned?.queue_number : null;
                    const badgeStyle = label === "Online" ? "bg-green-200 text-green-800" : label === "Offline" ? "bg-red-200 text-red-800" : "bg-gray-200 text-gray-700";
                    return (
                    <div key={doctorName} data-doctor-status={doctorName} className={`border rounded-lg p-2 md:p-3 shadow-sm transition-all duration-200 ${label === "Online" ? "bg-green-50 border-green-200 hover:shadow-md" : label === "Offline" ? "bg-red-50 border-red-200" : "bg-gray-50 border-gray-200"}`}>
                      <div className="text-center mb-1 md:mb-2">
                        <h4 className="text-[10px] md:text-sm font-bold brand-text truncate" title={doctorLabel(doctorName)}>{doctorLabel(doctorName)}</h4>
                        <span className={`inline-block mt-0.5 md:mt-1 px-1.5 py-0.5 rounded text-[8px] md:text-[10px] font-bold uppercase tracking-wider ${badgeStyle}`}>
                          {label}
                        </span>
                        <div className="mt-1 text-[9px] md:text-[11px] brand-text-muted">Counter: {counter ? (counter.is_online ? "Enabled" : "Disabled") : "Unknown"}</div>
                        {label === "Online" && <div className="text-[9px] md:text-[11px] font-semibold brand-text">{occupied ? "Serving" : "Available"}</div>}
                      {rrDoctor(doctorName) && <div data-rr-waiting={doctorName} className="text-center text-[9px] md:text-[11px] brand-text-muted">Assigned, waiting: <span className="font-semibold brand-text">{Number(rrDoctor(doctorName).waiting_count) || 0}</span>{roundRobin?.next_doctor === doctorName ? " · Next in rotation" : ""}</div>}
                      </div>
                      {occupied && <div className="text-center text-[9px] md:text-[11px] brand-text-muted">
                        {assigned?.status === "waiting" ? "Reserved: " : "Serving: "}<span className="font-semibold brand-text">{currentName}</span>
                        {currentQueue && <div>Current queue: <span className="font-semibold brand-text">{currentQueue}</span></div>}
                        {missingAssigned && <div>Assigned patient ID: <span className="font-semibold brand-text">{counter.current_patient_id}</span> · Status unavailable</div>}
                      </div>}
                      {label === "Offline" && <div className="mt-1 text-center text-[9px] md:text-[11px] brand-text-muted">Last seen: {lastSeenAt ? <time dateTime={lastSeenAt}>{new Date(lastSeenAt).toLocaleString()}</time> : "No activity recorded"}</div>}
                      {label === "Offline" && occupied && <p role="alert" className="mt-2 mb-0 text-[9px] md:text-[11px] text-amber-900">Doctor offline with an assigned patient. Assignment preserved; review for authorized recovery.</p>}
                      {missingAssigned && <p role="alert" className="mt-2 mb-0 text-[9px] md:text-[11px] text-amber-900">Assigned record is outside the current queue view. Review records for authorized recovery.</p>}
                    </div>
                  ); })}
                </div>
              </div>

              {roundRobin && !roundRobin.available && (
                <div role="alert" className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Automatic doctor assignment is unavailable: {roundRobin.error || "dispatch status could not be read"}. Registration is paused until it is restored; no patient is assigned to an unavailable doctor.
                </div>
              )}
              {roundRobin?.available && roundRobin.all_unavailable && (
                <div role="alert" data-rr-all-unavailable className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                  No Available Doctors: all doctors are signed out or unavailable, so new registrations are refused until a doctor is online and available. Waiting patients are held as Pending Reassignment and assigned automatically when a doctor becomes available.
                </div>
              )}
              {rrInterventions.size > 0 && (
                <div role="alert" data-rr-intervention className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                  {Array.from(rrInterventions.values()).map((item) => {
                    const row = queueRows.find((patient) => String(patient.id) === String(item.patient_id));
                    return <div key={item.patient_id}>{doctorLabel(item.doctor)} signed out during an active consultation ({row?.queue_number || `patient ${item.patient_id}`}). It was not moved. Contact the doctor, or transfer it to an available doctor from the table below.</div>;
                  })}
                </div>
              )}

              {inconsistentServing.length > 0 && (
                <div role="alert" className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Some serving patients have a missing or inconsistent doctor assignment. Review these existing entries before calling more patients for that doctor.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mb-3" data-queue-filters>
                <label className="text-xs font-semibold brand-text-muted">
                  Doctor
                  <select
                    className="mt-1 w-full px-3 py-2 border brand-input rounded-lg text-sm bg-white"
                    value={queueDoctorFilter}
                    onChange={(e) => setQueueDoctorFilter(e.target.value)}
                  >
                    <option value="all">All Doctors</option>
                    {DOCTOR_NAMES.map((name) => <option key={name} value={name}>{doctorLabel(name)}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold brand-text-muted">
                  Status
                  <select
                    className="mt-1 w-full px-3 py-2 border brand-input rounded-lg text-sm bg-white"
                    value={queueStatusFilter}
                    onChange={(e) => setQueueStatusFilter(e.target.value)}
                  >
                    {QUEUE_STATUS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                </label>
                <label className="text-xs font-semibold brand-text-muted">
                  Search
                  <input
                    type="text"
                    className="mt-1 w-full px-3 py-2 border brand-input rounded-lg text-sm"
                    placeholder={QUEUE_SEARCH_PLACEHOLDER}
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setQueueDoctorFilter("all");
                    setQueueStatusFilter(QUEUE_DEFAULT_VIEW);
                    setQueueSearch("");
                  }}
                  disabled={!queueFiltersActive}
                  className="px-3 py-2 border brand-border rounded-lg text-sm font-semibold brand-text brand-hover-subtle disabled:opacity-50"
                >
                  <i className="fas fa-undo me-1" />
                  Reset Filters
                </button>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                <span className="text-xs brand-text-muted">({queuePagination.total} {queuePagination.total === 1 ? "patient" : "patients"})</span>
                <div className="flex flex-wrap gap-2 text-xs font-semibold" data-queue-counters>
                  {QUEUE_STATUS_COUNTERS.map(({ status, label, className }) => (
                    <span key={status} data-counter={status} className={`px-2.5 py-1 rounded-full ${className}`}>{label} {queueStatusCounts[status]}</span>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border brand-border max-w-full">
                <table className="w-full min-w-[680px] md:min-w-[820px] table-auto text-left">
                  <thead>
                    <tr className="bg-gray-50 border-b brand-border">
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Queue</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide" suppressHydrationWarning>Patient Info</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Doctor</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Service</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide text-center">
                        Priority
                        {wpsAging && (
                          <span data-wps-aging-on title={WPS_AGING_HEADER_TITLE} className={`ml-1 inline-block px-1.5 py-0.5 rounded-full text-[10px] normal-case tracking-normal ${QUEUE_AGING_BADGE_CLASS}`}>
                            {WPS_AGING_HEADER_LABEL}
                          </span>
                        )}
                      </th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Status</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Time</th>
                      <th className="px-2 py-2 text-xs font-semibold brand-text-muted uppercase tracking-wide">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--brand-border)]">
                    {queuePagination.rows.length ? queuePagination.rows.map((patient) => {
                      const sharedNextRow = sharedDispatch && patient.id === sharedNext?.id;
                      const doctorName = patient.counter_id || (sharedNextRow ? sharedCallDoctor
                        : sharedDispatch ? null : getServiceDoctor(patient.service_type));
                      const state = sharedNextRow
                        ? { head: sharedNext, enabled: Boolean(sharedCallDoctor), occupied: false }
                        : doctorQueues[sharedDispatch ? patient.counter_id : getServiceDoctor(patient.service_type)];
                      const doctorPending = Boolean(doctorName) && Array.from(pendingActions.values()).includes(doctorName);
                      const actionPending = pendingActions.has(patient.id) || doctorPending;
                      const isNextWaiting = !roundRobin && patient.status === "waiting" && patient.id === state?.head?.id && !patient.isOptimistic &&
                        (sharedDispatch || !patient.counter_id || patient.counter_id === getServiceDoctor(patient.service_type));
                      const canCall = isNextWaiting && state.enabled && !state.occupied;
                      const validServing = patient.status === "serving" && !inconsistentServing.some((row) => row.id === patient.id);
                      const statusClass = queueStatusClass(patient.status);
                      const displayDoctor = queueDoctorName(patient, sharedDispatch);

                      return (
                        <tr key={patient.id} className={`hover:bg-gray-50/80 ${canCall ? "bg-yellow-50 border-l-2 border-yellow-400" : ""}`}>
                          <td className="px-2 py-2">
                            <span className="queue-number text-sm font-bold">{patient.queue_number}</span>
                            {canCall ? <span className="ml-1 text-[10px] brand-accent-badge px-1.5 py-0.5 rounded-full font-medium">NEXT</span> : null}
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-col">
                              <span className="text-sm font-semibold brand-text">{patient.id_num}</span>
                              {formatQueueDate(patient.created_at) && (
                                <span className="text-[10px] brand-text-muted mt-0.5">Registered {formatQueueDate(patient.created_at)}</span>
                              )}
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                                {patient.sex && (
                                  <span className="text-[10px] brand-text-primary font-bold uppercase tracking-wider">
                                    {patient.sex}
                                  </span>
                                )}
                                {patient.birthdate && (
                                  <span className="text-[10px] brand-text-muted">
                                    <i className="fas fa-birthday-cake mr-1" />
                                    {formatQueueDate(patient.birthdate)}
                                  </span>
                                )}                                {patient.mobile_number && (
                                  <span className="text-[10px] brand-text-muted">
                                    <i className="fas fa-phone-alt mr-1" />
                                    {patient.mobile_number}
                                  </span>
                                )}
                                {patient.philhealth_id && (
                                  <span className="text-[10px] text-blue-600 font-medium">
                                    <i className="fas fa-id-card mr-1" />
                                    {patient.philhealth_id}
                                  </span>
                                )}
                              </div>
                              {patient.residency && (
                                <span className="text-[10px] brand-text-muted mt-0.5 max-w-[200px] truncate" title={patient.residency}>
                                  <i className="fas fa-map-marker-alt mr-1" />
                                  {patient.residency}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-1.5 font-semibold brand-text text-xs whitespace-nowrap">
                              <i className="fas fa-user-md text-blue-600" />
                              {queueDoctorLabel(displayDoctor, patient.status, doctorNames)}
                            </div>
                            {displayDoctor != null && !isDoctorOnline(counters, settings, displayDoctor) ? (
                              <span className="text-[10px] font-bold uppercase tracking-wider brand-text-muted">Offline</span>
                            ) : null}
                          </td>
                          <td className="px-2 py-2">
                            <span className={`px-1.5 py-0.5 text-[10px] ${QUEUE_SERVICE_BADGE_CLASS}`} title={patient.service_type}>{serviceName(patient.service_type)}</span>
                          </td>
                          <td className="px-2 py-2 text-center">
                            {queuePriorityClass(patient.priority_score) ? (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${queuePriorityClass(patient.priority_score)}`}>
                                <i className="fas fa-star" /> {patient.priority_score}
                              </span>
                            ) : (
                              <span className="brand-text-muted text-[10px]">—</span>
                            )}
                            {queueAgingBonus(patient) > 0 && (
                              <span data-aging-bonus={queueAgingBonus(patient)} title={queueAgingTitle(patient)} className={`ml-1 inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${QUEUE_AGING_BADGE_CLASS}`}>
                                <i className="fas fa-hourglass-half" /> +{queueAgingBonus(patient)}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${statusClass}`}>{patient.status}</span>
                            {patient.status === "waiting" && !patient.isOptimistic ? (
                              <div className="mt-1">
                                <span title={confirmationDetail(patient)} className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${isAwaitingConfirmation(patient) ? CONFIRMATION_PENDING_CLASS : CONFIRMATION_CONFIRMED_CLASS}`}>
                                  {isAwaitingConfirmation(patient) ? CONFIRMATION_PENDING_LABEL : "Confirmed"}
                                </span>
                              </div>
                            ) : null}
                            {patient.status === "serving" && !validServing && <div className="mt-1 text-[10px] text-amber-800">Doctor assignment missing or inconsistent</div>}
                            {patient.status === "serving" && validServing && patient.awaiting_accept && <div className="mt-1 text-[10px] brand-text-muted">Awaiting doctor acceptance</div>}
                            {patient.status === "serving" && validServing && !patient.awaiting_accept && <div className="mt-1 text-[10px] brand-text-muted">{patient.consultation_started_at ? "Consultation in progress" : "Ready for consultation"}</div>}
                            {roundRobin && patient.status === "waiting" && <div className="mt-1 text-[10px] brand-text-muted">{patient.counter_id ? `Assigned to ${doctorLabel(patient.counter_id)}, waiting for the doctor to call` : "Waiting for an available doctor"}</div>}
                            {roundRobin && patient.status === "waiting" && !patient.counter_id && rrPending.has(String(patient.id)) && <div className="mt-1"><span data-rr-pending-reassignment title={`Released from ${doctorLabel(rrPending.get(String(patient.id)).previous_doctor)}`} className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-900">Pending reassignment</span></div>}
                            {roundRobin && patient.status === "serving" && patient.counter_id && <div className="mt-1 text-[10px] brand-text-muted">Doctor: {doctorLabel(patient.counter_id)}</div>}
                            {roundRobin && rrReassigned.has(String(patient.id)) && <div className="mt-1"><span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-900">Reassigned</span></div>}
                            {rrInterventions.has(String(patient.id)) && <div role="alert" className="mt-1 text-[10px] font-semibold text-red-800">Doctor signed out. Needs staff review</div>}
                          </td>
                          <td className="px-2 py-2 text-xs brand-text-muted whitespace-nowrap">{formatQueueTime(patient.created_at)}</td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap gap-1 items-center">
                              {isNextWaiting ? (
                                <button type="button" onClick={() => queueAction("/queue/call", patient.id)} disabled={actionPending || !canCall} aria-busy={pendingActions.has(patient.id)} title={!doctorName ? "No doctor is available" : !state.enabled ? `${doctorLabel(doctorName)} counter is disabled` : state.occupied ? `${doctorLabel(doctorName)} is already assigned to a serving patient` : sharedDispatch ? `Call to ${doctorLabel(doctorName)}` : undefined} className="brand-button px-2 py-1 rounded text-xs whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed">
                                  <i className="fas fa-bullhorn mr-0.5" />
                                  {pendingActions.has(patient.id) ? "Calling..." : sharedDispatch && doctorName ? `Call to ${doctorLabel(doctorName)}` : "Call"}
                                </button>
                              ) : null}
                              {rrInterventions.has(String(patient.id)) && rrTransferTargets.map((doctor) => (
                                <button key={doctor} type="button" onClick={() => queueAction("/queue/transfer", patient.id, { doctor })} disabled={actionPending} className="brand-button px-2 py-1 rounded text-xs whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed">
                                  <i className="fas fa-exchange-alt mr-0.5" />
                                  Transfer to {doctorLabel(doctor)}
                                </button>
                              ))}
                              {!TERMINAL_QUEUE_STATUSES.includes(patient.status) ? (
                                <button type="button" onClick={() => queueAction("/queue/cancel", patient.id)} disabled={actionPending} className="bg-red-600 text-white px-2 py-1 rounded text-xs hover:bg-red-700 whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed">
                                  <i className="fas fa-times mr-0.5" />
                                  Cancel
                                </button>
                              ) : null}

                              {/* A cancellation is permanent: no Undo. */}
                              {patient.id === lastActionId && patient.status !== "cancelled" && !(patient.status === "completed" && patient.consultation_started_at) && (
                                <div className="flex items-center gap-2 action-menu-container">
                                  <button
                                    type="button"
                                    disabled={actionPending}
                                    onClick={() => setOpenMenuId(openMenuId === patient.id ? null : patient.id)}
                                    className="p-1 hover:bg-gray-100 rounded-full transition-colors flex items-center justify-center"
                                    title="More actions"
                                  >
                                    <i className="fas fa-ellipsis-h brand-text-muted px-1" />
                                  </button>
                                  {openMenuId === patient.id && (
                                    <button
                                      type="button"
                                      disabled={actionPending}
                                      onClick={() => {
                                        queueAction("/queue/undo", patient.id);
                                        setOpenMenuId(null);
                                      }}
                                      className="px-3 py-1 text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-md flex items-center transition-all duration-200 shadow-sm"
                                    >
                                      <i className="fas fa-undo mr-1.5" />
                                      Undo
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }) : (
                      <tr>
                        <td colSpan="8" className="px-2 py-6 text-center brand-text-muted text-sm">
                          <i className="fas fa-inbox text-2xl mb-1 block opacity-60" />
                          {queueFiltersActive ? "No patients match this view" : "No patients in queue"}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <QueuePagination pagination={queuePagination} onPageChange={goToQueuePage} label="Queue Management pages" className="pt-3" />
            </div>
          </div>
        </div>
      </div>
    </SiteFrame>
  );
}
