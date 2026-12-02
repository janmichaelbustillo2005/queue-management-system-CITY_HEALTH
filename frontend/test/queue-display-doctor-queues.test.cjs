// The permanent Now Serving board preserves each doctor's Next/count in API priority order.
// Synthetic snapshots only: no browser, network, voice service or backend access.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { isServicesModule, loadServices } = require("./services-module.cjs");

const pagePath = path.join(__dirname, "../pages/queue-display.js");
const source = fs.readFileSync(pagePath, "utf8").replace(/\r\n/g, "\n");

const COUNTERS = [
  { id: 1, id_num: "Doctor 1", name: "Doctor 1", service_types: ["consultation", "checkup"], is_online: true },
  { id: 2, id_num: "Doctor 2", name: "Doctor 2", service_types: ["prenatal", "maternity"], is_online: true },
  { id: 3, id_num: "Doctor 3", name: "Doctor 3", service_types: ["family_planning"], is_online: true }
];
const waiting = (id, queueNumber, counterId, overrides = {}) => ({
  id, queue_number: queueNumber, service_type: "consultation", status: "waiting", counter_id: counterId, completed_at: null, ...overrides
});
const roundRobin = (extra = {}) => ({
  dispatch_mode: "shared", dispatch_strategy: "round_robin", counters: COUNTERS, all_serving: [], waiting_queue: [], ...extra
});

// The page compiled once; each render gets the given /display snapshot as its display state.
let compiledPage;
async function compilePage() {
  if (compiledPage) return compiledPage;
  const swc = require("next/dist/build/swc");
  await swc.loadBindings();
  compiledPage = (await swc.transform(source, {
    filename: "queue-display-page.js",
    jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" }
  })).code;
  return compiledPage;
}

async function renderPage(display) {
  const code = await compilePage();
  const react = {
    useRef: (initial) => ({ current: initial }),
    useState(initial) {
      const isDisplayState = initial && typeof initial === "object" && Object.prototype.hasOwnProperty.call(initial, "waiting_queue");
      return [isDisplayState ? display : initial, () => {}];
    },
    useEffect() {}
  };
  const jsx = (type, props) => ({ type, props: props || {} });
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module, exports: module.exports, process: { env: {} },
    setInterval() {}, clearInterval() {}, setTimeout() {}, clearTimeout() {},
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "../lib/api") return { request() { throw new Error("Render must not request backend data"); } };
      if (name === "../components/SettingsModal") return { defaultQueueSettings: {} };
      if (name === "../lib/queueSettings") return { mergeQueueSettings: (raw) => raw, persistLocalQueueSettings() {} };
      if (name === "../lib/announcementRecovery") return {
        readAnnouncementRecovery: (_storage, now) => now, writeAnnouncementRecovery() {}, clearAnnouncementRecovery() {}
      };
      if (name === "../components/SystemLogo") return { default: function SystemLogo() {} };
      if (isServicesModule(name)) return loadServices();
      throw new Error(`Unexpected display dependency: ${name}`);
    }
  });
  const page = module.exports.default();
  assert.equal(nodes(page, node => node.type === "table").length, 0);
  assert.equal(nodes(page, node => typeof node.type === "function" && node.type.name === "WaitingQueueView").length, 0);
  return { page };
}

function nodes(tree, predicate, found = []) {
  if (Array.isArray(tree)) tree.forEach((node) => nodes(node, predicate, found));
  else if (tree && typeof tree === "object") {
    if (predicate(tree)) found.push(tree);
    nodes(tree.props?.children, predicate, found);
  }
  return found;
}
const text = (tree) => {
  if (tree == null || typeof tree === "boolean") return "";
  if (Array.isArray(tree)) return tree.map(text).join("");
  if (typeof tree === "object") return text(tree.props?.children);
  return String(tree);
};
const hasClass = (node, name) => typeof node.props?.className === "string" && node.props.className.split(/\s+/).includes(name);

