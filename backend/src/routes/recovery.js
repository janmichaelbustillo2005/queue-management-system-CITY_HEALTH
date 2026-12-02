const express = require("express");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const env = require("../config/env");
const { authenticateToken, optionalAuthToken } = require("../middleware/auth");
const { deliver } = require("../services/recoveryMailService");
const { verifyAccountPassword, verifyCurrentAccountPassword } = require("../services/queueService");
const { validateNewPassword } = require("../lib/passwordPolicy");
const router = express.Router();

const generic = "If the email address is associated with an eligible account, a verification code will be sent.";
function otpHash(id, purpose, otp) {
  if (!/^[a-f0-9]{64}$/iu.test(env.recovery.otpHmacKey)) throw new Error("Recovery is not configured.");
  return crypto.createHmac("sha256", Buffer.from(env.recovery.otpHmacKey, "hex")).update(purpose + ":" + id + ":" + otp).digest("hex");
}
async function rpc(name, args) {
  const supabase = require("../lib/supabase");
  const { data, error } = await supabase.rpc(name, args);
  if (error) { const problem = new Error(error.code === "23505" ? "This email is already in use." : "Recovery is temporarily unavailable."); problem.statusCode = error.code === "23505" ? 409 : 503; throw problem; }
  return Array.isArray(data) ? data[0] : data;
}
function otp() { return crypto.randomInt(0, 1000000).toString().padStart(6, "0"); }
async function sendCode(row, purpose, recipient = row?.recipient) {
  if (!row?.challenge_id || !recipient) return;
  const code = otp(), id = String(row.challenge_id);
  await rpc("issue_staff_recovery_code", { p_challenge_id: id, p_otp_hash: otpHash(id, purpose, code) });
  await deliver(purpose === "email_verification" ? "email-verification" : "password-reset-code", recipient, { code });
}
function ready(req, res, next) {
  if (!env.recovery.enabled) return res.status(503).json({ success: false, message: "Password recovery is not configured yet." });
  return next();
}
router.post("/auth/recovery/request", ready, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const challengeId = crypto.randomUUID();
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
      const row = await rpc("request_staff_recovery", { p_email: email });
      if (row?.challenge_id && row.recipient) {
        await sendCode(row, "password_recovery");
        return res.json({ success: true, challenge_id: String(row.challenge_id), cooldown: 60, message: generic });
      }
    }
  } catch (error) { console.error("[recovery] request failed"); if (error.statusCode === 503) return res.status(503).json({ success: false, message: "Recovery service is temporarily unavailable." }); }
  return res.json({ success: true, challenge_id: challengeId, cooldown: 60, message: generic });
});
router.post("/auth/recovery/verify", ready, async (req, res) => {
  try {
    const id = String(req.body?.challenge_id || ""), code = String(req.body?.code || "");
    if (!/^[a-f0-9-]{36}$/iu.test(id) || !/^\d{6}$/u.test(code)) return res.status(400).json({ success: false, message: "The code is invalid or expired." });
    const row = await rpc("verify_staff_recovery_code", { p_challenge_id: id, p_purpose: "password_recovery", p_user_id_num: null, p_otp_hash: otpHash(id, "password_recovery", code) });
    if (!row?.user_id_num) return res.status(400).json({ success: false, message: "The code is invalid or expired." });
    const raw = crypto.randomBytes(32).toString("base64url");
    await rpc("create_staff_password_reset_grant", { p_challenge_id: id, p_grant_hash: crypto.createHash("sha256").update(raw).digest("hex") });
    res.setHeader("Cache-Control", "no-store");
    return res.json({ success: true, reset_token: jwt.sign({ grant: raw, challenge: id }, env.jwtSecret, { algorithm: "HS256", expiresIn: "5m", audience: "qms-password-reset", issuer: "qms-password-recovery" }) });
  } catch (_error) { return res.status(400).json({ success: false, message: "The code is invalid or expired." }); }
});
router.post("/auth/recovery/resend", ready, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const challengeId = String(req.body?.challenge_id || "");
  const responseId = /^[a-f0-9-]{36}$/iu.test(challengeId) ? challengeId : crypto.randomUUID();
  try {
    const row = await rpc("resend_staff_recovery_code", { p_challenge_id: challengeId, p_purpose: "password_recovery", p_user_id_num: null });
    if (row?.challenge_id && row.recipient) await sendCode(row, "password_recovery");
  } catch (_error) { /* Generic response covers unknown accounts, invalid challenges, and cooldowns. */ }
  return res.json({ success: true, challenge_id: responseId, message: generic, cooldown: 60 });
});
router.post("/auth/recovery/reset", ready, optionalAuthToken, async (req, res) => {
  try {
    const grant = req.recoveryToken;
    if (!grant?.grant || typeof req.body?.new_password !== "string") return res.status(401).json({ success: false, message: "Recovery session expired. Request a new code." });
    if (req.body.new_password !== req.body.confirm_password) return res.status(400).json({ success: false, field: "confirm_password", message: "Passwords do not match." });
    validateNewPassword(req.body.new_password);
    await rpc("reset_staff_password_with_grant", { p_expected_challenge_id: grant.challenge, p_grant_hash: crypto.createHash("sha256").update(grant.grant).digest("hex"), p_password_hash: await bcrypt.hash(req.body.new_password, 10) });
    res.setHeader("Cache-Control", "no-store");
    return res.json({ success: true, message: "Your password has been successfully reset. Please sign in using your new password." });
  } catch (error) { return res.status(error.statusCode || 400).json({ success: false, ...(error.field ? { field: error.field } : {}), message: error.message || "Password could not be reset." }); }
});
router.post("/account/recovery-email/request", ready, authenticateToken, async (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || email.length > 254) return res.status(400).json({ success: false, field: "email", message: "Enter a valid email address." });
    if (!(await verifyCurrentAccountPassword(req.authSession.id_num, req.body?.current_password))) return res.status(400).json({ success: false, field: "current_password", message: "Current password is incorrect." });
    const result = await rpc("request_staff_email_verification", { p_user_id_num: req.authSession.id_num, p_email: email, p_current_password: req.body?.current_password });
    await sendCode(result, "email_verification", email);
    return res.json({ success: true, challenge_id: result?.challenge_id || null, status: "Verification Pending" });
  } catch (error) { return res.status(error.statusCode || 400).json({ success: false, message: error.message }); }
});
router.post("/account/recovery-email/verify", ready, authenticateToken, async (req, res) => {
  try {
    const id = String(req.body?.challenge_id || ""), code = String(req.body?.code || "");
    const row = await rpc("verify_staff_recovery_code", { p_challenge_id: id, p_purpose: "email_verification", p_user_id_num: req.authSession.id_num, p_otp_hash: otpHash(id, "email_verification", code) });
    if (!row?.user_id_num || row.user_id_num !== req.authSession.id_num) return res.status(400).json({ success: false, message: "The code is invalid or expired." });
    await rpc("complete_staff_email_verification", { p_challenge_id: id, p_user_id_num: req.authSession.id_num });
    return res.json({ success: true, status: "Verified" });
  } catch (_error) { return res.status(400).json({ success: false, message: "The code is invalid or expired." }); }
});
router.get("/account/recovery-email", ready, authenticateToken, async (req, res) => {
  try { return res.json({ success: true, email: (await rpc("get_staff_recovery_email", { p_user_id_num: req.authSession.id_num })) || null }); }
  catch (error) { return res.status(503).json({ success: false, message: error.message }); }
});
router.post("/account/recovery-email/resend", ready, authenticateToken, async (req, res) => {
  try {
    const row = await rpc("resend_staff_recovery_code", { p_challenge_id: req.body?.challenge_id, p_purpose: "email_verification", p_user_id_num: req.authSession.id_num });
    await sendCode(row, "email_verification");
    return res.json({ success: true, challenge_id: String(row?.challenge_id || req.body?.challenge_id || crypto.randomUUID()), cooldown: 60 });
  } catch (error) { return res.status(error.statusCode || 429).json({ success: false, message: error.message }); }
});
module.exports = router;
