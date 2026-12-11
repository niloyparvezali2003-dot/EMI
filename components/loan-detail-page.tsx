"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Banknote, CalendarDays, Check, CircleAlert, Clock3, Download, FileBarChart, FileText, History, Info, LockKeyhole, Plus, Printer, RefreshCw, ShieldCheck, SlidersHorizontal, TrendingUp, Wallet, X } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadPdfBlob, openPdfForPrint, reportFilename, requestPdfBlob } from "@/components/pdf-utils";

type Loan = {
  id: string; name: string; bankName: string; reference?: string; category?: string; notes?: string;
  principalMinor: number; currentEmiMinor: number; originalEmiMinor: number; totalPaidMinor: number;
  principalPaidMinor: number; interestPaidMinor: number; currentOutstandingMinor: number;
  remainingScheduledMinor: number; annualRate: number; currentRate: number; originalRate: number;
  tenureMonths: number; totalInstallments: number; installmentsPaid: number; disbursementDate: string;
  firstDueDate: string; nextDueDate: string | null; status: string; calculationMethod: string;
};
type Installment = { id: string; installmentNumber: number; dueDate: string; principalMinor: number; interestMinor: number; emiMinor: number; closingBalanceMinor: number; openingBalanceMinor: number; paidAmountMinor: number; actualPrincipalMinor: number; actualInterestMinor: number; paidDate: string | null; status: string; };
type EventRecord = Record<string, unknown> & { id?: string; createdAt?: string; effectiveDate?: string; changeDate?: string; settlementDate?: string };
type Payload = { loan: Loan; installments: Installment[]; rateChanges: EventRecord[]; adjustments: EventRecord[]; settlements: EventRecord[]; payments: EventRecord[] };
type ActionKind = "metadata" | "payment" | "rate" | "adjustment" | "reconcile" | "settlement" | null;

function todayDhaka() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
function minorValue(value: string) { if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) < 0) throw new Error("Enter a valid amount."); return Math.round(Number(value) * 100); }

