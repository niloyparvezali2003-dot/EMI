export type CalculationMethod =
  | "reducing_monthly"
  | "reducing_daily"
  | "flat_rate"
  | "custom_schedule";

export type LoanStatus = "active" | "overdue" | "closed";
export type InstallmentStatus = "pending" | "overdue" | "paid" | "partial" | "cancelled";

export interface LoanInput {
  name: string;
  bankName: string;
  reference?: string;
  category?: string;
  notes?: string;
  principalMinor: number;
  currency: "BDT";
  disbursementDate: string;
  firstDueDate: string;
  paymentDay: number;
  annualRate: number;
  tenureMonths: number;
  calculationMethod: CalculationMethod;
  emiMinor?: number;
  dayCountBasis?: 360 | 365 | "actual";
  preserveBankEmi?: boolean;
}

export interface LoanRecord extends LoanInput {
  id: string;
  createdAt: string;
  status: LoanStatus;
  originalEmiMinor: number;
  currentEmiMinor: number;
  originalRate: number;
  currentRate: number;
  totalInstallments: number;
  currentOutstandingMinor: number;
  totalPaidMinor: number;
  principalPaidMinor: number;
  interestPaidMinor: number;
  remainingScheduledMinor: number;
  installmentsPaid: number;
  settlementPaidMinor?: number;
  nextDueDate: string | null;
  closedAt?: string | null;
  calculationVersion: number;
}

export interface InstallmentRecord {
  id: string;
  installmentNumber: number;
  dueDate: string;
  openingBalanceMinor: number;
  principalMinor: number;
  interestMinor: number;
  emiMinor: number;
  closingBalanceMinor: number;
  paidAmountMinor: number;
  actualPrincipalMinor: number;
  actualInterestMinor: number;
  paidDate: string | null;
  status: InstallmentStatus;
  rateApplied: number;
  calculationMethod: CalculationMethod;
  isHistoricalSnapshot: boolean;
}

export interface PaymentRecord {
  id: string;
  installmentId: string;
  installmentNumber: number;
  paidAmountMinor: number;
  principalPaidMinor: number;
  interestPaidMinor: number;
  paidDate: string;
  transactionReference?: string;
  notes?: string;
  bankOutstandingMinor?: number | null;
  calculatedOutstandingMinor: number;
  reconciliationDifferenceMinor?: number | null;
  createdAt: string;
}

export interface ScheduleRow {
  installmentNumber: number;
  dueDate: string;
  openingBalanceMinor: number;
  principalMinor: number;
  interestMinor: number;
  emiMinor: number;
  closingBalanceMinor: number;
  rateApplied: number;
  calculationMethod: CalculationMethod;
}