test("public priority appears only on its current doctor's serving panel and clears with each snapshot", async () => {
  const serving = (doctor, priority) => ({ id: doctor, queue_number: `GP-00${doctor}`, counter_id: doctor,
    status: "serving", service_type: "consultation", is_priority: priority });
  const scenarios = [
    { rows: [serving(1, true), serving(2, false)], expected: [1, 0, 0] },
    { rows: [serving(1, false), serving(2, true)], expected: [0, 1, 0] },
    { rows: [serving(3, true)], expected: [0, 0, 1] },
    { rows: [], expected: [0, 0, 0] },
    { rows: [serving(1, undefined)], expected: [0, 0, 0] }
  ];
  for (const { rows, expected } of scenarios) {
    const { page } = await renderPage(roundRobin({ all_serving: rows }));
    const cards = nodes(page, node => hasClass(node, "queue-serving-card"));
    assert.deepEqual(cards.map(card => nodes(card, node => hasClass(node, "queue-serving-priority")).length), expected);
    cards.forEach(card => nodes(card, node => hasClass(node, "queue-serving-priority")).forEach(badge => assert.equal(text(badge), "PRIORITY")));
    rows.forEach(row => assert.ok(text(page).includes(row.queue_number), "ticket number remains visible"));
  }
});

// { "Doctor 1": { next, waiting } } from the three serving-card footers.
function servingFooters(page) {
  const cards = nodes(page, (node) => hasClass(node, "queue-serving-card"));
  return Object.fromEntries(cards.map((card) => {
    const title = text(nodes(card, (node) => node.type === "h3")[0]);
    const footer = nodes(card, (node) => hasClass(node, "queue-serving-card-footer"))[0];
    const values = nodes(footer, (node) => node.type === "span").map(text);
    return [title, { next: values[1], waiting: Number(values[3]) }];
  }));
}

test("all three panels permanently show Now Serving, Next and a numerical Waiting count without a list", async () => {
  // GET /display order is the backend's WPS/WPS-A order across all doctors.
  const display = roundRobin({ waiting_queue: [
    waiting(106, "GP-106", "Doctor 1"), waiting(107, "FP-107", "Doctor 2", { service_type: "family_planning" }),
    waiting(108, "GP-108", "Doctor 3"), waiting(109, "GP-109", "Doctor 1"), waiting(110, "GP-110", "Doctor 2")
  ] });
  const { page } = await renderPage(display);
  const cards = nodes(page, node => hasClass(node, "queue-serving-card"));
  assert.equal(cards.length, 3);
  cards.forEach(card => {
    assert.equal(text(nodes(card, node => hasClass(node, "queue-serving-label"))[0]), "NOW SERVING");
    assert.equal(nodes(card, node => hasClass(node, "queue-now-number")).length, 1, "retain the existing ticket wrapper");
    assert.equal(nodes(card, node => hasClass(node, "queue-serving-card-footer")).length, 1);
    assert.equal(nodes(card, node => node.props?.hidden || node.props?.["aria-hidden"] === true).length, 0);
  });
  assert.doesNotMatch(text(page), /GP-109|GP-110|WAITING QUEUE|No Waiting Queue/);
});

test("round robin: each serving panel's NEXT and WAITING are its own doctor's, never the shared head", async () => {
  const display = roundRobin({ waiting_queue: [
    waiting(106, "GP-106", "Doctor 1"), waiting(107, "FP-107", "Doctor 2"), waiting(108, "GP-108", "Doctor 3"),
    waiting(109, "GP-109", "Doctor 1"), waiting(110, "GP-110", "Doctor 2")
  ] });
  const { page } = await renderPage(display);
  assert.deepEqual(servingFooters(page), {
    "Doctor 1": { next: "GP-106", waiting: 2 },
    "Doctor 2": { next: "FP-107", waiting: 2 },
    "Doctor 3": { next: "GP-108", waiting: 1 }
  });
});

