/**
 * Parse the app's scrypt PIN hash from an environment variable.
 * Supports the raw Vercel value and common copy/paste variants from .env files.
 */
export interface ParsedPinHash {
  cost: number;
  blockSize: number;
  parallelization: number;
  salt: string;
  digest: Buffer;
}

export function parsePinHash(value: string | undefined): ParsedPinHash | null {
  if (!value) return null;

  let normalized = value.trim();
  normalized = normalized.replace(/^(?:export\s+)?APP_PIN_HASH\s*=\s*/i, "").trim();

  if (
    (normalized.startsWith('"') && normalized.endsWith('"')) ||
    (normalized.startsWith("'") && normalized.endsWith("'"))
  ) {
    normalized = normalized.slice(1, -1).trim();
  }

  // A hash copied from the generated .env.local line may contain `\$`.
  normalized = normalized.replace(/\\\$/g, "$");

  const parts = normalized.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;

  const [, costText, blockSizeText, parallelizationText, salt, digestHex] = parts;
  const cost = Number(costText);
  const blockSize = Number(blockSizeText);
  const parallelization = Number(parallelizationText);

  if (
    !Number.isSafeInteger(cost) ||
    cost < 16_384 ||
    cost > 1_048_576 ||
    (cost & (cost - 1)) !== 0 ||
    !Number.isSafeInteger(blockSize) ||
    blockSize < 1 ||
    blockSize > 16 ||
    !Number.isSafeInteger(parallelization) ||
    parallelization < 1 ||
    parallelization > 4 ||
    !/^[a-f0-9]{32}$/i.test(salt) ||
    !/^[a-f0-9]{128}$/i.test(digestHex)
  ) {
    return null;
  }

  return {
    cost,
    blockSize,
    parallelization,
    salt,
    digest: Buffer.from(digestHex, "hex"),
  };
}
