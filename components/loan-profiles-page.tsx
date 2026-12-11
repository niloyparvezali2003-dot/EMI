"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays as CalendarDaysIcon, Check, ChevronDown, CircleAlert, CirclePlus, Plus, Search, ShieldCheck, SlidersHorizontal, WalletCards, X } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type Loan = {
  id: string; name: string; bankName: string; principalMinor: number; currentEmiMinor: number;
  totalPaidMinor: number; principalPaidMinor: number; interestPaidMinor: number; currentOutstandingMinor: number;
  installmentsPaid: number; totalInstallments: number; nextDueDate: string | null; status: string;
  createdAt?: string; overdueCount?: number; overdueAmountMinor?: number; monthDueMinor?: number;
};

type FilterKey = "all" | "active" | "overdue" | "closed";
type SortKey = "newest" | "oldest" | "borrowed_high" | "borrowed_low" | "paid_high" | "paid_low" | "outstanding_high" | "outstanding_low";

function dateInDhaka() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function minorFromInput(value: string) { const number = Number(value); if (!Number.isFinite(number) || number <= 0 || !/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Enter a valid amount."); return Math.round(number * 100); }

export function LoanProfilesPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const loadLoans = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/loans", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load loan profiles.");
      setLoans(payload.loans ?? []);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Unable to load loan profiles."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadLoans(); }, [loadLoans]);

  const visibleLoans = useMemo(() => {
    const today = dateInDhaka();
    const term = query.trim().toLowerCase();
    const items = loans.filter((loan) => {
      const computedStatus = loan.status === "closed" ? "closed" : loan.status === "overdue" || Boolean(loan.nextDueDate && loan.nextDueDate < today) ? "overdue" : "active";
      const statusMatch = filter === "all" || filter === computedStatus;
      const searchMatch = !term || `${loan.name} ${loan.bankName}`.toLowerCase().includes(term);
      return statusMatch && searchMatch;
    });
    const sorted = [...items];
    sorted.sort((a, b) => {
      switch (sort) {
        case "oldest": return String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""));
        case "borrowed_high": return b.principalMinor - a.principalMinor;
        case "borrowed_low": return a.principalMinor - b.principalMinor;
        case "paid_high": return b.totalPaidMinor - a.totalPaidMinor;
        case "paid_low": return a.totalPaidMinor - b.totalPaidMinor;
        case "outstanding_high": return b.currentOutstandingMinor - a.currentOutstandingMinor;
        case "outstanding_low": return a.currentOutstandingMinor - b.currentOutstandingMinor;
        default: return String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""));
      }
    });
    return sorted;
  }, [loans, filter, query, sort]);

  return (
    <>
      <div className="page-heading dashboard-heading">
        <div><div className="eyebrow">YOUR PORTFOLIO</div><h1>Loan Profiles</h1><p>Manage every loan independently, including separate loans from the same bank.</p></div>
      </div>

      {loadError && <div className="alert alert-error"><CircleAlert size={17} /><span>{loadError}</span><button onClick={() => void loadLoans()}>Retry</button></div>}

      {loading ? <div className="dashboard-skeleton"><div className="skeleton-card skeleton-table"><div className="skeleton-line medium" />{Array.from({ length: 6 }, (_, i) => <div className="skeleton-row" key={i}><span /><span /><span /><span /></div>)}</div></div> : (
        <section className="loan-section" id="loans">
          <div className="section-heading"><div><div className="eyebrow">ALL RECORDS</div><h2>Loan Portfolio <span className="count-chip">{loans.length}</span></h2><p>Search, filter and open a profile to review its schedule and repayment history.</p></div><button className="button button-secondary button-compact button-capsule" onClick={() => setCreateOpen(true)}><CirclePlus size={16} /> Add loan</button></div>
          <div className="table-toolbar">
            <div className="filter-tabs" role="tablist" aria-label="Filter loans">{(["all", "active", "overdue", "closed"] as FilterKey[]).map((item) => <button key={item} className={filter === item ? "selected" : ""} onClick={() => setFilter(item)} role="tab" aria-selected={filter === item}>{item[0].toUpperCase() + item.slice(1)}{item === "all" && <span>{loans.length}</span>}</button>)}</div>
            <div className="toolbar-controls"><label className="search-field"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search loans or banks" aria-label="Search loans" />{query && <button onClick={() => setQuery("")} aria-label="Clear search"><X size={13} /></button>}</label><label className="sort-select"><SlidersHorizontal size={14} /><select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} aria-label="Sort loan profiles"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="borrowed_high">Highest borrowed</option><option value="borrowed_low">Lowest borrowed</option><option value="paid_high">Highest paid</option><option value="paid_low">Lowest paid</option><option value="outstanding_high">Highest outstanding</option><option value="outstanding_low">Lowest outstanding</option></select><ChevronDown size={13} /></label></div>
          </div>
          {visibleLoans.length ? <div className="loan-table-wrap"><table className="loan-table"><thead><tr><th>LOAN PROFILE</th><th>ORIGINAL AMOUNT</th><th>MONTHLY EMI</th><th>TOTAL PAID</th><th>OUTSTANDING</th><th>REPAYMENT</th><th>NEXT DUE</th><th>STATUS</th><th /></tr></thead><tbody>{visibleLoans.map((loan) => <LoanTableRow key={loan.id} loan={loan} />)}</tbody></table></div> : <EmptyLoans hasAny={loans.length > 0} onCreate={() => setCreateOpen(true)} />}
        </section>
      )}
      <div className="dashboard-disclaimer"><ShieldCheck size={15} /><span>Stay on top of upcoming installments and see every repayment move you closer to your goals.</span></div>
      {createOpen && <CreateLoanModal onClose={() => setCreateOpen(false)} onCreated={(loanId) => { setCreateOpen(false); window.location.href = `/loans/${loanId}`; }} />}
    </>
  );
}