test("round robin: a doctor with no waiting visits retains TBA and 0 without a list empty state", async () => {
  const { page } = await renderPage(roundRobin({ waiting_queue: [waiting(1, "GP-001", "Doctor 2")] }));
  assert.doesNotMatch(text(page), /No Waiting Queue/);
  assert.deepEqual(servingFooters(page)["Doctor 1"], { next: "TBA", waiting: 0 });
  assert.deepEqual(servingFooters(page)["Doctor 2"], { next: "GP-001", waiting: 1 });
});

test("round robin: a visit appears once; serving, finished, duplicate and unknown-doctor rows stay out", async () => {
  const display = roundRobin({
    all_serving: [{ id: 5, queue_number: "GP-005", counter_id: 1, counter_name: "Doctor 1", status: "serving", service_type: "consultation" }],
    waiting_queue: [
      waiting(1, "GP-001", "Doctor 1"),
      waiting(1, "GP-001", "Doctor 2"),                         // the same visit again: counted once
      waiting(5, "GP-005", "Doctor 1"),                         // being served: not waiting
      waiting(6, "GP-006", "Doctor 2", { status: "completed" }),
      waiting(7, "GP-007", "Doctor 2", { completed_at: "2026-11-14T02:00:00Z" }),
      waiting(8, "GP-008", "Doctor 9"),                         // a doctor this board does not show
      waiting(9, "GP-009", " Doctor 3 ")                        // stored with stray spaces
    ]
  });
  const { page } = await renderPage(display);
  assert.deepEqual(servingFooters(page), {
    "Doctor 1": { next: "GP-001", waiting: 1 }, "Doctor 2": { next: "TBA", waiting: 0 }, "Doctor 3": { next: "GP-009", waiting: 1 }
  });
});

test("round robin: counter id, id_num or name all identify the assigned doctor (as the doctor dashboard does)", async () => {
  const display = roundRobin({ waiting_queue: [waiting(1, "GP-001", "2"), waiting(2, "GP-002", 3), waiting(3, "GP-003", "Doctor 1")] });
  const { page } = await renderPage(display);
  assert.deepEqual(Object.fromEntries(Object.entries(servingFooters(page)).map(([doctor, footer]) => [doctor, footer.next])),
    { "Doctor 1": "GP-003", "Doctor 2": "GP-001", "Doctor 3": "GP-002" });
});

test("round robin: unassigned visits stay out of every doctor's Next and waiting count", async () => {
  const display = roundRobin({ waiting_queue: [
    waiting(1, "GP-001", null), waiting(2, "GP-002", "Doctor 1"), waiting(3, "GP-003", ""), waiting(4, "GP-004", "  ")
  ] });
  const { page } = await renderPage(display);
  assert.deepEqual(servingFooters(page)["Doctor 1"], { next: "GP-002", waiting: 1 });
  assert.deepEqual(servingFooters(page)["Doctor 2"], { next: "TBA", waiting: 0 });
  assert.doesNotMatch(text(page), /GP-001|GP-003|GP-004/);
});

test("round robin: a reassignment moves the visit between doctor queues on the next poll, without duplication", async () => {
  const before = roundRobin({ waiting_queue: [waiting(1, "GP-001", "Doctor 1"), waiting(2, "GP-002", "Doctor 1")] });
  const after = roundRobin({ waiting_queue: [waiting(1, "GP-001", "Doctor 3"), waiting(2, "GP-002", "Doctor 1")] });
  assert.deepEqual(servingFooters((await renderPage(before)).page), {
    "Doctor 1": { next: "GP-001", waiting: 2 }, "Doctor 2": { next: "TBA", waiting: 0 }, "Doctor 3": { next: "TBA", waiting: 0 }
  });
  const moved = await renderPage(after);
  assert.deepEqual(servingFooters(moved.page), {
    "Doctor 1": { next: "GP-002", waiting: 1 }, "Doctor 2": { next: "TBA", waiting: 0 }, "Doctor 3": { next: "GP-001", waiting: 1 }
  });
});

