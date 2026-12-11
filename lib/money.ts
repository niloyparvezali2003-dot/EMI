import Decimal from "decimal.js";

Decimal.set({ precision: 32, rounding: Decimal.ROUND_HALF_UP, toExpNeg: -18, toExpPos: 24 });

export function toMinor(value: Decimal.Value): number {
  const result = new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).mul(100);
  if (!result.isFinite() || result.isNegative() || !result.isInteger() || result.gt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Invalid monetary value.");
  }
  return result.toNumber();
}

export function minorToDecimal(minor: number): Decimal {
  if (!Number.isSafeInteger(minor)) throw new Error("Monetary values must be safe integer minor units.");
  return new Decimal(minor).div(100);
}

export function formatMoney(minor: number, currency = "BDT", compact = false): string {
  const amount = minorToDecimal(minor).toNumber();
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatMoneyNumber(minor: number): string {
  return minorToDecimal(minor).toFixed(2);
}

export function parseMoneyInput(value: string): number {
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(value.trim())) throw new Error("Enter a valid amount with up to two decimal places.");
  return toMinor(value.trim());
}

export function roundMinor(decimalAmount: Decimal): number {
  return decimalAmount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).mul(100).toNumber();
}
