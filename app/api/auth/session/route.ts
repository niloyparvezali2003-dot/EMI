import { NextResponse } from "next/server";
import { getActiveSession, isPinConfigured, isSessionSecretConfigured } from "@/lib/auth";
import { firebaseIsConfigured } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export async function GET() {
  const configured = firebaseIsConfigured() && isPinConfigured() && isSessionSecretConfigured();
  if (!firebaseIsConfigured()) return NextResponse.json({ configured: false, active: false, reason: "firebase" });
  try {
    const session = configured ? await getActiveSession() : null;
    return NextResponse.json({ configured, active: Boolean(session), expiresAt: session?.expiresAt ?? null });
  } catch {
    return NextResponse.json({ configured, active: false, reason: "session" });
  }
}
