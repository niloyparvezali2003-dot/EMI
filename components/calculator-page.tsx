"use client";

import { FormEvent, useState } from "react";
import { Calculator, CheckCircle2, CircleAlert, Clock3, RotateCcw, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type ScheduleLine = {
  installmentNumber: number;
  dueDate: string;
  principalMinor: number;
  interestMinor: number;
  emiMinor: number;
  closingBalanceMinor: number;
};

type CalculatorResult = {
  emiMinor: number;
  totalScheduledMinor: number;
  totalInterestMinor: number;
  maturityDate: string | null;
  installmentCount: number;
  firstPrincipalMinor: number;
  firstInterestMinor: number;
  finalInstallmentMinor: number;
  finalPaymentAdjustmentMinor: number;
  estimate: boolean;
  schedule: ScheduleLine[];
};

function amountToMinor(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) throw new Error("Enter a valid principal amount, using up to two decimal places.");
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 90_000_000_000) throw new Error("Principal must be greater than zero and within the supported limit.");
  return Math.round(amount * 100);
}

export function CalculatorPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    setShowAllRows(false);

    const form = new FormData(event.currentTarget);
    try {
      const disbursementDate = String(form.get("disbursementDate") || "");
      const firstDueDate = String(form.get("firstDueDate") || "");
      const annualRate = Number(form.get("annualRate"));
      const tenureMonths = Number(form.get("tenureMonths"));
      const paymentDay = Number(form.get("paymentDay"));
      if (firstDueDate < disbursementDate) throw new Error("The first EMI due date must be on or after the disbursement date.");
      if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error("Annual interest rate must be between 0% and 100%.");
      if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 480) throw new Error("Tenure must be between 1 and 480 months.");
      if (!Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31) throw new Error("Payment day must be between 1 and 31.");

      const calculationMethod = String(form.get("calculationMethod"));
      const dayCountValue = String(form.get("dayCountBasis"));
      const response = await fetch("/api/loans/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "EMI Calculator",
          bankName: "Independent estimate",
          principalMinor: amountToMinor(String(form.get("principal") || "")),
          currency: "BDT",
          disbursementDate,
          firstDueDate,
          paymentDay,
          annualRate,
          tenureMonths,
          calculationMethod,
          dayCountBasis: dayCountValue === "360" ? 360 : dayCountValue === "365" ? 365 : "actual",
          includeSchedule: true,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to calculate this EMI estimate.");
      if (!Array.isArray(payload.schedule)) throw new Error("The calculator did not receive a complete repayment schedule. Please try again.");
      setResult(payload as CalculatorResult);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to calculate this EMI estimate.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading calculator-heading">
        <div><div className="eyebrow">PLANNING TOOL</div><h1>EMI Calculator</h1><p>Estimate your monthly installment, total interest and repayment schedule before creating a loan profile.</p></div>
      </div>

      <div className="calculator-layout">
        <section className="calculator-panel">
          <div className="calculator-panel-heading"><div className="calculator-panel-icon"><Calculator size={18} /></div><div><h2>Loan assumptions</h2><p>Enter the terms you want to calculate.</p></div><button type="reset" form="emi-calculator-form" className="button button-secondary button-compact calculator-reset" aria-label="Reset calculator" title="Reset calculator" onClick={() => { setResult(null); setError(""); setShowAllRows(false); }}><RotateCcw size={15} /></button></div>
          <form id="emi-calculator-form" onSubmit={calculate}>
            <div className="form-section-title">Principal & interest</div>
            <div className="form-grid">
              <label className="field"><span>Loan amount (BDT)</span><input name="principal" type="number" inputMode="decimal" min="0.01" step="0.01" required /></label>
              <label className="field"><span>Annual interest rate (%)</span><input name="annualRate" type="number" min="0" max="100" step="0.01" defaultValue="10.00" required /></label>
              <label className="field"><span>Tenure (months)</span><input name="tenureMonths" type="number" min="1" max="480" step="1" required /></label>
              <label className="field"><span>Payment day of month</span><input name="paymentDay" type="number" min="1" max="31" step="1" required /></label>
            </div>

            <div className="form-section-title form-section-spaced">Schedule settings</div>
            <div className="form-grid">
              <label className="field"><span>Disbursement date</span><input name="disbursementDate" type="date" required /></label>
              <label className="field"><span>First EMI due date</span><input name="firstDueDate" type="date" required /></label>
            </div>
            <div className="form-grid form-grid-bottom">
              <label className="field"><span>Interest calculation method</span><select name="calculationMethod" defaultValue="" required><option value="" disabled>Select a method</option><option value="reducing_monthly">Reducing balance · monthly</option><option value="reducing_daily">Reducing balance · daily</option><option value="flat_rate">Flat-rate interest</option></select></label>
              <label className="field"><span>Daily interest day-count basis</span><select name="dayCountBasis" defaultValue="" required><option value="" disabled>Select a day-count basis</option><option value="actual">Actual / 365 (366 in leap year)</option><option value="365">Actual / 365</option><option value="360">30 / 360</option></select></label>
            </div>

            {error && <div className="alert alert-error compact-alert"><CircleAlert size={15} /><span>{error}</span></div>}
            <div className="calculator-actions"><button type="submit" className="button button-primary" disabled={busy}><Calculator size={15} /> {busy ? "Calculating…" : "Calculate EMI"}</button></div>
          </form>
          <div className="form-hint"><ShieldCheck size={15} /><span>This calculator does not create or save a loan profile. Results are estimates based on the method and values entered.</span></div>
        </section>

        <section className="calculator-output" aria-live="polite">
          {result ? <>
            <div className="calculator-result-primary">
              <div className="calculator-result-top"><span>ESTIMATED MONTHLY EMI</span><span className="calculator-result-chip"><CheckCircle2 size={13} /> Calculated</span></div>
              <strong>{formatMoney(result.emiMinor)}</strong>
              <small>{result.installmentCount} installments · Final due {formatDate(result.maturityDate)}</small>
            </div>
            <div className="calculator-summary-grid">
              <div><span>Total repayment</span><strong>{formatMoney(result.totalScheduledMinor)}</strong></div>
              <div><span>Total interest</span><strong>{formatMoney(result.totalInterestMinor)}</strong></div>
              <div><span>First EMI · principal</span><strong>{formatMoney(result.firstPrincipalMinor)}</strong></div>
              <div><span>First EMI · interest</span><strong>{formatMoney(result.firstInterestMinor)}</strong></div>
            </div>
            {result.finalPaymentAdjustmentMinor > 100 && <div className="form-hint"><CircleAlert size={15} /><span>The final installment is {formatMoney(result.finalInstallmentMinor)} due to the remaining balance and rounding.</span></div>}
            <div className="calculator-schedule-card">
              <div className="section-heading"><div><div className="eyebrow">AMORTIZATION</div><h2>Repayment schedule</h2><p>Principal and interest portions for each installment.</p></div><span className="count-chip">{result.schedule.length} rows</span></div>
              <div className="calculator-table-wrap"><table className="schedule-table calculator-table"><thead><tr><th>#</th><th>DUE DATE</th><th>PRINCIPAL</th><th>INTEREST</th><th>EMI</th><th>ENDING BALANCE</th></tr></thead><tbody>{result.schedule.slice(0, showAllRows ? result.schedule.length : 12).map((row) => <tr key={row.installmentNumber}><td><span className="installment-number-text">{row.installmentNumber}</span></td><td>{formatDate(row.dueDate)}</td><td>{formatMoney(row.principalMinor)}</td><td>{formatMoney(row.interestMinor)}</td><td className="strong-cell">{formatMoney(row.emiMinor)}</td><td>{formatMoney(row.closingBalanceMinor)}</td></tr>)}</tbody></table></div>
              {result.schedule.length > 12 && <button className="calculator-show-more" onClick={() => setShowAllRows((value) => !value)}>{showAllRows ? "Show first 12 installments" : `Show all ${result.schedule.length} installments`}</button>}
            </div>
          </> : <div className="calculator-empty"><div className="calculator-empty-icon"><Calculator size={23} /></div><div className="eyebrow">YOUR ESTIMATE</div><h2>Calculate your EMI</h2><p>Enter the loan amount, rate and tenure. Your installment estimate and full repayment schedule will appear here.</p><div className="calculator-empty-steps"><span><CheckCircle2 size={14} /> Independent calculation</span><span><Clock3 size={14} /> Full repayment schedule</span></div></div>}
        </section>
      </div>
      <div className="dashboard-disclaimer"><ShieldCheck size={15} /><span>Calculations are illustrative and may differ from your bank's schedule, fees, insurance, taxes or day-count conventions.</span></div>
    </>
  );
}
