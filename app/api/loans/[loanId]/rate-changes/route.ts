import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildSchedule, calculateScheduledEmiMinor } from "@/lib/schedule";
import { rateChangeSchema } from "@/lib/validation";
import { assertSameOrigin, errorResponse, HttpError, readJson } from "@/lib/http";
import { todayDhaka } from "@/lib/dates";
import { mapInstallmentSnapshot } from "@/lib/firestore-mappers";
import type { InstallmentRecord } from "@/lib/types";

export const runtime = "nodejs";
type Context = { params: Promise<{ loanId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const { loanId } = await params;
    const input = rateChangeSchema.parse(await readJson(request));
    if (input.changeDate > todayDhaka()) throw new HttpError("Rate change date cannot be in the future.", 400);
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const auditRef = db.collection("auditLogs").doc();
    const result = await db.runTransaction(async (tx) => {
      const [loanSnap, rowsSnap] = await Promise.all([
        tx.get(loanRef), tx.get(loanRef.collection("installments").orderBy("installmentNumber", "asc")),
      ]);
      if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
      const loan = loanSnap.data()!;
      if (loan.status === "closed") throw new HttpError("A closed loan cannot have its rate changed.", 409);
      const rows: InstallmentRecord[] = rowsSnap.docs.map((doc) => mapInstallmentSnapshot(doc));
      const unpaid = rows.filter((row) => ["pending", "overdue", "partial"].includes(String(row.status))).sort((a, b) => Number(a.installmentNumber) - Number(b.installmentNumber));
      if (!unpaid.length) throw new HttpError("There are no unpaid installments to recalculate.", 409);
      if (unpaid.some((row) => row.status === "partial")) throw new HttpError("Finish the partially paid installment before applying a rate change. This protects the recorded partial-payment history.", 409);
      const first = unpaid[0];
      const lastPaidDate = rows
        .filter((row) => row.status === "paid" && typeof row.paidDate === "string")
        .map((row) => String(row.paidDate))
        .sort()
        .at(-1);
      const effectiveCalculationStart = lastPaidDate && lastPaidDate > input.changeDate ? lastPaidDate : input.changeDate;
      const oldRate = Number(loan.currentRate);
      const remainingCount = unpaid.length;
      const emi = input.policy === "preserve_emi"
        ? Number(loan.currentEmiMinor)
        : calculateScheduledEmiMinor(Number(loan.currentOutstandingMinor), input.newRate, remainingCount, loan.calculationMethod);
      const rebuilt = buildSchedule({
        principalMinor: Number(loan.currentOutstandingMinor), annualRate: input.newRate,
        tenureMonths: remainingCount, firstDueDate: String(first.dueDate), paymentDay: Number(loan.paymentDay),
        method: loan.calculationMethod, emiMinor: emi, dayCountBasis: loan.dayCountBasis,
        startDate: effectiveCalculationStart, startInstallmentNumber: Number(first.installmentNumber),
      });
      const byNumber = new Map(rebuilt.map((row) => [row.installmentNumber, row]));
      for (const row of unpaid) {
        const ref = loanRef.collection("installments").doc(row.id);
        const fresh = byNumber.get(Number(row.installmentNumber));
        if (fresh) tx.update(ref, { ...fresh, status: "pending", paidAmountMinor: 0, actualPrincipalMinor: 0, actualInterestMinor: 0, paidDate: null, isHistoricalSnapshot: false, updatedAt: FieldValue.serverTimestamp() });
        else tx.update(ref, { status: "cancelled", updatedAt: FieldValue.serverTimestamp() });
      }
      const changeRef = loanRef.collection("rateChanges").doc();
      tx.create(changeRef, {
        id: changeRef.id, oldRate, newRate: input.newRate, changeDate: input.changeDate,
        effectiveInstallmentNumber: first.installmentNumber,
        policy: input.policy, note: input.note ?? "", createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(loanRef, {
        currentRate: input.newRate,
        currentEmiMinor: rebuilt[0]?.emiMinor ?? 0,
        preserveBankEmi: input.policy === "preserve_emi",
        nextDueDate: rebuilt[0]?.dueDate ?? null,
        remainingScheduledMinor: rebuilt.reduce((sum, row) => sum + row.emiMinor, 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
      const auditMetadata = { oldRate, newRate: input.newRate, effectiveInstallmentNumber: first.installmentNumber, newEmiMinor: rebuilt[0]?.emiMinor ?? 0 };
      tx.create(auditRef, { eventType: "loan_rate_changed", loanId, at: FieldValue.serverTimestamp(), metadata: auditMetadata });
      return auditMetadata;
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) { return errorResponse(error); }
}
