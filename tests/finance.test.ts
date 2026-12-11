import test from "node:test";
import assert from "node:assert/strict";
import { addMonths, daysBetween, isDateOnly, todayDhaka } from "@/lib/dates";
import { allocatePayment, assertInstallmentPayable, classifyReconciliation, partitionInstallments, sessionExpired, splitIntoPdfPages } from "@/lib/domain";
import { calculateEmiMinor, buildSchedule } from "@/lib/schedule";

const principal = 500_000_00;

 test("1. reducing-balance EMI uses the standard monthly annuity formula", () => {
  const emi = calculateEmiMinor(principal, 9, 60);
  assert.ok(emi > 10_300_00 && emi < 10_400_00);
});

test("2. zero-interest loan distributes principal evenly", () => {
  assert.equal(calculateEmiMinor(120_000, 0, 12), 10_000);
});

test("3. fractional monetary values round to minor units through the schedule", () => {
  const rows = buildSchedule({ principalMinor: 100_001, annualRate: 7.55, tenureMonths: 7, firstDueDate: "2026-12-15", paymentDay: 15, method: "reducing_monthly" });
  assert.ok(rows.every((row) => Number.isSafeInteger(row.emiMinor) && Number.isSafeInteger(row.interestMinor)));
});

test("4. the final installment removes any residual rounding balance", () => {
  const rows = buildSchedule({ principalMinor: 1_000_001, annualRate: 8.8, tenureMonths: 13, firstDueDate: "2027-01-10", paymentDay: 10, method: "reducing_monthly" });
  assert.equal(rows.at(-1)?.closingBalanceMinor, 0);
});

test("5. flat-rate calculation uses simple interest across the selected tenure", () => {
  const rows = buildSchedule({ principalMinor: 100_000, annualRate: 12, tenureMonths: 12, firstDueDate: "2027-01-10", paymentDay: 10, method: "flat_rate" });
  assert.equal(rows.reduce((sum, row) => sum + row.interestMinor, 0), 12_000);
  assert.equal(rows.reduce((sum, row) => sum + row.principalMinor, 0), 100_000);
});

test("6. daily reducing-balance calculation uses the actual elapsed day count", () => {
  const rows = buildSchedule({ principalMinor: 100_000, annualRate: 12, tenureMonths: 2, firstDueDate: "2027-02-01", paymentDay: 1, method: "reducing_daily", dayCountBasis: 365, startDate: "2027-01-01" });
  assert.equal(rows[0].interestMinor, Math.round(100_000 * .12 * 31 / 365));
});

test("7. paid principal is counted separately from interest", () => {
  const result = allocatePayment({ paidAmountMinor: 10_000, scheduledAmountMinor: 10_000, scheduledInterestMinor: 2_000, interestAlreadyPaidMinor: 0, outstandingPrincipalMinor: 50_000, amountAlreadyPaidMinor: 0 });
  assert.equal(result.interestNow, 2_000);
  assert.equal(result.principalNow, 8_000);
  assert.equal(result.newOutstandingMinor, 42_000);
});

test("8. outstanding principal moves only by principal paid", () => {
  const result = allocatePayment({ paidAmountMinor: 2_000, scheduledAmountMinor: 10_000, scheduledInterestMinor: 2_000, interestAlreadyPaidMinor: 0, outstandingPrincipalMinor: 50_000, amountAlreadyPaidMinor: 0 });
  assert.equal(result.newOutstandingMinor, 50_000);
  assert.equal(result.isComplete, false);
});

test("9. multiple payments on an installment complete it without double-counting interest", () => {
  const first = allocatePayment({ paidAmountMinor: 4_000, scheduledAmountMinor: 10_000, scheduledInterestMinor: 2_000, interestAlreadyPaidMinor: 0, outstandingPrincipalMinor: 50_000, amountAlreadyPaidMinor: 0 });
  const second = allocatePayment({ paidAmountMinor: 6_000, scheduledAmountMinor: 10_000, scheduledInterestMinor: 2_000, interestAlreadyPaidMinor: first.interestNow, outstandingPrincipalMinor: first.newOutstandingMinor, amountAlreadyPaidMinor: first.totalPaidOnInstallment });
  assert.equal(first.interestNow + second.interestNow, 2_000);
  assert.equal(second.isComplete, true);
});

test("10. future installments remain locked until their due date", () => {
  assert.throws(() => assertInstallmentPayable({ status: "pending", dueDate: "2027-01-10", today: "2027-01-09", isEarliestUnpaid: true, loanClosed: false }));
});

test("11. past paid installments cannot be paid again", () => {
  assert.throws(() => assertInstallmentPayable({ status: "paid", dueDate: "2026-11-10", today: "2026-12-11", isEarliestUnpaid: false, loanClosed: false }));
});

