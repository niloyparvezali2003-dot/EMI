"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowRight,
  Check,
  Fingerprint,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";

type PinLockProps = {
  configured: boolean;
  reason?: string;
  onUnlocked: () => Promise<void>;
};

type UnlockResponse = {
  error?: string;
};

const workspaceFeatures = [
  "Loan profiles in one place",
  "Installment and payment history",
  "A clear view of outstanding balances",
];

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
        throw new Error(
          payload.error ||
            (response.status === 401
              ? "That PIN isn't correct. Please try again."
              : "We couldn't unlock your workspace. Please try again."),
        );
      }

      setPin("");
      await onUnlocked();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to unlock your workspace. Please try again.",
      );
      setPin("");
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  const setupMessage =
    reason === "network"
      ? "Unable to reach the application server. Check your connection and refresh the page."
      : reason === "pin"
        ? "APP_PIN_HASH is missing or invalid. Set the complete scrypt hash as the value in Vercel Environment Variables, without the APP_PIN_HASH= prefix, then redeploy."
        : reason === "session-secret"
          ? "SESSION_SECRET is missing or too short. Set a random secret of at least 32 characters in Vercel, then redeploy."
          : reason === "session"
            ? "The app could not verify its session with Firestore. Check the Firebase service-account credentials and Firestore access in Vercel."
            : "Firebase Admin is not configured. Check FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in Vercel.";

  return (
    <main className="pem-login-screen">
      <section className="pem-login-shell" aria-label="Private EMI Manager sign in">
        <aside className="pem-brand-panel">
          <div className="pem-brand-orbit pem-brand-orbit-one" aria-hidden="true" />
          <div className="pem-brand-orbit pem-brand-orbit-two" aria-hidden="true" />
          <div className="pem-brand-panel-content">
            <header className="pem-brand-lockup" aria-label="Private EMI Manager">
              <Image
                src="/brand/emi-app-icon-192.png"
                alt=""
                width={50}
                height={50}
                priority
                className="pem-brand-icon"
              />
              <div className="pem-brand-wordmark">
                <span>Private EMI Manager</span>
                <small>Personal finance workspace</small>
              </div>
            </header>

            <div className="pem-brand-message">
              <span className="pem-eyebrow">
                <span className="pem-eyebrow-dot" /> PRIVATE BY DESIGN
              </span>
              <h2>
                Your loans.
                <br />
                <em>Under control.</em>
              </h2>
              <p>
                A focused space to keep your loan details, installments, and
                payment history clear and organized.
              </p>

              <ul className="pem-feature-list">
                {workspaceFeatures.map((feature) => (
                  <li key={feature}>
                    <span className="pem-feature-check">
                      <Check size={13} strokeWidth={2.5} aria-hidden="true" />
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <footer className="pem-brand-foot">
              <span className="pem-brand-foot-icon">
                <LockKeyhole size={14} aria-hidden="true" />
              </span>
              <span>YOUR FINANCIAL RECORDS. YOUR SPACE.</span>
            </footer>
          </div>
        </aside>

        <section className="pem-auth-panel" aria-labelledby="pem-login-title">
          <div className="pem-auth-topline">
            <span className="pem-owner-badge">
              <span /> OWNER ACCESS
            </span>
            <span className="pem-auth-index">01 / PRIVATE ACCESS</span>
          </div>

          <div className="pem-auth-main">
            <div className="pem-auth-emblem" aria-hidden="true">
              <Fingerprint size={31} strokeWidth={1.45} />
            </div>

            <div className="pem-auth-heading">
              <span className="pem-auth-kicker">WELCOME BACK</span>
              <h1 id="pem-login-title">Unlock your workspace</h1>
              <p>Enter your six-digit PIN to securely continue.</p>
            </div>

            {!configured ? (
              <div className="pem-config-alert" role="alert">
                <ShieldCheck size={20} aria-hidden="true" />
                <div>
                  <strong>Setup required</strong>
                  <span>{setupMessage}</span>
                </div>
              </div>
            ) : (
              <form className="pem-login-form" onSubmit={submit}>
                <div className="pem-pin-label-row">
                  <label htmlFor="pem-owner-pin">Six-digit access PIN</label>
                  <span>6 DIGITS</span>
                </div>

                <div
                  className="pem-pin-entry"
                  onClick={() => inputRef.current?.focus()}
                >
                  <input
                    ref={inputRef}
                    id="pem-owner-pin"
                    className="pem-pin-input"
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
                    aria-describedby={error ? "pem-pin-error" : undefined}
                    disabled={busy}
                    autoFocus
                  />
                  <div className="pem-pin-slots" aria-hidden="true">
                    {Array.from({ length: 6 }, (_, index) => (
                      <span
                        key={index}
                        className={[
                          "pem-pin-slot",
                          pin.length > index ? "is-filled" : "",
                          pin.length === index ? "is-current" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      />
                    ))}
                  </div>
                </div>

                <div className="pem-feedback" aria-live="polite">
                  {error && (
                    <p id="pem-pin-error" className="pem-login-error" role="alert">
                      {error}
                    </p>
                  )}
                </div>

                <button
                  className="pem-login-button"
                  type="submit"
                  disabled={busy || pin.length !== 6}
                >
                  <span>{busy ? "Verifying PIN…" : "Unlock workspace"}</span>
                  <span className="pem-button-arrow">
                    <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
                  </span>
                </button>
              </form>
            )}
          </div>

          <footer className="pem-auth-footer">
            <div className="pem-auth-security">
              <span className="pem-security-icon">
                <LockKeyhole size={14} aria-hidden="true" />
              </span>
              <span>Encrypted session</span>
              <i aria-hidden="true" />
              <span>Owner only</span>
            </div>
            <p>Your records are never displayed publicly.</p>
          </footer>
        </section>
      </section>

      <p className="pem-page-note">PRIVATE EMI MANAGER <span>·</span> PERSONAL USE ONLY</p>

      <style jsx>{`
        .pem-login-screen {
          --forest: #183f35;
          --forest-deep: #123329;
          --forest-soft: #285749;
          --gold: #d6ac45;
          --ivory: #f7f5ef;
          --ink: #213b32;
          --muted: #7c8780;
          box-sizing: border-box;
          min-height: 100vh;
          min-height: 100svh;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 18px;
          padding: max(28px, env(safe-area-inset-top)) 28px max(18px, env(safe-area-inset-bottom));
          background:
            radial-gradient(ellipse at 12% 12%, rgba(214, 172, 69, .085), transparent 27%),
            radial-gradient(ellipse at 90% 88%, rgba(24, 63, 53, .07), transparent 32%),
            var(--ivory);
          color: var(--ink);
        }

        .pem-login-screen *,
        .pem-login-screen *::before,
        .pem-login-screen *::after { box-sizing: border-box; }

        .pem-login-shell {
          display: grid;
          grid-template-columns: minmax(0, 1.03fr) minmax(0, .97fr);
          width: min(100%, 1080px);
          min-height: 650px;
          overflow: hidden;
          border: 1px solid rgba(226, 225, 214, .95);
          border-radius: 26px;
          background: #fff;
          box-shadow: 0 34px 90px rgba(28, 56, 45, .12), 0 5px 18px rgba(28, 56, 45, .035);
        }

        .pem-brand-panel {
          position: relative;
          min-width: 0;
          overflow: hidden;
          padding: 43px 48px 34px;
          background: linear-gradient(145deg, #1c4b3e 0%, #183f35 48%, #123329 100%);
          color: #f7f5ef;
        }

        .pem-brand-panel::before {
          position: absolute;
          right: -160px;
          bottom: -235px;
          width: 540px;
          height: 540px;
          border: 1px solid rgba(214, 172, 69, .16);
          border-radius: 50%;
          content: "";
          box-shadow: 0 0 0 38px rgba(214, 172, 69, .025), 0 0 0 78px rgba(214, 172, 69, .02);
          pointer-events: none;
        }

        .pem-brand-orbit {
          position: absolute;
          border: 1px solid rgba(241, 220, 164, .12);
          border-radius: 50%;
          pointer-events: none;
        }

        .pem-brand-orbit-one { top: 125px; right: -105px; width: 310px; height: 310px; }
        .pem-brand-orbit-two { top: 163px; right: -67px; width: 234px; height: 234px; }

        .pem-brand-panel-content {
          position: relative;
          z-index: 1;
          display: flex;
          flex-direction: column;
          min-height: 570px;
          height: 100%;
        }

        .pem-brand-lockup { display: flex; align-items: center; gap: 13px; }
        .pem-brand-icon {
          display: block;
          flex: 0 0 auto;
          width: 50px;
          height: 50px;
          border: 1px solid rgba(255,255,255,.16);
          border-radius: 15px;
          object-fit: cover;
          box-shadow: 0 7px 20px rgba(0,0,0,.16);
        }

        .pem-brand-wordmark { display: flex; min-width: 0; flex-direction: column; gap: 5px; }
        .pem-brand-wordmark span { color: #fffdf7; font-size: 12px; line-height: 1.2; font-weight: 800; letter-spacing: 1.05px; text-transform: uppercase; }
        .pem-brand-wordmark small { color: rgba(239, 239, 222, .65); font-size: 9px; line-height: 1.3; letter-spacing: .8px; }

        .pem-brand-message { width: min(100%, 430px); margin: auto 0; padding: 75px 0 68px; }
        .pem-eyebrow { display: inline-flex; align-items: center; gap: 9px; color: #e5cb83; font-size: 9px; font-weight: 760; letter-spacing: 1.85px; }
        .pem-eyebrow-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--gold); box-shadow: 0 0 0 4px rgba(214,172,69,.12); }
        .pem-brand-message h2 { margin: 23px 0 15px; color: #fffdf7; font-size: clamp(36px, 4.1vw, 49px); line-height: 1.12; font-weight: 560; letter-spacing: -2.1px; }
        .pem-brand-message h2 em { color: #e3c77c; font-style: normal; }
        .pem-brand-message > p { max-width: 355px; margin: 0; color: rgba(246, 246, 232, .7); font-size: 13px; line-height: 1.8; }

        .pem-feature-list { display: grid; gap: 15px; margin: 35px 0 0; padding: 0; list-style: none; }
        .pem-feature-list li { display: flex; align-items: center; gap: 11px; color: rgba(250, 249, 239, .88); font-size: 11px; line-height: 1.45; }
        .pem-feature-check { display: grid; flex: 0 0 auto; width: 21px; height: 21px; place-items: center; border: 1px solid rgba(226, 202, 135, .36); border-radius: 7px; background: rgba(214, 172, 69, .1); color: #e5c979; }

        .pem-brand-foot { display: flex; align-items: center; gap: 10px; padding-top: 18px; border-top: 1px solid rgba(255,255,255,.13); color: rgba(241, 239, 221, .58); font-size: 8px; font-weight: 700; letter-spacing: 1.45px; }
        .pem-brand-foot-icon { display: grid; width: 27px; height: 27px; place-items: center; border: 1px solid rgba(214,172,69,.26); border-radius: 8px; color: #e3c574; }

        .pem-auth-panel {
          display: flex;
          min-width: 0;
          flex-direction: column;
          justify-content: space-between;
          padding: 35px 46px 28px;
          background: linear-gradient(180deg, #fff 0%, #fffefa 100%);
        }

        .pem-auth-topline { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .pem-owner-badge { display: inline-flex; align-items: center; gap: 8px; padding: 8px 11px; border: 1px solid #e7ece5; border-radius: 999px; background: #fbfcf8; color: #5f7167; font-size: 8px; font-weight: 800; letter-spacing: 1.1px; white-space: nowrap; }
        .pem-owner-badge > span { width: 6px; height: 6px; border-radius: 50%; background: #a78b3d; box-shadow: 0 0 0 3px rgba(214,172,69,.13); }
        .pem-auth-index { color: #b1b5aa; font-size: 8px; font-weight: 700; letter-spacing: 1.15px; white-space: nowrap; }

        .pem-auth-main { width: min(100%, 390px); margin: auto; padding: 45px 0 40px; }
        .pem-auth-emblem { display: grid; width: 62px; height: 62px; place-items: center; margin-bottom: 29px; border: 1px solid rgba(214,172,69,.32); border-radius: 19px; background: linear-gradient(145deg, #1d4a3e, #14372e); color: #e2c36d; box-shadow: 0 9px 22px rgba(24,63,53,.14), inset 0 1px 0 rgba(255,255,255,.12); }
        .pem-auth-kicker { color: #a68b4c; font-size: 9px; font-weight: 800; letter-spacing: 1.9px; }
        .pem-auth-heading h1 { margin: 10px 0 9px; color: #1b4035; font-size: clamp(27px, 3vw, 34px); line-height: 1.17; font-weight: 590; letter-spacing: -1.35px; }
        .pem-auth-heading p { margin: 0; color: #808981; font-size: 12px; line-height: 1.7; }

        .pem-login-form { margin-top: 38px; }
        .pem-pin-label-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 13px; }
        .pem-pin-label-row label { color: #4b5f54; font-size: 10px; font-weight: 760; letter-spacing: .35px; }
        .pem-pin-label-row > span { color: #a8a99d; font-size: 8px; font-weight: 750; letter-spacing: 1.05px; }

        .pem-pin-entry { position: relative; display: flex; min-height: 58px; align-items: center; justify-content: center; border: 1px solid #e8ebe3; border-radius: 12px; background: #fbfcf9; cursor: text; transition: border-color .16s ease, box-shadow .16s ease, background .16s ease; }
        .pem-pin-entry:focus-within { border-color: rgba(178,145,58,.8); background: #fffefa; box-shadow: 0 0 0 4px rgba(214,172,69,.12); }
        .pem-pin-input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; border: 0; outline: 0; opacity: 0; cursor: text; }
        .pem-pin-slots { display: flex; justify-content: center; gap: clamp(7px, 1.25vw, 12px); pointer-events: none; }
        .pem-pin-slot { position: relative; display: block; width: clamp(35px, 3.65vw, 42px); height: 42px; border: 1px solid #dfe5dc; border-radius: 9px; background: #fff; box-shadow: inset 0 1px 2px rgba(30,52,42,.025); transition: border-color .16s ease, background .16s ease, box-shadow .16s ease; }
        .pem-pin-slot.is-current { border-color: #c6a14c; box-shadow: 0 0 0 2px rgba(214,172,69,.12); }
        .pem-pin-slot.is-filled { border-color: #c4b176; background: #fbf7e9; }
        .pem-pin-slot.is-filled::after { position: absolute; top: 50%; left: 50%; width: 8px; height: 8px; border-radius: 50%; background: #9b792c; content: ""; transform: translate(-50%, -50%); }

        .pem-feedback { display: flex; min-height: 35px; align-items: center; }
        .pem-login-error { margin: 0; color: #a24e47; font-size: 10px; line-height: 1.5; }
        .pem-login-button { display: flex; width: 100%; min-height: 52px; align-items: center; justify-content: space-between; gap: 12px; padding: 0 14px 0 19px; border: 1px solid var(--forest); border-radius: 11px; background: var(--forest); color: white; font: inherit; font-size: 11px; font-weight: 740; letter-spacing: .15px; box-shadow: 0 8px 17px rgba(24,63,53,.16), inset 0 1px 0 rgba(255,255,255,.1); cursor: pointer; transition: background .16s ease, border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
        .pem-login-button > span:first-child { flex: 1; text-align: center; padding-left: 26px; }
        .pem-button-arrow { display: grid; width: 30px; height: 30px; place-items: center; border: 1px solid rgba(255,255,255,.19); border-radius: 8px; background: rgba(255,255,255,.09); }
        .pem-login-button:hover:not(:disabled) { border-color: var(--forest-soft); background: var(--forest-soft); box-shadow: 0 10px 21px rgba(24,63,53,.2); }
        .pem-login-button:active:not(:disabled) { transform: translateY(1px); }
        .pem-login-button:disabled { opacity: .48; cursor: not-allowed; box-shadow: none; }
        .pem-login-button:focus-visible { outline: 3px solid rgba(214,172,69,.45); outline-offset: 3px; }

        .pem-config-alert { display: flex; gap: 12px; align-items: flex-start; margin-top: 32px; padding: 15px; border: 1px solid #eadfc2; border-radius: 12px; background: #fbf7ed; color: #866b37; text-align: left; }
        .pem-config-alert > svg { flex: 0 0 auto; margin-top: 1px; }
        .pem-config-alert strong, .pem-config-alert span { display: block; }
        .pem-config-alert strong { margin-bottom: 5px; font-size: 11px; }
        .pem-config-alert span { font-size: 10px; line-height: 1.6; }

        .pem-auth-footer { padding-top: 18px; border-top: 1px solid #edf0e9; text-align: center; }
        .pem-auth-security { display: flex; align-items: center; justify-content: center; gap: 9px; color: #849087; font-size: 9px; }
        .pem-security-icon { display: grid; width: 25px; height: 25px; place-items: center; border: 1px solid #eee6d0; border-radius: 8px; color: #a1843d; }
        .pem-auth-security i { width: 3px; height: 3px; border-radius: 50%; background: #c9bd9c; }
        .pem-auth-footer p { margin: 9px 0 0; color: #b0b3a9; font-size: 8px; line-height: 1.4; }
        .pem-page-note { margin: 0; color: #aaa99d; font-size: 8px; font-weight: 700; letter-spacing: 1.5px; text-align: center; }
        .pem-page-note span { padding: 0 5px; color: #c3a24f; }

        @media (max-width: 900px) {
          .pem-login-screen { justify-content: flex-start; padding: 22px 18px 15px; }
          .pem-login-shell { width: min(100%, 620px); grid-template-columns: minmax(0, 1fr); min-height: 0; border-radius: 22px; }
          .pem-brand-panel { padding: 25px 30px 24px; }
          .pem-brand-panel-content { min-height: 0; }
          .pem-brand-lockup { gap: 11px; }
          .pem-brand-icon { width: 43px; height: 43px; border-radius: 13px; }
          .pem-brand-wordmark span { font-size: 10px; }
          .pem-brand-wordmark small { font-size: 8px; }
          .pem-brand-message { width: 100%; padding: 31px 0 27px; }
          .pem-brand-message h2 { margin: 13px 0 8px; font-size: 31px; letter-spacing: -1.2px; }
          .pem-brand-message > p { max-width: 440px; font-size: 11px; }
          .pem-eyebrow { font-size: 8px; }
          .pem-feature-list { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 22px; }
          .pem-feature-list li { align-items: flex-start; gap: 7px; font-size: 9px; }
          .pem-feature-check { width: 19px; height: 19px; }
          .pem-brand-foot { display: none; }
          .pem-brand-orbit-one { top: 35px; right: -125px; width: 270px; height: 270px; }
          .pem-brand-orbit-two { top: 70px; right: -90px; width: 200px; height: 200px; }
          .pem-auth-panel { min-height: 500px; padding: 25px 36px 22px; }
          .pem-auth-main { padding: 28px 0; }
          .pem-auth-emblem { width: 54px; height: 54px; margin-bottom: 22px; border-radius: 16px; }
          .pem-login-form { margin-top: 29px; }
        }

        @media (max-width: 520px) {
          .pem-login-screen { gap: 12px; padding: max(12px, env(safe-area-inset-top)) 11px max(12px, env(safe-area-inset-bottom)); }
          .pem-login-shell { border-radius: 18px; }
          .pem-brand-panel { padding: 19px 20px 18px; }
          .pem-brand-icon { width: 39px; height: 39px; border-radius: 11px; }
          .pem-brand-wordmark span { font-size: 9px; letter-spacing: .8px; }
          .pem-brand-wordmark small { font-size: 7px; letter-spacing: .5px; }
          .pem-brand-message { padding: 23px 0 0; }
          .pem-brand-message h2 { margin: 11px 0 6px; font-size: 27px; }
          .pem-brand-message > p { max-width: 340px; font-size: 10px; line-height: 1.6; }
          .pem-feature-list { display: none; }
          .pem-auth-panel { min-height: 0; padding: 18px 20px 18px; }
          .pem-auth-index { font-size: 7px; letter-spacing: .8px; }
          .pem-owner-badge { padding: 7px 9px; font-size: 7px; }
          .pem-auth-main { padding: 28px 0 24px; }
          .pem-auth-emblem { width: 49px; height: 49px; margin-bottom: 18px; border-radius: 14px; }
          .pem-auth-heading h1 { margin-top: 8px; font-size: 27px; }
          .pem-auth-heading p { font-size: 11px; }
          .pem-login-form { margin-top: 25px; }
          .pem-pin-entry { min-height: 55px; }
          .pem-pin-slots { gap: clamp(6px, 2vw, 10px); }
          .pem-pin-slot { width: clamp(34px, 9.8vw, 40px); height: 40px; border-radius: 8px; }
          .pem-login-button { min-height: 49px; }
          .pem-auth-footer { padding-top: 14px; }
          .pem-page-note { font-size: 7px; letter-spacing: 1.1px; }
        }

        @media (max-width: 350px) {
          .pem-brand-panel { padding-right: 16px; padding-left: 16px; }
          .pem-auth-panel { padding-right: 15px; padding-left: 15px; }
          .pem-auth-index { display: none; }
          .pem-pin-slot { width: 32px; height: 38px; }
          .pem-pin-slots { gap: 6px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .pem-pin-entry, .pem-pin-slot, .pem-login-button { transition: none; }
        }
      `}</style>
    </main>
  );
}
