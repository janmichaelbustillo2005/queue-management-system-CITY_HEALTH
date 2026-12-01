const path = require("path");
const dotenv = require("dotenv");

// The backend may be started from the repository root or the backend folder.
// Always load this service's configuration instead of the caller's directory.
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

// A7: JWT_SECRET signs every staff token, so there is no built-in fallback. These checks
// reject missing, sample and obviously weak values; they cannot prove randomness, so the
// value must come from a cryptographic generator (see README, "JWT signing secret").
// Error messages never include the value.
const JWT_SECRET_MIN_LENGTH = 43; // 32 random bytes in base64url
const JWT_SECRET_PLACEHOLDERS = ["changeme", "defaultsecret", "replaceme", "yoursecret", "yourjwtsecret", "placeholder"];
const JWT_SECRET_SAMPLES = ["secret", "jwtsecret", "mysecret", "supersecret", "example", "password", "test", "testsecret"];

function readJwtSecret(value) {
  const reject = (reason) => {
    const error = new Error(`Invalid JWT_SECRET in backend/.env: ${reason} Generate a new random secret as described in README.md ("JWT signing secret") and restart the backend. The configured value is not shown.`);
    error.code = "INVALID_JWT_SECRET";
    throw error;
  };
  if (typeof value !== "string" || !value.trim()) reject("it is missing or empty.");
  if (/\s/u.test(value)) reject("it contains whitespace; paste the generated value exactly.");
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (JWT_SECRET_SAMPLES.includes(normalized) || JWT_SECRET_PLACEHOLDERS.some((word) => normalized.includes(word))) {
    reject("it is a sample or placeholder value.");
  }
  if (value.length < JWT_SECRET_MIN_LENGTH) reject(`it must be at least ${JWT_SECRET_MIN_LENGTH} characters of generated random data.`);
  if (new Set(value).size < 10) reject("it is too repetitive to be a generated random value.");
  return value;
}

// How a waiting visit reaches a doctor. "round_robin" (RR1, the default since 2026-11-11) assigns
// each registration to the next online and available doctor in turn, Doctor 1 -> 2 -> 3 (per
// Manila operating day), whatever its service, and refuses it when there is none. The waiting
// patients of a doctor that goes offline are reassigned automatically to the doctors still
// available, in rotation (held as pending reassignment while none is). It needs backend/scripts/20261109-rr1-round-robin-
// dispatch.sql (then the FC1 script); without them registration and Call fail closed (503).
// "service" is the former fixed service-to-doctor routing (12 of the 13 offered services fell
// through to Doctor 1) and is kept only as an explicit rollback value. "shared" (D1, provisional)
// keeps one Weighted-Priority queue and stores the doctor chosen at Call; it needs
// backend/scripts/20261029-d1-shared-call.sql. Any other value stops the backend.
const DOCTOR_DISPATCH_MODES = ["service", "shared", "round_robin"];

// RR1: how often the backend re-runs the dispatcher, so a doctor whose heartbeat stopped loses
// its pending patients without anyone acting. 5-60 seconds; 15 by default.
function readDispatchSweepSeconds(value) {
  const seconds = Number(String(value ?? "").trim() || 15);
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 60) {
    const error = new Error("Invalid DISPATCH_SWEEP_SECONDS in backend/.env: use a whole number from 5 to 60.");
    error.code = "INVALID_DISPATCH_SWEEP_SECONDS";
    throw error;
  }
  return seconds;
}

function readDoctorDispatchMode(value) {
  const mode = String(value ?? "").trim().toLowerCase() || "round_robin";
  if (!DOCTOR_DISPATCH_MODES.includes(mode)) {
    const error = new Error(`Invalid DOCTOR_DISPATCH_MODE in backend/.env: use ${DOCTOR_DISPATCH_MODES.join(" or ")}.`);
    error.code = "INVALID_DOCTOR_DISPATCH_MODE";
    throw error;
  }
  return mode;
}

// FRONTEND_URL may list several sites, separated by commas. Browsers send an Origin with no
// trailing slash, so one pasted with a slash would otherwise never match.
function readFrontendUrls(value) {
  return String(value || "http://localhost:3000").split(",").map((url) => url.trim().replace(/\/+$/u, "")).filter(Boolean);
}

