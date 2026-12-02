import { useEffect, useRef, useState } from "react";
import { request } from "../lib/api";

// Header account entry, the only place for account actions in the layout:
// who is signed in, My Profile and Sign Out.
export default function AccountMenu({ account, onProfile, onChangePassword, onLogout }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointer(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    }
    function handleKey(event) {
      if (event.key === "Escape") { setOpen(false); buttonRef.current?.focus(); }
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const run = (callback) => () => { setOpen(false); callback?.(); };

  return (
    <div className="app-account" ref={containerRef}>
      <button type="button" ref={buttonRef} className="app-account-button" aria-expanded={open}
        aria-controls="app-account-panel" aria-label={`Account: ${account.id}, ${account.roleLabel}`}
        onClick={() => setOpen((current) => !current)}>
        <span className="app-account-avatar" aria-hidden="true"><i className={account.icon} /></span>
        <span className="app-account-text" aria-hidden="true">
          <span className="app-account-id">{account.id}</span>
          <span className="app-account-role">{account.roleLabel}</span>
        </span>
        <i className={`fas fa-chevron-down app-account-chevron${open ? " is-open" : ""}`} aria-hidden="true" />
      </button>
      {open ? (
        <div id="app-account-panel" className="app-account-panel">
          <div className="app-account-summary">
            <span className="app-account-summary-id">{account.id}</span>
            <span className="app-account-summary-role">{account.roleLabel}</span>
            <span className="app-account-summary-assignment">{account.assignment}</span>
          </div>
          <button type="button" className="app-account-item" onClick={run(onProfile)}>
            <i className="fas fa-id-card" aria-hidden="true" />My Profile
          </button>
          <button type="button" className="app-account-item" onClick={run(onChangePassword)}>
            <i className="fas fa-key" aria-hidden="true" />Change Password
          </button>
          <div className="app-account-divider" />
          <button type="button" className="app-account-item app-account-item--logout" onClick={run(onLogout)}>
            <i className="fas fa-sign-out-alt" aria-hidden="true" />Sign Out
          </button>
        </div>
      ) : null}
    </div>
  );
}

// Read-only account details from the signed-in session. Nothing here is
// editable, and nothing is shown that the session does not contain. Account
// management actions the page provides (for example a doctor's cancellation
// request) are listed here; each opens that page's own confirmation flow.
export function ProfileDialog({ account, actions = [], onClose }) {
  const closeRef = useRef(null);
  const dialogRef = useRef(null);
  const [emailRecord, setEmailRecord] = useState(null);
  const [emailValue, setEmailValue] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [emailCooldown, setEmailCooldown] = useState(0);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");

  useEffect(() => {
    if (emailCooldown <= 0) return undefined;
    const timer = setTimeout(() => setEmailCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [emailCooldown]);

  useEffect(() => {
    closeRef.current?.focus();
    function handleKey(event) {
      if (event.key === "Escape") { onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      // Keep Tab inside the dialog while it is open.
      const focusable = dialogRef.current.querySelectorAll("button, a[href], input:not(:disabled)");
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    request("/account/recovery-email", { cache: "no-store" })
      .then((result) => {
        if (!active || !result?.success) return;
        setEmailRecord(result.email || null);
        setEmailValue(result.email?.email || "");
      })
      .catch(() => {
        if (active) setEmailError("Email recovery settings could not be loaded.");
      });
    return () => { active = false; };
  }, [account.id]);

  async function requestEmailVerification(event) {
    event.preventDefault();
    if (emailBusy) return;
    setEmailError("");
    setEmailNotice("");
    const normalized = emailValue.trim().toLowerCase();
    if (!normalized) {
      setEmailError("Enter your email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    if (new TextEncoder().encode(currentPassword).length > 72) {
      setEmailError("Current password is incorrect.");
      return;
    }
    setEmailBusy(true);
    const result = await request("/account/recovery-email/request", {
      method: "POST",
      body: JSON.stringify({ email: normalized, current_password: currentPassword })
    }).catch((error) => ({ error: error.message }));
    setEmailBusy(false);
    if (!result?.success || !result.challenge_id) {
      setEmailError(result?.details?.message || result?.error || result?.message || "A verification code could not be sent.");
      return;
    }
    setChallengeId(result.challenge_id);
    setEmailCooldown(60);
    setVerificationCode("");
    setEmailNotice("A verification code was sent to the new email address. It expires in five minutes.");
  }

  async function resendEmailVerification() {
    if (emailBusy || emailCooldown > 0 || !challengeId) return;
    setEmailError(""); setEmailNotice(""); setEmailBusy(true);
    const result = await request("/account/recovery-email/resend", {
      method: "POST", body: JSON.stringify({ challenge_id: challengeId })
    }).catch(error => ({ error: error.message }));
    setEmailBusy(false);
    if (!result?.success) {
      setEmailError(result?.details?.message || result?.error || result?.message || "A verification code could not be resent.");
      return;
    }
    setChallengeId(result.challenge_id || challengeId); setVerificationCode(""); setEmailCooldown(result.cooldown || 60);
    setEmailNotice("If the email address is eligible, a new verification code will be sent.");
  }

  async function confirmEmailVerification(event) {
    event.preventDefault();
    if (emailBusy || !challengeId) return;
    setEmailError("");
    setEmailBusy(true);
    const result = await request("/account/recovery-email/verify", {
      method: "POST",
      body: JSON.stringify({ challenge_id: challengeId, code: verificationCode })
    }).catch((error) => ({ error: error.message }));
    setEmailBusy(false);
    if (!result?.success) {
      setEmailError(result?.details?.message || result?.error || result?.message || "The code is invalid or expired.");
      return;
    }
    setEmailRecord({ email: emailValue.trim().toLowerCase(), email_verified_at: new Date().toISOString(), pending_email: null });
    setEmailValue(emailValue.trim().toLowerCase());
    setCurrentPassword("");
    setVerificationCode("");
    setChallengeId("");
    setEmailNotice("Email address verified and saved.");
  }

  const rows = [
    ["Account ID", account.id],
    ["Role", account.roleLabel],
    ["Stored role", account.storedRole || "Not recorded"],
    ["Assignment", account.assignment]
  ];
  return (
    <div className="app-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} className="app-dialog" role="dialog" aria-modal="true" aria-labelledby="app-profile-title">
        <div className="app-dialog-header">
          <span className="app-account-avatar app-account-avatar--large" aria-hidden="true"><i className={account.icon} /></span>
          <div>
            <h2 id="app-profile-title">My Profile</h2>
            <p>{account.roleLabel}</p>
          </div>
        </div>
        <dl className="app-profile-details">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <section className="app-profile-manage" aria-labelledby="profile-email-title">
          <h3 id="profile-email-title">Email Address</h3>
          <p className="app-dialog-note">This email address will be used for password recovery.</p>
          <form onSubmit={challengeId ? confirmEmailVerification : requestEmailVerification}>
            <label className="block text-sm font-semibold brand-text" htmlFor="profile-recovery-email">Email Address</label>
            <input id="profile-recovery-email" type="email" autoComplete="email"
              placeholder="Enter your email address" value={emailValue}
              onChange={(event) => { setEmailValue(event.target.value); setEmailError(""); }}
              disabled={emailBusy || Boolean(challengeId)}
              className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" />
            <p className="mt-1 text-xs brand-text-muted">
              {challengeId ? "Verification Pending" : !emailRecord?.email ? "No Email Registered" : emailRecord.email_verified_at ? "Verified" : "Not Verified"}
            </p>
            {challengeId ? <>
              <label className="mt-3 block text-sm font-semibold brand-text" htmlFor="profile-email-otp">Verification code</label>
              <input id="profile-email-otp" inputMode="numeric" autoComplete="one-time-code"
                maxLength={6} pattern="[0-9]{6}" required value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value.replace(/\D/gu, "").slice(0, 6))}
                disabled={emailBusy} className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" />
            </> : emailValue.trim().toLowerCase() !== String(emailRecord?.email || "").toLowerCase() ? <>
              <label className="mt-3 block text-sm font-semibold brand-text" htmlFor="profile-email-current-password">Current Password</label>
              <input id="profile-email-current-password" type="password" autoComplete="current-password" required
                value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)}
                disabled={emailBusy} className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" />
            </> : null}
            {emailError ? <p role="alert" className="mt-2 text-sm text-red-700">{emailError}</p> : null}
            {emailNotice ? <p role="status" className="mt-2 text-sm text-green-800">{emailNotice}</p> : null}
            {!emailRecord?.email || emailValue.trim().toLowerCase() !== String(emailRecord?.email || "").toLowerCase() || challengeId ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="submit" disabled={emailBusy || (challengeId && !/^\d{6}$/u.test(verificationCode))}
                  className="app-dialog-close disabled:opacity-60">
                  {emailBusy ? "Please wait…" : challengeId ? "Verify Email" : "Send Verification Code"}
                </button>
                {challengeId ? <button type="button" disabled={emailBusy || emailCooldown > 0} onClick={resendEmailVerification}
                  className="app-dialog-close disabled:opacity-60">
                  {emailBusy ? "Please wait…" : emailCooldown > 0 ? `Resend OTP in ${emailCooldown}s` : "Didn't receive the code? Resend OTP"}
                </button> : null}
                {challengeId ? <button type="button" disabled={emailBusy} onClick={() => {
                  setChallengeId(""); setVerificationCode(""); setCurrentPassword(""); setEmailCooldown(0); setEmailError(""); setEmailNotice("");
                }} className="app-dialog-close">Cancel</button> : null}
              </div>
            ) : null}
          </form>
        </section>
        <p className="app-dialog-note">
          These details come from your current signed-in session and are read-only. Ask the Super Administrator to change account details.
        </p>
        {actions.length ? (
          <section className="app-profile-manage" aria-labelledby="app-profile-manage-title">
            <h3 id="app-profile-manage-title">Account management</h3>
            {actions.map((action) => (
              <button key={action.label} type="button" className="app-profile-action"
                onClick={() => { onClose(); action.onClick?.(); }}>
                <i className={action.icon} aria-hidden="true" />{action.label}
              </button>
            ))}
          </section>
        ) : null}
        <div className="app-dialog-actions">
          <button type="button" ref={closeRef} className="app-dialog-close" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
