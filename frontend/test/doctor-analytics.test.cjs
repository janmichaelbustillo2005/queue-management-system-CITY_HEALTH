const { before, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const swc = require("next/dist/build/swc");
const compiled = {};
before(async () => {
  await swc.loadBindings();
  for (const file of ["lib/doctorAnalytics.js", "lib/services.js", "lib/navigation.js", "components/DoctorAnalytics.js", "pages/doctor-analytics.js"]) {
    compiled[file] = (await swc.transform(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), { filename: file,
      jsc: { parser: { syntax: "ecmascript", jsx: true }, transform: { react: { runtime: "automatic" } } }, module: { type: "commonjs" } })).code;
  }
});
const jsx = (type, props) => ({ type, props: props || {} });
const plain = value => JSON.parse(JSON.stringify(value));
const account = { id: "admin1", assignment: "Doctor 1" };
const tick = () => new Promise(resolve => setImmediate(resolve));
function flatten(tree) {
  if (tree == null || typeof tree === "boolean") return "";
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (Array.isArray(tree)) return tree.map(flatten).join(" ");
  return flatten(tree.props?.children);
}
function nodes(tree, predicate, found = []) {
  if (Array.isArray(tree)) tree.forEach(child => nodes(child, predicate, found));
  else if (tree?.props) { if (predicate(tree)) found.push(tree); nodes(tree.props.children, predicate, found); }
  return found;
}
function payload() {
  return { account: { id_num: "admin1", doctor: "Doctor 1" }, period: { from: "2026-11-30", to: "2026-11-30", granularity: "hour", live: true }, observed_at: "2026-11-30T04:00:00Z",
    metrics: { assigned: 2, completed: 1, unserved: 1, completion_rate: 50, avg_consultation_minutes: 20, consultation_samples: 1, avg_wait_minutes: null, wait_samples: 0 },
    charts: { trend: [{ key: "2026-11-30T08", start_at: "2026-11-30T00:00:00Z", assigned: 2, completed: 1, avg_wait_minutes: null, wait_samples: 0, avg_consultation_minutes: 20, consultation_samples: 1 }],
      outcomes: [{ key: "completed", label: "Completed", count: 1 }, { key: "unserved", label: "Unserved", count: 1 }], services: [{ key: "medical_consultation", label: "Medical consultation", count: 1 }],
      priorities: [{ key: "regular", label: "Regular", count: 2 }], arrivals: Array.from({ length: 24 }, (_, hour) => ({ hour, count: hour === 8 ? 2 : 0 })), busiest_hours: [8] },
    notes: ["Synthetic definitions"], quality: { assignment_conflicts_excluded: 0, transferred_durations_excluded: 0, priority_unavailable: 0 } };
}
function records() { return { account: { id_num: "admin1", doctor: "Doctor 1" }, period: { live: true }, rows: [], page: 1, page_count: 1, total: 0, limit: 20 }; }

