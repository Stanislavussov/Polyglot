import { paymentRepository, subscriptionRepository, userRepository } from "@polyglot/adapter-db";
import { comgateFromEnv } from "@polyglot/adapter-payments";
import {
  createHostedCheckoutService,
  type HostedCheckoutService,
  PLAN_CURRENCY,
  type SettingsPort,
} from "@polyglot/core";

/** Card sales on the web; undefined while the shop has no credentials, and the page then sends buyers to the bot. */
export function createWebCheckout(
  env: NodeJS.ProcessEnv,
  settings: Pick<SettingsPort, "getPlanLimits">,
): HostedCheckoutService | undefined {
  const provider = comgateFromEnv(env);
  if (!provider) return undefined;
  return createHostedCheckoutService({
    provider,
    payments: paymentRepository,
    subscriptions: subscriptionRepository,
    users: userRepository,
    // The catalog's price is what the page shows, so it is what the card is charged.
    priceOf: async (plan) => {
      const cents = (await settings.getPlanLimits()).find((row) => row.name === plan)?.priceUsdCents;
      return cents ? { amountMinor: cents, currency: PLAN_CURRENCY } : null;
    },
  });
}
