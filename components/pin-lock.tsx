"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";

type PinLockProps = {
  configured: boolean;
  reason?: string;
  onUnlocked: () => Promise<void>;
};

type UnlockResponse = {
  error?: string;
};

export function PinLock({ configured, reason, onUnlocked }: PinLockProps) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pin.length !== 6 || !configured || busy) return;

    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      const payload = (await response.json().catch(() => ({}))) as UnlockResponse;

      if (!response.ok) {
        const message = response.status === 401
          ? payload.error || "That PIN isn't correct. Please try again."
          : payload.error || "We couldn't unlock your workspace. Please try again.";
        throw new Error(message);
      }

      setPin("");
      await onUnlocked();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to unlock your workspace. Please try again.");
      setPin("");
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  const setupMessage = reason === "network"
    ? "Unable to reach the application server. Check your connection and refresh the page."
    : reason === "pin"
      ? "APP_PIN_HASH is missing or invalid. Set the complete scrypt hash as the value in Vercel Environment Variables, without the APP_PIN_HASH= prefix, then redeploy."
      : reason === "session-secret"
        ? "SESSION_SECRET is missing or too short. Set a random secret of at least 32 characters in Vercel, then redeploy."
        : reason === "session"
          ? "The app could not verify its session with Firestore. Check the Firebase service-account credentials and Firestore access in Vercel."
          : "Firebase Admin is not configured. Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in Vercel.";

  return (
    <main className="pin-login-screen">
      <div className="pin-login-content">
        <header className="pin-login-brand" aria-label="Private EMI Manager">
          <Image
            className="pin-login-brand-icon"
            src="/brand/emi-app-icon-192.png"
            alt=""
            width={52}
            height={52}
            priority
          />
          <div className="pin-login-brand-copy">
            <span className="pin-login-brand-name">Private EMI Manager</span>
            <span className="pin-login-brand-caption">Premium Financial Management</span>
          </div>
        </header>

        <section className="pin-login-card" aria-labelledby="pin-login-title">
          <div className="pin-login-emblem" aria-hidden="true">
            <Fingerprint size={30} strokeWidth={1.55} />
          </div>

          <h1 id="pin-login-title">Welcome back.</h1>
          <p className="pin-login-subtitle">
            Your financial records are private. Enter your secure PIN to continue.
          </p>

          {!configured ? (
            <div className="pin-login-config" role="alert">
              <ShieldCheck size={19} aria-hidden="true" />
              <div>
                <strong>Setup required</strong>
                <span>{setupMessage}</span>
              </div>
            </div>
          ) : (
            <form className="pin-login-form" onSubmit={submit}>
              <label className="pin-login-label" htmlFor="owner-pin">
                Six-digit access PIN
              </label>

              <div className="pin-login-input-wrap" onClick={() => inputRef.current?.focus()}>
                <input
                  ref={inputRef}
                  id="owner-pin"
                  className="pin-login-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={pin}
                  onChange={(event) => {
                    setPin(event.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  aria-label="Six-digit access PIN"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "pin-login-error" : undefined}
                  disabled={busy}
                />

                <div className="pin-login-slots" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, index) => (
                    <span
                      key={index}
                      className={[
                        "pin-login-slot",
                        pin.length > index ? "is-filled" : "",
                        pin.length === index ? "is-current" : "",
                      ].filter(Boolean).join(" ")}
                    />
                  ))}
                </div>
              </div>

              <div className="pin-login-message" aria-live="polite">
                {error && <p id="pin-login-error" className="pin-login-error">{error}</p>}
              </div>

              <button
                className="pin-login-submit"
                type="submit"
                disabled={busy || pin.length !== 6}
              >
                <span>{busy ? "Verifying PIN…" : "Unlock workspace"}</span>
                <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
              </button>
            </form>
          )}

          <footer className="pin-login-assurance">
            <LockKeyhole size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>Encrypted session</span>
            <i aria-hidden="true" />
            <span>Owner access only</span>
          </footer>
        </section>

        <p className="pin-login-private-note">Your records stay private and accessible only to you.</p>
      </div>

      <style jsx>{`
        .pin-login-screen {
          --login-forest: #183f35;
          --login-forest-hover: #245447;
          --login-gold: #d6ac45;
          --login-ivory: #f7f5ef;
          --login-ink: #263b34;
          --login-muted: #7b847e;
          min-height: 100vh;
          min-height: 100svh;
          width: 100%;
          display: grid;
          place-items: center;
          padding: max(34px, env(safe-area-inset-top)) 20px max(28px, env(safe-area-inset-bottom));
          background: var(--login-ivory);
          color: var(--login-ink);
        }

        .pin-login-content {
          width: min(100%, 420px);
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 25px;
          margin: auto;
        }

        .pin-login-brand {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 14px;
          min-height: 54px;
        }

        .pin-login-brand-icon {
          display: block;
          flex: 0 0 auto;
          width: 52px;
          height: 52px;
          object-fit: cover;
          border-radius: 14px;
          box-shadow: 0 5px 16px rgba(24, 63, 53, .14), 0 1px 2px rgba(24, 63, 53, .08);
        }

        .pin-login-brand-copy {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
        }

        .pin-login-brand-name {
          color: var(--login-forest);
          font-size: 12px;
          line-height: 1.25;
          font-weight: 800;
          letter-spacing: 1.35px;
          text-transform: uppercase;
        }

        .pin-login-brand-caption {
          color: #98958b;
          font-size: 8px;
          line-height: 1.3;
          font-weight: 650;
          letter-spacing: 1.55px;
          text-transform: uppercase;
        }

        .pin-login-card {
          width: 100%;
          padding: 39px 36px 25px;
          border: 1px solid rgba(225, 222, 211, .9);
          border-radius: 19px;
          background: rgba(255, 255, 255, .94);
          box-shadow: 0 22px 60px rgba(24, 63, 53, .085), 0 3px 10px rgba(24, 63, 53, .025);
          text-align: center;
        }

        .pin-login-emblem {
          width: 58px;
          height: 58px;
          display: grid;
          place-items: center;
          margin: 0 auto 19px;
          border-radius: 17px;
          background: var(--login-forest);
          color: var(--login-gold);
          box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 5px 12px rgba(24,63,53,.10);
        }

        .pin-login-card h1 {
          margin: 0;
          color: var(--login-forest);
          font-size: clamp(26px, 5vw, 30px);
          line-height: 1.2;
          font-weight: 570;
          letter-spacing: -1.15px;
        }

        .pin-login-subtitle {
          max-width: 300px;
          margin: 9px auto 28px;
          color: var(--login-muted);
          font-size: 11px;
          line-height: 1.7;
        }

        .pin-login-form { margin: 0; }

        .pin-login-label {
          display: block;
          margin: 0 0 14px;
          color: #706f66;
          font-size: 9px;
          line-height: 1.3;
          font-weight: 780;
          letter-spacing: 1.15px;
          text-transform: uppercase;
        }

        .pin-login-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 54px;
          margin: 0 auto;
          cursor: text;
          outline: none;
        }

        .pin-login-input {
          position: absolute;
          z-index: 2;
          inset: 0;
          width: 100%;
          height: 100%;
          margin: 0;
          border: 0;
          opacity: 0;
          cursor: text;
        }

        .pin-login-slots {
          display: flex;
          justify-content: center;
          gap: 9px;
          pointer-events: none;
        }

        .pin-login-slot {
          position: relative;
          display: block;
          width: 43px;
          height: 48px;
          border: 1px solid #e0e5dd;
          border-radius: 10px;
          background: #fdfdfb;
          box-shadow: inset 0 1px 2px rgba(30, 52, 42, .025);
          transition: border-color .16s ease, background .16s ease, box-shadow .16s ease;
        }

        .pin-login-slot.is-current {
          border-color: var(--login-gold);
          box-shadow: 0 0 0 3px rgba(214, 172, 69, .14), inset 0 1px 2px rgba(30,52,42,.025);
        }

        .pin-login-slot.is-filled {
          border-color: #d8c17c;
          background: #fbf7e9;
        }

        .pin-login-slot.is-filled::after {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #9b792c;
          content: "";
          transform: translate(-50%, -50%);
        }

        .pin-login-message {
          min-height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding-top: 5px;
        }

        .pin-login-error {
          margin: 0;
          color: #a14e48;
          font-size: 10px;
          line-height: 1.45;
        }

        .pin-login-submit {
          width: 100%;
          min-height: 49px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin: 0;
          padding: 0 18px;
          border: 1px solid var(--login-forest);
          border-radius: 10px;
          background: var(--login-forest);
          color: #fff;
          font: inherit;
          font-size: 11px;
          font-weight: 730;
          letter-spacing: .1px;
          box-shadow: 0 5px 12px rgba(24, 63, 53, .13), inset 0 1px 0 rgba(255,255,255,.1);
          cursor: pointer;
          transition: background .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease;
        }

        .pin-login-submit:hover:not(:disabled) {
          border-color: var(--login-forest-hover);
          background: var(--login-forest-hover);
          box-shadow: 0 7px 16px rgba(24, 63, 53, .17);
        }

        .pin-login-submit:active:not(:disabled) { transform: translateY(1px); }
        .pin-login-submit:disabled { opacity: .48; cursor: not-allowed; box-shadow: none; }
        .pin-login-submit:focus-visible { outline: 3px solid rgba(214,172,69,.45); outline-offset: 3px; }

        .pin-login-config {
          display: flex;
          gap: 11px;
          align-items: flex-start;
          padding: 14px;
          border: 1px solid #eadfc2;
          border-radius: 11px;
          background: #fbf7ed;
          color: #866b37;
          text-align: left;
        }

        .pin-login-config svg { flex: 0 0 auto; margin-top: 1px; }
        .pin-login-config strong, .pin-login-config span { display: block; }
        .pin-login-config strong { margin-bottom: 4px; font-size: 11px; }
        .pin-login-config span { font-size: 10px; line-height: 1.6; }

        .pin-login-assurance {
          min-height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          margin-top: 24px;
          padding-top: 15px;
          border-top: 1px solid #eceee7;
          color: #858d84;
          font-size: 9px;
          line-height: 1.4;
        }

        .pin-login-assurance svg { flex: 0 0 auto; color: #a78130; }
        .pin-login-assurance i { width: 3px; height: 3px; flex: 0 0 auto; border-radius: 50%; background: #c7b98d; }

        .pin-login-private-note {
          margin: -9px 0 0;
          color: #a09c91;
          font-size: 9px;
          line-height: 1.5;
          text-align: center;
        }

        @media (max-width: 480px) {
          .pin-login-screen { padding-right: 17px; padding-left: 17px; }
          .pin-login-content { gap: 21px; }
          .pin-login-card { padding: 34px 22px 22px; border-radius: 17px; }
          .pin-login-brand { gap: 11px; }
          .pin-login-brand-icon { width: 47px; height: 47px; border-radius: 13px; }
          .pin-login-brand-name { font-size: 10px; letter-spacing: 1.05px; }
          .pin-login-brand-caption { font-size: 7px; letter-spacing: 1.25px; }
          .pin-login-slots { gap: clamp(6px, 2vw, 9px); }
          .pin-login-slot { width: clamp(35px, 10vw, 43px); height: 46px; border-radius: 9px; }
        }

        @media (max-width: 350px) {
          .pin-login-card { padding-right: 16px; padding-left: 16px; }
          .pin-login-slot { width: 34px; height: 43px; }
          .pin-login-slots { gap: 6px; }
          .pin-login-assurance { gap: 6px; font-size: 8px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .pin-login-slot, .pin-login-submit { transition: none; }
        }
      `}</style>
    </main>
  );
}
