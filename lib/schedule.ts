import Decimal from "decimal.js";
import { addMonths, daysBetween, isDateOnly } from "@/lib/dates";
import { minorToDecimal, roundMinor, toMinor } from "@/lib/money";
import type { CalculationMethod, LoanInput, ScheduleRow } from "@/lib/types";

export function calculateEmiMinor(principalMinor: number, annualRate: number, months: number): number {
  if (!Number.isSafeInteger(principalMinor) || principalMinor <= 0 || !Number.isInteger(months) || months < 1 || months > 480) {
    throw new Error("Principal and tenure must be valid.");
  }
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error("Interest rate must be between 0 and 100%.");
  const principal = minorToDecimal(principalMinor);
  if (annualRate === 0) return toMinor(principal.div(months));
  const monthlyRate = new Decimal(annualRate).div(1200);
  const factor = new Decimal(1).plus(monthlyRate).pow(months);
  const emi = principal.mul(monthlyRate).mul(factor).div(factor.minus(1));
  return roundMinor(emi);
}

export function calculateScheduledEmiMinor(
  principalMinor: number,
  annualRate: number,
  months: number,
  method: CalculationMethod,
): number {
  if (method !== "flat_rate") return calculateEmiMinor(principalMinor, annualRate, months);
  if (!Number.isSafeInteger(principalMinor) || principalMinor <= 0 || !Number.isInteger(months) || months < 1 || months > 480) {
    throw new Error("Principal and tenure must be valid.");
  }
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error("Interest rate must be between 0 and 100%.");
  const principal = minorToDecimal(principalMinor);
  const interest = principal.mul(annualRate).div(100).mul(months).div(12);
  return roundMinor(principal.plus(interest).div(months));
}

function actualYearFraction(startDate: string, endDate: string): Decimal {
  const start = new Date(`${startDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${endDate}T00:00:00.000Z`).getTime();
  if (end <= start) return new Decimal(0);
  let cursor = start;
  let total = new Decimal(0);
  const dayMs = 86_400_000;
  while (cursor < end) {
    const current = new Date(cursor);
    const year = current.getUTCFullYear();
    const nextYear = Date.UTC(year + 1, 0, 1);
    const segmentEnd = Math.min(end, nextYear);
    const days = (segmentEnd - cursor) / dayMs;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    total = total.plus(new Decimal(days).div(leap ? 366 : 365));
    cursor = segmentEnd;
  }
  return total;
}

export interface BuildScheduleOptions {
  principalMinor: number;
  annualRate: number;
  tenureMonths: number;
  firstDueDate: string;
  paymentDay: number;
  method: CalculationMethod;
  emiMinor?: number;
  dayCountBasis?: 360 | 365 | "actual";
  startDate?: string;
  startInstallmentNumber?: number;
}

