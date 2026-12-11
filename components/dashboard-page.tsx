"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, Banknote, Calculator, CalendarClock, CircleAlert, Wallet, WalletCards } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Loan = {
  id: string; name: string; bankName: string; principalMinor: number; currentEmiMinor: number;
  totalPaidMinor: number; principalPaidMinor: number; interestPaidMinor: number; currentOutstandingMinor: number;
  installmentsPaid: number; totalInstallments: number; nextDueDate: string | null; status: string;
  overdueCount?: number; overdueAmountMinor?: number; monthDueMinor?: number;
};

function dateInDhaka() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }

export function DashboardPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadLoans = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/loans", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load your financial overview.");
      setLoans(payload.loans ?? []);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Unable to load your financial overview."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadLoans(); }, [loadLoans]);

  const totals = useMemo(() => {
    const active = loans.filter((loan) => loan.status !== "closed");
    const borrowed = loans.reduce((sum, loan) => sum + loan.principalMinor, 0);
    const paid = loans.reduce((sum, loan) => sum + loan.totalPaidMinor, 0);
    const principalPaid = loans.reduce((sum, loan) => sum + loan.principalPaidMinor, 0);
    const interestPaid = loans.reduce((sum, loan) => sum + loan.interestPaidMinor, 0);
    const outstanding = active.reduce((sum, loan) => sum + loan.currentOutstandingMinor, 0);
    const thisMonth = dateInDhaka().slice(0, 7);
    const dueThisMonth = active.reduce((sum, loan) => sum + (loan.monthDueMinor ?? (loan.nextDueDate?.slice(0, 7) === thisMonth ? loan.currentEmiMinor : 0)), 0);
    const overdueCount = active.reduce((sum, loan) => sum + (loan.overdueCount ?? (loan.status === "overdue" ? 1 : 0)), 0);
    const overdueAmount = active.reduce((sum, loan) => sum + (loan.overdueAmountMinor ?? 0), 0);
    const paidProgress = borrowed > 0 ? Math.min(100, Math.round((principalPaid / borrowed) * 100)) : 0;
    return { active: active.length, borrowed, paid, principalPaid, interestPaid, outstanding, dueThisMonth, overdueCount, overdueAmount, paidProgress, closed: loans.length - active.length };
  }, [loans]);

  const upcoming = useMemo(() => {
    const today = dateInDhaka();
    return loans.filter((loan) => loan.status !== "closed" && loan.nextDueDate).sort((a, b) => String(a.nextDueDate).localeCompare(String(b.nextDueDate))).slice(0, 5).map((loan) => ({
      ...loan,
      overdue: Boolean(loan.nextDueDate && loan.nextDueDate < today),
    }));
  }, [loans]);

  const dateLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date()).toUpperCase();

  return (
    <>
      <div className="page-heading dashboard-heading">
        <div className="dashboard-heading-content">
          <div className="eyebrow">{dateLabel}</div>
          <div className="dashboard-title-row">
            <h1>Financial Dashboard</h1>
            <div className="heading-actions">
              <Link href="/loans" className="button button-primary dashboard-profile-action" aria-label="Manage loan profiles" title="Manage loan profiles">
                <WalletCards size={16} />
                <span>Manage loan profiles</span>
              </Link>
            </div>
          </div>
          <p>A clear overview of your loans, repayments and upcoming commitments.</p>
        </div>
      </div>

      {loadError && <div className="alert alert-error"><CircleAlert size={17} /><span>{loadError}</span><button onClick={() => void loadLoans()}>Retry</button></div>}

      {loading ? <div className="dashboard-skeleton"><div className="skeleton-metrics">{Array.from({ length: 4 }, (_, i) => <div className="skeleton-card" key={i}><div className="skeleton-line short" /><div className="skeleton-line large" /><div className="skeleton-line medium" /></div>)}</div><div className="skeleton-card skeleton-table"><div className="skeleton-line medium" />{Array.from({ length: 4 }, (_, i) => <div className="skeleton-row" key={i}><span /><span /><span /><span /></div>)}</div></div> : (
        <>
          <section className="overview-grid" aria-label="Financial summary">
            <div className="overview-card primary-metric">
              <div className="metric-topline"><span>Outstanding principal</span><span className="metric-icon"><Wallet size={17} /></span></div>
              <div className="metric-value">{formatMoney(totals.outstanding)}</div>
              <div className="metric-foot"><span className="metric-context">Across {totals.active} active {totals.active === 1 ? "loan" : "loans"}</span><span className="metric-mark"><Activity size={14} /> Current</span></div>
              <div className="metric-accent-line" />
            </div>
            <MetricCard label="Total EMI paid" value={formatMoney(totals.paid)} caption={`${formatMoney(totals.principalPaid)} principal · ${formatMoney(totals.interestPaid)} interest`} icon={<Banknote size={17} />} tone="green" />
            <MetricCard label="Original amount borrowed" value={formatMoney(totals.borrowed)} caption="Combined original principal" icon={<WalletCards size={17} />} tone="blue" />
            <MetricCard label="This month's EMI" value={formatMoney(totals.dueThisMonth)} caption="Scheduled installments due this month" icon={<CalendarClock size={17} />} tone="amber" />
          </section>

          <section className="secondary-metrics">
            <div className="secondary-metric"><span className="secondary-label">Total principal repaid</span><strong>{formatMoney(totals.principalPaid)}</strong><div className="progress-track"><span style={{ width: `${totals.paidProgress}%` }} /></div><span className="secondary-foot">{totals.paidProgress}% of original principal</span></div>
            <div className="secondary-metric"><span className="secondary-label">Interest paid to date</span><strong>{formatMoney(totals.interestPaid)}</strong><span className="secondary-foot">Actual interest from recorded payments</span></div>
            <div className={`secondary-metric ${totals.overdueCount ? "attention-metric" : ""}`}><span className="secondary-label">Overdue installments</span><strong>{totals.overdueCount} <small>items</small></strong><span className="secondary-foot">{formatMoney(totals.overdueAmount)} scheduled amount due</span></div>
            <div className="secondary-metric"><span className="secondary-label">Loan profiles</span><strong>{String(loans.length).padStart(2, "0")}</strong><span className="secondary-foot">{totals.active} active · {totals.closed} closed</span></div>
          </section>

          <section className="dashboard-columns">
            <div className="upcoming-card">
              <div className="section-heading"><div><div className="eyebrow">PAYMENT TRACKER</div><h2>Upcoming Installments</h2><p>Your next due dates across active loan profiles.</p></div><Link href="/loans" className="text-link">All loans <ArrowRight size={14} /></Link></div>
              {upcoming.length ? <div className="upcoming-list">{upcoming.map((loan) => <Link href={`/loans/${loan.id}`} className="upcoming-row" key={loan.id}>
                <div className="bank-monogram">{(loan.bankName || loan.name).slice(0, 1).toUpperCase()}</div>
                <div className="upcoming-identity"><strong>{loan.name}</strong><span>{loan.bankName} · {formatDate(loan.nextDueDate)}</span></div>
                <div className="upcoming-amount"><strong>{formatMoney(loan.currentEmiMinor)}</strong><span className={loan.overdue ? "due-overdue" : ""}>{loan.overdue ? "Past due" : "Scheduled"}</span></div>
                <ArrowRight size={15} className="upcoming-arrow" />
              </Link>)}</div> : <div className="upcoming-empty"><CalendarClock size={22} /><strong>No upcoming installments</strong><span>Create a loan profile to see its next payment here.</span><Link href="/loans" className="button button-secondary button-compact">Open loan profiles</Link></div>}
            </div>

            <aside className="quick-card">
              <div className="eyebrow">TOOLS & WORKSPACE</div>
              <h2>What Would You Like to Do?</h2>
              <p>Keep loan records and independent estimates in their own places.</p>
              <Link href="/loans" className="quick-link"><span className="quick-link-icon"><WalletCards size={17} /></span><span><strong>Loan profiles</strong><small>Create, review and track existing loans</small></span><ArrowRight size={15} /></Link>
              <Link href="/calculator" className="quick-link"><span className="quick-link-icon"><Calculator size={17} /></span><span><strong>EMI calculator</strong><small>Estimate installments without saving a loan</small></span><ArrowRight size={15} /></Link>
              <div className="quick-note">Calculations are estimates. Confirm the bank's actual schedule and charges before making financial decisions.</div>
            </aside>
          </section>
        </>
      )}
    </>
  );
}

function MetricCard({ label, value, caption, icon, tone }: { label: string; value: string; caption: string; icon: React.ReactNode; tone: string }) {
  return <div className={`overview-card metric-${tone}`}><div className="metric-topline"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-foot"><span className="metric-context">{caption}</span></div></div>;
}
