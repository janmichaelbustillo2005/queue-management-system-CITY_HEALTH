const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const jwt = require("jsonwebtoken");

const secret = "isolated-password-middleware-test-secret";
const middlewareSource = fs.readFileSync(path.join(__dirname, "../src/middleware/auth.js"), "utf8");
const moduleRecord = { exports: {} };
vm.runInNewContext(`(function(require,module,exports){${middlewareSource}\n})`, { Date })((name) => {
  if (name === "jsonwebtoken") return jwt;
  if (name === "../config/env") return { jwtSecret: secret };
  if (name === "../services/presenceService") return { validateAuthSession: async (claims) => ({
    session_id: claims.jti, id_num: claims.id_num, role: claims.role, doctor_name: null
  }) };
  throw new Error(`Unexpected dependency ${name}`);
}, moduleRecord, moduleRecord.exports);

const { authenticateToken } = moduleRecord.exports;
const token = jwt.sign({ id_num: "pm1-target", role: "admin", doctor_name: null,
  jti: "6f186b1d-bb6d-4476-9387-1931fc42d68a", must_change_password: true }, secret);

async function call(method, path) {
  const req = { headers: { authorization: `Bearer ${token}` }, method, path };
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  let continued = false;
  await authenticateToken(req, res, () => { continued = true; });
  return { req, res, continued };
}

test("temporary-password sessions are blocked from staff APIs, even with a direct URL/API request", async () => {
  for (const [method, path] of [["GET", "/queue"], ["POST", "/queue"], ["GET", "/records"], ["PUT", "/settings"]]) {
    const result = await call(method, path);
    assert.equal(result.continued, false, `${method} ${path}`);
    assert.equal(result.res.statusCode, 403);
    assert.equal(result.res.body.code, "PASSWORD_CHANGE_REQUIRED");
  }
});

test("temporary-password sessions can only reach status, logout and required password change", async () => {
  for (const [method, path] of [["GET", "/auth/status"], ["POST", "/auth/logout"], ["POST", "/auth/password/complete"]]) {
    assert.equal((await call(method, path)).continued, true, `${method} ${path}`);
  }
  assert.equal((await call("POST", "/auth/heartbeat")).continued, false);
  assert.equal((await call("POST", "/auth/password/change")).continued, false);
});