test("12. a later installment cannot bypass an earlier unpaid installment", () => {
  assert.throws(() => assertInstallmentPayable({ status: "pending", dueDate: "2026-12-10", today: "2026-12-11", isEarliestUnpaid: false, loanClosed: false }));
});

test("13. late installments can be recorded when they are the first unpaid row", () => {
  assert.doesNotThrow(() => assertInstallmentPayable({ status: "overdue", dueDate: "2026-11-10", today: "2026-12-11", isEarliestUnpaid: true, loanClosed: false }));
});

test("14. reconciliation marks exact and tolerance-range balances as matched", () => {
  assert.equal(classifyReconciliation(0, 100), "matched");
  assert.equal(classifyReconciliation(100, 100), "matched");
});

test("15. reconciliation distinguishes a small difference from a review case", () => {
  assert.equal(classifyReconciliation(500, 100), "small_difference");
  assert.equal(classifyReconciliation(1_500, 100), "review_required");
});

test("16. completed schedule snapshots are separated from replaceable rows", () => {
  const rows = [{ id: 1, status: "paid" }, { id: 2, status: "pending" }, { id: 3, status: "cancelled" }];
  const result = partitionInstallments(rows);
  assert.deepEqual(result.immutable.map((row) => row.id), [1, 3]);
  assert.deepEqual(result.replaceable.map((row) => row.id), [2]);
});

test("17. more than 60 PDF records are split into separate pages", () => {
  const pages = splitIntoPdfPages(Array.from({ length: 151 }, (_, i) => i + 1), 60);
  assert.deepEqual(pages.map((page) => page.length), [60, 60, 31]);
});

test("18. PDF pagination rejects a page size over 60", () => {
  assert.throws(() => splitIntoPdfPages([1, 2], 61));
});

test("19. Asia/Dhaka date helpers validate and roll dates without server-local timezone dependence", () => {
  assert.equal(isDateOnly("2027-02-28"), true);
  assert.equal(isDateOnly("2027-02-29"), false);
  assert.equal(addMonths("2027-01-31", 1, 31), "2027-02-28");
  assert.equal(daysBetween("2027-01-01", "2027-01-31"), 30);
  assert.match(todayDhaka(), /^\d{4}-\d{2}-\d{2}$/);
});

test("20. session expiration checks idle and absolute expiry boundaries", () => {
  assert.equal(sessionExpired({ now: 10_000, lastSeenAt: 0, expiresAt: 100_000, idleMinutes: 1 }), false);
  assert.equal(sessionExpired({ now: 61_000, lastSeenAt: 0, expiresAt: 100_000, idleMinutes: 1 }), true);
  assert.equal(sessionExpired({ now: 100_001, lastSeenAt: 99_999, expiresAt: 100_000, idleMinutes: 15 }), true);
});


test("21. an entered first due date is preserved even when its day differs from the recurring payment day", () => {
  const rows = buildSchedule({ principalMinor: 120_000, annualRate: 0, tenureMonths: 3, firstDueDate: "2027-01-17", paymentDay: 10, method: "reducing_monthly" });
  assert.deepEqual(rows.map((row) => row.dueDate), ["2027-01-17", "2027-02-10", "2027-03-10"]);
});

test("22. daily interest starts accruing from the actual disbursement date", () => {
  const rows = buildSchedule({ principalMinor: 100_000, annualRate: 12, tenureMonths: 1, firstDueDate: "2027-02-01", paymentDay: 1, method: "reducing_daily", dayCountBasis: 365, startDate: "2027-01-01" });
  assert.equal(rows[0].interestMinor, Math.round(100_000 * .12 * 31 / 365));
});

test("23. actual/actual daily interest splits a period that crosses a leap-year boundary", () => {
  const rows = buildSchedule({ principalMinor: 100_000, annualRate: 12, tenureMonths: 1, firstDueDate: "2024-01-02", paymentDay: 2, method: "reducing_daily", dayCountBasis: "actual", startDate: "2023-12-31" });
  const expected = Math.round(100_000 * .12 * (1 / 365 + 1 / 366));
  assert.equal(rows[0].interestMinor, expected);
});

test("24. a normal installment cannot be used to overpay principal and bypass early settlement", () => {
  assert.throws(() => allocatePayment({ paidAmountMinor: 10_001, scheduledAmountMinor: 10_000, scheduledInterestMinor: 2_000, interestAlreadyPaidMinor: 0, outstandingPrincipalMinor: 50_000, amountAlreadyPaidMinor: 0 }));
});

test("25. flat-rate EMI is consistent with the principal and total flat interest", () => {
  const rows = buildSchedule({ principalMinor: 120_000, annualRate: 12, tenureMonths: 12, firstDueDate: "2027-01-10", paymentDay: 10, method: "flat_rate" });
  assert.equal(rows[0].emiMinor, 11_200);
  assert.equal(rows.reduce((sum, row) => sum + row.interestMinor, 0), 14_400);
});
