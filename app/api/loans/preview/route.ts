import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { buildSchedule } from "@/lib/schedule";
import { loanSchema } from "@/lib/validation";
import { assertSameOrigin, errorResponse, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireSession();
    const body = await readJson(request);
    const includeSchedule = Boolean(body && typeof body === "object" && "includeSchedule" in body && body.includeSchedule === true);
    const input = loanSchema.parse(body);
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
    return NextResponse.json({
      emiMinor: schedule[0]?.emiMinor ?? 0,
      totalScheduledMinor: schedule.reduce((sum, row) => sum + row.emiMinor, 0),
      totalInterestMinor: schedule.reduce((sum, row) => sum + row.interestMinor, 0),
      maturityDate: schedule.at(-1)?.dueDate ?? null,
      installmentCount: schedule.length,
      firstPrincipalMinor: schedule[0]?.principalMinor ?? 0,
      firstInterestMinor: schedule[0]?.interestMinor ?? 0,
      finalInstallmentMinor: schedule.at(-1)?.emiMinor ?? 0,
      finalPaymentAdjustmentMinor: Math.max(0, (schedule.at(-1)?.emiMinor ?? 0) - (input.emiMinor ?? schedule[0]?.emiMinor ?? 0)),
      earlyMaturity: schedule.length < input.tenureMonths,
      estimate: !input.emiMinor,
      ...(includeSchedule ? { schedule: schedule.map((row) => ({
        installmentNumber: row.installmentNumber,
        dueDate: row.dueDate,
        principalMinor: row.principalMinor,
        interestMinor: row.interestMinor,
        emiMinor: row.emiMinor,
        closingBalanceMinor: row.closingBalanceMinor,
      })) } : {}),
    });
  } catch (error) { return errorResponse(error); }
}
