import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { getAdminDb } from "@/lib/firebase-admin";
import { createLoanHistoryPdf, createSchedulePdf } from "@/lib/pdf";
import { errorResponse, HttpError } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ loanId: string; type: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  try {
    await requireSession();
    const { loanId, type } = await params;
    if (!["schedule", "history"].includes(type)) throw new HttpError("Unknown PDF report type.", 404);

    const db = getAdminDb();
    const loanRef = db.collection("loans").doc(loanId);
    const [loanSnap, rowsSnap, paymentsSnap] = await Promise.all([
      loanRef.get(),
      loanRef.collection("installments").orderBy("installmentNumber", "asc").get(),
      loanRef.collection("payments").orderBy("createdAt", "asc").get(),
    ]);
    if (!loanSnap.exists) throw new HttpError("Loan profile not found.", 404);

    const loan = { id: loanSnap.id, ...loanSnap.data() } as never;
    const rows = rowsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as never;
    const payments = paymentsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as never;
    const pdf = type === "schedule"
      ? await createSchedulePdf(loan, rows)
      : await createLoanHistoryPdf(loan, rows, payments);

    const rawName = String((loan as { name?: string }).name ?? "loan");
    const safeName = rawName.normalize("NFKD").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "loan";
    const filename = `${safeName}-${type}.pdf`;
    const disposition = request.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline";

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(pdf.byteLength),
        "Content-Disposition": `${disposition}; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "Pragma": "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof HttpError) return errorResponse(error);
    console.error("[PDF report generation failed]", error);
    if (process.env.NODE_ENV !== "production" && error instanceof Error) {
      return NextResponse.json({ error: `PDF report generation failed: ${error.message}` }, { status: 500 });
    }
    return errorResponse(error);
  }
}
