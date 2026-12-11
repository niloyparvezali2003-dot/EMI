import test from "node:test";
import assert from "node:assert/strict";
import { createLoanHistoryPdf, createSchedulePdf } from "@/lib/pdf";
import type { InstallmentRecord, LoanRecord, PaymentRecord } from "@/lib/types";

const loan: LoanRecord = {
  id: "sample-loan",
  name: "Sample loan profile",
  bankName: "Example lending institution",
  principalMinor: 1_000_000,
  currency: "BDT",
  disbursementDate: "2026-01-01",
  firstDueDate: "2026-02-01",
  paymentDay: 1,
  tenureMonths: 12,
  calculationMethod: "reducing_monthly",
  annualRate: 10,
  originalRate: 10,
  currentRate: 10,
  originalEmiMinor: 87_916,
  currentEmiMinor: 87_916,
  totalInstallments: 12,
  totalPaidMinor: 0,
  principalPaidMinor: 0,
  interestPaidMinor: 0,
  currentOutstandingMinor: 1_000_000,
  remainingScheduledMinor: 1_054_992,
  installmentsPaid: 0,
  nextDueDate: null,
  status: "active",
  createdAt: "2026-01-01T00:00:00.000Z",
  calculationVersion: 1,
};

const installment: InstallmentRecord = {
  id: "0001",
  installmentNumber: 1,
  dueDate: "2026-02-01",
  openingBalanceMinor: 1_000_000,
  principalMinor: 79_583,
  interestMinor: 8_333,
  emiMinor: 87_916,
  closingBalanceMinor: 920_417,
  paidAmountMinor: 0,
  actualPrincipalMinor: 0,
  actualInterestMinor: 0,
  paidDate: null,
  status: "pending",
  rateApplied: 10,
  calculationMethod: "reducing_monthly",
  isHistoricalSnapshot: false,
};

const payment: PaymentRecord = {
  id: "payment-1",
  installmentId: "0001",
  installmentNumber: 1,
  paidAmountMinor: 87_916,
  principalPaidMinor: 79_583,
  interestPaidMinor: 8_333,
  paidDate: "2026-02-01",
  calculatedOutstandingMinor: 920_417,
  createdAt: "2026-02-01T09:00:00.000Z",
};

test("PDF schedule report produces a non-empty PDF document", async () => {
  const pdf = await createSchedulePdf(loan, [installment]);
  assert.equal(pdf.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(pdf.byteLength > 1_000);
});

test("PDF loan statement produces a non-empty PDF document", async () => {
  const pdf = await createLoanHistoryPdf(loan, [installment], [payment]);
  assert.equal(pdf.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(pdf.byteLength > 1_000);
});

function pdfPageCount(pdf: Buffer) {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
}

test("PDF report footers stay on their content page without blank overflow pages", async () => {
  const schedulePdf = await createSchedulePdf(loan, [installment]);
  const historyPdf = await createLoanHistoryPdf(loan, [installment], [payment]);
  assert.equal(pdfPageCount(schedulePdf), 1);
  assert.equal(pdfPageCount(historyPdf), 1);
});

test("PDF reports paginate 19 installments into exactly two content pages", async () => {
  const installments: InstallmentRecord[] = Array.from({ length: 19 }, (_, index): InstallmentRecord => Object.assign(
    {},
    installment,
    {
      id: String(index + 1).padStart(4, "0"),
      installmentNumber: index + 1,
    },
  ));
  const schedulePdf = await createSchedulePdf(loan, installments);
  const historyPdf = await createLoanHistoryPdf(loan, installments, []);
  assert.equal(pdfPageCount(schedulePdf), 2);
  assert.equal(pdfPageCount(historyPdf), 2);
});
