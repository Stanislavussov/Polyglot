// Comgate has no payment method for USD (code 1306, 2026-12-23); EUR cards work, recurring included.
export const PLAN_CURRENCY = "EUR";

/** `500` → `€5`, `1050` → `€10.50`: the one format, so no screen disagrees with the charge. */
export function formatPlanPrice(amountMinor: number): string {
  const amount = amountMinor / 100;
  return `€${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}
