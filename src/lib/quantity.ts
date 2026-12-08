export function parseQuantity(raw: string, allowNegative = false): number | null {
  const value = raw.trim().replace(",", ".");
  const pattern = allowNegative
    ? /^-?\d+(?:\.\d{1,3})?$/
    : /^\d+(?:\.\d{1,3})?$/;

  if (!pattern.test(value)) return null;

  const quantity = Number(value);
  if (!Number.isFinite(quantity) || quantity === 0 || Math.abs(quantity) > 1_000_000_000) {
    return null;
  }

  return Math.round(quantity * 1000) / 1000;
}
