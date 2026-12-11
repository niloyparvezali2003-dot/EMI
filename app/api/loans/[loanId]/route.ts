import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { todayDhaka } from "@/lib/dates";
import { assertSameOrigin, errorResponse, readJson, HttpError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ loanId: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    await requireSession();
    const { loanId } = await params;
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const loanSnap = await loanRef.get();
    if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);
    const [installmentsSnap, rateChangesSnap, adjustmentsSnap, settlementsSnap, paymentsSnap] = await Promise.all([
      loanRef.collection("installments").orderBy("installmentNumber", "asc").get(),
      loanRef.collection("rateChanges").orderBy("createdAt", "desc").get(),
      loanRef.collection("adjustments").orderBy("createdAt", "desc").get(),
      loanRef.collection("settlements").orderBy("createdAt", "desc").get(),
      loanRef.collection("payments").orderBy("createdAt", "desc").get(),
    ]);
    const serialize = (doc: FirebaseFirestore.QueryDocumentSnapshot) => {
      const data = doc.data();
      return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value && typeof value === "object" && "toDate" in value ? (value as FirebaseFirestore.Timestamp).toDate().toISOString() : value]));
    };
    const serializedInstallments = installmentsSnap.docs.map(serialize);
    const today = todayDhaka();
    const hasOverdue = serializedInstallments.some((row) =>
      ["pending", "partial", "overdue"].includes(String(row.status)) && String(row.dueDate) < today,
    );
    const loanData = serialize(loanSnap as FirebaseFirestore.QueryDocumentSnapshot);
    const derivedStatus = loanData.status === "closed" ? "closed" : hasOverdue ? "overdue" : "active";
    return NextResponse.json({
      loan: { id: loanSnap.id, ...loanData, status: derivedStatus },
      installments: serializedInstallments,
      rateChanges: rateChangesSnap.docs.map(serialize),
      adjustments: adjustmentsSnap.docs.map(serialize),
      settlements: settlementsSnap.docs.map(serialize),
      payments: paymentsSnap.docs.map(serialize),
    });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const { loanId } = await params;
    const body = await readJson(request) as Record<string, unknown>;
    const allowed = ["name", "bankName", "reference", "category", "notes"];
    if (Object.keys(body).some((key) => !allowed.includes(key))) throw new HttpError("Only loan profile details can be edited here. Financial terms require an auditable action.", 400);
    const patch: Record<string, string | FirebaseFirestore.FieldValue> = {};
    for (const field of allowed) {
      if (field in body) {
        if (typeof body[field] !== "string" || body[field].length > (field === "notes" ? 1000 : 100)) throw new HttpError(`Invalid ${field}.`, 400);
        patch[field] = (body[field] as string).trim();
      }
    }
    patch.updatedAt = FieldValue.serverTimestamp();
    const db = getAdminDb();
    const ref = db.collection("loans").doc(loanId);
    const auditRef = db.collection("auditLogs").doc();
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) throw new HttpError("Loan profile not found.", 404);
      tx.update(ref, patch);
      tx.create(auditRef, { eventType: "loan_metadata_updated", loanId, at: FieldValue.serverTimestamp(), metadata: Object.keys(patch) });
    });
    return NextResponse.json({ ok: true });
  } catch (error) { return errorResponse(error); }
}
