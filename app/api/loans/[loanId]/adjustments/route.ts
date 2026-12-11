import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildSchedule, calculateScheduledEmiMinor } from "@/lib/schedule";
import { adjustmentSchema } from "@/lib/validation";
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
    const input = adjustmentSchema.parse(await readJson(request));
    if (input.effectiveDate > todayDhaka()) throw new HttpError("Adjustment date cannot be in the future.", 400);
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const auditRef = db.collection("auditLogs").doc();
    const result = await db.runTransaction(async (tx) => {
      const [loanSnap, rowsSnap] = await Promise.all([
        tx.get(loanRef), tx.get(loanRef.collection("installments").orderBy("installmentNumber", "asc")),
      ]);
      if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
      const loan = loanSnap.data()!;
      if (loan.status === "closed") throw new HttpError("A closed loan cannot be adjusted.", 409);
      const updatedBalance = Number(loan.currentOutstandingMinor) + input.deltaMinor;
      if (updatedBalance <= 0) throw new HttpError("Use the early-settlement workflow to close a loan. A balance adjustment cannot reduce principal to zero.", 400);
      const rows: InstallmentRecord[] = rowsSnap.docs.map((doc) => mapInstallmentSnapshot(doc));
      const unpaid = rows.filter((row) => ["pending", "overdue", "partial"].includes(String(row.status))).sort((a, b) => Number(a.installmentNumber) - Number(b.installmentNumber));
      if (unpaid.some((row) => row.status === "partial")) throw new HttpError("Finish the partially paid installment before applying a balance adjustment. This protects the recorded partial-payment history.", 409);
      const first = unpaid[0];
      const lastPaidDate = rows
        .filter((row) => row.status === "paid" && typeof row.paidDate === "string")
        .map((row) => String(row.paidDate))
        .sort()
        .at(-1);
      const effectiveCalculationStart = lastPaidDate && lastPaidDate > input.effectiveDate ? lastPaidDate : input.effectiveDate;
      let rebuilt: ReturnType<typeof buildSchedule> = [];
      if (first && updatedBalance > 0) {
        const remainingCount = unpaid.length;
        rebuilt = buildSchedule({
          principalMinor: updatedBalance,
          annualRate: Number(loan.currentRate),
          tenureMonths: remainingCount,
          firstDueDate: String(first.dueDate),
          paymentDay: Number(loan.paymentDay),
          method: loan.calculationMethod,
          emiMinor: loan.preserveBankEmi
            ? Number(loan.currentEmiMinor)
            : calculateScheduledEmiMinor(updatedBalance, Number(loan.currentRate), remainingCount, loan.calculationMethod),
          dayCountBasis: loan.dayCountBasis,
          startDate: effectiveCalculationStart,
          startInstallmentNumber: Number(first.installmentNumber),
        });
        const byNumber = new Map(rebuilt.map((row) => [row.installmentNumber, row]));
        for (const row of unpaid) {
          const ref = loanRef.collection("installments").doc(row.id);
          const fresh = byNumber.get(Number(row.installmentNumber));
          if (fresh) tx.update(ref, { ...fresh, status: "pending", paidAmountMinor: 0, actualPrincipalMinor: 0, actualInterestMinor: 0, paidDate: null, isHistoricalSnapshot: false, updatedAt: FieldValue.serverTimestamp() });
          else tx.update(ref, { status: "cancelled", updatedAt: FieldValue.serverTimestamp() });
        }
      }
      const adjustmentRef = loanRef.collection("adjustments").doc();
      tx.create(adjustmentRef, {
        id: adjustmentRef.id, type: "balance_adjustment", deltaMinor: input.deltaMinor,
        previousOutstandingMinor: Number(loan.currentOutstandingMinor), newOutstandingMinor: updatedBalance,
        effectiveDate: input.effectiveDate, reason: input.reason, reference: input.reference ?? "",
        note: input.note ?? "", createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(loanRef, {
        currentOutstandingMinor: updatedBalance,
        currentEmiMinor: rebuilt[0]?.emiMinor ?? Number(loan.currentEmiMinor),
        nextDueDate: rebuilt[0]?.dueDate ?? null,
        remainingScheduledMinor: rebuilt.reduce((sum, row) => sum + row.emiMinor, 0),
        status: updatedBalance === 0 ? "closed" : loan.status,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const auditMetadata = { previousOutstandingMinor: Number(loan.currentOutstandingMinor), newOutstandingMinor: updatedBalance, reason: input.reason };
      tx.create(auditRef, { eventType: "balance_adjusted", loanId, at: FieldValue.serverTimestamp(), metadata: auditMetadata });
      return auditMetadata;
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) { return errorResponse(error); }
}
