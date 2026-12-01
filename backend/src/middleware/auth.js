const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { validateAuthSession } = require("../services/presenceService");

async function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = typeof authHeader === "string" && authHeader.match(/^Bearer ([^\s]+)$/i)?.[1];

  if (!token) {
    return res.status(401).json({ success: false, message: "Authentication required" });
  }

  let user;
  try {
    user = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
  } catch (_error) {
    return res.status(403).json({ success: false, message: "Invalid or expired token" });
  }
  try {
    req.authSession = await validateAuthSession(user);
  } catch (error) {
    return res.status(error.statusCode || 503).json({ success: false, message: error.message });
  }
  req.user = user;
  if (user.must_change_password === true) {
    const allowed = (req.method === "GET" && req.path === "/auth/status") ||
      (req.method === "POST" && ["/account/recovery-email/request", "/account/recovery-email/verify", "/account/recovery-email/resend"].includes(req.path)) ||
      (req.method === "POST" && ["/auth/logout", "/auth/password/complete"].includes(req.path));
    if (!allowed) {
      return res.status(403).json({
        success: false,
        code: "PASSWORD_CHANGE_REQUIRED",
        message: "Change your temporary password before continuing."
      });
    }
  }
  return next();
}

function authorizeRole(roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: "Unauthorized access" });
    }
    next();
  };
}

function optionalAuthToken(req, _res, next) {
  const token = typeof req.headers.authorization === "string" && req.headers.authorization.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return next();
  try { req.recoveryToken = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"], audience: "qms-password-reset", issuer: "qms-password-recovery" }); }
  catch (_error) { req.recoveryToken = null; }
  return next();
}

module.exports = { authenticateToken, authorizeRole, optionalAuthToken };
