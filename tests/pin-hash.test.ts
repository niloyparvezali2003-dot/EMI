import assert from "node:assert/strict";
import test from "node:test";
import { parsePinHash } from "../lib/pin-hash";

const validHash = `scrypt$16384$8$1$${"b".repeat(32)}$${"a".repeat(128)}`;

test("parses the raw hash value used in Vercel", () => {
  const parsed = parsePinHash(validHash);
  assert.ok(parsed);
  assert.equal(parsed.cost, 16_384);
  assert.equal(parsed.blockSize, 8);
  assert.equal(parsed.parallelization, 1);
  assert.equal(parsed.salt, "b".repeat(32));
  assert.equal(parsed.digest.length, 64);
});

test("accepts a copied .env line with escaped dollar signs", () => {
  const escapedLine = `APP_PIN_HASH=${validHash.replaceAll("$", "\\$")}`;
  assert.ok(parsePinHash(escapedLine));
});

test("accepts an assignment line with surrounding quotes", () => {
  assert.ok(parsePinHash(`APP_PIN_HASH='${validHash}'`));
});

test("rejects incomplete or malformed hash values", () => {
  assert.equal(parsePinHash(undefined), null);
  assert.equal(parsePinHash("APP_PIN_HASH=not-a-hash"), null);
  assert.equal(parsePinHash(validHash.replace("16384", "10000")), null);
  assert.equal(parsePinHash(validHash.slice(0, -1)), null);
});
