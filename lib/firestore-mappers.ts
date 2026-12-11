import type { InstallmentRecord } from "@/lib/types";

type SnapshotLike = {
  id: string;
  data: () => unknown;
};

/**
 * Convert an untyped Firestore snapshot into the app's installment shape.
 * Firestore's default DocumentData type varies across SDK/type versions, so
 * normalize it at this boundary instead of allowing snapshot inference to
 * leak into the repayment calculations.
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