export function LoanDetailPage({ loanId }: { loanId: string }) {
  const router = useRouter();
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<ActionKind>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/loans/${loanId}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load this loan.");
      setData(payload);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load this loan."); }
    finally { setLoading(false); }
  }, [loanId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  const currentInstallment = useMemo(() => data?.installments.find((row) => ["pending", "overdue", "partial"].includes(row.status)), [data]);
  const canPay = Boolean(currentInstallment && currentInstallment.dueDate <= todayDhaka() && data?.loan.status !== "closed");
  const paidCount = data?.installments.filter((row) => row.status === "paid").length ?? 0;

  async function openPdf(type: "schedule" | "history") {
    setPdfBusy(true);
    try {
      const blob = await requestPdfBlob(`/api/loans/${loanId}/reports/${type}`);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfBlob(blob);
      setPdfUrl(URL.createObjectURL(blob));
      setPdfOpen(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to generate PDF."); }
    finally { setPdfBusy(false); }
  }
  function downloadPdf() {
    if (!pdfBlob || !data) return;
    downloadPdfBlob(pdfBlob, reportFilename(data.loan.name, "statement"));
  }

  if (loading) return <LoanSkeleton />;
  if (error && !data) return <div className="page-error"><CircleAlert size={22} /><h2>Unable to open this loan</h2><p>{error}</p><button className="button button-secondary" onClick={() => void load()}>Try again</button></div>;
  if (!data) return null;
  const { loan, installments, payments, rateChanges, adjustments, settlements } = data;
  const progress = loan.principalMinor > 0 ? Math.min(100, Math.round(loan.principalPaidMinor / loan.principalMinor * 100)) : 0;
  const paidPrincipalShare = loan.principalPaidMinor + loan.currentOutstandingMinor > 0 ? Math.round(loan.principalPaidMinor / (loan.principalPaidMinor + loan.currentOutstandingMinor) * 100) : 0;

  return (
    <>
      <div className="page-heading loan-page-heading"><div><Link href="/" className="back-link"><ArrowLeft size={14} /> All loan profiles</Link><div className="loan-title-row"><div className="loan-bank-mark">{loan.bankName.slice(0, 1).toUpperCase()}</div><div><div className="eyebrow">{loan.bankName.toUpperCase()}</div><h1>{loan.name}</h1><div className="loan-reference">{loan.reference ? `Ref. ${loan.reference}` : "Personal loan record"} <span>·</span> {loan.calculationMethod.replaceAll("_", " ")}</div></div><LoanStatus status={loan.status} /></div></div><div className="heading-actions"><button className="button button-secondary" onClick={() => setAction("metadata")}><SlidersHorizontal size={15} /> Edit details</button><button className="button button-secondary" onClick={() => void openPdf("history")} disabled={pdfBusy}><FileText size={16} /> {pdfBusy ? "Preparing…" : "Loan statement"}</button><Link href={`/loans/${loanId}/schedule`} className="button button-primary"><FileBarChart size={16} /> Full schedule</Link></div></div>
      {error && <div className="alert alert-error"><CircleAlert size={16} />{error}<button onClick={() => setError("")}>Dismiss</button></div>}

      <section className="loan-hero-grid">
        <div className="loan-balance-card"><div className="balance-card-top"><span>OUTSTANDING PRINCIPAL</span><span className="balance-chip"><Activity size={13} /> Live ledger</span></div><div className="balance-amount">{formatMoney(loan.currentOutstandingMinor)}</div><div className="balance-card-sub">Original principal {formatMoney(loan.principalMinor)}</div><div className="balance-progress"><div><span style={{ width: `${progress}%` }} /></div><div className="balance-progress-foot"><span>{progress}% principal repaid</span><span>{formatMoney(loan.principalPaidMinor)} repaid</span></div></div></div>
        <div className="loan-action-card"><div className="action-card-top"><div><span className="eyebrow">MONTHLY REPAYMENT</span><div className="action-emi">{formatMoney(loan.currentEmiMinor)}</div><span className="action-caption">Current scheduled EMI</span></div><div className="action-icon"><CalendarDays size={19} /></div></div><div className="due-row"><div><span>Next installment</span><strong>{formatDate(loan.nextDueDate)}</strong></div><div className="due-status">{loan.nextDueDate && loan.nextDueDate < todayDhaka() ? "Past due" : "Upcoming"}</div></div>{loan.status === "closed" ? <div className="closed-note"><Check size={15} /> Loan closed and archived</div> : <button className="button button-primary button-full" onClick={() => setAction("payment")} disabled={!canPay}><Banknote size={16} /> {canPay ? `Record EMI ${currentInstallment ? `#${currentInstallment.installmentNumber}` : "payment"}` : "Payment not yet due"}</button>}</div>
      </section>

      <section className="loan-stat-grid">
        <DetailStat label="Total paid" value={formatMoney(loan.totalPaidMinor)} note="Principal + interest" icon={<Banknote size={16} />} />
        <DetailStat label="Principal repaid" value={formatMoney(loan.principalPaidMinor)} note={`${paidPrincipalShare}% of principal`} icon={<TrendingUp size={16} />} />
        <DetailStat label="Interest paid" value={formatMoney(loan.interestPaidMinor)} note="Actual paid interest" icon={<ArrowDownLeft size={16} />} />
        <DetailStat label="Remaining scheduled" value={formatMoney(loan.remainingScheduledMinor)} note="Remaining EMI + future interest" icon={<Clock3 size={16} />} />
      </section>

      <section className="detail-columns">
        <div className="detail-main-column">
          <div className="section-heading compact-section-heading"><div><div className="eyebrow">INSTALLMENT TRACKER</div><h2>Monthly EMI history <span className="count-chip">{installments.length}</span></h2><p>Paid rows are preserved. Future installments stay locked.</p></div><Link href={`/loans/${loanId}/schedule`} className="text-link">View full schedule <ArrowUpRight size={14} /></Link></div>
          <div className="installment-list">
            {installments.map((item) => {
              const status = item.status === "pending" && item.dueDate < todayDhaka() ? "overdue" : item.status;
              const future = item.dueDate > todayDhaka() && item.status !== "paid" && item.status !== "cancelled";
              return <div className={`installment-row ${status === "paid" ? "installment-paid" : ""} ${future ? "installment-locked" : ""}`} key={item.id}>
                <div className={`installment-number ${status}`}><span>{item.installmentNumber.toString().padStart(2, "0")}</span></div>
                <div className="installment-info"><strong>EMI {item.installmentNumber.toString().padStart(2, "0")}</strong><span>Due {formatDate(item.dueDate)}{item.paidDate ? ` · Paid ${formatDate(item.paidDate)}` : ""}</span></div>
                <div className="installment-amounts"><strong>{formatMoney(item.emiMinor)}</strong><span>P {formatMoney(item.principalMinor)} <i>·</i> I {formatMoney(item.interestMinor)}</span></div>
                <div className="installment-state"><StatusTag status={status} /></div>
                <div className="installment-action">{item.status === "paid" ? <span className="paid-check"><Check size={15} /></span> : future ? <span className="locked-hint" title="Future installments cannot be paid early"><LockKeyhole size={15} /></span> : item.id === currentInstallment?.id && loan.status !== "closed" ? <button className="button button-small button-secondary" onClick={() => setAction("payment")}>Record payment</button> : item.status === "cancelled" ? <span className="muted-small">Cancelled</span> : <span className="muted-small">Awaiting prior EMI</span>}</div>
              </div>;
            })}
            {!installments.length && <div className="empty-small">No installment schedule was found for this loan.</div>}
          </div>
        </div>
        <aside className="detail-side-column">
          <div className="side-panel"><div className="side-panel-heading"><div><span className="eyebrow">LOAN TERMS</span><h3>Profile details</h3></div><button className="icon-button" title="Loan profile information" aria-label="Loan profile information"><Info size={16} /></button></div><InfoLine label="Original principal" value={formatMoney(loan.principalMinor)} /><InfoLine label="Original interest" value={`${loan.originalRate}% p.a.`} /><InfoLine label="Current interest" value={`${loan.currentRate}% p.a.`} /><InfoLine label="Original EMI" value={formatMoney(loan.originalEmiMinor)} /><InfoLine label="Loan disbursed" value={formatDate(loan.disbursementDate)} /><InfoLine label="First EMI due" value={formatDate(loan.firstDueDate)} /><InfoLine label="Installments paid" value={`${paidCount} / ${loan.totalInstallments}`} /><InfoLine label="Loan status" value={loan.status.toUpperCase()} /></div>
          <div className="side-panel"><div className="side-panel-heading"><div><span className="eyebrow">ACCOUNTING CONTROLS</span><h3>Manage this loan</h3></div><ShieldCheck size={16} /></div><button className="side-action" onClick={() => setAction("rate")} disabled={loan.status === "closed"}><span className="side-action-icon"><TrendingUp size={15} /></span><span><strong>Change interest rate</strong><small>Recalculate unpaid installments only</small></span><ArrowRight size={15} /></button><button className="side-action" onClick={() => setAction("reconcile")}><span className="side-action-icon"><SlidersHorizontal size={15} /></span><span><strong>Reconcile bank balance</strong><small>Compare bank and ledger principal</small></span><ArrowRight size={15} /></button><button className="side-action" onClick={() => setAction("adjustment")} disabled={loan.status === "closed"}><span className="side-action-icon"><Plus size={15} /></span><span><strong>Balance adjustment</strong><small>Add an auditable correction event</small></span><ArrowRight size={15} /></button><button className="side-action side-action-danger" onClick={() => setAction("settlement")} disabled={loan.status === "closed"}><span className="side-action-icon"><Check size={15} /></span><span><strong>Early settlement</strong><small>Close with bank-confirmed amount</small></span><ArrowRight size={15} /></button></div>
          <EventPanel title="Interest rate history" eyebrow="RATE LOG" rows={rateChanges} empty="No interest rate changes recorded." formatter={(row) => `${row.oldRate}% → ${row.newRate}%`} />
          <EventPanel title="Reconciliation history" eyebrow="BALANCE CHECKS" rows={adjustments.filter((row) => row.type === "reconciliation")} empty="No bank balance checks recorded." formatter={(row) => `${formatMoney(Number(row.bankOutstandingMinor ?? 0))} bank balance`} />
          <EventPanel title="Balance adjustments" eyebrow="AUDIT LOG" rows={adjustments.filter((row) => row.type === "balance_adjustment")} empty="No balance adjustments recorded." formatter={(row) => `${Number(row.deltaMinor) >= 0 ? "+" : "−"}${formatMoney(Math.abs(Number(row.deltaMinor ?? 0)))}`} />
          <EventPanel title="Early settlements" eyebrow="CLOSURE HISTORY" rows={settlements} empty="No early settlement recorded." formatter={(row) => formatMoney(Number(row.settlementTotalPaidMinor ?? row.settlementAmountMinor ?? 0))} />
        </aside>
      </section>

      <div className="loan-record-footnote"><ShieldCheck size={15} /><span>Historical payment snapshots are immutable. Corrections must be recorded as separate auditable events; this workspace does not silently rewrite completed installments.</span></div>

      {action && <LoanActionModal kind={action} loan={loan} installment={currentInstallment ?? null} onClose={() => setAction(null)} onSuccess={async () => { setAction(null); await load(); router.refresh(); }} />}
      {pdfOpen && <div className="modal-backdrop pdf-backdrop"><section className="pdf-modal" role="dialog" aria-modal="true" aria-label="PDF preview"><div className="modal-header"><div><div className="eyebrow">DOCUMENT PREVIEW</div><h2>Loan statement preview</h2></div><div className="modal-header-actions"><button className="button button-secondary button-compact" onClick={downloadPdf} disabled={!pdfBlob}><Download size={15} /> Download PDF</button><button className="button button-primary button-compact" onClick={() => pdfBlob && openPdfForPrint(pdfBlob)} disabled={!pdfUrl}><Printer size={15} /> Print / Save</button><button className="icon-button" onClick={() => { setPdfOpen(false); if (pdfUrl) URL.revokeObjectURL(pdfUrl); setPdfUrl(""); setPdfBlob(null); }} aria-label="Close PDF preview"><X size={18} /></button></div></div>{pdfUrl && <iframe src={pdfUrl} title="Loan report PDF preview" className="pdf-frame" />}</section></div>}
    </>
  );
}

function DetailStat({ label, value, note, icon }: { label: string; value: string; note: string; icon: React.ReactNode }) { return <div className="detail-stat"><div className="detail-stat-top"><span>{label}</span><span>{icon}</span></div><strong>{value}</strong><small>{note}</small></div>; }
function InfoLine({ label, value }: { label: string; value: string }) { return <div className="info-line"><span>{label}</span><strong>{value}</strong></div>; }
function LoanStatus({ status }: { status: string }) { const tone = status === "closed" ? "closed" : status === "overdue" ? "overdue" : "active"; return <span className={`status-pill status-${tone}`}><span />{tone[0].toUpperCase() + tone.slice(1)}</span>; }
function StatusTag({ status }: { status: string }) { const label = status === "paid" ? "Paid" : status === "overdue" ? "Overdue" : status === "partial" ? "Part paid" : status === "cancelled" ? "Cancelled" : "Pending"; return <span className={`status-pill status-${status}`}><span />{label}</span>; }
function EventPanel({ title, eyebrow, rows, empty, formatter }: { title: string; eyebrow: string; rows: EventRecord[]; empty: string; formatter: (row: EventRecord) => string }) { return <div className="side-panel event-panel"><div className="side-panel-heading"><div><span className="eyebrow">{eyebrow}</span><h3>{title}</h3></div><History size={15} /></div>{rows.length ? rows.slice(0, 4).map((row, index) => <div className="event-row" key={String(row.id ?? index)}><span className="event-dot" /><div><strong>{formatter(row)}</strong><small>{formatDate(String(row.changeDate ?? row.effectiveDate ?? row.settlementDate ?? row.createdAt ?? ""))}</small></div></div>) : <p className="empty-event">{empty}</p>}</div>; }

function LoanSkeleton() { return <div className="loan-skeleton"><div className="skeleton-line medium" /><div className="skeleton-card skeleton-hero" /><div className="skeleton-metrics">{Array.from({ length: 4 }, (_, i) => <div className="skeleton-card" key={i}><div className="skeleton-line short" /><div className="skeleton-line large" /></div>)}</div><div className="skeleton-card skeleton-table">{Array.from({ length: 7 }, (_, i) => <div className="skeleton-row" key={i}><span /><span /><span /><span /></div>)}</div></div>; }

function LoanActionModal({ kind, loan, installment, onClose, onSuccess }: { kind: Exclude<ActionKind, null>; loan: Loan; installment: Installment | null; onClose: () => void; onSuccess: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = todayDhaka();
  const title = { metadata: "Edit loan details", payment: "Record EMI payment", rate: "Change interest rate", adjustment: "Balance adjustment", reconcile: "Reconcile bank balance", settlement: "Early loan settlement" }[kind];
  const eyebrow = { metadata: "PROFILE DETAILS", payment: "PAYMENT ENTRY", rate: "RATE CHANGE", adjustment: "AUDITABLE CORRECTION", reconcile: "BANK RECONCILIATION", settlement: "CLOSE LOAN" }[kind];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      let path = ""; let payload: Record<string, unknown> = {};
      if (kind === "metadata") {
        payload = { name: String(form.get("name") || ""), bankName: String(form.get("bankName") || ""), reference: String(form.get("reference") || ""), category: String(form.get("category") || ""), notes: String(form.get("notes") || "") };
        path = `/api/loans/${loan.id}`;
      } else if (kind === "payment") {
        if (!installment) throw new Error("There is no payable installment.");
        payload = { installmentId: installment.id, paidAmountMinor: minorValue(String(form.get("amount"))), paidDate: String(form.get("date")), transactionReference: String(form.get("reference") || ""), notes: String(form.get("notes") || ""), idempotencyKey: crypto.randomUUID() };
        const bankValue = String(form.get("bankOutstanding") || "").trim();
        if (bankValue) (payload as Record<string, unknown>).bankOutstandingMinor = minorValue(bankValue);
        const yes = window.confirm(`Confirm payment?\n\n${loan.name}\nEMI #${installment.installmentNumber}\nActual paid: ${formatMoney(Number(payload.paidAmountMinor))}\nPayment date: ${formatDate(String(payload.paidDate))}\n\nThis creates a permanent payment record.`);
        if (!yes) { setBusy(false); return; }
        path = `/api/loans/${loan.id}/payments`;
      } else if (kind === "rate") {
        payload = { newRate: Number(form.get("newRate")), changeDate: String(form.get("date")), policy: String(form.get("policy")), note: String(form.get("note") || "") };
        if (!window.confirm("Apply this rate change from the next unpaid installment? Completed installments will remain unchanged.")) { setBusy(false); return; }
        path = `/api/loans/${loan.id}/rate-changes`;
      } else if (kind === "adjustment") {
        const raw = minorValue(String(form.get("amount")));
        payload = { deltaMinor: String(form.get("direction")) === "increase" ? raw : -raw, effectiveDate: String(form.get("date")), reason: String(form.get("reason")), reference: String(form.get("reference") || ""), note: String(form.get("note") || "") };
        if (!window.confirm(`Confirm balance adjustment of ${formatMoney(Number(payload.deltaMinor))}? The existing history will remain unchanged.`)) { setBusy(false); return; }
        path = `/api/loans/${loan.id}/adjustments`;
      } else if (kind === "reconcile") {
        payload = { bankOutstandingMinor: minorValue(String(form.get("bankOutstanding"))), effectiveDate: String(form.get("date")), note: String(form.get("note") || "") };
        path = `/api/loans/${loan.id}/reconciliation`;
      } else {
        payload = { settlementDate: String(form.get("date")), settlementAmountMinor: minorValue(String(form.get("amount"))), settlementFeeMinor: String(form.get("fee") || "").trim() ? minorValue(String(form.get("fee"))) : 0, otherAdjustmentMinor: String(form.get("adjustment") || "").trim() ? Number(form.get("adjustment")) * 100 : 0, reference: String(form.get("reference") || ""), notes: String(form.get("notes") || "") };
        if (!window.confirm(`Close ${loan.name} using the bank-confirmed settlement amount ${formatMoney(Number(payload.settlementAmountMinor))}? Future unpaid installments will be cancelled and archived.`)) { setBusy(false); return; }
        path = `/api/loans/${loan.id}/settlements`;
      }
      const response = await fetch(path, { method: kind === "metadata" ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The action could not be completed.");
      await onSuccess();
    } catch (err) { setError(err instanceof Error ? err.message : "The action could not be completed."); }
    finally { setBusy(false); }
  }

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="action-title"><div className="modal-header"><div><div className="eyebrow">{eyebrow}</div><h2 id="action-title">{title}</h2><p>{loan.bankName} · {loan.name}</p></div><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button></div>
    <form onSubmit={submit}>
      {kind === "metadata" && <><Field label="Loan name" name="name" defaultValue={loan.name} required /><Field label="Bank / institution" name="bankName" defaultValue={loan.bankName} required /><Field label="Loan reference (optional)" name="reference" defaultValue={loan.reference ?? ""} /><Field label="Category (optional)" name="category" defaultValue={loan.category ?? ""} /><label className="field"><span>Notes (optional)</span><textarea name="notes" rows={3} defaultValue={loan.notes ?? ""} /></label><div className="form-hint"><ShieldCheck size={15} /><span>Only descriptive details can be edited here. Financial terms and historical records require separate audited operations.</span></div></>}
      {kind === "payment" && installment && <><div className="payment-summary"><div><span>INSTALLMENT</span><strong>#{installment.installmentNumber}</strong></div><div><span>SCHEDULED EMI</span><strong>{formatMoney(installment.emiMinor)}</strong></div><div><span>DUE DATE</span><strong>{formatDate(installment.dueDate)}</strong></div></div><Field label="Remaining scheduled amount (BDT)" name="amount" type="number" min="0.01" step="0.01" defaultValue={((installment.emiMinor - installment.paidAmountMinor) / 100).toFixed(2)} required /><Field label="Actual payment date" name="date" type="date" defaultValue={today} required /><Field label="Bank-reported outstanding (optional)" name="bankOutstanding" type="number" min="0" step="0.01" placeholder="Enter balance from bank app" /><Field label="Transaction reference (optional)" name="reference" placeholder="Bank transaction ID" /><Field label="Notes (optional)" name="notes" placeholder="Payment note" /></>}
      {kind === "rate" && <><Field label="New annual interest rate (%)" name="newRate" type="number" min="0" max="100" step="0.01" defaultValue={loan.currentRate.toFixed(2)} required /><Field label="Bank change date" name="date" type="date" defaultValue={today} required /><label className="field"><span>Recalculation policy</span><select name="policy" defaultValue="preserve_tenure"><option value="preserve_tenure">Preserve remaining tenure · recalculate EMI</option><option value="preserve_emi">Preserve current EMI · recalculate remaining duration</option></select></label><Field label="Note (optional)" name="note" placeholder="Bank notice or reference" /><div className="form-hint"><ShieldCheck size={15} /><span>Only unpaid installments are recalculated. Completed payment snapshots are never edited.</span></div></>}
      {kind === "adjustment" && <><label className="field"><span>Adjustment direction</span><select name="direction" defaultValue="increase"><option value="increase">Increase outstanding balance</option><option value="decrease">Decrease outstanding balance</option></select></label><Field label="Adjustment amount (BDT)" name="amount" type="number" min="0.01" step="0.01" required /><Field label="Effective date" name="date" type="date" defaultValue={today} required /><Field label="Reason" name="reason" placeholder="Explain why the ledger needs adjustment" required /><Field label="Reference (optional)" name="reference" placeholder="Statement / letter reference" /><Field label="Additional note (optional)" name="note" placeholder="More context" /><div className="form-hint"><Info size={15} /><span>This is an auditable balance adjustment; it does not overwrite any historical EMI record.</span></div></>}
      {kind === "reconcile" && <><div className="reconcile-current"><span>Website-calculated outstanding</span><strong>{formatMoney(loan.currentOutstandingMinor)}</strong></div><Field label="Bank-reported outstanding principal (BDT)" name="bankOutstanding" type="number" min="0" step="0.01" required /><Field label="Statement / app date" name="date" type="date" defaultValue={today} required /><Field label="Note (optional)" name="note" placeholder="Statement date, app screen, etc." /><div className="form-hint"><Info size={15} /><span>Saving a reconciliation does not change the calculated balance. Use a separate adjustment event only when you have reviewed the difference.</span></div></>}
      {kind === "settlement" && <><div className="settlement-warning"><CircleAlert size={16} /><span>Enter the exact settlement values confirmed by your bank. This action closes the loan and cancels unpaid future installments.</span></div><Field label="Actual settlement date" name="date" type="date" defaultValue={today} required /><Field label="Bank-confirmed settlement amount (BDT)" name="amount" type="number" min="0.01" step="0.01" required /><Field label="Additional settlement fee (optional)" name="fee" type="number" min="0" step="0.01" defaultValue="0.00" /><Field label="Other adjustment in BDT (optional)" name="adjustment" type="number" step="0.01" defaultValue="0.00" /><Field label="Reference (optional)" name="reference" placeholder="Bank settlement reference" /><Field label="Notes (optional)" name="notes" placeholder="Additional settlement details" /></>}
      {error && <div className="alert alert-error compact-alert"><CircleAlert size={15} />{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className={`button ${kind === "settlement" ? "button-danger" : "button-primary"}`} disabled={busy}>{busy ? "Saving…" : kind === "metadata" ? "Save profile details" : kind === "settlement" ? "Confirm loan closure" : kind === "payment" ? "Record payment" : kind === "rate" ? "Apply rate change" : kind === "reconcile" ? "Save reconciliation" : "Save adjustment"}<ArrowRight size={15} /></button></div>
    </form></section></div>;
}

function Field({ label, name, placeholder, type = "text", required = false, min, max, step, defaultValue }: { label: string; name: string; placeholder?: string; type?: string; required?: boolean; min?: string; max?: string; step?: string; defaultValue?: string }) { return <label className="field"><span>{label}</span><input name={name} type={type} placeholder={placeholder} required={required} min={min} max={max} step={step} defaultValue={defaultValue} /></label>; }
