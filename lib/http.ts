import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return NextResponse.json({ error: issue?.message ?? "Please check the submitted information." }, { status: 400 });
  }
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  const safeMessage = message.includes("Firebase Admin is not configured")
    ? "The database is not configured yet. Complete the Firebase setup in README.md."
    : "The request could not be completed. Please try again.";
  console.error("Private EMI API error:", error);
  return NextResponse.json({ error: safeMessage }, { status: 500 });
}

export async function readJson(request: NextRequest) {
  try {
    return await request.json();
  } catch {
    throw new HttpError("Request body must be valid JSON.", 400);
  }
}

export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) throw new HttpError("This request could not be verified. Refresh the page and try again.", 403);
  let originHost = "";
  try { originHost = new URL(origin).host; } catch { throw new HttpError("Invalid request origin.", 403); }
  if (originHost.toLowerCase() !== host.toLowerCase()) throw new HttpError("Cross-site requests are not allowed.", 403);
}