function LoanTableRow({ loan }: { loan: Loan }) {
  const progress = loan.principalMinor > 0 ? Math.min(100, Math.round(loan.principalPaidMinor / loan.principalMinor * 100)) : 0;
  const today = dateInDhaka();
  const status = loan.status === "closed" ? "closed" : loan.status === "overdue" || Boolean(loan.nextDueDate && loan.nextDueDate < today) ? "overdue" : "active";
  return <tr onClick={() => { window.location.href = `/loans/${loan.id}`; }} className="clickable-row"><td><div className="loan-identity"><div><strong>{loan.name}</strong><span>{loan.bankName}</span></div></div></td><td className="numeric-cell">{formatMoney(loan.principalMinor)}</td><td className="numeric-cell">{formatMoney(loan.currentEmiMinor)}</td><td className="numeric-cell">{formatMoney(loan.totalPaidMinor)}</td><td className="numeric-cell outstanding-cell">{formatMoney(loan.currentOutstandingMinor)}</td><td><div className="table-progress"><div className="table-progress-track"><span style={{ width: `${progress}%` }} /></div><small>{progress}%</small></div></td><td><span className="date-cell">{formatDate(loan.nextDueDate)}</span></td><td><StatusPill status={status} /></td><td><Link href={`/loans/${loan.id}`} className="row-arrow" aria-label={`Open ${loan.name}`}><ArrowUpRight size={16} /></Link></td></tr>;
}

function StatusPill({ status }: { status: string }) {
  return <span className={`status-pill status-${status}`}><span />{status === "active" ? "Active" : status === "overdue" ? "Overdue" : "Closed"}</span>;
}

