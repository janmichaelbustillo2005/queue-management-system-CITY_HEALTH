const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateNewPassword } = require("../src/lib/passwordPolicy");

test("new password policy requires eight characters and rejects empty values", () => {
  for (const value of ["", null, undefined]) {
    assert.throws(() => validateNewPassword(value), { statusCode: 400, field: "new_password", message: "This field is required." });
  }
  assert.throws(() => validateNewPassword("1234567"), { message: "Password must contain at least 8 characters." });
  assert.equal(validateNewPassword("12345678"), true);
});

test("bcrypt input is measured in UTF-8 bytes, including multi-byte passwords", () => {
  assert.equal(validateNewPassword(`${"a".repeat(8)}${"é".repeat(32)}`), true); // 72 bytes
  assert.throws(() => validateNewPassword(`${"a".repeat(8)}${"é".repeat(33)}`), {
    statusCode: 400, field: "new_password", message: "Password must be 72 bytes or fewer."
  });
});

test("PM1 migration defaults existing accounts safely and writes no credential fields to audit", () => {
  const migration = fs.readFileSync(path.join(__dirname, "../scripts/20261127-pm1-password-management.sql"), "utf8");
  assert.match(migration, /ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE/i);
  assert.match(migration, /UPDATE public\.users[\s\S]+must_change_password = TRUE[\s\S]+auth_revision = pg_catalog\.gen_random_uuid\(\)/i);
  assert.match(migration, /INSERT INTO public\.staff_password_reset_audit[\s\S]+operation_result/i);
  const auditInsert = migration.slice(migration.indexOf("INSERT INTO public.staff_password_reset_audit"), migration.indexOf("RETURN QUERY"));
  assert.doesNotMatch(auditInsert, /password_hash|temporary_password|auth_token|jwt/i);
  assert.match(migration, /REVOKE ALL ON TABLE public\.staff_password_reset_audit FROM PUBLIC, anon, authenticated/i);
});