function harness({ respond, user = { id_num: "admin1", role: "admin", doctor_name: "Doctor 1" } } = {}) {
  const hooks = [], effects = [], timers = [], calls = [], modules = {};
  let cursor = 0, tree;
  const react = {
    useState(initial) { const i = cursor++; if (!(i in hooks)) hooks[i] = { value: typeof initial === "function" ? initial() : initial }; return [hooks[i].value, value => { hooks[i].value = typeof value === "function" ? value(hooks[i].value) : value; }]; },
    useRef(initial) { const i = cursor++; return hooks[i] ||= { current: initial }; },
    useMemo(callback, dependencies) { const i = cursor++; if (!hooks[i] || dependencies.some((value, j) => value !== hooks[i].deps[j])) hooks[i] = { value: callback(), deps: dependencies }; return hooks[i].value; },
    useEffect(callback, dependencies) { const i = cursor++; if (!hooks[i] || dependencies.some((value, j) => value !== hooks[i].deps[j])) { const old = hooks[i]; hooks[i] = { deps: dependencies }; effects.push(() => { old?.cleanup?.(); hooks[i].cleanup = callback(); }); } }
  };
  const fakeSetTimeout = (callback, delay) => { const timer = { callback, delay }; timers.push(timer); return timer; };
  const fakeClearTimeout = timer => { if (timer) timer.cancelled = true; };
  const components = {
    KpiCard: props => jsx("article", { "data-metric": props.label, children: [props.label, props.loading ? "Loading" : props.value, props.detail] }),
    ChartCanvas: props => jsx("canvas", { "aria-label": props.title }), ChartState: props => jsx("p", { children: props.loading ? "Loading chart" : props.message }),
    Legend: props => jsx("ul", { children: props.items.map(item => jsx("li", { children: [item.label, item.value] })) })
  };
  const redirects = [], auth = { user, loading: false }, router = { replace: route => redirects.push(route) };
  const load = file => {
    if (modules[file]) return modules[file]; const module = { exports: {} };
    vm.runInNewContext(compiled[file], { module, exports: module.exports, console, Date, Intl, URL, URLSearchParams, AbortController,
      setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout, require(name) {
        if (name === "react") return react;
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "fragment" };
        if (name.endsWith(".module.css")) return { __esModule: true, default: new Proxy({}, { get: (_, key) => key }) };
        if (name === "next/script") return { __esModule: true, default: () => null };
        if (name === "next/router") return { useRouter: () => router };
        if (name === "../context/AuthContext") return { useAuth: () => auth };
        if (name === "./SiteFrame") return { __esModule: true, default: props => jsx("main", { children: props.children }) };
        if (name === "./AnalyticsDashboard") return components;
        if (name === "../components/DoctorAnalytics") return { __esModule: true, default: () => jsx("div", { children: "Doctor page" }) };
        if (name === "../lib/api") return { request: async (route, options) => { calls.push({ route, options }); return respond ? respond(route, options) : { success: true, data: route.includes("/records?") ? records() : payload() }; } };
        if (name === "./analyticsCharts") return { serviceColor: () => "#167d3f", priorityColor: () => "#0ea5e9" };
        if (name === "../lib/doctorAnalytics") return load("lib/doctorAnalytics.js");
        if (name === "../lib/services") return load("lib/services.js");
        if (name === "../lib/navigation") return load("lib/navigation.js");
        throw Error(`Unexpected ${name} in ${file}`);
      } });
    modules[file] = module.exports; return module.exports;
  };
  function expand(node) {
    if (Array.isArray(node)) return node.map(expand);
    if (!node || typeof node !== "object") return node;
    if (typeof node.type === "function") return expand(node.type(node.props));
    return { ...node, props: { ...node.props, children: expand(node.props.children) } };
  }
  return { load, calls, timers, auth, redirects,
    render(file = "components/DoctorAnalytics.js") { cursor = 0; tree = expand(load(file).default({ account })); effects.splice(0).forEach(effect => effect()); return tree; },
    get tree() { return tree; },
    async settle() { await tick(); return this.render(); },
    fire(delay) { timers.filter(timer => !timer.cancelled && timer.delay === delay).forEach(timer => { timer.cancelled = true; timer.callback(); }); },
    cleanup() { hooks.forEach(hook => hook?.cleanup?.()); }
  };
}