test("round robin: a Call moves the visit to Now Serving and recalculates only that doctor's NEXT", async () => {
  const queue = [waiting(1, "GP-001", "Doctor 1"), waiting(2, "GP-002", "Doctor 2"), waiting(3, "GP-003", "Doctor 1")];
  const after = roundRobin({
    all_serving: [{ id: 1, queue_number: "GP-001", counter_id: 1, counter_name: "Doctor 1", status: "serving", service_type: "consultation" }],
    waiting_queue: queue.slice(1)
  });
  const { page } = await renderPage(after);
  const doctor1 = nodes(page, (node) => hasClass(node, "queue-serving-card"))[0];
  assert.equal(text(nodes(doctor1, (node) => hasClass(node, "queue-serving-number"))[0]), "GP-001");
  assert.deepEqual(servingFooters(page), {
    "Doctor 1": { next: "GP-003", waiting: 1 }, "Doctor 2": { next: "GP-002", waiting: 1 }, "Doctor 3": { next: "TBA", waiting: 0 }
  });
});

test("D1 shared (without round robin) retains its existing Next and counts without rendering a shared list", async () => {
  const display = { dispatch_mode: "shared", counters: COUNTERS, all_serving: [],
    waiting_queue: [waiting(1, "GP-001", null), waiting(2, "GP-002", null)] };
  const { page } = await renderPage(display);
  for (const footer of Object.values(servingFooters(page))) assert.deepEqual(footer, { next: "GP-001", waiting: 2 });
});

test("service dispatch retains its service-routed Next and panel counts", async () => {
  const display = { dispatch_mode: "service", counters: COUNTERS, all_serving: [], waiting_queue: [
    waiting(1, "GP-001", null), waiting(2, "OB-002", null, { service_type: "prenatal" }), waiting(3, "FP-003", null, { service_type: "family_planning" })
  ] };
  const { page } = await renderPage(display);
  assert.deepEqual(servingFooters(page), {
    "Doctor 1": { next: "GP-001", waiting: 1 }, "Doctor 2": { next: "OB-002", waiting: 1 }, "Doctor 3": { next: "FP-003", waiting: 1 }
  });
});

test("the retained assignment grouping reads only public display fields", () => {
  // counter.id_num is the doctor label ("Doctor 1"); a visit row's id_num may hold a patient's name.
  const section = source.slice(source.indexOf("function groupAssignedWaitingQueues("), source.indexOf("let runtimeQueueSettings"));
  assert.doesNotMatch(section, /\brow\.(?:id_num|patient_name|full_name|mobile_number|birthdate)\b/);
});

test("doctor labels, rooms, serving tickets, status and existing ticket typography remain intact", async () => {
  const { page } = await renderPage(roundRobin({
    doctor_display_names: { "Doctor 2": "Dr. Maria Santos" },
    all_serving: COUNTERS.slice(0, 2).map((counter, index) => ({
      id: index + 1, queue_number: `GP-00${index + 1}`, counter_id: counter.id,
      counter_name: counter.id_num, status: "serving", service_type: "consultation"
    }))
  }));
  const cards = nodes(page, node => hasClass(node, "queue-serving-card"));
  assert.deepEqual(cards.map(card => text(nodes(card, node => node.type === "h3")[0])),
    ["Doctor 1", "Dr. Maria Santos", "Doctor 3"]);
  assert.deepEqual(cards.map(card => text(nodes(card, node => hasClass(node, "queue-serving-number"))[0])),
    ["GP-001", "GP-002", "—"]);
  assert.deepEqual(cards.map(card => text(nodes(card, node => hasClass(node, "queue-serving-status"))[0])),
    ["Serving", "Serving", "Available"]);
  cards.forEach((card, index) => {
    assert.match(text(nodes(card, node => hasClass(node, "queue-serving-card-header"))[0]), new RegExp(`Room ${index + 1}`));
    const box = nodes(card, node => hasClass(node, "queue-serving-number"))[0];
    assert.equal(box.props.className, "queue-serving-number relative w-full bg-[var(--display-card-header)] rounded-2xl py-8 mb-6 border border-[var(--display-border)] flex items-center justify-center min-h-[140px] shadow-inner");
    const wrapper = nodes(box, node => hasClass(node, "queue-now-number"))[0];
    assert.equal(wrapper.props.children.props.className, index < 2
      ? "text-5xl md:text-7xl font-black queue-number text-[var(--brand-gold-bright)] tracking-tighter"
      : "text-5xl md:text-7xl font-black text-white/5 tracking-widest");
  });
  assert.equal(nodes(page, node => node.type === "footer").length, 1);
  assert.match(text(cards[2]), /No patient being served/);
});

