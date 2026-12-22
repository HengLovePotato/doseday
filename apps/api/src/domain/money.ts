/**
 * Quantities (stock, dose amounts) are DECIMAL(…, 2) in the database. Arithmetic is done in
 * hundredths as integers so 0.1 + 0.2 never becomes 0.30000000000000004.
 */
export function toHundredths(value: number | string | { toString(): string }): number {
  return Math.round(Number(value.toString()) * 100);
}

export function fromHundredths(value: number): number {
  return value / 100;
}

/** Rounds a quantity to two decimals. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
