import { z } from "zod";
import { isDateOnly } from "@/lib/dates";

const dateOnly = z.string().refine(isDateOnly, "Enter a valid date.");
const moneyMinor = z.number().int().positive().max(9_000_000_000_000);

export const loanSchema = z.object({
  name: z.string().trim().min(2).max(80),
  bankName: z.string().trim().min(2).max(80),
  reference: z.string().trim().max(80).optional().default(""),
  category: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  principalMinor: moneyMinor,
  currency: z.literal("BDT").default("BDT"),
  disbursementDate: dateOnly,
  firstDueDate: dateOnly,
  paymentDay: z.number().int().min(1).max(31),
  annualRate: z.number().min(0).max(100),
  tenureMonths: z.number().int().min(1).max(480),
  calculationMethod: z.enum(["reducing_monthly", "reducing_daily", "flat_rate", "custom_schedule"]),
  emiMinor: z.number().int().positive().optional(),
  dayCountBasis: z.union([z.literal(360), z.literal(365), z.literal("actual")]).optional(),
  preserveBankEmi: z.boolean().optional().default(false),
}).refine((value) => value.firstDueDate >= value.disbursementDate, {
  message: "First EMI date must be on or after the disbursement date.",
  path: ["firstDueDate"],
}).refine((value) => value.calculationMethod !== "custom_schedule", {
  message: "Custom schedules must be imported using the schedule-import workflow; automatic creation is not enabled yet.",
  path: ["calculationMethod"],
});

export const paymentSchema = z.object({
  installmentId: z.string().min(1).max(16),
  paidAmountMinor: moneyMinor,
  paidDate: dateOnly,
  transactionReference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
  bankOutstandingMinor: z.number().int().nonnegative().max(9_000_000_000_000).optional(),
  idempotencyKey: z.string().uuid(),
});

export const rateChangeSchema = z.object({
  newRate: z.number().min(0).max(100),
  changeDate: dateOnly,
  policy: z.enum(["preserve_tenure", "preserve_emi"]),
  note: z.string().trim().max(500).optional(),
});

export const adjustmentSchema = z.object({
  deltaMinor: z.number().int().min(-9_000_000_000_000).max(9_000_000_000_000).refine((v) => v !== 0),
  effectiveDate: dateOnly,
  reason: z.string().trim().min(3).max(240),
  reference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

export const settlementSchema = z.object({
  settlementDate: dateOnly,
  settlementAmountMinor: moneyMinor,
  settlementFeeMinor: z.number().int().nonnegative().max(9_000_000_000_000).optional().default(0),
  otherAdjustmentMinor: z.number().int().min(-9_000_000_000_000).max(9_000_000_000_000).optional().default(0),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
});