export function buildSchedule(options: BuildScheduleOptions): ScheduleRow[] {
  const {
    principalMinor, annualRate, tenureMonths, firstDueDate, paymentDay,
    method, dayCountBasis = "actual", startDate = firstDueDate,
    startInstallmentNumber = 1,
  } = options;
  if (method === "custom_schedule") throw new Error("Custom bank schedules must be supplied as fixed installment rows; automatic generation is disabled for this method.");
  if (!Number.isSafeInteger(principalMinor) || principalMinor <= 0) throw new Error("Principal must be positive.");
  if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 480) throw new Error("Tenure must be between 1 and 480 months.");
  if (!Number.isInteger(paymentDay) || paymentDay < 1 || paymentDay > 31) throw new Error("Payment day must be 1–31.");
  if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error("Interest rate must be between 0 and 100%.");
  if (!isDateOnly(firstDueDate) || !isDateOnly(startDate)) throw new Error("Schedule dates must be valid calendar dates.");

  const fixedEmiMinor = options.emiMinor ?? calculateScheduledEmiMinor(principalMinor, annualRate, tenureMonths, method);
  const principal = minorToDecimal(principalMinor);
  const scheduledInterestTotal = method === "flat_rate"
    ? principal.mul(annualRate).div(100).mul(tenureMonths).div(12)
    : new Decimal(0);
  const flatInterestPerMonth = scheduledInterestTotal.div(tenureMonths);

  let balanceMinor = principalMinor;
  let previousDate = startDate;
  const result: ScheduleRow[] = [];

  for (let i = 0; i < tenureMonths && balanceMinor > 0; i += 1) {
    const dueDate = i === 0 ? firstDueDate : addMonths(firstDueDate, i, paymentDay);
    let interestMinor: number;
    let principalMinorPart: number;
    let emi: number;

    if (method === "flat_rate") {
      interestMinor = i === tenureMonths - 1
        ? Math.max(0, toMinor(scheduledInterestTotal) - result.reduce((sum, row) => sum + row.interestMinor, 0))
        : roundMinor(flatInterestPerMonth);
      const expected = Math.max(1, fixedEmiMinor);
      if (expected <= interestMinor && i < tenureMonths - 1) {
        throw new Error("The selected EMI does not cover the flat-rate interest due for this installment.");
      }
      principalMinorPart = i === tenureMonths - 1
        ? balanceMinor
        : Math.min(balanceMinor, Math.max(0, expected - interestMinor));
      emi = principalMinorPart + interestMinor;
    } else {
      const opening = minorToDecimal(balanceMinor);
      if (method === "reducing_daily") {
        const elapsedDays = daysBetween(previousDate, dueDate);
        const yearFraction = dayCountBasis === "actual"
          ? actualYearFraction(previousDate, dueDate)
          : new Decimal(elapsedDays).div(dayCountBasis);
        interestMinor = roundMinor(opening.mul(annualRate).div(100).mul(yearFraction));
      } else {
        interestMinor = roundMinor(opening.mul(annualRate).div(1200));
      }
      const expected = Math.max(1, fixedEmiMinor);
      if (expected <= interestMinor && i < tenureMonths - 1) {
        throw new Error("The selected EMI does not cover the interest due for this installment. Check the bank-provided amount or calculation method.");
      }
      principalMinorPart = Math.min(balanceMinor, Math.max(0, expected - interestMinor));
      if (i === tenureMonths - 1) principalMinorPart = balanceMinor;
      emi = principalMinorPart + interestMinor;
      if (emi > balanceMinor + interestMinor) emi = balanceMinor + interestMinor;
    }

    const openingBalance = balanceMinor;
    balanceMinor = Math.max(0, balanceMinor - principalMinorPart);
    result.push({
      installmentNumber: startInstallmentNumber + i,
      dueDate,
      openingBalanceMinor: openingBalance,
      principalMinor: principalMinorPart,
      interestMinor,
      emiMinor: emi,
      closingBalanceMinor: balanceMinor,
      rateApplied: annualRate,
      calculationMethod: method,
    });
    previousDate = dueDate;
  }

  if (result.length > 0 && result[result.length - 1].closingBalanceMinor > 0) {
    const last = result[result.length - 1];
    const remaining = last.closingBalanceMinor;
    last.principalMinor += remaining;
    last.emiMinor += remaining;
    last.closingBalanceMinor = 0;
  }
  return result;
}

export function rebuildFutureSchedule(
  loan: Pick<LoanInput, "firstDueDate" | "paymentDay" | "calculationMethod" | "dayCountBasis">,
  balanceMinor: number,
  firstInstallmentNumber: number,
  remainingCount: number,
  annualRate: number,
  preserveTenure: boolean,
  existingEmiMinor?: number,
): ScheduleRow[] {
  if (remainingCount <= 0 || balanceMinor <= 0) return [];
  const effectiveEmi = preserveTenure || !existingEmiMinor
    ? calculateScheduledEmiMinor(balanceMinor, annualRate, remainingCount, loan.calculationMethod)
    : existingEmiMinor;
  const firstDate = firstInstallmentNumber === 1
    ? loan.firstDueDate
    : addMonths(loan.firstDueDate, firstInstallmentNumber - 1, loan.paymentDay);
  return buildSchedule({
    principalMinor: balanceMinor,
    annualRate,
    tenureMonths: remainingCount,
    firstDueDate: firstDate,
    paymentDay: loan.paymentDay,
    method: loan.calculationMethod,
    emiMinor: effectiveEmi,
    dayCountBasis: loan.dayCountBasis,
    startDate: firstDate,
    startInstallmentNumber: firstInstallmentNumber,
  });
}
