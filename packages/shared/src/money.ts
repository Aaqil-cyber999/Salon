/**
 * Money is stored as integer minor units (cents). LKR displays without
 * decimals in the common case, but we keep two decimals available.
 */
export function formatMoney(
  cents: number,
  currency: string = "LKR",
): string {
  const amount = cents / 100;
  const formatted = new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
  return `${currency} ${formatted}`;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function inputToCents(value: string | number): number {
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100);
}
