import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../context/AuthContext";
import { AUTH_SESSION_CHANGED_EVENT, request } from "../lib/api";
import { canRegisterPatients } from "../lib/navigation";
import { OfficeIdentity } from "../components/SystemLogo";

const labels = { current_password: "Current Password", new_password: "New Password", confirm_password: "Confirm New Password" };

function byteLength(value) { return new TextEncoder().encode(value).length; }

function validate(values, requiredChange) {
  const errors = {};
  if (!requiredChange && !values.current_password) errors.current_password = "This field is required.";
  if (!values.new_password) errors.new_password = "This field is required.";
  else if (Array.from(values.new_password).length < 8) errors.new_password = "Password must contain at least 8 characters.";
  else if (byteLength(values.new_password) > 72) errors.new_password = "Password must be 72 bytes or fewer.";
  if (!values.confirm_password) errors.confirm_password = "This field is required.";
  else if (values.new_password !== values.confirm_password) errors.confirm_password = "Passwords do not match.";
  return errors;
}

function nextDashboard(user) {
  if (user.role === "superadmin") return "/";
  if (canRegisterPatients(user)) return "/fill-up_form";
  const match = String(user.doctor_name || "").match(/^Doctor\s*(\d+)$/i);
  return match ? `/admin${match[1]}` : "/";
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const requiredChange = Boolean(user?.must_change_password);
  const [values, setValues] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [errors, setErrors] = useState({});
  const [visible, setVisible] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setErrors(validate(values, requiredChange)); }, [requiredChange]);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const shownFields = useMemo(() => requiredChange ? ["new_password", "confirm_password"] : Object.keys(labels), [requiredChange]);

  function update(field, value) {
    const next = { ...values, [field]: value };
    setValues(next);
    setErrors(validate(next, requiredChange));
    setMessage("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const nextErrors = validate(values, requiredChange);
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    const path = requiredChange ? "/auth/password/complete" : "/auth/password/change";
    const body = requiredChange
      ? { new_password: values.new_password, confirm_password: values.confirm_password }
      : values;
    const response = await request(path, { method: "POST", body: JSON.stringify(body) }).catch((error) => ({ error: error.message }));
    setBusy(false);
    if (!response?.success) {
      const field = response?.details?.field || response?.field;
      const errorMessage = response?.details?.message || response?.error || response?.message || "Password could not be changed.";
      if (field) setErrors((current) => ({ ...current, [field]: errorMessage }));
      else setMessage(errorMessage);
      return;
    }
    localStorage.setItem("city_health_token", response.token);
    localStorage.setItem("city_health_user", JSON.stringify(response.user));
    window.dispatchEvent(new Event(AUTH_SESSION_CHANGED_EVENT));
    setValues({ current_password: "", new_password: "", confirm_password: "" });
    setErrors({});
    if (requiredChange) router.replace(nextDashboard(response.user));
    else setMessage("Password changed successfully.");
  }

  return (
    <main className="min-h-screen brand-bg-subtle flex items-center justify-center p-4">
      <section className="w-full max-w-lg bg-white border brand-border rounded-xl shadow-lg p-5 md:p-7">
        <div className="mb-5"><OfficeIdentity variant="header" /></div>
        <h1 className="text-xl md:text-2xl font-bold brand-text m-0">{requiredChange ? "Set a New Password" : "Change Password"}</h1>
        <p className="brand-text-muted text-sm mt-2 mb-5">
          {requiredChange ? "Your account has a temporary password. Set a new password before continuing." : "Enter your current password and choose a new password."}
        </p>
        {message ? <p role="status" className="mb-4 text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2">{message}</p> : null}
        <form onSubmit={submit} noValidate className="space-y-4">
          {shownFields.map((field) => (
            <div key={field}>
              <label htmlFor={field} className="block text-sm font-bold brand-text mb-1">{labels[field]}</label>
              <div className="flex">
                <input id={field} name={field} required type={visible[field] ? "text" : "password"}
                  autoComplete={field === "current_password" ? "current-password" : "new-password"}
                  value={values[field]} onChange={(event) => update(field, event.target.value)} disabled={busy}
                  aria-invalid={errors[field] ? "true" : "false"} aria-describedby={errors[field] ? `${field}-error` : undefined}
                  className={`w-full min-w-0 px-4 py-2 rounded-l-lg border brand-input outline-none ${errors[field] ? "border-red-500" : "brand-border"}`} />
                <button type="button" onClick={() => setVisible((current) => ({ ...current, [field]: !current[field] }))}
                  aria-label={visible[field] ? `Hide ${labels[field]}` : `Show ${labels[field]}`}
                  aria-pressed={Boolean(visible[field])} className="px-3 border border-l-0 brand-border rounded-r-lg brand-text-muted">
                  <i className={visible[field] ? "fas fa-eye-slash" : "fas fa-eye"} aria-hidden="true" />
                </button>
              </div>
              {errors[field] ? <p id={`${field}-error`} role="alert" className="m-0 mt-1 text-xs text-red-700">{errors[field]}</p> : null}
            </div>
          ))}
          {message && !message.includes("successfully") ? <p role="alert" className="m-0 text-sm text-red-700">{message}</p> : null}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {!requiredChange ? <button type="button" disabled={busy} onClick={() => router.back()} className="px-4 py-2 rounded-lg bg-gray-200 brand-text text-sm font-semibold disabled:opacity-60">Cancel</button> : null}
            <button type="submit" disabled={busy || Object.keys(validate(values, requiredChange)).length > 0}
              className="px-4 py-2 rounded-lg brand-button text-sm font-semibold disabled:opacity-60">
              {busy ? "Saving…" : "Save Password"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