function EmptyLoans({ hasAny, onCreate }: { hasAny: boolean; onCreate: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><WalletCards size={23} /></div><h3>{hasAny ? "No matching loans" : "Your loan records start here"}</h3><p>{hasAny ? "Try a different search term or change the selected filter." : "Create your first profile to start tracking EMI payments, principal and interest separately."}</p>{!hasAny && <button className="button button-primary" onClick={onCreate}><Plus size={16} /> Create your first loan</button>}</div>;
}

function CreateLoanModal({ onClose, onCreated }: { onClose: () => void; onCreated: (loanId: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<{ input: Record<string, unknown>; preview: { emiMinor: number; totalScheduledMinor: number; totalInterestMinor: number; maturityDate: string | null; installmentCount: number; firstPrincipalMinor: number; firstInterestMinor: number; finalInstallmentMinor: number; finalPaymentAdjustmentMinor: number; earlyMaturity: boolean; estimate: boolean } } | null>(null);
  async function previewTerms(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const bankEmi = String(form.get("bankEmi") || "").trim();
      const input: Record<string, unknown> = {
        name: String(form.get("name") || ""), bankName: String(form.get("bankName") || ""),
        reference: String(form.get("reference") || ""), category: String(form.get("category") || ""),
        notes: String(form.get("notes") || ""), principalMinor: minorFromInput(String(form.get("principal") || "")),
        currency: "BDT", disbursementDate: String(form.get("disbursementDate") || ""),
        firstDueDate: String(form.get("firstDueDate") || ""), paymentDay: Number(form.get("paymentDay")),
        annualRate: Number(form.get("annualRate")), tenureMonths: Number(form.get("tenureMonths")),
        calculationMethod: String(form.get("calculationMethod") || ""),
        dayCountBasis: String(form.get("dayCountBasis")) === "360" ? 360 : String(form.get("dayCountBasis")) === "365" ? 365 : String(form.get("dayCountBasis")) === "actual" ? "actual" : undefined,
      };
      if (bankEmi) { input.emiMinor = minorFromInput(bankEmi); input.preserveBankEmi = true; }
      const response = await fetch("/api/loans/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to calculate this loan schedule.");
      setReview({ input, preview: result });
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to review loan terms."); }
    finally { setBusy(false); }
  }

  async function createLoan() {
    if (!review) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/loans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(review.input) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to create loan.");
      onCreated(result.loan.id);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to create loan."); }
    finally { setBusy(false); }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="create-loan-title">
    <div className="modal-header"><div><div className="eyebrow">NEW PROFILE</div><h2 id="create-loan-title">{review ? "Review loan terms" : "Create a loan"}</h2><p>{review ? "Check the calculated figures before saving this financial record." : "Enter the terms from your bank's sanction letter or statement."}</p></div><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close dialog"><X size={18} /></button></div>
    {!review ? <form onSubmit={previewTerms}>
      <div className="form-section-title">Basic information</div>
      <div className="form-grid"><Field label="Loan name" name="name" placeholder="Enter a name for this loan" required /><Field label="Bank / lending institution" name="bankName" placeholder="Enter institution name" required /><Field label="Loan reference (optional)" name="reference" placeholder="Enter masked reference" /><Field label="Category (optional)" name="category" placeholder="Enter loan category" /></div>
      <div className="form-section-title form-section-spaced">Loan terms</div>
      <div className="form-grid three-cols"><Field label="Original principal (BDT)" name="principal" placeholder="Enter principal amount" type="number" min="0.01" step="0.01" required /><Field label="Annual interest rate (%)" name="annualRate" type="number" min="0" max="100" step="0.01" defaultValue="10" required /><Field label="Tenure (months)" name="tenureMonths" placeholder="Enter tenure" type="number" min="1" max="480" required /><Field label="Disbursement date" name="disbursementDate" type="date" required /><Field label="First EMI due date" name="firstDueDate" type="date" required /><Field label="Payment day of month" name="paymentDay" placeholder="Enter day (1–31)" type="number" min="1" max="31" required /></div>
      <div className="form-grid two-cols form-grid-bottom"><label className="field"><span>Interest calculation method</span><select name="calculationMethod" defaultValue="" required><option value="" disabled>Select calculation method</option><option value="reducing_monthly">Reducing balance · monthly</option><option value="reducing_daily">Reducing balance · daily</option><option value="flat_rate">Flat-rate interest</option></select></label><label className="field"><span>Daily interest day-count basis (optional)</span><select name="dayCountBasis" defaultValue=""><option value="">Use standard day-count basis</option><option value="actual">Actual / 365 (366 in leap year)</option><option value="365">Actual / 365</option><option value="360">30 / 360 basis</option></select></label></div>
      <div className="form-grid form-grid-bottom"><Field label="Bank-provided EMI (optional, BDT)" name="bankEmi" type="number" min="0.01" step="0.01" placeholder="Leave empty to calculate automatically" /></div>
      <label className="field field-full"><span>Notes (optional)</span><textarea name="notes" rows={2} placeholder="Add context or a reminder for this loan" /></label>
      <div className="form-hint"><ShieldCheck size={15} /><span>Review uses one server-side calculation engine. Enter the bank's EMI if it differs from the automatic reducing-balance estimate.</span></div>
      {error && <div className="alert alert-error compact-alert"><CircleAlert size={15} />{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Calculating…" : "Review loan terms"}<ArrowRight size={16} /></button></div>
    </form> : <div className="loan-review">
      <div className="review-summary-header">
        <div className="review-identity"><div className="review-mark"><WalletCards size={19} /></div><div className="review-identity-copy"><strong>{String(review.input.name)}</strong><span>{String(review.input.bankName)}</span></div></div>
        <div className="review-rate"><span>Annual interest rate</span><strong>{Number(review.input.annualRate).toFixed(2)}%</strong></div>
      </div>
      <div className="review-primary">
        <div className="review-primary-copy"><span>{review.preview.estimate ? "CALCULATED MONTHLY EMI" : "BANK-PROVIDED MONTHLY EMI"}</span><strong>{formatMoney(review.preview.emiMinor)}</strong><small>{review.preview.installmentCount} installments in the repayment schedule</small></div>
        <div className="review-maturity"><CalendarDaysIcon size={17} /><span>Scheduled maturity</span><strong>{formatDate(review.preview.maturityDate)}</strong></div>
      </div>
      <div className="review-section-heading">Repayment summary</div>
      <div className="review-grid">
        <div className="review-metric"><span>Original principal</span><strong>{formatMoney(Number(review.input.principalMinor))}</strong></div>
        <div className="review-metric"><span>Total scheduled repayment</span><strong>{formatMoney(review.preview.totalScheduledMinor)}</strong></div>
        <div className="review-metric"><span>Total scheduled interest</span><strong>{formatMoney(review.preview.totalInterestMinor)}</strong></div>
        <div className="review-metric review-split-metric"><span>First installment breakdown</span><div><small>Principal<strong>{formatMoney(review.preview.firstPrincipalMinor)}</strong></small><small>Interest<strong>{formatMoney(review.preview.firstInterestMinor)}</strong></small></div></div>
      </div>
      <div className="review-terms-strip"><span><small>Calculation method</small><strong>{String(review.input.calculationMethod).replaceAll("_", " ")}</strong></span><span><small>Loan tenure</small><strong>{String(review.input.tenureMonths)} months</strong></span><span><small>Currency</small><strong>BDT</strong></span></div>
      {review.preview.finalPaymentAdjustmentMinor > 100 && <div className="form-hint"><CircleAlert size={15} /><span>The final installment is {formatMoney(review.preview.finalInstallmentMinor)}, which is {formatMoney(review.preview.finalPaymentAdjustmentMinor)} above the regular EMI. Confirm that this final amount matches your bank's schedule before saving.</span></div>}
      {review.preview.earlyMaturity && !review.preview.estimate && <div className="form-hint"><CircleAlert size={15} /><span>The bank-provided EMI pays this balance off in fewer installments than the entered tenure. Check the number of installments against the bank schedule.</span></div>}
      <div className="form-hint"><ShieldCheck size={15} /><span>These are calculations based on the method and values entered, not a bank quote. Compare the schedule with your bank's sanction letter before saving.</span></div>
      {error && <div className="alert alert-error compact-alert"><CircleAlert size={15} />{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setReview(null)} disabled={busy}>Back to edit</button><button type="button" className="button button-primary" onClick={() => void createLoan()} disabled={busy}>{busy ? "Saving profile…" : "Confirm & create loan"}<Check size={16} /></button></div>
    </div>}
  </section></div>;
}

function Field({ label, name, placeholder, type = "text", required = false, min, max, step, defaultValue }: { label: string; name: string; placeholder?: string; type?: string; required?: boolean; min?: string; max?: string; step?: string; defaultValue?: string }) {
  return <label className="field"><span>{label}</span><input name={name} type={type} placeholder={placeholder} required={required} min={min} max={max} step={step} defaultValue={defaultValue} /></label>;
}
