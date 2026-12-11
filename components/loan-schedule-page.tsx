"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download, FileText, Printer, CircleAlert, LockKeyhole, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadPdfBlob, openPdfForPrint, reportFilename, requestPdfBlob } from "@/components/pdf-utils";

type Loan = { id: string; name: string; bankName: string; principalMinor: number; originalRate: number; currentRate: number; disbursementDate: string; firstDueDate: string; tenureMonths: number; originalEmiMinor: number; currentEmiMinor: number; totalInstallments: number; totalPaidMinor: number; currentOutstandingMinor: number; status: string; };
type Installment = { id: string; installmentNumber: number; dueDate: string; principalMinor: number; interestMinor: number; emiMinor: number; closingBalanceMinor: number; status: string; };
type Payload = { loan: Loan; installments: Installment[] };

export function LoanSchedulePage({ loanId }: { loanId: string }) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/loans/${loanId}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load the schedule.");
      setData(payload);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load the schedule."); }
    finally { setLoading(false); }
  }, [loanId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  async function previewPdf() {
    setPdfBusy(true);
    try {
      const blob = await requestPdfBlob(`/api/loans/${loanId}/reports/schedule`);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfBlob(blob);
      setPdfUrl(URL.createObjectURL(blob));
    } catch (err) { setError(err instanceof Error ? err.message : "PDF generation failed."); }
    finally { setPdfBusy(false); }
  }
  function downloadPdf() {
    if (!pdfBlob || !data) return;
    downloadPdfBlob(pdfBlob, reportFilename(data.loan.name, "schedule"));
  }

  if (loading) return <div className="schedule-skeleton"><div className="skeleton-line medium" /><div className="skeleton-card skeleton-hero" /><div className="skeleton-card skeleton-table">{Array.from({ length: 12 }, (_, i) => <div className="skeleton-row" key={i}><span /><span /><span /><span /></div>)}</div></div>;
  if (error && !data) return <div className="page-error"><CircleAlert size={22} /><h2>Schedule unavailable</h2><p>{error}</p><button className="button button-secondary" onClick={() => void load()}>Try again</button></div>;
  if (!data) return null;
  const { loan, installments } = data;
  const totalPages = Math.max(1, Math.ceil(installments.length / pageSize));
  const pageRows = installments.slice((page - 1) * pageSize, page * pageSize);
  const scheduledTotal = installments.filter((row) => row.status !== "cancelled").reduce((sum, row) => sum + row.emiMinor, 0);
  const interestTotal = installments.filter((row) => row.status !== "cancelled").reduce((sum, row) => sum + row.interestMinor, 0);

  return <>
    <div className="page-heading schedule-heading"><div><Link href={`/loans/${loanId}`} className="back-link"><ArrowLeft size={14} /> Back to loan profile</Link><div className="eyebrow">FULL LOAN LIFECYCLE</div><h1>Amortization schedule</h1><p>{loan.bankName} · {loan.name}</p></div><div className="heading-actions"><button className="button button-primary" onClick={() => void previewPdf()} disabled={pdfBusy}><FileText size={16} /> {pdfBusy ? "Preparing PDF…" : "PDF options"}</button></div></div>
    {error && <div className="alert alert-error"><CircleAlert size={15} />{error}<button onClick={() => setError("")}>Dismiss</button></div>}
    <section className="schedule-report-card"><div className="report-card-top"><div><div className="eyebrow">LOAN SUMMARY</div><h2>{loan.name}</h2><span>{loan.bankName}</span></div><span className={`status-pill status-${loan.status}`}><span />{loan.status}</span></div><div className="report-summary-grid"><ReportMetric label="Original principal" value={formatMoney(loan.principalMinor)} /><ReportMetric label="Original rate" value={`${loan.originalRate}%`} /><ReportMetric label="Current rate" value={`${loan.currentRate}%`} /><ReportMetric label="Original EMI" value={formatMoney(loan.originalEmiMinor)} /><ReportMetric label="Current EMI" value={formatMoney(loan.currentEmiMinor)} /><ReportMetric label="Total installments" value={String(loan.totalInstallments)} /><ReportMetric label="Total paid" value={formatMoney(loan.totalPaidMinor)} /><ReportMetric label="Remaining principal" value={formatMoney(loan.currentOutstandingMinor)} /><ReportMetric label="Disbursement date" value={formatDate(loan.disbursementDate)} /><ReportMetric label="First installment" value={formatDate(loan.firstDueDate)} /><ReportMetric label="Original tenure" value={`${loan.tenureMonths} months`} /><ReportMetric label="Loan status" value={loan.status.toUpperCase()} /></div></section>
    <section className="schedule-table-section"><div className="section-heading compact-section-heading"><div><div className="eyebrow">INSTALLMENT-BY-INSTALLMENT</div><h2>Complete repayment schedule</h2><p>One source of truth shared with the loan profile and dashboard.</p></div><div className="schedule-totals"><span>Scheduled total <strong>{formatMoney(scheduledTotal)}</strong></span><span>Scheduled interest <strong>{formatMoney(interestTotal)}</strong></span></div></div>
      <div className="schedule-table-wrap"><table className="schedule-table"><thead><tr><th>INSTALLMENT NO.</th><th>DATE</th><th>PRINCIPAL AMOUNT</th><th>INTEREST AMOUNT</th><th>INSTALLMENT AMOUNT</th><th>BALANCE AMOUNT</th><th>STATUS</th></tr></thead><tbody>{pageRows.map((row) => <tr key={row.id}><td><span className="installment-number-text">{String(row.installmentNumber).padStart(2, "0")}</span></td><td>{formatDate(row.dueDate)}</td><td className="numeric-cell">{formatMoney(row.principalMinor)}</td><td className="numeric-cell">{formatMoney(row.interestMinor)}</td><td className="numeric-cell strong-cell">{formatMoney(row.emiMinor)}</td><td className="numeric-cell">{formatMoney(row.closingBalanceMinor)}</td><td><span className={`status-pill status-${row.status}`}><span />{row.status === "cancelled" ? "Cancelled" : row.status === "paid" ? "Paid" : row.status === "partial" ? "Part paid" : row.dueDate < new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date()) ? "Overdue" : "Pending"}</span></td></tr>)}</tbody></table></div>
      {installments.length === 0 && <div className="empty-small">No installment rows available.</div>}
      <div className="table-pagination"><span>Showing <strong>{installments.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, installments.length)}</strong> of <strong>{installments.length}</strong> records</span><div><button className="icon-button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} aria-label="Previous page"><ChevronLeft size={16} /></button><span>Page {page} of {totalPages}</span><button className="icon-button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages} aria-label="Next page"><ChevronRight size={16} /></button></div></div>
    </section>
    <div className="schedule-footnote"><LockKeyhole size={14} /><span>Historical rows are immutable. Rate changes and balance corrections apply only to unpaid future installments.</span></div>
    {pdfUrl && <div className="modal-backdrop pdf-backdrop"><section className="pdf-modal" role="dialog" aria-modal="true" aria-label="Schedule PDF preview"><div className="modal-header"><div><div className="eyebrow">PDF DOCUMENT</div><h2>Complete schedule preview</h2></div><div className="modal-header-actions"><button className="button button-secondary button-compact" onClick={downloadPdf} disabled={!pdfBlob}><Download size={15} /> Download PDF</button><button className="button button-primary button-compact" onClick={() => pdfBlob && openPdfForPrint(pdfBlob)} disabled={!pdfUrl}><Printer size={15} /> Print / Save</button><button className="icon-button" onClick={() => { URL.revokeObjectURL(pdfUrl); setPdfUrl(""); setPdfBlob(null); }} aria-label="Close preview"><span>×</span></button></div></div><iframe src={pdfUrl} title="Loan schedule PDF" className="pdf-frame" /></section></div>}
  </>;
}
function ReportMetric({ label, value }: { label: string; value: string }) { return <div className="report-metric"><span>{label}</span><strong>{value}</strong></div>; }
