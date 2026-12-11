import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { buildSchedule } from "@/lib/schedule";
import { loanSchema } from "@/lib/validation";
import { assertSameOrigin, errorResponse, readJson } from "@/lib/http";
import type { LoanRecord } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireSession();
    const db = getAdminDb();
    const snapshot = await db.collection("loans").orderBy("createdAt", "desc").get();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const month = today.slice(0, 7);
    const loans = await Promise.all(snapshot.docs.map(async (doc) => {
      const data = doc.data();
      const installmentSnap = await doc.ref.collection("installments").get();
      const unpaidRows = installmentSnap.docs.map((row) => row.data()).filter((row) => ["pending", "partial", "overdue"].includes(String(row.status)));
      const overdueRows = unpaidRows.filter((row) => String(row.dueDate) < today);
      const monthRows = unpaidRows.filter((row) => String(row.dueDate).slice(0, 7) === month);
      const createdAt = data.createdAt && typeof data.createdAt.toDate === "function" ? data.createdAt.toDate().toISOString() : null;
      const status = data.status === "closed" ? "closed" : overdueRows.length ? "overdue" : "active";
      return {
        id: doc.id, ...data, createdAt, status,
        overdueCount: overdueRows.length,
        overdueAmountMinor: overdueRows.reduce((sum, row) => sum + Math.max(0, Number(row.emiMinor) - Number(row.paidAmountMinor ?? 0)), 0),
        monthDueMinor: monthRows.reduce((sum, row) => sum + Math.max(0, Number(row.emiMinor) - Number(row.paidAmountMinor ?? 0)), 0),
      };
    }));
    return NextResponse.json({ loans });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const input = loanSchema.parse(await readJson(request));
    const schedule = buildSchedule({
      principalMinor: input.principalMinor,
      annualRate: input.annualRate,
      tenureMonths: input.tenureMonths,
      firstDueDate: input.firstDueDate,
      paymentDay: input.paymentDay,
      method: input.calculationMethod,
      emiMinor: input.emiMinor,
      dayCountBasis: input.dayCountBasis,
      startDate: input.disbursementDate,
    });
    const db = getAdminDb();
    const loanRef = db.collection("loans").doc();
    const totalScheduled = schedule.reduce((total, row) => total + row.emiMinor, 0);
    const totalScheduledInterest = schedule.reduce((total, row) => total + row.interestMinor, 0);
    const record: Omit<LoanRecord, "id" | "createdAt"> & { createdAt: FirebaseFirestore.FieldValue; totalScheduledMinor: number; totalScheduledInterestMinor: number } = {
      ...input,
      createdAt: FieldValue.serverTimestamp(),
      status: "active",
      originalEmiMinor: schedule[0]?.emiMinor ?? 0,
      currentEmiMinor: schedule[0]?.emiMinor ?? 0,
      originalRate: input.annualRate,
      currentRate: input.annualRate,
      totalInstallments: schedule.length,
      currentOutstandingMinor: input.principalMinor,
      totalPaidMinor: 0,
      principalPaidMinor: 0,
      interestPaidMinor: 0,
      remainingScheduledMinor: totalScheduled,
      installmentsPaid: 0,
      nextDueDate: schedule[0]?.dueDate ?? null,
      calculationVersion: 1,
      totalScheduledMinor: totalScheduled,
      totalScheduledInterestMinor: totalScheduledInterest,
    };
    // Tenure is capped at 480, so the loan and all installment documents fit in
    // one Firestore batch (481 writes maximum) and cannot be partially created.
    const batch = db.batch();
    const auditRef = db.collection("auditLogs").doc();
    batch.create(loanRef, record);
    batch.create(auditRef, {
      eventType: "loan_created", loanId: loanRef.id, at: FieldValue.serverTimestamp(),
      metadata: { bankName: input.bankName, name: input.name, principalMinor: input.principalMinor },
    });
    for (const row of schedule) {
      const id = String(row.installmentNumber).padStart(4, "0");
      batch.create(loanRef.collection("installments").doc(id), {
        id,
        ...row,
        paidAmountMinor: 0,
        actualPrincipalMinor: 0,
        actualInterestMinor: 0,
        paidDate: null,
        status: "pending",
        isHistoricalSnapshot: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    return NextResponse.json({ loan: { id: loanRef.id, ...record, createdAt: new Date().toISOString() }, schedule }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
