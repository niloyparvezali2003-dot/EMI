import { HttpError } from "@/lib/http";

export function allocatePayment(input: {
  paidAmountMinor: number;
  scheduledAmountMinor: number;
  scheduledInterestMinor: number;
  interestAlreadyPaidMinor: number;
  outstandingPrincipalMinor: number;
  amountAlreadyPaidMinor: number;
}) {
  const { paidAmountMinor, scheduledAmountMinor, scheduledInterestMinor, interestAlreadyPaidMinor, outstandingPrincipalMinor, amountAlreadyPaidMinor } = input;
  if (![paidAmountMinor, scheduledAmountMinor, scheduledInterestMinor, interestAlreadyPaidMinor, outstandingPrincipalMinor, amountAlreadyPaidMinor].every(Number.isSafeInteger)) {
    throw new HttpError("Payment values must be whole minor currency units.", 400);
  }
  if (paidAmountMinor <= 0 || scheduledAmountMinor <= 0 || outstandingPrincipalMinor < 0) throw new HttpError("Payment amount is invalid.", 400);
  const scheduledRemainder = scheduledAmountMinor - amountAlreadyPaidMinor;
  if (scheduledRemainder <= 0 || paidAmountMinor > scheduledRemainder) {
    throw new HttpError("The payment cannot exceed the unpaid portion of this scheduled installment. Use the early-settlement workflow for a full loan payoff.", 400);
  }
  const interestNow = Math.min(paidAmountMinor, Math.max(0, scheduledInterestMinor - interestAlreadyPaidMinor));
  const principalNow = Math.min(outstandingPrincipalMinor, Math.max(0, paidAmountMinor - interestNow));
  if (interestNow + principalNow !== paidAmountMinor) throw new HttpError("Payment amount exceeds the remaining principal and interest for this installment.", 400);
  const totalPaidOnInstallment = amountAlreadyPaidMinor + paidAmountMinor;
  return {
    interestNow,
    principalNow,
    newOutstandingMinor: outstandingPrincipalMinor - principalNow,
    totalPaidOnInstallment,
    isComplete: totalPaidOnInstallment >= scheduledAmountMinor,
  };
}

export function assertInstallmentPayable(input: {
  status: string;
  dueDate: string;
  today: string;
  isEarliestUnpaid: boolean;
  loanClosed: boolean;
}) {
  if (input.loanClosed) throw new HttpError("This loan is closed. No further EMI payments can be recorded.", 409);
  if (input.dueDate > input.today) throw new HttpError("This installment is locked until its due date.", 409);
  if (["paid", "cancelled"].includes(input.status)) throw new HttpError("This installment is already finalized and cannot be changed.", 409);
  if (!input.isEarliestUnpaid) throw new HttpError("Record the earliest unpaid installment first. Later installments remain locked.", 409);
}

export function classifyReconciliation(differenceMinor: number, toleranceMinor = 100) {
  const difference = Math.abs(differenceMinor);
  if (difference <= toleranceMinor) return "matched" as const;
  if (difference <= toleranceMinor * 10) return "small_difference" as const;
  return "review_required" as const;
}

export function partitionInstallments<T extends { status: string }>(rows: T[]) {
  return {
    immutable: rows.filter((row) => row.status === "paid" || row.status === "cancelled"),
    replaceable: rows.filter((row) => row.status !== "paid" && row.status !== "cancelled"),
  };
}

export function splitIntoPdfPages<T>(rows: T[], pageSize = 36): T[][] {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 60) throw new Error("PDF pages may contain at most 60 installment records.");
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += pageSize) pages.push(rows.slice(i, i + pageSize));
  return pages;
}

export function sessionExpired(input: { now: number; lastSeenAt: number; expiresAt: number; idleMinutes: number }) {
  return input.now > input.expiresAt || input.now - input.lastSeenAt > input.idleMinutes * 60_000;
}