test("a long waiting queue retains its complete count and priority head without exposing its tail", async () => {
  const display = roundRobin({ waiting_queue: Array.from({ length: 101 }, (_, i) => waiting(i + 1, `GP-${100 + i}`, "Doctor 2")) });
  const before = JSON.stringify(display);
  const { page } = await renderPage(display);
  assert.deepEqual(servingFooters(page)["Doctor 2"], { next: "GP-100", waiting: 101 });
  assert.doesNotMatch(text(page), /GP-101|GP-200/);
  assert.equal(JSON.stringify(display), before, "displaying the queue must not mutate patient records");
});

// Run the actual page effects with synthetic queue/voice responses and a fake clock.
async function mountPage(initialDisplay) {
  const code = await compilePage();
  let now = Date.parse("2026-12-01T00:00:00Z"), cursor = 0, mounted = false, timerId = 0, snapshot = initialDisplay;
  const hooks = [], effects = [], cleanups = [], timers = new Map(), speech = [], requests = [], errors = [];
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const schedule = (callback, ms, recurring) => {
    const id = ++timerId;
    timers.set(id, { callback, ms, recurring, at: now + ms });
    return id;
  };
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [hooks[index], value => { hooks[index] = typeof value === "function" ? value(hooks[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = { current: initial };
      return hooks[index];
    },
    useEffect(effect) { if (!mounted) effects.push(effect); }
  };
  const jsx = (type, props) => ({ type, props: props || {} });
  const module = { exports: {} };
  const settings = { voiceAnnouncements: true, soundNotifications: true, announceDoctorRoom: true, announceGapSeconds: 0 };
  vm.runInNewContext(code, {
    module, exports: module.exports, Date: ClockDate, AbortController,
    process: { env: { NEXT_PUBLIC_TTS_DEBUG: "0" } },
    console: { info() {}, error(...args) { errors.push(args); } },
    setInterval: (callback, ms) => schedule(callback, ms, true), clearInterval: id => timers.delete(id),
    setTimeout: (callback, ms) => schedule(callback, ms, false), clearTimeout: id => timers.delete(id),
    async fetch(url, options = {}) {
      assert.match(url, /^http:\/\/127\.0\.0\.1:8765\/(?:health|speak)/);
      if (url.endsWith("/speak")) speech.push(JSON.parse(options.body));
      return { ok: true, json: async () => ({ engine: "pyttsx3", ready: true, success: true }) };
    },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (name === "../lib/api") return { async request(route) { assert.equal(route, "/display"); requests.push(route); return snapshot; } };
      if (name === "../components/SettingsModal") return { defaultQueueSettings: settings };
      if (name === "../lib/queueSettings") return { mergeQueueSettings: raw => ({ ...settings, ...raw }), persistLocalQueueSettings() {} };
      if (name === "../lib/announcementRecovery") return { readAnnouncementRecovery: (_storage, time) => time, writeAnnouncementRecovery() {}, clearAnnouncementRecovery() {} };
      if (name === "../components/SystemLogo") return { default: function SystemLogo() {} };
      if (isServicesModule(name)) return loadServices();
      throw new Error(`Unexpected dependency: ${name}`);
    }
  });
  const render = () => { cursor = 0; return module.exports.default(); };
  const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
  render(); mounted = true;
  effects.forEach(effect => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); });
  await settle();
  return {
    render, speech, requests, errors,
    get now() { return now; },
    get intervals() { return [...timers.values()].filter(timer => timer.recurring).map(timer => timer.ms).sort((a, b) => a - b); },
    setDisplay(data) { snapshot = data; },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, timer] = due;
        now = timer.at;
        if (timer.recurring) timer.at += timer.ms;
        else timers.delete(id);
        timer.callback(); await settle();
      }
      now = end;
    },
    unmount() { cleanups.forEach(cleanup => cleanup()); assert.equal(timers.size, 0); }
  };
}

