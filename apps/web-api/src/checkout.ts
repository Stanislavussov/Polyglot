import { paymentRepository, subscriptionRepository, userRepository, withdrawalRepository } from "@polyglot/adapter-db";
import { createPublishedTerms, mailboxMailFromEnv } from "@polyglot/adapter-mail";
import { comgateFromEnv } from "@polyglot/adapter-payments";
import {
  catalogPrice,
  createHostedSales,
  type HostedSales,
  type HostedSalesDeps,
  planLabels,
  type SettingsPort,
} from "@polyglot/core";

/** Card sales on the web; undefined while the shop has no credentials, and the page then sends buyers to the bot. */
export function createWebCheckout(
  env: NodeJS.ProcessEnv,
  settings: Pick<SettingsPort, "getPlanLimits">,
  post: Partial<Pick<HostedSalesDeps, "mail" | "documents">> = {},
): HostedSales | undefined {
  const provider = comgateFromEnv(env);
  if (!provider) return undefined;
  return createHostedSales({
    provider,
    payments: paymentRepository,
    subscriptions: subscriptionRepository,
    withdrawals: withdrawalRepository,
    users: userRepository,
    priceOf: catalogPrice(settings),
    labelOf: planLabels(settings),
    langOf: async (userId) => (await userRepository.getSettings(userId))?.interfaceLang,
    planUrl: `${env.WEB_APP_ORIGIN ?? ""}/plan/`,
    mail: mailboxMailFromEnv(env),
    documents: createPublishedTerms(),
    ...post,
  });
}
