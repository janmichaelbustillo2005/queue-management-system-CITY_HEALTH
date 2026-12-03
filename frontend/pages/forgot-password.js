import { useEffect, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import styles from "../styles/login.module.css";
import { OFFICE_IDENTITY } from "../lib/branding";
import { request } from "../lib/api";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState("");
  const [token, setToken] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage("");
    let result;
    try {
      if (step === "email") {
        result = await request("/auth/recovery/request", { method: "POST", authToken: null, body: JSON.stringify({ email: email.trim() }) });
        if (result.success && /^[a-f0-9-]{36}$/iu.test(result.challenge_id || "")) { setChallenge(result.challenge_id); setCooldown(result.cooldown || 60); setMessage(result.message); setStep("code"); }
        else if (result.success) setMessage("Recovery is temporarily unavailable. Please try again.");
        else setMessage(result.message || result.error || "Recovery is temporarily unavailable.");
      } else if (step === "code") {
        result = await request("/auth/recovery/verify", { method: "POST", authToken: null, body: JSON.stringify({ challenge_id: challenge, code }) });
        if (result.success) { setToken(result.reset_token); setStep("password"); }
        else setMessage(result.message || "The code is invalid or expired.");
      } else {
        result = await request("/auth/recovery/reset", { method: "POST", authToken: token, body: JSON.stringify({ new_password: password, confirm_password: confirmation }) });
        if (result.success) { setMessage(result.message); setStep("complete"); }
        else setMessage(result.message || result.error || "Password could not be reset.");
      }
    } catch (_error) { setMessage("Recovery is temporarily unavailable."); }
    finally { setBusy(false); }
  }
  async function resend() {
    if (busy || cooldown > 0 || !challenge) return;
    setBusy(true); setMessage("");
    try {
      const result = await request("/auth/recovery/resend", { method: "POST", authToken: null, body: JSON.stringify({ challenge_id: challenge }) });
      if (result.success) { setChallenge(result.challenge_id || challenge); setCooldown(result.cooldown || 60); setCode(""); setMessage(result.message || "If the email address is associated with an eligible account, a verification code will be sent."); }
      else setMessage(result.message || result.error || "Recovery is temporarily unavailable.");
    } catch (_error) { setMessage("Recovery is temporarily unavailable."); }
    finally { setBusy(false); }
  }
  const titles = { email: "Forgot Password?", code: "Verify OTP", password: "Create New Password", complete: "Password reset" };
  return <><Head><title>{titles[step]} | {OFFICE_IDENTITY.fullName}</title></Head>
    <main className="min-h-screen brand-bg-subtle flex items-center justify-center p-4">
      <section className="w-full max-w-lg bg-white border brand-border rounded-xl shadow-lg p-5 md:p-7">
        <h1 className="text-xl md:text-2xl font-bold brand-text">{titles[step]}</h1>
        <p className="brand-text-muted text-sm mt-2 mb-5">{step === "email" ? "Enter your registered email address to receive a verification code." : step === "code" ? "Enter the six-digit verification code sent to your registered email address." : step === "password" ? "Choose a new password for your account." : message}</p>
        {message && step !== "complete" ? <p role="status" className="text-sm brand-text-muted">{message}</p> : null}
        {step !== "complete" ? <form onSubmit={submit} className="space-y-4">
          {step === "email" ? <label className="block text-sm font-semibold brand-text">Email Address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your email address" className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" /></label> : null}
          {step === "code" ? <label className="block text-sm font-semibold brand-text">Verification code<input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={code} onChange={e => setCode(e.target.value.replace(/\D/gu, "").slice(0, 6))} className="mt-1 w-full px-4 py-2 rounded-lg border brand-border tracking-[0.4em]" /></label> : null}
          {step === "password" ? <><label className="block text-sm font-semibold brand-text">New Password<input required type="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" /></label><label className="block text-sm font-semibold brand-text">Confirm New Password<input required type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-1 w-full px-4 py-2 rounded-lg border brand-border" /></label></> : null}
          <button disabled={busy} className="w-full px-4 py-3 rounded-lg brand-button font-semibold disabled:opacity-60">{busy ? "Please wait…" : step === "email" ? "Send OTP" : step === "code" ? "Verify OTP" : "Reset Password"}</button>
        </form> : null}
        {step === "code" ? <button type="button" onClick={resend} disabled={busy || cooldown > 0} className="mt-3 text-sm brand-text-primary disabled:opacity-60">
          {busy ? "Sending…" : cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Didn't receive the code? Resend OTP"}
        </button> : null}
        <p className="mt-4 text-sm"><Link href="/login" className="brand-text-primary">Back to Login</Link></p>
      </section>
    </main>
  </>;
}