test("Now Serving stays visible beyond former flip cycles while polling, speech and clock continue", async t => {
  const initial = roundRobin({ waiting_queue: [waiting(1, "GP-001", "Doctor 1"), waiting(2, "GP-002", "Doctor 2"), waiting(3, "GP-003", "Doctor 2")], voice_announcements: [] });
  const h = await mountPage(initial);
  t.after(() => h.unmount());
  assert.deepEqual(h.intervals, [1000, 1500, 5000], "retain the clock, queue polling and voice health timers only");
  const fixedPage = () => {
    const page = h.render();
    assert.equal(nodes(page, node => node.type === "table").length, 0);
    assert.equal(nodes(page, node => node.props?.hidden || node.props?.["aria-hidden"] === true).length, 0);
    assert.deepEqual(nodes(page, node => hasClass(node, "queue-serving-label")).map(text), ["NOW SERVING", "NOW SERVING", "NOW SERVING"]);
    assert.doesNotMatch(nodes(page, node => node.type === "button").map(text).join(" "), /flip|waiting/i);
    return page;
  };
  const beforeClock = text(nodes(fixedPage(), node => node.type === "header")[0]);
  for (let i = 0; i < 3; i++) { await h.advance(10200); fixedPage(); }
  assert.equal(h.requests.length, 21);
  assert.notEqual(text(nodes(fixedPage(), node => node.type === "header")[0]), beforeClock, "the digital clock keeps ticking");
  const accepted = {
    id: 2, queue_number: "GP-002", status: "serving", service_type: "consultation", counter_id: 2, counter_name: "Doctor 2",
    called_at: new Date(h.now + 1).toISOString(), accepted_at: new Date(h.now + 1).toISOString(), announcement_key: "permanent-serving-accept"
  };
  h.setDisplay(roundRobin({ all_serving: [accepted], waiting_queue: [initial.waiting_queue[0], initial.waiting_queue[2]], voice_announcements: [accepted] }));
  await h.advance(1500);
  const page = fixedPage();
  assert.deepEqual(servingFooters(page), {
    "Doctor 1": { next: "GP-001", waiting: 1 }, "Doctor 2": { next: "GP-003", waiting: 1 }, "Doctor 3": { next: "TBA", waiting: 0 }
  });
  const doctor2 = nodes(page, node => hasClass(node, "queue-serving-card"))[1];
  assert.equal(text(nodes(doctor2, node => hasClass(node, "queue-serving-number"))[0]), "GP-002");
  assert.equal(text(nodes(doctor2, node => hasClass(node, "queue-serving-status"))[0]), "Serving");
  assert.equal(h.speech.length, 1);
  assert.equal(h.speech[0].key, "permanent-serving-accept");
  assert.equal(h.speech[0].play_chime, true);
  assert.match(h.speech[0].text, /G P 0 0 2.*Doctor 2, Room 2/);
  await h.advance(10500); fixedPage();
  assert.equal(h.speech.length, 1, "polls must not repeat the announcement");
  assert.deepEqual(h.errors, []);
});
