"use client";

import Image from "next/image";
import { FormEvent, useRef, useState } from "react";
import { ArrowRight, Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";

export function PinLock({ configured, reason, onUnlocked }: { configured: boolean; reason?: string; onUnlocked: () => Promise<void> }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pin.length !== 6 || !configured) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to unlock the workspace.");
      setPin("");
      await onUnlocked();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to unlock."); setPin(""); inputRef.current?.focus(); }
    finally { setBusy(false); }
  }

  return (
    <main className="lock-screen">
      <div className="lock-top-brand" aria-label="Private EMI Manager">
        <Image className="lock-brand-icon" src="/brand/emi-app-icon-192.png" alt="" width={48} height={48} priority />
        <span className="lock-brand-caption">PRIVATE EMI MANAGER</span>
      </div>
      <div className="lock-card">
        <div className="lock-emblem"><Fingerprint size={28} strokeWidth={1.5} /></div>
        <h1>Welcome back.</h1>
        <p className="lock-subtitle">Your loan records are private. Enter your secure PIN to continue.</p>
        {!configured ? (
          <div className="config-warning"><ShieldCheck size={18} /><div><strong>Setup required</strong><span>{reason === "network"
              ? "Unable to reach the application server. Check your connection and refresh."
              : reason === "pin"
                ? "APP_PIN_HASH is missing or invalid. Set the complete scrypt hash as the value in Vercel Environment Variables, without the APP_PIN_HASH= prefix, then redeploy."
                : reason === "session-secret"
                  ? "SESSION_SECRET is missing or too short. Set a random secret of at least 32 characters in Vercel, then redeploy."
                  : reason === "session"
                    ? "The app could not verify its session with Firestore. Check the Firebase service-account credentials and Firestore access in Vercel."
                    : "Firebase Admin is not configured. Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in Vercel."}</span></div></div>
        ) : (
          <form onSubmit={submit}>
            <label className="field-label centered-label" htmlFor="owner-pin">SIX-DIGIT ACCESS PIN</label>
            <div className="pin-input-wrap" onClick={() => inputRef.current?.focus()}>
              <input ref={inputRef} id="owner-pin" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={pin} onChange={(event) => { setPin(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }} aria-label="Six digit PIN" autoFocus />
              <div className="pin-slots" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <span key={index} className={`pin-slot ${pin.length > index ? "filled" : ""} ${pin.length === index ? "current" : ""}`} />)}</div>
            </div>
            {error && <p className="form-error centered-error">{error}</p>}
            <button className="button button-primary button-full unlock-button" disabled={busy || pin.length !== 6}>{busy ? "Verifying…" : "Unlock"}<ArrowRight size={16} /></button>
          </form>
        )}
        <div className="lock-assurance"><LockKeyhole size={14} /><span>Encrypted session · No public accounts · Owner only</span></div>
      </div>
    </main>
  );
}
