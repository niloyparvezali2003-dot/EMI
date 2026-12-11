import { NextRequest, NextResponse } from "next/server";
import { createSession, SESSION_COOKIE, unlockWithPin } from "@/lib/auth";
import { HttpError, errorResponse, readJson, assertSameOrigin } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJson(request) as { pin?: unknown };
    if (typeof body.pin !== "string") throw new HttpError("Enter your six-digit PIN.", 400);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const token = await unlockWithPin(body.pin, ip);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: Math.min(24, Math.max(1, Number(process.env.SESSION_MAX_HOURS ?? 8))) * 60 * 60,
    });
    return response;
  } catch (error) { return errorResponse(error); }
}
