import { createHostedCheckoutService, type HostedCheckoutDeps } from "./checkout.js";
import { createPurchaseLetters, type LetterDeps } from "./letters.js";
import { createWithdrawalService, type WithdrawalDeps } from "./withdrawal.js";

export type HostedSalesDeps = Omit<HostedCheckoutDeps, "onPaid"> &
  Omit<WithdrawalDeps, "onWithdrawn" | "provider"> &
  Pick<LetterDeps, "mail" | "documents" | "langOf" | "planUrl">;

/** Selling by card, whole: the checkout and the renewals, the letters about them, and the way out of the contract. */
export function createHostedSales(deps: HostedSalesDeps) {
  const letters = createPurchaseLetters({ ...deps, renews: deps.provider.renews });
  const checkout = createHostedCheckoutService({ ...deps, onPaid: (id) => void letters.paymentConfirmed(id) });
  const withdrawal = createWithdrawalService({
    ...deps,
    onWithdrawn: (row) => void letters.withdrawalConfirmed(row),
  });
  return {
    ...checkout,
    withdrawable: withdrawal.withdrawable,
    withdraw: withdrawal.withdraw,
    /** What a request left undone: money owed back and letters not sent. For a sweep. */
    async finishOpenWork(): Promise<void> {
      await withdrawal.payBackDue();
      await letters.sendMissing();
    },
  };
}

export type HostedSales = ReturnType<typeof createHostedSales>;
