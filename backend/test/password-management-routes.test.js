const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const secret = "isolated-password-routes-test-secret";
const roleAccounts = {
  target: { id_num: "target", role: "admin", doctor_name: "Doctor 2", auth_revision: crypto.randomUUID(), must_change_password: true },
  doctor: { id_num: "doctor", role: "admin", doctor_name: "Doctor 1", auth_revision: crypto.randomUUID(), must_change_password: false },
  root: { id_num: "root", role: "superadmin", doctor_name: null, auth_revision: crypto.randomUUID(), must_change_password: false }
};

function load(relative, imports) {
  const filename = path.resolve(__dirname, "../src", relative);
  const module = { exports: {} };
  const wrapper = vm.runInNewContext(`(function(require,module,exports){${fs.readFileSync(filename, "utf8")}\n})`, { console, Date, Buffer });
  wrapper((name) => {
    if (!(name in imports)) throw new Error(`Unexpected dependency ${name} in ${relative}`);
    return imports[name];
  }, module, module.exports);
  return module.exports;
}

function setup() {
  const routes = new Map(), sessions = new Map(), calls = [];
  const accounts = structuredClone(roleAccounts);
  const presence = {
    async createAuthSession(account, id) {
      const session = { session_id: id, id_num: account.id_num, role: account.role, doctor_name: account.doctor_name,
        expires_at: new Date(Date.now() + 3600000).toISOString(), last_seen_at: new Date().toISOString() };
      sessions.set(id, session); return session;
    },
    async validateAuthSession(claims) {
      const session = sessions.get(claims.jti);
      if (!session || session.id_num !== claims.id_num || session.role !== claims.role) throw Object.assign(new Error("revoked"), { statusCode: 401 });
      return session;
    },
    heartbeatAuthSession: async () => ({}), revokeAuthSession: async () => ({ revoked: true })
  };
  const auth = load("middleware/auth.js", { jsonwebtoken: jwt, "../config/env": { jwtSecret: secret }, "../services/presenceService": presence });
  const service = {
    loginUser: async (id) => { if (!accounts[id]) throw Object.assign(new Error("invalid"), { statusCode: 401 }); return accounts[id]; },
    changeOwnPassword: async (...args) => { calls.push(["change", ...args]); return { ...accounts.doctor, auth_revision: crypto.randomUUID() }; },
    completeRequiredPasswordChange: async (...args) => { calls.push(["complete", ...args]); return { ...accounts.target, must_change_password: false, auth_revision: crypto.randomUUID() }; },
    verifyAccountPassword: async (id, password) => id === "root" && password === "root-password",
    resetStaffPassword: async (...args) => {
      calls.push(["reset", ...args]);
      const target = accounts[args[0]];
      return { id_num: target.id_num, role: target.role, doctor_name: target.doctor_name, display_name: null, reset_at: new Date().toISOString() };
    }
  };
  const router = {};
  for (const method of ["get", "post", "put", "delete"]) router[method] = (route, ...handlers) => routes.set(`${method.toUpperCase()} ${route}`, handlers);
  load("routes/index.js", {
    express: { Router: () => router }, jsonwebtoken: jwt, "node:crypto": crypto, bcryptjs: bcrypt,
    "../config/env": { jwtSecret: secret }, "../middleware/auth": auth,
    "../middleware/rateLimit": { passwordVerificationLimiter: (_req, _res, next) => next() },
    "../services/presenceService": presence, "../services/queueService": service,
    "../lib/businessDay": require("../src/lib/businessDay"), "../lib/wpsPriority": require("../src/lib/wpsPriority"),
    "../lib/confirmationGate": require("../src/lib/confirmationGate"), "../lib/residency": require("../src/lib/residency"),
    "../services/addressSearchService": require("../src/services/addressSearchService"), "../services/settingsService": {}
  });
  async function request(method, route, { token, body = {}, params = {} } = {}) {
    const req = { method: method.toUpperCase(), path: route, headers: token ? { authorization: `Bearer ${token}` } : {}, body, params };
    const res = { statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
      json(value) { this.body = value; return this; }, setHeader(name, value) { this.headers[name] = value; } };
    const routeKey = method.toUpperCase() === "POST" && /^\/users\/[^/]+\/reset-password$/u.test(route)
      ? "POST /users/:id_num/reset-password" : `${method.toUpperCase()} ${route}`;
    const chain = routes.get(routeKey);
    if (!chain) throw new Error(`Missing ${method} ${route}`);
    const run = async (index) => {
      if (!chain[index]) return;
      let nextResult;
      await chain[index](req, res, () => { nextResult = run(index + 1); return nextResult; });
      if (nextResult) await nextResult;
    };
    await run(0); return res;
  }
  return { request, accounts, calls, sessions };
}

