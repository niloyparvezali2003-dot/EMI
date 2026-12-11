import "server-only";
import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getAdminDb } from "@/lib/firebase-admin";
import { HttpError } from "@/lib/http";

export const SESSION_COOKIE = "emi_owner_session";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export interface SessionInfo {
  id: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
}

export function isPinConfigured() { return Boolean(process.env.APP_PIN_HASH); }
export function isSessionSecretConfigured() { return Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32); }

type ScryptOptionsWithCost = { N: number; r: number; p: number };
type ScryptDone = (error: Error | null, derivedKey: Buffer) => void;
type ScryptWithOptions = (
  password: string,
  salt: string,
  keyLength: number,
  options: ScryptOptionsWithCost,
  callback: ScryptDone,
) => void;

// Keep the options overload explicit across @types/node releases.
const scryptWithOptions = scryptCallback as unknown as ScryptWithOptions;

function sha256(value: string) { return createHash("sha256").update(value).digest("hex"); }
function digestIp(ip: string) {
  const secret = process.env.SESSION_SECRET ?? "unconfigured";
  return createHmac("sha256", secret).update(ip).digest("hex");
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = process.env.APP_PIN_HASH ?? "";
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, nText, rText, pText, salt, expectedHex] = parts;
  const n = Number(nText); const r = Number(rText); const p = Number(pText);
  if (![n, r, p].every(Number.isInteger) || n < 16_384 || n > 1_048_576 || r < 1 || r > 16 || p < 1 || p > 4) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await new Promise<Buffer>((resolve, reject) => {
    scryptWithOptions(pin, salt, expected.length, { N: n, r, p }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function attemptLock(data: FirebaseFirestore.DocumentData | undefined, now: number) {
  return Boolean(data?.lockedUntil && Number(data.lockedUntil) > now);
}

async function enforceRateLimit(ip: string): Promise<void> {
  const db = getAdminDb();
  const refs = [db.collection("pinAttempts").doc(digestIp(ip)), db.collection("pinAttempts").doc("global")];
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const snapshots = await Promise.all(refs.map((ref) => tx.get(ref)));
    if (snapshots.some((snapshot) => attemptLock(snapshot.data(), now))) {
      throw new HttpError("Too many incorrect PIN attempts. Try again after the temporary lockout.", 429);
    }
  });
}

async function recordPinFailure(ip: string) {
  const db = getAdminDb();
  const refs = [db.collection("pinAttempts").doc(digestIp(ip)), db.collection("pinAttempts").doc("global")];
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const snapshots = await Promise.all(refs.map((ref) => tx.get(ref)));
    snapshots.forEach((snapshot, index) => {
      const data = snapshot.data();
      const withinWindow = data?.windowStartedAt && now - Number(data.windowStartedAt) < HOUR;
      const attempts = withinWindow ? Number(data?.attempts ?? 0) + 1 : 1;
      const lockedUntil = attempts >= 10 ? now + 15 * MINUTE : attempts >= 5 ? now + MINUTE : 0;
      tx.set(refs[index], { attempts, windowStartedAt: withinWindow ? data?.windowStartedAt : now, lockedUntil, updatedAt: now });
    });
  });
}

async function clearPinFailures(ip: string) {
  const db = getAdminDb();
  await Promise.all([
    db.collection("pinAttempts").doc(digestIp(ip)).delete().catch(() => undefined),
    db.collection("pinAttempts").doc("global").delete().catch(() => undefined),
  ]);
}

export async function createSession(ip: string): Promise<string> {
  if (!isSessionSecretConfigured()) throw new HttpError("SESSION_SECRET must contain at least 32 characters.", 500);
  const db = getAdminDb();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = sha256(token);
  const now = Date.now();
  const maxHours = Math.min(24, Math.max(1, Number(process.env.SESSION_MAX_HOURS ?? 8)));
  await db.collection("appSessions").doc(tokenHash).create({
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + maxHours * HOUR,
    ipDigest: digestIp(ip),
    userAgentDigest: sha256("single-owner-session"),
    active: true,
  });
  return token;
}

export async function unlockWithPin(pin: string, ip: string): Promise<string> {
  if (!/^\d{6}$/.test(pin)) throw new HttpError("Enter all six digits.", 400);
  if (!isPinConfigured()) throw new HttpError("PIN access is not configured. Set APP_PIN_HASH in .env.local.", 503);
  if (!isSessionSecretConfigured()) throw new HttpError("SESSION_SECRET must contain at least 32 characters.", 503);
  await enforceRateLimit(ip);
  const valid = await verifyPin(pin);
  if (!valid) {
    await recordPinFailure(ip);
    throw new HttpError("That PIN is not correct.", 401);
  }
  await clearPinFailures(ip);
  return createSession(ip);
}

export async function getActiveSession(): Promise<SessionInfo | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getAdminDb();
  const id = sha256(token);
  const ref = db.collection("appSessions").doc(id);
  const now = Date.now();
  const idleMinutes = Math.min(120, Math.max(1, Number(process.env.SESSION_IDLE_MINUTES ?? 15)));
  let output: SessionInfo | null = null;
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return;
    const data = snapshot.data()!;
    const idleExpired = now - Number(data.lastSeenAt ?? 0) > idleMinutes * MINUTE;
    const absoluteExpired = now > Number(data.expiresAt ?? 0);
    if (!data.active || idleExpired || absoluteExpired) {
      tx.delete(ref);
      return;
    }
    tx.update(ref, { lastSeenAt: now });
    output = { id, createdAt: Number(data.createdAt), lastSeenAt: now, expiresAt: Number(data.expiresAt) };
  });
  if (!output) cookieStore.delete(SESSION_COOKIE);
  return output;
}

export async function requireSession(): Promise<SessionInfo> {
  const session = await getActiveSession();
  if (!session) throw new HttpError("Your session has expired. Unlock the app to continue.", 401);
  return session;
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await getAdminDb().collection("appSessions").doc(sha256(token)).delete().catch(() => undefined);
  cookieStore.delete(SESSION_COOKIE);
}
