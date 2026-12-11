import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { isDateOnly, todayDhaka } from "@/lib/dates";
import { classifyReconciliation } from "@/lib/domain";
import { assertSameOrigin, errorResponse, HttpError, readJson } from "@/lib/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ loanId: string }> };

export async function POST(request: NextRequest, { params }: Context) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const { loanId } = await params;
    const body = await readJson(request) as { bankOutstandingMinor?: unknown; effectiveDate?: unknown; note?: unknown };
    if (!Number.isSafeInteger(body.bankOutstandingMinor) || Number(body.bankOutstandingMinor) < 0) throw new HttpError("Enter a valid bank outstanding amount.", 400);
    if (typeof body.effectiveDate !== "string" || !isDateOnly(body.effectiveDate) || body.effectiveDate > todayDhaka()) throw new HttpError("Enter a valid reconciliation date.", 400);
    if (typeof body.note !== "undefined" && (typeof body.note !== "string" || body.note.length > 500)) throw new HttpError("Reconciliation note is too long.", 400);
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const auditRef = db.collection("auditLogs").doc();
    const result = await db.runTransaction(async (tx) => {
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
      const loan = loanSnap.data()!;
      const website = Number(loan.currentOutstandingMinor);
      const bank = Number(body.bankOutstandingMinor);
      const difference = bank - website;
      const tolerance = Math.max(0, Number(process.env.RECONCILIATION_TOLERANCE_MINOR ?? 100));
      const status = classifyReconciliation(difference, tolerance);
      const ref = loanRef.collection("adjustments").doc();
      tx.create(ref, {
        id: ref.id, type: "reconciliation", websiteOutstandingMinor: website,
        bankOutstandingMinor: bank, differenceMinor: difference,
        reconciliationStatus: status, effectiveDate: body.effectiveDate,
        note: body.note ?? "", createdAt: FieldValue.serverTimestamp(),
      });
      const auditMetadata = { websiteOutstandingMinor: website, bankOutstandingMinor: bank, differenceMinor: difference, status };
      tx.create(auditRef, { eventType: "balance_reconciled", loanId, at: FieldValue.serverTimestamp(), metadata: auditMetadata });
      return auditMetadata;
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) { return errorResponse(error); }
}