test("temporary login gets a restricted token and completion rotates it into a normal session", async () => {
  const h = setup();
  const login = await h.request("POST", "/auth/login", { body: { id_num: "target", password: "temporary-value" } });
  assert.equal(login.statusCode, 200);
  assert.equal(login.body.user.must_change_password, true);
  assert.equal(jwt.verify(login.body.token, secret).must_change_password, true);
  const denied = await h.request("POST", "/queue", { token: login.body.token });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.body.code, "PASSWORD_CHANGE_REQUIRED");
  const completed = await h.request("POST", "/auth/password/complete", { token: login.body.token,
    body: { new_password: "new-secure-pass", confirm_password: "new-secure-pass" } });
  assert.equal(completed.statusCode, 200);
  assert.equal(completed.body.user.must_change_password, false);
  assert.equal(jwt.verify(completed.body.token, secret).must_change_password, false);
  assert.notEqual(completed.body.token, login.body.token);
  assert.equal(h.calls[0][0], "complete");
});

test("normal password change binds to the signed-in account and returns rotated credentials", async () => {
  const h = setup();
  const login = await h.request("POST", "/auth/login", { body: { id_num: "doctor", password: "current-pass" } });
  const changed = await h.request("POST", "/auth/password/change", { token: login.body.token,
    body: { current_password: "current-pass", new_password: "new-secure-pass", confirm_password: "new-secure-pass" } });
  assert.equal(changed.statusCode, 200);
  assert.equal(changed.body.message, "Password changed successfully.");
  assert.equal(h.calls[0][0], "change");
  assert.equal(h.calls[0][1], "doctor");
  assert.equal(h.calls[0][3], "current-pass");
});

test("reset requires Super Admin role and own-password confirmation; temporary password is returned only on success", async () => {
  const h = setup();
  const doctorLogin = await h.request("POST", "/auth/login", { body: { id_num: "doctor", password: "current-pass" } });
  const forbidden = await h.request("POST", "/users/target/reset-password", { token: doctorLogin.body.token,
    params: { id_num: "target" }, body: { current_password: "root-password" } });
  assert.equal(forbidden.statusCode, 403);

  const rootLogin = await h.request("POST", "/auth/login", { body: { id_num: "root", password: "root-password" } });
  const incorrect = await h.request("POST", "/users/target/reset-password", { token: rootLogin.body.token,
    params: { id_num: "target" }, body: { current_password: "wrong" } });
  assert.equal(incorrect.statusCode, 400);
  assert.equal(incorrect.body.temporary_password, undefined);
  const reset = await h.request("POST", "/users/target/reset-password", { token: rootLogin.body.token,
    params: { id_num: "target" }, body: { current_password: "root-password" } });
  assert.equal(reset.statusCode, 200);
  assert.ok(reset.body?.temporary_password?.length >= 8, `reset response keys: ${Object.keys(reset.body || {}).join(",")}`);
  assert.equal(reset.body.account.id_num, "target");
  assert.match(h.calls.find((call) => call[0] === "reset")[4], /^\$2[aby]\$10\$/);
  assert.equal(await bcrypt.compare(reset.body.temporary_password, h.calls.find((call) => call[0] === "reset")[4]), true);
});
