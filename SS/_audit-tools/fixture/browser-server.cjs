// Disposable localhost fixture. Real frontend and public serializer; fake patient storage only.
const path = require("node:path");
const http = require("node:http");
const root = "C:\\xampp\\htdocs\\queue-management-system-CITY_HEALTH";
process.env.NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:3318/__api";
process.env.NEXT_PUBLIC_PYTTSX3_TTS_URL = "http://127.0.0.1:3318/__voice";
process.env.NEXT_PUBLIC_TTS_DEBUG = "0";
const next = require(path.join(root, "frontend/node_modules/next"));
const { createHarness } = require(path.join(root, "backend/test/helpers/queueHarness"));
const { effectivePriority } = require(path.join(root, "backend/src/lib/wpsPriority"));
const h = createHarness({ clock: { now: Date.now() } });
const config = require(path.join(root, "frontend/next.config.js"));
const app = next({ dev: true, webpack: true, dir: path.join(__dirname, "frontend"), conf: { ...config, turbopack: {root}, outputFileTracingRoot: root, distDir: "../next" } });
const handler = app.getRequestHandler();
let mode = "priority";
const now = new Date(h.clock.now).toISOString();
const user = role => role === "superadmin" ? { id_num: "superadmin", role: "superadmin" }
  : role === "doctor" ? { id_num: "admin1", role: "admin", doctor_name: "Doctor 1" }
  : { id_num: "frontdesk", role: "admin", doctor_name: null };
function seed() {
  h.database.patients = [];
  let id = 200;
  for (const [flags, score, doctor, status] of [
    [["senior"], 4, "Doctor 1", "serving"], [[], 1, "Doctor 2", "serving"],
    [["solo_parent"], 1, "Doctor 1", "waiting"], [["senior", "pwd"], 7, "Doctor 1", "waiting"],
    [[], 1, "Doctor 1", "waiting"], [["indigenous"], 2, "Doctor 2", "waiting"],
    [["pregnant"], 3, "Doctor 3", "waiting"], [["pwd"], 3, "Doctor 3", "waiting"]
  ]) {
    id++;
    h.database.patients.push({ id, id_num: `SYNTHETIC Patient ${id}`, queue_number: `GP-${id}`, service_type: "consultation",
      status, counter_id: doctor, priority_score: score, vulnerability_flags: flags,
      created_at: new Date(h.clock.now - 15 * 60000).toISOString(), called_at: status === "serving" ? now : null,
      accepted_at: status === "serving" ? now : null, consultation_started_at: null, completed_at: null,
      confirmed_at: now, confirmed_by: "frontdesk", visit_state_revision: `synthetic-${id}` });
  }
  for (const c of h.database.counters) c.current_patient_id = h.database.patients.find(p => p.status === "serving" && p.counter_id === c.id_num)?.id || null;
}
function setMode(nextMode) {
  mode = nextMode;
  const p = h.database.patients[0];
  p.status = ["completed", "cancelled"].includes(mode) ? mode : "serving";
  p.vulnerability_flags = mode === "regular" ? [] : ["senior"];
  p.priority_score = mode === "regular" ? 1 : 4;
  p.completed_at = p.status === "serving" ? null : now;
  h.database.counters[0].current_patient_id = p.status === "serving" ? p.id : null;
}
const json = (res, value, status = 200) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(value)); };
(async () => {
  await h.initialize(); seed(); await app.prepare();
  http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1:3318");
      if (url.pathname === "/__test/mode") { setMode(url.searchParams.get("value")); return json(res, { mode }); }
      if (url.pathname === "/__test") {
        res.setHeader("Content-Type", "text/html");
        return res.end(`<html><body><h1>Isolated synthetic priority verification</h1>${[["Front Desk", "frontdesk", "/patient-management"], ["Doctor Queue", "doctor", "/admin1"], ["Superadmin Queue", "superadmin", "/"], ["Public Display", "frontdesk", "/queue-display"]].map(([label, role, target]) => `<p><a href="${target}" onclick='localStorage.setItem("city_health_token","synthetic-${role}");localStorage.setItem("city_health_user",JSON.stringify(${JSON.stringify(user(role))}))'>${label}</a></p>`).join("")}</body></html>`);
      }
      if (url.pathname.startsWith("/__voice")) return json(res, { ready: true, engine: "synthetic", success: true });
      if (url.pathname.startsWith("/__api/")) {
        const route = url.pathname.slice(6);
        const actor = user((req.headers.authorization || "").includes("superadmin") ? "superadmin" : (req.headers.authorization || "").includes("doctor") ? "doctor" : "frontdesk");
        if (route === "/auth/heartbeat") return json(res, { success: true, user: actor });
        if (route === "/queue") {
          const data = await h.service.getQueueOverview();
          data.wps = { aging: true };
          data.patients = data.patients.map(p => ({ ...p, effective_priority: p.status === "waiting" ? effectivePriority(p, h.clock.now, true) : p.priority_score }));
          return json(res, { success: true, ...data });
        }
        if (route === "/settings") return json(res, { success: true, settings: { autoRefresh: true, refreshInterval: 2, showCompleted: true, maxQueues: 100, voiceAnnouncements: true } });
        if (route === "/stats") return json(res, { waiting: 6, serving: 2, completed: 0, total: 8 });
        try {
          const response = await h.request(req.method, route, {}, actor, Object.fromEntries(url.searchParams));
          return json(res, response.body, response.status);
        } catch (error) { return json(res, { success: true, accounts: [], patients: [], requests: [] }); }
      }
      await handler(req, res);
    } catch (error) { console.error(error); json(res, { error: error.message }, 500); }
  }).listen(3318, "127.0.0.1", () => console.log("SYNTHETIC ONLY http://127.0.0.1:3318/__test"));
})();