// Without Supabase the backend falls back to development memory, whose sample accounts have
// published passwords. A hosted backend must stop instead of serving them.
function requireDatabaseConfiguration(isProduction, supabaseUrl, supabaseServiceRoleKey) {
  if (isProduction && (!supabaseUrl || !supabaseServiceRoleKey)) {
    const error = new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when NODE_ENV=production. The configured values are not shown.");
    error.code = "MISSING_DATABASE_CONFIGURATION";
    throw error;
  }
}

const isProduction = process.env.NODE_ENV === "production";
requireDatabaseConfiguration(isProduction, process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const env = {
  port: Number(process.env.PORT || 4000),
  isProduction,
  doctorDispatchMode: readDoctorDispatchMode(process.env.DOCTOR_DISPATCH_MODE),
  dispatchSweepSeconds: readDispatchSweepSeconds(process.env.DISPATCH_SWEEP_SECONDS),
  frontendUrls: readFrontendUrls(process.env.FRONTEND_URL),
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  smsSenderName: process.env.SMS_SENDER_NAME || "Queue Management System",
  smsGatewayAddress: process.env.SMS_GATEWAY_ADDRESS || "",
  gatewayApiToken: (process.env.GATEWAY_API_TOKEN || "").trim(),
  jwtSecret: readJwtSecret(process.env.JWT_SECRET),
  recovery: {
    enabled: ["1", "true", "yes", "on"].includes(String(process.env.RECOVERY_ENABLED || "").trim().toLowerCase()),
    otpHmacKey: process.env.RECOVERY_OTP_HMAC_KEY || "",
    mailEncryptionKey: process.env.RECOVERY_MAIL_ENCRYPTION_KEY || "",
    mailerUrl: (process.env.MAILER_SERVICE_URL || "").trim().replace(/\/+$/u, ""),
    mailerToken: (process.env.MAILER_SERVICE_TOKEN || "").trim()
  },
  // RES2: Google Places address search for the Residency bar (Places API (New)). Server-side only;
  // off when unset, and the form then uses its verified barangay list and manual entry.
  googleMapsApiKey: (process.env.GOOGLE_MAPS_API_KEY || "").trim(),
  // WPS-A (Weighted-Priority Scheduling with 10-minute Aging): on when WPS_AGING is 1/true/yes/on
  // (render.yaml turns it on for the hosted backend), off when unset. In round_robin dispatch the
  // RR1/FC1 Call and dispatcher functions apply it themselves (p_aging); the rollback modes need
  // call_patient_visit_wps_a ("service") or call_patient_visit_shared_wps_a ("shared"), and without
  // that function their Calls are refused rather than ranked two ways.
  wpsAging: ["1", "true", "yes", "on"].includes(String(process.env.WPS_AGING || "").trim().toLowerCase()),
  // I2 Finding 8: when the C1 call_patient_visit function cannot be used, Call refuses (503,
  // nothing changed). Only a database that never had C1 (e.g. a local copy before
  // backend/scripts/20261025-c1-atomic-call.sql) may opt back into the older, non-atomic
  // two-statement Call. Never set this on a Supabase project where C1 is installed.
  allowLegacyTwoStepCall: ["1", "true", "yes", "on"].includes(String(process.env.ALLOW_LEGACY_TWO_STEP_CALL || "").trim().toLowerCase()),
  // The pyttsx3 voice announcer speaks on the computer that runs it. By default
  // the backend starts and supervises it on Windows; set VOICE_SERVICE_AUTOSTART=0
  // when the Queue Display speakers belong to a different computer.
  voiceService: {
    autostart: process.env.VOICE_SERVICE_AUTOSTART
      ? ["1", "true", "yes", "on"].includes(process.env.VOICE_SERVICE_AUTOSTART.trim().toLowerCase())
      : process.platform === "win32",
    host: process.env.PYTTSX3_TTS_HOST || "127.0.0.1",
    port: Number(process.env.PYTTSX3_TTS_PORT || 8765),
    python: process.env.VOICE_SERVICE_PYTHON || ""
  }
};

module.exports = env;
