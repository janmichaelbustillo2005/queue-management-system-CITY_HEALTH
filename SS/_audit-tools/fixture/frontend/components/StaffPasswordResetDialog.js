import { useEffect, useRef, useState } from "react";
import { request } from "../lib/api";
import { useModalDialog } from "./StaffArchives";

export function StaffPasswordResetDialog({ open, account, onClose }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [passwordError, setPasswordError] = useState("This field is required.");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetResult, setResetResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { ref, onCancel } = useModalDialog(open, () => close(), busy);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  function close() {
    if (busy) return;
    setCurrentPassword("");
    setPasswordError("This field is required.");
    setFormError("");
    setResetResult(null);
    setCopied(false);
    setShowPassword(false);
    closeRef.current?.();
  }

  useEffect(() => {
    if (!open) {
      setCurrentPassword(""); setPasswordError("This field is required."); setFormError(""); setResetResult(null); setCopied(false);
    }
  }, [open]);

  if (!open || !account) return null;
  const position = account.doctor_name || (account.role === "superadmin" ? "Super Admin" : "Front Desk");

  async function reset() {
    if (busy) return;
    setFormError("");
    setPasswordError("");
    if (!currentPassword) { setPasswordError("This field is required."); return; }
    setBusy(true);
    const data = await request(`/users/${encodeURIComponent(account.id_num)}/reset-password`, {
      method: "POST", body: JSON.stringify({ current_password: currentPassword })
    }).catch((error) => ({ error: error.message }));
    setBusy(false);
    setCurrentPassword("");
    if (!data?.success) {
      const field = data?.details?.field || data?.field;
      const errorMessage = data?.details?.message || data?.error || data?.message || "Password reset failed.";
      if (field === "current_password") setPasswordError(errorMessage);
      else setFormError(errorMessage);
      return;
    }
    setResetResult(data);
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(resetResult.temporary_password);
      setCopied(true);
    } catch (_error) {
      setFormError("Copy was unavailable. Select and copy the temporary password manually.");
    }
  }

  return (
    <dialog ref={ref} onCancel={onCancel} aria-labelledby="staff-reset-password-title"
      className="bg-white rounded-xl shadow-2xl w-[calc(100vw-32px)] max-w-lg max-h-[92vh] p-0 backdrop:bg-black/50">
      <div className="px-5 py-4 border-b brand-border">
        <h3 id="staff-reset-password-title" className="m-0 text-lg font-bold brand-text">
          {resetResult ? "Temporary Password Created" : "Reset Staff Password"}
        </h3>
        <p className="m-0 mt-1 text-sm brand-text-muted">{account.display_name || account.id_num} · {position}</p>
      </div>
      <div className="px-5 py-4 space-y-4 overflow-y-auto text-sm">
        {!resetResult ? <>
          <p className="m-0 brand-text-muted">This reset replaces the staff member&apos;s password, signs out all their active sessions, and requires a new password at next sign-in. The temporary password will be shown once.</p>
          <div className="rounded-lg brand-bg-subtle p-3 brand-text">
            <p className="m-0"><strong>Account:</strong> {account.id_num}</p>
            <p className="m-0 mt-1"><strong>Display name:</strong> {account.display_name || account.doctor_name || account.id_num}</p>
            <p className="m-0 mt-1"><strong>Position:</strong> {position}</p>
          </div>
          <div>
            <label htmlFor="reset-admin-password" className="block font-bold brand-text mb-1">Confirm your Super Admin password</label>
            <div className="flex">
              <input id="reset-admin-password" required type={showPassword ? "text" : "password"} autoComplete="current-password"
                value={currentPassword} onChange={(event) => { setCurrentPassword(event.target.value); setPasswordError(""); setFormError(""); }}
                disabled={busy} aria-invalid={passwordError ? "true" : "false"}
                aria-describedby={passwordError ? "reset-admin-password-error" : undefined}
                className={`w-full min-w-0 px-3 py-2 rounded-l-lg border brand-input outline-none ${passwordError ? "border-red-500" : "brand-border"}`} />
              <button type="button" onClick={() => setShowPassword((value) => !value)} disabled={busy}
                aria-label={showPassword ? "Hide Super Admin password" : "Show Super Admin password"}
                className="px-3 border border-l-0 brand-border rounded-r-lg brand-text-muted">
                <i className={showPassword ? "fas fa-eye-slash" : "fas fa-eye"} aria-hidden="true" />
              </button>
            </div>
            {passwordError ? <p id="reset-admin-password-error" role="alert" className="m-0 mt-1 text-xs text-red-700">{passwordError}</p> : null}
          </div>
        </> : <>
          <p className="m-0 brand-text-muted">Give this temporary password securely to the affected staff member. They must change it at their next sign-in.</p>
          <label htmlFor="temporary-password" className="block font-bold brand-text">Temporary password</label>
          <div className="flex gap-2">
            <input id="temporary-password" readOnly value={resetResult.temporary_password} className="w-full min-w-0 px-3 py-2 rounded-lg border brand-border bg-gray-50 font-mono" />
            <button type="button" onClick={copyPassword} className="px-3 py-2 rounded-lg brand-button whitespace-nowrap">
              <i className="fas fa-copy mr-1" aria-hidden="true" />{copied ? "Copied" : "Copy Password"}
            </button>
          </div>
          <p className="m-0 text-xs brand-text-muted">This password will not be available after this dialog closes.</p>
        </>}
        {formError ? <p role="alert" className="m-0 text-sm text-red-700">{formError}</p> : null}
      </div>
      <div className="px-5 py-4 brand-bg-subtle flex justify-end gap-2">
        {!resetResult ? <>
          <button type="button" disabled={busy} onClick={close} className="px-4 py-2 rounded-lg bg-gray-200 brand-text font-semibold disabled:opacity-60">Cancel</button>
          <button type="button" disabled={busy || !currentPassword} onClick={reset} className="px-4 py-2 rounded-lg bg-red-600 text-white font-semibold disabled:opacity-60">
            {busy ? "Resetting…" : "Confirm Reset"}
          </button>
        </> : <button type="button" onClick={close} className="px-4 py-2 rounded-lg brand-button font-semibold">Close</button>}
      </div>
    </dialog>
  );
}
