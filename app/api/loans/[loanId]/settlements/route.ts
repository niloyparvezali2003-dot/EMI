import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { settlementSchema } from "@/lib/validation";
import { assertSameOrigin, errorResponse, HttpError, readJson } from "@/lib/http";
import { todayDhaka } from "@/lib/dates";

export const runtime = "nodejs";
type Context = { params: Promise<{ loanId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const { loanId } = await params;
    const input = settlementSchema.parse(await readJson(request));
    if (input.settlementDate > todayDhaka()) throw new HttpError("Settlement date cannot be in the future.", 400);
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const auditRef = db.collection("auditLogs").doc();
    const result = await db.runTransaction(async (tx) => {
      const [loanSnap, rowsSnap] = await Promise.all([
        tx.get(loanRef), tx.get(loanRef.collection("installments").orderBy("installmentNumber", "asc")),
      ]);
      if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
      const loan = loanSnap.data()!;
      if (loan.status === "closed") throw new HttpError("This loan has already been closed.", 409);
      const settlementRef = loanRef.collection("settlements").doc();
      const settlementTotalPaidMinor = input.settlementAmountMinor + input.settlementFeeMinor + input.otherAdjustmentMinor;
      if (!Number.isSafeInteger(settlementTotalPaidMinor) || settlementTotalPaidMinor < 0) {
        throw new HttpError("Settlement total must be a valid non-negative amount.", 400);
      }
      tx.create(settlementRef, {
        id: settlementRef.id,
        settlementDate: input.settlementDate,
        settlementAmountMinor: input.settlementAmountMinor,
        settlementFeeMinor: input.settlementFeeMinor,
        otherAdjustmentMinor: input.otherAdjustmentMinor,
        reference: input.reference ?? "",
        notes: input.notes ?? "",
        ownerConfirmedBankAmount: true,
        settlementTotalPaidMinor,
        previousOutstandingMinor: Number(loan.currentOutstandingMinor),
        createdAt: FieldValue.serverTimestamp(),
      });
      for (const row of rowsSnap.docs) {
        if (["pending", "overdue", "partial"].includes(String(row.data().status))) {
          tx.update(row.ref, { status: "cancelled", cancelledAt: FieldValue.serverTimestamp(), cancellationReason: "early_settlement", updatedAt: FieldValue.serverTimestamp() });
        }
      }
      tx.update(loanRef, {
        status: "closed", closedAt: input.settlementDate,
        closeSettlementId: settlementRef.id,
        currentOutstandingMinor: 0,
        settlementPaidMinor: Number(loan.settlementPaidMinor ?? 0) + settlementTotalPaidMinor,
        nextDueDate: null,
        remainingScheduledMinor: 0,
        updatedAt: FieldValue.serverTimestamp(),
      });
      const auditMetadata = { settlementId: settlementRef.id, settlementAmountMinor: input.settlementAmountMinor, settlementTotalPaidMinor };
      tx.create(auditRef, { eventType: "loan_early_settlement", loanId, at: FieldValue.serverTimestamp(), metadata: auditMetadata });
      return auditMetadata;
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) { return errorResponse(error); }
}
