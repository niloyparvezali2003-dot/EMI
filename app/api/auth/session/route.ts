import { NextResponse } from "next/server";
import { getActiveSession, isPinConfigured, isSessionSecretConfigured } from "@/lib/auth";
import { firebaseIsConfigured } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export async function GET() {
  const firebaseConfigured = firebaseIsConfigured();
  const pinConfigured = isPinConfigured();
  const sessionSecretConfigured = isSessionSecretConfigured();
  const configured = firebaseConfigured && pinConfigured && sessionSecretConfigured;
  if (!firebaseConfigured) return NextResponse.json({ configured: false, active: false, reason: "firebase" });
  if (!pinConfigured) return NextResponse.json({ configured: false, active: false, reason: "pin" });
  if (!sessionSecretConfigured) return NextResponse.json({ configured: false, active: false, reason: "session-secret" });
  try {
    const session = configured ? await getActiveSession() : null;
    return NextResponse.json({ configured, active: Boolean(session), expiresAt: session?.expiresAt ?? null });
  } catch {
    return NextResponse.json({ configured, active: false, reason: "session" });
  }
}
