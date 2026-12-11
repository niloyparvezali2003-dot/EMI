import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildSchedule } from "@/lib/schedule";
import { allocatePayment, assertInstallmentPayable } from "@/lib/domain";
import { todayDhaka } from "@/lib/dates";
import { paymentSchema } from "@/lib/validation";
import { assertSameOrigin, errorResponse, HttpError, readJson } from "@/lib/http";
import { mapInstallmentSnapshot } from "@/lib/firestore-mappers";
import type { InstallmentRecord } from "@/lib/types";

export const runtime = "nodejs";

type Context = { params: Promise<{ loanId: string }> };
const stableId = (value: string) => createHash("sha256").update(value).digest("hex");

export async function POST(request: NextRequest, { params }: Context) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const { loanId } = await params;
    const input = paymentSchema.parse(await readJson(request));
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const installmentRef = loanRef.collection("installments").doc(input.installmentId);
    const paymentRef = loanRef.collection("payments").doc(stableId(input.idempotencyKey));
    const auditRef = db.collection("auditLogs").doc();
    const today = todayDhaka();

    const result = await db.runTransaction(async (tx) => {
      const [loanSnap, installmentSnap, duplicateSnap, allInstallments] = await Promise.all([
        tx.get(loanRef), tx.get(installmentRef), tx.get(paymentRef),
        tx.get(loanRef.collection("installments").orderBy("installmentNumber", "asc")),
      ]);
      if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
      if (!installmentSnap.exists) throw new HttpError("Installment not found.", 404);
      if (duplicateSnap.exists) throw new HttpError("This payment has already been recorded.", 409);
      const loan = loanSnap.data()!;
      const installment = installmentSnap.data()!;
      if (input.paidDate > today) throw new HttpError("Payment date cannot be in the future.", 400);
      if (input.paidDate < String(installment.dueDate)) throw new HttpError("A payment can only be recorded on or after this installment's due date.", 400);
      const unpaid: InstallmentRecord[] = allInstallments.docs
        .map((doc) => mapInstallmentSnapshot(doc))
        .filter((row) => ["pending", "overdue", "partial"].includes(String(row.status)))
        .sort((a, b) => Number(a.installmentNumber) - Number(b.installmentNumber));
      const lastPaidDate = allInstallments.docs
        .filter((doc) => doc.data().status === "paid" && typeof doc.data().paidDate === "string")
        .map((doc) => String(doc.data().paidDate))
        .sort()
        .at(-1);
      if (lastPaidDate && input.paidDate < lastPaidDate) throw new HttpError("Payment dates must follow the previously recorded installment history.", 400);
      assertInstallmentPayable({ status: String(installment.status), dueDate: String(installment.dueDate), today, isEarliestUnpaid: unpaid[0]?.id === installmentSnap.id, loanClosed: loan.status === "closed" });
      const allocation = allocatePayment({
        paidAmountMinor: input.paidAmountMinor,
        scheduledAmountMinor: Number(installment.emiMinor),
        scheduledInterestMinor: Number(installment.interestMinor),
        interestAlreadyPaidMinor: Number(installment.actualInterestMinor ?? 0),
        outstandingPrincipalMinor: Number(loan.currentOutstandingMinor),
        amountAlreadyPaidMinor: Number(installment.paidAmountMinor ?? 0),
      });
      const { interestNow, principalNow, newOutstandingMinor: newOutstanding, totalPaidOnInstallment, isComplete } = allocation;
      const totalInterestOnInstallment = Number(installment.actualInterestMinor ?? 0) + interestNow;
      const totalPrincipalOnInstallment = Number(installment.actualPrincipalMinor ?? 0) + principalNow;
      const nextStatus = isComplete ? "paid" : "partial";
      const reconciliationDifference = input.bankOutstandingMinor === undefined
        ? null : input.bankOutstandingMinor - newOutstanding;
      const paymentId = paymentRef.id;

      tx.create(paymentRef, {
        id: paymentId,
        installmentId: installmentSnap.id,
        installmentNumber: installment.installmentNumber,
        paidAmountMinor: input.paidAmountMinor,
        principalPaidMinor: principalNow,
        interestPaidMinor: interestNow,
        paidDate: input.paidDate,
        transactionReference: input.transactionReference ?? "",
        notes: input.notes ?? "",
        bankOutstandingMinor: input.bankOutstandingMinor ?? null,
        calculatedOutstandingMinor: newOutstanding,
        reconciliationDifferenceMinor: reconciliationDifference,
        idempotencyKeyDigest: stableId(input.idempotencyKey),
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(installmentRef, {
        paidAmountMinor: totalPaidOnInstallment,
        actualPrincipalMinor: totalPrincipalOnInstallment,
        actualInterestMinor: totalInterestOnInstallment,
        paidDate: input.paidDate,
        status: nextStatus,
        closingBalanceMinor: newOutstanding,
        isHistoricalSnapshot: isComplete,
        updatedAt: FieldValue.serverTimestamp(),
      });

      let nextDueDate = installment.dueDate as string;
      let currentEmiMinor = Number(loan.currentEmiMinor);
      let remainingScheduledMinor = Number(loan.remainingScheduledMinor);
      if (!isComplete) {
        remainingScheduledMinor = Math.max(0, remainingScheduledMinor - input.paidAmountMinor);
      }
      if (isComplete) {
        const remainingRows = unpaid.filter((row) => Number(row.installmentNumber) > Number(installment.installmentNumber));
        const remainingCount = remainingRows.length;
        if (remainingCount > 0 && newOutstanding > 0) {
          const nextFirstDate = remainingRows[0].dueDate as string;
          const rebuilt = buildSchedule({
            principalMinor: newOutstanding,
            annualRate: Number(loan.currentRate),
            tenureMonths: remainingCount,
            firstDueDate: nextFirstDate,
            paymentDay: Number(loan.paymentDay),
            method: loan.calculationMethod,
            emiMinor: loan.preserveBankEmi ? Number(loan.currentEmiMinor) : undefined,
            dayCountBasis: loan.dayCountBasis,
            startDate: input.paidDate,
            startInstallmentNumber: Number(remainingRows[0].installmentNumber),
          });
          const byNo = new Map(rebuilt.map((row) => [row.installmentNumber, row]));
          for (const row of remainingRows) {
            const docRef = loanRef.collection("installments").doc(String(row.installmentNumber).padStart(4, "0"));
            const fresh = byNo.get(Number(row.installmentNumber));
            if (fresh) tx.update(docRef, { ...fresh, status: "pending", paidAmountMinor: 0, actualPrincipalMinor: 0, actualInterestMinor: 0, paidDate: null, isHistoricalSnapshot: false, updatedAt: FieldValue.serverTimestamp() });
            else tx.update(docRef, { status: "cancelled", updatedAt: FieldValue.serverTimestamp() });
          }
          nextDueDate = rebuilt[0]?.dueDate ?? "";
          currentEmiMinor = rebuilt[0]?.emiMinor ?? 0;
          remainingScheduledMinor = rebuilt.reduce((sum, row) => sum + row.emiMinor, 0);
        } else {
          for (const row of remainingRows) {
            const docRef = loanRef.collection("installments").doc(String(row.installmentNumber).padStart(4, "0"));
            tx.update(docRef, { status: "cancelled", cancelledAt: FieldValue.serverTimestamp(), cancellationReason: "principal_fully_repaid", updatedAt: FieldValue.serverTimestamp() });
          }
          nextDueDate = "";
          remainingScheduledMinor = 0;
        }
      }

      const paidCount = allInstallments.docs.filter((doc) => doc.id === installmentSnap.id ? isComplete : doc.data().status === "paid").length;
      tx.update(loanRef, {
        currentOutstandingMinor: newOutstanding,
        totalPaidMinor: Number(loan.totalPaidMinor ?? 0) + input.paidAmountMinor,
        principalPaidMinor: Number(loan.principalPaidMinor ?? 0) + principalNow,
        interestPaidMinor: Number(loan.interestPaidMinor ?? 0) + interestNow,
        installmentsPaid: paidCount,
        currentEmiMinor,
        nextDueDate: nextDueDate || null,
        remainingScheduledMinor,
        status: newOutstanding === 0 && isComplete ? "closed" : remainingRowsStatus(allInstallments.docs, installmentSnap.id, isComplete, today),
        closedAt: newOutstanding === 0 && isComplete ? input.paidDate : null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (input.bankOutstandingMinor !== undefined) {
        const reconciliationRef = loanRef.collection("adjustments").doc(randomUUID());
        tx.create(reconciliationRef, {
          id: reconciliationRef.id,
          type: "reconciliation",
          websiteOutstandingMinor: newOutstanding,
          bankOutstandingMinor: input.bankOutstandingMinor,
          differenceMinor: reconciliationDifference,
          reconciliationStatus: Math.abs(reconciliationDifference ?? 0) <= Math.max(0, Number(process.env.RECONCILIATION_TOLERANCE_MINOR ?? 100)) ? "matched" : Math.abs(reconciliationDifference ?? 0) <= Math.max(0, Number(process.env.RECONCILIATION_TOLERANCE_MINOR ?? 100)) * 10 ? "small_difference" : "review_required",
          effectiveDate: input.paidDate,
          note: "Captured with EMI payment.",
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      tx.create(auditRef, { eventType: "emi_payment_recorded", loanId, at: FieldValue.serverTimestamp(), metadata: { installmentId: input.installmentId, paidAmountMinor: input.paidAmountMinor } });
      return { newOutstanding, reconciliationDifference, status: nextStatus };
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) { return errorResponse(error); }
}

function remainingRowsStatus(rows: FirebaseFirestore.QueryDocumentSnapshot[], currentId: string, currentComplete: boolean, today: string) {
  const unpaid: InstallmentRecord[] = rows
    .map((doc) => {
      const row = mapInstallmentSnapshot(doc);
      return { ...row, status: doc.id === currentId ? (currentComplete ? "paid" : "partial") : row.status };
    })
    .filter((row) => ["pending", "overdue", "partial"].includes(String(row.status)))
    .sort((a, b) => Number(a.installmentNumber) - Number(b.installmentNumber));
  return unpaid[0] && String(unpaid[0].dueDate) < today ? "overdue" : "active";
}
