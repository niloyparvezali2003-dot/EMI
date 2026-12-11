"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Calculator, ChevronRight, LayoutDashboard, LockKeyhole, WalletCards } from "lucide-react";
import { PinLock } from "@/components/pin-lock";

interface SessionState { configured: boolean; active: boolean; reason?: string; }

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<SessionState | null>(null);
  const [locking, setLocking] = useState(false);
  const lastActivity = useRef(Date.now());

  const refreshSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const next = await response.json() as SessionState;
      setState(next);
      return next;
    } catch {
      setState({ configured: false, active: false, reason: "network" });
      return null;
    }
  }, []);

  useEffect(() => { void refreshSession(); }, [refreshSession]);

  useEffect(() => {
    const noteActivity = () => { lastActivity.current = Date.now(); };
    ["pointerdown", "keydown", "touchstart", "scroll", "mousemove"].forEach((name) => window.addEventListener(name, noteActivity, { passive: true }));
    const heartbeat = window.setInterval(() => {
      if (Date.now() - lastActivity.current < 90_000) void refreshSession();
    }, 60_000);
    return () => {
      ["pointerdown", "keydown", "touchstart", "scroll", "mousemove"].forEach((name) => window.removeEventListener(name, noteActivity));
      window.clearInterval(heartbeat);
    };
  }, [refreshSession]);

  const handleUnlock = async () => {
    await refreshSession();
    router.refresh();
  };

  const lock = async () => {
    setLocking(true);
    try {
      await fetch("/api/auth/lock", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      setState((current) => current ? { ...current, active: false } : current);
    } finally { setLocking(false); }
  };

  const isDashboard = pathname === "/";
  const isSchedule = pathname.endsWith("/schedule");
  const isLoan = pathname === "/loans" || pathname.startsWith("/loans/");
  const isLoanDetail = pathname.startsWith("/loans/") && pathname !== "/loans";
  const isCalculator = pathname === "/calculator";
  const pageLabel = isSchedule ? "Loan Schedule" : isLoanDetail ? "Loan Details" : isLoan ? "Loan Profiles" : isCalculator ? "EMI Calculator" : "Financial Dashboard";

  if (!state) return <div className="boot-screen"><div className="brand-mark"><Image className="brand-logo" src="/brand/emi-logo-symbol.svg" alt="Private EMI Manager" width={42} height={42} priority /></div><div className="skeleton-line" style={{ width: 150 }} /></div>;
  if (!state.active) return <PinLock configured={state.configured} reason={state.reason} onUnlocked={handleUnlock} />;

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark"><Image className="brand-logo" src="/brand/emi-logo-symbol.svg" alt="Private EMI Manager" width={42} height={42} priority /></div>
          <div className="sidebar-brand-copy"><span className="brand-caption" aria-hidden="true"><span className="brand-caption-line">{"PRIVATE EMI".split("").map((character, index) => <span key={index}>{character}</span>)}</span><span className="brand-caption-line">{"MANAGER".split("").map((character, index) => <span key={index}>{character}</span>)}</span></span></div>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          <Link href="/" className={`nav-item ${isDashboard ? "active" : ""}`}><LayoutDashboard size={17} /><span>Dashboard</span><ChevronRight size={14} className="nav-chevron" /></Link>
          <Link href="/loans" className={`nav-item ${isLoan ? "active" : ""}`}><WalletCards size={17} /><span>Loan Profiles</span><ChevronRight size={14} className="nav-chevron" /></Link>
          <Link href="/calculator" className={`nav-item ${isCalculator ? "active" : ""}`}><Calculator size={17} /><span>EMI Calculator</span><ChevronRight size={14} className="nav-chevron" /></Link>
        </nav>
        <p className="sidebar-note">Keep your loan details and due dates together, so you know what’s coming up.</p>
      </aside>
      <main className="main-workspace">
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-kicker">FINANCIAL WORKSPACE</span>
            <strong>{pageLabel}</strong>
          </div>
          <div className="topbar-actions">
            <button className="topbar-lock-button" aria-label="Lock application" title="Lock application" onClick={lock}><LockKeyhole size={16} /></button>
          </div>
        </header>
        <div className="page-container">{children}</div>
        <footer className="app-footer"><span>PRIVATE EMI MANAGER · PERSONAL FINANCE RECORDS</span></footer>
      </main>
      <nav className="mobile-bottom-nav" aria-label="Main navigation">
        <Link href="/" className={`mobile-bottom-nav-item ${isDashboard ? "active" : ""}`} aria-current={isDashboard ? "page" : undefined}>
          <LayoutDashboard size={20} strokeWidth={isDashboard ? 2.3 : 1.8} /><span>Dashboard</span>
        </Link>
        <Link href="/loans" className={`mobile-bottom-nav-item ${isLoan ? "active" : ""}`} aria-current={isLoan ? "page" : undefined}>
          <WalletCards size={20} strokeWidth={isLoan ? 2.3 : 1.8} /><span>Loan Profiles</span>
        </Link>
        <Link href="/calculator" className={`mobile-bottom-nav-item ${isCalculator ? "active" : ""}`} aria-current={isCalculator ? "page" : undefined}>
          <Calculator size={20} strokeWidth={isCalculator ? 2.3 : 1.8} /><span>EMI Calculator</span>
        </Link>
      </nav>
    </div>
  );
}