test("chart configs preserve missing averages, sample tooltips, integer counts, service names and 24 hours", () => {
  const h = harness(), lib = h.load("lib/doctorAnalytics.js"), data = payload(), configs = lib.buildCharts(data);
  assert.equal(configs.durations.data.datasets[0].data[0], null); assert.equal(configs.durations.data.datasets[0].spanGaps, false);
  assert.equal(configs.durations.options.plugins.tooltip.callbacks.label({ dataset: { label: "Consultation" }, datasetIndex: 1, dataIndex: 0, raw: 20 }), "Consultation: 20 min (1 valid records)");
  assert.equal(configs.trend.options.scales.y.ticks.precision, 0); assert.equal(configs.arrivals.data.labels.length, 24);
  assert.equal(configs.arrivals.data.labels[0], "12 AM"); assert.equal(configs.arrivals.data.labels[12], "12 PM");
  assert.equal(configs.services.options.indexAxis, "y"); assert.deepEqual(plain(configs.services.data.labels[0]), ["Medical consultation"]);
  assert.equal(lib.number(null), "N/A"); assert.equal(lib.number(0), "0");
});
test("filters validate dates, exclude identity parameters and do not send stale preset dates", () => {
  const lib = harness().load("lib/doctorAnalytics.js");
  assert.ok(lib.filterError({ period: "custom", from: "2026-02-30", to: "2026-03-01" }));
  assert.ok(lib.filterError({ period: "custom", from: "2026-12-01", to: "2026-11-30" }));
  assert.equal(lib.filterError({ period: "custom", from: "2026-11-01", to: "2026-11-30" }), "");
  const query = new URLSearchParams(lib.queryString({ ...lib.defaults(), from: "2020-01-01", doctor: "Doctor 2" }));
  assert.equal(query.has("from"), false); assert.equal(query.has("doctor"), false); assert.equal(query.get("period"), "today");
});
test("page renders six cards/six graphs, N/A durations, read-only empty table and filter changes require Apply", async () => {
  const h = harness(); h.render(); let tree = await h.settle();
  assert.equal(nodes(tree, node => node.props["data-metric"]).length, 6);
  assert.equal(nodes(tree, node => node.type === "article" && node.props["aria-label"]).length, 6);
  assert.ok(flatten(tree).includes("N/A")); assert.ok(flatten(tree).includes("No unserved patients found."));
  assert.equal(h.calls.length, 2);
  const service = nodes(tree, node => node.props["aria-label"] === "Healthcare service")[0]; service.props.onChange({ target: { value: "nutrition" } });
  tree = h.render(); assert.equal(h.calls.length, 2, "draft edits do not fetch");
  nodes(tree, node => node.type === "form")[0].props.onSubmit({ preventDefault() {} }); tree = h.render(); await h.settle();
  assert.equal(h.calls.length, 4); assert.ok(h.calls.slice(2).every(call => call.route.includes("service=nutrition")));
  const labels = nodes(tree, node => node.type === "button").map(node => flatten(node));
  for (const action of ["Call", "Confirm", "Cancel", "Complete", "Delete", "Requeue", "Reassign"]) assert.equal(labels.includes(action), false);
  h.cleanup();
});
test("record-only outcome/search changes leave summary denominator request unchanged and Reset restores defaults", async () => {
  const h = harness(); h.render(); let tree = await h.settle();
  nodes(tree, node => node.props["aria-label"] === "Records outcome")[0].props.onChange({ target: { value: "completed" } });
  h.render(); tree = await h.settle(); assert.equal(h.calls.length, 3); assert.ok(h.calls[2].route.includes("/records?"));
  nodes(tree, node => node.props["aria-label"] === "Search records")[0].props.onChange({ target: { value: "Synthetic" } });
  h.render(); assert.equal(h.calls.length, 3); h.fire(300); h.render(); tree = await h.settle(); assert.equal(h.calls.length, 4); assert.ok(h.calls[3].route.includes("search=Synthetic"));
  nodes(tree, node => node.type === "button" && flatten(node) === "Reset")[0].props.onClick(); h.render(); tree = await h.settle();
  assert.equal(nodes(tree, node => node.props["aria-label"] === "Search records")[0].props.value, "");
  assert.equal(nodes(tree, node => node.props["aria-label"] === "Records outcome")[0].props.value, "unserved");
  h.cleanup();
});
test("older responses and old account payloads cannot replace current filters; failures show Retry", async () => {
  const pending = [];
  const h = harness({ respond: (route, options) => new Promise(resolve => pending.push({ route, options, resolve })) });
  h.render(); const first = pending.slice();
  let tree = h.render(); nodes(tree, node => node.props["aria-label"] === "Healthcare service")[0].props.onChange({ target: { value: "nutrition" } }); tree = h.render();
  nodes(tree, node => node.type === "form")[0].props.onSubmit({ preventDefault() {} }); h.render();
  assert.ok(first.every(request => request.options.signal.aborted));
  pending[2].resolve({ success: true, data: { ...payload(), metrics: { ...payload().metrics, assigned: 2, completed: 1 } } }); pending[3].resolve({ success: true, data: records() });
  await h.settle(); first[0].resolve({ success: true, data: { ...payload(), account: { id_num: "admin2", doctor: "Doctor 2" } } }); first[1].resolve({ error: "Stale failure" });
  tree = await h.settle(); assert.equal(flatten(tree).includes("Stale failure"), false); assert.ok(flatten(tree).includes("50%"));
  h.cleanup();
  const failed = harness({ respond: () => ({ error: "Unavailable" }) }); failed.render(); tree = await failed.settle();
  assert.ok(flatten(tree).includes("Unavailable")); assert.ok(nodes(tree, node => node.type === "button" && flatten(node) === "Retry").length > 0);
  assert.equal(nodes(tree, node => node.props["data-metric"] === "Total Assigned Patients")[0].props.children.includes("N/A"), true); failed.cleanup();
});
test("direct page access rejects Front Desk, Superadmin and signed-out users before mounting analytics", () => {
  for (const user of [null, { id_num: "frontdesk", role: "admin", doctor_name: null }, { id_num: "superadmin", role: "superadmin" }]) {
    const h = harness({ user }); const tree = h.render("pages/doctor-analytics.js"); assert.ok(h.redirects.length); assert.equal(flatten(tree).includes("Doctor page"), false); assert.equal(h.calls.length, 0);
  }
});
