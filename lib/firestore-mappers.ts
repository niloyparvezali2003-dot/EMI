import type { InstallmentRecord } from "@/lib/types";

type SnapshotLike = {
  readonly id: string;
  data: () => unknown;
};

/**
 * Convert a Firestore document snapshot into the application's installment
 * type at the database boundary. Firestore's default DocumentData typing can
 * otherwise collapse mapped rows to `{ id: string }` under strict TypeScript.
 */
export function mapInstallmentSnapshot(snapshot: SnapshotLike): InstallmentRecord {
  const value = snapshot.data();

  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`Installment ${snapshot.id} contains invalid document data.`);
  }

  return {
    ...(value as Record<string, unknown>),
    id: snapshot.id,
  } as unknown as InstallmentRecord;
}
